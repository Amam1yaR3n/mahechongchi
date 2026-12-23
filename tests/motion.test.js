import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Motion, obstruction } from '../src/motion.js'
import { Wake } from '../src/speed.js'
import { LIGHT, SPACE, pace, epochs, progressAt } from '../src/rules.js'

function tick(m, game, options = {}) {
  const { dt = 1 / 60, turn = 0, running = true, blocked = false, reduced = false, growthRate = 1 } = options
  const p = { game, age: options.age ?? (game >= SPACE ? 7 : 6), v: pace(game).v, turn, running, blocked }
  m.update(p, dt, running && !blocked ? p.v * dt : 0, growthRate, reduced, 1.78, 0, 0, options.surface)
}

test('Continuous growth pulls in for the sprint, opens up for speed, and reserves color for late stages', () => {
  const m = new Motion()
  // Quick mode advances 0.2 growth seconds per 60 Hz frame.
  for (let frame = 0; frame < 3600; frame++) {
    const i = frame / 5
    const range = m.range, fov = m.fov, energy = m.energy
    if (i === 120 || i === 360) m.trigger(i)
    tick(m, i, { growthRate: 12 })
    if (i === 45) assert(m.range < 4.85 && m.energy === 0)
    if (i === 75) assert(m.range > 5 && m.fov > 69 && m.energy === 0)
    if (i === 220) assert(m.range > 6.5 && m.range < 7 && m.energy > 0 && m.energy < .6)
    if (i === 360) assert(m.range > 7 && m.fov < 80 && m.energy < .4)
    if (i === 369) assert(m.range > 7.3 && m.range < 7.6 && m.fov > 80 && m.energy === 1)
    const impulse = (i >= 115 && i <= 126) || (i >= 356 && i <= 369) || i >= 713
    assert(Math.abs(m.range - range) < (impulse ? .28 : .025))
    assert(Math.abs(m.fov - fov) < (impulse ? 3.6 : .1))
    assert(m.energy >= energy)
  }
})

test('Each crossing releases on cue, then retains its new look independently of growth rate', () => {
  for (const event of [120, 360, LIGHT, SPACE]) {
    for (const growthRate of [1, 12, 24]) {
      for (const fps of [30, 60, 120]) {
        const m = new Motion(), dt = 1 / fps
        const step = i => tick(m, event + i * dt * growthRate, { dt, growthRate })
        for (let i = -fps; i < 0; i++) step(i)
        assert.equal(m.target, event)
        assert(m.charge > .85 && m.release === 0)
        if (event === 360) assert.equal(m.pre, 0)
        m.trigger(event)
        step(0)
        assert.equal(m.release, 1)
        assert.equal(m.target, event)
        for (let i = 1; i <= fps; i++) step(i)
        assert(m.charge < .001 && m.release === 0)
        assert(m.sonic === 1 && m.trail > .99)
        assert.equal(m.energy === 1, event >= 360)
        assert.equal(m.reverse === 1, event >= LIGHT)
      }
    }
  }
})

test('Stopping before a crossing cancels the intake and reduced motion skips the transient', () => {
  for (const event of [120, 360, LIGHT, SPACE]) {
    const m = new Motion()
    for (let i = 0; i < 20; i++) tick(m, event - .02)
    assert(m.charge > .9)
    for (let i = 0; i < 40; i++) tick(m, event - .02, { running: false })
    assert(m.charge < .001 && m.transit < .001)
    m.trigger(event)
    tick(m, event, { reduced: true })
    assert.equal(m.charge + m.release, 0)
    assert.equal(m.energy === 1, event >= 360)
  }
})

test('The projected runner shrinks and approaches screen centre on both wide and tall displays', () => {
  for (const aspect of [16 / 9, 9 / 16]) {
    const m = new Motion()
    const camera = new PerspectiveCamera(54, aspect, .062, 540)
    let lastHeight = 1, lastOffset = 1
    for (const game of [0, 75, 180, 360, 510, 630, LIGHT + 18, 950, 1200, SPACE + 18]) {
      const p = { game, age: game >= SPACE ? 7 : 6, running: true, v: pace(game).v, turn: 0 }
      m.update(p, 1 / 60, p.v / 60, 24, false, aspect, 0, 0)
      camera.position.set(m.drift, m.height, m.range)
      camera.rotation.x = m.pitch
      camera.fov = m.fov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const project = y => new Vector3(0, y, 0).project(camera)
      const height = (project(1.7).y - project(0).y) / 2
      const hips = project(.9)
      const offset = Math.hypot(hips.x * aspect, hips.y) / 2
      assert(height < lastHeight && offset < lastOffset, `aspect ${aspect}, stage ${game}`)
      lastHeight = height
      lastOffset = offset
    }
    assert(lastHeight > .02 && lastHeight < .03)
    assert(lastOffset < .015)
  }
})

test('Sonic and light envelopes play in real time at 30, 60 and 120 Hz in all three modes', () => {
  for (const event of [120, LIGHT]) {
    for (const growthRate of [1, 12, 24]) {
      for (const fps of [30, 60, 120]) {
        const m = new Motion()
        const dt = 1 / fps
        for (let i = -fps; i < 0; i++) tick(m, event + i * dt * growthRate, { dt, growthRate })
        assert(m.pre > .75)
        m.trigger(event)
        for (let i = 1; i <= fps; i++) {
          tick(m, event + i * dt * growthRate, { dt, growthRate })
          if (i === fps / 10) assert(m.kick > .99)
          if (i === fps / 2) assert.equal(m.kick > 0, event === LIGHT)
        }
        assert.equal(m.kick, 0)
      }
    }
  }
})

test('Steering softens blur, straight running restores it and blocking stops it', () => {
  const m = new Motion()
  for (let i = 0; i < 60; i++) tick(m, 400)
  const far = m.range, full = m.strength
  for (let i = 0; i < 30; i++) tick(m, 400, { turn: 1 })
  assert(m.range < far * .9 && m.strength < full * .7 && m.roll > 0)
  for (let i = 0; i < 120; i++) tick(m, 400)
  assert(Math.abs(m.range - far) < .01)
  assert(Math.abs(m.strength - full) < .001)
  for (let i = 0; i < 60; i++) tick(m, 400, { blocked: true })
  assert(m.strength < .001 && m.trail < .001)
})

test('The lens opens with destruction and reserves full convergence for late in every mode', () => {
  const m = new Motion()
  for (const growthRate of [1, 12, 24]) {
    m.reset()
    let previous = 0
    for (const game of [120, 240, 360, 510, 630, LIGHT, 960, 1200, 1370, SPACE + 18]) {
      for (let i = 0; i < 90; i++) tick(m, game, { growthRate })
      assert(m.warp >= previous && m.warp <= 1)
      if (game === 120) assert(m.warp > .05 && m.warp < .1 && m.fov > 72 && m.strength > .5)
      if (game === 240) assert(m.warp > .22 && m.fov > 78 && m.strength > .64)
      if (game === 360) assert(m.warp > .28 && m.warp < .33 && m.fov > 80 && m.fov < 82 && m.strength > .7)
      if (game === LIGHT) assert(m.warp < .4 && m.fov > 83 && m.fov < 86 && m.range < 12 && m.strength < .85)
      if (game === 960) assert(m.warp < .6 && m.fov < 91 && m.tunnel === 0)
      if (game === 1200) assert(m.warp > .8 && m.fov > 94 && m.fov < 100)
      if (game >= 1370) assert(m.warp > .99 && m.fov >= 100)
      previous = m.warp
    }
    for (let i = 0; i < 40; i++) tick(m, SPACE + 18, { turn: 1, growthRate })
    assert(m.warp < .45)
    tick(m, SPACE + 18, { reduced: true, growthRate })
    assert.equal(m.warp, 0)
  }
})

test('Crossing terrain keeps the speed grade and streaks continuous in every ground era', () => {
  const surfaces = ['city', 'forest', 'ridge', 'beach', 'sea', 'desert', 'river', 'lake', 'plain']
  for (let age = 0; age < 7; age++) {
    for (const game of [240, 510, 1150, 1370, SPACE]) {
      const baseline = new Motion(), route = new Motion()
      for (const surface of surfaces) {
        for (let i = 0; i < 60; i++) {
          tick(baseline, game, { age, surface: 'plain' })
          tick(route, game, { age, surface })
          for (const key of ['cool', 'warp', 'strength', 'tunnel', 'wide', 'energy', 'slipstream'])
            assert.equal(route[key], baseline[key], `${surface} changed ${key} at ${game} in era ${age}`)
        }
        if (surface === 'lake' && age < 3) assert(route.height > baseline.height + 1)
      }
    }
  }
})

test('Lighter structures get a wider shot when they collapse, then all eras converge', () => {
  const views = [new Motion(), new Motion(), new Motion()]
  const [city, mill, temple] = views
  for (const game of [61, 180, 280, 360]) {
    for (let i = 0; i < 60; i++) views.forEach((m, age) => tick(m, game, { age }))
    if (game === 61) assert(city.trail > .6 && city.fov > 67 && city.warp === 0)
    for (const key of ['range', 'fov', 'strength', 'warp']) {
      if (game === 180) assert(temple[key] > mill[key] && mill[key] > city[key])
      if (game === 280) assert(temple[key] === mill[key] && mill[key] > city[key])
      if (game === 360) assert(views.every(m => m[key] === city[key]))
    }
  }
})

test('Full-frame streaks wait for the final third and ease off during sharp turns and the space transition', () => {
  for (const dt of [1 / 120, 1 / 30, .065]) {
    const m = new Motion()
    for (let i = 0; i < 2 / dt; i++) tick(m, 960, { dt })
    assert.equal(m.tunnel, 0)
    tick(m, 1000, { dt })
    assert(m.tunnel > 0 && m.tunnel < .05)
    tick(m, 1150, { dt })
    assert(m.tunnel > .35 && m.tunnel < .65)
    tick(m, 1370, { dt })
    assert(m.tunnel > .99)
    tick(m, SPACE - .01, { dt })
    assert(m.tunnel > .75 && m.tunnel < .85)
    m.trigger(SPACE)
    for (let i = 0; i < 2 / dt; i++) tick(m, SPACE + 30, { dt })
    assert(m.tunnel > .99)
    const distance = m.distance
    for (let i = 0; i < .6 / dt; i++) tick(m, SPACE + 30, { dt, running: false })
    assert.equal(m.distance, distance)
    assert(m.tunnel < .001 && m.warp < .001)
    assert(m.range < 10)
    for (let i = 0; i < .6 / dt; i++) tick(m, SPACE + 30, { dt })
    assert(m.tunnel > .99 && m.range > 25)
    for (let i = 0; i < 1 / dt; i++) tick(m, SPACE + 30, { dt, turn: 1 })
    assert(m.tunnel < .45)
    tick(m, SPACE + 30, { dt, reduced: true })
    assert.equal(m.tunnel, 0)
    m.reset()
    assert.equal(m.tunnel, 0)
  }
})

test('Repeated impacts brighten the wake without pumping the camera or blur', () => {
  for (const game of [70, 400]) {
    const clear = new Motion(), hit = new Motion()
    for (let i = 0; i < 120; i++) {
      if (i === 10) hit.hit(false)
      if (i === 25 || i === 33) hit.hit(true)
      for (const m of [clear, hit]) tick(m, game + i / 60)
      if (i === 10 || i === 25) assert(hit.impact > 0 && hit.trail > clear.trail)
      if (i === 119) assert(Math.abs(hit.trail - clear.trail) < .001)
      for (const key of ['range', 'fov', 'height', 'pitch', 'strength'])
        assert.equal(hit[key], clear[key], `${key} at frame ${i}`)
    }
  }
})

test('Solid geometry shortens the boom across a tile boundary until destroyed', () => {
  const o = { type: 'tower', x: 0, z: 53, h: 20, w: 8, d: 6 }
  const world = { tiles: new Map([['0,1', { x: 0, z: 96, objects: [o] }]]) }
  const p = { age: 0, x: 0, y: 0, z: 47 }
  assert.equal(obstruction(world, p, 0), 1)
  assert.equal(obstruction(world, p, Math.PI), 0)
  o.hit = true
  assert.equal(obstruction(world, p, 0), 0)
})

test('Stopping at light speed lets the shock front and trail fade without adding distance', () => {
  const m = new Motion()
  m.trigger(LIGHT)
  tick(m, LIGHT + .1)
  const snapshot = { ...m }
  for (let i = 0; i < 90; i++) tick(m, LIGHT + .1, { running: false })
  assert.equal(m.distance, snapshot.distance)
  assert(m.time > snapshot.time && m.eventAge > 1)
  assert.equal(m.release, 0)
  assert(m.strength < .001 && m.trail < .001)
  assert.equal(m.energy, snapshot.energy)
  tick(m, LIGHT + .2)
  assert(Math.abs(m.distance - snapshot.distance - pace(LIGHT + .2).v / 60) < 1e-8)
  assert(m.drive > 0 && m.release === 0)
  m.reset()
  assert.deepEqual(m, new Motion())
})

test('A standing restart scales with retained speed and returns to the normal shot in real time', () => {
  for (const fps of [30, 60, 120]) {
    let last = 0
    for (const game of [360, 510, LIGHT, SPACE + 1]) {
      const m = new Motion(), control = new Motion(), speed = pace(game).v
      const step = running => {
        for (const view of [m, control]) tick(view, game, { dt: 1 / fps, running, growthRate: 24 })
      }
      for (let i = 0; i < fps; i++) step(true)
      for (let i = 0; i < fps / 2; i++) step(false)
      const power = m.pushOff(speed, false)
      assert(power > last && power <= 1)
      last = power
      for (let i = 0; i < fps / 2; i++) {
        step(true)
        assert.equal(m.distance, control.distance)
        if (i === 1) {
          assert(m.fov > control.fov && m.range > control.range)
          assert(m.trail > control.trail && m.launch === power)
          const snapshot = { ...m }
          tick(m, game, { dt: 0 })
          assert.deepEqual({ ...m }, snapshot)
        }
      }
      assert.equal(m.launch, 0)
      assert.equal(m.fov, control.fov)
      assert.equal(m.range, control.range)
    }
  }
})

test('Below Mach 100 a planted restart stays free of the heavy impact and camera shake', () => {
  let previous = 0
  for (const game of [16, 26, 75, 120, 240, 359.999]) {
    const m = new Motion(), control = new Motion()
    for (const view of [m, control]) {
      tick(view, game)
      tick(view, game, { running: false, dt: .3 })
    }
    const hit = m.pushOff(pace(game).v, false, -1, true)
    tick(m, game)
    tick(control, game)
    assert.equal(m.distance, control.distance)
    assert(m.scuff > previous)
    previous = m.scuff
    assert.equal(hit, 0)
    assert.equal(m.boom, 0)
    assert.equal(m.launch, 0)
    for (const key of ['roll', 'trail']) assert.equal(m[key], control[key])
    if (game >= 240) {
      assert(m.range > control.range && m.fov > control.fov)
    } else {
      for (const key of ['pitch', 'fov', 'range']) assert.equal(m[key], control[key])
    }
    tick(m, game, { dt: .25 })
    assert.equal(m.scuff, 0)
    assert.equal(m.gust, 0)
  }
})

test('Seven restart profiles follow retained speed and stay fixed through a stride', () => {
  for (const [game, feature] of [[16, null], [26, 'sparks'], [120, 'gust'], [240, 'pull'],
    [360, 'heavy'], [510, 'dense'], [LIGHT, 'echo']]) {
    const m = new Motion()
    tick(m, game)
    tick(m, game, {running: false, dt: .3})
    m.pushOff(pace(game).v, false, -1, true)
    const profile = m.restart
    assert.equal(profile.speed, feature ? pace(game).v : 0)
    if (feature) assert(profile[feature])
    tick(m, game + 2)
    assert.equal(m.restart, profile)
    assert.equal(m.gust > 0, game === 120 || game === 240)
    assert.equal(m.boom > 0, game >= 360)
    m.trigger(LIGHT)
    assert.equal(m.restart, null)
    assert.equal(m.gust + m.boom, 0)
  }
})

test('Mach 100 is the first heavy restart in every terrestrial era', () => {
  for (const { hyper: threshold } of epochs.slice(0, -1)) {
    for (const offset of [-.01, 0, .01]) {
      const {game, age} = progressAt(threshold + offset)
      const m = new Motion()
      tick(m, game, {age})
      tick(m, game, {age, running: false, dt: .3})
      const hit = m.pushOff(pace(game, age).v, false, -1, true)
      tick(m, game, {age})
      assert.equal(m.scuff > 0, offset < 0)
      assert.equal(hit > .5, offset >= 0)
      assert.equal(m.launch, hit)
      assert.equal(m.boom > .8, offset >= 0)
    }
  }
})

test('The restart pressure wave needs a planted stride and clears before the camera settles', () => {
  function restart(game, grounded = true, reduced = false) {
    const m = new Motion()
    tick(m, game)
    tick(m, game, { dt: .4, running: false })
    m.pushOff(pace(game).v, reduced, -1, grounded)
    tick(m, game, { reduced })
    return m
  }
  const road = restart(360), fast = restart(LIGHT)
  assert(road.boom > .8 && fast.boom > road.boom)
  assert.equal(restart(26).boom, 0)
  assert.equal(restart(360, false).boom, 0)
  assert.equal(restart(SPACE, false).boom, 0)
  assert.equal(restart(360, true, true).boom, 0)
  fast.trigger(LIGHT)
  assert.equal(fast.boom, 0)
  tick(road, 360, { dt: .2 })
  assert(road.boom > 0 && road.boom < .8)
  tick(road, 360, { dt: .11 })
  assert.equal(road.boom, 0)
  assert(road.launch > 0)
  tick(road, 360, { dt: .4, running: false })
  assert(road.pushOff(pace(360).v, false, -1, true) > 0)
  assert(road.boom > .8)
  tick(road, 360, { reduced: true })
  assert.equal(road.boom, 0)
})

test('Push-off dips the camera, rebounds on the hit and settles without steering the runner', () => {
  for (const fps of [16, 30, 60, 120]) {
    const [left, right, air] = [-1, 1, 0].map(foot => {
      const m = new Motion()
      tick(m, 700)
      for (let i = 0; i < 20; i++) tick(m, 700, { running: false })
      assert(m.pushOff(pace(700).v, false, foot) > 0)
      return m
    })
    let dip = 0, rebound = 0
    for (let frame = 1; frame <= fps / 2; frame++) {
      for (const view of [left, right, air]) tick(view, 700, { dt: 1 / fps })
      const delta = left.pitch - air.pitch
      if (frame / fps < .065) dip = Math.min(dip, delta)
      if (frame / fps <= .125) rebound = Math.max(rebound, delta)
      assert.equal(left.pitch, right.pitch)
      assert.equal(left.roll + right.roll, 0)
      assert.equal(air.roll, 0)
      if (frame === 1) assert(left.roll < 0)
      for (const key of ['yaw', 'distance', 'range', 'fov', 'drift']) assert.equal(left[key], air[key])
      if (frame / fps > .30) assert(delta === 0 && left.roll === 0)
    }
    assert(dip < -.055 && rebound > .02, `${fps} Hz: ${dip}, ${rebound}`)
  }
})

test('Initial starts, blockage, quick taps and milestones do not stack restart flashes', () => {
  const m = new Motion(), speed = pace(500).v
  const stop = frames => {
    for (let i = 0; i < frames; i++) tick(m, 500, { running: false })
  }
  stop(60)
  assert.equal(m.pushOff(speed, false), 0)
  tick(m, 500)
  for (let i = 0; i < 50; i++) tick(m, 500, { blocked: true })
  assert.equal(m.pushOff(speed, false), 0)
  stop(3)
  assert.equal(m.pushOff(speed, false), 0)
  stop(20)
  assert.equal(m.pushOff(10, false), 0)
  assert(m.pushOff(speed, false) > 0)
  tick(m, 500)
  stop(13)
  assert(m.launch > 0)
  assert.equal(m.pushOff(speed, false), 0)
  m.trigger(LIGHT)
  assert.equal(m.launch, 0)
  tick(m, LIGHT)
  assert.equal(m.release, 1)
  assert.equal(m.roll, 0)
  stop(40)
  assert(m.pushOff(speed, true) > 0)
  tick(m, 500, { reduced: true })
  assert.equal(m.launch, 0)
  assert.equal(m.roll, 0)
  m.reset()
  assert.deepEqual(m, new Motion())
})

test('Reduced motion removes event zoom and camera roll', () => {
  const a = new Motion(), b = new Motion()
  a.trigger(LIGHT)
  for (const m of [a, b]) tick(m, LIGHT, { reduced: true, turn: 1 })
  assert.equal(a.fov, b.fov)
  assert.equal(a.range, b.range)
  assert.equal(a.roll, 0)
  assert.equal(a.drift, 0)
})

test('Reduced motion keeps a close shot without a flare when breaking through a block', () => {
  const clear = new Motion(), hit = new Motion()
  for (const game of [61, 120, 180, 280, 360]) {
    hit.hit(true)
    for (const m of [clear, hit]) tick(m, game, { age: 2, reduced: true })
    assert.equal(hit.trail, clear.trail)
    assert.equal(hit.warp, 0)
    assert(hit.range < 5 && hit.fov < 64)
  }
})

test('The wake opens behind the body and keeps the old path and spark heading on a climbing turn', () => {
  const wake = new Wake()
  const pos = new Vector3()
  const p = { yaw: 0, age: 0, v: 100 }
  const m = { distance: 0, energy: 1, trail: 1, warp: 1 }
  wake.update(pos, p, m, 0)
  pos.z = -1.8
  m.distance = 1.8
  wake.update(pos, p, m, 1.8)
  const sample = wake.path[wake.index - 1]
  const previous = sample.center.clone()
  const spark = wake.sparks.pool.find(v => v.age < .24)
  const heading = spark.velocity.clone()
  assert(wake.u.gap.value > .5)
  assert(wake.coords.getX(25) > wake.coords.getX(1))
  pos.x += 1.2
  pos.y += .3
  p.yaw = Math.PI / 2
  m.distance += 1.2
  wake.update(pos, p, m, 1.2)
  assert(sample.center.equals(previous))
  assert(sample.right.equals(new Vector3(1, 0, 0)))
  assert(spark.velocity.equals(heading))
  assert(wake.mesh.material.depthTest && wake.sparks.mesh.material.depthTest)
  wake.update(pos.set(0, 0, 30), p, m, 0)
  assert(!wake.mesh.visible && !wake.sparks.mesh.visible)
})

test('Wake streamlines stay registered to the path between samples and across frame rates', () => {
  let phase
  for (const fps of [30, 60, 120]) {
    const pos = new Vector3(), wake = new Wake()
    const p = { yaw: 0, age: 0, v: 114.17 }
    const m = { distance: 0, energy: 1, trail: 1 }
    wake.update(pos, p, m, 0)
    const ds = 114.17 / fps
    for (let i = 1; i <= fps; i++) {
      m.distance = ds * i
      pos.z = -m.distance
      wake.update(pos, p, m, ds)
      for (let j = 0; j < (wake.count + 1) * 4; j += 2) {
        const z = wake.positions.getZ(j)
        const width = wake.positions.getX(j + 1) - wake.positions.getX(j)
        assert(Math.abs(wake.coords.getX(j) + width / 2) < 1e-6)
        assert.equal(wake.coords.getX(j + 1), -wake.coords.getX(j))
        assert(Math.abs(wake.coords.getY(j) - z) < 1e-5)
        assert.equal(wake.coords.getY(j), wake.coords.getY(j + 1))
      }
    }
    const t = wake.u.flowTime.value
    assert(t > 0)
    if (phase !== undefined) assert(Math.abs(t - phase) < 1e-8)
    phase = t
    wake.update(pos, p, m, 0)
    assert.equal(wake.u.flowTime.value, t)
    assert.equal(wake.u.glints.value, 1)
    assert(wake.sparks.mesh.visible)
    wake.update(pos, p, m, 0, true)
    assert.equal(wake.u.glints.value, 0)
    assert(!wake.sparks.mesh.visible)
    assert.equal(wake.u.flowTime.value, 0)
    assert(wake.mesh.visible)
    wake.reset()
    assert(!wake.mesh.visible)
    assert.equal(wake.mesh.geometry.drawRange.count, 0)
  }
})

test('Distance sampling retains 40 segments across low frame rates and space rebase', () => {
  for (const fps of [16, 30, 60, 120]) {
    const pos = new Vector3(), wake = new Wake()
    pos.set(86000, 0, -53000)
    const p = { yaw: 0, age: 6, v: pace(SPACE).v }
    const m = { distance: 0, trail: 1, energy: 1 }
    const ds = pace(SPACE).v / fps
    wake.update(pos, p, m, 0)
    for (let i = 0; i < fps; i++) {
      pos.z -= ds
      m.distance += ds
      wake.update(pos, p, m, ds)
    }
    assert.equal(wake.count, 40)
    p.age = 7
    wake.update(pos.set(0, 0, 0), p, m, ds)
    assert.equal(wake.count, 40)
    assert(wake.mesh.visible)
    for (let i = 2; i <= 40; i++) {
      const step = wake.positions.getZ(4 * i) - wake.positions.getZ(4 * i - 4)
      assert(Math.abs(step - .3) < .0001)
    }
    p.wall = {}
    wake.update(pos, p, m, 0)
    assert(!wake.mesh.visible)
  }
})

test('Each rewind cuts back to a clear chase view and rearms the sonic approach', () => {
  for (const { end } of epochs.slice(0, 6)) {
    const m = new Motion()
    const run = journey => {
      const p = { ...progressAt(journey), journey, turn: 0, running: true }
      p.v = pace(p.game).v
      m.update(p, 1 / 60, p.v / 60, 24, false, 1.78, 0, 0)
    }
    for (let i = 90; i > 0; i--) run(end - .4 * i)
    assert(m.transit > .98 && m.reverse === 1 && m.charge === 0)
    run(end)
    assert.equal(m.transit, 1)
    for (let i = 1; i <= 40; i++) run(end + .4 * i)
    assert.equal(m.transit + m.tunnel + m.sonic + m.reverse + m.energy, 0)
    assert(m.range > 5 && m.range < 5.2 && m.fov < 60)
    const sonic = epochs[progressAt(end).age].sonic
    for (let i = 30; i > 0; i--) run(sonic - .4 * i)
    assert(m.charge > .9 && m.target === 120)
  }
})

test('The rift follows the hold before the cut, then finishes even if the runner stops', () => {
  for (const rate of [1, 12, 24]) {
    const m = new Motion()
    const update = (journey, running, reduced = false) => {
      const p = { ...progressAt(journey), running, turn: 0 }
      p.v = pace(p.game, p.age).v
      m.update(p, 1 / 60, running ? p.v / 60 : 0, rate, reduced, .46, 0, 0)
    }
    const end = epochs[0].end
    for (let i = 60; i >= 12; i--) update(end - i * .4, true)
    assert(m.transit > .7 && Math.abs(m.transitTime + .2) < 1e-6)
    const frozen = m.transitTime
    for (let i = 0; i < 30; i++) update(end - 12 * .4, false)
    assert.equal(m.transitTime, frozen)
    assert(m.transit < .001)
    for (let i = 11; i >= 0; i--) update(end - i * .4, true)
    assert(Math.abs(m.transitTime) < 1e-9)
    assert.equal(m.transit, 1)
    const wide = m.fov
    for (let i = 0; i < 12; i++) update(end, false)
    assert(Math.abs(m.transitTime - .2) < 1e-6 && m.transit > .5)
    const halfway = m.fov
    for (let i = 0; i < 28; i++) update(end, false)
    assert.equal(m.transit, 0)
    assert(wide > halfway && halfway > m.fov)
    m.reset()
    update(end - .4, true, true)
    assert.equal(m.transit, 0)
    update(end, true, true)
    assert.equal(m.transit, 0)
  }
})

test('The wormhole clock advances by a full frame when a cut falls between ticks', () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 30, .065]) {
    const m = new Motion()
    const run = seconds => {
      const p = { ...progressAt(epochs[0].end + seconds * 24), running: true, turn: 0 }
      p.v = pace(p.game, p.age).v
      m.update(p, dt, dt * p.v, 24, false, 1.78, 0, 0)
    }
    run(-.2 * dt)
    const before = m.transitTime
    run(.8 * dt)
    assert(before < 0 && m.transitTime > 0)
    assert(Math.abs(m.transitTime - before - dt) < 1e-9)
    assert.equal(m.transit, 1)
  }
})

test('Full-speed camera holds in every era and charges for space only at the final exit', () => {
  for (const [age, { light, end }] of epochs.slice(0, 7).entries()) {
    const m = new Motion()
    m.epoch = age
    for (let i = 0; light + i * .4 < end; i++) {
      const journey = light + i * .4
      const p = { ...progressAt(journey), journey, turn: 0, running: true }
      p.v = pace(p.game, age).v
      m.update(p, 1 / 60, p.v / 60, 24, false, 1.78, 0, 0)
      if (p.untilSwap > .8) {
        assert.equal(m.charge + m.transit, 0)
        if (p.multiplier === 0) assert(m.tunnel > .99 && m.range > 25)
      }
    }
    assert(m.transit > .99)
    assert.equal(m.charge > .9, age === 6)
  }
})

test('A breakthrough accelerates the wake beyond the camera kick without moving the player farther', () => {
  for (const event of [120,360,LIGHT,SPACE]) {
    for (const fps of [30,60,120]) {
      const dt = 1/fps, shot = new Motion(), steady = new Motion()
      for (let i=0;i<fps;i++)
        for (const m of [shot,steady]) tick(m,event-.1,{dt})
      shot.trigger(event)
      const start = shot.flowDistance
      for (let i=1;i<=2*fps;i++) {
        for (const m of [shot,steady]) tick(m,event,{dt})
        assert.equal(shot.distance,steady.distance)
        if (i===fps/10 && event!==SPACE) {
          assert(shot.fov>steady.fov && shot.range>steady.range)
          assert(shot.surge>.95 && shot.warp>steady.warp)
        }
        if (i===fps*4/5) {
          assert.equal(shot.kick,0)
          assert(shot.surge>.5 && shot.trail>steady.trail)
          assert(shot.flowDistance>steady.flowDistance)
        }
      }
      assert.equal(shot.surge,0)
      assert(shot.slipstream>0 && shot.flowDistance>start)
      assert.equal(shot.slipstream,steady.slipstream)
    }
  }
})

test('Air streaks follow travel, respect reduced motion and rearm in the next landscape', () => {
  const m = new Motion()
  for (let i=0;i<60;i++) tick(m,119)
  assert.equal(m.slipstream,0)
  m.trigger(120)
  for (let i=0;i<10;i++) tick(m,120)
  const atStop = m.flowDistance
  for (let i=0;i<120;i++) tick(m,120,{running:false})
  assert.equal(m.flowDistance,atStop)
  assert(m.surge===0 && m.slipstream<.001)
  for (const event of [120,360,LIGHT,SPACE]) {
    m.trigger(event)
    for (let i=0;i<60;i++) {
      tick(m,event,{reduced:true})
      assert.equal(m.slipstream+m.surge,0)
    }
  }
  for (let i=0;i<60;i++) tick(m,0,{age:1})
  assert.equal(m.slipstream+m.surge,0)
})

test('Interstellar acceleration pulls back and merges the trail without losing progress on release', () => {
  for (const growthRate of [1,12,24]) for (const reduced of [true,false]) {
    const m = new Motion()
    let game = SPACE
    const dt = 1/30
    const run = (running, turn=0) => {
      if (running) game += dt*growthRate
      tick(m,game,{ dt, growthRate, running, reduced, turn })
    }
    for (let i=0; i<30; i++) run(true)
    const entry = m.range
    assert.equal(m.fusion,0)
    let partial = 0
    for (let i=0; i<16*30; i++) {
      const last = m.fusion, range = m.range
      run(true)
      assert(m.fusion >= last && m.range >= range-1e-6)
      if (m.fusion>0 && m.fusion<1) partial++
    }
    assert(partial>60)
    assert(m.range > 6*entry && m.fusion===1)
    for (let i=0; i<45; i++) run(true,1)
    assert(m.fusion===1 && m.range>90)
    const speed = pace(game).v
    for (let i=0; i<30; i++) run(false)
    assert(m.fusion===0 && m.range<14)
    assert.equal(pace(game).v,speed)
    for (let i=0; i<45; i++) run(true)
    assert(m.fusion===1 && pace(game).v>speed)
    m.reset()
    assert.equal(m.flight + m.fusion + m.spaceTime,0)
  }
})

test('The runner becomes a thin meteor within six seconds at every rate', () => {
  for (const growthRate of [1, 12, 24]) for (const reduced of [false, true]) {
    const m = new Motion()
    let game = SPACE
    for (let i = 0; i < 360; i++) {
      game += growthRate/60
      tick(m, game, {growthRate, reduced})
      if (reduced) assert.equal(m.roll, 0)
    }
    assert.equal(m.fusion, 1)
    assert(Math.abs(m.spaceTime - 6) < .001)
    for (let i=0; i<60; i++) tick(m,game,{running:false,reduced})
    assert.equal(m.fusion, 0)
    assert(Math.abs(m.spaceTime - 6) < .001)
    tick(m,0,{age:0})
    assert.equal(m.spaceTime,0)
  }
})
