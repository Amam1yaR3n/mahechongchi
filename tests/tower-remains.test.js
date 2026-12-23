import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { drawPosts, remnantHit, breakRemnant } from '../src/tower-remains.js'

function setup() {
  const world = new World(new Scene())
  world.refresh({ x: 39.7, z: 39.7 }, 0)
  const o = world.at(39.7, 39.7).objects.find(a => a.x === 39.7 && a.z === 39.7 && a.type === 'tower')
  o.hit = true
  const p = { x: o.x, z: o.z + 12, y: 0, v: 45 }
  const probe = () => remnantHit(o, p, 0, -24)
  const strike = () => breakRemnant(world, o, probe(), p, 0, -1, false)
  function count() {
    let n = 0
    drawPosts(
      {
        put() {
          n++
        },
      },
      o,
    )
    return n
  }
  return { world, o, p, probe, strike, count }
}

test('Punch-through leaves a clear ground passage and four independent corner posts', () => {
  const { world, o, p, probe, strike, count } = setup()
  assert.equal(probe(), null)
  assert.equal(count(), 4)
  p.x += o.w * 0.5 - 0.68
  const first = probe().post
  strike()
  assert(first.hit && count() === 3)
  assert.notEqual(probe().post, first)
  strike()
  assert.equal(o.damage, 3)
  assert(!probe())
  assert(world.pressure.blocks.some(b => b.life > 0))
  assert(world.pressure.blocks.filter(b => b.life > 0).every(b => b.y > 7))
})

test('The upper floors collapse on contact but a jump above the roof is clear', () => {
  const { o, p, probe, strike } = setup()
  p.y = o.h + 1
  assert(!probe())
  p.y = 9
  assert(probe())
  strike()
  assert(o.damage === 3 && !probe())
})

test('A stripped shell has gaps between the core, columns and slabs', () => {
  const { o, p, probe } = setup()
  o.damage = 2
  p.x = o.x + o.w * 0.35
  p.y = 8
  assert(!probe())
  p.y = 7 + o.roof / Math.ceil(o.roof / 3.4) - 0.12
  assert(probe())
})

test('The top of the runner can clip a suspended floor while the feet are still clear', () => {
  const { o, p, probe } = setup()
  p.y = 5.3
  assert(!probe())
  p.y = 5.4
  assert(probe())
  o.damage = 2
  p.x = o.x + o.w * 0.35
  p.y = 7
  assert(!probe())
  p.y = 7 + o.roof / Math.ceil(o.roof / 3.4) - 1.8
  assert(probe())
})
