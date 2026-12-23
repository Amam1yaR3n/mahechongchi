import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { SIZE } from '../src/rules.js'
import { World } from '../src/world.js'
import { shoreDistance, surfaceKind, TILE_TRIANGLES } from '../src/terrain.js'

const home = { x: 0, z: -816 }

test('The same continuous shore crosses tile seams in both directions', () => {
  const w = new World(new Scene())
  for (const center of [home, { x: 390, z: -740 }, { x: 192, z: -1104 }]) {
    w.refresh(center, 0)
    for (const tile of w.tiles.values()) {
      if (!tile.grid) continue
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        const neighbor = w.at(tile.x + dx * SIZE, tile.z + dz * SIZE)
        if (!neighbor?.grid) continue
        for (let t = -48; t <= 48; t += 2) {
          const x = tile.x + dx * SIZE / 2 + dz * t
          const z = tile.z + dz * SIZE / 2 + dx * t
          const diff = shoreDistance(tile.grid, x, z) - shoreDistance(neighbor.grid, x, z)
          assert(Math.abs(diff) < .0001, `shore seam at ${x}, ${z}`)
        }
      }
      for (const o of tile.objects)
        if (o.type === 'tree') assert(shoreDistance(tile.grid, o.x, o.z) < -8)
    }
  }
})

test('Water and beach can each extend beyond their original tile, with consistent gameplay and rendering', () => {
  const w = new World(new Scene())
  w.refresh(home, 0)
  w.draw(home, 0)
  const tile = w.at(12, -810)
  assert.equal(tile.kind, 'beach')
  assert.equal(surfaceKind(tile, 12, -810), 'sea')
  assert.equal(w.at(-60, -820).kind, 'sea')
  assert.equal(surfaceKind(w.at(-60, -820), -60, -820), 'beach')
  const { geometry } = w.landscape.mesh
  const { position, coast } = geometry.attributes
  const count = [...w.tiles.values()].filter(t => t.grid).length
  assert.equal(geometry.drawRange.count, 3 * (TILE_TRIANGLES * count + 2))
  for (let k = 0; k < geometry.drawRange.count - 6; k++) {
    const x = position.getX(k), z = position.getZ(k)
    const grid = w.at(x, z)?.grid
    if (grid) assert.equal(coast.getX(k), shoreDistance(grid, x, z))
  }
  const version = w.landscape.buffer.version
  w.draw(home, 1)
  assert.equal(w.landscape.buffer.version, version)
})

test('Time reversal preserves the shore through the ice age and removes it for lava and space', () => {
  const w = new World(new Scene())
  w.refresh(home, 0)
  const grid = w.at(0, -900).grid
  w.refresh(home, 3)
  assert.equal(w.at(0, -900).grid, grid)
  assert.equal(surfaceKind(w.at(0, -900), 0, -900), 'sea')
  w.refresh(home, 6)
  w.draw(home, 0)
  assert.equal(surfaceKind(w.at(0, -900), 0, -900), 'plain')
  assert.equal(surfaceKind(w.at(12, -810), 12, -810), 'beach')
  assert(w.ground.types.lava.count > 0)
  w.refresh(home, 7)
  w.draw(home, 0)
  assert.equal(w.landscape.mesh.visible, false)
  assert.equal(w.ground.types.lava.visible, false)
})
