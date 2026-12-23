import { directKmh } from '../src/impact-speed.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Matrix4 } from 'three'
import { World } from '../src/world.js'
import { pace } from '../src/rules.js'
import { contact } from '../src/contact.js'
import { drawShip, drawShipPiece, shipHit, shipHull } from '../src/ship.js'

function setup(lake = false) {
  const world = new World(new Scene())
  const home = lake ? { x: -24.69, z: -2129.77 } : { x: -25.73, z: -940.28 }
  world.refresh(home, 1)
  const tile = world.at(home.x, home.z)
  const o = tile.ships.find(o => Math.hypot(o.x - home.x, o.z - home.z) < 0.02)
  const p = { age: 1, game: 90, v: pace(90).v, x: o.x - 9, y: 0, z: o.z + 16, air: 0, yaw: 0 }
  const wave = world.pressure
  const pieces = () => wave.bodies.filter(b => b.o === o)
  const signals = []
  function step(game, moved = 1, dt = 1 / 60, reduced = false) {
    Object.assign(p, { game, v: pace(game).v })
    wave.update(world, p, dt, moved, reduced, kind => signals.push(kind))
  }
  function strike(dx = 0, dz = -1, reduced = false) {
    p.x = o.x - dx * 3.65
    p.z = o.z - dz * 9.95
    const hit = shipHit(o, p, dx * 0.75, dz * 0.75, wave.time)
    assert(hit)
    o.hit = true // game.shatter marks the target before dispatching the contact
    assert(contact(world, o, p, dx, dz, hit.axis, hit.t * 0.75, true, reduced))
  }
  return { world, tile, o, p, wave, pieces, signals, step, strike }
}

test('The lake and ocean models are registered once and remain separate from boats and red sails', () => {
  for (const lake of [false, true]) {
    const { world, tile, p, o } = setup(lake)
    assert(tile.objects.includes(o))
    assert(o.parts.every(a => tile.landmarks.includes(a) && !tile.scenery.includes(a)))
    assert.equal(directKmh(o), 1100)
    world.draw(p, 0)
    const count = Array.from(world.tiles.values()).flatMap(t => t.ships ?? []).length
    assert.equal(world.traffic.types.shipHull.count, count * 6)
    assert(!world.ground.types.shipHull)
    if (!lake) assert(world.at(-76.72, -864).objects.some(a => a.type === 'boat'))
    world.refresh(p, 2)
    world.draw(p, 0)
    const ancient = world.at(o.x, o.z)
    assert(ancient.ships.every(ship => ship.type === 'sailboat'))
    assert(!world.traffic.types.stack.count && world.traffic.types.sailCloth.count)
    assert(ancient.landmarks.some(a => a[7] === 0xd74e29))
  }
  for (const a of Object.values(shipHull.attributes)) assert(a.array.every(Number.isFinite))
})

test('Direct hits at the bow or broadside open a lane, split the hull and leave no repeat collider', () => {
  for (const [dx, dz] of [
    [0, -1],
    [-1, 0],
    [1, 0],
    [0, 1],
  ]) {
    const { o, p, pieces, strike, world, wave } = setup()
    strike(dx, dz)
    assert(o.hit && o.damage === 3 && world.dirty)
    assert.equal(shipHit(o, p, dx, dz), null)
    const halves = pieces().filter(b => b.kind === 'hull')
    assert.equal(halves.length, 2)
    assert.equal(pieces().length, 4)
    assert((dx ? halves[0].vz * halves[1].vz : halves[0].vx * halves[1].vx) < 0)
    assert(wave.impacts.sparks.mesh.visible && wave.splashes.length === 1)
  }
})

test('The wake rocks the boat, tears away the funnel and only then breaks the hull', () => {
  const { world, tile, o, p, step, signals, pieces, wave } = setup()
  world.tiles = new Map([['0,-10', tile]])
  world.giants = []
  tile.objects = [o]
  step(124)
  step(360, 0)
  p.blocked = true
  step(360)
  p.blocked = false
  p.y = 30
  step(360)
  assert(!o.swell && !o.damage)
  p.y = 0
  step(125)
  step(125)
  assert(o.swell && !o.hit && pieces().length === 0 && wave.splashes.length === 1)
  step(185)
  step(185)
  assert.equal(o.damage, 2)
  assert.equal(pieces().length, 2)
  assert(!o.hit)
  step(245)
  step(360)
  assert.equal(o.damage, 3)
  assert.equal(pieces().length, 4)
  assert.deepEqual(signals, ['funnel', 'steamer'])
  world.refresh(p, 2)
  assert(!pieces().length && !wave.splashes.length)
})

test('Only the narrow funnel can be struck above the cabin, and a second hit cannot duplicate it', () => {
  const { o, p, step, pieces, strike } = setup(true)
  const probe = (x, y, z) => shipHit(o, { x: o.x + x, y, z: o.z + z }, 0, -0.8)
  assert(probe(0, 10, 2.1))
  assert(!probe(2.5, 10, 2.1))
  assert(!probe(0, 15, 2.1))
  assert(probe(0, 6.8, -2))
  assert(!probe(0, 4, 9))
  step(200)
  assert.equal(o.damage, 2)
  assert(!probe(0, 10, 2.1))
  assert(probe(0, 3, 6.5))
  assert.equal(pieces().length, 2)
  strike()
  assert.equal(pieces().length, 4)
  assert.equal(pieces().filter(b => b.kind === 'funnel').length, 2)
})

test('Released assemblies retain the current roll, freeze on pause, splash once per landing and clear', () => {
  const { o, step, pieces, wave, strike } = setup()
  step(125)
  step(125, 0, 0.16)
  function matrices(draw) {
    const seen = new Map()
    const b = {
      put(type, x, y, z) {
        if (type === 'smoke') return
        seen.set([type, x, y, z].join(), (b.transform ?? new Matrix4()).clone())
      },
    }
    draw(b)
    return seen
  }
  const before = matrices(b => drawShip(b, o, wave.time))
  strike()
  const after = matrices(b => pieces().forEach(piece => drawShipPiece(b, piece)))
  assert.equal(before.size, after.size)
  for (const [key, m] of before) assert(m.elements.every((v, i) => Math.abs(v - after.get(key).elements[i]) < 1e-7))
  const start = wave.splashes.length
  step(90, 0, 0)
  assert(pieces().every(b => b.age === 0))
  for (let i = 0; i < 94; i++) step(90, 0)
  assert.equal(wave.splashes.length, start + 4)
  for (let i = 0; i < 170; i++) step(90, 0)
  assert(!pieces().length && !wave.splashes.length)
})

test('Reduced motion lowers the force, spray and debris with the same hull and funnel damage', () => {
  const full = setup(),
    quiet = setup()
  full.strike()
  quiet.strike(0, -1, true)
  assert(full.o.hit && quiet.o.hit && full.o.damage === quiet.o.damage)
  assert.equal(full.pieces().length, quiet.pieces().length)
  assert(quiet.pieces().every((b, i) => b.spin < full.pieces()[i].spin))
  assert(quiet.wave.splashes[0].strength < full.wave.splashes[0].strength)
  assert(quiet.wave.chipIndex < full.wave.chipIndex && !quiet.wave.impacts.sparks.mesh.visible)
})
