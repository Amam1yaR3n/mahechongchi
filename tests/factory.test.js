import { strikeStack } from '../src/factory.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { pace } from '../src/rules.js'
import { drawDamage } from '../src/pressure.js'
import { contact } from '../src/contact.js'

function street(age=1) {
  const world = new World(new Scene())
  const p = {x:0,z:-3,y:0,air:0,yaw:0,age}
  world.refresh(p,age)
  const tile = world.at(0,0), wave = world.pressure, heard = []
  const o = tile.objects.find(a => a.x===22.7 && a.z===-22.7)
  world.tiles = new Map([['0,0',tile]])
  tile.objects = [o]
  tile.movers = []
  function pass(game,reduced=false) {
    Object.assign(p,{game,v:pace(game).v})
    wave.update(world,p,1/60,1,reduced,kind=>heard.push(kind))
  }
  return {world,wave,o,p,pass,heard}
}
function still(o) {
  const parts = []
  assert(drawDamage({put:(...a)=>parts.push(a)},o,false))
  return parts.map(a=>a[0])
}
function moving(wave) {
  const parts = []
  wave.draw({put:(...a)=>parts.push(a)})
  return parts
}

test('Industrial glazing, masonry and trusses fail in sequence without replaying earlier stages', () => {
  const {wave,o,pass,heard} = street()
  pass(150)
  assert(!o.damage)
  pass(165)
  assert(o.damage===1 && !o.hit)
  assert(still(o).includes('shattered') && still(o).includes('stack'))
  assert(wave.chips.some(c=>c.type==='sash'))
  const glass = wave.chips.filter(c=>c.type==='shard')
  assert(glass.length>0)
  pass(220)
  assert(o.damage===2 && !o.hit)
  assert(still(o).includes('truss') && still(o).includes('smoke'))
  assert(!still(o).includes('shattered'))
  assert(wave.blocks.some(c=>c.type==='masonry'))
  const sheets = wave.blocks.filter(c=>c.type==='sheet')
  assert(sheets.length && sheets.every(c=>c.gravity<40))
  pass(300)
  assert(o.damage===3 && o.hit)
  assert(!still(o).includes('stack') && !still(o).includes('smoke'))
  assert(wave.blocks.some(c=>c.type==='truss'))
  assert.equal(wave.blocks.filter(c=>c.type==='sheet').length,sheets.length)
  assert.equal(wave.chips.filter(c=>c.type==='shard').length,glass.length)
  pass(450)
  assert.deepEqual(heard,['glass','facade','collapse'])
  const modern=street(0), ancient=street(2)
  modern.pass(300)
  ancient.pass(220)
  assert(!modern.o.hit && ancient.o.hit)
})

test('The chimney tips from the original site, separates and loses its plume while stopped', () => {
  const {world,wave,o,p,pass} = street()
  pass(480)
  const stack=o.parts.find(a=>a[0]==='stack')
  const flues=()=>moving(wave).filter(a=>a[0]==='flue')
  const a=flues()
  assert(a.length>=4 && a.every(part=>part[1]===stack[1] && part[3]===stack[3]))
  wave.update(world,p,0,0,false)
  assert.deepEqual(flues(),a)
  wave.update(world,p,.16,0,false)
  const b=flues()
  assert(b[0][9]>0 && b.every(part=>part[9]===b[0][9]))
  wave.update(world,p,.29,0,false)
  assert(new Set(flues().map(part=>part[9])).size>=3)
  wave.update(world,p,.65,0,false)
  assert(!moving(wave).some(a=>a[0]==='smoke'))
  world.refresh(p,2)
  assert(!wave.bodies.some(a=>a.o) && !moving(wave).length)
})

test('A direct hit on a stripped mill opens the lane and does not respawn glass or roofing', () => {
  const {world,wave,o,p,pass} = street()
  pass(220)
  wave.reset(1)
  Object.assign(p,{x:o.x,z:o.z+o.d*.5+.55,v:38})
  assert(contact(world,o,p,0,-1,'z',.25,true,false))
  assert(world.dirty && o.hit && o.damage===3)
  assert(!wave.chips.some(c=>c.type==='shard') && !wave.blocks.some(c=>c.type==='sheet'))
  const bricks=wave.chips.filter(c=>c.type==='box')
  assert(bricks.some(c=>c.vx<0) && bricks.some(c=>c.vx>0))
  world.draw(p,0)
  for (const type of ['truss','flue','box'])
    assert(world.traffic.types[type].count>0)
})

test('Reduced motion keeps the same collapse with fewer pieces, less spin and no sparks', () => {
  const full=street(), quiet=street()
  full.pass(480)
  quiet.pass(480,true)
  assert(full.o.hit && quiet.o.hit)
  assert(quiet.wave.chipIndex<full.wave.chipIndex && quiet.wave.blockIndex<full.wave.blockIndex)
  assert(quiet.wave.bodies[0].rate<full.wave.bodies[0].rate)
  assert(full.wave.impacts.sparks.mesh.visible && !quiet.wave.impacts.sparks.mesh.visible)
})

test('An outlying mill is destructible on its own foundation, without duplicating scenery', () => {
  const world = new World(new Scene())
  const p = {x:0,z:-384,age:1,v:42}
  world.refresh(p,1)
  const tile=world.at(p.x,p.z), o=tile.objects.find(a=>a.type==='tower' && a.y>1)
  assert(o.landmark && tile.kind!=='city')
  assert(!tile.scenery.some(a=>o.parts.includes(a)))
  const stack=o.parts.find(a=>a[0]==='stack')
  assert(Math.abs(stack[2]-stack[5]*.5-o.y-o.h)<1e-6)
  Object.assign(p,{x:o.x,y:o.y,z:o.z+5.5})
  contact(world,o,p,0,-1,'z',.2,true,false)
  assert(o.hit && world.pressure.chips.some(c=>c.type==='sash'))
  assert(world.pressure.fragments.filter(c=>c.life>0).every(c=>c.floor===o.y))
})

test('A roof-level strike takes only the real chimney, leaving no invisible or duplicate shaft', () => {
  const world=new World(new Scene()), p={x:32.27,z:-989.05,age:1,game:90,v:45}
  world.refresh(p,1)
  const o=world.at(p.x,p.z).objects.find(o=>o.type==='tower' && Math.abs(o.x-p.x)<.1)
  const [,x,y,z,,h]=o.parts.find(a=>a[0]==='stack')
  const probe=(X,Y)=>strikeStack(world,o,{...p,x:X,y:Y,z:z+2.1},0,-1,1,false)
  assert(!probe(x+3,y) && !probe(x,y+h*.5+2))
  assert(probe(x,y))
  assert(!o.hit && o.parts.some(a=>a[0]==='tower'))
  assert(!probe(x,y))
  assert(!o.parts.some(a=>a[0]==='stack'||a[0]==='smoke'))
  world.draw(p,0)
  assert(world.traffic.types.flue.count && world.traffic.types.smoke.count)
  contact(world,o,p,0,-1,'z',.2,true,false)
  assert(o.hit)
  assert.equal(world.pressure.bodies.filter(b=>b.o===o).length,1)
})
