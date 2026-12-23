import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { makeRunner } from '../src/runner.js'
import { World } from '../src/world.js'
import { PressureWave } from '../src/pressure.js'
import { IceChips } from '../src/ice-chips.js'
import { pace } from '../src/rules.js'

const sheet = { at: () => ({ kind: 'lake', age: 3 }), tiles: new Map(), height: () => 0 }
const body = (game = 240) => ({
  x: 0, z: 0, y: 0, age: 3, air: 0, yaw: 0, running: true, game, v: pace(game).v,
})
const shoe = { stepSide: 0, footContact: out => { out.set(.2,0,0); return true } }

test('Alternating footfalls chip the ice at the actual shoe before Mach 1', () => {
  const runner = makeRunner(new Scene()), sole = new Vector3()
  const clock = { value: 0 }, chips = new IceChips(clock), p = body(65)
  const {origin,velocity,shape} = chips.mesh.geometry.attributes
  let previous, strikes = 0
  for (let frame=0; frame<90; frame++) {
    clock.value += 1/60
    p.z -= p.v/60
    runner.rig.position.set(p.x,0,p.z)
    const step = runner.animate(1/60,true,p.v,0,0,p.game,{clearance:0},false)
    const before = chips.next
    chips.foot(sheet,p,runner,step,p.v/60,false)
    if (!step) continue
    assert(runner.footContact(sole))
    assert.notEqual(previous,runner.stepSide)
    previous = runner.stepSide
    assert(chips.next > before)
    assert(Math.hypot(origin.getX(before)-sole.x,origin.getY(before)-sole.z) < .001)
    assert(velocity.getZ(before) < 0 && velocity.getY(before) > 0)
    assert(shape.getY(before) > .2*shape.getX(before))
    strikes++
  }
  assert(strikes > 4)
})

test('Pressure only lifts plates from the frozen side of a shore and preserves their heading', () => {
  const pressure = new PressureWave(), chips = pressure.impacts.ice, p = body()
  const bank = {...sheet, at: x => ({age:3, kind:x<0 ? 'forest' : 'lake'})}
  pressure.update(bank,p,1/30,10,false)
  const {origin,velocity} = chips.mesh.geometry.attributes
  assert(chips.mesh.visible)
  for (let i=0; i<chips.next; i++) assert(origin.getX(i)>0 && velocity.getX(i)>0)
  const before = chips.next
  const previous = velocity.array.slice(0,before*4)
  p.yaw = Math.PI/2
  pressure.update(sheet,p,1/30,10,false)
  assert(chips.next>before && velocity.getX(before)>0)
  assert.deepEqual(velocity.array.slice(0,before*4),previous)
  for (const state of [{air:.1},{wall:{}},{blocked:true},{game:119}]) {
    pressure.reset()
    pressure.update(sheet,{...p,...state},1/30,10,false)
    assert(!chips.mesh.visible)
  }
})

test('Frozen sea, river and lake break under a hard landing, snow and liquid water do not', () => {
  const world = new World(new Scene()), chips = world.pressure.impacts.ice
  for (const z of [-900,-1820,-2100]) {
    const p = {...body(),z}
    world.refresh(p,3,true)
    chips.land(world,p,.05,false)
    assert.equal(chips.next,0)
    chips.land(world,p,.93,false)
    const amount = chips.next
    assert(amount>20)
    chips.foot(sheet,p,shoe,true,1,false)
    assert.equal(chips.next,amount)
    world.refresh(p,4)
    chips.land(world,{...p,age:4},.93,false)
    assert(!chips.mesh.visible)
  }
  const p = {...body(),z:-1250}
  world.refresh(p,3)
  chips.land(world,p,1,false)
  assert(!chips.mesh.visible)
})

test('Ice stops emitting on release, stays frozen on pause and clears after one bounce and slide', () => {
  const pressure = new PressureWave(), chips = pressure.impacts.ice, p = body()
  pressure.update(sheet,p,1/30,10,false)
  const start = chips.clock.value, count = chips.next
  pressure.update(sheet,p,0,12,false)
  assert.equal(chips.clock.value,start)
  chips.foot(sheet,p,shoe,true,0,false)
  pressure.update(sheet,p,.12,0,false)
  assert(chips.mesh.visible && chips.next===count)
  pressure.update(sheet,p,1.1,0,false)
  assert(!chips.mesh.visible && !chips.mesh.geometry.instanceCount)
  chips.land(sheet,p,.8,false)
  const full = chips.next
  const up = chips.mesh.geometry.attributes.velocity.getY(0)
  pressure.reset()
  chips.land(sheet,p,.8,true)
  assert(chips.next<full && chips.next>0)
  assert(chips.mesh.geometry.attributes.velocity.getY(0)<up)
  const {origin} = chips.mesh.geometry.attributes
  for (let i=0; i<250; i++) pressure.update(sheet,p,1/30,12,false)
  assert.equal(chips.mesh.geometry.instanceCount,origin.count)
  assert.equal(chips.mesh.geometry.attributes.origin,origin)
  pressure.reset()
  assert(!chips.mesh.visible && !chips.next)
})
