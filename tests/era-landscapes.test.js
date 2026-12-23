import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { biome, INTRO_RADIUS, JOURNEY, advanceJourney, pace, progressAt, SIZE, tileAt } from '../src/rules.js'
import { World } from '../src/world.js'
import { landmarks } from '../src/landmarks.js'

test('Beyond the starting area, at least a tenth of the terrain is ocean', () => {
  let sea = 0, total = 0
  for (let i = -96; i <= 96; i++) for (let j = -96; j <= 96; j++) {
    if (Math.hypot(i, j) < 17) continue
    if (biome(i, j) === 'sea') sea++
    total++
  }
  assert(sea / total >= .1, `ocean coverage: ${sea / total}`)
})

test('Coasts and dunes remain interludes across modes, headings and a continuous turn', () => {
  // Sample the terrain plan at the running speed, without pauses or collisions.
  for (const rate of [1, 12, 24]) for (let route = 0; route <= 32; route++) {
    const times = Array.from({ length: 7 }, () => ({ town: 0, coast: 0, all: 0, seaRun: 0, longestSea: 0 }))
    // Give each mode the same amount of acceleration time on each heading.
    // Repeat the shorter debug clocks over fresh terrain, breaking the sea
    // streak at each reset. Normal mode still samples one complete journey.
    let x = 0, z = 33, tick = 0
    for (let run = 0; run < rate; run++) {
      for (const t of times) t.seaRun = 0
      for (let journey = 0; journey < JOURNEY; tick++) {
        const { age, game } = progressAt(journey)
        journey = advanceJourney(journey, 1 / 8, rate)
        const kind = biome(tileAt(x), tileAt(z)), t = times[age]
        t.all++
        if (kind === 'city') t.town++
        if (kind === 'sea' || kind === 'beach' || kind === 'desert') t.coast++
        t.seaRun = kind === 'sea' ? t.seaRun + 1 / 8 : 0
        t.longestSea = Math.max(t.longestSea, t.seaRun)
        const yaw = route === 32 ? tick * .09 / 8 : route * Math.PI / 16
        const step = pace(game).v / 8
        x += Math.sin(yaw) * step
        z -= Math.cos(yaw) * step
      }
    }
    for (const age of [0, 1, 2, 4, 5]) {
      const { town, coast, all } = times[age]
      // Ice and molten crust already replace the whole surface in eras 3 and 6.
      assert(coast < all * .5, `rate ${rate}, route ${route}, age ${age}`)
      if (route === 0) assert(times[age].longestSea >= 2, `missing crossing at rate ${rate}, age ${age}`)
      if (age < 3) assert(town > all * .25)
    }
  }
})

test('Every historic neighbourhood keeps a distinct skyline in the outer draw ring', () => {
  const w = new World(new Scene())
  for (const [age, type] of [[0, 'tower'], [1, 'stack'], [2, 'eave']]) {
    const p = { x: 0, z: 0 }
    w.refresh(p, age)
    w.draw(p, 0)
    for (const tile of w.tiles.values()) {
      const towers = tile.objects.filter(o => o.type === 'tower' && (!age || o.landmark))
      assert(towers.length >= 4)
      assert(towers.every(o => o.parts.some(a => a[0] === type)))
    }
    assert(w.ground.types[type].count >= 25 * 4)
  }
})

test('Plains keep whole landmarks, with separate densities inside and beyond the starting rings', () => {
  const intro = [.52, .55, .49, .34, .58, .49, .61]
  const outer = [.24, .24, .24, .34, .58, .28*.49 + .72*.22, .28*.61 + .72*.29]
  for (let age = 0; age < intro.length; age++) {
    const zones = [[0, 0, 0], [0, 0, 0]]
    for (let i = -32; i <= 32; i++) for (let j = -32; j <= 32; j++) {
      const tile = { age, i, j, x: i * SIZE, z: j * SIZE, kind: 'plain' }
      const buildings = []
      const parts = landmarks(tile, (x, y, z, group) => buildings.push(group))
      // Each group stays entirely on its own side of a flat, dry tile.
      const groups = new Set(parts.map(a => Math.sign(a[1] - tile.x))).size
      zones[Math.hypot(i,j) < INTRO_RADIUS ? 0 : 1][groups]++
      if (age === 1 || age === 2) {
        assert.equal(buildings.length, groups)
        assert.deepEqual(buildings.flat(), parts)
      }
      if (age === 3 || age === 6) {
        const type = age === 3 ? 'iceberg' : 'ember'
        assert.equal(parts.filter(a => a[0] === type).length, groups * 5)
      }
    }
    for (const [zone, counts] of zones.entries()) {
      assert(counts.every(n => n > 0))
      const actual = (counts[1] + 2 * counts[2]) / (2 * counts.reduce((sum, n) => sum + n))
      const expected = zone ? outer[age] : intro[age]
      assert(Math.abs(actual - expected) < .02, `age ${age}, zone ${zone}: ${actual}`)
    }
  }
})

test('Sea, dunes, ridges, rivers and lakes change with the era, including off the initial route', () => {
  const w = new World(new Scene())
  for (const [i, j] of [[0,-10], [1,-14], [-2,-6], [0,-19], [0,-22], [-88,-64], [14,1]]) {
    const p = { x: i * SIZE, z: j * SIZE }
    for (let age = 0; age < 7; age++) {
      w.refresh(p, age)
      const tile = w.at(p.x, p.z)
      const type = ['blade','stack','eave','iceberg','pterosaur','volcano','ember'][age]
      let found = false
      for (const nearby of w.tiles.values()) {
        if (Math.abs(nearby.i - i) > 1 || Math.abs(nearby.j - j) > 1) continue
        const parts = nearby.landmarks
        assert.deepEqual(parts, landmarks(nearby))
        assert(parts.every(part => part.slice(1).every(Number.isFinite)))
        if (!parts.length) continue
        assert(parts.some(a => a[0] === type || (age === 2 && a[7] === 0xd74e29)))
        found = true
      }
      assert(found, `missing landmarks around ${i},${j} in age ${age}`)
      if (biome(i, j) === 'desert' && age === 4) {
        assert.equal(tile.kind, 'forest')
        assert(tile.objects.some(o => o.type === 'tree'))
      }
    }
  }
  w.draw({ x: 14 * SIZE, z: SIZE }, 0)
  w.refresh({ x: 0, z: 0 }, 7)
  w.draw({ x: 0, z: 0 }, 0)
  assert(!Object.values(w.ground.types).some(mesh => mesh.visible))
})
