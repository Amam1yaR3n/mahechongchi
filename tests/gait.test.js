import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { makeRunner } from '../src/runner.js'
import { LIGHT, MAX_SPEED, pace } from '../src/rules.js'

function setup() {
  let legs
  const hero = makeRunner(new Scene(), ({ limbs }) => {
    legs = limbs
    return { update() {}, reset() {} }
  })
  const pose = (dt, speed, turn = 0, running = true) => {
    const step = hero.animate(dt, running, speed, turn, 0, 720)
    hero.rig.updateMatrixWorld()
    return step
  }
  return { hero, legs, pose }
}

// Sample the actual mesh so an ankle above ground can't hide a buried toe.
function sole({ foot }) {
  const mesh = foot.children.find((o) => o.isMesh)
  const vertices = mesh.geometry.attributes.position
  const point = new Vector3()
  let y = Infinity,
    z = Infinity
  for (let i = 0; i < vertices.count; i++) {
    point.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld)
    // The front of the shoe above the sole can project past the toe.
    if (point.y < y - 1e-6) z = point.z
    else if (point.y < y + 1e-6) z = Math.min(z, point.z)
    y = Math.min(y, point.y)
  }
  return { y, z }
}

test('Footfalls alternate at ground contact without clipping or locking the knee', () => {
  for (const speed of [1.8, 7, 52, 132, MAX_SPEED]) {
    for (const turn of [-1, 0, 1]) {
      const { legs, pose } = setup()
      let previous,
        count = 0,
        flight = 0
      for (let i = 0; i < 360; i++) {
        const step = pose(1 / 120, speed, turn)
        const [left, right] = legs.map(sole)
        assert.ok(Math.min(left.y, right.y) > -0.0001)
        assert.ok(legs.every(({ calf }) => calf.rotation.x < -0.1 && calf.rotation.x > -2.7))
        if (i < 120) continue
        if (Math.min(left.y, right.y) > 0.01) flight++
        if (step) {
          assert.ok(Math.min(left.y, right.y) < 0.005)
          assert.ok(Math.max(left.y, right.y) > 0.03)
          const side = left.y < right.y ? 'left' : 'right'
          assert.notEqual(side, previous)
          previous = side
          count++
        }
      }
      assert.ok(count >= 5 && count <= 29)
      if (speed >= 7) assert.ok(flight > 30 && flight < 135)
    }
  }
})

test('Stride frequency and lean build through light speed while the chest stays lifted', () => {
  let previousSteps = 0,
    previousLean = 0
  for (const speed of [1.8, 8, 52, pace(LIGHT).v, MAX_SPEED]) {
    const { legs, pose } = setup()
    const body = legs[0].arm.parent
    let steps = 0,
      lean = 0
    for (let i = 0; i < 600; i++) {
      const step = pose(1 / 120, speed)
      if (i < 120) continue
      if (step) steps++
      lean -= body.rotation.x / 480
      assert.ok(legs.every(({ arm }) => arm.getWorldPosition(new Vector3()).y > body.parent.position.y + 0.22))
    }
    assert.ok(steps > previousSteps && lean > previousLean)
    previousSteps = steps
    previousLean = lean
  }
  assert.ok(previousSteps >= 56 && previousLean > 0.85)
})

test('Top speed sustains over 14 steps per second at different frame rates', () => {
  for (const fps of [24, 30, 60, 120]) {
    const { pose } = setup()
    for (let i = 0; i < fps; i++) pose(1 / fps, MAX_SPEED)
    let steps = 0
    for (let i = 0; i < 5 * fps; i++) {
      if (pose(1 / fps, MAX_SPEED)) steps++
    }
    assert.ok(steps >= 71 && steps <= 72)
  }
})

test('At a steady run the planted toe stays in place as the heel rises', () => {
  const { legs, pose } = setup()
  const dt = 1 / 120,
    speed = 4
  let previous,
    samples = 0
  for (let i = 0; i < 240; i++) {
    pose(dt, speed)
    if (i < 120) continue
    const toe = sole(legs[0])
    if (previous?.y < 1e-5 && toe.y < 1e-5) {
      assert.ok(Math.abs(toe.z - previous.z - speed * dt) < 0.001)
      samples++
    }
    previous = toe
  }
  assert.ok(samples > 20)
})

test('Sprint leans forward and reaches into a long stride with the opposite arm leading', () => {
  const {
    legs: [left, right],
    pose,
  } = setup()
  const body = left.arm.parent
  const z = (joint) => joint.getWorldPosition(new Vector3()).z
  for (const speed of [8, 114, MAX_SPEED]) {
    let widest = 0
    for (let i = 0; i < 240; i++) {
      pose(1 / 120, speed)
      if (i < 120) continue
      assert.ok(-body.rotation.x > (speed === 8 ? 0.55 : 0.72))
      const spread = z(right.foot) - z(left.foot)
      if (spread > widest) widest = spread
      if (Math.abs(spread) > 1.2) {
        assert.ok((z(left.elbow) - z(right.elbow)) * Math.sign(spread) > 0.3)
      }
    }
    assert.ok(widest > 1.2)
  }
})

test('Backswing drives behind the shoulder with the forearm visible from the rear', () => {
  const camera = new PerspectiveCamera(66, 1, 0.1, 500)
  camera.position.set(0, 1.85, 4.42)
  camera.rotation.x = -0.051
  camera.updateMatrixWorld()
  for (const speed of [8, 132, MAX_SPEED]) {
    for (const turn of [-1, 0, 1]) {
      const { legs, pose } = setup()
      const extended = new Set()
      for (let i = 0; i < 240; i++) {
        pose(1 / 120, speed, turn)
        if (i < 120) continue
        for (const { s, arm, elbow } of legs) {
          const shoulder = arm.getWorldPosition(new Vector3())
          const tip = elbow.getWorldPosition(new Vector3())
          const depth = tip.z - shoulder.z
          if (depth < 0.2) continue
          const hand = new Vector3(0, -0.35, 0).applyMatrix4(elbow.matrixWorld)
          // At the end of the drive the hand comes forward and in towards the waist.
          if (!turn && depth > 0.29) {
            assert.ok(hand.z < tip.z - 0.07)
            assert.ok(s * (tip.x - hand.x) > 0.025)
          }
          shoulder.project(camera)
          tip.project(camera)
          hand.project(camera)
          const drop = shoulder.y - tip.y
          const spread = s * (tip.x - shoulder.x)
          // A near-horizontal upper arm hides the forearm behind the elbow.
          assert.ok(drop > 0.025 && spread < 1.5 * drop)
          assert.ok(tip.y - hand.y > 0.055)
          if (depth > 0.27 && spread > 0.03) extended.add(s)
        }
      }
      assert.equal(extended.size, 2)
    }
  }
})

test('The heel rises after push-off', () => {
  for (const speed of [8, 114]) {
    const { legs, pose } = setup()
    for (const { foot, calf } of legs) {
      let extended = false,
        recovered = false
      for (let i = 0; i < 240; i++) {
        pose(1 / 120, speed)
        if (i < 120) continue
        const ankle = foot.getWorldPosition(new Vector3())
        if (ankle.z > 0.7 && calf.rotation.x > -0.55) extended = true
        if (extended && ankle.y > 0.67 && ankle.z > 0.45 && calf.rotation.x < -1) recovered = true
      }
      assert.ok(recovered)
    }
  }
})

test('Run and resume keep the same pose across frame rates and a time freeze', () => {
  let reference
  for (const fps of [30, 60, 120]) {
    const { hero, legs, pose } = setup()
    const joints = () =>
      legs.flatMap(({ arm, elbow, calf, foot }) =>
        [arm, elbow, calf, foot].flatMap((joint) => joint.matrixWorld.toArray()),
      )
    for (let i = 0; i < fps; i++) pose(1 / fps, 114, 0.6)
    const frozen = joints()
    assert.equal(pose(0, 114, 0.6, false), false)
    assert.deepEqual(joints(), frozen)
    for (let i = 0; i < fps / 2; i++) pose(1 / fps, 114, 0.6)
    const resumed = joints()
    if (reference) resumed.forEach((x, i) => assert.ok(Math.abs(x - reference[i]) < 1e-8))
    reference = resumed
    hero.reset()
    for (let i = 0; i < fps; i++) pose(1 / fps, 114, 0.6)
    assert.deepEqual(joints(), frozen)
    for (let i = 0; i < fps; i++) assert.equal(pose(1 / fps, 52, 0, false), false)
    assert.ok(legs.every((leg) => sole(leg).y < 0.005))
  }
})

test('A stop settles into a tall stance with relaxed arms at every retained speed', () => {
  for (const speed of [1.8, pace(360).v, MAX_SPEED]) {
    const { hero, legs, pose } = setup()
    for (let i = 0; i < 60; i++) pose(1/60, speed)
    const hips = legs[0].thigh.parent
    for (let i = 1; i <= 240; i++) {
      hero.animate(1/60, false, speed, 0, 0, 360, { stopTime: i/60 })
      if (i < 30 || i % 10) continue
      hero.rig.updateMatrixWorld()
      assert(hips.position.y > .96 && Math.abs(hips.position.x) < .025)
      for (const leg of legs) {
        const hand = new Vector3(0, -.37, 0).applyMatrix4(leg.elbow.matrixWorld)
        assert(hand.y < hips.position.y && Math.abs(hand.z) < .1)
        assert(Math.abs(sole(leg).y) < .002)
        const up = new Vector3(0, 1, 0).transformDirection(leg.foot.matrixWorld)
        assert(up.y > .999)
      }
    }
  }
})

test('Restart drives the opposite fist and knee directly from standing', () => {
  for (const fps of [30, 60, 120]) {
    const { hero, legs, pose } = setup()
    const dt = 1 / fps, speed = pace(360).v
    const [rear, lead] = legs
    const hips = rear.thigh.parent
    const hand = limb => new Vector3(0, -.37, 0).applyMatrix4(limb.elbow.matrixWorld)
    for (let i = 0; i < fps; i++) pose(dt, speed)
    for (let i = 1; i <= fps*.6; i++)
      hero.animate(dt, false, speed, 0, 0, 360, { stopTime: i*dt })
    hero.rig.updateMatrixWorld()
    const ready = hips.position.y
    assert(ready > .96 && Math.abs(hand(lead).z - hand(rear).z) < .1)
    for (const leg of legs) assert(Math.abs(sole(leg).y) < .002)
    for (let i = 1; i <= fps*.2; i++) {
      hero.animate(dt, true, speed, 0, 0, 360, { launch: .55, launchAge: i*dt }, false, 1.78, true)
      hero.rig.updateMatrixWorld()
      for (const leg of legs) assert(sole(leg).y > -.0001)
      if (i === fps/30) {
        assert(rear.calf.rotation.x > -.45 && rear.calf.rotation.x < -.1)
        assert(lead.calf.getWorldPosition(new Vector3()).x > .27)
      }
      if (i === fps/15) {
        assert(hips.position.y < ready - .08)
        assert(hand(rear).z < hand(lead).z - .87)
        assert(hand(lead).x - hand(rear).x > .9)
      }
    }
  }
})

test('Reduced motion and a midair restart leave the regular gait unchanged', () => {
  for (const reduced of [true, false]) {
    const a = setup(), b = setup()
    const motion = { clearance: reduced ? 0 : 1, stopTime: .5, launch: 0 }
    for (let i = 0; i <= 12; i++) {
      motion.launchAge = i/60
      motion.launch = i ? .9 : 0
      for (const entry of [a,b]) {
        entry.hero.animate(1/60, i>0, 175, 0, 0, LIGHT, motion, reduced, 1.78, entry === a)
        entry.hero.rig.updateMatrixWorld()
      }
      for (let j = 0; j < 2; j++)
        for (const bone of ['foot', 'calf', 'elbow'])
          assert.deepEqual(a.legs[j][bone].matrixWorld.elements, b.legs[j][bone].matrixWorld.elements)
    }
  }
})
