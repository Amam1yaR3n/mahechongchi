import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sound } from '../src/effects.js'
import { mockAudioContext } from './audio-context.js'

// Six small banks with whole samples for both five- and eight-clip layouts.
const makeSound = () => new Sound(...Array.from({ length: 6 }, () => new Uint8Array(80)))

test('Startup prepares buffers silently and reuses them across gestures', t => {
  const { plays, loops } = mockAudioContext(t)
  const sound = makeSound()
  sound.prepare()
  const { ctx, citySteps } = sound
  assert.equal(citySteps.clips.length, 8)
  ctx.state = 'suspended'
  ctx.resume = () => { ctx.state = 'running' }
  sound.prepare()
  sound.suspend(false)
  sound.update()
  assert.equal(ctx.state, 'suspended')
  assert.equal(loops.length + plays.length, 0)
  sound.init()
  sound.init()
  assert.equal(ctx.state, 'running')
  assert.equal(sound.ctx, ctx)
  assert.equal(sound.citySteps, citySteps)
  assert.equal(loops.length, 1)
})

test('A gesture retries audio when the host blocks early context creation', t => {
  const { loops } = mockAudioContext(t)
  const Context = window.AudioContext
  window.AudioContext = class { constructor() { throw new Error('Gesture required') } }
  const sound = makeSound()
  sound.prepare()
  assert.equal(sound.ctx, undefined)
  window.AudioContext = Context
  sound.init()
  assert.equal(loops.length, 1)
})

test('Buffer allocation failure during startup leaves input and restart usable', t => {
  const { loops } = mockAudioContext(t)
  const sound = makeSound()
  let failures = 0
  sound.onUnavailable = () => failures++
  window.AudioContext.prototype.createBuffer = () => { throw Error('allocation refused') }
  sound.prepare(0)
  sound.init()
  sound.idle(true)
  sound.toggle()
  sound.update()
  assert.equal(failures, 1)
  assert.equal(sound.on, false)
  assert.equal(loops.length, 0)
})

test('Next-era buffers are warmed once, survive the cut and are dropped on return', t => {
  mockAudioContext(t)
  const sound = makeSound()
  sound.foley.passage = { ring: new Uint8Array(100), capture: new Uint8Array(120) }
  sound.prepare(6)
  let allocations = 0
  const create = sound.ctx.createBuffer.bind(sound.ctx)
  sound.ctx.createBuffer = (...args) => { allocations++; return create(...args) }
  sound.warm(7)
  assert.equal(allocations, 1)
  const ring = sound.passage.bank.ring
  assert.equal(allocations, 1)
  sound.selectAge(7)
  sound.warm(7)
  assert.equal(allocations, 2)
  assert.equal(sound.passage.bank.ring, ring)
  sound.selectAge(0)
  sound.selectAge(7)
  assert.notEqual(sound.passage.bank.ring, ring)
  assert.equal(allocations, 3)
})

test('Later decoding failures also silence the game without stopping the frame', t => {
  mockAudioContext(t)
  const sound = makeSound()
  sound.foley.passage = { ring: new Uint8Array(100) }
  sound.prepare(6)
  sound.ctx.createBuffer = () => { throw Error('allocation refused') }
  sound.warm(7)
  sound.update()
  sound.idle()
  assert.equal(sound.failed, true)
  assert.equal(sound.on, false)
  assert.equal(sound.passage, null)
})
