import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { LIGHT, pace } from '../src/rules.js'
import { World } from '../src/world.js'
import { WaterWalls } from '../src/water-walls.js'
import { setup } from './audio-context.js'

function scene(t, z = -900) {
  const { sound, p, motion, loops, plays } = setup(t)
  const world = new World(new Scene()), walls = new WaterWalls()
  Object.assign(p, { x: 0, z, yaw: 0, turn: 0, air: 0, game: 70 })
  world.refresh(p, 0)
  const tick = (surface = 'sea', reduced = false, foot = false) => {
    sound.ctx.currentTime += 1 / 60
    p.v = pace(p.game, p.age).v
    const moved = p.running && !p.blocked ? p.v / 60 : 0
    p.z -= moved
    walls.update(world, p, 1 / 60, moved, reduced, 16 / 9)
    sound.update(p, motion, foot, surface, 0, walls)
  }
  const sources = () => loops.filter(s => sound.wakeSound.buffers.includes(s.buffer))
  const levels = () => sound.wakeSound.voices.map(v => v.gain.target.value)
  return { tick, levels, sources, sound, walls, p, motion, plays }
}

test('The same stereo wake follows the feet from low speed to the sea split', t => {
  const { tick, levels, sources, sound, walls, p, plays } = scene(t)
  p.air = 1
  tick()
  assert.equal(sources().length, 0)
  p.air = 0
  for (let i = 0; i < 24; i++) tick('sea', false, i % 12 === 0)
  assert.equal(plays.length, 2)
  assert.ok(plays.every(s => sound.seaSteps.clips.includes(s.buffer)))
  assert.deepEqual(sources().map(s => s.buffer.duration), [7.25, 7.8])
  for (const { buffer, loop } of sources()) {
    assert.ok(loop)
    assert.equal(buffer.sampleRate, 16000)
    assert.equal(buffer.channels, 2)
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch)
      assert.ok(data.some(x => Math.abs(x) > .03))
      assert.ok(Math.abs(data[0] - data.at(-1)) < .01)
    }
  }
  const low = levels()
  assert.ok(low[0] > 0 && low[1] === 0)
  p.game = 360
  tick()
  const mid = levels()
  assert.ok(mid[0] > mid[1] && mid[1] > 0)
  p.game = LIGHT - .01
  tick()
  const high = levels()
  assert.ok(high[1] > high[0] && high[0] > 0)
  assert.ok(Math.hypot(...high) > Math.hypot(...mid) && Math.hypot(...mid) > Math.hypot(...low))
  assert.equal(walls.leftHeight + walls.rightHeight, 0)
  p.game = LIGHT
  tick()
  assert.ok(walls.leftHeight > 0)
  assert.deepEqual(levels(), [0, 0])
  for (let i = 0; i < 45; i++) tick()
  assert.equal(sources().length, 2)
  assert.ok(sources().every(s => s.stoppedAt))
  assert.equal(sound.wakeSound.voices, null)
})

for (const [z, surface] of [[-1816, 'river'], [-2020, 'lake']]) {
  test(`The ${surface} wake retains the rush beyond light speed, even with reduced motion`, t => {
    const { p, walls, tick, levels } = scene(t, z)
    p.game = LIGHT + 1
    for (let i = 0; i < 12; i++) tick(surface, true)
    assert.ok(walls.wakeLevel > 0)
    assert.equal(walls.leftHeight + walls.rightHeight, 0)
    assert.ok(levels()[1] > levels()[0])
  })
}

test('Short hops keep loop phases, while reaching shore, stopping, muting and resetting release the wake', t => {
  const { tick, sound, levels, p, motion, sources } = scene(t)
  for (let i = 0; i < 20; i++) tick()
  const full = levels()[0]
  motion.pre = 1
  tick()
  assert.ok(levels()[0] < full * .1)
  motion.pre = 0
  for (const key of ['air', 'blocked', 'wall']) {
    p[key] = 1
    tick()
    assert.deepEqual(levels(), [0, 0])
    p[key] = 0
    tick()
    assert.ok(levels()[0] > 0)
  }
  tick('beach')
  assert.deepEqual(levels(), [0, 0])
  tick()
  assert.equal(sources().length, 2)
  sound.idle()
  assert.deepEqual(levels(), [0, 0])
  p.running = false
  for (let i = 0; i < 45; i++) tick()
  assert.equal(sound.wakeSound.voices, null)
  p.running = true
  for (let i = 0; i < 15; i++) tick()
  sound.toggle()
  assert.equal(sound.wakeSound.voices, null)
  tick()
  assert.equal(sources().length, 4)
  sound.toggle()
  tick()
  sound.idle(true)
  assert.equal(sound.wakeSound.voices, null)
  for (const age of [3, 6, 7]) {
    p.age = age
    tick()
    assert.equal(sound.wakeSound.voices, null)
  }
  assert.equal(sources().length, 6)
})
