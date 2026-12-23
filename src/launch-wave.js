import { SIZE, MACH_KMH } from './rules.js'
import { speedKmh, waveFactor } from './impact-speed.js'
import { wildlife, launchAnimal } from './wildlife.js'
import { landAnimalDistance } from './animal-contact.js'
import { blastFlyer } from './pterosaur.js'
import { giantPose, launchGiant } from './giants/motion.js'
import { brace } from './people.js'
import { splitMesa, snapCactus } from './desert.js'
import { fellPlant } from './primeval.js'
import { breakShip, shipRigSounds } from './ship.js'
import { breakTurbine } from './turbine.js'
import { breakPeak, supportDistance } from './glacier.js'
import { rimDistance, breakRim, rimSound } from './crater-rim.js'
import { crystalDistance, breakCluster } from './crystal-cluster.js'
import { bubbleDistance, popBubble } from './magma-bubble.js'
import { plateDistance, breakPlate } from './lava-plate.js'
import { fountainDistance, bendFountain, breakFountain } from './lava-fountain.js'
import { breakIron, ironDistance, ironPlates } from './meteoric-iron.js'
import { blastColumn } from './basalt.js'
import { breakSmoker, smokerDistance } from './hydrothermal.js'
import { sweepArch, archDistance } from './lava-arch.js'
import { breakDome, domeDistance } from './lava-dome.js'
import { strikeStore, storeDistance, soundStore } from './granary.js'
import { frame as storeFrame } from './granary-model.js'
import { strikeLantern, lanternDistance, soundLantern } from './stone-lantern.js'
import { base as lanternBase } from './lantern-model.js'
import { strikeGate, gateDistance, soundGate } from './paifang.js'
import { hall } from './paifang-model.js'
import { strikeStall, stallDistance, soundStall } from './market-stall.js'
import { frame as stallFrame } from './market-model.js'
import { strikePile, pileDistance, soundPile } from './coal-pile.js'
import { bank } from './coal-pile-model.js'
import { strikeBarrel, barrelDistance } from './barrel.js'
import { strikeBoiler, boilerDistance } from './boiler.js'
import { damageWaterTower, towerDistance } from './water-tower.js'
import { strikeWagon } from './coal-wagon.js'
import { motorDistance } from './motorcar.js'
import { oxDistance, strikeOx } from './ox-cart.js'
import { breakCoach, coachDistance } from './horse-coach.js'
import { floeDistance, splitFloe } from './ice-floe.js'
import { icicleDistance, shedIce } from './icicle.js'
import { campDistance, fanFire, breakCamp } from './ice-camp.js'
import { scatterPumice, pumiceDistance } from './pumice.js'
import { breakSulfur } from './sulfur.js'
import { splitBomb } from './lava-bomb.js'
import { blastVent } from './volcanic.js'

// Distance to the nearest face, including the height of the terrain.
// A broad building can be reached long before its centre is in range.
function distance(o, p) {
  if (o.icicles && o.damage<2) return supportDistance(o,p)
  if (o.type === 'granary') return storeDistance(o,p)
  if (o.type === 'stoneLantern') return lanternDistance(o,p)
  if (o.type === 'paifang') return gateDistance(o,p)
  if (o.type === 'stall') return stallDistance(o,p)
  if (o.type === 'coalPile') return pileDistance(o,p)
  if (o.type === 'barrel') return barrelDistance(o,p)
  if (o.type === 'boiler') return boilerDistance(o,p)
  if (o.type === 'waterTower') return towerDistance(o,p)
  if (o.motor) return motorDistance(o,p)
  if (o.type === 'oxCart') return oxDistance(o,p)
  if (o.type === 'coach') return coachDistance(o,p)
  if (o.type === 'iceCamp') return campDistance(o,p)
  if (o.type === 'lavaPlate') return plateDistance(o,p)
  if (o.type === 'fountain') return fountainDistance(o,p)
  if (o.type === 'iron') return ironDistance(o,p)
  if (o.type === 'lavaDome') return domeDistance(o,p)
  if (o.type === 'lavaArch') return archDistance(o,p)
  if (o.type === 'smoker') return smokerDistance(o,p)
  const base = o.y || 0
  const dy = Math.max(0, base - p.y - 2, p.y - base - o.h)
  if (o.bounds) {
    const { min, max } = o.bounds
    return Math.hypot(Math.max(0, min.x-p.x, p.x-max.x), dy, Math.max(0, min.z-p.z, p.z-max.z))
  }
  return Math.hypot(Math.max(0, Math.abs(o.x-p.x) - o.w*.5), dy,
    Math.max(0, Math.abs(o.z-p.z) - (o.d ?? o.w)*.5))
}

const scenery = new Set(['tower', 'tree', 'pole', 'cactus', 'mesa', 'rock', 'sulfur', 'smoker', 'lavaArch', 'lavaDome', 'iron', 'fountain', 'lavaPlate', 'iceCamp', 'waterTower', 'boiler', 'coalPile', 'stall', 'paifang', 'stoneLantern', 'granary'])
const timber = [null, 'tiles', 'timber', 'timberCollapse']
const masonry = [null, 'glass', 'facade', 'collapse']

export class LaunchWave {
  constructor(world, p, foot, radius) {
    this.origin = { x: foot.x, y: p.y, z: foot.z, v: p.v, age: p.age, yaw: p.yaw, air: 0, radial: true }
    this.mach = speedKmh(p) / MACH_KMH
    this.radius = radius
    this.elapsed = 0
    this.targets = []
    this.movers = []
    // Collect owning tiles once. Fringe lists share references across borders.
    for (const tile of world.tiles.values()) {
      if (tile.age !== p.age || Math.max(Math.abs(tile.x-foot.x), Math.abs(tile.z-foot.z)) > radius + SIZE) continue
      for (const o of tile.bombs ?? []) if (o.u!==undefined && !o.hit) this.movers.push(o)
      for (const o of [tile.cluster,tile.crater,tile.icicles,tile.floe]) {
        if (!o || o.hit) continue
        for (const part of o.parts) {
          const range=o===tile.crater ? rimDistance(o,this.origin,part) :
            o===tile.floe ? floeDistance(part,this.origin) :
            o===tile.icicles ? icicleDistance(part,this.origin) : crystalDistance(part,this.origin)
          if (range<=radius) this.targets.push({o,kind:o.type,range,part})
        }
      }
      if (tile.barrel && !tile.barrel.hit) this.movers.push(tile.barrel)
      if (tile.bubble && !tile.bubble.hit) this.movers.push(tile.bubble)
      if (tile.pumice && !tile.pumice.hit) this.movers.push(tile.pumice)
      for (const o of tile.movers)
        if (!o.hit && (o.type === 'car' || o.type === 'coalWagon' || o.type === 'oxCart' || o.type === 'coach' || o.type === 'person' || wildlife(o))) this.movers.push(o)
      for (const o of tile.swimmers ?? []) if (!o.hit) this.movers.push(o)
      for (const o of tile.flock ?? []) this.movers.push(o)
      for (const o of tile.cover?.values() ?? []) this.add(o, 'cover')
      for (const o of tile.pebbles?.values() ?? []) {
        const [, x, y, z] = o.part
        if (!o.sunk) this.add(o, 'pebble', Math.hypot(x-foot.x, y-p.y, z-foot.z))
      }
      for (const o of tile.vegetation ?? tile.objects) {
        if (!o.halves && !scenery.has(o.type)) continue
        const rubble = o.type === 'tower' && !p.age && o.damage === 3 && !o.swept
        if (o.hit && !rubble && !(o.roof && o.damage !== 3)) continue
        this.add(o, rubble ? 'rubble' : o.type)
      }
      for (const group of [tile.turbines, tile.peaks, tile.columns, tile.vents])
        if (group) for (const o of group) if (!o.hit) this.add(o, o.type ?? 'vent')
    }
    for (const o of world.giants ?? []) if (!o.flight) this.movers.push(o)
    this.targets.sort((a, b) => b.range - a.range)
  }
  add(o, kind, range = distance(o, this.origin)) {
    if (range > this.radius) return
    if (kind === 'iron' && range >= .76 * this.radius) {
      for (const plate of ironPlates(o,this.origin))
        if (plate.range <= this.radius) this.targets.push({o,kind,...plate})
      return
    }
    this.targets.push({ o, kind, range })
  }
  advance(wave, world, listener, dt, reduced, onBreak) {
    const p = this.origin
    if (p.age !== listener.age) return false
    p.world = listener.world
    this.elapsed += dt
    const t = Math.min(1, this.elapsed / .24)
    const front = this.radius * t * (1.45 - .45*t)
    while (this.targets.length && this.targets.at(-1).range <= front) {
      const { o, kind, range, part } = this.targets.pop()
      this.strike(wave, world, listener, o, kind, range, reduced, onBreak, part)
    }
    // Movers keep travelling during the pulse, including falling meteors.
    for (let i = this.movers.length - 1; i >= 0; i--) {
      const o = this.movers[i]
      let range
      if (o.model) {
        const c = giantPose(o, wave.time, reduced).m.elements
        range = Math.max(0, Math.hypot(c[12]-p.x, c[13]-p.y, c[14]-p.z) - o.radius)
      } else if (o.type === 'horse' || o.type === 'giantDeer' || o.type === 'caveBear') {
        range=landAnimalDistance(o,p,front)
      } else if (o.type === 'magmaBubble') {
        range=bubbleDistance(o,p,wave.time,reduced)
      } else if (o.type === 'pumice') {
        range=pumiceDistance(o,p,wave.time,reduced)
      } else if (o.type === 'lavaBomb') {
        range = Math.max(0, Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z)-o.size*.6)
      } else if (o.type === 'pterosaur') {
        range = Math.hypot(Math.max(0, Math.hypot(o.x-p.x, o.z-p.z) - 7*o.size), o.y-p.y)
      } else range = distance(o, p)
      if (range > front) continue
      this.movers.splice(i, 1)
      this.strike(wave, world, listener, o, o.type, range, reduced, onBreak)
    }
    return t < 1 && (this.targets.length || this.movers.length)
  }
  strike(wave, world, listener, o, kind, range, reduced, onBreak, part) {
    const p = this.origin
    const x = (o.part?.[1] ?? o.x)-p.x, z = (o.part?.[3] ?? o.z)-p.z, length = Math.hypot(x, z)
    const nx = length ? x/length : Math.sin(p.yaw), nz = length ? z/length : -Math.cos(p.yaw)
    // Existing fracture emitters take an outward normal and a tangent.
    const dx = nz, dz = -nx
    const ratio = range / this.radius
    const force = 1 - .62 * ratio
    if (kind === 'cover') return world.treeWind.bend(o, nx, nz, 1.32 * force, reduced)
    if (kind === 'pebble') {
      const speed = force * (reduced ? 5 : 16) / (1 + o.part[5] * .73)
      return world.pebbles.impulse(world, o, nx*speed, nz*speed, speed*.63)
    }
    if (o.flight || o.restUntil > wave.time) return
    if (wildlife(o)) return launchAnimal(wave, world, o, p, nx, nz, false, reduced, this.mach / waveFactor, onBreak, listener)
    if (kind === 'pterosaur') return blastFlyer(o, wave, p, nx, nz, this.mach / waveFactor, reduced, onBreak)
    const stage = ratio < .76 ? 3 : ratio < .91 ? 2 : 1
    const previous = o.damage || 0
    const side = (o.x-listener.x)*Math.cos(listener.yaw) + (o.z-listener.z)*Math.sin(listener.yaw)
    const ear = Math.hypot(o.x-listener.x, o.z-listener.z)
    let cue = o.motor ? 'motorcar' : kind
    if (o.model) {
      if (o.rest > wave.time) return
      launchGiant(world, o, p, nx, nz, false, reduced, this.mach)
      onBreak?.(kind, ear, side)
      return
    }
    if (kind === 'rubble') {
      if (o.swept || stage !== 3) return
      wave.sweepRubble(o, nx, nz, reduced)
      cue = 'stone'
    } else if (kind === 'tower') {
      if (stage <= previous || (o.hit && (!o.roof || stage !== 3))) return
      const intactGlass = p.age !== 2 && !previous && !o.hit
      wave.breakTower(o, stage, nx, nz, dx, dz, reduced, p.v, range)
      if (intactGlass && stage > 1) onBreak?.('pane', ear, side)
      cue = (p.age === 2 ? timber : masonry)[stage]
    } else if (o.hit) return
    else if (kind === 'granary') {
      if (strikeStore(world,o,storeFrame,nx,nz,reduced)) soundStore(o,onBreak,ear,side)
      return
    }
    else if (kind === 'stoneLantern') {
      if (strikeLantern(world,o,lanternBase,nx,nz,reduced))
        soundLantern(o,onBreak,ear,side,o.bursts.length-1)
      return
    }
    else if (kind === 'paifang') {
      if (strikeGate(world,o,hall,nx,nz,reduced)) soundGate(o,onBreak,ear,side)
      return
    }
    else if (kind === 'stall') {
      if (strikeStall(world,o,stallFrame,nx,nz,reduced)) soundStall(o,onBreak,ear,side)
      return
    } else if (kind === 'coalPile') {
      if (strikePile(world,o,bank,nx,nz,reduced)) soundPile(o,onBreak,ear,side)
      return
    } else if (kind === 'barrel') {
      if (strikeBarrel(world,o,true,nx,nz,reduced)) onBreak?.('barrel',ear,side)
      return
    } else if (kind === 'boiler') {
      if (strikeBoiler(world,o,true,nx,nz,reduced)) onBreak?.('boiler',ear,side,1,undefined,o)
      return
    } else if (kind === 'waterTower') {
      if (damageWaterTower(world,o,'tank',nx,nz,reduced)) onBreak?.('waterTower',ear,side)
      return
    } else if (kind === 'coalWagon') {
      if (strikeWagon(wave,o,true,nx,nz,reduced)) onBreak?.('coalWagon',ear,side)
      return
    } else if (kind === 'oxCart') {
      if (strikeOx(wave,o,true,nx,nz,reduced)) onBreak?.('oxCart',ear,side)
      return
    } else if (kind === 'coach') {
      breakCoach(wave,o,nx,nz,reduced,listener,onBreak)
      return
    } else if (kind === 'person') {
      brace(wave, o, nx, nz, 100, range, this.radius, reduced)
      return
    } else if (o.halves) {
      const damage = kind === 'boat' && stage === 2 ? 3 : stage
      if (damage <= previous) return
      breakShip(wave, world, o, damage, p, nx, nz, dx, dz, reduced)
      shipRigSounds(kind, previous, damage, onBreak, ear, side)
      if (!o.hit) return
    } else if (kind === 'turbine') {
      if (stage <= previous) return
      breakTurbine(wave, world, o, stage, p, nx, nz, dx, dz, reduced)
      if (!previous) onBreak?.('blade', ear, side)
      if (previous < 2 && stage >= 2) onBreak?.('rotor', ear, side)
      if (!o.hit) return
    } else if (kind === 'iceberg') {
      if (stage <= previous) return
      breakPeak(wave, world, o, stage, p, dx, dz, 1, reduced, null, onBreak, listener)
      cue = ['','crack','cap','ice'][stage]
    } else if (kind === 'craterRim') {
      const u=part[1]-p.x,v=part[3]-p.z,d=Math.hypot(u,v)
      if (!breakRim(wave,o,d?u/d:nx,d?v/d:nz,reduced,false,part)) return
      rimSound(listener,onBreak,'rimBlock',part)
      cue=null
    } else if (kind === 'crystalCluster') {
      if (!breakCluster(wave,o,nx,nz,reduced,1,part,listener,onBreak)) return
      cue=null
    } else if (kind === 'magmaBubble') {
      if (!popBubble(wave,o,nx,nz,reduced,listener,onBreak)) return
      cue = null
    } else if (kind === 'lavaPlate') {
      if (!breakPlate(wave,o,nx,nz,reduced,stage===3,null,listener,onBreak)) return
      if (!listener.wall && world.at(listener.x,listener.z)?.plate===o)
        listener.air=Math.max(0,listener.y-world.height(listener.x,listener.z))
      cue = null
    } else if (kind === 'floe') {
      const u=part.centre.x-p.x,v=part.centre.z-p.z,d=Math.hypot(u,v)
      if (!splitFloe(wave,o,d?u/d:nx,d?v/d:nz,reduced,part,false,listener,onBreak)) return
      if (!listener.wall && world.at(listener.x,listener.z)?.floe===o)
        listener.air=Math.max(0,listener.y-world.height(listener.x,listener.z))
      cue=null
    } else if (kind === 'icicle') {
      const u=part[1]-p.x,v=part[3]-p.z,d=Math.hypot(u,v)
      if (!shedIce(wave,o,d?u/d:nx,d?v/d:nz,reduced,part,listener,onBreak)) return
      cue = null
    } else if (kind === 'iceCamp') {
      if (stage<2) fanFire(wave,o,nx,nz,reduced,listener,onBreak)
      if (!breakCamp(wave,o,nx,nz,reduced,stage>=2,null,listener,onBreak)) return
      cue = null
    } else if (kind === 'fountain') {
      if (stage===1) return bendFountain(wave,o,nx,nz,reduced,listener,onBreak)
      if (!breakFountain(wave,o,nx,nz,reduced,stage===3,null,listener,onBreak)) return
      cue = null
    } else if (kind === 'iron') {
      if (!breakIron(wave,o,nx,nz,reduced,!part,part,listener,onBreak)) return
      cue = null
    } else if (kind === 'basalt') {
      if (!blastColumn(wave, o, stage, nx, nz, dx, dz, reduced)) return
      cue = 'stone'
    } else if (kind === 'vent') {
      if (!blastVent(wave, world, o, stage, nx, nz, dx, dz, p.v, reduced)) return
      cue = 'stone'
    } else if (kind === 'pumice') {
      if (!scatterPumice(wave,world,o,listener,nx,nz,reduced,stage>=2,null,onBreak)) return
      cue = null
    } else if (kind === 'lavaDome') {
      if (!breakDome(wave,o,nx,nz,reduced,stage>=2,null,listener,onBreak)) return
      cue = null
    } else if (kind === 'lavaArch') {
      if (!sweepArch(wave,o,nx,nz,reduced,stage>=2,listener,onBreak)) return
      cue = null
    } else if (kind === 'smoker') {
      if (!breakSmoker(wave,world,o,stage>=2,nx,nz,reduced)) return
      cue = o.hit ? 'smoker' : 'smokerLip'
    } else if (kind === 'sulfur') {
      if (!breakSulfur(wave,o,nx,nz,reduced,stage>=2)) return
      cue = o.hit ? 'sulfur' : 'sulfurSide'
    } else if (kind === 'lavaBomb') {
      if (!splitBomb(wave,world,o,nx,nz,reduced)) return
      cue = 'lavaBomb'
    } else if (kind === 'rock') {
      wave.liftRock(world, o, p, nx, nz, dx, dz, reduced)
      cue = o.h < .8 ? 'gravel' : 'rock'
    } else if (kind === 'mesa') {
      if (stage !== 3 && o.uncapped) return
      splitMesa(world, o, p, dx, dz, 1, reduced, stage === 3)
      cue = stage === 3 ? 'stone' : 'rock'
    } else if (kind === 'cactus') {
      snapCactus(world, o, p, dx, dz, 1, reduced)
      cue = 'shrub'
    } else {
      const lean = world.treeWind.active.get(o)
      // Feed the carry into the radial impulse too, so cars behind fly back.
      const speed = force * (reduced ? 40 : 92)
      if (o.species) fellPlant(wave, o, nx, nz, nx, nz, speed, lean, reduced)
      else wave.launch(o, nx, nz, nx, nz, speed, lean, reduced)
      if (o.soft) cue = o.species === 'raft' ? null : 'shrub'
    }
    if (kind !== 'car') world.dirty = true
    if (cue) onBreak?.(cue, ear, side)
    if (o.tile && !o.soft && (o.type === 'tower' || o.type === 'tree' || kind === 'car' ||
      kind === 'pole' || o.halves || kind === 'turbine'))
      wave.impacts.hit(o, nx, nz, dx, dz, range, p.v, reduced)
  }
}
