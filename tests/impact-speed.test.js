import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { pace, MACH_KMH } from '../src/rules.js'
import { directKmh, giantMach, giantLimits } from '../src/impact-speed.js'
import { passGiants, strikeGiants, giantPose } from '../src/giants/motion.js'
import { encounters } from '../src/debug.js'

// Sample both sides of a displayed speed without hard-coding curve times.
function speed(p, kmh) {
  let lo = 0, hi = 360
  for (let i=0; i<55; i++) {
    const mid = (lo+hi)/2
    if (pace(mid).kmh < kmh) lo = mid
    else hi = mid
  }
  Object.assign(p, { game: hi, v: pace(hi).v })
}
function setup(age=0, reduced=false, z=0) {
  const world = new World(new Scene())
  const p = { x:0, y:0, z, yaw:0, age, air:0, fall:0, peak:0, shake:0, game:0, v:1.8 }
  world.refresh(p,age)
  const noop = () => {}
  const sound = new Proxy({}, {get: () => noop})
  const { move } = createMovement(p, world, { hit:noop }, sound, { smash:noop }, reduced)
  return { world, p, move, tile: world.at(0,z) }
}

function carHit(kmh, reduced=false) {
  const { world, p, move, tile } = setup(0,reduced)
  const car = tile.movers.find(o => o.type === 'car')
  tile.movers = [car]
  tile.objects = []
  p.x = car.x
  p.z = car.z + car.d/2 + .55
  speed(p,kmh)
  assert.equal(move(0,-1,.6),kmh>=135)
  return { world, p, move, car, body:world.pressure.bodies[0] }
}

test('Car reactions cross 70, 135, 200, 330 and 660 km/h in order', () => {
  assert.equal(carHit(69.99).car.recoil.distance,0)
  assert(carHit(70).car.recoil.distance>0)
  assert(!carHit(134.99).car.hit)
  for (const k of [135,199.99,200,329.99]) {
    const { world, p, move, car } = carHit(k)
    assert.equal(car.skid.tip,k>=200)
    assert.equal(world.pressure.bodyIndex,0)
    assert.equal(world.pressure.chips.some(c=>c.type==='shard'),k>=200)
    const lane = car.x
    for(const dt of [.24,.4]) {
      world.pressure.update(world,p,dt,0,false)
      world.moveTraffic(p,dt)
      world.draw(p,dt)
      assert(!world.traffic.transform)
    }
    assert(car.parked && !car.hit && !car.skid && Math.abs(car.x-lane)>3)
    speed(p,5)
    p.x = car.x
    p.z = car.z + car.d/2 + .55
    assert.equal(move(0,-1,.6),false)
  }
  const first = carHit(330).body, last = carHit(659.99).body, heavy = carHit(660).body
  assert(first.vy>0 && first.vy<last.vy && last.vy<heavy.vy)
  assert(first.spin<last.spin && last.spin<heavy.spin)
  assert(carHit(330,true).body.vy<first.vy)
  assert.equal(carHit(200,true).car.skid.tip,false)
})

test('Low speed after rewind allows escape and water running, but no free destruction', () => {
  const {p,tile,move} = setup(1)
  const wall = tile.objects.find(o=>o.type==='tower')
  tile.movers = []
  tile.objects = [wall]
  p.x = wall.x
  p.z = wall.z + wall.d/2 - .1
  assert(move(0,1,.8))
  assert(!wall.hit)
  assert(!move(0,-1,.8))
  assert(!wall.hit && p.blocked)
  assert(move(0,1,.6))
  const sea = setup(1,false,-960)
  sea.tile.objects = []
  sea.world.giants = []
  assert(sea.move(0,-1,.25))
  assert(!setup(0,false,-960).move(0,-1,.25))
})

test('Only the current speed unlocks a wall breach in each architectural era', () => {
  for (const [age, kmh] of [1350,1100,550].entries()) for (const delta of [-.01,0]) {
    const {p,tile,move} = setup(age)
    const wall = tile.objects.find(o=>o.type==='tower' && !o.landmark)
    tile.movers = []
    tile.objects = [wall]
    p.x = wall.x
    p.z = wall.z + wall.d/2 + .55
    speed(p,kmh+delta)
    assert(move(0,-1,.6))
    assert.equal(!!p.wall,delta<0)
    assert.equal(!!wall.hit,delta===0 && age!==1)
    if (age===1) assert.equal(!!wall.bay,delta===0)
  }
})

test('Size and material raise rock, tree and animal thresholds', () => {
  const limits = (type,heights) => heights.map(h=>directKmh({type,h}))
  assert.deepEqual(limits('tree',[5,7]),[150,200])
  assert.deepEqual(limits('rock',[.6,1,2]),[220,360,550])
  for (const type of ['animal','beast']) {
    const needed = size => directKmh({type,size,tile:{age:4}})
    assert(needed(.8)<needed(1) && needed(1)<needed(2.8))
  }
})

test('All giants have gates. A slow train collision blocks, turning away is possible, a wave takes more speed', () => {
  assert.deepEqual(Object.keys(giantMach).sort(),encounters.map(e=>e[1]).sort())
  const {world,p,move} = setup(1,false,-192)
  const train = world.giants.find(o=>o.type==='train' && o.z===-192 && o.x===0)
  world.giants = [train]
  p.z += 5
  speed(p,36)
  for (let i=0;i<10 && !p.blocked;i++) move(0,-1,.5)
  assert(p.blocked && !train.flight)
  assert(move(0,1,.5))
  assert.equal(strikeGiants(world,p,0,-1,6,false,null,3.3*MACH_KMH-.01),'blocked')
  speed(p,3.3*MACH_KMH)
  passGiants(world,p,1,false,3.3)
  assert(!train.flight)
  assert.equal(strikeGiants(world,p,0,-1,6,false),true)
  assert(train.flight.direct)
  assert(!train.flight.spin)
})

test('A train derails at Mach 6.6 without immediately rolling through a full turn', () => {
  const {world,p} = setup(1,false,-192)
  const train = world.giants.find(o=>o.type==='train' && o.z===-192 && o.x===0)
  world.giants = [train]
  p.z += 18
  speed(p,6.6*MACH_KMH)
  passGiants(world,p,1,false,6.5999)
  assert(!train.flight)
  passGiants(world,p,1,false,6.6)
  assert.equal(train.flight.direct,false)
  assert(!train.flight.spin)
})

test('A pedestrian only launches on contact at 80 km/h, brushing past never expands the hitbox',()=>{
  for (const [kmh,offset,reaction] of [[34.99,0,'block'],[35,0,'step'],[79.99,0,'step'],[80,0,'launch'],
    [180,.95,'lean'],[180,2,'none'],[330,3,'none']]) {
    const {world,p,move,tile}=setup()
    const o=tile.movers.find(o=>o.type==='person')
    tile.objects=[]
    tile.movers=[o]
    Object.assign(p,{x:o.x+offset,z:o.z+1.35})
    speed(p,kmh)
    assert.equal(move(0,-1,.85),reaction!=='block')
    assert.equal(!!o.hit,reaction==='launch')
    assert.equal(!!o.gust,['step','lean'].includes(reaction))
    if (o.gust) {
      world.pressure.update(world,p,.15,0,false)
      assert.equal(o.gust.step>0,reaction==='step')
      world.pressure.update(world,p,1.3,0,false)
      assert(!o.gust && !o.hit)
    }
  }
})

test('A pagoda holds when a house would fall, then breaks at 880 km/h',()=>{
  for (const kmh of [550,879.99,880]) {
    const {p,move,tile}=setup(2)
    const o=tile.objects.find(o=>o.type==='tower' && o.landmark)
    tile.objects=[o]
    tile.movers=[]
    Object.assign(p,{x:o.x,z:o.z+o.d/2+.55})
    speed(p,kmh)
    assert(move(0,-1,.6))
    assert.equal(!!o.hit,kmh>=880)
    assert.equal(!!p.wall,kmh<880)
  }
})

test('A factory passage remains open in both directions until a load-bearing side is struck',()=>{
  for (const dx of [0,1]) {
    const {world,p,move,tile}=setup(1)
    const o=tile.objects.find(o=>o.type==='tower' && !o.landmark)
    tile.objects=[o]
    tile.movers=[]
    const dz=dx?0:-1, length=(dx?o.w:o.d)/2+.55
    Object.assign(p,{x:o.x-length*dx,z:o.z-length*dz})
    speed(p,1100)
    const records=[]
    world.pressure.record=obj=>records.push(obj)
    for(const dir of [1,-1]) {
      for(let i=0;i<24;i++) assert(move(dx*dir,dz*dir,.75))
      assert(o.bay && !o.hit && !records.length)
      world.draw(p,0)
      assert(world.ground.types.shattered.count>0)
    }
    p.x=o.x
    p.z=o.z
    for(let i=0;i<4;i++) assert(move(-dz,dx,.8))
    assert(o.hit && o.damage===3)
    assert.deepEqual(records,[o])
  }
})

test('The giant wake dislodges only loose parts before the six new launch thresholds',()=>{
  for (const [kind,mach] of Object.entries({banyan:6.6,train:6.6,statue:6.6,dragonboat:5.5,wheel:8.8,freighter:13.2})) {
    for (const reduced of [false,true]) {
      const [,,age,z,x=0]=encounters.find(a=>a[1]===kind)
      const {world,p}=setup(age,reduced,z)
      const o=world.giants.filter(o=>o.type===kind).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0]
      world.giants=[o]
      const wave=world.pressure
      let count=0
      wave.record=()=>count++
      Object.assign(p,{x:o.x-8,z:o.z+25,y:o.y})
      const pass=m=>{
        speed(p,m*MACH_KMH)
        passGiants(world,p,1,reduced,pace(p.game).kmh/MACH_KMH)
      }
      pass(mach-.00001)
      assert(!o.flight && !count,kind)
      if(kind==='freighter') assert.equal(o.unloaded,'top')
      if(kind==='dragonboat') assert(o.lost)
      if(kind==='banyan') assert(o.pruned)
      if(kind==='wheel') assert(o.sway)
      const n=wave.blockIndex+wave.chipIndex
      pass(mach-.00001)
      assert.equal(wave.blockIndex+wave.chipIndex,n)
      pass(mach)
      assert(o.flight && !o.flight.direct && count===1,kind)
      if(kind==='freighter') assert.equal(o.unloaded,reduced?'top':'all')
      if(kind==='dragonboat') assert.equal(wave.blockIndex,n)
    }
  }
})

test('A passing strike opens only the touched span of sail or the funnel, leaving the hull for a later collision',()=>{
  for(const age of [1,2]) {
    const {world,p,move}=setup(age,false,-940.28)
    const wave=world.pressure
    const o=world.at(-25.73,-940.28).ships.find(o=>Math.abs(o.x+25.73)<.1)
    const records=[]
    wave.record=obj=>records.push(obj)
    speed(p,age===1?1100:680)
    if(age===2) {
      const mast=o.masts[0], {s,c}=mast
      for (const panel of [mast.torn,mast.panels[0]]) {
        const [,x,y,z]=panel
        Object.assign(p,{x:x+2*c+1.12*s,y,z:z-2*s+1.12*c,air:y})
        assert(move(-s,-c,.85))
        assert(mast.holes.has(panel) && !mast.kept.includes(panel))
        assert(!o.masts[1].holes && !wave.bodyIndex)
      }
      Object.assign(p,{x:o.x,y:9,z:mast.z-.9,air:9})
      assert(move(0,1,.8))
      assert(mast.detached && !o.masts[1].detached && wave.bodyIndex===1)
    } else {
      Object.assign(p,{x:o.x,y:10,z:o.z+2.1,air:10})
      assert(move(0,-1,.8))
      assert(o.damage===2 && wave.bodyIndex===2)
    }
    assert(!o.hit && !records.length)
    world.draw(p,0)
    Object.assign(p,{x:o.x,y:0,air:0,peak:0,fall:0,z:o.z+10})
    assert(move(0,-1,.8))
    assert(o.hit && o.damage===3)
    assert.equal(wave.bodyIndex,4)
    assert.deepEqual(records,[o])
  }
})

test('A canvas strike on a skiff leaves the mast and hull attached',()=>{
  const {world,p,move}=setup(2,false,-864)
  const o=world.at(-76.72,-864).boat
  speed(p,360)
  Object.assign(p,{x:o.x+2,z:o.z+.8,y:6,air:6})
  assert(move(0,-1,.8))
  assert(!o.hit && o.parts.some(a=>a[4]===.25) && !o.parts.some(a=>a[4]===3.6))
  assert(world.pressure.chips.some(a=>a.type==='sailCloth'))
  Object.assign(p,{x:o.x,z:o.z+.8})
  assert(move(0,-1,.8))
  assert(!o.hit && o.parts.every(a=>a[2]<2.5))
})

test('Each giant has independent contact, wake, displacement and rotation thresholds',()=>{
  for (const [,kind,age,z,x=0] of encounters) {
    const {world,p}=setup(age,false,z)
    world.refresh({x,z},age)
    const o=world.giants.filter(o=>o.type===kind).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0]
    world.giants=[o]
    if (kind==='meteor') o.cold=true
    const wave=world.pressure, limits=giantLimits(o)
    let count=0
    wave.record=()=>count++
    const obj={...o}
    const c=giantPose(o,0).m.elements
    Object.assign(p,{x:c[12],z:c[14]+55,y:c[13]-.86,v:83})
    const strike=kmh=>strikeGiants(world,p,0,-1,110,false,null,kmh)
    assert.equal(strike(limits.hit*MACH_KMH-.01),'blocked',kind)
    assert(!o.flight && !count,kind)
    assert.equal(strike(limits.hit*MACH_KMH),true,kind)
    assert(o.flight.direct && !o.flight.spin && count===1,kind)
    world.giants=[obj]
    const pass=m=>passGiants(world,p,1,false,m)
    Object.assign(p,{x:obj.x-5,z:obj.z+18,y:obj.y})
    if (limits.react) {
      pass(limits.react-.0001)
      assert(!obj.sway && !obj.flight,kind)
      pass(limits.react)
      assert(obj.sway && !obj.flight,kind)
      assert(giantPose(obj,.17).a.brace>giantPose(obj,.17,true).a.brace,kind)
      wave.time=2.1
      passGiants(world,p,0,false,0)
      assert(!obj.sway,kind)
    }
    pass(limits.lift-.0001)
    assert(!obj.flight && count===1,kind)
    pass(limits.lift)
    assert(obj.flight && !obj.flight.direct && count===2,kind)
    assert.equal(obj.flight.spin,limits.spin===limits.lift,kind)
    if (limits.spin>limits.lift) {
      for (const m of [limits.spin-.0001,limits.spin]) {
        const copy={...obj,flight:null,x:p.x+5,z:p.z-18,y:p.y}
        world.giants=[copy]
        pass(m)
        assert.equal(copy.flight.spin,m===limits.spin,kind)
      }
    }
  }
})

test('A heavier individual resists a wake that already lifts its smaller herd mate',()=>{
  for (const [age,contact,mach] of [[3,1100,2.2],[4,1540,2.75]]) {
    const {world,tile,p}=setup(age)
    const [small,large]=tile.movers.filter(o=>o.type==='animal')
    Object.assign(small,{size:1,x:-5,z:-12})
    Object.assign(large,{size:2.25,x:5,z:-12})
    assert.equal(directKmh(small),contact)
    assert.equal(directKmh(large),contact*1.5)
    const pass=m=>{
      speed(p,m*MACH_KMH)
      world.pressure.update(world,p,1/60,1,false)
    }
    pass(mach-.001)
    assert(small.alert && !small.flight && large.alert && !large.flight)
    pass(mach)
    assert(!small.alert && small.flight && large.alert && !large.flight)
    pass(mach*1.5)
    assert(!large.alert && large.flight && !large.flight.rate)
  }
})
