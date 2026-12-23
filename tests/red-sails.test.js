import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Scene, Vector3 } from 'three'
import { World } from '../src/world.js'
import { pace } from '../src/rules.js'
import { contact } from '../src/contact.js'
import { drawShip, drawShipPiece, shipHit } from '../src/ship.js'
import { sailCloth } from '../src/red-sails.js'

function setup(lake = false) {
  const world = new World(new Scene())
  const home = lake ? { x: -24.69, z: -2129.77 } : { x: -25.73, z: -940.28 }
  world.refresh(home, 2)
  const tile = world.at(home.x, home.z)
  const o = tile.ships.find(o => Math.hypot(o.x - home.x, o.z - home.z) < 0.02)
  const wave = world.pressure
  const p = { age: 2, x: o.x - 9, y: 0, z: o.z + 16, yaw: 0, air: 0 }
  const step = (game = 90, moved = 1, dt = 1 / 60, reduced = false) => {
    Object.assign(p, { game, v: pace(game, 2).v })
    wave.update(world, p, dt, moved, reduced)
  }
  const pieces = () => wave.bodies.filter(b => b.o === o)
  const cloth = () => wave.chips.filter(c => c.life > 0 && c.type === 'sailCloth')
  function strike(dx = 0, dz = -1, reduced = false) {
    Object.assign(p, { x: o.x - dx * 3.65, z: o.z - dz * 9.95, v: pace(90).v })
    const hit = shipHit(o, p, dx * 0.8, dz * 0.8, wave.time)
    assert(hit)
    o.hit = true
    assert(contact(world, o, p, dx, dz, hit.axis, hit.t * 0.8, true, reduced))
  }
  return { world, tile, o, p, wave, step, pieces, cloth, strike }
}
function probe(mast, panel, u = 2) {
  const [, x, y, z] = panel
  const { s, c } = mast
  return [{ x: x + u * c + 1.12 * s, y, z: z - u * s + 1.12 * c }, -0.85 * s, -0.85 * c]
}

test('Ocean and lake junks own the sails, with no static copies or industrial stacks', () => {
  for (const lake of [false, true]) {
    const { o, tile, world, p } = setup(lake)
    assert(o.type === 'sailboat' && tile.objects.includes(o))
    assert(o.parts.every(a => tile.landmarks.includes(a) && !tile.scenery.includes(a)))
    assert.equal(o.masts.length, 2)
    world.draw(p, 0)
    const count = [...world.tiles.values()].flatMap(t => t.ships ?? []).length
    assert.equal(world.traffic.types.sailCloth.count, 11 * count)
    assert(!world.ground.types.sailCloth && !world.traffic.types.stack)
  }
  for (const a of Object.values(sailCloth.attributes)) assert(a.array.every(Number.isFinite))
})

test('A torn span is passable while the mast, other spans and cabin stay solid', () => {
  const { o, step, cloth, wave, p } = setup()
  const mast = o.masts[0]
  const gap = probe(mast, mast.torn)
  assert(shipHit(o, ...gap))
  assert(!shipHit(o, ...probe(mast, mast.torn, 6)))
  assert(!shipHit(o, { x: o.x, y: 9, z: o.z + 0.6 }, 0, -0.8))
  assert(!shipHit(o, { x: o.x, y: 22, z: mast.z + 0.6 }, 0, -0.8))
  step(124)
  step(360, 0)
  p.blocked = true
  step(360)
  p.blocked = false
  p.y = 32
  step(360)
  assert.equal(o.damage, 0)
  p.y = 0
  step(125)
  step(125)
  assert.equal(o.damage, 1)
  assert.equal(cloth().length, 10)
  assert(cloth().every(c => c.flutter && !c.bounce))
  assert(!shipHit(o, ...gap))
  assert(shipHit(o, ...probe(mast, mast.panels[0])))
  assert(shipHit(o, { x: o.x, y: gap[0].y, z: mast.z + 0.8 }, 0, -0.8))
  step(125, 0, 0.14)
  let roll
  drawShip(
    {
      put() {
        roll = this.transform.clone()
      },
    },
    o,
    wave.time,
  )
  const at = new Vector3(gap[0].x, gap[0].y, gap[0].z).applyMatrix4(roll)
  assert(!shipHit(o, at, gap[1], gap[2], wave.time))
  step(185)
  assert.equal(o.damage, 2)
  assert(!shipHit(o, ...probe(mast, mast.panels[0])))
  assert(shipHit(o, { x: o.x, y: 4, z: o.z + 8.7 }, 0, -0.8))
  assert(!shipHit(o, { x: o.x, y: 4, z: o.z + 0.5 }, 0, -0.8))
})

test('Direct hits clear a lane on either axis and throw wood and cloth without metal or glass', () => {
  for (const [dx, dz] of [
    [0, -1],
    [0, 1],
    [1, 0],
    [-1, 0],
  ]) {
    const { o, p, pieces, strike, cloth, wave } = setup(true)
    strike(dx, dz)
    assert(o.hit && o.damage === 3 && !shipHit(o, p, dx, dz))
    assert.deepEqual(
      pieces().map(b => b.kind),
      ['mast', 'mast', 'hull', 'hull'],
    )
    const [a, b] = pieces().slice(2)
    assert((dx ? a.vz * b.vz : a.vx * b.vx) < 0)
    assert(cloth().length && !wave.impacts.sparks.mesh.visible)
    assert(!wave.chips.some(c => c.type === 'shard'))
  }
})

test('Rolling assemblies keep their pose on release, land once each and clear after sinking', () => {
  const { o, wave, step, pieces, strike } = setup()
  step(125)
  step(90, 0, 0.15)
  function capture(draw) {
    const seen = []
    draw({
      put(...part) {
        seen.push([part.join(), (this.transform ?? new Matrix4()).elements.slice()])
      },
    })
    return seen.sort(([a], [b]) => a.localeCompare(b))
  }
  const before = capture(b => drawShip(b, o, wave.time))
  strike()
  const after = capture(b => pieces().forEach(item => drawShipPiece(b, item)))
  assert.equal(before.length, after.length)
  for (const [i, [key, m]] of before.entries()) {
    assert.equal(key, after[i][0])
    assert(m.every((n, j) => Math.abs(n - after[i][1][j]) < 1e-7))
  }
  const count = wave.splashes.length
  step(90, 0, 0)
  assert(pieces().every(b => b.age === 0))
  for (let i = 0; i < 86; i++) step(90, 0)
  assert.equal(wave.splashes.length, count + 4)
  for (let i = 0; i < 180; i++) step(90, 0)
  assert(!pieces().length && !wave.splashes.length)
})

test('A second impact after dismasting cannot emit the rig or cloth twice', () => {
  const { o, step, pieces, strike, cloth, world, p, wave } = setup()
  step(185)
  assert.equal(pieces().length, 2)
  assert(!o.hit)
  const n = cloth().length
  strike()
  step(360)
  assert.equal(pieces().length, 4)
  assert.equal(cloth().length, n)
  world.refresh(p, 3)
  assert(!pieces().length && !cloth().length && !wave.splashes.length)
})

test('A close 11 Mach pass splits the hull even in reduced motion, with less debris and spin', () => {
  const full = setup(),
    quiet = setup()
  full.step(245)
  quiet.step(245, 1, 1 / 60, true)
  assert(full.o.hit && quiet.o.hit)
  assert.equal(quiet.pieces().length, 4)
  assert(quiet.cloth().length < full.cloth().length)
  assert(quiet.pieces().every((b, i) => b.spin < full.pieces()[i].spin))
  assert(quiet.wave.splashes[0].strength < full.wave.splashes[0].strength)
})
