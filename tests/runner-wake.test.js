import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { makeRunner } from '../src/runner.js'
import { Wake } from '../src/speed.js'

function setup(speed) {
  const runner = makeRunner(new Scene()), wake = new Wake()
  const p = { v: speed, yaw: 0, age: 0, air: 0 }
  const m = { trail: 1, energy: 1, sonic: 1, drive: 1, time: 0, distance: 0 }
  runner.rig.position.set(83000, 3, -52000)
  function frame(dt, moving = true, reduced = false, ground) {
    const moved = moving ? dt * p.v : 0
    m.time += dt
    m.distance += moved
    m.drive = Number(moving)
    runner.rig.position.x += Math.sin(p.yaw) * moved
    runner.rig.position.z -= Math.cos(p.yaw) * moved
    runner.rig.rotation.set(.08, -p.yaw, 0, 'YXZ')
    runner.animate(dt, moving, p.v, .28, 0, 360, m, reduced)
    wake.update(runner.rig.position, p, m, moved, reduced, runner, ground)
  }
  return { runner, wake, p, m, frame }
}

test('Both waist roots and both heels follow the posed runner through turns and ring wraparound', () => {
  const anchors = Array.from({length: 4}, () => new Vector3())
  for (const fps of [24, 60, 120]) {
    const { runner, wake, p, frame } = setup(79)
    const feet = new Set()
    const stride = (wake.path.length + 1) * 4
    for (let i = 0; i < fps * 2; i++) {
      p.yaw = i / fps
      frame(1 / fps)
      if (!wake.mesh.visible) continue
      const foot = runner.wakeSources(anchors)
      if (foot >= 0) {
        feet.add(foot)
        assert.equal(wake.sections.getW(stride * 2 + foot * 2), 1)
      }
      for (let k = 0; k < 4; k++) {
        const j = (k >= 2 ? 2 * stride : 0) + (k % 2) * 2
        const centre = new Vector3().fromBufferAttribute(wake.positions, j)
          .lerp(new Vector3().fromBufferAttribute(wake.positions, j + 1), .5)
        assert(centre.distanceTo(anchors[k]) < 1e-6)
      }
      assert(wake.positions.array.every(Number.isFinite))
    }
    assert.equal(feet.size, 2)
    assert(wake.count === wake.path.length)
    // The outer eddy has real vertical separation from the core.
    assert([8, 12, 16, 20].some(j => Math.abs(wake.positions.getY(j) - wake.positions.getY(j + stride)) > .05))
  }
})

test('A full path can wrap exactly to zero while reading an older heel pose', () => {
  const { frame, wake, p } = setup(60)
  frame(1/60)
  for (let i = 0; i < 12; i++) frame(1/60)
  assert.equal(wake.index, 0)
  assert.equal(wake.count, wake.path.length)
  const sample = wake.path[39], previous = sample.sources.map(v => v.clone())
  p.yaw = 1.2
  frame(1/60)
  assert.deepEqual(sample.sources, previous)
})

test('Loose terrain quiets the wake, a stop releases it and reduced motion keeps only the core', () => {
  const { frame, wake, m } = setup(80)
  for (let i = 0; i < 12; i++) frame(1/60)
  const full = wake.mesh.geometry.drawRange.count
  assert.equal(wake.u.power.value, 1)
  frame(1/60, true, false, { loose: true })
  const first = wake.u.power.value
  assert(first < 1 && first > .66)
  for (let i = 0; i < 15; i++) frame(1/60, true, false, { liquid: true })
  assert(wake.u.power.value < first)
  const index = wake.index
  frame(1/60, false)
  assert(wake.u.coast.value > 0)
  assert.equal(wake.index, index)
  frame(1/60, true, true)
  assert.equal(wake.mesh.geometry.drawRange.count, full / 3)
  assert.equal(wake.u.flowTime.value, 0)
  assert(!wake.sparks.mesh.visible)
  m.trail = 0
  frame(1/60, false)
  assert(!wake.mesh.visible)
  assert.equal(wake.count, 0)
})
