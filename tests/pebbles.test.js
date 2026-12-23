import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Matrix4 } from 'three'
import { World } from '../src/world.js'

function sample(x = 0, z = -1248, select = () => true) {
  const world = new World(new Scene())
  world.refresh({ x, z }, 0)
  const o = [...world.at(x, z).pebbles.values()].find(select)
  const a = o.part
  const p = { x: a[1], y: a[2], z: a[3], yaw: 0, game: 10, air: 0, age: 0, v: 10 }
  const step = (moved = 0, dt = 1 / 60, reduced = false) => world.draw(p, 0, dt, moved, reduced)
  const pose = () => {
    const matrix = new Matrix4()
    world.ground.types.stone.getMatrixAt(o.slot, matrix)
    return matrix
  }
  step(0, 0)
  return { world, o, a, p, step, pose }
}

test('Tiny desert stones tumble across the swept step and keep their resting pose on a rebuild', () => {
  const { world, o, a, p, step, pose } = sample()
  assert(a[5] <= 0.7)
  const start = pose()
  p.z -= 1.4
  step(2)
  assert(world.pebbles.active.has(o))
  const flying = pose()
  assert(!start.equals(flying) && a[3] < start.elements[14] && a[9] !== 0)
  step(0, 0)
  assert(flying.equals(pose()))
  for (let i = 0; i < 120; i++) step()
  assert(!world.pebbles.active.has(o))
  assert.equal(a[2], world.height(a[1], a[3]))
  const rest = pose()
  world.dirty = true
  step()
  assert(rest.equals(pose()) && !start.equals(rest))
})

test('Loose rock on a slope responds to gusts, respects clearance and settles against the terrain', () => {
  const { world, o, a, p, step, pose } = sample(0, -576)
  const start = pose()
  p.x -= 4
  step(1)
  assert(start.equals(pose()))
  p.game = 240
  p.air = 6
  step(1)
  assert(start.equals(pose()))
  p.air = 0
  step(1)
  assert(o.vx > 0)
  for (let i = 0; i < 120; i++) step()
  assert(!world.pebbles.active.has(o))
  assert(Math.abs(a[2] - world.height(a[1], a[3]) - o.rest) < 1e-6)
  assert.notEqual(a[2], p.y)
})

test('Reduced motion shortens the kick, and changing era discards active stones', () => {
  const full = sample(),
    quiet = sample()
  full.step(1)
  quiet.step(1, 1 / 60, true)
  assert(quiet.o.vy > 0 && quiet.o.vy < full.o.vy * 0.35)
  quiet.world.refresh(quiet.p, 3)
  quiet.step()
  assert.equal(quiet.world.pebbles.active.size, 0)
})

test('A pebble kicked off the beach sinks once with a small spray', () => {
  const { world, o, p, step } = sample(104, -810, o => Math.abs(o.part[1] - 104.35) < 0.1)
  p.game = 165
  step(1)
  for (let i = 0; i < 120; i++) step()
  assert(o.sunk && o.part[2] < 0)
  assert.equal(world.pressure.chipIndex, 7)
  assert(!world.pebbles.active.has(o))
})

test('Stone-shaped leaves and rolling pebbles can update the same GPU buffer on the same frame', () => {
  const { world, o, p, step } = sample()
  const tile = o.tile
  const tree = {
    type: 'tree',
    tile,
    x: p.x + 3,
    y: p.y,
    z: p.z - 2,
    h: 4,
    parts: [['stone', p.x + 3, p.y + 3, p.z - 2, 1, 1, 1, 0x228855]],
  }
  tile.objects.push(tree)
  world.dirty = true
  step()
  p.game = 240
  step(1)
  const ranges = world.ground.types.stone.instanceMatrix.updateRanges
  for (const slot of [tree.slots[0], o.slot]) assert(ranges.some(r => r.start === slot * 16 && r.count === 16))
})

test('A walking foot rolls a loose stone while a faster step kicks it up',()=>{
  const walk=sample(),run=sample()
  walk.p.game=0
  walk.step(.1)
  run.step(.1)
  assert.equal(walk.o.vy,0)
  assert(run.o.vy>0 && Math.abs(run.o.vz)>Math.abs(walk.o.vz))
})
