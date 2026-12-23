import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { Motion } from '../src/motion.js'
import { pace, MACH_KMH } from '../src/rules.js'
import { shipHit } from '../src/ship.js'
import { remnantHit } from '../src/tower-remains.js'

function site(age = 0, x = 0, z = 0) {
  const world = new World(new Scene()), wave = world.pressure
  const p = { x, z, age, world: 0, air: 0, yaw: 0, game: 360, v: pace(360).v }
  world.refresh(p, age)
  p.y = world.height(x, z)
  const events = []
  function launch(game = 364, reduced = false, foot = p) {
    const m = new Motion()
    m.stopTime = .3
    p.game = game
    p.v = pace(game, age).v
    const force = m.pushOff(p.v, reduced, -1, true)
    if (force) wave.pushOff(world, p, foot, m.restart.radius, force)
  }
  const step = (dt, reduced = false) => wave.update(world, p, dt, 0, reduced, kind => events.push(kind))
  const at = (x, z) => world.at(x, z).objects.find(o => o.x === x && o.z === z)
  return { world, wave, p, launch, step, events, at }
}

test('A restart at Mach 110 reaches the granary, while a slower departure leaves it standing',()=>{
  const {world,wave,launch,step}=site(2)
  const o=world.at(0,0).granary
  for(const mach of [109.999,110]){
    const game=gameAtMach(mach)
    launch(game)
    assert.equal(!!wave.blast,mach===110)
    step(.25)
    assert.equal(o.hit,mach===110)
  }
})

test('The planted front expands from the original toe across tile borders after release', () => {
  const { wave, p, launch, step, at, world } = site()
  const near = at(22.7, 22.7), far = at(22.7, 56.3)
  const foot = { x: 0, z: 0 }
  launch(363)
  assert.equal(wave.blast, null)
  launch(364, false, foot)
  foot.z = p.z = -58
  p.yaw = Math.PI
  step(.02)
  assert(!near.hit)
  step(.04)
  assert(near.hit && !far.hit && world.dirty)
  step(.2)
  assert.equal(wave.blast, null)
  assert.equal(far.damage, 3)
  assert.equal(at(22.7, 73.3).damage, 2)
  assert.equal(at(73.3, 56.3).damage, 1)
  assert(!at(73.3, 73.3).damage)
  assert(!at(22.7, 73.3).hit && !at(73.3, 56.3).hit)
  assert(!at(22.7, -118.7).hit)
  world.draw(p, 0)
  assert(world.ground.types.shattered.count > 0)
})

test('A wave throws traffic back, detaches trees, and sweeps existing rubble only once', () => {
  const { world, wave, p, launch, step, at, events } = site()
  const car = world.at(0, 0).movers.find(o => o.type === 'car' && o.z > 0)
  const tree = at(11.62, 17), wall = at(22.7, 22.7), ruin = at(-22.7, 22.7)
  Object.assign(ruin, { hit: true, roof: ruin.h - 7 })
  launch()
  step(.24)
  for (const o of [car, tree]) {
    const body = wave.bodies.find(b => b.o === o)
    assert(o.hit && body.vx * o.x > 0 && body.vz > 0 && body.vy > 0)
  }
  assert(ruin.damage === 3 && !remnantHit(ruin, { ...p, y: 8 }, -23, 23))
  assert(wall.hit && !wall.swept)
  const count = events.filter(e => e === 'collapse').length
  step(2)
  launch()
  step(.25)
  assert(wall.swept && wave.blocks.some(b => b.life > 0 && b.bounce))
  assert.equal(events.filter(e => e === 'collapse').length, count)
  const index = wave.blockIndex
  step(2)
  launch()
  step(.25)
  assert.equal(wave.blockIndex, index)
})

test('A long frame and reduced motion preserve the same damage, and retaining more speed expands it', () => {
  const run = (game, reduced, frames) => {
    const { launch, step, world } = site()
    launch(game, reduced)
    for (let i = 0; i < frames; i++) step(.25/frames, reduced)
    return [...world.tiles.values()].flatMap(t => t.objects.filter(o => o.type === 'tower').map(o => o.damage || 0))
  }
  const full = run(364, false, 16)
  assert.deepEqual(run(364, true, 1), full)
  const total = values => values.filter(v => v === 3).length
  const dense = total(run(510, false, 1))
  assert(total(full) < dense && dense < total(run(720, false, 1)))
})

test('Epoch changes cancel pending breaks and release all targets', () => {
  const { launch, step, wave, world, p, at } = site()
  launch()
  step(.01)
  assert(wave.blast)
  p.age = 1
  world.refresh(p, 1)
  step(.3)
  assert(!wave.blast && !at(22.7, 22.7).damage)
})

test('The same ground impulse splits boats and fells turbines on open water', () => {
  const { world, launch, step } = site(0, -50, -900)
  const boat = world.at(-76.72, -864).boat
  const turbine = world.turbines.find(o => Math.hypot(o.x+25.73, o.z+940.28)<1)
  assert(!boat.hit && !turbine.hit)
  launch()
  step(.25)
  assert(boat.hit && turbine.hit)
  assert(!shipHit(boat, { x: boat.x, y: 0, z: boat.z }, 0, -1))
})

test('Restart destruction uses the native terrain damage states in all earlier eras', () => {
  for (let age = 1; age <= 6; age++) {
    const { world, wave, p, launch, step } = site(age)
    const tile = world.at(0, 0)
    launch(720)
    step(.25)
    world.draw(p, 0)
    if (age < 3) assert(tile.objects.some(o => o.type === 'tower' && o.hit && o.damage === 3))
    if (age === 3) assert(world.peaks.some(o => o.hit))
    if (age === 4) assert(tile.vegetation.some(o => o.species && o.hit))
    if (age === 5) assert(world.vents.some(o => o.lost))
    if (age === 6) assert(world.columns.some(o => !o.top))
    assert(wave.fragments.every(c => !c.life || Number.isFinite(c.vx + c.vy + c.vz)))
  }
})

test('A released pulse reaches wildlife, airborne flocks and giants once, even behind the runner',()=>{
  for (const z of [-96,-960,-14688]) {
    const {world,wave,p,launch,step}=site(4,0,z)
    const tile=world.at(0,z)
    const animal=tile.swimmers?.[0]??tile.movers[0]
    const targets=[animal,...(tile.giants??[]),...(tile.flock??[])]
    const counts=new Map()
    wave.record=o=>counts.set(o,(counts.get(o)??0)+1)
    p.z=animal.z-15
    p.x=animal.x
    const origin={...p}
    launch()
    p.z-=100
    p.game=0
    step(0)
    assert(!animal.flight)
    step(.25)
    for (const o of targets) {
      const f=o.flight??o.gust
      assert(f && !f.direct && !f.overhead,o.type)
      assert.equal(counts.get(o),1,o.type)
      const dot=o.model ? (f.x-origin.x)*f.dx+(f.z-origin.z)*f.dz :
        (o.x-origin.x)*f.vx+(o.z-origin.z)*f.vz
      assert(dot>=0,o.type)
    }
    assert(!wave.blast)
    world.draw(p,0,1/60,0,false)
  }
})

test('A released pulse bends nearby ground cover and rolls loose stones without removing either',()=>{
  const {world,wave,p,launch,step}=site(0,0,-576)
  const tile=world.at(0,-576), plant=tile.cover.values().next().value, stone=tile.pebbles.values().next().value
  wave.record=o=>assert(o!==plant && o!==stone)
  launch()
  step(.25)
  assert(world.treeWind.active.has(plant))
  assert(world.pebbles.active.has(stone))
  assert(stone.vx*(stone.part[1]-p.x)+stone.vz*(stone.part[3]-p.z)>0)
  world.draw(p,0,1/60,0,false)
  assert(!plant.hit && !stone.hit)
})
