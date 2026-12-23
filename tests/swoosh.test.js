import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Sound } from '../src/effects.js'
import { Swoosh } from '../src/swoosh.js'
import { epochs, progressAt } from '../src/rules.js'

const sweep = { duration: readFileSync(new URL('../src/swoosh.pcm', import.meta.url)).length / (4 * 48000) }
const pcm = readFileSync(new URL('../src/vortex.pcm', import.meta.url))
const vortex = { duration: pcm.length / (4 * 24000) }

test('The stereo vortex has quiet edges and its strongest 10 ms span centres on the cut', () => {
  assert.equal(vortex.duration, 1.6)
  const energy = new Float64Array(pcm.length / 4)
  let sum = 0, peak = 0, centre = 0
  for (let i = 0; i < energy.length; i++) {
    energy[i] = pcm.readInt16LE(4 * i) ** 2 + pcm.readInt16LE(4 * i + 2) ** 2
    sum += energy[i] - (i >= 240 ? energy[i - 240] : 0)
    if (sum > peak) {
      peak = sum
      centre = (i + 1 - 120) / 24000
    }
  }
  assert.ok(Math.abs(centre - .8) < 1 / 60)
  assert.ok(energy[0] + energy.at(-1) < 10)
})

function setup() {
  const plays = []
  const connect = to => to
  const ctx = {
    currentTime: 0,
    createBufferSource: () => ({
      connect, playbackRate: {},
      start(time, offset) {
        const anchor = this.buffer === vortex ? .8 : .565
        this.hit = time + (anchor - offset) / this.playbackRate.value
        plays.push(this)
      },
      stop(end) { this.end = end },
    }),
    createDelay: () => ({ connect, delayTime: {} }),
    createGain: () => ({
      connect, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} },
    }),
  }
  const sound = new Sound()
  sound.swoosh = new Swoosh(ctx, {}, sweep, vortex)
  return { ctx, plays, sound }
}

for (const growth of [1, 12, 24]) {
  test(`One shared swoosh peaks at each speed milestone at ${growth}x`, () => {
    const { ctx, plays, sound } = setup()
    const stages = [120, 360, 720]
    for (const time of stages) {
      for (let f = -50; f < 100; f++) {
        ctx.currentTime = time / growth + f / 60
        sound.advance(time + (f - 1) * growth / 60, time + f * growth / 60, growth)
      }
    }
    assert.equal(plays.length, 3)
    for (const [i, src] of plays.entries()) {
      assert.equal(src.buffer, sweep)
      assert.ok(Math.abs(src.hit - stages[i] / growth) < 1e-6)
      assert.ok(Math.abs(src.end - src.hit - [.66, .81, 1.02][i]) < 1e-6)
      assert.ok(src.playbackRate.value * (src.end - src.hit) + .565 <= src.buffer.duration)
      if (i) assert.ok(src.playbackRate.value > plays[i - 1].playbackRate.value)
    }
  })
}

test('The vortex crests once per hold and plays out through the new era', () => {
  for (const fps of [30, 60, 120]) {
    const { ctx, plays, sound } = setup()
    for (const [i, { end }] of epochs.slice(0, 7).entries()) {
      const cut = end / 24
      for (let f = -fps; f < 0; f++) {
        ctx.currentTime = cut + f / fps
        sound.transit(progressAt(end + 24 * f / fps).untilSwap)
      }
      ctx.currentTime = cut
      sound.transit(0)
      sound.idle()
      assert.equal(plays.length, i + 1)
      assert.equal(plays[i].buffer, vortex)
      assert.ok(Math.abs(plays[i].hit - cut) < 1e-6)
      assert.ok(Math.abs(plays[i].end - cut - .8) < 1e-6)
    }
  }
})

test('Releasing or muting cancels a winding vortex and resuming skips elapsed audio', () => {
  const { ctx, plays, sound } = setup()
  sound.transit(.81)
  assert.equal(plays.length, 0)
  sound.transit(.7)
  ctx.currentTime = .4
  sound.idle()
  assert.ok(plays[0].end < .42)
  ctx.currentTime = 2
  sound.transit(.3)
  assert.equal(plays[1].hit, 2.3)
  sound.toggle()
  assert.ok(plays[1].end < 2.02)
  sound.transit(.15)
  assert.equal(plays.length, 2)
  sound.toggle()
  ctx.currentTime = 2.3
  sound.transit(0)
  assert.equal(plays[2].hit, 2.3)
  sound.idle(true)
  assert.ok(plays[2].end < 2.32)
})

test('Stopping, changing modes, mute and restart do not leave a pending burst', () => {
  const { ctx, plays, sound } = setup()
  sound.advance(115, 116, 24)
  sound.idle()
  assert.ok(plays[0].end < plays[0].hit)
  ctx.currentTime = 1
  sound.advance(116, 117, 12)
  assert.equal(plays[1].hit, 1.25)
  sound.toggle()
  assert.ok(plays[1].end < plays[1].hit)
  sound.advance(117, 119.9, 12)
  assert.equal(plays.length, 2)
  sound.toggle()
  ctx.currentTime = 3
  sound.advance(119.9, 120, 12)
  assert.equal(plays[2].hit, 3)
  sound.idle()
  assert.equal(plays[2].end, 3.66)
  sound.idle(true)
  assert.ok(plays[2].end < 3.02)
})
