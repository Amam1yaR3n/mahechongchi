import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { SIZE } from '../src/rules.js'
import { elevation, TERRAIN_STEP } from '../src/terrain.js'
import { woodland } from '../src/woodland.js'

const trees = tile => tile.objects.filter(o => o.type === 'tree')
const home = { x: 0, z: -576 }

test('Valleys and gentle slopes favour trees, while ridgelines expose rock', () => {
  const world = new World(new Scene())
  world.refresh(home, 0)
  const area = [0, 0, 0, 0], counts = [0, 0, 0, 0]
  const band = y => Math.min(3, Math.floor(y / 10))
  let highRocks = 0
  for (const tile of world.tiles.values()) {
    if (tile.kind !== 'ridge') continue
    for (const y of tile.land.heights) area[band(y)]++
    let rocks = 0
    for (const o of tile.objects) {
      assert.equal(o.y, elevation(tile.land, o.x, o.z))
      if (o.type === 'tree') {
        assert(o.y < 40)
        counts[band(o.y)]++
      } else {
        rocks++
        if (o.y >= 40) highRocks++
      }
    }
    assert(trees(tile).length <= 56 && rocks <= 24 && tile.props.length <= 20)
  }
  const density = counts.map((n, i) => n / area[i])
  assert(density[0] > density[1] && density[1] > density[2] && density[2] > density[3])
  assert(highRocks > 10)
})

test('On the same footprint vegetation thins with slope and altitude', () => {
  const stride = SIZE / TERRAIN_STEP + 1
  function sample(height) {
    const heights = Float32Array.from({ length: stride ** 2 }, (_, k) => height(k % stride))
    const tile = { i: 0, j: 0, kind: 'ridge', land: { x: 0, z: 0, heights }, age: 0, objects: [], props: [] }
    woodland(tile)
    return trees(tile).length
  }
  const low = sample(() => 6)
  assert(low > 30 && low > sample(() => 32))
  assert.equal(sample(() => 43), 0)
  assert.equal(sample(x => 6 + (x % 2) * TERRAIN_STEP * 1.2), 0)
})

test('Mountain trees share one static batch, stay in place during a crossing and survive era changes', () => {
  const w = new World(new Scene())
  w.refresh(home, 0)
  w.draw(home, 0)
  const mesh = w.ground.types.fir
  const version = mesh.instanceMatrix.version
  assert.equal(mesh.geometry.attributes.position.count / 3, 28)
  const tile = w.at(home.x, home.z)
  const [first, second] = trees(tile)
  assert.equal(first.parts.length, 1)
  const before = mesh.count
  for (let z = -546; z > -620; z -= 2) {
    const runner = { x: 0, z, y: elevation(tile.land, 0, z) }
    w.refresh(runner, 0)
    w.draw(runner, 1)
  }
  assert.equal(mesh.instanceMatrix.version, version)
  assert.equal(mesh.count, before)
  second.hit = true
  w.refresh(home, 3)
  const frozen = trees(w.at(home.x, home.z))
  assert(frozen[1].hit)
  assert.deepEqual(frozen.map(o => [o.x, o.y, o.z]), trees(tile).map(o => [o.x, o.y, o.z]))
  w.refresh(home, 5)
  assert.equal(trees(w.at(home.x, home.z)).length, 0)
})
