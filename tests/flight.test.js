import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { GRAVITY, advanceHeight } from '../src/terrain.js'
import { Motion, landingForce } from '../src/motion.js'
import { makeRunner } from '../src/runner.js'
import { Effects } from '../src/effects.js'
import { env } from '../src/graphics.js'
import { LIGHT, MAX_SPEED } from '../src/rules.js'

test('First contact reports vertical velocity before matching the slope at any frame rate', () => {
  for (const hz of [24, 60, 120]) {
    for (const slope of [-6, 0, 6]) {
      const p = { y: 15, air: 15, fall: 3 }
      const time = (slope - 3 + Math.sqrt((3 - slope) ** 2 + 30 * GRAVITY)) / GRAVITY
      let hit = 0
      for (let i = 1; i <= 2 * hz; i++) {
        const speed = advanceHeight(p, -slope * i / hz, 1 / hz)
        if (!speed) continue
        hit++
        assert.ok(Math.abs(speed - (3 + GRAVITY * time)) < 1e-8)
        assert.ok(Math.abs(p.fall - Math.max(0, slope)) < 1e-8)
      }
      assert.equal(hit, 1)
    }
  }
})

test('Faster falls increase camera shake, with no repeated impacts on small ripples', () => {
  assert.equal(landingForce(70, .05), 0)
  assert.equal(landingForce(4, 10), 0)
  assert.equal(landingForce(200, 40), 1)
  const sample = (speed, reduced = false) => {
    const m = new Motion()
    assert.ok(m.land(landingForce(speed, 10)))
    m.updateFlight({ air: 0 }, .025, reduced)
    const shake = Math.abs(m.quake)
    assert.equal(m.land(.04), false)
    m.updateFlight({ air: 0 }, .32, reduced)
    assert.equal(m.quake, 0)
    return shake
  }
  const light = sample(20), hard = sample(70), reduced = sample(70, true)
  assert.ok(0 < light && light < hard)
  assert.equal(reduced, 0)
})

test('Running through takeoff and landing preserves the stride but skips airborne footfalls', () => {
  for (const speed of [30, MAX_SPEED]) {
    const m = new Motion()
    const runners = [new Scene(), new Scene()].map((scene) => {
      const hero = makeRunner(scene, () => ({ update() {}, reset() {} }))
      const joints = []
      hero.rig.traverse((o) => {
        if (o.isGroup) joints.push(o)
      })
      return (motion) => {
        const step = hero.animate(1 / 60, true, speed, 0.4, 0, 40, motion)
        hero.rig.updateMatrixWorld()
        return { step, pose: joints.flatMap((joint) => joint.matrixWorld.toArray()) }
      }
    })
    let skipped = 0,
      resumed = 0
    for (let i = 0; i < 180; i++) {
      const air = i >= 60 && i < 120 ? Math.min(i - 59, 120 - i) : 0
      if (i === 120) m.land(0.95)
      m.updateFlight({ air }, 1 / 60, false)
      const ground = runners[0]()
      const actual = runners[1](m)
      assert.deepEqual(actual.pose, ground.pose)
      assert.equal(actual.step, !air && ground.step)
      if (air && ground.step) skipped++
      if (i >= 120 && actual.step) resumed++
    }
    assert.ok(skipped >= 3 && resumed >= 3)
  }
})

test('Releasing at light speed tracks the fall and restart clears the landing impulse', () => {
  const m = new Motion()
  const p = { game: LIGHT, journey: LIGHT, multiplier: 1, age: 0, turn: 0, running: false, y: 4, air: 4, fall: 20 }
  m.updateFlight(p, .08, false)
  for (let i = 0; i < 4; i++) {
    advanceHeight(p, 0, .05)
    m.update(p, .05, 0, 24, false, 1, 0, 0)
    assert.equal(m.clearance, p.air)
  }
  assert.equal(m.clearance, 0)
  assert.equal(m.distance, 0)
  m.land(.8)
  m.updateFlight({ air: 0 }, .04, false)
  m.reset()
  assert.deepEqual(m, new Motion())
})

test('Landing reuses the particle pool and expires its surface wave, including on restart', () => {
  const fx = new Effects(new Scene())
  const world = { at: () => ({ kind: 'sea' }), height: () => 0 }
  const p = { x: 10, y: 0, z: -40, yaw: 0, age: 0, v: 30, running: false }
  const count = () => fx.pool.filter(item => item.life > 0).length
  const wave = env.landing.value
  fx.land(p, 1, world, false)
  assert.equal(count(), 40)
  fx.update(p, .04, 1, 'sea')
  assert.equal(wave.x, p.x)
  assert.equal(wave.y, p.z)
  assert.ok(wave.w > 0 && wave.z > 0)
  fx.update(p, .3, 1, 'sea')
  assert.equal(wave.w, 0)
  fx.land(p, 1, world, false)
  fx.clear()
  assert.equal(count(), 0)
  assert.equal(wave.w, 0)
  fx.land(p, 1, world, true)
  assert.ok(count() <= 8)
  assert.equal(wave.w, 0)
})
