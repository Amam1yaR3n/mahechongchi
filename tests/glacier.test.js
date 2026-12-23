import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { World } from '../src/world.js'
import { breakPeak, drawIce, drawPeak, iceGeometry, peakHit } from '../src/glacier.js'
import { pace } from '../src/rules.js'

function setup() {
  const world = new World(new Scene())
  const home = { x: -23.45, z: -885.18 }
  world.refresh(home, 3)
  const wave = world.pressure,
    tile = world.at(home.x, home.z),
    o = tile.peaks[2]
  const p = { age: 3, x: o.x + 16, y: 0, z: o.z + 16, air: 0, yaw: 0, v: 45 }
  const parts = () => wave.bodies.filter(b => b.o === o)
  function advance(game = 90, moved = 1, reduced = false, dt = 1 / 60) {
    Object.assign(p, { game, v: pace(game, 3).v })
    wave.update(world, p, dt, moved, reduced)
  }
  return { o, tile, p, wave, world, parts, advance }
}
function centre(points) {
  const v = new Vector3()
  for (const pt of points) v.add(pt)
  return v.multiplyScalar(1 / points.length)
}
test('The five real tilted ice peaks use tapered collision planes, even at the edge of a tile', () => {
  const { o, tile, world, p } = setup()
  assert.equal(tile.peaks.length, 5)
  assert(tile.peaks.every(a => world.peaks.includes(a) && !tile.scenery.includes(a.part)))
  const top = centre(o.points[3])
  assert.equal(peakHit(o, top, 0.8, 0), 0)
  assert.equal(peakHit(o, { x: o.x, y: top.y, z: o.z }, 0, 0.8), null)
  world.refresh({ x: 0, z: -1920 }, 3)
  const cross = world.peaks.find(a => a.points[3].some(v => world.at(v.x, v.z) !== a.tile))
  assert(cross)
  const v = cross.points[3].find(v => world.at(v.x, v.z) !== cross.tile)
  assert.equal(peakHit(cross, v, 0.5, 0), 0)
  world.draw(p, 0)
  assert.equal(world.ground.types.iceberg.count, world.peaks.length)
  for (const g of Object.values(iceGeometry)) assert(g.attributes.normal.array.every(Number.isFinite))
})

test('The wake cracks the face, frees only the cap, then reaches the base', () => {
  const { o, advance, p, parts, world } = setup()
  const top = centre(o.points[3])
  advance(124)
  advance(360, 0)
  p.blocked = true
  advance(360)
  p.blocked = false
  p.y = 60
  advance(360)
  assert.equal(o.damage, 0)
  p.y = 0
  advance(125)
  assert.equal(o.damage, 1)
  assert.equal(parts().length, 0)
  advance(185)
  advance(185)
  assert.equal(o.damage, 2)
  assert.equal(parts().length, 1)
  assert.equal(peakHit(o, top, 0, -0.8), null)
  assert.equal(peakHit(o, centre(o.points[1]), 0, -0.8), 0)
  const visible = []
  drawPeak(
    {
      put(type) {
        visible.push(type)
      },
    },
    o,
  )
  assert.deepEqual(visible, ['iceBase', 'iceCore'])
  advance(245)
  advance(360)
  assert(o.hit && world.dirty)
  assert.deepEqual(
    parts().map(b => b.i),
    [2, 1],
  )
  assert.equal(peakHit(o, centre(o.points[1]), 0, -0.8), null)
})

test('A direct blow separates the centre and cap from their drawn pose and only breaks each once', () => {
  const { o, p, wave, world, parts, advance } = setup()
  const t = peakHit(o, { ...p, x: o.x }, 0, -32)
  assert(t > 0 && t < 1)
  p.x = o.x
  for (let i = 0; i < 2; i++) breakPeak(wave, world, o, 3, p, 0, -1, 1, false, 32 * t)
  assert.equal(parts().length, 2)
  assert(parts()[0].vx * parts()[1].vx < 0)
  assert(wave.impacts.cracks.mesh.visible)
  for (const b of parts()) {
    drawIce(
      {
        put(type, ...a) {
          assert(this.transform.equals(b.pose))
          assert.deepEqual(a, o.part.slice(1))
        },
      },
      b,
    )
    assert(b.centre.clone().applyMatrix4(b.pose).equals(b.centre))
  }
  advance(90, 0, false, 0)
  assert(parts().every(b => !b.age))
  const count = wave.chipIndex
  for (let k = 0; k < 165; k++) advance(90, 0)
  assert(!parts().length && wave.chipIndex > count)
  world.refresh(p, 4)
  assert(!world.peaks.length && !wave.fragments.some(c => c.life > 0))
})

test('100 Mach can skip the first two stages and reduced motion softens ejection without changing damage', () => {
  const a = setup(),
    b = setup()
  a.advance(360)
  b.advance(360, 1, true)
  assert(a.o.hit && b.o.hit)
  assert.equal(a.parts().length, 2)
  assert(b.parts()[0].spin < a.parts()[0].spin)
  assert(b.wave.chipIndex < a.wave.chipIndex)
})

test('A low glacier front uses one flat-shaded mesh per section and two solid lips around an open crevasse', () => {
  const { o, tile } = setup()
  const span = Math.max(...tile.peaks.map(a => a.bounds.max.x)) - Math.min(...tile.peaks.map(a => a.bounds.min.x))
  assert(span > 2 * o.h)
  assert(iceGeometry.iceberg.attributes.position.count / 3 <= 150)
  const probe = z => peakHit(o, new Vector3(0.05, 0.71, z).applyMatrix4(o.frame), 0, 0)
  assert.equal(probe(-0.15), 0)
  assert.equal(probe(0.015), null)
  assert.equal(probe(0.21), 0)
  o.damage = 2
  assert.equal(probe(-0.15), null)
  assert.equal(probe(0.21), null)
  assert.equal(peakHit(o, new Vector3(0.05, 0.3, 0.21).applyMatrix4(o.frame), 0, 0), 0)
})

test('All broken glacier sections are watertight and preserve the original volume', () => {
  function volume(g) {
    const pos = g.attributes.position,
      normal = g.attributes.normal,
      face = g.attributes.iceFace
    const edges = new Map()
    let sum = 0
    for (let i = 0; i < pos.count; i += 3) {
      const points = [0, 1, 2].map(j => new Vector3().fromBufferAttribute(pos, i + j))
      const [a, b, c] = points
      const n = new Vector3().fromBufferAttribute(normal, i)
      assert(Math.abs(n.length() - 1) < 1e-6)
      for (let j = 0; j < 3; j++) {
        const u = points[j].toArray().join(','),
          v = points[(j + 1) % 3].toArray().join(',')
        const key = [u, v].sort().join('|')
        edges.set(key, (edges.get(key) ?? 0) + (u < v ? 1 : -1))
        assert(n.equals(new Vector3().fromBufferAttribute(normal, i + j)))
        assert(Number.isFinite(face.getY(i + j)))
      }
      sum += a.dot(b.cross(c)) / 6
    }
    assert([...edges.values()].every(v => v === 0))
    assert(sum > 0)
    return sum
  }
  const { iceberg, iceBase, iceCore, iceCap } = iceGeometry
  assert(Math.abs(volume(iceberg) - volume(iceBase) - volume(iceCore) - volume(iceCap)) < 1e-6)
})

test('Ice-age walks stay outside long rotated tongues, including both ends of a stride', () => {
  const world = new World(new Scene())
  let checked = 0
  for (const z of [-2304, -3168]) {
    world.refresh({ x: 0, z }, 3)
    for (const tile of world.tiles.values()) {
      for (const p of tile.movers) {
        if (p.type !== 'person') continue
        checked++
        const start = { x: p.x, y: p.y, z: p.origin - 2 }
        assert(world.peaks.every(o => peakHit(o, start, 0, 4) === null))
      }
    }
  }
  assert(checked > 0)
})
