import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { pace } from '../src/rules.js'
import { contact } from '../src/contact.js'
import { drawAnimal } from '../src/animal-model.js'
import { shoreDistance } from '../src/terrain.js'

function habitat(age=3,x=0,z=0) {
  const world=new World(new Scene())
  world.refresh({x,z},age)
  const tile=world.at(x,z), wave=world.pressure
  const o=tile.movers[0]
  const p={age,x:o.x-5,z:o.z+17,y:o.y,yaw:0,air:0,v:38}
  function pass(game,reduced=false,moved=1,dt=1/60) {
    Object.assign(p,{game,v:pace(game,age).v})
    wave.update(world,p,dt,moved,reduced)
  }
  function strike(reduced=false) {
    p.x=o.x
    p.z=o.z+o.d/2+.35
    o.hit=true // The swept collision marks movers before calling contact.
    assert.ok(contact(world,o,p,0,-1,'z',.05,true,reduced))
  }
  function tick(n) {
    for (let i=0; i<n; i++) {
      world.moveTraffic(p,wave.time)
      wave.update(world,p,1/60,0,false)
    }
  }
  return {world,wave,tile,p,o,pass,strike,tick}
}

function pose(o) {
  const parts=[]
  const b={put:(...a)=>parts.push(a)}
  drawAnimal(b,o,true)
  assert.equal(b.transform,null)
  assert.ok(parts.every(a=>a.slice(1).every(Number.isFinite)))
  return parts
}

test('Mammoths and dinosaurs follow independent paths with articulated feet and head',()=>{
  for (const age of [3,4]) {
    const {tile,o,tick,world}=habitat(age)
    const [x,z,yaw]=[o.x,o.z,o.yaw]
    const parts=pose(o)
    tick(45)
    assert.notEqual(o.yaw,yaw)
    assert.ok(Math.hypot(o.x-x,o.z-z)>.2)
    assert.notEqual(o.stride,tile.movers[1].stride)
    assert.equal(o.y,world.height(o.x,o.z))
    const now=pose(o)
    assert.notDeepEqual(parts.filter(a=>a[0]==='limb'),now.filter(a=>a[0]==='limb'))
    assert.notDeepEqual(parts.filter(a=>a[0]==='haunch'),now.filter(a=>a[0]==='haunch'))
  }
})

test('Direct contact carries the whole animal forward and preserves the flight through landing',()=>{
  for (const age of [3,4]) {
    const {world,p,wave,o,strike,tick}=habitat(age)
    const z=o.z, count=pose(o).length
    strike()
    assert.ok(o.hit && o.flight.direct)
    assert.ok(-o.flight.vz>Math.abs(o.flight.vx))
    assert.equal(wave.chipIndex,0)
    tick(14)
    assert.ok(o.y>o.flight.ground && o.z<z && o.flight.tuck>0)
    assert.equal(pose(o).length,count)
    world.draw(p,wave.time)
    assert.ok(world.traffic.types.haunch.count>0)
    for (let i=0;i<170 && !o.flight.landed;i++) tick(1)
    assert.ok(o.flight.landed)
    const landing=o.z
    tick(36)
    assert.ok(!o.hit && !o.flight && !wave.animals.has(o))
    assert.ok(Math.abs(o.z-landing)<3 && o.z<z-6)
    assert.equal(o.tile,world.at(o.x,o.z))
    assert.equal(o.tile.movers.filter(a=>a===o).length,1)
    assert.equal(o.y,world.height(o.x,o.z))
  }
})

test('A sonic pass startles animals before a stronger pass throws them outwards once, while high, stopped and blocked passes spare them',()=>{
  for (const side of [-1,1]) {
    const {p,o,pass}=habitat()
    p.x=o.x-5*side
    pass(124)
    p.air=12
    pass(200)
    p.air=0
    pass(200,false,0)
    p.blocked=true
    pass(200)
    assert.ok(!o.hit)
    p.blocked=false
    assert.ok(!o.alert)
    pass(125)
    assert.ok(o.alert && !o.hit && !o.flight)
    pass(190)
    assert.ok(!o.alert)
    const f=o.flight
    assert.ok(!f.direct && side*f.vx>0 && Math.abs(f.vx)>Math.abs(f.vz))
    pass(260)
    assert.equal(o.flight,f)
    assert.ok(f.age>0)
  }
})

test('Sea reptiles swim, leave spray and recover on the water without a duplicate static model',()=>{
  const {tile,o,tick,strike,wave}=habitat(4,192,-20352)
  assert.equal(o.type,'beast')
  assert.ok(!tile.objects.some(a=>a.type==='beast'))
  const x=o.x
  tick(25)
  assert.notEqual(o.x,x)
  strike()
  const spray=wave.chipIndex
  assert.ok(spray>0)
  tick(17)
  assert.ok(o.y>0 && o.flight)
  tick(135)
  assert.ok(!o.hit && !o.flight && o.y===0)
  assert.ok(shoreDistance(o.tile.grid,o.x,o.z)>0)
  assert.ok(wave.chipIndex>spray)
  assert.equal(wave.impacts.dust.next,0)
})

test('Reduced motion softens the arc and spin, pause freezes it and a new epoch clears it',()=>{
  const full=habitat(), low=habitat()
  full.strike()
  low.strike(true)
  assert.ok(low.o.flight.vy<full.o.flight.vy)
  assert.ok(Math.abs(low.o.flight.spin)<Math.abs(full.o.flight.spin))
  full.tick(6)
  const y=full.o.y
  full.pass(150,false,0,0)
  assert.equal(full.o.y,y)
  full.world.refresh(full.p,4)
  assert.equal(full.wave.animals.size,0)
  assert.ok(!full.o.flight)
})

test('A long throw crosses tile boundaries and walking resumes in the destination tile',()=>{
  const {p,o,tile,tick,strike}=habitat()
  p.game=220
  p.v=pace(p.game,p.age).v
  strike()
  tick(165)
  assert.notEqual(o.tile,tile)
  assert.ok(!tile.movers.includes(o) && o.tile.movers.includes(o))
  const phase=o.phase
  tick(10)
  assert.ok(o.phase>phase)
})

test('High-speed gusts turn the entire body over and never rewind the turns on landing',()=>{
  for (const age of [3,4]) {
    const {o,pass,tick,wave,world}=habitat(age)
    pass(230)
    const f=o.flight, angle=()=>f.flip ? f.pitch : f.roll
    assert.ok(f.rate && !f.overhead)
    let turns=0, inverted=false, peak=0
    for (let i=0;i<240 && !f.landed;i++) {
      const before=angle()
      tick(1)
      turns+=Math.abs(angle()-before)
      if (Math.cos(angle())<-.98) inverted=true
      peak=Math.max(peak,o.y-f.ground)
      pose(o)
    }
    assert.ok(inverted && turns>2*Math.PI && peak>7 && f.landed)
    while (o.flight && f.settle<1) {
      const before=angle()
      tick(1)
      const delta=angle()-before
      assert.ok(Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<.35)
    }
    assert.ok(!o.flight && !o.hit && !wave.animals.has(o))
    assert.equal(o.y,world.height(o.x,o.z))
  }
})

test('A fast pass throws a mammoth across the projected path once, even if the runner turns away',()=>{
  for (const yaw of [0,1.1,-1.8]) {
    const {p,o,pass,tick,wave,tile}=habitat()
    const dx=Math.sin(yaw), dz=-Math.cos(yaw)
    p.yaw=yaw
    p.x=o.x-44*dx+9*dz
    p.z=o.z-44*dz-9*dx
    const other=tile.movers[1]
    other.x=o.x+dx
    other.z=o.z+dz
    pass(245)
    assert.ok(o.flight.overhead && o.flight.rate)
    assert.ok(other.flight && !other.flight.overhead)
    const t=44/(p.v-o.flight.vx*dx-o.flight.vz*dz)
    const x=p.x+dx*p.v*t,z=p.z+dz*p.v*t
    p.yaw+=Math.PI
    p.x+=32
    tick(Math.round(60*t))
    assert.ok(Math.hypot(x-o.x,z-o.z)<.3 && o.y-p.y>6)
    wave.reset()
    assert.equal(wave.nextFlyover,0)
  }
})

test('Direct high speed hits produce multiple somersaults, while reduced motion and lower speeds keep short arcs',()=>{
  const {o,p,tick,strike}=habitat()
  p.game=300
  p.v=pace(p.game,p.age).v
  strike()
  for (let i=0;i<180 && !o.flight.landed;i++) tick(1)
  assert.ok(Math.abs(o.flight.pitch)>4*Math.PI && !o.flight.overhead)
  for (const [game,reduced] of [[175,false],[300,true]]) {
    const low=habitat()
    low.pass(game,reduced)
    assert.ok(low.o.flight && !low.o.flight.rate && !low.o.flight.overhead)
    low.tick(16)
    assert.ok(Math.abs(low.o.flight.pitch)<1 && Math.abs(low.o.flight.roll)<1.3)
  }
})

test('Startled animals keep walking, freeze on pause and recover without a destruction event',()=>{
  for (const age of [3,4]) for (const reduced of [true,false]) {
    const {wave,world,p,o,tick,pass}=habitat(age)
    wave.record=a=>assert.notEqual(a,o)
    pass(125,reduced)
    tick(12)
    assert.ok(o.alert && !o.hit && !o.flight && o.alert.amount>0)
    assert.equal(o.alert.amount,reduced?.3:1)
    const before=o.alert.age
    pass(125,reduced,0,0)
    assert.equal(o.alert.age,before)
    tick(72)
    assert(!o.alert && !wave.startled.has(o))
    pass(125,reduced)
    assert(o.alert)
    world.refresh(p,age===4?3:4)
    assert(!o.alert && !wave.startled.size)
  }
})
