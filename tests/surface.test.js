import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { surfaceFeedback, feedbackAt } from '../src/surface.js'
import { Effects } from '../src/effects.js'
import { env } from '../src/graphics.js'
import { PressureWave } from '../src/pressure.js'
import { WaterWalls } from '../src/water-walls.js'
import { FootSpray } from '../src/foot-spray.js'
import { contact } from '../src/contact.js'
import { MACH_KMH, pace } from '../src/rules.js'

function runner(age, game = 200) {
  return { age, game, x: 0, y: 0, z: 0, yaw: 0, air: 0, running: true, v: pace(game).v }
}
function flat(age, kind) {
  const tile = { age, kind }
  return { at: () => tile, tiles: new Map(), height: () => 0, pressure: new PressureWave() }
}
const cases = [
  [0, 'city', 'asphalt'], [1, 'city', 'coal'], [2, 'city', 'earth'], [3, 'forest', 'snow'],
  [3, 'river', 'ice'], [4, 'forest', 'jungle'], [5, 'plain', 'ash'], [6, 'plain', 'basalt'],
]

test('Foot debris and passing dust start together at Mach 1, or 100 km/h on dry sand', () => {
  const fx = new Effects(new Scene())
  for (const [age, kind] of [...cases, [0, 'beach'], [0, 'ridge'], [0, 'desert'], [3, 'desert']]) {
    const w = flat(age, kind), wave = w.pressure
    const drySand = kind === 'desert' && age === 0
    const threshold = drySand ? 26 : 120
    assert.equal(pace(threshold).kmh, drySand ? 100 : MACH_KMH)
    for (const game of [5, threshold - .01, threshold, threshold + 1]) {
      const p = runner(age, game)
      fx.clear()
      wave.reset()
      for (let i = 0; i < 30; i++) {
        fx.update(p, 1/60, 1, kind, p.v/60)
        wave.update(w, p, 1/60, p.v/60, false)
      }
      const expected = game >= threshold, label = `${age} ${kind} at ${pace(game).kmh} km/h`
      assert.equal(fx.pool.some(o => o.life > 0 && o.kind === 'trail'), expected, label)
      assert.equal(wave.gritIndex > 0, expected, label)
      assert.equal(wave.sandWake > 0, drySand && expected, label)
      assert.equal(wave.impacts.dust.mesh.visible, expected, label)
    }
  }
})

test('The same pressure front samples the material of each era on both sides', () => {
  for (const [age, kind, id] of cases) {
    const w = flat(age, kind), p = runner(age), wave = w.pressure
    const ground = feedbackAt(w.at(), 0, 0)
    assert.equal(ground.id, id)
    wave.update(w, p, 1/60, 14, false)
    const pieces = wave.grit.filter(c => c.life > 0)
    assert(wave.impacts.dust.mesh.visible)
    for (const side of [-1, 1]) assert(pieces.some(c => side*c.x > 0 && side*c.vx > 0))
    assert.equal(pieces.some(c => c.flutter && c.type === 'box'), id === 'asphalt')
    assert.equal(pieces.some(c => c.type === 'peak'), id === 'jungle')
    assert.equal(pieces.some(c => c.type === 'shard'), id === 'ice')
    assert.equal(pieces.some(c => c.type === 'ember'), id === 'basalt')
    if (ground.loose) assert(pieces.every(c => !c.bounce))
    assert(pieces.some(c => c.color === ground.grit))
    wave.update(w, p, 1.6, 0, false)
    assert(!wave.impacts.dust.mesh.visible && pieces.every(c => c.life <= 0))
  }
})

test('Wake, direct contact, pressure damage, foot trail and landing share a palette', () => {
  const fx = new Effects(new Scene())
  for (const [age, kind] of cases) {
    const w = flat(age, kind), p = runner(age), wave = w.pressure
    const surface = surfaceFeedback(kind, age)
    const o = { type: 'rock', x: 0, z: -1, w: 1, d: 1, h: 1, color: 0x854321, tile: w.at() }
    const dust = wave.impacts.dust
    const check = () => {
      assert(dust.next > 0)
      const { tint } = dust.mesh.geometry.attributes
      const rgb = [tint.getX(0), tint.getY(0), tint.getZ(0)].reduce((c, v) => c * 256 + Math.round(v * 255), 0)
      assert.equal(rgb, surface.dust)
      dust.reset()
    }
    wave.update(w, p, 1/60, 12, false)
    check()
    contact(w, o, p, 0, -1, 'z', .2, true, false)
    check()
    wave.impacts.hit(o, 1, 0, 0, -1, 5, p.v, false)
    check()
    fx.update(p, 1/30, 1, kind, 2)
    assert(fx.pool.some(o => o.life > 0 && o.kind === 'trail' && o.color === surface.grit))
    fx.land(p, .86, w, false)
    check()
    assert(fx.pool.some(o => o.life > 0 && o.kind === 'dust' && o.color === surface.accent))
    if (surface.ring) assert.equal(Math.round(255 * env.landingTint.value.x), surface.ring >> 16)
    fx.clear()
    assert.equal(env.landing.value.w + env.landingTint.value.length(), 0)
  }
})

test('Only liquid water feeds walls and spray, frozen channels emit ice and lava has no shore', () => {
  const world = new World(new Scene()), walls = new WaterWalls(), spray = new FootSpray()
  const shoe = { stepSide: 0, footContact: point => { point.set(0, 0, 0); return true } }
  for (const z of [-900, -1820, -2100]) {
    for (const age of [0, 3, 4, 5, 6, 7]) {
      const p = { ...runner(age), z }
      world.refresh(p, age)
      const wet = [0, 4, 5].includes(age)
      const surface = feedbackAt(world.at(p.x, z), p.x, z, age)
      if (age === 7) assert.equal(surface, null)
      else assert.equal(surface.id, wet ? 'water' : age === 3 ? 'ice' : 'basalt')
      // A visible crest needs a short stretch of travelled water.
      for (let i = 5; i >= 0; i--) {
        p.z = z + 2 * i
        walls.update(world, p, 1/30, 2)
      }
      spray.update(p, shoe, true, true, 2, 1/30, false)
      assert.equal(walls.mesh.visible, wet, `age ${age} z ${z}`)
      assert.equal(spray.mesh.visible, wet)
      world.pressure.update(world, p, 1/30, 10, false)
      assert.equal(world.pressure.gritIndex > 0, age === 3 || age === 6)
    }
  }
})

test('A shore only raises dust on the dry side, even when straddling a water tile', () => {
  const w = flat(5, 'plain'), p = runner(5)
  w.at = x => ({ kind: x < 0 ? 'lake' : 'plain', age: 5 })
  w.pressure.update(w, p, 1/30, 18, false)
  const pieces = w.pressure.grit.filter(c => c.life > 0)
  assert(pieces.length && pieces.every(c => c.x > 0))
  const { birth } = w.pressure.impacts.dust.mesh.geometry.attributes
  for (let i = 0; i < w.pressure.impacts.dust.next; i++) assert(birth.getX(i) > 0)
})

test('Barren ground respects the sonic threshold, flight, pause, reduced motion and reuse limits', () => {
  for (const age of [5, 6]) {
    const w = flat(age, 'forest'), wave = w.pressure, p = runner(age)
    const run = (patch = {}, reduced = false) => {
      wave.reset()
      wave.update(w, { ...p, ...patch }, 1/30, 18, reduced)
      return wave.gritIndex
    }
    for (const patch of [{ game: 119 }, { air: 3 }, { wall: {} }, { blocked: true }]) assert.equal(run(patch), 0)
    const full = run(), thin = run({}, true)
    assert(full > thin && thin > 0)
    const g = wave.impacts.dust.mesh.geometry
    for (let i = 0; i < 120; i++) wave.update(w, p, 1/30, 12, false)
    assert.equal(g.instanceCount, g.attributes.birth.count)
    assert.equal(wave.grit.length, 320)
    const before = wave.gritIndex
    wave.update(w, p, 0, 12, false)
    assert.equal(wave.gritIndex, before)
    wave.reset()
    assert.equal(wave.gritIndex + g.instanceCount, 0)
  }
})

test('Only the dry sand crest keeps growing after the initial speed ramp', () => {
  const w = flat(0, 'desert'), wave = w.pressure, dust = wave.impacts.dust
  function sample(game, reduced = false) {
    wave.reset()
    const p = runner(0, game)
    wave.update(w, p, 1/30, 24, reduced)
    const g = dust.mesh.geometry
    let height = 0, width = 0, surge = 0
    for (let i = 0; i < g.instanceCount; i++) {
      height = Math.max(height, g.attributes.drift.getY(i))
      width = Math.max(width, Math.abs(g.attributes.birth.getX(i)))
      surge = Math.max(surge, g.attributes.surge.getX(i))
    }
    return { height, width, surge }
  }
  const runs = [510, 720, 1080, 1440].map(game => sample(game))
  for (let i = 1; i < runs.length; i++) {
    assert(runs[i].height > runs[i-1].height)
    assert(runs[i].width > runs[i-1].width)
  }
  assert.equal(runs.at(-1).surge, 1)
  assert.equal(sample(1440, true).surge, 0)
  const p = runner(0, 720)
  for (const [key, value] of [['blocked', true], ['wall', {}], ['air', 2]]) {
    wave.update(w, p, 1/60, .1, false)
    assert(wave.sandWake > 0)
    wave.update(w, { ...p, [key]: value }, 1/60, 5, false)
    assert.equal(wave.sandWake, 0)
  }
  wave.update(w, p, 1/60, 0, false)
  assert.equal(wave.sandWake, 0)
})
