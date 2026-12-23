import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Scene, Vector3 } from 'three'
import { biome, SIZE } from '../src/rules.js'
import { elevation, makeTerrain, shoreDistance, surfaceKind } from '../src/terrain.js'
import { World, landName } from '../src/world.js'
import { Effects } from '../src/effects.js'

const center = { x: 0, z: -13 * SIZE }

test('The first crossing spans four sea tiles, wet sand and four dune tiles before woodland', () => {
  const w = new World(new Scene())
  w.refresh(center, 0)
  const at = z => surfaceKind(w.at(0, z), 0, z)
  for (let j = 9; j <= 12; j++) assert.equal(biome(0, -j), 'sea')
  assert.equal(at(-1186), 'sea')
  assert.equal(at(-1204), 'beach')
  assert.equal(landName[at(-1221)], '沙漠')
  for (let j = 13; j <= 16; j++) assert.equal(biome(0, -j), 'desert')
  assert.equal(biome(0, -17), 'forest')
  assert.ok(Array.from({length: 80}, (_, i) => biome(0, -20 - i)).includes('desert'))
})

test('Dune ridges match the running surface and connect to adjoining tiles on both axes', () => {
  const w = new World(new Scene())
  w.refresh(center, 0)
  w.draw(center, 0)
  const mesh = w.landscape.mesh
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const profile = []
  for (let z = -1221; z > -1480; z -= 7) {
    ray.ray.origin.set(1.25, 80, z)
    const h = w.height(1.25, z)
    assert.ok(Math.abs(ray.intersectObject(mesh)[0].point.y - h) < .0001)
    profile.push(h)
  }
  assert.ok(Math.max(...profile) - Math.min(...profile) > 10)
  for (const [i,j] of [[0,-13], [1,-14], [0,-16], [15,6], [0,-44]]) {
    const tile = makeTerrain(i,j)
    for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const next = makeTerrain(i+a, j+b)
      for (let k = -48; k <= 48; k += 2) {
        const x = i*SIZE + a*48 + b*k, z = j*SIZE + b*48 + a*k
        assert.ok(Math.abs(elevation(tile,x,z) - elevation(next,x,z)) < .0001)
      }
    }
  }
})

test('Sandstone and cacti stay on dry ground, reuse batches and respect destruction and eras', () => {
  const w = new World(new Scene())
  w.refresh(center, 0)
  w.draw(center, 0)
  const tile = w.at(center.x, center.z), grid = tile.grid
  const plants = w.ground.types.cactus
  const count = plants.count
  assert.ok(count && w.ground.types.mesa.count)
  for (const t of w.tiles.values()) if (t.kind === 'desert') {
    for (const o of t.objects) {
      assert.notEqual(o.type, 'tree')
      assert.ok(shoreDistance(t.grid, o.x, o.z) <= -14)
      assert.equal(o.y, elevation(t.land, o.x, o.z))
    }
  }
  const plant = tile.objects.find(o => o.type === 'cactus')
  plant.hit = w.dirty = true
  w.draw(center, 1)
  assert.equal(plants.count, count - 1)
  w.refresh(center, 1)
  assert.ok(w.at(center.x, center.z).objects.find(o => o.x === plant.x && o.z === plant.z).hit)
  for (const age of [3, 5, 6]) {
    w.refresh(center, age)
    w.draw(center, 2)
    assert.equal(w.at(center.x, center.z).grid, grid)
    assert.equal(plants.count, 0)
    assert.equal(w.ground.types.sandShadow.count, 0)
  }
})

test('Dry sand lifts below Mach 1, grows with speed and settles after the runner stops', () => {
  const w = new World(new Scene())
  const p = { ...center, age: 0, yaw: 0, air: 0, game: 60, v: 36 }
  w.refresh(p, 0)
  p.y = w.height(p.x, p.z)
  const pressure = w.pressure, dust = pressure.impacts.dust
  const g = dust.mesh.geometry
  const { birth, drift, sand, tint } = g.attributes
  const run = (reduced = false) => {
    pressure.reset()
    pressure.update(w, p, 1/30, 12, reduced)
    assert.ok(g.instanceCount > 0)
    let size = 0, height = 0, opacity = 0
    for (let i = 0; i < g.instanceCount; i++) {
      assert.equal(sand.getX(i), 1)
      assert.ok(birth.getX(i) * drift.getX(i) > 0)
      size = Math.max(size, drift.getW(i))
      height = Math.max(height, drift.getY(i))
      opacity = Math.max(opacity, tint.getW(i))
    }
    return { size, height, opacity, count: g.instanceCount }
  }
  const normal = run()
  assert.ok(pressure.grit.filter(c => c.life > 0).every(c => !c.bounce && !c.flutter))
  Object.assign(p, { game: 500, v: 100 })
  const fast = run()
  assert.ok(fast.height > normal.height && fast.size > normal.size)
  const reduced = run(true)
  assert.ok(reduced.count < fast.count && reduced.opacity < fast.opacity)
  pressure.update(w, p, 1.05, 0, true)
  assert.ok(dust.mesh.visible)
  pressure.update(w, p, .5, 0, true)
  assert.equal(g.instanceCount, 0)
})

test('The subsonic sand wake skips wet sand, ice and high flight', () => {
  const w = new World(new Scene())
  const p = { ...center, yaw: 0, game: 60, v: 36 }
  for (const [age, z, air] of [[0,-1204,0], [3,-1248,0], [0,-1248,5]]) {
    Object.assign(p, { age, z, air })
    w.refresh(p, age)
    p.y = w.height(p.x, z) + air
    w.pressure.update(w, p, 1/30, 10, false)
    assert.equal(w.pressure.impacts.dust.mesh.geometry.instanceCount, 0)
  }
})

test('Hard landings throw sand to both sides, with less spray in reduced motion', () => {
  const scene = new Scene(), w = new World(scene), fx = new Effects(scene)
  const p = { ...center, yaw: Math.PI / 2, age: 0, v: 90, running: true }
  w.refresh(p, 0)
  p.y = w.height(p.x, p.z)
  const dust = w.pressure.impacts.dust
  const g = dust.mesh.geometry
  fx.land(p, .2, w, false)
  assert.equal(g.instanceCount, 0)
  fx.land(p, .8, w, false)
  const count = g.instanceCount
  const { drift } = g.attributes
  assert.ok(drift.getZ(0) * drift.getZ(count - 1) < 0)
  dust.reset()
  fx.land(p, .8, w, true)
  assert.ok(g.instanceCount > 0 && g.instanceCount < count)
  fx.clear()
})

test('A sonic pass splits the cactus trunk and each curved arm once, clearing its shadow', () => {
  const w=new World(new Scene())
  w.refresh(center,0)
  const o=w.at(center.x,center.z).objects.find(a=>a.type==='cactus')
  const p={x:o.x-5,z:o.z+10,y:o.y,age:0,game:119,v:52,air:0,yaw:0}
  const pieces=()=>w.pressure.chips.filter(c=>c.type?.startsWith('cactus'))
  const step=()=>w.pressure.update(w,p,1/60,1,false)
  w.draw(p,0)
  const shadows=w.ground.types.sandShadow.count
  step()
  assert(!o.hit)
  p.game=125
  step()
  assert(o.hit)
  const n=pieces().length
  assert(n>=3 && n%3===0)
  assert(pieces().some(c=>c.type==='cactus0' && c.x===o.x && c.vx>0))
  step()
  assert.equal(pieces().length,n)
  w.draw(p,0)
  assert(w.ground.types.sandShadow.count<shadows && w.traffic.types.cactus1.count)
})

test('Sandstone sheds a single cap, keeps the exposed stump, then releases three remaining sections',()=>{
  for(const age of [0,3,6]){
    const w=new World(new Scene())
    w.refresh(center,age)
    const o=w.at(center.x,center.z).objects.find(a=>a.type==='mesa')
    const p={x:o.x+11,z:o.z+12,y:o.y,age,game:185,v:59,air:0,yaw:0}
    const step=()=>w.pressure.update(w,p,1/60,1,false)
    const height=o.h
    step()
    step()
    assert(o.uncapped && !o.hit)
    assert.equal(o.h,height*.85)
    w.draw(p,0)
    assert(w.ground.types.mesaStump.count && w.traffic.types.stratum0.count)
    const lids=w.pressure.blocks.filter(c=>c.type==='stratum0').length
    p.game=245
    step()
    assert(o.hit)
    assert.equal(w.pressure.blocks.filter(c=>c.type==='stratum0').length,lids)
    assert(w.pressure.blocks.some(c=>c.type==='stratum1'))
  }
})
