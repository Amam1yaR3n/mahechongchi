// Run the game's movement, collision and pressure simulation without rendering.
// Usage: node scripts/playtest-density.mjs 12 0.15 [weave]
import { Scene } from 'three'
import { createTally, destructionKind } from '../src/destruction.js'
import { World } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { advanceJourney, pace, progressAt, timeRate } from '../src/rules.js'
import { terrainStride } from '../src/terrain.js'
import { speedKmh } from '../src/impact-speed.js'

const rate = Number(process.argv[2] ?? 12), heading = Number(process.argv[3] ?? 0)
const weave = process.argv[4] === 'weave'
if (![1,12,24].includes(rate) || !Number.isFinite(heading))
  throw Error('请使用倍率 1、12 或 24，并用弧度指定方向。')
const noop = () => {}
const silent = new Proxy({}, { get: () => noop })
const p = { ...progressAt(0), x: 0, z: 33, y: 0, yaw: 0, journey: 0, elapsed: 0, world: 0,
  v: pace(0).v, wall: null, fall: 0, peak: 0, air: 0, bump: 0, shake: 0, running: true }
let broken, seen, generated, regions, previous, distance, last, longestGap
const world = new World(new Scene(), o => {
  const key = destructionKind(o), before = broken.counts()[key]
  broken.record(o)
  if (before === broken.counts()[key]) return
  longestGap[key] = Math.max(longestGap[key] ?? 0, distance - (last[key] ?? 0))
  last[key] = distance
})
const { move, settle } = createMovement(p, world, silent, silent, silent, false)
const dt = 1/30
for (let age = 0; age < 7; age++) {
  broken = createTally(noop)
  seen = new Set()
  generated = createTally(noop)
  regions = {}
  previous = null
  let stuck = 0, frames = 0
  distance = 0
  last = {}
  longestGap = {}
  world.refresh(p, age)
  while (p.age === age) {
    // A 1x run at 1.98 radians spends over 21,000 frames steering
    // out of the ice front before resuming its course.
    if (++frames > 48000/rate + 1800) throw Error('blocked at ' + [p.x,p.z])
    // Start on the avenue, then steer toward the selected bearing.
    if (p.game > 100 || age || stuck) {
      const target = heading + (weave ? .68*Math.sin(p.elapsed*.63) : 0)
      p.yaw += stuck ? .075 : Math.max(-.045,Math.min(.045,Math.sin(target-p.yaw)))
    }
    if (previous !== world.at(p.x,p.z)) {
      previous = world.at(p.x,p.z)
      // Census every streamed tile once, before its objects can be destroyed.
      for (const [key, t] of world.tiles) {
        if (t.age !== age || seen.has(key)) continue
        seen.add(key)
        const region = regions[t.kind] ??= { tiles: 0, counts: createTally(noop), occupied: {} }
        region.tiles++
        const present = new Set()
        for (const field of ['objects','growth','movers','swimmers','giants','peaks','turbines','vents','bombs','columns','flock'])
          for (const o of t[field] ?? []) {
            generated.record(o)
            region.counts.record(o)
            present.add(destructionKind(o))
          }
        for (const kind of present) region.occupied[kind] = (region.occupied[kind] ?? 0) + 1
      }
    }
    p.world += dt * timeRate(p.game, true)
    world.moveTraffic(p, p.world)
    const dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw), kmh = speedKmh(p)
    let moved = 0, left = dt*p.v
    while (left > .00001) {
      const ds = terrainStride(p.x,p.z,dx,dz,Math.min(left,.9))
      if (!move(dx,dz,ds,kmh)) break
      p.blocked = false
      moved += ds
      left -= ds
    }
    stuck = p.blocked ? 10 : Math.max(0, stuck-1)
    if (moved) {
      distance += moved
      p.elapsed += moved/p.v
      p.journey = advanceJourney(p.journey,moved/p.v,rate)
      Object.assign(p,progressAt(p.journey))
      p.v = pace(p.game,p.age).v
    }
    if (p.blocked && p.air) settle(p.y-p.air,Math.max(0,dt-moved/p.v))
    if (p.age !== age) p.wall = null
    world.refresh(p,p.age)
    world.pressure.update(world,p,dt,moved,false,noop)
  }
  for (const region of Object.values(regions)) region.counts = region.counts.counts()
  // Include the approach to the first hit and the run after the last one.
  // A missing kind has a gap of one full era, even when it never spawned.
  for (const kind of Object.keys(generated.counts()))
    longestGap[kind] = Math.round(Math.max(longestGap[kind] ?? 0, distance - (last[kind] ?? 0)))
  console.log(JSON.stringify({ rate, heading, weave, age, distance: Math.round(distance), tiles: seen.size,
    destroyed: broken.counts(), generated: generated.counts(), longestGap, regions }))
}
