import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { Asphalt, asphaltAt } from '../src/asphalt.js'
import { makeRunner } from '../src/runner.js'
import { PressureWave } from '../src/pressure.js'

const tile = { age: 0, kind: 'city', x: 0, z: 0 }
const world = { at: () => tile }
const p = { x: 0, z: 18, v: 56, yaw: 0, age: 0 }
const shoe = { x: -.23, z: 18.2 }

test('Road damage requires a grounded push on a modern carriageway', () => {
  const road = new Asphalt({value: 0})
  for (const other of [{ age: 1 }, { kind: 'forest' }, { kind: 'sea' }]) {
    assert.equal(road.strike({ at: () => ({...tile, ...other}) }, p, shoe, 1), false)
  }
  for (const state of [{ air: .01 }, { wall: {} }, { age: 7 }, { x: 11 }])
    assert.equal(road.strike(world, {...p,...state}, shoe, 1), false)
  assert.equal(road.strike(world, p, {...shoe,x: -10}, 1), false)
  assert.equal(road.strike(world, p, shoe, .12), false)
  assert.equal(road.group.children.length, 0)
  assert(asphaltAt(world, 27, 3))
  assert(!asphaltAt(world, 27, 13))
})

test('The standing toe marks the ground before the runner strides away', () => {
  const runner = makeRunner(new Scene())
  runner.rig.position.set(p.x, 0, p.z)
  runner.animate(1/60, false, p.v, 0, 0, 153, {stopTime: .7})
  const point = runner.pushOffPoint(new Vector3())
  assert(Math.abs(point.y)<.002 && point.x<0 && point.z<p.z && point.z>p.z-.25)
  const {asphalt} = new PressureWave().impacts
  assert(asphalt.strike(world, p, point, .5, false, false))
  const patch = asphalt.group.children[0]
  runner.rig.position.z -= 15
  runner.animate(1/60, true, p.v, 0, 0, 153, {launch: .5, launchAge: 1/60}, false, 1.78, true)
  assert.equal(patch.position.z, point.z)
  assert.equal(patch.position.x, point.x)
})

test('Bounded meshes keep cracks off curbs, lift plates in both directions and simplify on low quality', () => {
  const {asphalt} = new PressureWave().impacts
  function inspect(x, yaw, reduced, low) {
    asphalt.reset()
    assert(asphalt.strike(world, {...p, x, yaw, v: 396}, {...shoe, x}, 1, reduced, low))
    const mesh = asphalt.group.children[0]
    mesh.updateMatrixWorld()
    const {position, piece, flight} = mesh.geometry.attributes
    const {count} = mesh.geometry.drawRange
    assert(count > 0 && count <= position.count && count%3 === 0)
    let left = 0, right = 0
    for (let i = 0; i < count; i++) {
      const v = new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
      assert(asphaltAt(world,v.x,v.z))
      assert(piece.getZ(i) >= 0 && piece.getZ(i) < .06)
      if (piece.getW(i) === 2) {
        assert(flight.getY(i) > 0)
        if (flight.getX(i)<0) left++
        else right++
      }
    }
    if (reduced) assert.equal(left+right,0)
    else if (!x) assert(left>0 && right>0)
    return count
  }
  assert(inspect(0,0,false,false)>inspect(0,0,false,true))
  assert(inspect(0,0,false,true)>inspect(0,0,true,true))
  for (const yaw of [.4, 1.5, 2.8, -1]) inspect(9.65,yaw,false,false)
})

test('Cracks expire on the world clock, reuse four slots and clear on a new era', () => {
  const pressure = new PressureWave()
  const {asphalt} = pressure.impacts
  for (let i=0; i<9; i++) {
    pressure.impacts.update(.57*i)
    asphalt.strike(world, p, shoe, .7, false, false)
    assert.equal(asphalt.age, 0)
  }
  assert.equal(asphalt.group.children.length, 4)
  pressure.impacts.update(7)
  assert(!asphalt.group.visible && asphalt.group.children.every(mesh => !mesh.visible))
  asphalt.strike(world, p, shoe, .7, false, false)
  pressure.reset(1)
  assert(!asphalt.group.visible && asphalt.next===0)
})

test('A restart extends the rear leg as the other knee rises, then rejoins the normal stride', () => {
  for (const fps of [30, 60, 120]) {
    let legs
    const runner = makeRunner(new Scene(), ({limbs}) => {
      legs = limbs
      return { update() {}, reset() {} }
    })
    const dt = 1/fps
    runner.animate(dt, false, p.v, 0, 0, 153, {stopTime:.7}, false, 1.78, true)
    const planted = runner.pushOffPoint(new Vector3())
    for (let i=1; i<=fps/30; i++)
      runner.animate(dt, true, p.v, 0, 0, 153, {launch:.5, launchAge:i*dt}, false, 1.78, true)
    const toe = runner.pushOffPoint(new Vector3())
    const knee = legs.map(l => l.calf.getWorldPosition(new Vector3()))
    const elbow = legs.map(l => l.elbow.getWorldPosition(new Vector3()))
    assert(toe.z > planted.z+.32 && toe.y > 0)
    assert(knee[1].y > knee[0].y+.18 && knee[1].z < knee[0].z)
    assert(elbow[0].z < elbow[1].z)
    const t = {launch:.25, launchAge:.18}
    runner.animate(dt, true, p.v, 0, 0, 153, t, false, 1.78, true)
    const pose = runner.pushOffPoint(new Vector3())
    runner.animate(0, true, p.v, 0, 0, 153, t, false, 1.78, false)
    assert(runner.pushOffPoint(new Vector3()).distanceTo(pose)<1e-6)
  }
})

test('Asphalt and grit fly behind the shoe while the spark source travels with the toe', () => {
  for (const dt of [1/120,1/60,1/30,.065]) {
    const impacts = new PressureWave().impacts
    const {asphalt, sparks} = impacts
    const origin = new Vector3(shoe.x,0,shoe.z)
    asphalt.strike(world,p,origin,.6,false,false)
    const g = asphalt.group.children[0].geometry
    const {piece,flight} = g.attributes
    for (let i=0; i<g.drawRange.count; i++) {
      if (piece.getW(i)===2) assert(flight.getZ(i)>0)
    }
    for (let t=dt; t<.2; t+=dt) {
      impacts.update(t)
      asphalt.follow({pushOffPoint(out) { return out.copy(origin).setZ(origin.z-p.v*t) }}, true)
    }
    const {birth,launch} = sparks.mesh.geometry.attributes
    assert.equal(sparks.next,44)
    for (let i=0; i<sparks.next; i++) {
      assert(Math.abs(birth.getZ(i)-(origin.z-p.v*birth.getW(i)))<.00001)
      assert(launch.getZ(i)>0)
    }
    assert.equal(asphalt.emitting,false)
  }
})

test('A light scrape follows the shoe without starting a road fracture or pressure front', () => {
  const impacts = new PressureWave().impacts
  const {asphalt, sparks} = impacts
  const origin = new Vector3(shoe.x,0,shoe.z)
  asphalt.scrape(origin, 0, .5, false)
  impacts.update(.04)
  asphalt.follow({pushOffPoint(out){ return out.copy(origin).setZ(origin.z-1) }}, true)
  assert(sparks.next > 1 && sparks.next < 22)
  assert(sparks.mesh.geometry.attributes.birth.getZ(sparks.next-1) < shoe.z)
  assert.equal(asphalt.group.children.length, 0)
  assert(asphalt.age > .44)
})

test('An interrupted or reduced-motion kick leaves no continuing spark emitter', () => {
  for (const reduced of [true,false]) {
    const {asphalt, sparks} = new PressureWave().impacts
    asphalt.strike(world,p,shoe,.7,reduced,false)
    asphalt.follow(null,reduced)
    asphalt.follow(null,true)
    assert.equal(sparks.next,0)
  }
})
