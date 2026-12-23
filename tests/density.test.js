import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SIZE, biome } from '../src/rules.js'
import { landmarks } from '../src/landmarks.js'
import { generate } from '../src/world.js'
import { destructionKind, groups } from '../src/destruction.js'

test('Ice fronts stay intact and are more common on frozen seas than plains or dunes', () => {
  for (const [kind, expected] of [['sea', .64], ['ridge', .64], ['forest', .42], ['plain', .34], ['desert', .16]]) {
    let peaks = 0, tiles = 0
    for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) {
      const parts = landmarks({ i, j, x: i * SIZE, z: j * SIZE, age: 3, kind })
      assert([0, 5, 10].includes(parts.length))
      assert(parts.every(part => part[0] === 'iceberg'))
      peaks += parts.length
      tiles++
    }
    assert(Math.abs(peaks / (10 * tiles) - expected) < .035, kind)
  }
})

test('Towns keep their footprints, herds have gaps and new scenery never uses an old catch-all counter', () => {
  const specific = new Set(groups.slice(0, -1).flatMap(([, labels]) => Object.keys(labels)))
  let towns = 0, pagodas = 0
  const herds = [new Set(), new Set()]
  for (let i = -8; i <= 8; i++) for (let j = -13; j <= 13; j++) {
    for (let age = 0; age < 7; age++) {
      const tile = generate(i, j, age)
      for (const field of ['objects', 'growth', 'giants', 'movers', 'swimmers', 'flock', 'peaks', 'bombs', 'columns', 'vents', 'turbines']) {
        for (const o of tile[field] ?? []) {
          const key = destructionKind(o)
          assert(specific.has(key), `age ${age}, tile ${i},${j}: ${key}`)
        }
      }
      if (age <= 2 && biome(i, j) === 'city') {
        const buildings = tile.objects.filter(o => o.type === 'tower' || o.type === 'granary')
        assert.equal(buildings.length, 16)
        assert.equal(new Set(buildings.map(o=>o.x+','+o.z)).size,16)
        assert.equal(buildings.filter(o=>o.type==='granary').length,age===2&&tile.granary?1:0)
        if (age === 2) {
          const towers = buildings.filter(o => o.landmark).length
          if (Math.hypot(i, j) < 3.6) assert.equal(towers, 4)
          else {
            assert(towers >= 1 && towers <= 4)
            towns++
            pagodas += towers
          }
        }
      }
      if ((age === 3 || age === 4) && tile.kind !== 'sea' && !tile.land?.inland) {
        herds[age - 3].add(tile.movers.filter(o => o.type === 'animal').length)
      }
    }
  }
  assert(towns > 0 && pagodas >= towns && pagodas < 2 * towns)
  for (const sizes of herds) assert.deepEqual(sizes, new Set([0, 2]))
})
