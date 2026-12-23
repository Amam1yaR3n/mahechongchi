import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally, groups } from '../src/destruction.js'
import { breakTurbine } from '../src/turbine.js'
import { breakShip } from '../src/ship.js'
import { breakPeak } from '../src/glacier.js'
import { blastVent } from '../src/volcanic.js'
import { blastColumn } from '../src/basalt.js'
import { splitMesa } from '../src/desert.js'
import { breakRemnant, remnantHit } from '../src/tower-remains.js'
import { giantMach } from '../src/impact-speed.js'
import { pace } from '../src/rules.js'

const noop = () => {}
function site(age, x = 0, z = 0) {
  const { record, counts } = createTally(noop)
  const world = new World(new Scene(), record)
  const p = { age, x, y: 0, z, yaw: 0, world: 0, air: 0, fall: 0, peak: 0, shake: 0, game: 360, v: pace(360, age).v }
  world.refresh(p, age)
  const sound = new Proxy({}, { get: () => noop })
  const { move } = createMovement(p, world, { hit: noop }, sound, { smash: noop }, false)
  return { world, p, wave: world.pressure, counts, move, tile: world.at(x, z) }
}

test('Only the complete turbine counts, whether it loses parts gradually or all at once', () => {
  for (const stages of [[1, 2, 3, 3], [3, 3]]) {
    const { world, wave, p, tile, counts } = site(0, -25.73, -940.28)
    const o = tile.turbines[0]
    for (const stage of stages) {
      breakTurbine(wave, world, o, stage, p, 1, 0, 0, -1, false)
      assert.deepEqual(counts(), stage === 3 ? { turbine: 1 } : {})
    }
    for (let i = 0; i < 150; i++) wave.update(world, p, 1/60, 0, false)
    assert.deepEqual(counts(), { turbine: 1 })
  }
})

test('Sails, masts and funnels do not count. Each broken hull counts once', () => {
  for (const age of [1, 2]) {
    const { world, wave, tile, p, counts } = site(age, -25.73, -940.28)
    const o = tile.ships[0]
    for (const stage of [1, 2, 3, 3]) {
      breakShip(wave, world, o, stage, p, 1, 0, 0, -1, false)
      assert.deepEqual(counts(), stage === 3 ? { [age === 1 ? 'steamer' : 'sailboat']: 1 } : {})
    }
  }
})

test('Breaking through the ground floor and hitting one post earns nothing until the high-rise falls', () => {
  const { world, p, tile, counts, move } = site(0)
  const o = tile.objects.find(o => o.type === 'tower' && o.roof)
  tile.objects = [o]
  tile.movers = []
  p.x = o.x
  p.z = o.z + o.d / 2 + .55
  assert.equal(move(0, -1, .7), true)
  assert(o.hit && !o.damage)
  assert.deepEqual(counts(), {})
  for (const side of [1, -1]) {
    p.x = o.x + side * (o.w / 2 - .68)
    p.z = o.z + o.d / 2 + .55
    const hit = remnantHit(o, p, 0, -.7)
    assert(hit.post)
    breakRemnant(world, o, hit, p, 0, -1, false)
    assert.deepEqual(counts(), side === 1 ? {} : { tower: 1 })
  }
  assert.equal(o.damage, 3)
  world.pressure.sweepRubble(o, 1, 0, true)
  assert.deepEqual(counts(), { tower: 1 })
})

test('The launch wave counts full collapses across borders, then ignores the rubble', () => {
  const { world, wave, p, counts } = site(0)
  const blast = () => {
    p.game = 400
    wave.pushOff(world, p, p, 88, 1)
    wave.update(world, p, .25, 0, false)
  }
  blast()
  const towers = [...world.tiles.values()].flatMap(tile => tile.objects.filter(o => o.type === 'tower'))
  assert(towers.some(o => o.damage === 2))
  assert(counts().tower > 0)
  assert.equal(counts().tower, towers.filter(o => o.damage === 3).length)
  const initial = counts()
  blast()
  assert.deepEqual(counts(), initial)
  assert(!counts().person)
})

test('No points for caps, cracks, remaining stumps or a partial volcanic breach', () => {
  const ice = site(3, -23.45, -885.18)
  const volcano = site(5, 0, -96)
  const rock = site(6)
  const sand = site(0, 0, -1248)
  const mesa = [...sand.world.tiles.values()].flatMap(t => t.objects).find(o => o.type === 'mesa')
  for (const stage of [1, 2, 3, 3]) {
    breakPeak(ice.wave, ice.world, ice.tile.peaks[2], stage, ice.p, 0, -1, 1, true)
    blastVent(volcano.wave, volcano.world, volcano.tile.vents[0], stage, 1, 0, 0, -1, 80, false)
    blastColumn(rock.wave, rock.tile.columns[2], stage, 1, 0, 0, -1, false)
    splitMesa(sand.world, mesa, sand.p, 0, -1, 1, true, stage === 3)
    assert.deepEqual(ice.counts(), stage === 3 ? { iceberg: 1 } : {})
    assert.deepEqual(volcano.counts(), stage === 3 ? { vent: 1 } : {})
    assert.deepEqual(rock.counts(), stage === 3 ? { basalt: 1 } : {})
    assert.deepEqual(sand.counts(), stage === 3 ? { mesa: 1 } : {})
  }
})

test('Every giant has an entry. A returning creature still counts only once, and different individuals add up', () => {
  const names = groups.flatMap(([, labels]) => Object.keys(labels))
  assert.equal(names.length, new Set(names).size)
  for (const type in giantMach) assert(names.includes(type), type)
  const { world, p, wave, counts } = site(0, 0, -384)
  const herd = world.giants.filter(o => o.type === 'elephant')
  assert(herd.length > 1)
  p.z += 26
  wave.update(world, p, .01, 1, false)
  const struck = herd.filter(o => o.flight)
  assert(struck.length > 1)
  for (const o of struck) wave.record(o)
  assert.equal(counts().elephant, struck.length)
})
