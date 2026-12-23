import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Matrix4, Vector3 } from 'three'
import { World } from '../src/world.js'
import { pace, tileAt } from '../src/rules.js'
import { contact } from '../src/contact.js'
import { turbineHit } from '../src/turbine.js'
import { createMovement } from '../src/movement.js'

function site(x = -25.73, z = -940.28) {
  const w = new World(new Scene())
  w.refresh({ x, z }, 0)
  const o = w.turbines.find(o => Math.hypot(o.x - x, o.z - z) < 1)
  assert(o)
  const p = { x: o.x - 6, z: o.z + 11, y: o.y, game: 90, v: pace(90).v, age: 0, yaw: 0, air: 0, world: 12 }
  const wave = w.pressure
  const pieces = () => wave.bodies.filter(b => b.o === o)
  function step(game, moved = 1, reduced = false, dt = 1 / 60) {
    Object.assign(p, { game, v: pace(game).v })
    wave.update(w, p, dt, moved, reduced)
  }
  return { w, p, o, wave, pieces, step }
}

test('Modern turbines own the original landmark parts and only the rotors update each frame', () => {
  const { w, p, o } = site()
  assert.equal(o.tile.scenery.length, 0)
  assert.equal(o.tile.landmarks.length, o.tile.turbines.length * 7)
  w.draw(p, p.world)
  assert.equal(w.traffic.types.blade.count, 3 * w.turbines.length)
  assert(!w.ground.types.blade)
  const version = w.ground.types.rock.instanceMatrix.version
  w.draw(p, p.world + 1)
  assert.equal(w.ground.types.rock.instanceMatrix.version, version)
  w.refresh(p, 1)
  w.draw(p, p.world)
  assert.equal(w.turbines.length, 0)
  assert.equal(w.traffic.types.blade.count, 0)
})

test('A moving blade can be struck across a tile edge, but the gap and a lost blade stay clear', () => {
  const { w, p, o } = site(-44, -1846.9)
  p.world = (Math.PI / 2 - o.blades[0][10]) / 0.84
  w.draw(p, p.world)
  const matrix = new Matrix4()
  w.traffic.types.blade.getMatrixAt(w.turbines.indexOf(o) * 3, matrix)
  const tip = new Vector3(0, 0.82, 0).applyMatrix4(matrix)
  assert.notEqual(tileAt(tip.x), o.tile.i)
  Object.assign(p, { x: tip.x, y: tip.y - 0.9, z: tip.z + 0.3 })
  const hit = () => turbineHit(w.turbines, p, 0, -0.6)
  assert.equal(hit()?.o, o)
  assert.equal(hit().part, 'blade')
  p.world += Math.PI / 3 / 0.84
  assert.equal(hit(), null)
  p.world -= Math.PI / 3 / 0.84
  o.damage = 1
  assert.equal(hit(), null)
})

test('Blocking leaves the foundation intact, a direct strike opens the path and pieces splash only once', () => {
  const { w, p, o, wave, pieces, step } = site()
  p.x = o.x
  p.z = o.z + 2.6
  const hit = () => turbineHit(w.turbines, p, 0, -0.8)
  assert.equal(hit().o, o)
  assert.equal(hit().axis, 'z')
  assert(contact(w, o, p, 0, -1, 'z', 0, false, false))
  assert(!o.hit && pieces().length === 0 && wave.impacts.sparks.mesh.visible)
  assert(contact(w, o, p, 0, -1, 'z', 0.3, true, false))
  assert.equal(hit(), null)
  assert.equal(o.damage, 3)
  assert.equal(pieces().length, 5)
  assert.equal(wave.splashes.length, 1)
  const blade = pieces()[0]
  step(90, 0, false, 0)
  assert.equal(blade.age, 0)
  for (let i = 0; i < 130; i++) step(90, 0)
  assert.equal(wave.splashes.length, 6)
  for (let i = 0; i < 180; i++) step(90, 0)
  assert(!pieces().length && !wave.splashes.length)
})

test('Direct strikes remove the actual spinning blades, leaving the tower intact until hit',()=>{
  const {w,p,o,pieces}=site()
  const sound=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,w,{hit(){}},sound,{},false)
  for (const i of [2,1]) {
    p.world=(Math.PI/2-o.blades[i][10])/.84
    const arm=o.span*.82
    Object.assign(p,{x:o.hub[1]-arm*Math.cos(o.yaw),y:o.hub[2]-.9,
      z:o.hub[3]+arm*Math.sin(o.yaw)+.3,air:o.h-.9,fall:0})
    assert.equal(turbineHit([o],p,0,-.6).blade,i)
    assert(move(0,-1,.6,990))
    assert(!o.hit && o.damage===1)
    assert.equal(pieces().at(-1).index,i)
    assert(!turbineHit([o],p,0,.6))
  }
  Object.assign(p,{x:o.x,z:o.z+2.6,y:o.y,air:0,fall:0,peak:0})
  assert(move(0,-1,.8,990))
  assert(o.hit)
  assert.deepEqual(pieces().map(a=>a.kind),['blade','blade','rotor','mast','mast','mast'])
})

test('The wave strips one blade, releases the pair, then breaks the mast without duplicating parts', () => {
  const { w, p, o, wave, pieces, step } = site()
  step(124)
  step(360, 0)
  p.blocked = true
  step(360)
  p.blocked = false
  p.y = o.y + o.h + 10
  step(360)
  p.y = o.y
  assert.equal(o.damage, 0)
  step(125)
  step(125)
  assert.equal(o.damage, 1)
  assert.deepEqual(
    pieces().map(b => b.kind),
    ['blade'],
  )
  step(190)
  assert.equal(o.damage, 2)
  assert(!o.hit)
  assert.deepEqual(
    pieces().map(b => b.kind),
    ['blade', 'rotor'],
  )
  assert(turbineHit([o], { ...p, x: o.x, z: o.z + 2.6 }, 0, -0.8))
  step(245)
  step(360)
  assert(o.hit)
  assert.equal(pieces().length, 5)
  w.refresh({ x: p.x + 96, z: p.z }, 0)
  w.refresh(p, 0)
  assert(w.turbines.includes(o) && o.hit)
  w.refresh(p, 1)
  assert(!pieces().length && !wave.splashes.length)
})

test('Sand impacts raise dust and motion reduction preserves damage while softening flight', () => {
  const run = reduced => {
    const { p, o, wave, step, pieces } = site(-21.7, -1314)
    step(360, 1, reduced)
    assert(o.hit && wave.impacts.dust.mesh.visible && !wave.splashes.length)
    const mast = pieces().filter(b => b.kind === 'mast')
    assert.equal(mast.length, 3)
    for (let i = 0; i < 9; i++) step(360, 0, reduced)
    assert(mast[0].angle > 0 && mast[0].angle === mast[2].angle)
    const separation = Math.hypot(mast[0].x - mast[1].x, mast[0].y - mast[1].y, mast[0].z - mast[1].z)
    assert(Math.abs(separation - o.h / 3) < 1e-6)
    for (let i = 0; i < 16; i++) step(360, 0, reduced)
    assert.notEqual(mast[0].angle, mast[2].angle)
    return { spin: mast[2].spin, count: wave.chipIndex }
  }
  const normal = run(false),
    reduced = run(true)
  assert(reduced.spin < normal.spin && reduced.count < normal.count)
})

test('A fast pass reports each released turbine part, then the actual contacts even after stopping', () => {
  for (const [x, z, landing] of [[-25.73, -940.28, 'turbineSplash'], [-21.7, -1314, 'turbineDrop']]) {
    const { p, o, wave, w } = site(x, z)
    const events = []
    const hear = (...args) => events.push(args)
    Object.assign(p, { game: 360, v: pace(360).v })
    w.giants = [] // Isolate the target from the whale in the same pressure front.
    // Keep neighbouring terrain loaded for pieces that cross tile edges.
    for (const tile of w.tiles.values()) {
      tile.turbines = tile === o.tile ? [o] : []
      tile.objects = tile.movers = tile.vegetation = []
    }
    wave.update(w, p, 1/60, 1, false, hear)
    assert.deepEqual(events.map(e => e[0]), ['blade', 'rotor', 'turbine'])
    wave.update(w, p, 1/60, 1, false, hear)
    assert.equal(events.length, 3)
    for (let i = 0; i < 200; i++) wave.update(w, p, 1/60, 0, false, hear)
    assert.equal(events.length, 8)
    for (const [kind, distance, lateral, weight] of events.slice(3)) {
      assert.equal(kind, landing)
      assert.ok(distance >= Math.abs(lateral))
      assert.ok(weight > 0 && weight <= 1)
    }
  }
})
