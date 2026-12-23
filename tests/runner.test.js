import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { makeRunner } from '../src/runner.js'

function setup() {
  const hero = makeRunner(new Scene())
  const mesh = hero.rig.getObjectByName('wind')
  const vertices = mesh.geometry.attributes.position
  function pose({ frames = 1, drive = 1, speed = 100, turn = 0, rise = 0, dt = 1 / 60, aspect = 1.6 } = {}) {
    for (let i = 0; i < frames; i++) {
      hero.animate(dt, drive > 0, speed, turn, 0, 725, { drive, rise }, false, aspect)
    }
    // Use the center of each edge so twisting the cloth doesn't count as steering.
    const centerX = (i) => (vertices.getX(i) + vertices.getX(i + 1)) / 2
    const tip = vertices.count / 2 - 2
    return {
      x: centerX(tip) - centerX(0),
      shortX: centerX(vertices.count - 2) - centerX(vertices.count / 2),
      z: vertices.getZ(tip) - vertices.getZ(0),
      data: vertices.array.slice(),
    }
  }
  return { hero, pose, mesh }
}

test('The torso and thighs share a closed surface through a banked sprint and freeze', () => {
  const { hero, pose } = setup()
  const { index, attributes } = hero.rig.getObjectByName('trunk').geometry
  const edges = new Map()
  for (let i = 0; i < index.count; i++) {
    const a = index.getX(i)
    const b = index.getX(i % 3 === 2 ? i - 2 : i + 1)
    const key = a < b ? [a, b].join() : [b, a].join()
    edges.set(key, (edges.get(key) ?? 0) + 1)
  }
  for (const count of edges.values()) assert.equal(count, 2)
  const vertices = attributes.position.array
  pose({ drive: 0 })
  const idle = vertices.slice()
  pose({ frames: 75, turn: 1 })
  assert.ok(vertices.every(Number.isFinite))
  assert.notDeepEqual(vertices, idle)
  const sprint = vertices.slice()
  pose({ dt: 0, turn: 1, drive: 0 })
  assert.deepEqual(vertices, sprint)
})

test('A fast scarf stretches along the heading with no persistent crosswind', () => {
  const { pose } = setup()
  let lastDepth = 0
  let initialAngle
  for (const speed of [2, 20, 52, 100]) {
    pose({ frames: 120, speed })
    // The two free ends now include the light. Check their centre and
    // angular spread over several gusts, not a single endpoint in one frame.
    let angle = 0,
      drift = 0,
      depth = 0
    for (let i = 0; i < 120; i++) {
      const { x, shortX, z } = pose({ speed })
      assert.ok(x < 0 && shortX > 0)
      angle += (shortX - x) / z / 120
      drift += (shortX + x) / 240
      depth += z / 120
    }
    if (speed === 2) initialAngle = angle
    assert.ok(Math.abs(drift) < 0.025 && depth > lastDepth)
    if (speed === 100) assert.ok(angle < initialAngle * 0.65)
    lastDepth = depth
  }
})

test('The tails swing outside both turns, trail a reversal and return to center', () => {
  for (const fps of [30, 60, 120]) {
    const { pose } = setup()
    const run = (turn, frames = fps) => pose({ frames, turn, dt: 1 / fps })
    run(0)
    const left = run(-1)
    assert.ok(left.x > 0.6 && left.shortX > 0.4)
    assert.ok(run(1, 1).x > 0)
    const right = run(1)
    assert.ok(right.x < -0.6 && right.shortX < -0.4)
    const recovered = run(0)
    // A straight runner at the same instant sees the same gust.
    const straight = setup().pose({ frames: fps * 4 + 1, dt: 1 / fps })
    assert.ok(Math.abs(recovered.x - straight.x) < 0.01)
    assert.ok(Math.abs(recovered.shortX - straight.shortX) < 0.01)
  }
})

test('Scarf streams back with motion, draws in at walls and settles after stopping', () => {
  const { pose } = setup()
  const idle = pose({ drive: 0 })
  const sprint = pose({ frames: 90 })
  const wall = pose({ frames: 60, rise: 1 })
  const stop = pose({ frames: 90, drive: 0 })
  assert.ok(sprint.z > wall.z && wall.z > idle.z)
  assert.ok(Math.abs(stop.z - idle.z) < 0.002)
  assert.ok(sprint.data.every(Number.isFinite))
})

test('Right turn pulls the scarf outward with delay and portrait limits the spread', () => {
  const { pose } = setup()
  const straight = pose({ frames: 120 })
  const first = pose({ turn: 1 })
  const turn = pose({ frames: 40, turn: 1 })
  const portrait = pose({ turn: 1, aspect: 390 / 844 })
  assert.ok(turn.x < first.x && first.x < straight.x)
  assert.ok(Math.abs(portrait.x) < Math.abs(turn.x))
})

test('Zero time freezes both tails and reset discards turning and wind history', () => {
  const { hero, pose } = setup()
  const start = pose({ drive: 0 })
  const sprint = pose({ frames: 80, turn: 1 })
  assert.deepEqual(pose({ frames: 5, dt: 0, drive: 0, turn: 1 }).data, sprint.data)
  hero.reset()
  assert.deepEqual(pose({ drive: 0 }).data, start.data)
})

test('Each tail stays continuous from collar to light, with no separate trail geometry', () => {
  const { hero, mesh, pose } = setup()
  assert.equal(hero.rig.getObjectByName('scarf-streams'), undefined)
  const vertices = mesh.geometry.attributes.position
  const half = vertices.count / 2
  const power = mesh.material.uniforms.power
  pose({ frames: 90, speed: 10 })
  assert.equal(power.value, 0)
  let previous = [0, 0]
  for (const speed of [30, 52, 79, 114]) {
    pose({ frames: 120, speed })
    assert.ok(power.value > 0 && vertices.array.every(Number.isFinite))
    for (let k = 0; k < 2; k++) {
      const first = k * half,
        last = first + half - 2
      const depth = vertices.getZ(last)
      assert.ok(depth > previous[k] && depth < 8)
      previous[k] = depth
      for (let i = first + 2; i <= last; i += 2) {
        const gap = vertices.getZ(i) - vertices.getZ(i - 2)
        assert.ok(gap > 0 && gap < 0.25)
      }
      if (speed === 114) assert.ok(depth > 6)
    }
  }
  pose({ frames: 90, speed: 114, rise: 1 })
  assert.equal(power.value, 0)
})

test('A fold travels from the collar to the loose end, with consistent timing across frame rates', () => {
  const samples = []
  for (const fps of [30, 60, 120]) {
    const { mesh, pose } = setup()
    const fold = mesh.geometry.attributes.fold
    const last = fold.count / 2 - 2
    pose({ frames: fps / 5, dt: 1 / fps })
    assert.ok(Math.abs(fold.getX(0)) > 0.01)
    assert.equal(fold.getX(last), 0)
    pose({ frames: (fps * 4) / 5, dt: 1 / fps })
    assert.ok(Math.abs(fold.getX(last)) > 0.01)
    samples.push(fold.array.slice())
  }
  for (const trace of samples.slice(1))
    trace.forEach((x, i) => assert.ok(Math.abs(x - samples[0][i]) < 0.001))
})

test('Freezing holds folds and light. Stopping and resetting leave only the cloth', () => {
  const { hero, pose, mesh } = setup()
  const { position, fold } = mesh.geometry.attributes
  const power = mesh.material.uniforms.power
  pose({ frames: 90, turn: -1 })
  const intensity = power.value,
    saved = position.array.slice(),
    shape = fold.array.slice()
  pose({ dt: 0, drive: 0, turn: -1, frames: 5 })
  assert.equal(power.value, intensity)
  assert.deepEqual(position.array, saved)
  assert.deepEqual(fold.array, shape)
  pose({ drive: 0, frames: 60 })
  assert.equal(power.value, 0)
  pose({ frames: 60 })
  assert.ok(power.value > 0)
  hero.reset()
  assert.equal(power.value, 0)
})
