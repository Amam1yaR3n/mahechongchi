import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { Effects } from '../src/effects.js'
import { drawPerson, outfits, walkPerson } from '../src/people.js'
import { elevation, shoreDistance } from '../src/terrain.js'

const people = tile => tile.movers.filter(o => o.type === 'person')
const origin = { x: 0, z: 0 }

function silhouette(o, near) {
  const parts = []
  const batch = { put: (...args) => parts.push(args) }
  drawPerson(batch, o, near)
  assert.equal(batch.transform, null)
  assert(parts.every(a => a.slice(1).every(Number.isFinite)))
  // Ignore colours and shadows, so a palette swap alone cannot distinguish a costume.
  return parts.slice(1).map(a => [a[0], ...a.slice(1,7), ...a.slice(8)])
}

test('Eight distinct outfits retain their silhouettes at both pedestrian draw distances', () => {
  const w = new World(new Scene())
  const close = new Set(), far = new Set()
  for (let age = 0; age <= 3; age++) {
    w.refresh(origin, age)
    const group = people(w.at(0,0))
    if (age < 3) assert.equal(group.length, 6)
    for (const variant of [0,1]) {
      const o = group.find(o => o.variant === variant)
      assert(outfits[age].includes(o.color))
      const profile = silhouette(o, true), distant = silhouette(o, false)
      assert(distant.length < profile.length)
      close.add(JSON.stringify(profile))
      far.add(JSON.stringify(distant))
      walkPerson(o, .7)
      assert.notDeepEqual(silhouette(o, true), profile)
    }
    w.draw(origin,0)
    assert(w.traffic.types.cloth.count > 0)
  }
  assert.equal(close.size, 8)
  assert.equal(far.size, 8)
  for (let age = 4; age <= 7; age++) {
    w.refresh(origin, age)
    w.draw(origin,0)
    assert.equal(w.traffic.types.cloth.count, 0)
    assert([...w.tiles.values()].every(tile => !people(tile).length))
  }
})

test('Ice-age groups share a safe walk on the snow, including sloped river banks', () => {
  const w = new World(new Scene())
  let slopes = 0
  for (const z of [0,-960,-1968,-12500]) {
    w.refresh({ x:0, z }, 3)
    for (const tile of w.tiles.values()) {
      const group = people(tile)
      if (!group.length) continue
      assert.notEqual(tile.kind, 'sea')
      assert([2,3].includes(group.length))
      for (let k = 0; k < 36; k++) {
        const time = k * .4
        for (const o of group) {
          walkPerson(o,time)
          assert.equal(o.y,elevation(tile.land,o.x,o.z))
          assert(shoreDistance(tile.grid,o.x,o.z) < 0)
          assert(Math.abs(o.z-o.origin) <= 2.00001)
          assert(Math.abs((o.z-o.origin)-(group[0].z-group[0].origin)) < 1e-7)
          assert(tile.objects.every(a => Math.hypot(a.x-o.x,a.z-o.z) > a.w*.8))
          assert(tile.landmarks.every(a => Math.hypot(a[1]-o.x,a[3]-o.z) > a[4]*.8))
          if (o.y > 1) slopes++
        }
      }
    }
  }
  assert(slopes > 0)
})

test('A struck walker keeps the original outfit and starts above the local terrain', () => {
  const w = new World(new Scene()), effects = new Effects(new Scene())
  w.refresh({ x:0, z:-12500 }, 3)
  const o = [...w.tiles.values()].flatMap(people).find(o => o.y > 1)
  const p = { ...origin, y:o.y, v:20, yaw:0, age:3 }
  walkPerson(o, .2)
  effects.smash(o,p,0,-1)
  const body = effects.pool[0]
  assert.equal(body.variant, o.variant)
  assert.equal(body.y, o.y + .95)
  effects.update(p,1/60,1,'plain',0)
  assert(effects.batch.types.cloth.count > 0)
  assert(effects.batch.types.taper.count > 0)
  assert.equal(effects.batch.transform, null)
  assert(!effects.batch.types.sandShadow)
})

test('A lateral gust raises the arms and leans the torso without sliding feet or removing a walker',()=>{
  for (const age of [0,1,2,3]){
    const world=new World(new Scene()),wave=world.pressure
    world.refresh(origin,age)
    const o=people(world.at(0,0))[0]
    walkPerson(o,.5)
    const p={x:o.x-6,z:o.z+12,y:o.y,air:0,age,game:180,v:58,yaw:0}
    const step=(dt,moved=0,reduced=false)=>wave.update(world,p,dt,moved,reduced)
    const pose=()=>{
      const points=[]
      const batch={put(type,x,y,z){if(type==='cloth')points.push([x,y,z,batch.transform.elements.slice()])}}
      drawPerson(batch,o,true)
      return points
    }
    const before=pose()
    step(.01,1)
    step(.15)
    assert(!o.hit && o.gust.nx>0)
    const peak=o.gust.angle
    const after=pose()
    assert.notDeepEqual(before[0],after[0])
    assert.deepEqual(before[2],after[2])
    assert.notDeepEqual(before[4],after[4])
    step(0)
    assert.equal(o.gust.angle,peak)
    step(1.3)
    assert.deepEqual(pose(),before)
    step(.01,1,true)
    step(.15,0,true)
    assert(o.gust.angle<peak)
    world.refresh(p,age+1)
    assert(!o.gust)
  }
})
