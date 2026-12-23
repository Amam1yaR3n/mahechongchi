import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Scene } from 'three'
import { setup } from './audio-context.js'
import { makeRunner } from '../src/runner.js'

function dinosaurScene(t) {
  const pcm = readFileSync(new URL('../src/dinosaur.pcm', import.meta.url))
  const { sound, p, motion, plays } = setup(t, null, pcm)
  sound.ctx.createStereoPanner = () => ({ connect: to => to, pan: {
    setTargetAtTime(value) { this.value = value },
  } })
  Object.assign(p, { age: 4, x: 0, y: 0, z: 0, yaw: 0 })
  const tile = { age: 4, movers: [], swimmers: [], giants: [], flock: [] }
  const tiles = [tile]
  function tick(time) {
    sound.ctx.currentTime = time
    sound.update(p, motion, false, 'plain', 0, null, 0, tiles)
  }
  return { sound, p, plays, tile, tick }
}

test('All dinosaur sizes and habitats share one unpitched sample without a chorus', t => {
  const { sound, tile, tick, plays, p } = dinosaurScene(t)
  const calls = sound.dinosaurs
  const left = { x: -8, y: 0, z: -6, type: 'animal', size: .74 }
  tile.movers.push(left, { ...left, size: 3.2, x: 10 })
  tick(0)
  tick(.7)
  assert.equal(calls.voice.o, left)
  const level = calls.voice.gain.target.value
  assert(calls.voice.pan.value < 0)
  p.yaw = Math.PI
  p.z = 56
  tick(1)
  assert(calls.voice.pan.value > 0 && calls.voice.gain.target.value < level)
  p.z = p.yaw = 0
  tick(7.6)
  assert.equal(plays.length, 1)
  assert(calls.next >= 7.7 && calls.next <= 11.7)
  tick(calls.next)
  assert.equal(calls.voice.o.size, 3.2)
  tile.movers.length = 0
  for (const [group, type] of [['swimmers', 'beast'], ['movers', 'beast'], ['flock', undefined],
                               ['giants', 'ankylosaur'], ['giants', 'mosasaur'],
                               ['giants', 'triceratops'], ['giants', 'rex']]) {
    tile[group].push({ ...left, type, phase: 0 })
    tick(calls.next)
    assert.equal(calls.voice.o, tile[group].pop())
  }
  assert.equal(plays.length, 9)
  assert.equal(calls.buffer.duration, 2.96)
  assert.equal(calls.buffer.sampleRate, 24000)
  assert(plays.every(s => s.buffer === calls.buffer && s.playbackRate.value === 1 && !s.loop))
})

test('Calls avoid submerged, distant and airborne targets and clear on mute, restart and epoch change', t => {
  const { sound, tile, tick, plays, p } = dinosaurScene(t)
  const local = { x: 9, y: 0, z: -8, type: 'animal' }
  tile.movers.push({ ...local, flight: {} }, { ...local, x: 130 }, { ...local, type: 'person' })
  tile.swimmers.push({ ...local, type: 'beast', phase: Math.PI / .66 })
  tile.flock.push({ ...local, gust: {} })
  tick(0)
  tick(1)
  assert.equal(plays.length, 0)
  tile.movers.push(local)
  p.starting = true
  tick(3)
  p.starting = false
  tick(4)
  tick(4.6)
  assert.equal(plays.length, 0)
  tick(4.7)
  let paused = false
  sound.ctx.suspend = () => { paused = true }
  sound.ctx.resume = () => { paused = false }
  sound.suspend(true)
  assert(paused && sound.dinosaurs.voice.src === plays[0])
  sound.suspend(false)
  assert(!paused && plays.length === 1)
  sound.toggle()
  assert(plays[0].stoppedAt > 4.7)
  tick(20)
  assert.equal(plays.length, 1)
  sound.toggle()
  tick(21)
  tick(22)
  sound.idle(true)
  assert(plays[1].stoppedAt > 22)
  tick(23)
  tick(24)
  p.age = 5
  tick(25)
  tick(50)
  assert(plays[2].stoppedAt > 25 && plays.length === 3 && !sound.dinosaurs.voice)
})

test('Powder follows each snow bank, settles on release and never replays a stale crest', t => {
  const pcm = readFileSync(new URL('../src/snow-wall.pcm', import.meta.url))
  const { sound, p, motion } = setup(t, null, null, pcm)
  const snow = sound.snowSound, pans = [], starts = []
  const source = sound.ctx.createBufferSource.bind(sound.ctx)
  sound.ctx.createBufferSource = () => ({ ...source(), start: (now, offset) => starts.push(offset) })
  sound.ctx.createStereoPanner = () => {
    const pan = {}
    pans.push(pan)
    return { pan, connect: node => node }
  }
  Object.assign(p, { age: 3, v: 68 })
  const wave = { clock: { value: 1 }, join: true }
  function update(leftHeight, rightHeight) {
    Object.assign(wave, { leftHeight, rightHeight })
    sound.update(p, motion, false, 'plain', 0, null, 0, null, wave)
    return sound.wind.gain.target.value
  }
  const wind = update(0, 0)
  assert(!snow.voices)
  assert(update(2.8, 1.9) < wind)
  const [left, right] = snow.voices
  assert(pans[0].value < 0 && pans[1].value > 0)
  assert(left.gain.target.value > right.gain.target.value)
  for (const [voice, duration] of [[left, 6.9], [right, 7.45]]) {
    const { buffer, loop } = voice.src
    assert(loop && buffer.sampleRate === 20000 && buffer.duration === duration)
    const samples = buffer.getChannelData(0)
    assert(Math.abs(samples[0] - samples.at(-1)) < .01)
    const peak = samples.reduce((max, f) => Math.max(max, Math.abs(f)), 0)
    assert(peak > .2 && peak < .75)
  }
  const rate = left.src.playbackRate.target.value
  p.v = 155
  update(0, 3)
  assert(left.src.playbackRate.target.value > rate)
  assert.equal(left.gain.target.value, 0)
  const full = right.gain.target.value
  motion.pre = .85
  update(0, 3)
  assert(right.gain.target.value < full * .25)
  motion.pre = 0
  wave.join = p.running = false
  sound.idle()
  update(.2, .4)
  assert.equal(snow.voices[1], right)
  assert(right.gain.target.value > 0 && right.gain.target.value < full)
  update(0, 0)
  assert(!snow.voices && left.src.stoppedAt && right.src.stoppedAt)
  update(.3, .3)
  assert(!snow.voices)
  wave.join = p.running = true
  wave.clock.value = 4.1
  update(2, 2)
  assert.notEqual(starts[0], starts[2])
  sound.toggle()
  update(2, 2)
  assert(!snow.voices)
  sound.toggle()
  update(2, 2)
  assert(snow.voices)
  sound.idle(true)
  assert(!snow.voices)
})

test('Sand loops keep stereo grains and rolling crests continuous through short hops', t => {
  const pcm = readFileSync(new URL('../src/sandstorm.pcm', import.meta.url))
  const { sound, p, motion } = setup(t, pcm)
  const sand = sound.sandSound
  const run = (v, wake) => {
    p.v = v
    sound.update(p, motion, false, 'desert', 0, null, wake)
    return sound.wind.gain.target.value
  }
  const airWind = run(100, 0)
  assert(!sand.low)
  assert(run(100, 1.54) < airWind)
  const { low, fine } = sand
  for (const [voice, length] of [[fine, 84000], [low, 90000]]) {
    const clip = voice.src.buffer
    assert(voice.src.loop && clip.channels === 2 && clip.sampleRate === 20000)
    const l = clip.getChannelData(0), r = clip.getChannelData(1)
    assert.equal(l.length, length)
    assert.notDeepEqual(l, r)
    for (const a of [l, r]) {
      assert(Math.max(...a.map(Math.abs)) < .7)
      assert(Math.abs(a[0] - a.at(-1)) < .08)
    }
  }
  const first = low.gain.target.value
  run(174, 1.54)
  const next = low.gain.target.value
  run(396, 1.54)
  assert(first < next && next < low.gain.target.value)
  const peak = low.gain.target.value
  motion.pre = .9
  run(396, 1.54)
  assert(low.gain.target.value < .2 * peak)
  run(396, 0)
  assert.equal(low.gain.target.value + fine.gain.target.value, 0)
  sound.ctx.currentTime = .22
  run(396, 1.54)
  assert.equal(sand.fine, fine)
  assert.equal(sand.low, low)
  sound.idle()
  sound.ctx.currentTime += 1.5
  run(396, 0)
  assert(!sand.low && fine.src.stoppedAt && low.src.stoppedAt)
  run(100, 1.54)
  sound.toggle()
  run(100, 1.54)
  assert(!sand.low)
  sound.toggle()
  run(100, 1.54)
  assert(sand.low)
  sound.idle(true)
  assert(!sand.low)
})

test('The stereo restart peaks with camera recoil and decays before the next push-off', t => {
  const { sound } = setup(t)
  const [clip] = sound.relaunchClips
  const left = clip.getChannelData(0), right = clip.getChannelData(1)
  assert.equal(clip.channels, 2)
  assert.equal(clip.sampleRate, 24000)
  assert.equal(left.length, .54 * clip.sampleRate)
  assert.notDeepEqual(left, right)
  const energy = new Float64Array(54)
  for (const channel of [left, right]) {
    assert(Math.abs(channel[0]) < .0001 && Math.abs(channel.at(-1)) < .0001)
    for (const [i, sample] of channel.entries()) {
      assert(Math.abs(sample) < .75)
      energy[Math.floor(i / 240)] += sample ** 2
    }
  }
  const peak = Math.max(...energy)
  assert(energy.indexOf(peak) >= 6 && energy.indexOf(peak) <= 9)
  assert(Math.max(...energy.slice(44)) < .002 * peak)
})

test('Restart follows force, clears space in the wind and respects mute, milestones and reset', t => {
  const { sound, plays, p, motion } = setup(t)
  const wind = () => {
    sound.update(p, motion, false, 'city')
    return sound.wind.gain.target.value
  }
  const full = wind()
  sound.pushOff(0)
  assert.equal(plays.length, 0)
  sound.pushOff(.5)
  sound.pushOff(1)
  assert.equal(plays.length, 1)
  assert(wind() < full)
  sound.idle()
  assert.equal(plays[0].stoppedAt, undefined)
  sound.ctx.currentTime = .6
  assert.equal(wind(), full)
  sound.pushOff(1)
  assert.equal(plays[1].buffer, plays[0].buffer)
  assert(plays[1].output.gain.value > plays[0].output.gain.value)
  sound.toggle()
  sound.pushOff(1)
  assert.equal(plays.length, 2)
  assert(plays[1].stoppedAt < .64)
  sound.toggle()
  sound.ctx.currentTime = 1.2
  sound.swoosh = { voice: { hit: 1.38, crossed: false }, cancel() {} }
  sound.pushOff(1)
  assert(plays[2].output.gain.value < plays[1].output.gain.value * .5)
  sound.idle(true)
  assert(plays[2].stoppedAt < 1.24)
  assert.equal(wind(), full)
})

test('Giant banyans have separate roots and landings with independent position, mute and reset', t => {
  const { sound, plays, p, motion } = setup(t)
  sound.ctx.createStereoPanner = () => ({ pan: {}, connect() {} })
  const frame = () => sound.update(p, motion, false, 'forest')
  for (const [bank, length] of [[sound.banyanRoots, 29280], [sound.banyanFalls, 26880]]) {
    assert.equal(bank.length, 2)
    assert.notDeepEqual(bank[0].getChannelData(0), bank[1].getChannelData(0))
    for (const clip of bank) {
      const a = clip.getChannelData(0)
      assert.equal(clip.sampleRate, 24000)
      assert.equal(a.length, length)
      assert.ok(Math.abs(a[0]) < .001 && Math.abs(a.at(-1)) < .001)
      const peak = Math.max(...a.map(Math.abs))
      assert.ok(peak > .3 && peak < .78)
    }
  }
  sound.onGiantHit('statue', 50)
  sound.onGiantHit('banyan', 50)
  sound.onPressureBreak('banyan', 30, -8)
  sound.onPressureBreak('banyanLand', 10, 8)
  frame()
  assert.equal(plays.length, 3)
  assert.ok(plays.slice(0, 2).every(s => sound.banyanRoots.includes(s.buffer)))
  assert.ok(sound.banyanFalls.includes(plays[2].buffer))
  assert.ok(plays[0].output.gain.value > plays[1].output.gain.value)
  assert.ok(plays[1].output.output.pan.value < 0 && plays[2].output.output.pan.value > 0)
  sound.ctx.currentTime = 1.5
  sound.onGiantHit('banyan', 50)
  sound.onPressureBreak('banyanLand', 70, 8)
  frame()
  assert.notEqual(plays[0].buffer, plays[3].buffer)
  assert.notEqual(plays[2].buffer, plays[4].buffer)
  assert.ok(plays[4].output.gain.value < plays[2].output.gain.value)
  sound.onPressureBreak('banyanLand', 20, 8)
  sound.toggle()
  sound.onGiantHit('banyan', 50)
  sound.toggle()
  sound.ctx.currentTime = 2
  frame()
  assert.equal(plays.length, 5)
  assert.ok(plays.every(s => s.stoppedAt < 2))
  sound.onGiantHit('banyan', 50)
  sound.idle(true)
  assert.ok(plays[5].stoppedAt < 2.05)
})

test('Tree knocks and breaks use distinct short clips with no synth or repeated take', t => {
  const { sound, plays, notes } = setup(t)
  const clips = [...sound.treeStops, ...sound.treeSnaps]
  const samples = clips.map(c => c.getChannelData(0))
  assert.deepEqual(samples.map(x => x.length), [5040, 5040, 7440, 7440, 7440])
  assert.equal(new Set(samples.map(x => Buffer.from(x.buffer).toString('base64'))).size, 5)
  for (const x of samples) {
    assert.ok(Math.abs(x[0]) < .0001 && Math.abs(x.at(-1)) < .0001)
    const peak = Math.max(...x.map(Math.abs))
    assert.ok(peak > .1 && peak < .7)
  }
  for (let i = 0; i < 12; i++) {
    sound.ctx.currentTime = i
    const snapped = i >= 4
    sound.treeHit(snapped, snapped ? 30 : 10)
    assert.ok((snapped ? sound.treeSnaps : sound.treeStops).includes(plays[i].buffer))
    assert.notEqual(plays[i].buffer, plays[i-1]?.buffer)
  }
  assert.equal(notes.length, 0)
})

test('Tree knocks debounce independently and close breaks overlap with a lighter take', t => {
  const { sound, plays } = setup(t)
  sound.treeHit(false, 9)
  sound.ctx.currentTime = .05
  sound.treeHit(false, 9)
  assert.equal(plays.length, 1)
  sound.ctx.currentTime = .07
  sound.treeHit(true, 32)
  assert.equal(plays.length, 2)
  sound.ctx.currentTime = .11
  sound.treeHit(true, 32)
  assert.equal(plays.length, 3)
  assert.equal(plays[1].stoppedAt, undefined)
  assert.notEqual(plays[1].buffer, plays[2].buffer)
  assert.ok(plays[2].output.gain.value < plays[1].output.gain.value)
  sound.ctx.currentTime = .33
  sound.treeHit(true, 32)
  assert.ok(plays[1].stoppedAt < .37)
  assert.ok(plays[3].output.gain.value < plays[1].output.gain.value)
  sound.toggle()
  sound.treeHit(true, 32)
  assert.equal(plays.length, 4)
  assert.ok(plays.every(s => s.stoppedAt < .37))
  sound.toggle()
  sound.treeHit(true, 32)
  sound.idle(true)
  assert.ok(plays[4].stoppedAt < .37)
})

test('A final tree inside either cooldown is heard without another collision', t => {
  const { sound, plays, p, motion } = setup(t)
  const frame = time => {
    sound.ctx.currentTime = time
    sound.update(p, motion, false, 'forest')
  }
  sound.treeHit(true, 32)
  sound.onPressureBreak('tree', 5, -8)
  frame(0)
  frame(.01)
  sound.treeHit(true, 32)
  sound.onPressureBreak('tree', 7, 8)
  frame(.01)
  assert.equal(plays.length, 2)
  frame(.034)
  frame(1)
  assert.equal(plays.length, 4)
  assert.ok(plays.every(s => sound.treeSnaps.includes(s.buffer)))
})

test('One frame of fallen trees builds from two breaks to a low crack and two separated edges', t => {
  const { sound, plays, p, motion } = setup(t)
  sound.ctx.createStereoPanner = () => ({ pan: {}, connect() {} })
  const frame = time => {
    sound.ctx.currentTime = time
    sound.update(p, motion, false, 'forest')
  }
  sound.onPressureBreak('tree', 5, -5)
  frame(0)
  sound.ctx.currentTime = 1
  for (let i = 0; i < 100; i++) sound.onPressureBreak('tree', 12, 10)
  sound.onPressureBreak('tree', 5, -5)
  frame(1)
  assert.equal(plays.length, 2)
  frame(1.04)
  assert.equal(plays.length, 3)
  assert.ok(plays[1].output.output.pan.value < 0 && plays[2].output.output.pan.value > 0)
  const gain = i => plays[i].output.gain.value
  assert.ok(gain(1) > gain(0) && gain(1) <= gain(0) * 1.15 && gain(2) < gain(1))
  frame(1.07)
  assert.equal(plays.length, 4)
  assert.ok(plays[3].playbackRate.value < .6 && gain(3) > gain(1))
  frame(1.12)
  assert.equal(plays.length, 5)
  frame(1.18)
  frame(1.24)
  frame(2)
  assert.equal(plays.length, 6)
  assert.ok(plays[4].output.output.pan.value < 0 && plays[5].output.output.pan.value > 0)
  assert.ok(plays[4].playbackRate.value < .9 && plays[5].playbackRate.value > 1.1)
  sound.onPressureBreak('shrub', 5, -5)
  frame(3)
  assert.ok(gain(6) < gain(0) && plays[6].playbackRate.value > 1.2)
})

test('Tree bursts scale by density and keep one-sided falls local', t => {
  const { sound, plays, p, motion } = setup(t)
  sound.ctx.createStereoPanner = () => ({ pan: {}, connect() {} })
  let time = 0
  const burst = (count, kind = 'tree', distance = 5) => {
    const start = plays.length
    sound.ctx.currentTime = ++time
    for (let i = 0; i < count; i++) sound.onPressureBreak(kind, distance, -9)
    for (let frame = 0; frame < 30; frame++) {
      sound.ctx.currentTime = time + frame / 60
      sound.update(p, motion, false, 'forest')
    }
    return plays.slice(start)
  }
  for (const [index, n] of [1, 2, 3, 5, 8].entries()) {
    const sources = burst(n)
    assert.equal(sources.length, index + 1)
    assert.ok(sources.every(s => s.output.output.pan.value < 0))
  }
  const gains = n => burst(n).map(s => s.output.gain.value.toFixed(6))
  assert.deepEqual(gains(1000), gains(100))
  assert.ok(burst(8, 'tree', 65)[2].output.gain.value < burst(8)[2].output.gain.value)
  for (const kind of ['shrub', 'mast', 'timber', 'sail']) assert.equal(burst(20, kind).length, 5)
})

test('Direct tree strikes across frames add weight, briefly clear the wind, then recover', t => {
  const { sound, plays, p, motion } = setup(t)
  const frame = (time, hit) => {
    sound.ctx.currentTime = time
    if (hit) sound.treeHit(true, 45)
    sound.update(p, motion, false, 'forest')
    return sound.wind.gain.target.value
  }
  const full = frame(0, true)
  assert.equal(frame(.04, true), full)
  assert.ok(frame(.08, true) < full)
  assert.ok(plays.some(s => s.playbackRate.value < .6))
  frame(.12)
  assert.equal(plays.length, 4)
  assert.equal(frame(.45, true), full)
  assert.equal(frame(.55), full)
  assert.equal(plays.length, 5)
})

test('Muting or restarting clears ongoing and pending layers across all tree players', t => {
  const { sound, plays, p, motion } = setup(t)
  for (const reset of [() => { sound.toggle(); sound.toggle() }, () => sound.idle(true)]) {
    const start = plays.length
    for (let i = 0; i < 3; i++) {
      sound.treeHit(true, 32)
      sound.onPressureBreak('tree', 4, 0)
    }
    sound.update(p, motion, false, 'forest')
    assert.equal(plays.length, start + 2)
    sound.ctx.currentTime += .07
    sound.update(p, motion, false, 'forest')
    assert.equal(plays.length, start + 5)
    reset()
    sound.ctx.currentTime += .2
    sound.update(p, motion, false, 'forest')
    assert.equal(plays.length, start + 5)
    assert.ok(plays.every(s => s.stoppedAt < sound.ctx.currentTime))
  }
})

test('Rock stops use short knocks and heavier rocks break at a lower pitch', t => {
  const { sound, plays, notes } = setup(t)
  const clips = [...sound.rockStops, ...sound.rockBreaks]
  assert.deepEqual(clips.map(c => c.getChannelData(0).length), [4320, 4320, 10560, 10560, 10560])
  for (const clip of clips) {
    const x = clip.getChannelData(0)
    const attack = x.findIndex(v => Math.abs(v) > .03)
    assert.ok(attack > 0 && attack < .01 * clip.sampleRate)
    assert.ok(Math.abs(x.at(-1)) < .0001 && Math.max(...x.map(Math.abs)) < .7)
  }
  for (let i = 0; i < 10; i++) {
    sound.ctx.currentTime = i
    const broken = i >= 2
    sound.rockHit(broken, broken ? 32 : 10, i % 2 ? 3 : .5)
    assert.ok((broken ? sound.rockBreaks : sound.rockStops).includes(plays[i].buffer))
    assert.notEqual(plays[i].buffer, plays[i-1]?.buffer)
  }
  assert.ok(plays[3].playbackRate.value < plays[2].playbackRate.value)
  assert.ok(plays[3].output.gain.value > plays[2].output.gain.value)
  assert.equal(notes.length, 0)
})

test('Rapid rock breaks release the previous tail and respect mute and restart', t => {
  const { sound, plays } = setup(t)
  sound.rockHit(true, 38, 1)
  sound.ctx.currentTime = .04
  sound.rockHit(true, 38, 1)
  assert.equal(plays.length, 2)
  assert.notEqual(plays[0].buffer, plays[1].buffer)
  sound.ctx.currentTime = .16
  sound.rockHit(true, 38, 1)
  assert.ok(plays[0].stoppedAt < .2)
  assert.ok(plays[1].output.gain.value < plays[0].output.gain.value)
  sound.toggle()
  sound.rockHit(true, 38, 1)
  assert.equal(plays.length, 3)
  assert.ok(plays.every(s => s.stoppedAt < .2))
  sound.toggle()
  sound.rockHit(true, 38, 1)
  sound.idle(true)
  assert.ok(plays[3].stoppedAt < .2)
})

test('The tower bank uses the selected demolition takes and keeps glass secondary', t => {
  const { sound } = setup(t)
  const body = readFileSync(new URL('../docs/audio/tower/power/pcm/B.pcm', import.meta.url))
  const start = sound.towerStops.reduce((n, clip) => n + clip.getChannelData(0).length * 2, 0)
  assert.deepEqual(sound.towerPcm.subarray(start, start + body.length), body)
  const rms = clip => {
    const samples = clip.getChannelData(0)
    return Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length)
  }
  const quietestWall = Math.min(...sound.towerBreaks.map(rms))
  for (const glass of sound.towerGlass) {
    const relativeDb = 20 * Math.log10(rms(glass) / quietestWall)
    assert.ok(relativeDb > -18 && relativeDb < -12)
  }
})

test('Tower hits keep the glass behind the wall and omit it on stops and stripped facades', t => {
  const { sound, plays, notes } = setup(t)
  const clips = [...sound.towerStops, ...sound.towerBreaks, ...sound.towerGlass]
  assert.deepEqual(clips.map(c => c.getChannelData(0).length), [5280,5280,16320,16320,16320,13440,13440])
  for (const c of clips) {
    const x = c.getChannelData(0)
    assert.ok(Math.abs(x[0]) < .0001 && Math.abs(x.at(-1)) < .0001)
    const attack = x.findIndex(v => Math.abs(v) > .002) / c.sampleRate
    if (sound.towerGlass.includes(c)) assert.ok(attack > .03 && attack < .06)
    else assert.ok(attack >= 0 && attack < .015)
  }
  sound.towerHit(false, 9)
  assert.ok(sound.towerStops.includes(plays[0].buffer))
  sound.ctx.currentTime = 1
  sound.towerHit(true, 40, false)
  assert.ok(sound.towerBreaks.includes(plays[1].buffer))
  sound.ctx.currentTime = 2
  sound.towerHit(true, 40, true)
  assert.equal(plays.length, 4)
  assert.notEqual(plays[1].buffer, plays[2].buffer)
  assert.ok(sound.towerGlass.includes(plays[3].buffer))
  assert.equal(plays[2].output, plays[3].output)
  assert.equal(notes.length, 0)
})

test('Rapid tower hits preserve glass, fade both layers and leave the car impact alone', t => {
  const { sound, plays } = setup(t)
  sound.carHit(true, 35)
  sound.towerHit(true, 45, true)
  sound.ctx.currentTime = .08
  sound.towerHit(true, 45, true)
  assert.equal(plays.length, 5)
  assert(sound.towerGlass.includes(plays[4].buffer))
  assert.equal(plays[3].output, plays[4].output)
  sound.ctx.currentTime = .4
  sound.towerHit(true, 45, true)
  assert.equal(plays.length, 7)
  assert.equal(plays[0].stoppedAt, undefined)
  assert.ok(plays[1].stoppedAt < .45 && plays[2].stoppedAt < .45)
  assert.ok(plays[3].output.gain.value < plays[1].output.gain.value)
  plays[1].onended()
  plays[2].onended()
  sound.toggle()
  assert.ok(plays.slice(3).every(s => s.stoppedAt < .45))
  sound.towerHit(true, 45, true)
  assert.equal(plays.length, 7)
  sound.toggle()
  sound.towerHit(true, 45, true)
  sound.idle(true)
  assert.ok(plays[7].stoppedAt < .45 && plays[8].stoppedAt < .45)
})

test('Car stops and launches play different takes with clean edges and no synth hit', t => {
  const { sound, plays, notes } = setup(t)
  const clips = [...sound.carStops, ...sound.carLaunches]
  assert.equal(new Set(clips.map(c => Buffer.from(c.getChannelData(0).buffer).toString('base64'))).size, 6)
  for (const [i, clip] of clips.entries()) {
    const a = clip.getChannelData(0)
    assert.equal(a.length, i < 2 ? 6000 : 12000)
    assert.ok(Math.abs(a[0]) < .0001 && Math.abs(a.at(-1)) < .0001)
    const peak = Math.max(...a.map(Math.abs))
    assert.ok(peak > .1 && peak < .7)
  }
  for (let i = 0; i < 16; i++) {
    sound.ctx.currentTime = i
    const launch = i >= 4
    sound.carHit(launch, launch ? 35 : 8)
    assert.ok((launch ? sound.carLaunches : sound.carStops).includes(plays[i].buffer))
    assert.notEqual(plays[i].buffer, plays[i-1]?.buffer)
  }
  assert.equal(notes.length, 0)
})

test('Dense car collisions keep the second launch, debounce knocks and respect mute and restart', t => {
  const { sound, plays } = setup(t)
  const hit = (time, launch = true) => {
    sound.ctx.currentTime = time
    sound.carHit(launch, 34)
  }
  hit(0, false)
  hit(.15, false)
  assert.equal(plays.length, 1)
  hit(1)
  hit(1.05)
  hit(1.13)
  assert.equal(plays.length, 4)
  assert.ok(plays[1].stoppedAt < 1.18)
  assert.ok(plays[2].output.gain.value < plays[1].output.gain.value)
  plays[1].onended()
  sound.toggle()
  assert.ok(plays[2].stoppedAt < 1.18 && plays[3].stoppedAt < 1.18)
  hit(2)
  assert.equal(plays.length, 4)
  sound.toggle()
  hit(2.01)
  sound.idle(true)
  hit(2.02)
  assert.equal(plays.length, 6)
})

for (const [surface, key, duration, count, age = 0] of [
  ['city', 'citySteps', .16, 8],
  ['forest', 'grassSteps', .18, 8],
  ['ridge', 'ridgeSteps', .175, 5],
  ['beach', 'beachSteps', .185, 8],
  ['sea', 'seaSteps', .181, 8],
  ['desert', 'desertSteps', .165, 8],
  ['plain', 'snowSteps', .193, 8, 3],
  ['sea', 'iceSteps', .155, 8, 3],
  ['plain', 'basaltSteps', .175, 8, 6],
  ['plain', 'ashSteps', .184, 8, 5],
]) {
  test(`${count} ${key} takes have clean edges and follow the animated gait`, t => {
    const { sound, plays, notes, p, motion } = setup(t)
    p.age = age
    const runner = makeRunner(new Scene())
    const bank = sound[key]
    const clips = bank.clips.map(b => {
      const data = b.getChannelData(0)
      assert.equal(b.channels, 1)
      assert.equal(data.length / b.sampleRate, duration)
      assert.ok(Math.abs(data[0]) < .0001 && Math.abs(data.at(-1)) < .0001)
      assert.ok(Math.max(...data) > .05 && Math.max(...data.map(Math.abs)) < .9)
      return Buffer.from(data.buffer).toString('base64')
    })
    assert.equal(new Set(clips).size, count)
    let contacts = 0
    const last = []
    for (let frame = 0; frame < 300; frame++) {
      const step = runner.animate(1 / 60, true, p.v, 0, 0, 0, motion)
      sound.update(p, motion, step, surface, runner.stepSide)
      if (step) {
        const side = ++contacts % 2, clip = plays.at(-1).buffer
        assert.ok(bank.clips.includes(clip))
        if (surface !== 'ridge') assert.equal(bank.clips.indexOf(clip) % 2, side)
        assert.notEqual(clip, last[side])
        last[side] = clip
      }
      assert.equal(plays.length, contacts)
    }
    assert.ok(contacts > 15)
    assert.equal(notes.length, 0)
  })

  test(`${key} respect contact, mute and hard landings, and fade at speed`, t => {
    const { sound, plays, notes, p, motion } = setup(t)
    p.age = age
    const step = (patch = {}) => sound.update({ ...p, ...patch }, motion, true, surface, 0)
    for (const patch of [{ air: 1 }, { running: false }, { blocked: true }, { age: 7 }]) step(patch)
    sound.toggle()
    step()
    sound.toggle()
    motion.land(.8)
    step()
    assert.equal(plays.length + notes.length, 0)
    motion.updateFlight(p, .12, false)
    step()
    step({ v: 90 })
    assert.ok(plays[0].output.gain.value > plays[1].output.gain.value)
    assert.equal(plays.length, 2)
    assert.equal(notes.length, 0)
  })
}

test('All five ridge takes play once per round, with no repeats in the last two contacts', t => {
  const { sound, p, motion, plays } = setup(t)
  for (let i = 0; i < 100; i++) {
    sound.update(p, motion, true, 'ridge', i % 2)
    const clip = plays[i].buffer
    assert.notEqual(clip, plays[i - 1]?.buffer)
    assert.notEqual(clip, plays[i - 2]?.buffer)
    if (i % 5 === 4) assert.equal(new Set(plays.slice(-5).map(play => play.buffer)).size, 5)
  }
})

test('The first contact follows the new ground and era', t => {
  const { sound, plays, notes, p, motion } = setup(t)
  const step = (surface, age = 0) => sound.update({ ...p, age }, motion, true, surface, 0)
  step('city')
  step('forest')
  step('city')
  step('plain', 4)
  for (const [i, play] of plays.entries()) {
    const bank = i % 2 ? sound.grassSteps : sound.citySteps
    assert.ok(bank.clips.includes(play.buffer))
    if (i >= 2) assert.notEqual(play.buffer, plays[i - 2].buffer)
  }
  assert.equal(notes.length, 0)
  step('ridge', 5)
  assert.ok(sound.ridgeSteps.clips.includes(plays.at(-1).buffer))
  step('beach')
  assert.ok(sound.beachSteps.clips.includes(plays.at(-1).buffer))
  step('sea')
  assert.ok(sound.seaSteps.clips.includes(plays.at(-1).buffer))
  step('beach')
  assert.ok(sound.beachSteps.clips.includes(plays.at(-1).buffer))
  assert.equal(notes.length, 0)
  step('desert')
  assert.ok(sound.desertSteps.clips.includes(plays.at(-1).buffer))
  for (const [age, bank, surfaces] of [
    [3, sound.iceSteps, ['sea', 'lake', 'river']],
    [6, sound.basaltSteps, ['sea', 'lake', 'river', 'ridge', 'beach', 'desert', 'forest', 'plain']],
    [5, sound.ashSteps, ['forest', 'plain', 'city']],
    [5, sound.beachSteps, ['beach']],
    [5, sound.seaSteps, ['sea', 'lake', 'river']],
    [5, sound.desertSteps, ['desert']],
    [3, sound.snowSteps, ['ridge', 'beach', 'desert', 'forest', 'plain']],
  ]) for (const surface of surfaces) {
    const before = plays.length
    step(surface, age)
    assert.equal(plays.length, before + 1)
    assert.ok(bank.clips.includes(plays.at(-1).buffer))
  }
  assert.equal(notes.length, 0)
})

test('A water landing replaces the contact for that beat and scales with impact', t => {
  const { sound, plays, notes, p, motion } = setup(t)
  sound.toggle()
  sound.land(.8, 'sea', 0)
  sound.toggle()
  assert.equal(plays.length, 0)
  for (const force of [.12, .85]) {
    motion.land(force)
    sound.land(force, 'sea', 0)
    sound.update(p, motion, true, 'sea', 0)
    motion.updateFlight(p, .15, false)
  }
  assert.equal(plays.length, 2)
  assert.ok(plays.every(s => sound.seaSteps.clips.includes(s.buffer)))
  assert.ok(plays[1].playbackRate.value < plays[0].playbackRate.value)
  assert.ok(plays[1].output.gain.value > plays[0].output.gain.value)
  sound.update(p, motion, true, 'sea', 1)
  assert.equal(plays.length, 3)
  assert.equal(notes.length, 0)
})

test('A land impact carries exactly one material and suppresses even a light same-beat step', t => {
  const { sound, plays, notes, p, motion } = setup(t)
  assert.equal(sound.landings.length, 3)
  for (const [surface, age, key] of [
    ['city', 0, 'citySteps'], ['beach', 1, 'beachSteps'], ['desert', 2, 'desertSteps'],
    ['plain', 3, 'snowSteps'], ['lake', 3, 'iceSteps'], ['forest', 4, 'grassSteps'],
    ['plain', 5, 'ashSteps'], ['ridge', 5, 'ridgeSteps'], ['sea', 6, 'basaltSteps'],
  ]) {
    p.age = age
    for (const force of [.1, 1]) {
      sound.ctx.currentTime += .5
      const n = plays.length
      motion.land(force)
      sound.land(force, surface, age)
      sound.update(p, motion, true, surface, 0)
      assert.equal(plays.length, n + 2)
      assert.ok(sound.landings.includes(plays[n].buffer))
      assert.ok(sound[key].clips.includes(plays[n + 1].buffer))
      assert.equal(plays[n].playbackRate.value, plays[n + 1].playbackRate.value)
      motion.updateFlight(p, .2, false)
    }
    assert.notEqual(plays.at(-4).buffer, plays.at(-2).buffer)
    assert.ok(plays.at(-4).output.gain.value < plays.at(-2).output.gain.value)
    assert.ok(plays.at(-4).playbackRate.value > plays.at(-2).playbackRate.value)
  }
  sound.toggle()
  assert.ok(plays.at(-1).stoppedAt && plays.at(-2).stoppedAt)
  assert.equal(notes.length, 0)
})

test('River and lake contacts use the water takes except on ice and lava', t => {
  const { sound } = setup(t)
  for (const kind of ['river', 'lake']) {
    assert.equal(sound.stepsFor(kind, 0), sound.seaSteps)
    assert.equal(sound.stepsFor(kind, 3), sound.iceSteps)
    assert.equal(sound.stepsFor(kind, 6), sound.basaltSteps)
  }
})

test('Running wind opens the filter past the original gain ceiling and fades at idle', t => {
  const { sound, loops, p, motion } = setup(t)
  const wind = loops.find(s => s.output === sound.filter)
  assert.equal(wind.buffer.duration, 2)
  assert.equal(wind.buffer.sampleRate, sound.ctx.sampleRate)
  assert.ok(wind.buffer.getChannelData(0).some(x => Math.abs(x) > .5))
  let cutoff = 0
  for (const v of [12, 90, 195, 350]) {
    sound.update({ ...p, v, air: 2 }, motion, false, 'plain', 0)
    assert.equal(sound.wind.gain.target.value, .04 + .23 * Math.min(1, v / 132))
    assert.ok(sound.filter.frequency.target.value > cutoff)
    cutoff = sound.filter.frequency.target.value
  }
  sound.idle(true)
  assert.equal(sound.wind.gain.target.value, 0)
})

test('The final crossing silences wind and restarts even as the meteor accelerates', t => {
  const { sound, p, motion, plays } = setup(t)
  const wind = () => {
    sound.update(p, motion, p.age === 7, 'ash', 0)
    return sound.wind.gain.target.value
  }
  Object.assign(p, { age: 6, v: 396 })
  assert.ok(wind() > 0)
  sound.pushOff(1, p.age)
  assert.equal(plays.length, 1)
  p.age = 7
  motion.pre = 1
  assert.equal(wind(), 0)
  assert.ok(plays[0].stoppedAt < .05)
  motion.pre = 0
  for (const time of [1, 9, 16, 180]) {
    sound.ctx.currentTime = time
    p.v += 200
    assert.equal(wind(), 0)
  }
  sound.idle()
  sound.pushOff(1, p.age)
  assert.equal(wind(), 0)
  assert.equal(plays.length, 1)
  p.age = 0
  assert.ok(wind() > 0)
  sound.pushOff(1, p.age)
  assert.equal(plays.length, 2)
})

test('Wind eases only during water contact and recovers on shore or in flight', t => {
  const { sound, p, motion } = setup(t)
  const wind = (kind, patch) => {
    sound.update({ ...p, v: 80, ...patch }, motion, false, kind, 0)
    return sound.wind.gain.target.value
  }
  const land = wind('beach')
  assert.ok(land > 0)
  for (const kind of ['sea', 'river', 'lake']) {
    assert.equal(wind(kind), land / 4)
    assert.equal(wind(kind, { air: 2 }), land)
    assert.equal(wind(kind, { age: 3 }), land)
    assert.equal(wind(kind, { running: false }), 0)
    assert.equal(wind('beach'), land)
  }
})

test('Rapid contacts keep the splash attack and release the tail earlier as cadence rises', t => {
  const { sound, p, motion, plays } = setup(t)
  sound.ctx.currentTime = 5
  for (const v of [32, 85, 145, 340]) {
    sound.update({ ...p, v }, motion, true, 'sea', 0)
    const play = plays.at(-1)
    assert.ok(play.playbackRate.value >= .96 && play.playbackRate.value <= 1.02)
    assert.ok(play.output.gain.value > .4)
  }
  assert.equal(plays.length, 4)
  assert.equal(plays[1].output.gain.target, undefined)
  const medium = plays[2].output.gain.target, fast = plays[3].output.gain.target
  assert.equal(fast.value, 0)
  assert.ok(5.05 < fast.time && fast.time < medium.time && medium.time < 5.14)
})

test('Wave impacts use the matching banks independently of direct impacts and each other', t => {
  const { sound, plays, p, motion } = setup(t)
  const audio = sound.ctx
  audio.createStereoPanner = () => ({ pan: {}, connect() {} })
  for (const kind of ['car', 'tree', 'pole', 'glass', 'facade', 'collapse']) {
    for (let i = 0; i < 30; i++) sound.onPressureBreak(kind, 15, kind === 'tree' ? -9 : 9)
  }
  sound.update(p, motion, false, 'city')
  const banks = [sound.carLaunches, sound.treeSnaps, sound.carStops, sound.towerGlass,
    sound.towerBreaks, sound.towerBreaks]
  assert.equal(plays.length, banks.length)
  plays.forEach((src, i) => {
    assert(banks[i].includes(src.buffer))
    assert.equal(Math.sign(src.output.output.pan.value), i === 1 ? -1 : 1)
  })
  assert(plays[4].playbackRate.value > 1 && plays[5].playbackRate.value < 1)
  audio.currentTime = .03
  sound.onPressureBreak('car', 5, 4)
  sound.update(p, motion, false, 'city')
  assert.equal(plays.length, 6)
  sound.carHit(true, 80)
  assert.equal(plays.length, 7)
  assert.equal(plays[0].stoppedAt, undefined)
  assert(plays[6].output.gain.value > plays[0].output.gain.value)
})

test('Distant breaks attenuate, mute and restart clear pending and playing voices', t => {
  const { sound, plays, p, motion } = setup(t)
  const frame = () => sound.update(p, motion, false, 'forest')
  sound.onPressureBreak('tree', 5, 0)
  frame()
  sound.ctx.currentTime = 1
  sound.onPressureBreak('tree', 65, 0)
  frame()
  assert(plays[1].output.gain.value < plays[0].output.gain.value)
  sound.onPressureBreak('pole', 10, 0)
  sound.toggle()
  assert(plays[1].stoppedAt > 1)
  sound.onPressureBreak('glass', 10, 0)
  sound.toggle()
  frame()
  assert.equal(plays.length, 2)
  sound.onPressureBreak('tree', 8, 0)
  frame()
  sound.onPressureBreak('facade', 8, 0)
  sound.idle(true)
  frame()
  assert(plays[2].stoppedAt > 1)
  assert.equal(plays.length, 3)
})

test('A knock cannot silence a break, and the last hit survives until the next audio frame', t => {
  const { sound, plays, p, motion } = setup(t)
  const hit = broken => {
    sound.carHit(broken, 35)
    sound.rockHit(broken, 35, 2)
    sound.towerHit(broken, 45, broken)
  }
  hit(false)
  sound.ctx.currentTime = .01
  hit(true)
  assert.equal(plays.length, 7)
  sound.ctx.currentTime = .02
  hit(true)
  assert.equal(plays.length, 7)
  sound.ctx.currentTime = .05
  sound.update(p, motion, false, 'city')
  assert.equal(plays.length, 11)
  for (const bank of [sound.carLaunches, sound.rockBreaks, sound.towerBreaks, sound.towerGlass])
    assert.equal(plays.filter(s => bank.includes(s.buffer)).length, 2)
})

test('Dense mixed waves stagger extra layers, bound playback and clear pending hits on reset or mute', t => {
  const { sound, plays, p, motion } = setup(t)
  const kinds = ['car', 'rock', 'pole', 'glass', 'facade', 'collapse', 'ice']
  const frame = dt => {
    sound.ctx.currentTime += dt
    sound.update(p, motion, false, 'city')
  }
  for (const reset of [null, () => sound.idle(true), () => { sound.toggle(); sound.toggle() }]) {
    const start = plays.length
    for (const kind of kinds) sound.onPressureBreak(kind, 10, -6)
    frame(1)
    assert.equal(plays.length, start + kinds.length)
    for (const kind of kinds)
      for (let i = 0; i < 100; i++) sound.onPressureBreak(kind, 5, 6)
    frame(.01)
    assert.equal(plays.length, start + kinds.length)
    reset?.()
    frame(.04)
    assert.equal(plays.length, start + kinds.length * (reset ? 1 : 2))
    for (let i = 0; i < 16; i++) {
      const previous = plays.length
      frame(1/60)
      assert.ok(plays.length - previous <= 3)
    }
    if (reset) assert.equal(plays.length, start + kinds.length)
    else {
      assert.ok(plays.length >= start + kinds.length * 3)
      assert.ok(plays.length <= start + kinds.length * 5)
      assert.ok(plays.slice(start + kinds.length * 2).filter(s => s.stoppedAt == null).length <= 9)
    }
    frame(.5)
  }
})

test('Blocked contacts choose the stopping material and stay out of crowd cascades', t => {
  const { sound, plays, notes } = setup(t)
  for (const [type, clips] of [
    ['person', sound.personHits], ['pole', sound.poleHits], ['cactus', sound.cactusHits],
    ['mesa', sound.rockStops], [undefined, sound.beachSteps.clips],
  ]) {
    for (let i = 0; i < 2; i++) {
      const n = plays.length
      sound.ctx.currentTime += .6
      for (let j = 0; j < 8; j++) sound.blockedHit(type, 4)
      assert.equal(plays.length, n + 1)
      assert.ok(clips.includes(plays[n].buffer))
      assert.notEqual(plays[n].buffer, plays[n - 1]?.buffer)
    }
  }
  assert.equal(sound.cascades.groups.size, 0)
  assert.equal(notes.length, 0)
  sound.toggle()
  sound.blockedHit('pole', 4)
  assert.equal(plays.length, 10)
  assert.ok(plays.at(-1).stoppedAt)
})

test('Partial damage and special contacts use their intended banks without generic hits', t => {
  const { sound, plays, notes, p, motion } = setup(t)
  const cases = [
    [sound.carStops, ['pole'], ['pole']],
    [sound.turbine.blade, [], ['blade']],
    [sound.turbine.rotor, [], ['rotor']],
    [sound.turbine.mast, [], ['turbine']],
    ...['steamer', 'sailboat', 'boat'].map(k => [sound.ship[k], [k], [k]]),
    ...['funnel', 'sail', 'mast'].map(k => [sound.ship[k], [], [k]]),
    [sound.timber.tiles, ['tiles'], ['tiles']],
    [sound.timber.doors, [], ['timber']],
    [sound.timber.hit, ['timberHit'], []],
    [sound.timber.collapse, [], ['timberCollapse']],
    [sound.rockBreaks, ['post','stack','mesa'], ['gravel','rock','stone']],
    [sound.iceCracks, [], ['crack']],
    [sound.iceCaps, [], ['cap']],
    [sound.iceBreaks, ['iceberg'], ['ice']],
    [sound.treeSnaps, ['cactus'], ['shrub']],
  ]
  for (const [bank, direct, wave] of cases) {
    for (const group of [direct, wave]) for (const kind of group) {
      sound.ctx.currentTime++
      const n = plays.length
      if (group === direct) sound.materialHit(kind, 60)
      else sound.onPressureBreak(kind, 5, -2)
      sound.update(p,motion,false,'forest')
      assert.equal(plays.length, n + 1, kind)
      assert.ok(bank.includes(plays[n].buffer), kind)
    }
  }
  assert.equal(notes.length, 0)
})

test('Turbines use separate takes for blocking, a direct hit, and each released part', t => {
  const { sound, plays, p, motion } = setup(t)
  const bank = sound.turbine
  const lengths = { knock: 320, blade: 540, rotor: 620, mast: 880, ground: 680, water: 820 }
  for (const [name, ms] of Object.entries(lengths)) {
    assert.equal(bank[name].length, 2)
    for (const clip of bank[name]) {
      const data = clip.getChannelData(0)
      assert.equal(data.length, ms * 24)
      assert.equal(clip.sampleRate, 24000)
      assert.equal(data[0], 0)
      assert.equal(data.at(-1), 0)
      assert.ok(Math.max(...data.map(Math.abs)) < .6 && data.slice(0, 1200).some(x => Math.abs(x) > .03))
    }
    assert.notDeepEqual(bank[name][0].getChannelData(0), bank[name][1].getChannelData(0))
  }
  // Let the fasteners end before the joint separates at about 280 ms.
  for (const clip of bank.mast) {
    const data = clip.getChannelData(0)
    const power = (from, to) => data.subarray(24 * from, 24 * to)
      .reduce((sum, x) => sum + x * x, 0) / (24 * (to - from))
    assert.ok(power(40, 140) > 3 * power(190, 230))
    assert.ok(power(260, 360) > 10 * power(190, 230))
    assert.ok(power(260, 360) > 10 * power(680, 880))
  }
  const heard = () => plays.splice(0).map(s => Object.keys(bank).find(k => bank[k].includes(s.buffer)))
  sound.turbineHit(false, 12)
  sound.turbineHit(false, 12)
  assert.deepEqual(heard(), ['knock'])
  for (const part of ['blade', 'rotor', undefined]) {
    sound.ctx.currentTime++
    sound.turbineHit(true, 40, part)
    assert.deepEqual(heard(), [part ?? 'knock', 'mast'])
  }
  sound.ctx.currentTime++
  for (const kind of ['blade', 'rotor', 'turbine']) sound.onPressureBreak(kind, 16, -6)
  sound.update(p, motion, false, 'sea')
  assert.deepEqual(heard(), ['blade', 'rotor', 'mast'])
})

test('Nearby turbine landings keep the strongest contact, retain two tails, and clear on mute or reset', t => {
  const { sound, plays, p, motion } = setup(t)
  sound.ctx.createStereoPanner = () => ({ pan: {}, connect() {} })
  const frame = time => {
    sound.ctx.currentTime = time
    sound.update(p, motion, false, 'sea')
  }
  sound.onPressureBreak('turbineDrop', 95, 0)
  frame(0)
  assert.equal(plays.length, 0)
  sound.onPressureBreak('turbineSplash', 11, -4, .48)
  sound.onPressureBreak('turbineDrop', 12, 5, 1)
  frame(.05)
  assert.ok(sound.turbine.ground.includes(plays[0].buffer))
  assert.ok(plays[0].output.output.pan.value > 0)
  for (let i = 0; i < 40; i++) {
    sound.onPressureBreak('turbineSplash', 15, -6)
    frame(.06 + i/60)
  }
  assert.equal(plays.length, 2)
  assert.ok(sound.turbine.water.includes(plays[1].buffer))
  assert.ok(plays[1].output.output.pan.value < 0)
  assert.ok(plays.every(s => s.stoppedAt == null))
  sound.onPressureBreak('turbineDrop', 4, 0)
  sound.toggle()
  assert.ok(plays.every(s => s.stoppedAt != null))
  sound.turbineHit(true, 45)
  sound.onPressureBreak('blade', 4, 0)
  sound.toggle()
  frame(2)
  assert.equal(plays.length, 2)
  sound.turbineHit(true, 45)
  sound.onPressureBreak('turbineSplash', 4, 0)
  sound.idle(true)
  frame(3)
  assert.equal(plays.length, 4)
  assert.ok(plays.every(s => s.stoppedAt != null))
})

test('Glacier stages have separate, balanced takes with clean edges and no immediate repeats', t => {
  const { sound, plays, p, motion } = setup(t)
  p.age = 3
  for (const [kind, bank, length] of [
    ['crack', sound.iceCracks, 6720], ['cap', sound.iceCaps, 10560], ['ice', sound.iceBreaks, 14880],
  ]) {
    assert.equal(bank.length, 3)
    const levels = bank.map(buffer => {
      const a = buffer.getChannelData(0)
      assert.equal(a.length, length)
      assert.equal(buffer.sampleRate, 24000)
      assert.equal(a[0], 0)
      assert.equal(a.at(-1), 0)
      assert(Math.max(...a.map(Math.abs)) < .65)
      const onset = a.findIndex(x => Math.abs(x) > .04)
      assert(onset > 0 && onset < 288)
      return 10 * Math.log10(a.slice(0, 3600).reduce((s, v) => s + v * v, 0) / 3600)
    })
    assert(Math.max(...levels) - Math.min(...levels) < 1)
    let previous
    for (let i = 0; i < 12; i++) {
      sound.ctx.currentTime++
      sound.onPressureBreak(kind, 10, -7)
      sound.update(p, motion, false, 'sea')
      const { buffer, playbackRate } = plays.at(-1)
      assert(bank.includes(buffer))
      assert.notEqual(buffer, previous)
      assert(Math.abs(playbackRate.value - 1) <= .071)
      previous = buffer
    }
  }
})

test('Mixed glacier waves keep the leading and secondary stages without cutting off a direct collision', t => {
  const { sound, plays, p, motion } = setup(t)
  p.age = 3
  sound.ctx.createStereoPanner = () => ({ pan: {}, connect() {} })
  const frame = time => {
    sound.ctx.currentTime = time
    sound.update(p, motion, false, 'sea')
  }
  sound.materialHit('iceberg', 60)
  sound.onPressureBreak('cap', 8, -6)
  sound.onPressureBreak('ice', 8, 6)
  for (let i = 0; i < 20; i++) sound.onPressureBreak('crack', 40, -7)
  frame(0)
  assert.equal(plays.length, 2)
  assert(sound.iceBreaks.includes(plays[0].buffer))
  assert(sound.iceBreaks.includes(plays[1].buffer))
  assert(plays[1].output.output.pan.value > 0)
  // Louder than the remaining average, but weaker than the queued cap.
  sound.onPressureBreak('crack', 6, -4)
  frame(.05)
  assert.equal(plays.length, 3)
  assert(sound.iceCaps.includes(plays[2].buffer))
  assert(plays[2].output.output.pan.value < 0)
  frame(.07)
  frame(.12)
  frame(.18)
  assert.equal(plays.length, 6)
  assert.ok(plays.slice(3).every(s => sound.iceCracks.includes(s.buffer)))
  assert.equal(plays[0].stoppedAt, undefined)
  sound.onPressureBreak('crack', 8, -6)
  frame(.5)
  sound.onPressureBreak('cap', 8, -6)
  frame(.52)
  sound.onPressureBreak('ice', 8, 6)
  frame(.55)
  assert(sound.iceCracks.includes(plays[6].buffer))
  assert(sound.iceBreaks.includes(plays[7].buffer))
  assert.equal(plays.length, 8)
})

test('Every wave stage and direct material layers its own recording, including intact glass only', t => {
  const { sound, plays, p, motion } = setup(t)
  sound.ctx.createStereoPanner = () => ({ pan: {}, connect() {} })
  let time = 0
  const burst = trigger => {
    const start = plays.length
    sound.ctx.currentTime = ++time
    for (let i = 0; i < 12; i++) trigger(i)
    for (let i = 0; i < 18; i++) {
      sound.ctx.currentTime = time + i / 60
      sound.update(p, motion, false, 'city')
    }
    return plays.slice(start)
  }
  const cases = [
    [sound.carLaunches, ['car'], []],
    ...['steamer', 'sailboat', 'boat'].map(k => [sound.ship[k], [k], [k]]),
    ...['funnel', 'sail', 'mast'].map(k => [sound.ship[k], [k], []]),
    [sound.carStops, ['pole'], ['pole']],
    [sound.turbine.blade, ['blade'], []],
    [sound.turbine.rotor, ['rotor'], []],
    [sound.turbine.mast, ['turbine'], []],
    [sound.towerGlass, ['glass'], []],
    [sound.towerBreaks, ['facade', 'collapse'], []],
    [sound.treeSnaps, ['tree', 'shrub'], ['shrub', 'cactus']],
    [sound.banyanRoots, ['banyan'], []],
    [sound.banyanFalls, ['banyanLand'], []],
    [sound.timber.tiles, ['tiles'], ['tiles']],
    [sound.timber.doors, ['timber'], []],
    [sound.timber.hit, [], ['timberHit']],
    [sound.timber.collapse, ['timberCollapse'], []],
    [sound.rockBreaks, ['rock', 'stone', 'gravel'], ['stack', 'post', 'mesa']],
    [sound.iceCracks, ['crack'], []],
    [sound.iceCaps, ['cap'], []],
    [sound.iceBreaks, ['ice'], ['iceberg']],
  ]
  for (const [bank, waves, direct] of cases) {
    for (const kind of waves) {
      const hits = burst(i => sound.onPressureBreak(kind, 10, i % 2 ? 7 : -7))
      assert.equal(hits.length, 5, kind)
      assert.ok(hits.every(src => bank.includes(src.buffer)), kind)
      assert.ok(hits[3].output.output.pan.value * hits[4].output.output.pan.value < 0, kind)
    }
    for (const kind of direct) {
      const hits = burst(() => sound.materialHit(kind, 50, 2))
      assert.equal(hits.length, 5, kind)
      assert.ok(hits.every(src => bank.includes(src.buffer)), kind)
    }
  }
  assert.equal(burst(() => sound.carHit(true, 50)).length, 5)
  const turbine = burst(() => sound.materialHit('turbine', 50))
  assert.equal(turbine.filter(s => sound.turbine.knock.includes(s.buffer)).length, 1)
  assert.equal(turbine.filter(s => sound.turbine.mast.includes(s.buffer)).length, 5)
  assert.equal(burst(() => sound.rockHit(true, 50, 2)).length, 5)
  for (const intact of [false, true]) {
    const hits = burst(() => sound.towerHit(true, 50, intact))
    assert.equal(hits.filter(src => sound.towerBreaks.includes(src.buffer)).length, 5)
    assert.equal(hits.filter(src => sound.towerGlass.includes(src.buffer)).length, intact ? 5 : 0)
  }
})

test('Direct and wave hits share density, independent damage stages and blocked hits do not', t => {
  const { sound, plays, notes, p, motion } = setup(t)
  const frame = time => {
    sound.ctx.currentTime = time
    sound.update(p, motion, false, 'city')
  }
  sound.carHit(true, 60)
  sound.onPressureBreak('car', 5, -6)
  frame(0)
  frame(.04)
  sound.onPressureBreak('car', 5, 6)
  frame(.07)
  assert.equal(plays.length, 4)
  assert.ok(plays[3].playbackRate.value < .8)
  frame(1)
  for (const kind of ['crack', 'cap', 'ice']) sound.onPressureBreak(kind, 6, -7)
  for (let i = 0; i < 20; i++) sound.carHit(false, 10)
  frame(1)
  frame(1.05)
  frame(1.12)
  frame(1.2)
  assert.equal(plays.length, 7)
  frame(2)
  for (let i = 0; i < 20; i++) sound.materialHit('person', 40, 1.7)
  assert.equal(plays.length, 8)
  frame(2.07)
  frame(2.12)
  frame(2.18)
  assert.equal(notes.length, 0)
  assert.equal(plays.length, 11)
  assert.ok(plays.slice(7).every(s => sound.personHits.includes(s.buffer)))
  assert.ok(plays[8].playbackRate.value < plays[7].playbackRate.value)
})
