import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SnowWave } from '../src/snow-wave.js'
import { pace } from '../src/rules.js'
import { shoreDistance } from '../src/terrain.js'
import { World } from '../src/world.js'
import { Scene } from 'three'

const snow = { at: () => ({ kind: 'plain', age: 3 }), height: () => 0 }
function run(game = 270, options = {}) {
  const { fps = 60, reduced = false, aspect = 1.78, world = snow, ...patch } = options
  const p = { x: 0, z: 0, air: 0, yaw: 0, age: 3, game, v: pace(game).v, ...patch }
  const wave = new SnowWave()
  const step = (distance = p.v/fps) => {
    p.x += Math.sin(p.yaw)*distance
    p.z -= Math.cos(p.yaw)*distance
    wave.update(world, p, 1/fps, distance, reduced, aspect)
  }
  for (let i = 0; i < fps/2; i++) step()
  return { p, wave, step }
}

function extent(wave) {
  const { position, profile } = wave.mesh.geometry.attributes
  let height = 0, width = 0
  for (let i = 0; i < position.count; i++) {
    if (profile.getY(i) <= 0) continue
    height = Math.max(height, position.getY(i))
    width = Math.max(width, Math.abs(position.getX(i)))
  }
  return { height, width }
}

test('Only grounded supersonic travel over snow feeds the two banks', () => {
  for (const patch of [{age: 0}, {age: 4}, {air: .5}, {wall: {}}, {blocked: true}])
    assert(!run(270, patch).wave.visible)
  assert(!run(119.99).wave.visible)
  assert(run(120).wave.visible)
  const world = new World(new Scene())
  for (const z of [-900,-1820,-2100]) {
    world.refresh({x: 0, z}, 3)
    assert(!run(200, {world, z: z+12}).wave.visible)
  }
})

test('Distance sampling preserves bank height across frame rates and caps the spray budget', () => {
  const heights = [20,30,60,120].map(fps => extent(run(360,{fps}).wave).height)
  assert(Math.max(...heights) - Math.min(...heights) < .08)
  const fast = run(720).wave
  assert(extent(fast).height > extent(run(155).wave).height)
  assert.equal(fast.count, fast.rows.length)
  const g = fast.spray.geometry
  assert.equal(g.instanceCount, g.attributes.birth.count)
  assert.equal(fast.mesh.geometry.drawRange.count, fast.mesh.geometry.index.count)
  const reduced = run(360, {reduced:true}).wave
  assert(reduced.mesh.visible && !reduced.spray.visible)
  assert(extent(reduced).height < heights[0]*.5)
  assert(extent(run(360,{aspect:.48}).wave).width < extent(run(360).wave).width)
})

test('Turning leaves the old front anchored and lifts the outside of the bend', () => {
  const {p,wave,step} = run()
  const old = wave.rows[0]
  const copy = {...old}
  p.turn = .9
  for (let i=0; i<12; i++) {
    p.yaw += .025
    step()
  }
  assert.deepEqual(old, copy)
  assert(wave.rows[0].dx > 0)
  const { position } = wave.mesh.geometry.attributes
  const stride = position.count / wave.rows.length
  const k = 12 * stride + 5
  assert(position.getY(k) > position.getY(k + stride/2))
  assert(wave.leftHeight > wave.rightHeight)
})

test('The frozen shoreline clips just the bank over water', () => {
  const world = new World(new Scene())
  world.refresh({x: 0, z: -1800}, 3)
  const {wave} = run(230, {world, z: -1778, x: 10})
  assert(wave.visible)
  const {position,profile} = wave.mesh.geometry.attributes
  let dry = 0, wet = 0
  const used = wave.count * position.count / wave.rows.length
  for (let i=0; i<used; i++) {
    const x = position.getX(i), z = position.getZ(i)
    if (shoreDistance(world.at(x,z).grid, x, z) > 0) {
      assert.equal(profile.getY(i), 0)
      wet++
    }
    if (profile.getY(i) > 0) {
      assert(x > 10)
      dry++
    }
  }
  assert(dry && wet)
  assert(wave.leftHeight < wave.rightHeight)
})

test('Stopping releases the snow, pause freezes it and a jump leaves a gap', () => {
  const {wave,p,step} = run()
  const count = wave.next, clock = wave.clock.value
  wave.update(snow,p,0,12)
  assert.equal(wave.clock.value,clock)
  for (let i=0; i<6; i++) step(0)
  assert(wave.visible && wave.next === count)
  p.air = 3
  for (let i=0; i<5; i++) step()
  assert.equal(wave.next,count)
  p.air = 0
  for (let i=0; i<6; i++) step()
  const gap = wave.rows.findIndex(row => !row.join)
  const {profile} = wave.mesh.geometry.attributes
  const stride = profile.count / wave.rows.length
  assert(gap > 0 && gap < wave.count-1)
  for (let k = gap*stride; k < (gap+2)*stride; k++) assert.equal(profile.getY(k),0)
  for (let i=0; i<36; i++) step(0)
  assert(!wave.visible)
  assert.equal(wave.leftHeight + wave.rightHeight, 0)
  step()
  p.age = 4
  step()
  assert(!wave.visible && !wave.count && !wave.next)
  assert.equal(wave.leftHeight + wave.rightHeight, 0)
})
