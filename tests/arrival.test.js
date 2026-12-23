import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { SIZE, key, tileAt } from '../src/rules.js'
import { World } from '../src/world.js'
import { bakeSurface } from '../src/landscape.js'

test('Arrival stays offstage until the cut, inheriting even last-frame destruction', () => {
  const world = new World(new Scene())
  const p = { x: 0, z: -13 * SIZE, age: 0, yaw: 0, v: 396, untilSwap: .05 }
  world.refresh(p, 0)
  const old = world.at(p.x, p.z)
  const plant = old.objects.find(o => o.type === 'cactus')
  for (let i = 0; i < 25; i++) {
    world.prepareArrival(p)
    assert.equal(world.arrival.size, i+1)
    assert.equal(world.at(p.x, p.z), old)
  }
  const ready = world.arrival.get(key(0, -13))
  assert.deepEqual(ready.surface, bakeSurface(ready))
  plant.hit = true
  world.refresh(p, 1)
  assert.equal(world.at(p.x, p.z), ready)
  assert.equal(ready.grid, old.grid)
  assert(ready.objects.find(o => o.x === plant.x && o.z === plant.z).hit)
  assert.equal(world.arrival.size, 0)
})

test('Changing heading invalidates predictions, and a restart discards them', () => {
  const world = new World(new Scene())
  const p = { x: 0, z: 33, age: 1, yaw: 0, v: 396, untilSwap: 1.8 }
  world.refresh(p, 1)
  for (let i = 0; i < 26; i++) world.prepareArrival(p)
  assert.equal(world.arrival.size, 25)
  p.yaw = Math.PI/2
  world.prepareArrival(p)
  assert.equal(world.arrival.size, 1)
  const i = tileAt(p.x+p.v*p.untilSwap)
  const tile = [...world.arrival.values()][0]
  assert(Math.abs(tile.i-i)<=2)
  world.refresh(p, 1, true)
  assert.equal(world.arrival.size, 0)
})

test('A missed prediction falls back to live coordinates, including entry into space', () => {
  const world = new World(new Scene())
  const p = { x: 0, z: 33, age: 5, yaw: 0, v: 396, untilSwap: 2 }
  world.refresh(p, 5)
  world.prepareArrival(p)
  world.refresh(p, 6)
  assert.equal(world.at(p.x,p.z).age, 6)
  assert.equal(world.arrival.size, 0)
  p.age = 6
  world.prepareArrival(p)
  assert.equal(world.arrival.size, 0)
  world.refresh(p, 7)
  assert.equal(world.tiles.size, 0)
})
