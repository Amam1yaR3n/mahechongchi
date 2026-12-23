import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Sound } from '../src/effects.js'
import { WallSound } from '../src/wall-sound.js'

const pcm = readFileSync(new URL('../src/sea-walls.pcm', import.meta.url))

function setup() {
  const plays = []
  const connect = to => to
  const ctx = {
    currentTime: 0,
    createBuffer(channels, length, rate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length))
      return { duration: length / rate, sampleRate: rate, getChannelData: i => data[i] }
    },
    createBufferSource: () => ({
      connect,
      start(time, offset) { this.offset = offset; plays.push(this) },
      stop(time) { this.end = time },
    }),
    createChannelSplitter: () => ({ connect }),
    createChannelMerger: () => ({ connect }),
    createGain: () => ({ connect, gain: { setTargetAtTime(value) { this.target = value } } }),
  }
  const sound = new Sound()
  sound.wallSound = new WallSound(ctx, {}, pcm)
  const update = (leftHeight, rightHeight, contact = true, hush = 1) => {
    ctx.currentTime += 1 / 60
    sound.wallSound.update({ leftHeight, rightHeight }, sound.on, contact, hush)
  }
  return { ctx, sound, update, plays }
}

test('One impact per split, with a seamless stereo swell and independent banks', () => {
  const { sound, update, plays } = setup()
  update(.48, .48)
  update(8, 8, false)
  assert.equal(plays.length, 0)
  update(9, 3)
  const [left, right] = sound.wallSound.sides
  assert(left.target > right.target && right.target > 0)
  const full = left.target
  update(9, 0, true, .25)
  assert.equal(left.target, full / 4)
  assert.equal(right.target, 0)
  for (let i = 0; i < 720; i++) update(0, 8)
  update(0, .7)
  update(8, 8)
  assert.equal(plays.length, 1)
  const [src] = plays
  assert(src.loop && src.offset === 0 && src.loopStart === 2.25)
  assert.equal(src.buffer.duration - src.loopStart, 4)
  for (const i of [0, 1]) {
    const data = src.buffer.getChannelData(i)
    assert(Math.abs(data.at(-1) - data[src.loopStart * src.buffer.sampleRate]) < .02)
  }
  update(0, 0)
  assert.equal(left.target + right.target, 0)
  update(8, 8)
  assert.equal(plays[1].offset, 0)
})

test('Mute and a brief stop resume the swell, restart rearms the impact', () => {
  const { ctx, sound, update, plays } = setup()
  update(8, 8)
  sound.toggle()
  assert(plays[0].end > ctx.currentTime)
  update(8, 8)
  assert.equal(plays.length, 1)
  sound.toggle()
  update(8, 8)
  sound.idle()
  update(8, 8)
  sound.idle(true)
  update(8, 8)
  assert.deepEqual(plays.map(src => src.offset), [0, 2.25, 2.25, 0])
})
