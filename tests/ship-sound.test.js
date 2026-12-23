import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { setup } from './audio-context.js'
import { World } from '../src/world.js'
import { pace } from '../src/rules.js'
import { shipRigSounds } from '../src/ship.js'

test('Ship contacts, breaks and water entries each have two clean and distinct takes', t => {
  const { sound } = setup(t)
  const durations = {
    funnel: 640, steamer: 840, sail: 620, mast: 670, sailboat: 740, boat: 470,
    funnelEntry: 650, mastEntry: 650, steamerEntry: 910, sailboatEntry: 780,
    boatEntry: 520, knock: 240, steelKnock: 280,
  }
  for (const [kind, ms] of Object.entries(durations)) {
    const bank = sound.ship[kind]
    assert.equal(bank.length, 2)
    for (const clip of bank) {
      assert.equal(clip.sampleRate, 20000)
      const a = clip.getChannelData(0)
      assert.equal(a.length, ms * 20)
      assert.equal(a[0], 0)
      assert.equal(a.at(-1), 0)
      assert.ok(Math.max(...a.map(Math.abs)) < .65, kind)
      assert.ok(a.slice(0, 1000).some(x => Math.abs(x) > .024), kind)
    }
    assert.notDeepEqual(bank[0].getChannelData(0), bank[1].getChannelData(0))
  }
})

test('A direct hit breaks only the rigging still attached and a blocked touch leaves the hull intact', t => {
  const { sound, p, motion, plays } = setup(t)
  const hear = () => plays.splice(0).map(s => Object.keys(sound.ship).find(k => sound.ship[k].includes(s.buffer))).sort()
  for (const [type, previous, expected] of [
    ['steamer', 0, ['funnel','steamer']], ['steamer', 2, ['steamer']],
    ['sailboat', 0, ['mast','sail','sailboat']], ['sailboat', 1, ['mast','sailboat']],
    ['sailboat', 2, ['sailboat']], ['boat', 0, ['boat']],
  ]) {
    sound.ctx.currentTime++
    sound.shipKnock(type, 12)
    sound.shipKnock(type, 12)
    assert.deepEqual(hear(), [type === 'steamer' ? 'steelKnock' : 'knock'])
    shipRigSounds(type, previous, 3, sound.onPressureBreak)
    sound.materialHit(type, 48)
    sound.update(p, motion, false, 'sea')
    assert.deepEqual(hear(), expected)
  }
})

test('A fast pass sounds each part once and reports actual water contacts after the runner stops', () => {
  for (const [age, x, z, expected] of [
    [0, 100.91, -960, ['boat']],
    [1, 362.66, -993.09, ['funnel', 'steamer']],
    [2, 3435.12, -1076.86, ['sail', 'mast', 'sailboat']],
  ]) for (const reduced of [false, true]) {
    const w = new World(new Scene())
    w.refresh({x,z}, age)
    const tile = w.at(x,z)
    const o = age ? tile.ships.find(s => Math.hypot(s.x-x, s.z-z) < .1) : tile.boat
    // Keep adjacent water tiles available when debris crosses a seam.
    w.giants = []
    for (const t of w.tiles.values()) {
      t.objects = t === tile ? [o] : []
      t.vegetation = t.objects
      t.movers = t.turbines = []
    }
    const p = { age, x:o.x-8, z:o.z+12, y:0, air:0, yaw:0, game:270, v:pace(270,age).v }
    const events = []
    const step = moved => w.pressure.update(w,p,1/60,moved,reduced,(...args)=>events.push(args))
    step(1)
    step(1)
    assert.deepEqual(events.map(e=>e[0]), expected)
    for (let i=0; i<140; i++) step(0)
    const entries = events.slice(expected.length)
    const parts = expected.filter(k=>k !== 'sail').flatMap(k=>[k+'Entry',k+'Entry'])
    assert.deepEqual(entries.map(e=>e[0]).sort(), parts.sort())
    for (const [,distance,side,weight] of entries) {
      assert.ok(distance >= Math.abs(side))
      assert.ok(weight > 0 && weight <= 1)
    }
  }
})

test('Ship entries retain hull and rig independently, duck water steps, and stop on mute and reset', t => {
  const { sound, p, motion, plays } = setup(t)
  sound.ctx.createStereoPanner = () => ({ pan:{}, connect() {} })
  const tick = time => {
    sound.ctx.currentTime = time
    sound.update(p,motion,false,'sea')
  }
  sound.onPressureBreak('boatEntry', 93, 4)
  tick(0)
  assert.equal(plays.length, 0)
  assert.equal(sound.waterSteps.gain.target.value, 1)
  sound.onPressureBreak('boatEntry', 50, -12, .74)
  sound.onPressureBreak('sailboatEntry', 7, 6)
  sound.onPressureBreak('mastEntry', 7, -6, .8)
  tick(.1)
  assert.equal(plays.length, 2)
  assert.ok(sound.ship.sailboatEntry.includes(plays[0].buffer))
  assert.ok(sound.ship.mastEntry.includes(plays[1].buffer))
  assert.ok(plays[0].output.output.pan.value > 0 && plays[1].output.output.pan.value < 0)
  assert.ok(sound.waterSteps.gain.target.value < .8)
  for (let i=1; i<=24; i++) {
    sound.onPressureBreak('sailboatEntry', 8, -5)
    tick(.1+i/60)
  }
  assert.equal(plays.length, 3)
  assert.notEqual(plays[0].buffer, plays[2].buffer)
  tick(1.3)
  assert.equal(sound.waterSteps.gain.target.value, 1)
  sound.onPressureBreak('mastEntry', 9, -5)
  sound.toggle()
  sound.onPressureBreak('sail', 0, 0)
  sound.materialHit('steamer', 70)
  sound.toggle()
  tick(2)
  assert.equal(plays.length, 3)
  assert.ok(plays.every(s => s.stoppedAt != null))
  sound.materialHit('boat', 44)
  sound.onPressureBreak('boatEntry', 3, 0)
  sound.idle(true)
  tick(3)
  assert.equal(plays.length, 4)
  assert.ok(plays.at(-1).stoppedAt != null)
})
