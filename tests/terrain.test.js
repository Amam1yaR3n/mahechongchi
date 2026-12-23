import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Raycaster, Vector3 } from 'three'
import { SIZE } from '../src/rules.js'
import { World } from '../src/world.js'
import { advanceHeight, elevation, GRAVITY, makeTerrain, terrainStride } from '../src/terrain.js'

const near = (a, b) => assert(Math.abs(a - b) < .0001, `${a} != ${b}`)

test('Terrain joins the city, hills, peaks, coast and ocean on both axes without steps', () => {
  assert.equal(makeTerrain(0, 0), null)
  assert.equal(makeTerrain(0, -9), null)
  for (let i = -3; i <= 3; i++)
    for (let j = -10; j <= 0; j++) {
      const tile = makeTerrain(i, j), east = makeTerrain(i + 1, j), south = makeTerrain(i, j + 1)
      for (let k = -48; k <= 48; k += 2) {
        const x = i * SIZE, z = j * SIZE
        near(elevation(tile, x + 48, z + k), elevation(east, x + 48, z + k))
        near(elevation(tile, x + k, z + 48), elevation(south, x + k, z + 48))
      }
    }
})

test('Ridges cross tile edges and descend into a walkable valley between summits', () => {
  const world = new World(new Scene())
  world.refresh({ x: 0, z: -576 }, 0)
  const h = (x, z) => elevation(world.at(x, z).land, x, z)
  // Two mountain rows meet at z = -624. The valley bends away from
  // the seam and the neighboring shoulder stays high across it.
  assert(h(0, -576) > 36 && h(0, -696) > 40)
  assert(h(0, -636) < 16 && h(0, -636) < h(0, -624))
  assert(h(48, -624) > 30 && h(-48, -672) > 36)
  for (let z = -612; z > -660; z--) assert(Math.abs(h(0, z - 1) - h(0, z)) < .84)
  for (const tile of world.tiles.values())
    if (tile.land) assert.equal(tile.land.heights.length, 17 * 17)
})

test('Slow and fast runners climb steep slopes directly without altering the mesh', () => {
  const world = new World(new Scene())
  world.refresh({ x: 0, z: -576 }, 0)
  world.draw({ x: 0, z: -576 }, 0)
  const { mesh, buffer } = world.landscape
  const version = buffer.version
  const top = () => new Raycaster(new Vector3(0, 80, -576), new Vector3(0, -1, 0)).intersectObject(mesh)[0].point.y
  const crest = top()
  assert(world.height(0, -552) - world.height(0, -546) > 5.1)
  for (const speed of [4, 27, 72, 132]) {
    const p = { x: 0, y: world.height(0, -546), z: -546, air: 0, fall: 0 }
    for (let i = 0; i < 60; i++) {
      p.z -= .5
      const ground = world.height(0, p.z)
      advanceHeight(p, ground, .5 / speed)
      near(p.y, ground)
      assert.equal(p.air, 0)
      assert.equal(p.fall, 0)
    }
    near(p.y, crest)
    world.draw(p, 1)
  }
  near(top(), crest)
  assert.equal(buffer.version, version)
})

test('Leaving a crest launches horizontally and gravity gives the same arc at different frame rates', () => {
  for (const fps of [24, 30, 60, 120]) {
    const p = { y: 40, air: 0, fall: 0 }
    advanceHeight(p, 44, 1 / fps)
    for (let i = 1; i <= fps; i++) {
      const t = i / fps
      advanceHeight(p, 44 - 30 * t, 1 / fps)
      near(p.y, 44 - .5 * GRAVITY * t * t)
      near(p.fall, GRAVITY * t)
      near(p.air, p.y - (44 - 30 * t))
    }
    // An oncoming hillside intercepts the arc.
    advanceHeight(p, 23, 1 / fps)
    assert.deepEqual(p, { y: 23, air: 0, fall: 0 })
  }
})

test('Touchdown on a long descent does not trigger successive hops, and stopping still allows gravity', () => {
  const p = { y: 50, fall: 0, air: 0 }
  let launches = 0
  for (let i = 1; i <= 180; i++) {
    const contact = !p.air
    const ground = 50 - i * .2
    advanceHeight(p, ground, 1 / 60)
    if (contact && p.air) launches++
    assert(p.y >= ground)
  }
  assert.equal(launches, 1)
  assert.equal(p.air, 0)
  advanceHeight(p, 2, .02)
  assert(p.air > 0)
  for (let i = 0; i < 60; i++) advanceHeight(p, p.y - p.air, 1 / 60)
  near(p.y, 2)
  assert.equal(p.air, 0)
  assert.equal(p.fall, 0)
})

test('Crossing a ridge at speed clears the valley and lands on the next tile', () => {
  const w = new World(new Scene())
  w.refresh({ x: 0, z: -576 }, 0)
  function run(v, fps) {
    const p = { z: -545.4, y: w.height(0, -545.4), fall: 0, air: 0 }
    let flying = false
    for (let frame = 0; frame < 5 * fps; frame++) {
      let left = v / fps
      while (left > .00001) {
        const ds = terrainStride(0, p.z, 0, -1, Math.min(.9, left))
        assert(ds > 0)
        left -= ds
        p.z -= ds
        const support = w.height(0, p.z)
        advanceHeight(p, support, ds / v)
        assert(p.y >= support)
        if (flying && !p.air) return -p.z - 576
        if (p.air) {
          flying = true
          const t = (-p.z - 576) / v
          near(p.y, w.height(0, -576) - .5 * GRAVITY * t * t)
        }
      }
    }
    assert.fail('No landing')
  }
  for (const fps of [30, 60, 120]) {
    const slow = run(27, fps), fast = run(72, fps)
    assert(slow > 18 && slow < 21)
    assert(fast > 78 && fast < 81)
  }
})

test('A stride ends at diagonal and shared grid edges without stalling on them', () => {
  near(terrainStride(2, 3.6, .6, .8, .9), .4 / 1.4)
  near(terrainStride(0, -623.75, 0, -1, .9), .25)
  near(terrainStride(0, -624, 0, -1, .9), .9)
  near(terrainStride(0, -624, 0, 1, .9), .9)
})
