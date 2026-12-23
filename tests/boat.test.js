import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { pace } from '../src/rules.js'
import { contact } from '../src/contact.js'
import { shipHit } from '../src/ship.js'

function setup(age) {
  const world = new World(new Scene()),
    wave = world.pressure
  const p = { age, x: -76.72, z: -864, y: 0, yaw: 0, air: 0 }
  world.refresh(p, age)
  const o = world.at(p.x, p.z).boat
  p.x = o.x - 12
  p.z = o.z + 16
  function pass(game, moved = 1) {
    Object.assign(p, { game, v: pace(game, age).v })
    wave.update(world, p, 1 / 60, moved, false)
  }
  return { world, wave, o, p, pass }
}
test('Small boats roll at Mach 1.1, split at Mach 3.3 and hit the water in two pieces in each era', () => {
  for (const age of [0, 1, 2]) {
    const { world, wave, o, p, pass } = setup(age)
    pass(124)
    assert(!o.swell)
    pass(125)
    assert(o.swell && !o.hit)
    pass(185)
    assert(o.hit)
    const pieces = wave.bodies.filter(b => b.o === o)
    assert.deepEqual(
      pieces.map(b => b.kind),
      ['hull', 'hull'],
    )
    world.draw(p, 0)
    for (let i = 0; i < 64; i++) pass(90, 0)
    assert(pieces.every(b => b.landed))
    assert(wave.splashes.length >= 3)
  }
})
test('The upper cabin or canvas can be struck, but the surrounding air stays clear', () => {
  for (const age of [0, 1, 2]) {
    const { world, wave, o, p } = setup(age)
    Object.assign(p, { x: o.x + 1.5, y: age ? 8 : 3, z: o.z + (age ? 0.75 : 3), v: 44 })
    const hit = shipHit(o, p, 0, -0.9)
    assert(hit)
    assert(!shipHit(o, { ...p, x: o.x - 3 }, 0, -0.9))
    assert(contact(world, o, p, 0, -1, hit.axis, hit.t * 0.9, true, false))
    assert(o.hit && !wave.impacts.sparks.mesh.visible)
    assert(!shipHit(o, p, 0, -0.9))
  }
})
