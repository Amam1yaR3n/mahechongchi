import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { pace } from '../src/rules.js'

function street() {
  const world = new World(new Scene())
  const p = { x: 0, z: -3, y: 0, yaw: 0, age: 0, air: 0 }
  world.refresh(p, 0)
  const { pressure } = world
  function step(game, moved = 1, reduced = false, dt = 1 / 60) {
    Object.assign(p, { game, v: pace(game).v })
    pressure.update(world, p, dt, moved, reduced)
  }
  const at = (x, z) => world.at(x, z).objects.find(o => o.x === x && o.z === z)
  const cars = world.at(0, 0).movers.filter(o => o.type === 'car' && Math.abs(o.x) > 7 && o.z < 0)
  return { world, p, pressure, step, at, cars }
}

test('The outside lanes rock through Mach 1 and launch outwards once at Mach 1.1', () => {
  const { world, p, cars, pressure, step } = street()
  assert.equal(cars.length, 2)
  step(124)
  assert(cars.every(o => Math.abs(o.roll) > 0 && !o.hit))
  step(125)
  const count = pressure.bodyIndex
  step(125)
  assert.equal(pressure.bodyIndex, count)
  for (const car of cars) {
    const body = pressure.bodies.find(b => b.o === car)
    assert(car.hit && body.vx * car.x > 0 && body.vz < 0 && body.vy > 0)
    const z = car.z
    world.moveTraffic(p, 30)
    assert.equal(car.z, z)
  }
})

test('Mach 3.3 detaches leaning street trees and poles while outer crowns spring back', () => {
  const { world, p, step, at, pressure } = street()
  const tree = at(11.62, -17), outer = at(20, -11.5), light = at(-10.55, -10.55)
  step(182)
  world.draw(p, 0, 1/60, 1)
  assert(!tree.hit && !light.hit && world.treeWind.active.has(tree))
  step(183)
  world.draw(p, 0, 1/60, 1)
  assert(tree.hit && light.hit && !outer.hit)
  assert(pressure.bodies.some(b => b.o === tree && b.tilt > 0))
  assert(!world.treeWind.active.has(tree) && world.treeWind.active.has(outer))
  step(183, 0, false, 2)
  world.draw(p, 0, 2)
  assert(!world.treeWind.active.size && tree.hit && !outer.hit)
  assert(!pressure.bodies.some(b => b.o))
  assert(!pressure.fragments.some(c => c.life > 0))
})

test('Glass and facade damage leave collision intact until Mach 110', () => {
  const { world, p, step, at, pressure } = street()
  const wall = at(22.7, -22.7)
  step(182)
  assert(!wall.damage)
  step(183)
  world.draw(p, 0)
  assert(wall.damage === 1 && !wall.hit && world.ground.types.shattered.count > 0)
  step(245)
  world.draw(p, 0)
  assert(wall.damage === 2 && !wall.hit)
  step(363)
  assert(!wall.hit)
  step(364)
  world.draw(p, 0)
  assert(wall.damage === 3 && wall.hit && pressure.blocks.some(o => o.life > 0))
  assert(!world.traffic.transform)
  world.refresh(p, 1)
  assert(at(22.7, -22.7).hit && at(11.62, -17).hit)
  assert(!pressure.fragments.some(c => c.life > 0))
  world.tiles.clear()
  world.refresh(p, 0, true)
  assert(!at(22.7, -22.7).damage && !at(11.62, -17).hit)
})

test('The moving front crosses tile boundaries, tracks turns and misses trees behind', () => {
  const { p, step, pressure, at } = street()
  Object.assign(p, { x: -44, z: 9, yaw: -Math.PI / 2 })
  const tree = at(-96 + 11.62, 17)
  step(364)
  assert(!tree.hit)
  p.x = -64
  step(364)
  const body = pressure.bodies.find(b => b.o === tree)
  assert(tree.hit && body.vz > 0 && body.vx < 0)
  assert(!at(-11.62, 17).hit)
})

test('Stopping, high flight, blockage and walls do not create new damage', () => {
  const { p, step, pressure } = street()
  step(360, 0)
  for (const prop of ['wall', 'blocked', 'y']) {
    p[prop] = 120
    step(364)
    p[prop] = 0
  }
  assert.equal(pressure.chipIndex, 0)
  step(720)
  const body = pressure.bodies.find(b => b.o)
  const age = body.age
  step(720, 0, false, 0)
  assert.equal(body.age, age)
})

test('Reduced motion keeps destruction while using fewer fragments', () => {
  const normal = street(), reduced = street()
  normal.step(364)
  reduced.step(364, 1, true)
  assert.equal(normal.pressure.bodyIndex, reduced.pressure.bodyIndex)
  assert(reduced.at(11.62, -17).hit && reduced.at(22.7, -22.7).hit)
  assert(reduced.pressure.chipIndex < normal.pressure.chipIndex)
})

test('Impacts start on damage, stay at the hit through a turn, freeze and dissipate', () => {
  const { step, p, pressure } = street()
  const { mesh, u } = pressure.impacts
  step(124)
  assert(!mesh.visible)
  step(125)
  const g = mesh.geometry
  assert(mesh.visible && g.instanceCount >= 2)
  const { origin, direction } = g.attributes
  for (let i = 0; i < g.instanceCount; i++) {
    assert(origin.getX(i) * direction.getX(i) > 0)
    assert.equal(direction.getW(i), -1)
  }
  const time = u.clock.value, positions = origin.array.slice()
  p.yaw = Math.PI / 2
  step(720, 0, false, 0)
  assert.equal(u.clock.value, time)
  assert(mesh.visible)
  step(125, 0, false, .25)
  assert.deepEqual(origin.array, positions)
  step(125, 0, false, .35)
  assert(!mesh.visible && !g.instanceCount)
})

test('Ground and wall pulses merge nearby hits on one side only and reuse their buffers', () => {
  const { pressure } = street()
  const waves = pressure.impacts, g = waves.mesh.geometry
  const hit = (x, type = 'tree') => waves.hit({ type, x, z: 0, h: 8, w: 10, d: 10, damage: 1 },
    Math.sign(x), 0, 0, -1, Math.abs(x), 90, false)
  hit(4)
  hit(5)
  hit(-5)
  hit(10, 'tower')
  assert.equal(g.instanceCount, 3)
  assert.equal(g.attributes.origin.getX(2), 5)
  const capacity = g.attributes.origin.count
  for (let i = 1; i <= capacity * 2; i++) hit(i * 8)
  assert.equal(g.instanceCount, capacity)
  pressure.reset()
  assert(!waves.mesh.visible && !g.instanceCount)
})

test('Dust follows distance on solid ground, outlives the crest and clears on restart', () => {
  const { p, step, world, pressure } = street()
  const { impacts, grit } = pressure
  const dust = impacts.dust.mesh
  step(119, 12)
  assert(!dust.visible && !pressure.gritIndex)
  step(125, 3)
  assert(dust.visible && !pressure.gritIndex)
  step(125, 2)
  assert(grit.some(c => c.life > 0 && c.flutter && c.type === 'box'))
  assert(grit.some(c => c.life > 0 && c.bounce && c.type === 'stone'))
  assert(grit.filter(c => c.life > 0).every(c => c.x * c.vx > 0 && c.vz < 0))
  step(125, 0, false, .6)
  assert(!impacts.mesh.visible && dust.visible)
  world.refresh(p, 0, true)
  assert(!dust.visible && !grit.some(c => c.life > 0))
})

test('The ground spray skips the sea and high flight, then resumes with leaves in a forest', () => {
  const { p, step, world, pressure } = street()
  const dust = pressure.impacts.dust.mesh
  p.z = -870
  world.refresh(p, 0)
  step(245, 10)
  assert(!dust.visible && !pressure.gritIndex)
  p.z = -420
  world.refresh(p, 0)
  p.y = p.air = 120
  step(245, 10)
  assert(!dust.visible && !pressure.gritIndex)
  p.air = 0
  p.y = world.height(p.x, p.z)
  step(245, 10)
  assert(dust.visible && pressure.grit.some(c => c.life > 0 && c.flutter && c.type === 'peak'))
  step(245, 0, false, 1.2)
  assert(!dust.visible && pressure.grit.every(c => c.life <= 0))
})

test('Ground spray stays bounded and reduced motion thins the debris', () => {
  const normal = street(), reduced = street()
  normal.step(245, 10)
  reduced.step(245, 10, true)
  assert(reduced.pressure.gritIndex > 0 && reduced.pressure.gritIndex < normal.pressure.gritIndex)
  const g = normal.pressure.impacts.dust.mesh.geometry
  for (let i = 0; i < 48; i++) normal.step(245, 6)
  assert.equal(g.instanceCount, g.attributes.birth.count)
  assert(normal.pressure.grit.every(c => Number.isFinite(c.y)))
})

test('Pressure reports the side and distance of each real break once, even with reduced motion', () => {
  for (const reduced of [true, false]) {
    const { world, p, at, cars, pressure } = street()
    const tile = world.at(0, 0)
    const tree = at(11.62, -17), light = at(-10.55, -10.55), tower = at(22.7, -22.7)
    world.tiles = new Map([['0,0', tile]])
    tile.objects = [tree, light, tower]
    tile.movers = [cars[0]]
    const heard = []
    const step = (game, moved = 1) => {
      Object.assign(p, { game, v: pace(game).v })
      pressure.update(world, p, 1/60, moved, reduced, (kind, distance, lateral) => {
        assert(distance > 0 && Number.isFinite(distance))
        heard.push([kind, Math.sign(lateral)])
      })
    }
    step(115) // Rocking only.
    step(360, 0)
    assert.equal(heard.length, 0)
    for (const t of [125, 183, 245, 364]) {
      step(t)
      step(t)
    }
    assert.deepEqual(heard, [['car', Math.sign(cars[0].x)], ['tree', 1], ['pole', -1],
      ['glass', 1], ['facade', 1], ['collapse', 1]])
  }
})

test('Pressure does not replay direct hits or add glass to ancient buildings', () => {
  const { world, p, at, pressure, cars } = street()
  const tile = world.at(0, 0)
  const tree = at(11.62, -17), tower = at(22.7, -22.7)
  world.tiles = new Map([['0,0', tile]])
  tile.age = p.age = 2
  tree.hit = cars[0].hit = true
  tile.objects = [tree, tower]
  tile.movers = [cars[0]]
  const heard = []
  for (const game of [178, 240, 360, 361]) {
    Object.assign(p, { game, v: pace(game).v })
    pressure.update(world, p, 1/60, 1, false, kind => heard.push(kind))
  }
  assert.deepEqual(heard, ['timber', 'timberCollapse'])
})

test('Staged breaks report once per change, with no sound for rocking or repeated passes', () => {
  for (const [age, x, z, group, index, expected] of [
    [0, -25.73, -940.28, 'turbines', 0, ['blade', 'rotor', 'turbine']],
    [1, -25.73, -940.28, 'ships', 0, ['funnel', 'steamer']],
    [2, -25.73, -940.28, 'ships', 0, ['sail', 'mast', 'sailboat']],
    [3, -23.45, -885.18, 'peaks', 2, ['crack', 'cap', 'ice']],
    [5, 0, -96, 'vents', 0, ['stone', 'stone']],
    [6, 0, 0, 'columns', 2, ['rock', 'stone', 'stone']],
  ]) {
    const world = new World(new Scene())
    world.refresh({ x, z }, age)
    const tile = world.at(x,z), o = tile[group][index]
    world.tiles = new Map([['target', tile]])
    world.giants = [] // Isolate the staged object from nearby encounters.
    tile[group] = [o]
    tile.objects = group === 'ships' ? [o] : []
    tile.movers = []
    const p = { x:o.x-6, z:o.z+12, y:o.y || 0, yaw:0, age, air:0, world:12 }
    const heard = []
    for (const game of [124,125,185,260,364]) {
      Object.assign(p, { game, v:pace(game,age).v })
      for (let i = 0; i < 2; i++) {
        const start = heard.length
        world.pressure.update(world,p,1/60,1,!!i,(kind, distance, side) => {
          assert.ok(Number.isFinite(distance) && distance >= 0 && side > 0)
          heard.push(kind)
        })
        if (i) assert.equal(heard.length, start, group)
      }
    }
    assert.deepEqual(heard, expected, group)
  }
})

test('Cactus, sandstone and loose rocks give one cue for each actual loss', () => {
  const world = new World(new Scene())
  world.refresh({ x:0, z:-1248 },0)
  const tile = world.at(0,-1248), objects = tile.objects
  world.tiles = new Map([['0,-13',tile]])
  tile.movers = []
  for (const type of ['cactus', 'mesa', 'rock']) {
    const o = objects.find(a => a.type === type)
    tile.objects = [o]
    const p = { age:0, x:o.x-5, z:o.z+9, y:o.y, air:0, yaw:0 }
    const heard = []
    for (const game of [125,125,185,185,260,260]) {
      Object.assign(p,{ game, v:pace(game).v })
      world.pressure.update(world,p,1/60,1,false,kind => heard.push(kind))
    }
    assert.ok(o.hit)
    assert.deepEqual(heard, type === 'mesa' ? ['rock','stone'] :
      type === 'cactus' ? ['shrub'] : [o.h < .8 ? 'gravel' : 'rock'])
  }
})
