import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { LIGHT, pace } from '../src/rules.js'
import { makeRunner } from '../src/runner.js'
import { FootSpray } from '../src/foot-spray.js'

function setup() {
  const runner = makeRunner(new Scene()), spray = new FootSpray()
  const p = { x: 4, y: 0, z: -950, yaw: 0, v: pace(LIGHT).v, game: LIGHT, age: 0, air: 0 }
  function tick({ wet = true, dt = 1/60, moving = true, reduced = false } = {}) {
    const ds = moving ? p.v * dt : 0
    p.x += Math.sin(p.yaw) * ds
    p.z -= Math.cos(p.yaw) * ds
    runner.rig.position.set(p.x, 0, p.z)
    runner.rig.rotation.y = -p.yaw
    const step = runner.animate(dt, moving, p.v, 0, 0, p.game, { clearance: p.air }, reduced)
    spray.update(p, runner, step, wet, ds, dt, reduced)
    return step
  }
  return { runner, spray, p, tick }
}

test('A light restart only sheds droplets, with fewer on reduced motion and low quality', () => {
  const counts = []
  for (const [reduced, low] of [[false,false],[false,true],[true,false]]) {
    const {spray, p} = setup()
    p.v = pace(82).v
    spray.scuff(p, new Vector3(p.x, 0, p.z), 1, reduced, low)
    assert(spray.mesh.visible)
    assert(!spray.kick.mesh.visible && spray.kick.age > .44)
    const g = spray.mesh.geometry
    counts.push(g.instanceCount)
    for (let i=0; i<g.instanceCount; i++) assert(g.attributes.velocity.getY(i) < 12)
  }
  assert(counts[0] > counts[1] && counts[1] > counts[2])
})

test('Water launches at alternating soles and follows the heading at contact', () => {
  const { runner, p, spray, tick } = setup()
  const point = new Vector3()
  const { source, velocity } = spray.mesh.geometry.attributes
  let previous, strikes = 0
  for (let i = 0; i < 90; i++) {
    p.yaw += .014
    const first = spray.next
    if (!tick()) continue
    assert(runner.footContact(point))
    assert.notEqual(previous, runner.stepSide)
    previous = runner.stepSide
    assert((point.x-p.x)*Math.cos(p.yaw)+(point.z-p.z)*Math.sin(p.yaw) > 0 === !previous)
    const k = first % source.count
    assert(Math.hypot(point.x-source.getX(k), point.z-source.getZ(k)) < .4)
    assert(velocity.getY(k) > 0)
    assert(velocity.getX(k)*Math.sin(p.yaw)-velocity.getZ(k)*Math.cos(p.yaw) > 0)
    strikes++
  }
  assert(strikes >= 7 && spray.next > source.count)
  assert.equal(spray.mesh.geometry.instanceCount, source.count)
})

test('Land, air, stopping, freezing and restart gate spray independently of the walls', () => {
  const { spray, p, tick } = setup()
  tick({ wet: false })
  p.air = 1
  tick()
  assert(!spray.mesh.visible)
  p.air = 0
  tick()
  assert(spray.mesh.visible)
  const time = spray.clock.value, count = spray.next
  tick({ moving: false, dt: 0 })
  assert.equal(spray.clock.value, time)
  tick({ moving: false })
  assert.equal(spray.next, count)
  for (let i = 0; i < 24; i++) tick({ moving: false })
  assert(!spray.mesh.visible)
  tick()
  assert(spray.mesh.visible)
  spray.reset()
  assert(!spray.mesh.visible && spray.mesh.geometry.instanceCount === 0)
})

test('Reduced motion retains a smaller splash and old droplets clear on dry eras', () => {
  const a = setup(), b = setup()
  a.tick()
  b.tick({ reduced: true })
  assert(b.spray.next > 0 && b.spray.next < a.spray.next)
  const first = spray => spray.mesh.geometry.attributes.velocity.getY(0)
  assert(first(b.spray) < first(a.spray))
  a.p.age = 6
  a.tick()
  assert(!a.spray.mesh.visible)
})

test('A moving inland wake sheds fine droplets between steps and stops feeding them in flight', () => {
  const { spray, p } = setup()
  p.game = 390
  p.v = pace(p.game).v
  const runner = { stepSide: 0, footContact: () => false }
  const tick = reduced => spray.update(p, runner, false, true, 1.4, 1/60, reduced, true)
  tick(true)
  assert(!spray.mesh.visible)
  tick(false)
  const count = spray.next
  assert(count > 0)
  const { source, velocity } = spray.mesh.geometry.attributes
  for (let i = 0; i < count; i++) {
    assert(source.getZ(i) > p.z && velocity.getY(i) > 0)
    assert(velocity.getW(i) < .03)
  }
  p.air = 1
  tick(false)
  assert.equal(spray.next, count)
})

test('High-speed spray leaves both sides between steps and falls behind the runner', () => {
  const runner = { stepSide: 0, footContact: () => false }
  function jets(game, reduced = false) {
    const { spray, p } = setup()
    const dt = 1/30
    p.game = game
    p.v = pace(game).v
    spray.update(p, runner, false, true, p.v*dt, dt, reduced)
    const { source, velocity, drop } = spray.mesh.geometry.attributes
    let left = 0, right = 0, rise = 0
    for (let i = 0; i < spray.next; i++) {
      if (drop.getX(i) !== 2) continue
      const cross = velocity.getX(i)
      if (cross < 0) left++
      else right++
      const age = spray.clock.value - source.getW(i)
      assert(age >= 0 && age <= dt)
      assert((source.getX(i) - p.x) * cross > 0)
      assert(source.getZ(i) + velocity.getZ(i) * age > p.z)
      rise += velocity.getY(i)
    }
    assert.equal(left, right)
    return { count: left + right, rise: rise / Math.max(1, left + right) }
  }
  assert.equal(jets(45).count, 0)
  assert.equal(jets(680, true).count, 0)
  const sonic = jets(120), fast = jets(360), nearLight = jets(680)
  assert(sonic.count > 0 && fast.count > sonic.count && nearLight.count > fast.count)
  assert(nearLight.rise > fast.rise && fast.rise > sonic.rise)
})

test('Only the sea switches off the continuous spray at light speed', () => {
  const runner = { stepSide: 0, footContact: () => false }
  function sprayAt(game, inland) {
    const { spray, p } = setup()
    p.v = pace(game).v
    p.game = game
    spray.update(p, runner, false, true, p.v/60, 1/60, false, inland)
    return spray.mesh.geometry.attributes.velocity.array
  }
  const sea = sprayAt(LIGHT - 1, false)
  assert.deepEqual(sea, sprayAt(LIGHT - 1, true))
  assert(sea[1] > sprayAt(390, false)[1])
  assert(sprayAt(LIGHT, false).every(v => v === 0))
  assert(sprayAt(LIGHT, true)[1] > 0)
})

const ocean = { at: () => ({ kind: 'sea' }) }
const shoe = new Vector3(3.87, .02, -949.7)

test('Sea push-off needs both the departure and the planted toe on open liquid sea', () => {
  const { spray, p } = setup()
  for (const change of [{ age: 3 }, { age: 6 }, { age: 7 }, { air: .2 }, { wall: {} }])
    assert(!spray.pushOff(ocean, { ...p, ...change }, shoe, .8, false, false))
  for (const kind of ['river', 'lake', 'beach', 'city']) {
    const shore = { at: x => ({ kind: x === p.x ? 'sea' : kind }) }
    assert(!spray.pushOff(shore, p, shoe, .8, false, false))
    assert(!spray.pushOff({ at: x => ({ kind: x === p.x ? kind : 'sea' }) }, p, shoe, .8, false, false))
  }
  assert(!spray.pushOff(ocean, p, shoe, .8, true, false))
  assert(!spray.pushOff(ocean, p, shoe, .1, false, false))
  assert(!spray.kick.mesh.visible && !spray.mesh.visible && !spray.next)
})

test('Sea impact stays behind while the moving toe splits the spray, then clears on its own', () => {
  const { spray, p, tick } = setup()
  const { kick } = spray
  assert(spray.pushOff(ocean, p, shoe, .8, false, false))
  const anchor = kick.mesh.position.clone()
  assert.equal(anchor.z, shoe.z)
  tick()
  assert(kick.toe.z < shoe.z)
  assert.deepEqual(kick.mesh.position, anchor)
  tick({ wet: false })
  assert(!kick.following && kick.mesh.visible)
  tick()
  assert(!kick.following)
  for (let i = 0; i < 34; i++) tick({ moving: false })
  assert(!kick.mesh.visible && !spray.mesh.visible)
  assert(spray.pushOff(ocean, p, shoe, .8, false, false))
  spray.reset()
  assert(!kick.mesh.visible && !spray.mesh.visible)
})

test('Sea spray throws water back and to both sides in a bounded pool at either quality', () => {
  const { spray, p } = setup()
  p.yaw = Math.PI / 2
  let full
  for (const low of [false, true]) {
    spray.reset()
    assert(spray.pushOff(ocean, p, shoe, .9, false, low))
    const { velocity } = spray.mesh.geometry.attributes
    const speeds = Array.from({ length: spray.next }, (_, i) => new Vector3().fromBufferAttribute(velocity, i))
    assert(speeds.some(v => v.x < 0) && speeds.some(v => v.x > 0))
    assert(speeds.some(v => v.z < 0) && speeds.some(v => v.z > 0))
    assert(speeds.every(v => v.y > 0))
    if (low) assert(spray.next < full)
    else full = spray.next
    assert(spray.next < velocity.count)
  }
})
