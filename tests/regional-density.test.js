import { test } from 'node:test'
import assert from 'node:assert/strict'
import { biome, INTRO_RADIUS, SIZE } from '../src/rules.js'
import { landmarks } from '../src/landmarks.js'
import { shoreDistance } from '../src/terrain.js'
import { generate } from '../src/world.js'

function* seas(age) {
  for (let i = -34; i <= 34; i++) for (let j = -34; j <= 34; j++) {
    if (Math.hypot(i, j) >= INTRO_RADIUS && biome(i, j) === 'sea') yield generate(i, j, age)
  }
}

test('Offshore lanes make room for flyovers while keeping wind farms, ships and coastal buildings', () => {
  for (const age of [0, 1, 2]) {
    let tiles = 0, flights = 0, ships = 0, buildings = 0, wind = 0, pairs = 0
    for (const tile of seas(age)) {
      tiles++
      if (tile.turbines?.length) wind++
      if (tile.turbines?.length === 2) pairs++
      for (const o of tile.objects) {
        if (o.type === 'tower') {
          assert(shoreDistance(tile.grid, o.x, o.z) <= 12)
          buildings++
        }
        if (o.type === 'steamer' || o.type === 'sailboat') ships++
      }
      for (const o of tile.giants ?? []) {
        if (o.type !== 'airliner' && o.type !== 'airship') continue
        assert(!tile.boat && !tile.landmarks.length)
        flights++
      }
    }
    if (age < 2) assert(flights > .07 * tiles && flights < .2 * tiles)
    if (age === 0) assert(wind > .2 * tiles && wind < .48 * tiles && pairs > .05 * tiles)
    else assert(ships > .3 * tiles && buildings > .15 * tiles)
  }
})

test('Sea reptiles can appear alone, together or leave stretches of empty water', () => {
  let total = 0, plesiosaurs = 0, mosasaurs = 0, both = 0, empty = 0
  for (const tile of seas(4)) {
    const swimmer = tile.movers.some(o => o.type === 'beast')
    const giant = tile.giants?.some(o => o.type === 'mosasaur')
    total++
    if (swimmer) plesiosaurs++
    if (giant) mosasaurs++
    if (swimmer && giant) both++
    if (!swimmer && !giant) empty++
  }
  assert(plesiosaurs > .5 * total && plesiosaurs < .75 * total)
  assert(mosasaurs > .26 * total && mosasaurs < .42 * total)
  assert(both > 0 && both < mosasaurs && empty > .1 * total)
})

test('Lowland forests have fewer landmarks and flocks than ridges', () => {
  for (const age of [0, 1, 2, 4]) {
    let low = 0, alpine = 0
    for (let i = 18; i < 50; i++) for (let j = 0; j < 32; j++) {
      const tile = { i, j, x: i * SIZE, z: j * SIZE, age, kind: 'forest' }
      if (landmarks(tile).length) low++
      if (landmarks({ ...tile, kind: 'ridge' }).length) alpine++
    }
    assert(low > 200 && low < .7 * alpine, `age ${age}: ${low} / ${alpine}`)
  }
})

test('Historic street fixtures favour unoccupied frontages but still form occasional busy blocks', () => {
  for (const age of [1, 2]) {
    let towns = 0, empty = 0, busy = 0, fixtures = 0, gates = 0, marketGates = 0
    for (let i = 18; i < 56; i++) for (let j = -20; j < 20; j++) {
      if (biome(i,j) !== 'city') continue
      const t = generate(i,j,age)
      const sites = age === 1 ? [t.waterTower,t.boiler,t.barrel,t.coalPile] : [t.paifang,t.stall,t.stoneLantern]
      const n = sites.filter(Boolean).length
      towns++
      fixtures += n
      if (!n) empty++
      if (n >= 3) busy++
      if (t.paifang) {
        gates++
        if (t.stall) marketGates++
      }
    }
    assert(empty > 0 && empty / towns < (age === 1 ? .18 : .26))
    assert(busy > 0 && busy / towns < .06)
    assert(fixtures / towns > (age === 1 ? 1.15 : .88))
    if (age === 2) {
      assert(gates / towns > .2 && gates / towns < .3)
      assert(marketGates > 0 && marketGates < .35 * gates)
    }
  }
})

test('Ice plains keep their trees and paired herds while leaving room for other grazers', () => {
  let plains = 0, pairs = 0, rhinos = 0, deer = 0
  for (let i = 18; i < 50; i++) for (let j = -16; j < 16; j++) {
    const t = generate(i,j,3)
    if (t.kind !== 'plain') continue
    plains++
    const rocks = t.objects.filter(o => o.type === 'rock').length
    assert(rocks >= 5 && rocks <= 9)
    assert.equal(t.objects.filter(o => o.type === 'tree').length, 4)
    const herd = t.movers.filter(o => o.type === 'animal').length
    assert(herd === 0 || herd === 2)
    if (herd) pairs++
    if (t.movers.some(o => o.type === 'woollyRhino')) rhinos++
    if (t.movers.some(o => o.type === 'giantDeer')) deer++
  }
  assert(pairs > .37 * plains && pairs < .50 * plains)
  assert(rhinos > .20 * plains && deer > .13 * plains)
})

test('Low volcanic plains alternate whole fields with domes, arches and impact basins', () => {
  for (const age of [5,6]) {
    let plains = 0, pairs = 0, bare = 0, formations = 0
    for (let i = 18; i < 54; i++) for (let j = -20; j < 20; j++) {
      const t = generate(i,j,age)
      if (t.kind !== 'plain') continue
      plains++
      const rocks = t.objects.filter(o => o.type === 'rock' || o.type === 'sulfur').length
      assert(rocks >= 4 && rocks <= 8)
      const groups = age === 5 ? t.vents.length : t.columns.length / 5
      assert([0,1,2].includes(groups))
      if (groups === 2) pairs++
      if (!t.giants?.length && t.objects.every(o => o.type === 'rock') && !t.vents?.length) bare++
      if (age === 5 ? t.arch || t.dome : t.crater) formations++
    }
    assert(pairs > .06 * plains && pairs < .21 * plains)
    assert(bare < (age === 5 ? .13 : .2) * plains)
    assert(formations > (age === 5 ? .39 : .10) * plains)
  }
})
