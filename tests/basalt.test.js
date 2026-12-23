import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { pace } from '../src/rules.js'
import { drawColumn, strikeColumn } from '../src/basalt.js'

// The same tile also contains a crystal cluster. Its airborne sections
// share this pool, so count the actual lids released by the columns.
const releasedCaps = wave => wave.blocks.slice(0,wave.blockIndex).filter(b=>b.type==='caprock').length

function row(single=false) {
  const world = new World(new Scene())
  world.refresh({x:0,z:0},6)
  const tile = world.at(0,0), wave = world.pressure
  world.tiles = new Map([['0,0',tile]])
  const o = tile.columns[2]
  if (single) tile.columns = [o]
  const p = {x:o.x-6,z:o.z+20,y:0,yaw:0,air:0,age:6}
  function pass(game,reduced=false,moved=1,dt=1/60) {
    Object.assign(p,{game,v:pace(game,6).v})
    wave.update(world,p,dt,moved,reduced)
  }
  const parts = ()=>{
    const a = []
    drawColumn({put:type=>a.push(type)},o)
    return a
  }
  return {p,wave,world,tile,o,pass,parts}
}

test('Basalt columns fit the original groups and have independent joints without adding colliders',()=>{
  const {world,tile,p} = row()
  assert.equal(tile.columns.length,5)
  assert.ok(new Set(tile.columns.map(o=>o.levels[1])).size>1)
  for (const [i,o] of tile.columns.entries()) {
    const [,x,y,z]=tile.landmarks[3*i+1]
    assert.equal(o.x,x)
    assert.equal(o.z,z)
    assert.ok(Math.abs(o.h+o.y-y)<1e-9)
    assert.ok(o.levels.every((h,j)=>!j || h>o.levels[j-1]))
    assert.ok(!tile.objects.includes(o))
  }
  world.draw(p,0)
  assert.equal(world.ground.types.caprock.count,5)
  assert.equal(world.ground.types.hotSeam.count,5)
})

test('The sonic front lifts each lid once, then different columns shear at different speeds',()=>{
  const {o,tile,pass,wave,parts}=row()
  pass(124)
  assert.ok(parts().includes('caprock'))
  pass(125)
  assert.ok(!parts().includes('caprock') && parts().includes('splitBasalt'))
  assert.equal(releasedCaps(wave),5)
  assert.equal(wave.bodyIndex,0)
  pass(161)
  assert.ok(tile.columns.some(c=>c.top<c.levels.length-1))
  assert.equal(o.top,o.levels.length-1)
  pass(193)
  assert.ok(o.top>1 && o.top<o.levels.length-1)
  pass(270)
  assert.equal(o.top,1)
  const released=wave.bodyIndex
  pass(300)
  assert.equal(wave.bodyIndex,released)
  assert.equal(releasedCaps(wave),5)
})

test('Neighbouring slabs pivot together before separating and scatter debris on landing',()=>{
  const {pass,wave,world,p,o}=row(true)
  pass(300)
  const first=wave.bodies[0], last=wave.bodies[wave.bodyIndex-1]
  assert.ok(last.arm>first.arm)
  assert.equal(first.x,o.x)
  pass(300,false,0,.09)
  assert.equal(first.angle,last.angle)
  assert.ok(last.x>first.x && first.x>o.x)
  pass(300,false,0,.26)
  assert.notEqual(first.angle,last.angle)
  world.draw(p,.35)
  assert.ok(!world.traffic.transform)
  const n=wave.chipIndex
  for (let i=0; i<160; i++) pass(300,false,0)
  assert.ok(wave.chipIndex>n)
  assert.ok(wave.bodies.every(b=>!b.o))
})

test('A glancing wave removes only the cap, a turn back can clear the base in the path',()=>{
  const {pass,p,o,parts,wave}=row(true)
  p.x=o.x-32
  pass(210)
  assert.ok(!o.capped && o.top===o.levels.length-1)
  p.yaw=Math.PI/2
  p.z=o.z
  pass(300)
  assert.equal(o.top,0)
  assert.deepEqual(parts(),['stone'])
  assert.equal(releasedCaps(wave),1)
})

test('Stationary, blocked and airborne passes spare columns and changing eras clears the debris',()=>{
  const {p,o,world,wave,pass}=row(true)
  pass(300,false,0)
  p.blocked=true
  pass(300)
  p.blocked=false
  p.air=10
  pass(300)
  assert.ok(o.capped)
  p.air=0
  pass(300,false,10)
  assert.ok(wave.impacts.lava.mesh.visible)
  const before=wave.blocks[0].life
  pass(300,false,0,0)
  assert.equal(wave.bodies[0].age,0)
  assert.equal(wave.blocks[0].life,before)
  world.refresh(p,7)
  world.draw(p,0)
  assert.ok(wave.bodies.every(b=>!b.o) && wave.fragments.every(c=>!c.life))
  assert.ok(!wave.impacts.lava.mesh.visible)
  assert.equal(world.tiles.size,0)
})

test('Reduced motion preserves damage while reducing debris count and spin',()=>{
  const full=row(true), low=row(true)
  full.pass(300)
  low.pass(300,true)
  assert.equal(full.o.top,low.o.top)
  assert.equal(full.wave.bodyIndex,low.wave.bodyIndex)
  assert.ok(low.wave.chipIndex<full.wave.chipIndex)
  assert.ok(low.wave.bodies[0].spin<full.wave.bodies[0].spin)
})

test('Striking cap, middle and foot in sequence opens only the contacted height',()=>{
 const {world,wave,p,o}=row(true)
 Object.assign(p,{x:o.x,z:o.z+1.9,y:o.y+o.h+1,game:120,v:52})
 const strike=()=>strikeColumn(world,o,p,0,-1,.8,false)
 const n=o.top
 assert(strike() && !o.capped && o.top===n)
 assert(!strike())
 p.y=o.y+o.levels[2]+1
 assert(strike())
 assert.equal(o.top,2)
 assert(!strike())
 p.y=o.y
 assert(strike()&&!o.top)
 assert(!strike())
 assert.equal(releasedCaps(wave),1)
 assert.equal(wave.bodyIndex,n-1)
})
