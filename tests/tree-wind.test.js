import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Scene, Vector3 } from 'three'
import { World } from '../src/world.js'

function grove() {
  const world = new World(new Scene())
  const tile = { x: 0, z: 0, i: 0, j: 0, props: [], objects: [], movers: [], kind: 'forest' }
  world.i = world.j = world.age = 0
  world.tiles.set('0,0', tile)
  function plant(x, z) {
    const tree = { type: 'tree', x, y: 0, z, tile, h: 6, parts: [
      ['box', x, 1.5, z, .3, 3, .3, 0x70473e],
      ['tree', x, 4, z, 3, 3, 3, 0x205445, .2, .13],
    ] }
    tile.objects.push(tree)
    return tree
  }
  const left = plant(-5, -6), right = plant(5, -6), outer = plant(21, -6), far = plant(40, -6)
  const p = { x: 0, z: 0, y: 0, yaw: 0, game: 240, v: 66, air: 0 }
  world.draw(p, 0)
  const step = (moved = 1.1, reduced = false) => world.draw(p, 0, 1/60, moved, reduced)
  return { world, p, left, right, outer, far, step }
}

function part(world, tree, index = 0) {
  const matrix = new Matrix4()
  world.ground.types[tree.parts[index][0]].getMatrixAt(tree.slots[index], matrix)
  return matrix
}
const tilt = (world, tree) => new Vector3().setFromMatrixColumn(part(world, tree), 1).normalize()

test('The pressure front opens from the centre, keeping roots planted and crowns on the trunk', () => {
  const { world, p, left, right, outer, far, step } = grove()
  const before = part(world, right, 1)
  p.z = 24
  for (let i = 0; i < 5; i++) step()
  assert(tilt(world, left).x < -.02)
  assert.equal(tilt(world, outer).x, 0)
  p.z = 0
  for (let i = 0; i < 20; i++) step()
  const axis = tilt(world, right)
  assert(axis.x > .85 && tilt(world, left).x < -.85)
  assert(tilt(world, outer).x > .1 && tilt(world, outer).x < axis.x)
  assert.equal(tilt(world, far).x, 0)
  const root = new Vector3(0, -.5, 0).applyMatrix4(part(world, right))
  assert(root.distanceTo(new Vector3(5, 0, -6)) < 1e-6)
  const crown = new Vector3().setFromMatrixPosition(part(world, right, 1))
  assert(crown.distanceTo(root.addScaledVector(axis, 4)) < 1e-6)
  assert.equal(world.ground.types.tree.instanceMatrix.updateRanges.length, 3)
  assert(!world.dirty && !right.hit)
  for (let i = 0; i < 125; i++) step(0)
  assert.equal(world.treeWind.active.size, 0)
  assert(part(world, right, 1).equals(before))
})

test('Speed, clearance and accessibility control the bend, and a new heading opens a new corridor', () => {
  const { world, p, right, step } = grove()
  p.game = 40
  step()
  p.game = 240
  step(0)
  p.blocked = true
  step()
  p.blocked = false
  p.air = 30
  step()
  assert.equal(world.treeWind.active.size, 0)
  p.air = 0
  p.yaw = Math.PI / 2
  for (let i = 0; i < 20; i++) step(1.1, true)
  const gentle = tilt(world, right)
  assert(gentle.z < -.1 && gentle.z > -.35 && Math.abs(gentle.x) < .1)
  for (let i = 0; i < 20; i++) step()
  assert(tilt(world, right).z < -.85)
  const frozen = part(world, right)
  world.draw(p, 0, 0, 0)
  assert(part(world, right).equals(frozen))
})

test('Fir bends survive a tile rebuild without overwriting trees after a collision, era change or restart', () => {
  const world = new World(new Scene())
  const p = { x: 0, z: -422, y: 6, yaw: 0, game: 240, v: 66, air: 0 }
  for (let i = 0; i < 18; i++) {
    p.z -= 1.1
    world.refresh(p, 0)
    world.draw(p, 0, 1/60, 1.1)
  }
  const firs = [...world.treeWind.active.keys()].filter(o => o.parts[0][0] === 'fir')
  assert(firs.length >= 4)
  const [hit, other] = firs
  assert(Math.abs(tilt(world, other).x) > .05)
  const original = part(world, other)
  hit.hit = true
  world.dirty = true
  world.draw(p, 0)
  assert(!world.treeWind.active.has(hit))
  assert(part(world, other).equals(original))
  world.refresh(p, 3)
  assert.equal(world.treeWind.active.size, 0)
  world.draw(p, 0, 1/60, 1.1)
  assert(world.treeWind.active.size > 0)
  world.tiles.clear()
  world.refresh(p, 0, true)
  assert.equal(world.treeWind.active.size, 0)
})
