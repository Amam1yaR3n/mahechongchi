import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { SIZE, isWater } from '../src/rules.js'
import { currentAt, elevation, makeTerrain, shoreDistance, surfaceKind, terrainFaces } from '../src/terrain.js'
import { landName, World } from '../src/world.js'

test('The first river bends and opens continuously into a lake with a dry island', () => {
  const w = new World(new Scene())
  const kind = (x, z) => surfaceKind(w.at(x, z), x, z)
  const route = []
  for (let z = -1690; z >= -2290; z -= 2) {
    w.refresh({ x: 0, z }, 0)
    const surface = kind(0, z)
    if (isWater(surface)) assert.equal(w.height(0, z), 0)
    if (route.at(-1) !== surface) route.push(surface)
    if (z === -1800) {
      assert.equal(kind(-25, z), 'river')
      assert(!isWater(kind(25, z)))
    }
    if (z === -1900) {
      assert.equal(kind(25, z), 'river')
      assert(!isWater(kind(-25, z)))
    }
    if (z === -2100) {
      assert.equal(kind(-100, z), 'lake')
      assert(!isWater(kind(55, z)))
      assert.equal(kind(110, z), 'lake')
    }
  }
  assert.deepEqual(route.map(k => landName[k]), ['林地', '河流', '湖泊', '林地'])
})

test('River and lake meshes have flat wet faces and seamless banks and currents', () => {
  for (let i = -2; i <= 2; i++) for (let j = -24; j <= -18; j++) {
    const grid = makeTerrain(i, j)
    terrainFaces(grid, (a, b, c) => {
      if (Math.max(a.shore, b.shore, c.shore) > 0)
        assert.equal(Math.max(a.y, b.y, c.y), 0)
    })
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const next = makeTerrain(i + dx, j + dz)
      for (let t = -SIZE / 2; t <= SIZE / 2; t += 3) {
        const x = (i + dx / 2) * SIZE + dz * t, z = (j + dz / 2) * SIZE + dx * t
        assert.equal(shoreDistance(grid, x, z), shoreDistance(next, x, z))
        assert.equal(elevation(grid, x, z), elevation(next, x, z))
        if (next.inland) assert.equal(currentAt(grid, x, z), currentAt(next, x, z))
      }
    }
  }
})

test('The channel stays clear across eras and disappears on the molten Earth', () => {
  const w = new World(new Scene())
  for (const age of [0, 3, 4, 5, 6]) {
    w.refresh({ x: 0, z: -1968 }, age)
    for (const z of [-1820, -2100]) {
      const tile = w.at(0, z)
      assert.equal(isWater(surfaceKind(tile, 0, z)), age < 6)
    }
    if (age < 6) for (const tile of w.tiles.values()) {
      for (const o of [...tile.objects, ...tile.movers])
        assert(shoreDistance(tile.grid, o.x, o.z) < 0)
    }
  }
})

test('Ground dust stops over freshwater and returns on the far bank', () => {
  const w = new World(new Scene())
  const p = { x: 0, y: 0, age: 0, game: 125, v: 53, yaw: 0, air: 0 }
  for (let z = -1820; z >= -2300; z -= 2) {
    p.z = z
    w.refresh(p, 0)
    p.y = w.height(0, z)
    w.pressure.update(w, p, 1/30, 2, false)
    if (isWater(surfaceKind(w.at(0, z), 0, z))) assert.equal(w.pressure.gritIndex, 0)
  }
  assert(w.pressure.gritIndex > 0)
})
