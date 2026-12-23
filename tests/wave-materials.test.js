import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PressureWave } from '../src/pressure.js'

const obstacle = (type, age = 0) => ({
  type, x: 14, y: 2, z: -20, w: 10, d: 8, h: 12, tile: { age }, color: 0x49546c,
})

test('Car and pole sparks follow the struck side through turns, with less light than a direct strike', () => {
  for (const side of [-1, 1]) for (const type of ['car', 'pole']) {
    const wave = new PressureWave(), { sparks } = wave.impacts
    const nx = .8 * side, nz = .6 * side
    wave.launch(obstacle(type), nx, nz, .6, -.8, 60, null, false)
    const { launch, tint } = sparks.mesh.geometry.attributes
    const n = sparks.next
    assert(n > 0)
    for (let i = 0; i < n; i++) {
      assert(launch.getX(i) * nx + launch.getZ(i) * nz > 0)
      assert(tint.getX(i) > 0 && tint.getX(i) < 1)
    }
    const pieces = wave.chips.filter(c => c.life > 0)
    assert(pieces.every(c => c.vx * nx + c.vz * nz > 0))
    assert.equal(pieces.some(c => c.type === 'shard'), type === 'car')
    sparks.burst(0, 0, 0, 0, -1, 60, 1, true, false)
    assert(sparks.next - n > n && tint.getX(n) === 1)
  }
})

test('A pressure break separates wood and leaves without metal sparks', () => {
  const wave = new PressureWave()
  wave.launch(obstacle('tree'), 1, 0, 0, -1, 60, { x: .12, z: 0 }, false)
  const pieces = wave.chips.filter(c => c.life > 0)
  assert(pieces.some(c => c.flutter && c.type === 'peak'))
  assert(pieces.some(c => !c.flutter && c.d > 4 * c.w))
  assert(!wave.impacts.sparks.mesh.visible)
})

test('Window shards only appear on the first break, even if a high-speed wave skips stages', () => {
  for (const first of [1, 2, 3]) {
    const wave = new PressureWave(), wall = obstacle('tower')
    for (let stage = first; stage <= 3; stage++) {
      const start = wave.chipIndex
      wave.breakTower(wall, stage, -1, 0, 0, -1, false)
      const pieces = wave.chips.slice(start, wave.chipIndex)
      assert.equal(pieces.some(c => c.type === 'shard'), stage === first)
      assert(pieces.every(c => c.vx < 0 && c.z > wall.z + wall.d / 2))
    }
    assert(wall.hit && wave.blockIndex > 0)
  }
  const wave = new PressureWave()
  wave.breakTower(obstacle('tower', 2), 3, 1, 0, 0, -1, false)
  assert(!wave.chips.some(c => c.type === 'shard'))
})

test('Dense bursts leave space for direct hits, recover over time and reset cleanly', () => {
  const wave = new PressureWave(), { sparks } = wave.impacts
  const launch = reduced => wave.launch(obstacle('car'), 1, 0, 0, -1, 60, null, reduced)
  for (let i = 0; i < 40; i++) launch(false)
  const used = sparks.next
  assert(used > 0 && used < sparks.mesh.geometry.attributes.birth.count)
  assert.equal(wave.bodyIndex, 40)
  launch(false)
  assert.equal(sparks.next, used)
  sparks.burst(0, 0, 0, 0, -1, 45, 1, true, false)
  assert(sparks.next > used)
  const total = sparks.next
  wave.impacts.update(.1)
  launch(false)
  assert(sparks.next > total)
  wave.reset()
  assert.equal(sparks.next, 0)
  launch(true)
  wave.breakTower(obstacle('tower'), 1, 1, 0, 0, -1, true)
  assert(!sparks.mesh.visible && wave.chipIndex > 0)
})
