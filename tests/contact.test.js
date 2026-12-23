import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contact } from '../src/contact.js'
import { PressureWave } from '../src/pressure.js'

function strike(type, { broken = true, reduced = false, age = 0, damage = 0 } = {}) {
  const world = { pressure: new PressureWave(), treeWind: { active: new Map() } }
  const o = { type, x: 5, y: 3, z: 4, w: 2, h: 6, d: 4, tile: { kind: 'city' }, color: 0x607080, damage }
  const p = { x: 3.3, y: 3, z: 3, game: broken ? 75 : 7, v: broken ? 41 : 8, age }
  contact(world, o, p, .8, -.6, 'x', .5, broken, reduced)
  const { pressure } = world
  const { dust, sparks } = pressure.impacts
  return { o, pressure, chips: pressure.chips.filter(c => c.life > 0), dust, sparks }
}

test('A glancing stop rebounds at the swept face without detaching the car or breaking glass', () => {
  const { o, pressure, chips, sparks } = strike('car', { broken: false })
  assert(!o.hit && !pressure.bodyIndex && sparks.mesh.visible)
  const { birth } = sparks.mesh.geometry.attributes
  assert(Math.abs(birth.getX(0) - 3.88) < .001)
  assert(Math.abs(birth.getZ(0) - 2.7) < .001)
  assert(chips.length && chips.every(c => c.type !== 'shard' && c.x < 4 && c.vx < 0))
})

test('Car and tree impacts keep the original moving model and scatter distinct materials', () => {
  const car = strike('car'), tree = strike('tree')
  for (const { pressure, o, dust } of [car, tree]) {
    const body = pressure.bodies[0]
    assert.equal(body.o, o)
    assert(body.vy > 0 && body.vx * .8 - body.vz * .6 > 0)
    assert(dust.mesh.visible)
  }
  assert(car.sparks.mesh.visible && car.chips.some(c => c.type === 'shard'))
  assert(!tree.sparks.mesh.visible && tree.chips.some(c => c.flutter))
  assert(tree.chips.some(c => !c.flutter && c.d > 4 * c.w))
})

test('Only intact modern facades throw glass, reduced motion keeps sparse debris without sparks', () => {
  const hasGlass = hit => hit.chips.some(c => c.type === 'shard')
  const normal = strike('tower'), reduced = strike('tower', { reduced: true })
  assert(hasGlass(normal) && hasGlass(reduced))
  assert(!hasGlass(strike('tower', { age: 2 })) && !hasGlass(strike('tower', { damage: 1 })))
  assert(!reduced.sparks.mesh.visible && reduced.chips.length < normal.chips.length)
  assert(reduced.dust.next < normal.dust.next)
})

test('Back-to-back impacts reuse the same buffer, expire and clear on restart', () => {
  const { pressure, sparks } = strike('car')
  const g = sparks.mesh.geometry, { birth } = g.attributes
  for (let i = 0; i < 20; i++) sparks.burst(i, 1, i, 0, -1, 40, 1, true, false)
  assert.equal(g.instanceCount, birth.count)
  assert.equal(g.attributes.birth, birth)
  pressure.impacts.update(.5)
  assert(!sparks.mesh.visible && !g.instanceCount)
  sparks.burst(1, 1, 1, 0, -1, 40, 1, false, true)
  pressure.reset()
  assert(!sparks.mesh.visible && !g.instanceCount && !pressure.impacts.dust.mesh.visible)
})
