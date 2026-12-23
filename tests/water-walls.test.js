import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { LIGHT, SPACE, pace } from '../src/rules.js'
import { World } from '../src/world.js'
import { WaterWalls } from '../src/water-walls.js'
import { shoreDistance } from '../src/terrain.js'

function setup(z = -900, game = LIGHT) {
  const p = { x: 0, z, v: pace(game).v, game, age: 0, yaw: 0, turn: 0, air: 0 }
  const world = new World(new Scene()), walls = new WaterWalls()
  world.refresh(p, 0)
  const step = (ds = 1.4, reduced = false, aspect = 16 / 9, foot = null) => {
    p.x += Math.sin(p.yaw) * ds
    p.z -= Math.cos(p.yaw) * ds
    walls.update(world, p, 1/60, ds, reduced, aspect, foot)
  }
  return { world, walls, p, step }
}

// Look up the base and orientation of a cross-section in the actual GPU buffers.
function row(walls, distance, side = 1) {
  const { shape, position, across, surge } = walls.mesh.geometry.attributes
  for (let i = 0; i < shape.count; i++) {
    if (shape.getY(i) === distance && shape.getZ(i) === side)
      return { x: walls.mesh.position.x + position.getX(i), z: walls.mesh.position.z + position.getZ(i),
        radius: surge.getX(i), pulse: surge.getZ(i), strength: position.getY(i), nx: across.getX(i), nz: across.getY(i) }
  }
  assert.fail('Missing water cross-section')
}

test('The split is gated by ground contact, the continuous shoreline and the two banks independently', () => {
  const { world, walls, p, step } = setup(-780)
  for (let i = 0; i < 20; i++) step(1)
  assert(!walls.mesh.visible)
  p.air = 2
  for (let i = 0; i < 13; i++) step(1)
  assert(!walls.mesh.visible)
  p.air = 0
  for (let i = 0; i < 16; i++) step(1)
  const shallow = row(walls, 0).strength
  assert(shallow > 0 && shallow < 1)
  assert(row(walls, -14).strength < shallow)
  assert.equal(row(walls, -16).strength, 0)
  for (let i = 0; i < 45; i++) step(1)
  assert.equal(row(walls, -1).strength, 1)
  assert.equal(row(walls, 0, -1).nx, -1)
  assert.equal(row(walls, 0).nx, 1)
  assert.equal(row(walls, 24).strength, 0)
  assert.equal(row(walls, -48).strength, 0)
  assert(shoreDistance(world.at(0, p.z).grid, 0, p.z) > 0)

  const along = setup(-820)
  along.p.x = -15
  along.p.yaw = Math.PI / 2
  for (let i = 0; i < 15; i++) along.step(1)
  assert(row(along.walls, 0, -1).strength > row(along.walls, 0, 1).strength)
  assert(along.walls.leftHeight > along.walls.rightHeight)
})

test('Turns retain old cross-sections, including fractional steps and a full history overwrite', () => {
  const { walls, step, p } = setup()
  for (let i = 0; i < 40; i++) step(1.75)
  const before = row(walls, -4)
  p.yaw = Math.PI / 2
  step(7.5)
  assert.deepEqual(row(walls, -11.5), before)
  assert(Math.abs(row(walls, 0).nz - 1) < 1e-6)
  assert(Math.abs(row(walls, 8).x - p.x - 8) < 1e-6)
  assert(walls.mesh.material[0].depthTest && !walls.mesh.material[1].depthWrite)
})

test('Height, narrow screens, reduced motion, freeze, collapse, restart and era changes', () => {
  const { walls, world, step, p } = setup()
  for (let i = 0; i < 20; i++) step(.7)
  const high = walls.u.height.value, wide = walls.u.span.value
  assert.equal(walls.leftHeight, high)
  assert(high > 10)
  step(2, true, .46)
  assert(walls.u.height.value < high * .3 && walls.u.span.value < wide)
  const version = walls.mesh.geometry.attributes.position.version
  walls.update(world, p, 0, 0)
  assert.equal(walls.mesh.geometry.attributes.position.version, version)
  for (let i = 0; i < 20; i++) step(0)
  assert(walls.mesh.visible && walls.u.power.value < .6)
  for (let i = 0; i < 30; i++) step(0)
  assert(!walls.mesh.visible && !walls.count)
  assert.equal(walls.leftHeight + walls.rightHeight, 0)
  for (let i = 0; i < 10; i++) step()
  assert(walls.mesh.visible)
  walls.reset()
  assert(!walls.mesh.visible && !walls.count && !walls.u.time.value)
  for (let i = 0; i < 10; i++) step()
  p.age = 6
  step()
  assert(!walls.mesh.visible && !walls.count)
})

test('The sea trails the feet until light speed, then splits without losing the path', () => {
  const { walls, step, p } = setup(-900, LIGHT - .01)
  for (let i = 0; i < 24; i++) step(2.5)
  assert(walls.mesh.visible)
  assert.equal(walls.mesh.material, walls.wake)
  assert.equal(walls.leftHeight + walls.rightHeight, 0)
  for (const d of [0, .5, 6, 15]) assert.equal(row(walls, d).strength, 0)
  assert(row(walls, -3).strength > 0 && row(walls, -3).radius > 0)
  const previous = row(walls, -3)
  p.game = LIGHT
  p.v = pace(LIGHT).v
  step(3)
  assert.equal(walls.mesh.material, walls.ocean)
  assert.equal(row(walls, -6).z, previous.z)
  assert(row(walls, 6).strength > 0)
  const initial = walls.leftHeight
  assert(initial > 0 && initial < 4)
  for (let i = 0; i < 14; i++) step(3)
  assert(walls.leftHeight > 10 && walls.rightHeight > 10)
  p.game = LIGHT - 1
  p.v = pace(p.game).v
  step(3)
  assert.equal(walls.leftHeight + walls.rightHeight, 0)
  assert.equal(row(walls, .5).strength, 0)
})

test('The wake builds from sonic speed and throws spray before the final acceleration', () => {
  const { walls, step, p } = setup(-900, 45)
  for (let i = 0; i < 20; i++) step()
  assert.equal(walls.u.drive.value, 0)
  for (const game of [120, 360, 660]) {
    const { drive, height } = walls.u
    const prev = drive.value
    p.game = game
    p.v = pace(game).v
    step(p.v/60)
    assert(drive.value > prev)
    assert.equal(row(walls, .5).strength, 0)
    if (game === 360) assert(height.value > 1.9 && walls.u.boost.value === 0)
    if (game === 660) assert(height.value > 3.4)
  }
  step(p.v/60, true)
  assert.equal(walls.u.drive.value, 0)
})

test('Faster wakes spread wider and last farther back, even past light speed inland', () => {
  function wake(z, game, reduced = false) {
    const { walls, step } = setup(z, game)
    for (let i = 0; i < 32; i++) step(1.5, reduced)
    assert.equal(walls.mesh.material, walls.wake)
    assert.equal(walls.leftHeight + walls.rightHeight, 0)
    assert.equal(row(walls, .5).strength, 0)
    const crest = row(walls, -3)
    return { height: crest.strength * walls.u.height.value, width: crest.radius,
      tail: row(walls, -33).strength }
  }
  const sea = wake(-900, 680), lake = wake(-2020, 680)
  assert.deepEqual(sea, lake)
  assert(wake(-1816, 680).height < lake.height)
  for (const z of [-1816, -2020]) {
    const stages = [75, 240, 390, 620, LIGHT, SPACE].map(game => wake(z, game))
    assert(stages.every(({height}, i) => height > (stages[i - 1]?.height ?? 0)))
    assert(stages[4].height > 1.8 * stages[2].height)
    assert(stages[4].width > stages[2].width && stages[5].width > stages[4].width)
    assert.equal(stages[2].tail, 0)
    assert(stages[4].tail > 0)
    const mild = wake(z, SPACE, true)
    assert(mild.height < stages[2].height * .3 && mild.width < stages[4].width)
  }
})

test('Inland waves start behind the shoes, retain alternating impulses and never lead a landing', () => {
  const { walls, step, p } = setup(-2020)
  for (let i = 0; i < 20; i++) step(.7)
  assert(walls.mesh.visible)
  const { position, surge } = walls.mesh.geometry.attributes
  assert(position.array.every(Number.isFinite) && surge.array.every(Number.isFinite))
  assert.equal(row(walls, .5).strength, 0)
  assert(row(walls, -1).strength > 0)
  assert(row(walls, -1).radius < row(walls, -4).radius)
  step(1, false, 1.5, 0)
  for (let i = 0; i < 9; i++) step(1)
  step(1, false, 1.5, 1)
  step(1)
  // Half a unit after each strike, between the interpolated path samples.
  assert(row(walls, -10.5).pulse > .9 && row(walls, -.5).pulse < -.9)
  p.air = 2
  for (let i = 0; i < 5; i++) step(1)
  assert.equal(row(walls, -2).strength, 0)
  assert(row(walls, -8).strength > 0)
})

test('Inland ripples spread and fade after stopping but do not move during a time freeze', () => {
  const { world, p, walls, step } = setup(-2020)
  for (let i = 0; i < 30; i++) step(1)
  const before = row(walls, -3)
  walls.update(world, p, 0, 0)
  assert.deepEqual(row(walls, -3), before)
  for (let i = 0; i < 14; i++) step(0)
  const after = row(walls, -3)
  assert(after.radius > before.radius && after.strength < before.strength)
  assert.equal(after.z, before.z)
  for (let i = 0; i < 30; i++) step(0)
  assert(!walls.count && !walls.mesh.visible)
})

test('The river crest narrows in portrait and reduced motion keeps its lower profile', () => {
  const { walls, step } = setup(-1816)
  for (let i = 0; i < 20; i++) step()
  const wide = row(walls, -3).radius
  const height = walls.u.height.value
  step(1.4, true, .5)
  assert(row(walls, -3).radius < .75 * wide)
  assert(walls.u.height.value < .3 * height)
})
