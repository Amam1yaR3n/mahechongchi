import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { lampHit, antennaHit, snapAntenna } from '../src/street.js'
import { contact } from '../src/contact.js'

function setup() {
  const world = new World(new Scene())
  world.refresh({ x: 0, z: 0 }, 0)
  return { world, tile: world.at(0, 0) }
}

test('The arm of each lamp follows the slope and only the pole blocks the sidewalk', () => {
  const { world, tile } = setup()
  for (const o of tile.objects.filter(o => o.lamp)) {
    const probe = (u, y) => lampHit(o, { x: o.x - Math.sign(o.x) * u, y, z: o.z + 0.68 }, 0, -0.8)
    assert(probe(0, 0))
    assert(!probe(1, 0))
    assert(probe(0.9, 6.25))
    assert(!probe(0.9, 6.58))
    const hit = probe(2, 6.51)
    assert(hit)
    contact(
      world,
      o,
      { x: o.parts[3][1], y: 6.51, z: o.z + 0.68, age: 0, v: 40 },
      0,
      -1,
      hit.axis,
      0.8 * hit.t,
      true,
      false,
      hit,
    )
    assert(o.hit && !probe(2, 6.51))
  }
})

test('Traffic lights cover their signal head and crossbar but leave the road open below', () => {
  const { tile } = setup()
  const signals = tile.objects.filter(o => o.signal)
  assert.equal(signals.length, 4)
  for (const o of signals) {
    const probe = (u, y) => lampHit(o, { x: o.x - Math.sign(o.x) * u, y, z: o.z + 0.7 }, 0, -0.9)
    assert(probe(4.35, 4.4))
    assert(probe(2.25, 5.2))
    assert(!probe(4.35, 0))
    assert(!probe(2.25, 3))
    assert(!probe(4.35, 5.7))
  }
})

test('A rooftop antenna separates once and preserves both roof and wall', () => {
  const { world, tile } = setup()
  const o = tile.objects.find(o => o.antenna),
    part = o.antenna
  const [, x, y, z] = part
  const p = { x, y, z: z + 0.71, v: 50 }
  assert(antennaHit(o, p, 0, -0.8))
  assert(!antennaHit(o, { ...p, x: x + 0.8 }, 0, -0.8))
  assert(!antennaHit(o, { ...p, y: y + 4 }, 0, -0.8))
  for (let i = 0; i < 2; i++) snapAntenna(world, o, p, 1, 0, 0, -1, false)
  assert(!o.hit && !o.parts.includes(part) && !antennaHit(o, p, 0, -0.8))
  assert.equal(world.pressure.blockIndex, 1)
  assert.equal(world.pressure.blocks[0].y, y)
})

test('An antenna on a punched-through high-rise still catches a rooftop gust', () => {
  const { world, tile } = setup()
  const o = tile.objects.find(o => o.antenna && o.roof)
  o.hit = true
  const [, x, y, z] = o.antenna
  const p = { age: 0, game: 200, v: 62, yaw: 0, x, y, z: z + 0.65, air: 0 }
  assert(antennaHit(o, p, 0, -0.9))
  world.draw(p, 0)
  world.pressure.update(world, p, 1 / 60, 1, false)
  assert(!o.antenna && o.hit && o.damage !== 3)
  assert(!antennaHit(o, p, 0, -0.9))
})
