import { shoreDistance } from '../src/terrain.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Matrix4 } from 'three'
import { World } from '../src/world.js'

function field(kind, z) {
  const world = new World(new Scene())
  world.refresh({ x: 0, z }, 0)
  const o = [...world.tiles.values()].flatMap(tile => [...(tile.cover?.values() ?? [])]).find(o => o.kind === kind)
  assert(o, kind)
  const p = { x: o.x, y: o.y, z: o.z, age: 0, air: 0, yaw: 0, game: 10, v: 10 }
  world.refresh(p, 0)
  const step = (dt = 1 / 60, moved = 0.4, reduced = false) => world.draw(p, 0, dt, moved, reduced)
  step(0, 0)
  function pose() {
    const m = new Matrix4()
    world.ground.types[o.parts[0][0]].getMatrixAt(o.slots[0], m)
    return m
  }
  return { world, o, p, step, pose }
}

test('A direct footfall flattens grass and the wake parts it sideways before it springs back', () => {
  const { world, o, p, step, pose } = field('grass', -384)
  const before = pose()
  step()
  const pressed = pose()
  assert(!before.equals(pressed) && world.treeWind.active.get(o).z < 0)
  step(0, 0)
  assert(pressed.equals(pose()))
  for (let i = 0; i < 120; i++) step(1 / 60, 0)
  assert(before.equals(pose()))
  p.x -= 4
  step()
  assert(!world.treeWind.active.has(o))
  p.game = 180
  step()
  assert(world.treeWind.active.get(o).x > 0)
})

test('Bank reeds grow in triplets on dry ground and flex under a passing wake', () => {
  const { world, o, p, step, pose } = field('reed', -14688)
  const stems = [...o.tile.cover.values()].filter(a => a.kind === 'reed')
  assert(stems.length >= 3 && stems.length % 3 === 0)
  for (const stem of stems) {
    assert(Math.abs(stem.y - world.height(stem.x, stem.z)) < 1e-6)
    assert(shoreDistance(stem.tile.land, stem.x, stem.z) < 0)
  }
  const rest = pose()
  p.x -= 2
  p.game = 150
  step()
  assert(world.treeWind.active.get(o).x > 0)
  assert(!rest.equals(pose()))
  for (let i = 0; i < 120; i++) step(1 / 60, 0)
  assert(rest.equals(pose()))
  p.x = o.x
  p.game = 10
  step()
  assert(world.treeWind.active.get(o).z < 0)
  world.refresh(p, 3)
  assert.equal(world.treeWind.active.size, 0)
  assert(![...(world.at(p.x, p.z).cover?.values() ?? [])].some(a => a.kind === 'reed'))
})

test('Shrubs keep a stiff root and shed one spray per contact, including on snow', () => {
  const { world, o, p, step, pose } = field('shrub', -576)
  const rest = pose()
  p.air = 3
  step()
  assert(rest.equals(pose()))
  p.air = 0
  step()
  assert(!rest.equals(pose()))
  const bend = world.treeWind.active.get(o)
  assert(bend.tz < 0 && bend.tz > -0.6)
  const count = world.pressure.chipIndex
  assert(count >= 4 && world.pressure.chips[0].flutter)
  step()
  assert.equal(world.pressure.chipIndex, count)
  world.refresh(p, 3)
  p.age = 3
  const snow = [...world.at(o.x, o.z).cover.values()].find(a => a.x === o.x && a.z === o.z)
  assert.equal(snow.kind, 'shrub')
  step(1 / 60, 0.4, true)
  const quiet = world.treeWind.active.get(snow)
  assert(quiet.z < 0 && Math.abs(quiet.tz) < Math.abs(bend.tz) * 0.3)
  assert.equal(world.pressure.chipIndex, 0)
})

test('A slow brush bends a shrub without tearing leaves, then a run sheds them once',()=>{
  const {world,o,p,step}=field('shrub',-576)
  p.game=5
  step()
  const state=world.treeWind.active.get(o)
  const slight=Math.hypot(state.tx,state.tz)
  assert(slight>0 && !state.shed)
  p.game=10
  step()
  assert(state.shed && Math.hypot(state.tx,state.tz)>slight)
})
