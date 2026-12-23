import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { sweep } from '../src/rules.js'

test('A moving car reaches across each end of the lane without leaving a parked collider', () => {
  const w = new World(new Scene())
  const p = { x: 4, z: 48.5 }
  w.refresh(p, 0)
  w.moveTraffic(p, 16.5)
  const a = w.at(7.33, 47).movers.find(o => o.type === 'car' && o.x === 7.33 && o.z === 47)
  const count = z => {
    const t = w.at(4, z)
    return [...t.movers, ...t.fringe].filter(o => a === o && !o.hit && sweep(4, z, 6, 0, o)).length
  }
  assert.equal(count(47.5), 1)
  assert.equal(count(48.5), 1)
  assert.equal(count(49.7), 0)
  w.moveTraffic(p, 18)
  assert.equal(count(48.5), 0)
  w.moveTraffic(p, 16)
  // Rewinding through the seam keeps the same car on the adjacent road.
  assert.equal(a.z, 49)
  assert.equal(a.tile, w.at(7.33, 49))
  assert.equal(count(47.5), 1)
  assert.equal(count(48.5), 1)
  assert.equal(count(-48.5), 0)
  w.moveTraffic(p, 16.5)
  assert.equal(a.z, 47)
  assert.equal(count(48.5), 1)
  a.hit = true
  assert.equal(count(48.5), 0)
  w.refresh(p, 1)
  assert(!w.at(4, 48.5).fringe.includes(a))
})

test('Traffic crosses connected streets and rounds the end of a road without jumping', () => {
  const w = new World(new Scene())
  const p = {x:0, z:-192}
  w.refresh(p,0)
  w.moveTraffic(p,0)
  const cars = [...w.tiles.values()].flatMap(tile=>tile.movers)
    .filter(o=>o.type==='car' && o.x>0 && o.x<8 && o.z<-90 && o.z>-288)
  assert.ok(cars.length>=8)
  const last = new Map(cars.map(o=>[o,{x:o.x,z:o.z}]))
  let cross = 0, bend = 0
  for(let frame=1;frame<=35*12;frame++) {
    w.moveTraffic(p,frame/12)
    for(const o of cars) {
      const before=last.get(o)
      if (before.tile && before.tile!==o.tile) cross++
      if (before.dir && before.dir!==o.dir) bend++
      assert.ok(Math.hypot(o.x-before.x,o.z-before.z)<=.501)
      assert.ok(o.tile.movers.includes(o))
      assert.ok(o.z>-336)
      last.set(o,{ x:o.x,z:o.z,tile:o.tile,dir:o.dir })
    }
  }
  assert.ok(cross && bend)
})

test('A destroyed car stays put when the other cars cross the street boundary', () => {
  const w = new World(new Scene()), p = {x:0,z:0}
  w.refresh(p,0)
  w.moveTraffic(p,16)
  const car = w.at(0,0).movers.find(o=>o.x===7.33 && o.z===-47)
  car.hit = true
  w.moveTraffic(p,16.5)
  assert.equal(car.z,-47)
  assert.ok(!w.at(0,-96).movers.some(o=>o.x===7.33 && Math.abs(o.z+49)<1))
})
