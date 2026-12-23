import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { World } from '../src/world.js'
import { makeSea, surfaceKind } from '../src/terrain.js'
import { pace, biome, tileAt, era, epochs, progressAt, advanceJourney, journeySeconds, LIGHT_KMH, JOURNEY, timeRate, sweep, SPACE, LIGHT, SIZE, MAX_SPEED, dateLabel } from '../src/rules.js'

test('The local speed curve rises from the opening jog through space', () => {
  let last = 0, speed = 0
  for (let t = 0; t <= SPACE + 1200; t++) {
    const { kmh, v } = pace(t)
    assert(kmh > last)
    assert(v > speed)
    if (t < SPACE) assert(v < MAX_SPEED)
    else if (t === SPACE) assert.equal(v, MAX_SPEED)
    else assert(v > MAX_SPEED)
    last = kmh
    speed = v
  }
  assert.equal(pace(360).v, 79)
  assert.equal(pace(LIGHT).v, 174)
  assert.equal(MAX_SPEED, 396)
})

test('Each Earth era builds from a jog to full scene speed and its own displayed peak', () => {
  assert.deepEqual(epochs.map(e => e.start / 24), [0, 20.25, 37.5, 54.75, 72, 89.25, 106.5, 123.75])
  const limits = [2, 4, 8, 16, 32, 64, 100]
  for (const [age, { start, sonic, light, hold, end }] of epochs.slice(0, 7).entries()) {
    assert.equal(light - start, age ? 288 : 360)
    assert.equal(hold - light, 54)
    assert.equal(progressAt(start).age, age)
    assert.equal(progressAt(start).game, 0)
    assert.deepEqual(pace(0, age), { kmh: 5, v: 1.8 })
    const jog = progressAt(start + 24)
    assert(pace(jog.game, age).kmh < 30)
    assert.equal(sonic - start, age ? 96 : 120)
    assert.equal(progressAt(sonic).game, 120)
    assert(Math.abs((120 - jog.game) / jog.multiplier - (sonic - start - 24)) < 1e-9)
    let last = { kmh: 0, v: 0 }
    for (let journey = start; journey < hold; journey++) {
      const speed = pace(progressAt(journey).game, age)
      assert(speed.kmh > last.kmh && speed.v > last.v && speed.v < MAX_SPEED)
      last = speed
    }
    assert.equal(progressAt(light).game, LIGHT)
    assert.equal(pace(LIGHT, age).kmh, LIGHT_KMH)
    for (const t of [hold, (hold + end) / 2, end - .01]) {
      const { game, multiplier } = progressAt(t)
      assert.equal(multiplier, 0)
      assert.deepEqual(pace(game, age), { kmh: limits[age] * LIGHT_KMH, v: MAX_SPEED })
      assert.equal(timeRate(game, true), -1)
    }
    assert.equal(era(end - .01), age)
    assert.equal(era(end), age + 1)
  }
  assert.equal(progressAt(JOURNEY).game, SPACE)
  assert.equal(progressAt(JOURNEY + 60).game, SPACE + 60)
})

test('The opening flows into the curved middle and a 54-second climb beyond light speed', () => {
  for (const [age, { start, sonic, hyper, light, hold }] of epochs.slice(0, -1).entries()) {
    for (let t = 0; t < sonic - start; t += .5) {
      const opening = t < 72 ? t * t / 72 : 72 + (t - 72) * (age ? 2 : 1)
      assert.equal(progressAt(start + t).game, opening)
    }
    assert.equal(progressAt(hyper).game, 360)
    let step = 120 - progressAt(sonic - 1).game
    for (let j = sonic; j < light; j++) {
      const { game, multiplier } = progressAt(j)
      const next = progressAt(j + 1).game - game
      assert(next > step)
      step = next
      const remaining = j < hyper ? (360 - game) / multiplier : (LIGHT - game) / multiplier
      assert(Math.abs(j + remaining - (j < hyper ? hyper : light)) < 1e-9)
    }
    for (let j = light; j <= hold; j++)
      assert(Math.abs(progressAt(j).game - (LIGHT + (j - light) / 54 * (SPACE - LIGHT))) < 1e-9)
  }
})

test('Three running seconds at top speed survive mode changes and partial frames', () => {
  assert.deepEqual([24, 12, 1].map(journeySeconds), [123.75, 226.5, 2487])
  for (const rate of [1, 12, 24]) {
    for (const { hold, end } of epochs.slice(0, 7)) {
      const t = advanceJourney(hold - rate * .025, .065, rate)
      assert(Math.abs(progressAt(t).untilSwap - 2.96) < 1e-9)
      assert.equal(advanceJourney(t, 0, rate), t)
      assert.equal(advanceJourney(hold, 3, rate), end)
      const last = advanceJourney(t, 2.94, 12)
      assert(Math.abs(advanceJourney(last, .065, rate) - (end + rate * .045)) < 1e-9)
    }
    let journey = 0, elapsed = 0
    while (journey < JOURNEY && elapsed < 4000) {
      journey = advanceJourney(journey, .065, rate)
      elapsed += .065
    }
    assert(Math.abs(elapsed - (journey - JOURNEY) / rate - journeySeconds(rate)) < 1e-7)
  }
})

test('The slower opening still unlocks water running before the first straight sea crossing', () => {
  const tile = { kind: 'sea', age: 0, grid: makeSea(0, -9) }
  for (const rate of [1, 12, 24]) {
    let z = 33, journey = 0
    while (journey < epochs[0].light) {
      const { game } = progressAt(journey)
      z -= pace(game).v / 60
      if (tileAt(z) === -9 && surfaceKind(tile, 0, z) === 'sea') break
      journey = advanceJourney(journey, 1 / 60, rate)
    }
    assert(journey < epochs[0].light && progressAt(journey).game >= 45)
  }
})

test('Releasing restores normal world time even near light speed and in space', () => {
  for (const game of [12, 690, LIGHT, 730, SPACE + 1]) assert.equal(timeRate(game, false), 1)
  assert(timeRate(690, true) < 0.5 && timeRate(690, true) > 0)
  assert.equal(timeRate(730, true), -1)
})

test('Dates hold during each recharge and rewind only at light speed', () => {
  const labels = ['2026 年', '1900 年', '1200 年', '距今 1.8 万年', '距今 6600.0 万年',
    '距今 2.52 亿年', '距今 39.00 亿年']
  assert.equal(dateLabel(epochs[0].light - 1), '')
  for (const [age, { start, light, end }] of epochs.slice(0, 7).entries()) {
    if (age) assert.equal(dateLabel(start), labels[age])
    assert.equal(dateLabel(light), labels[age])
    assert.notEqual(dateLabel((light + end) / 2), labels[age])
  }
  assert.equal(dateLabel(JOURNEY), '')
})

test('Sweeping catches a thin obstacle between frames and allows retreat', () => {
  const o = { x: 0, z: -4, w: 0.15, d: 0.15 }
  const hit = sweep(0, 0, 0, -9, o)
  assert(hit.t > 0 && hit.t < 1 && hit.axis === 'z')
  assert.equal(sweep(1, 0, 0, -9, o), null)
  assert.equal(sweep(0, -3.64, 0, 2, o), null)
  assert.equal(sweep(0, 0, 3, 0, o), null)
  assert(sweep(-3, -7, 8, 8, o))
})

test('A local hole survives a U-turn, but far tiles recycle and space releases terrain', () => {
  const world = new World(new THREE.Scene())
  const back = { x: 0, z: 0 }
  const first = () => world.at(0, 0).objects.find((o) => o.type === 'tower')
  world.refresh(back, 0)
  const height = first().h
  first().hit = true
  world.refresh({ x: SIZE, z: 0 }, 0)
  world.refresh(back, 0)
  assert(first().hit)
  world.refresh(back, 1)
  assert(first().hit)
  for (let i = 1; i <= 60; i++) {
    world.refresh({ x: i * SIZE, z: i * SIZE }, 0)
    assert(world.tiles.size <= 49)
  }
  world.refresh(back, 0)
  assert.equal(first().h, height)
  assert.equal(first().hit, false)
  world.refresh(back, 7)
  assert.equal(world.tiles.size, 0)
})

test('Straight runs pass through both historical towns before the next rewind', () => {
  for (const fps of [16, 60, 120]) {
    const time = [0, 0, 0]
    let z = 33
    for (let i = 0; i * 24 / fps < epochs[3].start; i++) {
      const { age, game } = progressAt(i * 24 / fps)
      if (game < LIGHT && biome(0, tileAt(z)) === 'city') time[age] += 1 / fps
      z -= pace(game).v / fps
    }
    assert(time[1] > 5 && time[2] > 5)
  }
})
