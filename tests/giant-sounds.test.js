import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { Scene, Vector3 } from 'three'
import { World } from '../src/world.js'
import { giantPose, strikeGiants, passGiants } from '../src/giants/motion.js'
import { encounters } from '../src/debug.js'
import { setup } from './audio-context.js'

// Exercise the shipped imports and binary loader, including bank boundaries.
const bundle = buildSync({
  entryPoints: [fileURLToPath(new URL('../src/giants/sounds.js', import.meta.url))],
  bundle: true, loader: { '.pcm': 'binary' }, format: 'esm', write: false,
})
const { giantHits } = await import('data:text/javascript;base64,' +
  Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

test('every encounter except the existing banyan has its own three pairs', () => {
  const types = encounters.map(e => e[1]).filter(type => type !== 'banyan')
  assert.deepEqual(Object.keys(giantHits).sort(), types.sort())
})

for (const [type, bank] of Object.entries(giantHits)) {
  test(type + ' plays the correct stages once, and layers repeated events', t => {
    const [, , age, z, x = 0] = encounters.find(e => e[1] === type)
    const { sound: s, plays, motion } = setup(t, null, null, null, { [type]: bank })
    const frame = p => s.update(p, motion, false, 'forest')
    const land = type+'Land'
    const stages = [s.giantHits.get(type).hit, s.wave[type], s.wave[land]]
    stages.forEach(({ clips }, i) => {
      assert.equal(clips.length, 2)
      assert.notDeepEqual(clips[0].getChannelData(0), clips[1].getChannelData(0))
      for (const clip of clips) {
        assert.equal(clip.duration, bank[i+2]/1000)
        const a = clip.getChannelData(0)
        assert.ok(a.subarray(0, 800).some(v => Math.abs(v) > .03))
        assert.equal(a.at(-1), 0)
        assert.ok(a.every(v => Math.abs(v) < .66))
      }
    })
    for (const direct of [true, false]) for (const reduced of [true, false]) {
      const w = new World(new Scene())
      w.refresh({x,z}, age)
      const o = w.giants.filter(o => o.type === type).sort((a,b) =>
        Math.hypot(a.x-x,a.z-z) - Math.hypot(b.x-x,b.z-z))[0]
      w.giants = [o]
      const pos = new Vector3().setFromMatrixPosition(giantPose(o, 0).m)
      const p = {x: pos.x, z: pos.z+35, y: pos.y-.85, age, yaw: 0, game: 360, v: 79, air: 0, running: true}
      s.stopImpacts()
      plays.length = 0
      if (direct) assert.ok(strikeGiants(w,p,0,-1,70,reduced,s.onGiantHit))
      passGiants(w,p,1,reduced,100,s.onPressureBreak)
      frame(p)
      assert.equal(o.flight?.direct, direct)
      assert.equal(plays.length, 1)
      assert.ok(stages[direct ? 0 : 1].clips.includes(plays[0].buffer))
      w.pressure.time = o.flight.duration + .001
      s.ctx.currentTime += w.pressure.time
      passGiants(w,p,0,reduced,100,s.onPressureBreak)
      passGiants(w,p,0,reduced,100,s.onPressureBreak)
      frame(p)
      assert.equal(plays.length, 2)
      assert.ok(stages[2].clips.includes(plays[1].buffer))
    }
    for (const [stage, trigger] of [
      () => s.onGiantHit(type, 79), () => s.onPressureBreak(type, 10, -8),
      () => s.onPressureBreak(land, 12, 8),
    ].entries()) {
      s.stopImpacts()
      plays.length = 0
      for (let i = 0; i < 12; i++) trigger()
      const start = s.ctx.currentTime
      for (const dt of [0, .04, .07, .12, .18, .3]) {
        s.ctx.currentTime = start + dt
        frame({ v: 79, age, running: true })
      }
      assert.equal(plays.length, 5)
      assert.ok(plays.every(p => stages[stage].clips.includes(p.buffer)))
      assert.notEqual(plays[0].buffer, plays[1].buffer)
    }
  })
}

test('direct and pressure share density but never reuse the previous window or landing sounds', t => {
  const { sound: s, plays, p, motion } = setup(t, null, null, null, giantHits)
  const frame = time => {
    s.ctx.currentTime = time
    s.update(p, motion, false, 'forest')
  }
  const hit = s.giantHits.get('whale').hit.clips
  const lift = s.wave.whale.clips
  const land = s.wave.whaleLand.clips
  s.onGiantHit('whale', 79)
  s.onPressureBreak('whale', 6, -8)
  s.onPressureBreak('whale', 16, 8)
  s.onPressureBreak('whaleLand', 36, 4)
  frame(0)
  frame(.04)
  frame(.07)
  assert.equal(plays.length, 5)
  assert.ok(lift.includes(plays.at(-1).buffer))
  assert.equal(plays.filter(play => land.includes(play.buffer)).length, 1)
  for (let i = 0; i < 3; i++) s.onGiantHit('whale', 79)
  frame(.12)
  frame(.32)
  for (let i = 0; i < 3; i++) s.onGiantHit('whale', 79)
  frame(.36)
  frame(.39)
  assert.ok(plays.slice(-3).every(play => hit.includes(play.buffer)))
  s.onPressureBreak('bell', 0, 0)
  s.onPressureBreak('whaleLand', 0, 0)
  s.toggle()
  s.onGiantHit('rex', 79)
  s.onPressureBreak('octopus', 0, 0)
  assert.equal(s.cascades.groups.size, 0)
  const stopped = plays.length
  s.toggle()
  frame(.49)
  assert.equal(plays.length, stopped)
  assert.ok(plays.every(play => play.stoppedAt !== undefined))
})

test('meteor natural touchdown sounds once, without replay after streaming back in', () => {
  for (const late of [.01, .5]) {
    const w = new World(new Scene())
    const p = {x: 0, z: -146, age: 5, y: 0, yaw: 0, v: 90}
    w.refresh(p, p.age)
    const o = w.giants.find(o => o.type === 'meteor')
    p.x = o.x
    p.z = o.z + 46
    w.giants = [o]
    const heard = []
    const tick = () => passGiants(w,p,0,false,0,kind => heard.push(kind))
    tick()
    assert.deepEqual(heard, [])
    w.pressure.time = o.drop + o.delay + late
    tick()
    tick()
    assert.ok(o.cold)
    assert.deepEqual(heard, late < .25 ? ['meteorLand'] : [])
  }
})
