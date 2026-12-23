import { rimGeometry, fallRim, breakRim, rimSound, rimHeight } from './crater-rim.js'
import { landLiftMach, skidDuration, waveFactor, wakeMach, wakeStage } from './impact-speed.js'
import { passGiants } from './giants/motion.js'
import { snapAntenna } from './street.js'
import { brace, recover } from './people.js'
import { snapCactus, splitMesa } from './desert.js'
import { updateStores } from './granary-model.js'
import { blowStore, soundStore } from './granary.js'
import { updateLanterns } from './lantern-model.js'
import { blowLantern, soundLantern } from './stone-lantern.js'
import { updateGates } from './paifang-model.js'
import { blowGate, soundGate } from './paifang.js'
import { updateStalls } from './market-model.js'
import { blowStall, soundStall } from './market-stall.js'
import { blowPile, soundPile } from './coal-pile.js'
import { updatePiles } from './coal-pile-model.js'
import { updateOxCarts } from './ox-cart-model.js'
import { updateBarrels } from './barrel-model.js'
import { rollBarrel, strikeBarrel } from './barrel.js'
import { strikeBoiler, updateBoilers } from './boiler.js'
import { nearestLeg, damageWaterTower, updateWaterTowers } from './water-tower.js'
import { strikeWagon, updateLooseWagons } from './coal-wagon.js'
import { strikeOx } from './ox-cart.js'
import { breakCoach, updateLooseCoaches } from './horse-coach.js'
import { floatIce, passFloe, driftFloe, drawFloePiece } from './ice-floe.js'
import { icicleGeometry, fallIcicle, drawFallingIce, passIcicles } from './icicle.js'
import { passPeaks, fallIce, drawIce } from './glacier.js'
import { Matrix4, Vector3 } from 'three'
import { clamp, hash, MACH_KMH, pace, random, SIZE } from './rules.js'
import { smooth } from './motion.js'
import { ImpactWaves } from './impact-waves.js'
import { LaunchWave } from './launch-wave.js'
import { canLiftParticles, feedbackAt, sandSurge } from './surface.js'
import { breakTimber, drawTimber } from './timber.js'
import { breakFactory, drawFactory, drawChimney } from './factory.js'
import { drawRoot, fellPlant, shedFronds } from './primeval.js'
import { drawSplashes } from './sea-reptile.js'
import { updateFlocks } from './pterosaur.js'
import { wildlife, startle, hasWarningCall, animalSound, launchAnimal, updateAnimals } from './wildlife.js'
import { passShip, fallShip, drawShipPiece, shipRigSounds } from './ship.js'
import { passTurbines, fallTurbine, drawTurbinePiece } from './turbine.js'
import { updateBombs } from './lava-bomb.js'
import { erode } from './volcanic.js'
import { archGeometry } from './lava-arch.js'
import { domeGeometry } from './lava-dome.js'
import { fanFire, breakCamp, campLanding } from './ice-camp.js'
import { pumiceGeometry, skipPumice } from './pumice.js'
import { landRock } from './rock-hull.js'
import { breakCluster, crystalPiece, fallCrystal } from './crystal-cluster.js'
import { popBubble, bubbleShape, updateBubbleContacts } from './magma-bubble.js'
import { plateGeometry, drawSlab, fallSlab, breakPlate } from './lava-plate.js'
import { fountainGeometry, breakFountain, bendFountain } from './lava-fountain.js'
import { ironGeometry, breakIron, fallIron } from './meteoric-iron.js'
import { breakColumns, fallBlock, drawBlock } from './basalt.js'

const tipContact = .87
const GLASS = 1, FACADE = 2, COLLAPSE = 3
const timberSounds = [null, 'tiles', 'timber', 'timberCollapse']

// Use the actual contact point. A falling ice tip can be far from its pivot.
function landing(onBreak, p, kind, point, weight, bank, group) {
  if (!point || !onBreak) return
  const x = point.x - p.x, z = point.z - p.z
  const distance = Math.hypot(x, point.y - p.y, z)
  if (distance < 90) onBreak(kind, distance, x * Math.cos(p.yaw) + z * Math.sin(p.yaw), weight, bank, group)
}

// Follow the same pivot, rotation and gravity used by draw(). Test only
// the descending half of the trajectory, never the initial wheel contact.
function carLanding(world, p, b, onBreak) {
  const t = b.age, o = b.o
  if (b.landed || 30 * t < b.vy) return
  const x = o.x + b.nx * b.shift + t * b.vx
  const z = o.z + b.nz * b.shift + t * b.vz
  const angle = b.tilt + t * b.spin
  const height = (o.y || 0) + b.pivotHeight + b.drop + t * (b.vy - 15 * t)
  // Project the car's half width and half length onto the tipping direction.
  const c=Math.cos(o.yaw||0),s=Math.sin(o.yaw||0)
  const radius = o.motor ? (o.tipped?1.095:.985)*Math.abs(b.nx*c-b.nz*s)+1.98*Math.abs(b.nx*s+b.nz*c)
    : 1.025 * Math.abs(b.nx) + 2.225 * Math.abs(b.nz)
  const bottom = height - Math.abs(Math.sin(angle)) * radius - Math.abs(Math.cos(angle)) * b.pivotHeight
  const y = world.height(x, z)
  if (bottom > y) return
  b.landed = true
  const water = feedbackAt(world.at(x, z), x, z, p.age)?.liquid
  landing(onBreak, p, water ? 'boatEntry' : 'carDrop', { x, y, z }, .65 + .48 * clamp(b.vy / 14),
    o.motor && !water ? 'motorDrop' : undefined)
}

// The moving front uses the same display curve as the HUD. Its length is
// measured in scene units so a faster runner cannot outrun its effects.
export class PressureWave {
  constructor() {
    this.bodies = Array.from({ length: 320 }, () => ({}))
    this.grit = Array.from({ length: 320 }, () => ({}))
    this.activeStores = new Set()
    this.activeLanterns = new Set()
    this.activeGates = new Set()
    this.activeStalls = new Set()
    this.activePiles = new Set()
    this.activeOxCarts = new Set()
    this.activeBarrels = new Set()
    this.activeBoilers = new Set()
    this.activeTanks = new Set()
    this.looseWagons = new Set()
    this.looseCoaches = new Set()
    this.walkers = new Set()
    this.startled = new Set()
    this.horseSteps = new Map()
    this.animals = new Set()
    this.bubbleContacts = new Set()
    this.rocking = new Set()
    this.tipping = new Set()
    this.impacts = new ImpactWaves()
    this.reset()
  }
  reset(age = 0) {
    // Dense streets and groups of volcanoes can shed hundreds of pieces
    // at once. Keep large sections separate from the small debris.
    // A restart can reach both sides of several blocks in one quarter second.
    const dense = age <= 2 || age === 5 || age === 6
    const blocks = age === 1 || age === 2 ? 1536 : dense ? 768 : 192
    if (this.blocks?.length !== blocks) {
      this.chips = Array.from({ length: dense ? 1024 : 480 }, () => ({}))
      this.blocks = Array.from({ length: blocks }, () => ({}))
      this.fragments = this.chips.concat(this.blocks, this.grit)
    }
    for (const o of this.animals) {
      o.hit = false
      o.flight = null
    }
    this.animals.clear()
    for (const o of this.startled) o.alert=null
    this.startled.clear()
    this.horseSteps.clear()
    for (const o of this.walkers) o.gust=null
    this.activeStores.clear()
    this.activeLanterns.clear()
    this.activeGates.clear()
    this.activeStalls.clear()
    this.activePiles.clear()
    this.activeOxCarts.clear()
    this.activeBarrels.clear()
    this.activeBoilers.clear()
    this.activeTanks.clear()
    this.looseWagons.clear()
    this.looseCoaches.clear()
    this.walkers.clear()
    this.nextFlyover = 0
    this.splashes = []
    this.impacts.reset()
    this.blast = null
    for (const o of this.rocking) { o.roll = 0; o.recoil = null }
    this.bubbleContacts.clear()
    this.rocking.clear()
    this.tipping.clear()
    for (const item of this.bodies) item.o = null
    for (const item of this.fragments) item.life = 0
    this.bodyIndex = this.chipIndex = this.blockIndex = this.time = 0
    this.gritIndex = this.spacing = this.sandWake = this.iceFront = this.lavaFront = 0
  }
  pushOff(world, departure, planted, radius, force) {
    // The ground pulse still starts at the Mach 100 milestone. Only
    // transfer it to surrounding objects once the damage threshold is met.
    if (pace(departure.game, departure.age).kmh >= MACH_KMH * Math.round(100 * waveFactor))
      this.blast = new LaunchWave(world, departure, planted, radius * Math.min(1, .5 + force))
  }
  sweepRubble(o, nx, nz, reduced) {
    const r = random(o.x * 37, o.z * 41)
    rubble(o, (x, y, z, w, h, d, color, yaw, pitch) => {
      const push = (14 + 26*r()) * (reduced ? .45 : 1), drift = 12*r() - 6
      const slab = this.chip(x, y, z, nx*push - nz*drift, 4 + push*.46, nz*push + nx*drift,
        w, h, d, color, r, 0, 'box', true)
      slab.yaw = yaw
      slab.pitch = pitch
      slab.bounce = true
    })
    o.swept = true
  }
  update(world, p, dt, moved, reduced, onBreak) {
    if (!dt) return
    this.sandWake = this.iceFront = this.lavaFront = 0
    this.time += dt
    this.impacts.update(this.time)
    if(this.activeStores.size)updateStores(this,p,onBreak,landing)
    if(this.activeLanterns.size)updateLanterns(this,p,onBreak,landing)
    if(this.activeGates.size)updateGates(this,p,onBreak,landing)
    if(this.activeStalls.size)updateStalls(this,p,onBreak,landing)
    if(this.activePiles.size)updatePiles(this,p,onBreak,landing)
    if(this.activeBoilers.size)updateBoilers(this,p,onBreak,landing)
    if(this.activeTanks.size)updateWaterTowers(this,p,onBreak,landing)
    if(this.looseWagons.size)updateLooseWagons(this,p,onBreak,landing)
    if(this.looseCoaches.size)updateLooseCoaches(this,p,onBreak)
    if(p.age===1)for(const tile of world.tiles.values())
      if(tile.barrel)rollBarrel(tile.barrel,this.time)
    if(this.activeOxCarts.size)updateOxCarts(this,p,onBreak,landing)
    if(this.activeBarrels.size)updateBarrels(this,p,onBreak,landing)
    if(p.age===3)for(const tile of world.tiles.values())
      if(tile.floe)floatIce(tile.floe,p,this.time,dt,reduced,onBreak)
    while (this.splashes.length && this.time-this.splashes[0].time>2.5) this.splashes.shift()
    updateAnimals(this,world,dt,p,onBreak)
    recover(this)
    const kmh = pace(p.game, p.age).kmh
    const actualMach = kmh / MACH_KMH
    passGiants(world,p,moved,reduced,actualMach,onBreak)
    if (p.age===5) updateBombs(this,world,p,dt,moved,reduced,onBreak)
    // Pressure reactions use the higher cutoffs. Camera, sonic boom, dust and
    // water effects still follow the actual speedometer.
    const mach = actualMach / waveFactor * (1 + Number.EPSILON)
    if (p.age===4) {
      if (moved && !p.wall && !p.blocked) {
        const dx=Math.sin(p.yaw), dz=-Math.cos(p.yaw)
        for (const tile of world.tiles.values()) {
          for (const o of tile.swimmers ?? []) this.passSwimmer(world,o,p,dx,dz,mach,reduced,onBreak)
          for (const o of tile.movers)
            if (o.type==='beast') this.passSwimmer(world,o,p,dx,dz,mach,reduced,onBreak)
        }
      }
      updateFlocks(world,this,p,dt,moved,reduced,mach,onBreak)
    }
    for (const o of this.rocking) {
      if (o.recoil) {
        const t = this.time - o.recoil.start
        if (!o.hit && t < .42) {
          o.roll = o.recoil.tilt * Math.sin(t * 24) * Math.exp(-t * 8)
          continue
        }
        o.recoil = null
      }
      o.roll *= Math.exp(-dt * 12)
      if (o.hit || Math.abs(o.roll) < .001) {
        this.rocking.delete(o)
        o.roll = 0
      }
    }
    for (const car of this.tipping) {
      const s = car.skid
      if (s?.tip && this.time < s.start + tipContact * skidDuration) continue
      this.tipping.delete(car)
      if (!s?.tip) continue
      const travel = tipContact * (2 - tipContact)
      landing(onBreak, p, 'tipDrop', {
        x: car.x + s.x * travel, y: car.y || 0, z: car.z + s.z * travel,
      }, .93, car.motor ? 'motorSideDrop' : undefined)
    }
    for (const item of this.bodies) {
      if (!item.o) continue
      if ((item.age += dt) >= item.life) item.o = null
      else if (item.o.type === 'car' && onBreak) carLanding(world, p, item, onBreak)
      else if (item.o.type === 'floe') {
        const point=driftFloe(this,world,item,p,onBreak)
        landing(onBreak,p,'iceDrop',point,.83,'floeDrop')
      }
      else if (item.o.type === 'iceberg') {
        const point = fallIce(this, world, item)
        landing(onBreak, p, 'iceDrop', point, (.72 + .28 * item.power) * (item.i === 2 ? .84 : 1))
      }
      else if (item.o.halves) fallShip(this, world, item, p, onBreak)
      else if (item.o.type === 'turbine') fallTurbine(this,world,item,p,onBreak)
      else if (item.o.type === 'basalt') {
        const point = fallBlock(this, world, item)
        landing(onBreak, p, 'basaltDrop', point, .75 + .39 * clamp(item.h / 6))
      }
    }
    for (const item of this.fragments) if (item.life > 0) {
      let step = dt
      if (item.delay > 0) {
        if (!item.support || item.support.attached) step -= item.delay
        item.delay = Math.max(0,-step)
        if (!item.delay && icicleGeometry[item.type])
          landing(onBreak,p,item.type==='iceLedge'?'iceLedgeFree':'icicleSplit',item,1)
        if (!item.delay && rimGeometry[item.type] && onBreak)
          rimSound(p,onBreak,'rimSplit',[item.type,item.x,item.y,item.z,item.w])
        if (step <= 0) continue
      }
      item.life -= step
      item.x += item.vx * step
      item.z += item.vz * step
      const previousY = item.y
      item.y += (item.vy - .5 * item.gravity * step) * step
      item.vy -= item.gravity * step
      item.spin += item.turn * step
      if (item.flutter) {
        const sway = Math.sin(item.spin * 1.6) * step * 3
        item.x += sway
        item.z -= sway
        item.vy = Math.max(-3, item.vy)
      }
      // The detached tube continues underwater. Sound the descending
      // crossing of the sea surface, not its later removal below the waves.
      if (previousY >= 0 && item.y < 0 && (item.type === 'smokerBase' || item.type === 'smokerLip')) {
        const back = step * (-item.y / (previousY - item.y))
        landing(onBreak, p, 'smokerDrop', { x: item.x - item.vx * back, y: 0, z: item.z - item.vz * back },
          (item.type === 'smokerBase' ? .79 : .58) * clamp(item.w, .52, 1.2))
      }
      if (item.campDrop) {
        const point=campLanding(item)
        if (point) {
          const weight=item.campDrop==='campHideDrop'?.62:item.campDrop==='campBoneDrop'?.73:.84
          landing(onBreak,p,item.campDrop,point,weight*item.w*(.78+.22*clamp(-item.vy/13)))
          item.campDrop=null
        }
      }
      if (icicleGeometry[item.type]) {
        const point=fallIcicle(this,world,item,reduced)
        if(point && onBreak){
          const {x,z}=point
          const ice=feedbackAt(world.at(x,z),x,z,3)?.id==='ice'
          const weight=item.iceSize==='iceLedge'?.94:item.iceSize==='icicleLong'?.74:.46
          landing(onBreak,p,'iceDrop',point,weight,item.iceSize+(ice?'IceDrop':'SnowDrop'),
            item.iceFall?.full?item.iceFall:undefined)
        }
        continue
      }
      if (rimGeometry[item.type]) {
        const point=fallRim(this,world,item,reduced)
        if (point) {
          const height=rimHeight(item.type,item.w)
          const weight=(.62+.41*clamp(height/6))*(.65+.35*clamp(-item.vy/17))
          landing(onBreak,p,'rockDrop',point,weight,height>=4?'rimWallDrop':'rimBlockDrop')
        }
        continue
      }
      if (crystalPiece(item.type)) {
        const point=fallCrystal(this,world,item,reduced)
        if (point) {
          const mass=item.type==='crystalCrown'?.54:item.type==='crystalHeart'?.65:.59
          const weight=mass*clamp(item.w/1.8,.68,1.23)*(.72+.28*clamp(-item.vy/18))
          landing(onBreak,p,item.type+'Drop',point,weight)
        }
        continue
      }
      if (plateGeometry[item.type]) {
        const point=fallSlab(this,world,item,reduced)
        if (point) {
          const centre=item.type==='crustSlab0'
          const weight=(centre?.85:.64)*item.w*(.65+.35*clamp(-item.vy/16))
          landing(onBreak,p,'rockDrop',point,weight,centre?'plateCentreDrop':'plateCornerDrop')
        }
        continue
      }
      if (ironGeometry[item.type]) {
        const first=item.bounce,speed=-item.vy
        const point=fallIron(this,world,item,reduced)
        if (point) {
          const bank=!first?'ironSettleDrop':point.loose?'ironPlateDrop':'ironHeavyDrop'
          const weight=(!first?.53:point.loose?.67:.9)*clamp(item.w,.8,1.16)*(.7+.3*clamp(speed/16))
          landing(onBreak,p,'basaltDrop',point,weight,bank)
        }
        continue
      }
      if (pumiceGeometry[item.type]) {
        // Match both foam rings to the moving sea, never to the launch time.
        const first = item.bounce, speed = -item.vy
        const y = skipPumice(this,world,item,p,reduced)
        if (y != null) {
          const weight = (first ? .85 : .56) * (.66 + .34 * clamp(speed / 9)) * clamp(item.w, .62, 1.16)
          landing(onBreak,p,first ? 'pumiceSkipDrop' : 'pumiceSinkDrop',
            {x:item.x,y,z:item.z},weight)
        }
        continue
      }
      if (item.rolling || item.type==='meltBead' || fountainGeometry[item.type]) item.floor=world.height(item.x,item.z)
      if (item.y < item.floor && (!item.rolling || item.vy<0)) {
        if (item.fountainDrop && item.vy<0) {
          const weight=(.26+.24*clamp(item.w/.43))*(.64+.36*clamp(-item.vy/16))
          landing(onBreak,p,'fountainBeadDrop',{x:item.x,y:item.floor,z:item.z},weight)
        }
        if (item.type==='sulfurRoot' || item.type==='sulfurTip') {
          if (item.vy<0 && onBreak) {
            const ground=feedbackAt(world.at(item.x,item.z),item.x,item.z,p.age)
            const weight=(item.type==='sulfurRoot'?.48:.31)*clamp(-item.vy/9,.45,1)
            landing(onBreak,p,ground?.liquid?'waterDrop':'sulfurDrop',
              {x:item.x,y:item.floor,z:item.z},weight)
          }
          item.life=0
          continue
        }
        if (archGeometry[item.type] || domeGeometry[item.type] || fountainGeometry[item.type]) {
          if (item.vy>=0) continue
          const point=landRock(this,world,item,reduced)
          // Keep the shared rock landing event, selecting takes by the piece that fell.
          if (archGeometry[item.type]) {
            const weight = (.52 + .4 * clamp(-item.vy / 23)) * item.w
            landing(onBreak,p,'rockDrop',point,weight,'archDrop')
          } else if (domeGeometry[item.type]) {
            const lid = item.type === 'domeLid'
            const size = lid ? .84 : item.type.startsWith('domeLobe') ? .48 : .65
            const weight = size * item.w * (.67 + .33 * clamp(-item.vy / 17))
            landing(onBreak,p,'rockDrop',point,weight,lid ? 'domeLidDrop' : 'domeDrop')
          } else {
            const weight = .79 * item.w * (.67 + .33 * clamp(-item.vy / 17))
            landing(onBreak,p,'rockDrop',point,weight,'fountainBankDrop')
          }
          item.life=0
          continue
        }
        if (item.bounce && item.vy < -2) {
          const shell = item.type === 'bombCrust'
          if ((item.rolling || shell) && onBreak) {
            const ground = feedbackAt(world.at(item.x, item.z), item.x, item.z, p.age)
            const soft = ground?.loose || ground?.leaves || ground?.id === 'wetSand' || ground?.id === 'earth'
            const kind = ground?.liquid ? 'waterDrop' : soft ? 'soilDrop' : 'rockDrop'
            const weight = .46 + .33 * clamp(item.h / 1.4) + .26 * clamp(-item.vy / 18)
            landing(onBreak, p, kind, { x: item.x, y: item.floor, z: item.z }, shell ? .35 * weight : weight)
          }
          if(item.type==='floeShard'){
            landing(onBreak,p,'iceDrop',{x:item.x,y:0,z:item.z},item.floeCore?.66:.38,
              item.floeCore?'floeCoreDrop':'floeShardDrop')
            item.yaw+=item.spin
            item.turn=item.spin=0
            item.y=item.floor
          }else item.y = item.floor + item.h * .5
          item.vy *= -.36
          item.vx *= .63
          item.vz *= .63
          item.bounce = false
        } else item.life = 0
      }
    }
    // A released wave keeps travelling even if the runner stops again.
    if (this.blast && !this.blast.advance(this, world, p, dt, reduced, onBreak)) this.blast = null
    this.passScenery(world,p,moved,reduced,onBreak,kmh,actualMach,mach)
    // A passing front can tear a flexing film in the frame it would rebound.
    if (this.bubbleContacts.size) updateBubbleContacts(this,p,reduced,onBreak)
  }
  passScenery(world,p,moved,reduced,onBreak,kmh,actualMach,mach) {
    if (!moved || p.blocked || p.wall || p.age === 7) {
      this.spacing = 0
      return
    }
    const dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw)
    const ground = p.air < 2 && feedbackAt(world.at(p.x, p.z), p.x, p.z, p.age)
    if (canLiftParticles(ground, kmh))
      this.sweepGround(world, p, moved, dx, dz, reduced, ground)
    else this.spacing = 0
    if (p.game < 66) return
    const width = 9 + 10 * smooth(1, 3, mach) + 7 * smooth(3, 10, mach) +
      12 * smooth(240, 360, p.game) + 12 * smooth(360, 720, p.game)
    const lead = Math.min(78, .62 * p.v + 6)
    const animalLead = !reduced && mach >= 10 && (p.age === 3 || p.age === 4) ? Math.min(26, p.v*.26) : 0
    const radius = SIZE / 2 + Math.hypot(lead + (p.age >= 5 ? 53 : Math.max(12,animalLead)), width + 10) + 13
    for (const tile of world.tiles.values()) {
      if (Math.abs(tile.x - p.x) > radius || Math.abs(tile.z - p.z) > radius) continue
      if (tile.floe) passFloe(this,tile.floe,p,dx,dz,width,lead,wakeStage(wakeMach.floe,actualMach),moved,reduced,onBreak)
      if (tile.icicles) passIcicles(this,world,tile.icicles,p,dx,dz,width,lead,wakeStage(wakeMach.icicle,actualMach),moved,reduced,onBreak)
      if (tile.peaks) passPeaks(this,world,tile,p,dx,dz,width,lead,mach,moved,reduced,onBreak)
      if (tile.turbines) passTurbines(this,world,tile,p,dx,dz,mach,width,lead,moved,reduced,onBreak)
      if (tile.columns) {
        if (breakColumns(this,tile,p,dx,dz,width,lead,mach,moved,reduced,onBreak)) world.dirty = true
      }
      if (tile.vents) {
        if (mach >= 1 && erode(this,world,tile,p,dx,dz,width,lead,actualMach,moved,reduced,onBreak)) world.dirty = true
        continue
      }
      for (const group of [tile.movers, tile.vegetation ?? tile.objects]) for (const o of group) {
        // Swimmers and floating or hanging ice already use their own contact surfaces.
        if (o.type==='beast' || o.type==='floe' || o.type==='icicle') continue
        const car = o.type === 'car', tower = o.type === 'tower', tree = o.type === 'tree'
        if (o.hit && !(tower && o.roof && o.damage !== COLLAPSE && (mach >= 100 || o.antenna))) continue
        const animal = wildlife(o)
        const limits = o.motor ? wakeMach.motorcar : wakeMach[o.type]
        const level = limits ? wakeStage(limits,actualMach) : 0
        if (limits && !level && !car) continue
        if (animal && ((!limits && mach<1) || p.air>o.h+2 || this.time<o.restUntil)) continue
        const timber = tower && tile.age === 2, factory = tower && tile.age === 1
        const intactGlass = tower && !timber && !o.hit && !o.damage
        const ox = o.type === 'oxCart', coach = o.type === 'coach', wagon = o.type === 'coalWagon'
        const walker = o.type === 'person'
        const rock = o.type === 'rock'
        const rim = o.type === 'craterRim'
        const crystal = o.type === 'crystalCluster'
        const bubble = o.type === 'magmaBubble'
        const plate = o.type === 'lavaPlate'
        const store = o.type === 'granary'
        const lantern = o.type === 'stoneLantern'
        const gate = o.type === 'paifang'
        const stall = o.type === 'stall', pile = o.type === 'coalPile'
        const boiler = o.type === 'boiler', barrel = o.type === 'barrel'
        const camp = o.type === 'iceCamp', cistern = o.type === 'waterTower'
        const fountain = o.type === 'fountain'
        const iron = o.type === 'iron'
        const mesa = o.type === 'mesa'
        const cactus = o.type === 'cactus'
        const ship = o.halves
        if (!limits && !animal && !car && (mach < (walker || rock || cactus || timber || ship || o.species ? 1 : factory ? 2 : 3) ||
            !(walker || rock || mesa || cactus || tower || tree || ship || o.type === 'pole'))) continue
        const reach = animal ? width + 5 : store || timber || o.species ? width + 10 : stall || pile || barrel || boiler || cistern || factory || ship ? width + 6 : width
        const x = o.x - p.x, z = o.z - p.z
        const ahead = x * dx + z * dz, lateral = z * dx - x * dz
        // Project both half-extents onto the local axes. The street-facing
        // wall, rather than the tower's centre, is reached first.
        const side = Math.sign(lateral) || 1
        const gap = Math.max(0, Math.abs(lateral) - .5 * (Math.abs(dz) * o.w + Math.abs(dx) * o.d))
        const half = .5 * (Math.abs(dx) * o.w + Math.abs(dz) * o.d)
        if (ahead < -half - moved || gap > reach) continue
        const vertical = Math.max(0, p.y - (o.y || 0) - o.h, (o.y || 0) - p.y - 3)
        const distance = Math.hypot(gap, 1.6 * vertical)
        const front = lead + (animal ? animalLead : timber || factory || ship ? 12 : 0) - (ahead - half) - .61 * distance
        if (distance > reach || front < 0 || vertical > (tower ? 9 : 6)) continue
        const nx = -dz * side, nz = dx * side
        if (o.antenna && front>lead*.07 && Math.abs(p.y-o.h)<9) {
          snapAntenna(world,o,p,nx,nz,dx,dz,reduced)
          if (!o.antenna) onBreak?.('pole', Math.hypot(distance, Math.max(0, ahead-half)), lateral)
        }
        if (store) {
          if(front>lead*.26 && blowStore(world,o,level,nx,nz,reduced))
            soundStore(o,onBreak,Math.hypot(distance,Math.max(0,ahead-half)),lateral)
          continue
        }
        if (lantern) {
          if(front>lead*.26){
            // The first gust can put out the flame without breaking stone.
            const first=o.bursts?.length??0
            blowLantern(world,o,level,nx,nz,reduced)
            if(o.bursts?.length>first)
              soundLantern(o,onBreak,Math.hypot(distance,Math.max(0,ahead-half)),lateral,first)
          }
          continue
        }
        if (gate) {
          if(front>lead*.26 && blowGate(world,o,p,level,nx,nz,reduced))
            soundGate(o,onBreak,Math.hypot(distance,Math.max(0,ahead-half)),lateral,null,-dz)
          continue
        }
        if (stall) {
          if(front>lead*.26 && blowStall(world,o,p,level,nx,nz,reduced))
            soundStall(o,onBreak,Math.hypot(distance,Math.max(0,ahead-half)),lateral)
          continue
        }
        if (pile) {
          if(front>lead*.28 && blowPile(world,o,p,level,nx,nz,reduced))
            soundPile(o,onBreak,Math.hypot(distance,Math.max(0,ahead-half)),lateral)
          continue
        }
        if (barrel) {
          if(front>lead*.27 && strikeBarrel(world,o,level>=2,nx,nz,reduced))
            onBreak?.(level>=2?'barrel':'barrelGust',Math.hypot(distance,Math.max(0,ahead-half)),lateral)
          continue
        }
        if (boiler) {
          const eject=level>=2
          if(front>lead*.31 && strikeBoiler(world,o,eject,nx,nz,reduced))
            onBreak?.(eject?'boiler':'boilerVentWave',Math.hypot(distance,Math.max(0,ahead-half)),lateral,1,undefined,o)
          continue
        }
        if (cistern) {
          if(front>lead*.26){
            const part=level>=3?'tank':level>=2?nearestLeg(o,p):'pipe'
            if(typeof part==='number' && o.broken)continue
            if(damageWaterTower(world,o,part,nx,nz,reduced))
              onBreak?.(o.hit?'waterTower':part==='pipe'?'tankVent':'tankFold',Math.hypot(distance,Math.max(0,ahead-half)),lateral)
          }
          continue
        }
        if (wagon) {
          const derail=level>=2
          if (front>lead*.31 && strikeWagon(this,o,derail,nx,nz,reduced))
            onBreak?.(derail?'coalWagon':'wagonFan',Math.hypot(distance,Math.max(0,ahead-half)),lateral)
          continue
        }
        if (ox) {
          if (front>lead*.32 && strikeOx(this,o,level>=2,nx,nz,reduced))
            onBreak?.(level>=2?'oxCart':'oxGust',Math.hypot(distance,Math.max(0,ahead-half)),lateral)
          continue
        }
        if (coach) {
          if (front>lead*.36) breakCoach(this,o,nx,nz,reduced,p,onBreak)
          continue
        }
        if (walker) {
          if (p.air<4 && front>lead*.48) brace(this,o,nx,nz,mach,distance,reach,reduced)
          continue
        }
        if (rock) {
          if (mach >= 1 + Math.max(0,o.h-.6)*2.4 && front>lead*.38 && p.air<=o.h+2) {
            this.liftRock(world,o,p,nx,nz,dx,dz,reduced)
            onBreak?.(o.h < .8 ? 'gravel' : 'rock', Math.hypot(distance, Math.max(0, ahead-half)), lateral)
          }
          continue
        }
        if (rim) {
          if (p.air>o.h+1) continue
          // Test the actual banks independently. The broad phase covers
          // empty space in the basin as well as the outer rock faces.
          let target,nearest=Infinity
          const before=o.parts.length
          for (let i=o.parts.length-1;i>=0;i--) {
            const part=o.parts[i]
            const u=part[1]-p.x,v=part[3]-p.z
            const lateralGap=Math.abs(v*dx-u*dz),forward=u*dx+v*dz
            const range=forward+.61*lateralGap
            if (forward< -moved-2 || lateralGap>reach+2 || range>lead*.74+2) continue
            if (level<2 && (part[1]-o.x)*nx+(part[3]-o.z)*nz>0) continue
            if (range<nearest) { nearest=range;target=part }
            if (level<2) breakRim(this,o,nx,nz,reduced,false,part)
          }
          if (target) {
            if (level>=2) breakRim(this,o,nx,nz,reduced,true,target)
            world.dirty=true
            const count=before-o.parts.length
            if (count) rimSound(p,onBreak,level>=2?'craterRim':count>1?'rimShear':'rimBlock',target,count)
          }
          continue
        }
        if (crystal) {
          if (front>lead*.27 && p.air<=o.h+1 && breakCluster(this,o,nx,nz,reduced,level>=2?3:2,null,p,onBreak))
            world.dirty=true
          continue
        }
        if (bubble) {
          const form=bubbleShape(o,this.time,reduced)
          if (form && p.y<=o.y+form.h+1 && front>lead*.25)
            popBubble(this,o,nx,nz,reduced,p,onBreak)
          continue
        }
        if (plate) {
          if (front>lead*.23 && p.air<=o.h+1 && breakPlate(this,o,nx,nz,reduced,level>=2,null,p,onBreak))
            world.dirty=true
          continue
        }
        if (camp) {
          if (front>lead*.17 && p.air<=o.h+1) {
            if(level<3)fanFire(this,o,nx,nz,reduced,p,onBreak)
            if(level>=2 && breakCamp(this,o,nx,nz,reduced,level>=3,null,p,onBreak))world.dirty=true
          }
          continue
        }
        if (fountain) {
          if (front>lead*.23 && p.air<=o.h+2) {
            if (level<2) bendFountain(this,o,nx,nz,reduced,p,onBreak)
            else if (breakFountain(this,o,nx,nz,reduced,level>=3,null,p,onBreak)) world.dirty=true
          }
          continue
        }
        if (iron) {
          if (front>lead*.29 && p.air<=o.h+2 && breakIron(this,o,nx,nz,reduced,level>=2,null,p,onBreak))
            world.dirty=true
          continue
        }
        if (mesa) {
          const collapse = mach>=10 && front>lead*.42 && distance<reach*.86
          if (front>lead*.14 && p.air<=o.h+2 && (collapse || !o.uncapped)) {
            splitMesa(world,o,p,dx,dz,side,reduced,collapse)
            onBreak?.(collapse ? 'stone' : 'rock', Math.hypot(distance, Math.max(0, ahead-half)), lateral)
          }
          continue
        }
        if (cactus) {
          if (front > lead*.28 && p.air < o.h+2) {
            snapCactus(world,o,p,dx,dz,side,reduced)
            onBreak?.('shrub', Math.hypot(distance, Math.max(0, ahead-half)), lateral)
          }
          continue
        }
        if (ship) {
          const previous = o.damage
          const stage = passShip(this,world,o,p,nx,nz,dx,dz,mach,front,lead,distance,reach,reduced)
          if (stage === 3) this.impacts.hit(o,nx,nz,dx,dz,gap,p.v,reduced)
          if (stage && onBreak) {
            const range = Math.hypot(distance, Math.max(0, ahead-half))
            shipRigSounds(o.type, previous, stage, onBreak, range, lateral)
            if (stage === 3) onBreak(o.type, range, lateral)
          }
          continue
        }
        if (animal) {
          if (front >= lead*(.12+.14*hash(o.x,o.z,58))) {
            if (actualMach<landLiftMach(o)*(1-8*Number.EPSILON)) {
              if (startle(this,o,side,reduced) && hasWarningCall(o))
                animalSound(o,p,o.type+'Alert',onBreak,reduced?.72:1)
            } else launchAnimal(this,world,o,p,dx,dz,false,reduced,mach,onBreak)
          }
          continue
        }
        if (car && (o.motor ? level<2 : mach<1)) {
          const sway = o.motor ? smooth(limits[0],limits[1],actualMach) : smooth(.32,1,mach)
          const force = sway * smooth(0, 10, front) * (1 - smooth(6, 12, distance))
          // One suspension creak per pass, even when roll crosses zero many times.
          if (o.motor && force > 0 && onBreak) {
            if (!(this.time < o.swayUntil)) onBreak('motorSway',
              Math.hypot(distance, Math.max(0, ahead - half)), lateral, (.32 + .68 * sway) * (reduced ? .65 : 1))
            o.swayUntil = this.time + .42
          }
          o.roll = side * force * (reduced ? .04 : .17) * Math.sin(this.time * 23 + o.offset)
          this.rocking.add(o)
          continue
        }
        if (o.species) {
          if (front<lead*.31 || p.air>o.h+3) continue
          const lean = world.treeWind.active.get(o)
          if (!o.pruned) {
            shedFronds(this,o,nx,nz,dx,dz,p.v,lean,reduced)
            world.dirty = true
          }
          const tallFern = o.species==='fern' || o.variety==='bennettite'
          const threshold = o.species==='araucaria' ? 8 : tallFern ? 3 : 1.45
          const release = o.species==='araucaria' ? .45 : .57
          if (mach<threshold*(1+.56*hash(o.x,o.z,81)) || front<lead*release || distance>reach*.7) continue
          fellPlant(this,o,nx,nz,dx,dz,p.v,lean,reduced)
          world.dirty = true
          // Understorey plants make a lighter snap without a ground impact.
          // Floating leaves have no woody stem.
          if (o.soft) {
            if (o.species !== 'raft')
              onBreak?.('shrub', Math.hypot(distance, Math.max(0, ahead - half)), lateral)
            continue
          }
        } else if (timber) {
          // Loose roof tiles lift first. Stagger the frame failures along
          // the street, even when all three thresholds are already met.
          const weak = hash(o.x,o.z,32)
          const stage = mach >= 2.6+weak*.8 && front >= lead*(.29+.14*weak) ? COLLAPSE
            : mach >= 1.6 && front >= lead*(.1+.08*weak) ? 2 : 1
          if (stage <= (o.damage || 0)) continue
          this.breakTower(o,stage,nx,nz,dx,dz,reduced,p.v,Math.abs(lateral))
        } else if (factory) {
          const weak = hash(o.x,o.z,17)
          const stage = mach >= 18+8*weak && front >= lead*(.26+.1*weak) ? COLLAPSE
            : mach >= 6 && front >= lead*.13 ? FACADE : GLASS
          if (stage <= (o.damage || 0)) continue
          this.breakTower(o,stage,nx,nz,dx,dz,reduced,p.v,Math.abs(lateral))
        } else if (tower) {
          // Separate fronts leave a short interval between the glass, the
          // cladding and the frame even when all stages are unlocked.
          const stage = mach >= 100 && front >= lead * .38 ? COLLAPSE
            : mach >= 10 && front >= lead * .19 ? FACADE : GLASS
          if (o.hit && stage !== COLLAPSE) continue
          if (stage <= (o.damage || 0)) continue
          this.breakTower(o, stage, nx, nz, dx, dz, reduced)
        } else {
          if (tree) {
            // Outer trees still bow and recover. Allow the near ones to
            // bend first, then detach the tilted crown at its current pose.
            const limit = (12 + 6 * smooth(3, 10, mach) + 11 * smooth(240, 500, p.game))
              * (1.09 - .025 * o.h)
            if (distance > limit || front < lead * .47 || p.air > o.h + 3) continue
          } else if (front < lead * .17) continue
          this.launch(o, nx, nz, dx, dz, p.v, world.treeWind.active.get(o), reduced)
        }
        // Emit only on a new damage state, independently of visual effect limits.
        if (onBreak) {
          const kind = o.motor ? 'motorcar' : !tower ? o.type : timber ? timberSounds[o.damage]
            : o.damage === COLLAPSE ? 'collapse'
            : o.damage === GLASS ? 'glass' : 'facade'
          const range = Math.hypot(distance, Math.max(0, ahead - half))
          if (intactGlass && o.damage > GLASS) onBreak('pane', range, lateral)
          onBreak(kind, range, lateral)
        }
        if (o.hit || (!timber && (!factory || o.damage===FACADE)))
          this.impacts.hit(o, nx, nz, dx, dz, gap, p.v, reduced)
        if (!car) world.dirty = true
      }
    }
  }
  sweepGround(world, p, moved, dx, dz, reduced, surface) {
    const { loose } = surface
    const ice = surface.id === 'ice'
    if (ice && p.air) { this.spacing = 0; return }
    // Sample by distance, including skipped intervals at the highest speeds.
    const speed = smooth(26, 100, p.v)
    const sand = surface.id === 'sand'
    const surge = sand && !reduced ? sandSurge(p.v) : 0
    // The last pullback stretches the gaps between plumes on screen.
    const stride = reduced ? 9 : loose ? 2.1 + 1.4 * speed - 1.55 * surge * surge : 4.4
    const force = loose ? (.55 + .99 * speed) * (1 - .55 * smooth(.15, 2, p.air))
      : .72 + .36 * smooth(120, 260, p.game) + .22 * smooth(260, 500, p.game)
    // Audio follows contact even between distance-spaced bursts.
    if (sand) this.sandWake = force
    this.spacing += moved
    if (this.spacing < stride) return
    // Loose powder rises in two layers closer to the feet.
    // A shorter lead keeps the spray on the same face of a rolling dune.
    const lead = ice ? Math.min(11, p.v*.105) : loose ? Math.min(15 + 14 * surge, p.v * (.075 + .055 * speed)) : Math.min(28, p.v * .26)
    const offset = ice ? 1.25 + speed*.55 : loose ? .94 + 1.6 * speed + 2.3 * surge : 2.7
    const scatter = loose ? force * (.64 + .56 * surge) : force
    while (this.spacing >= stride) {
      this.spacing -= stride
      const ahead = lead - this.spacing
      if (ice) {
        const cracks = this.impacts.cracks, before = cracks.next
        cracks.front(world, p, p.x + dx * ahead, p.z + dz * ahead, reduced, this.spacing / p.v)
        if (cracks.next > before) this.iceFront = Math.max(this.iceFront, .58 + .42 * clamp((cracks.next - before) / 48))
      }
      if (surface.ember && !p.air) {
        const lava = this.impacts.lava, before = lava.next
        const front = lava.lead(p.v, reduced) - this.spacing
        lava.front(world, p, dx, dz, front, this.spacing / p.v, reduced)
        if (lava.next > before) this.lavaFront = Math.max(this.lavaFront, .5 + .5 * clamp((lava.next - before) / 100))
      }
      for (const side of [-1, 1]) {
        const nx = -dz * side, nz = dx * side
        let x = p.x + dx * ahead + nx * offset, z = p.z + dz * ahead + nz * offset
        // At high speed the lead can cross a dune ridge. Keep the source
        // on the near slope instead of dropping an entire side of the wake.
        let floor = world.height(x, z)
        if (surge && Math.abs(p.y - floor) > 7) {
          x -= dx * ahead * .72
          z -= dz * ahead * .72
          floor = world.height(x, z)
        }
        // Sample both sides separately. Powder never carries across the
        // shoreline and hard ground cannot start a plume on a nearby dune.
        const ground = feedbackAt(world.at(x, z), x, z, p.age)
        if (!ground || ground.liquid || ground.loose !== loose || ground.liftKmh !== surface.liftKmh) continue
        if (Math.abs(p.y - floor) > 7) continue
        if (ice) this.impacts.ice.burst(p, x, z, reduced, 'front', side)
        this.impacts.dust.burst(x, floor, z, nx, nz, dx, dz, p.v, ground,
          ground.id === 'ash' ? force*.66 : force, reduced, 'wake', surge, surge ? this.spacing / p.v : 0)
        const r = random(x*71, z*113)
        for (let i = 0; i < (reduced ? 1 : ice ? 3 : 8); i++) {
          const leaf = ground.leaves && i % 2 === 0
          const paper = ground.paper && i === 0
          const flutter = !!(leaf || paper)
          const accent = i % 3 === 0
          const ember = ground.ember && accent
          const blade = leaf && ground.id==='jungle' && i%4===0
          const type = paper ? 'box' : blade ? 'bladeLeaf' : leaf ? 'peak' : ember ? 'ember' : ground.shard ? 'shard' : 'stone'
          const size = flutter ? (.21 + r()*.38) * ground.scale
            : loose ? (.012 + r()*.052) * force * ground.lift * (1 + .85 * surge)
            : ember ? .07 + r()*.13 : (.08 + r()*.29) * ground.scale
          const color = leaf ? ground.leaves[i % 4 ? 1 : 0] : paper ? 0xe1dcca
            : accent ? ground.accent : ground.grit
          const carry = Math.min(42, p.v*(.19 + r()*.36))
          const kick = (5 + r()*13)*scatter
          const piece = this.grit[this.gritIndex++ % this.grit.length]
          Object.assign(piece, {
            x: x+nx*r()*2, y: floor+.16, z: z+nz*r()*2, floor,
            vx: nx*kick+dx*carry, vz: nz*kick+dz*carry, vy: (3+r()*11)*scatter*(ember ? 1.28 : 1),
            type, color,
            w: size, h: size*(blade ? 1 : flutter ? .08 : ground.shard ? .14 : .71), d: size*(flutter || ember ? 1.46 : .87),
            spin: r()*6, turn: (r()-.5)*31, life: .52+r()*.53,
            flutter, bounce: !flutter && !ember && ground.bounce, gravity: flutter ? 19 : ember ? 26 : 38,
          })
        }
      }
    }
  }
  liftRock(world,o,p,nx,nz,dx,dz,reduced) {
    const [,x,y,z,w,h,d,color,yaw=0,pitch=0] = o.parts[0]
    const r = random(x*57,z*81)
    const power = (reduced ? .54 : 1) * (.8+.5*clamp(p.v/110)) / Math.sqrt(Math.max(.7,o.h))
    const kick = (10+r()*13)*power, carry = (6+r()*9)*power
    const stone = this.chip(x,y,z,nx*kick+dx*carry,(8+r()*10)*power,nz*kick+dz*carry,
      w,h,d,color,r,o.y||0,'stone')
    stone.spin=0
    stone.yaw=yaw
    stone.pitch=pitch
    stone.rolling=true
    stone.turn=(3+r()*6)*power
    stone.life=1.75
    if (o.h>.8) {
      const ground=feedbackAt(o.tile,x,z,p.age)
      this.impacts.dust.burst(x,o.y||0,z,nx,nz,dx,dz,p.v,ground,power,reduced,'impact')
      for(let i=0;i<(reduced?2:7);i++)
        this.fragment(x,y,z,nx*kick*r(),r()*11*power,nz*kick*r(),.1+r()*.27,'stone',color,i,r,o.y||0)
    }
    o.hit=world.dirty=true
    this.record?.(o)
  }
  detach(o, nx, nz, dx, dz, carry, lean, reduced) {
    const car = o.type === 'car', tree = o.type === 'tree'
    const body = this.bodies[this.bodyIndex++ % this.bodies.length]
    const kick = (car ? 11 : tree ? 14 : 9) * (reduced ? .55 : 1)
    const tilt = lean ? lean.x * nx + lean.z * nz : 0
    const pivotHeight = o.motor ? o.h*.5 : car ? .73 : o.h * .48
    Object.assign(body, {
      o, nx, nz, tilt, age: 0, landed: false, life: reduced ? .43 : 1.25,
      pivotHeight, shift: pivotHeight * Math.sin(tilt), drop: pivotHeight * (Math.cos(tilt) - 1),
      vx: nx * kick + dx * carry, vz: nz * kick + dz * carry,
      vy: car ? 12 : tree ? 8 : 10, spin: (car ? 6 : 4) * (reduced ? .45 : 1),
    })
    o.hit = true
    if (!car) o.damage = COLLAPSE
    this.record?.(o)
    return body
  }
  launch(o, nx, nz, dx, dz, speed, lean, reduced) {
    const car = o.type === 'car', tree = o.type === 'tree'
    const carry = Math.min(36, speed * (car ? .48 : .32))
    const body = this.detach(o, nx, nz, dx, dz, carry, lean, reduced)
    const { tilt } = body, floor = o.y || 0
    if (!tree && !reduced) {
      const side = Math.sign(dx * nz - dz * nx) || 1
      this.impacts.sparks.burst(o.x, floor + (car ? .56 : .32), o.z,
        dx, dz, carry, car ? 1 : .78, true, false, side)
    }
    const r = random(o.x * 13, o.z * 17)
    const count = reduced ? 2 : tree ? 15 : car ? 10 : 6
    for (let i = 0; i < count; i++) {
      const leaf = tree && i % 3 === 0, pane = car && i % 3 !== 0
      const material = leaf ? 'leaf' : tree ? 'wood' : pane ? 'glass' : 'panel'
      const h = leaf ? o.h * (.42 + .44 * r()) : tree ? .42 + r() * .98 : o.h * (.19 + .75 * r())
      const shift = h * Math.sin(tilt)
      const size = tree ? .24 + .34 * r() : .15 + r() ** 2 * (pane ? .49 : .32)
      // Use the travelling front's basis even during turns. Loose splinters
      // separate from the trunk while leaves drift behind the crown.
      const kick = (leaf ? 4 : 7) + r() * (pane ? 19 : 13)
      const drift = carry * (.48 + r() * .72)
      this.fragment(o.x + nx * shift, floor + h * Math.cos(tilt), o.z + nz * shift,
        nx * kick + dx * drift, (tree && !leaf ? 6 : 0) + r() * 13, nz * kick + dz * drift,
        size, material, car && i % 2 ? 0x343443 : o.color, i, r, floor)
    }
  }
  // Shared material profiles for a direct strike and an off-axis pressure hit.
  // Each emitter chooses the launch point, momentum and amount of debris.
  fragment(x, y, z, vx, vy, vz, size, material, color, i, r, floor) {
    const leaf = material === 'leaf', wood = material === 'wood', glass = material === 'glass'
    const type = glass ? 'shard' : leaf ? 'peak' : material === 'stone' ? 'stone' : 'box'
    if (glass) color = i % 4 ? 0x95d7f7 : 0xe2fcff
    if (wood) color = i % 2 ? 0xb07343 : 0xffce83
    this.chip(x, y, z, vx, vy, vz, size * (wood ? .52 : 1),
      size * (leaf || glass ? .09 : wood ? .24 : .52), size * (wood ? 2.8 : 1.42),
      color, r, floor, type, false, leaf)
  }
  chip(x, y, z, vx, vy, vz, w, h, d, color, r, floor = 0, type = 'box', block = false, flutter = false) {
    const chip = block ? this.blocks[this.blockIndex++ % this.blocks.length]
      : this.chips[this.chipIndex++ % this.chips.length]
    Object.assign(chip, { x, y, z, vx, vy, vz, w, h, d, color, floor, type,
      delay: 0, support: null, iceFall: null, campDrop: null, fountainDrop: false, pitch: 0, roll: 0, rolling: false, gravity: flutter ? 19 : 34, flutter, bounce: !block && !flutter, yaw: 0,
      life: (block ? 1.1 : .58) + r() * .56, spin: block ? 0 : r() * .6, turn: (r() - .5) * (block ? 5 : 17) })
    return chip
  }
  breakTower(o, stage, nx, nz, dx, dz, reduced, speed = 0, lateral = 0) {
    if (o.tile.age === 1) return breakFactory(this,o,stage,nx,nz,dx,dz,speed,reduced,null,lateral)
    if (o.tile.age === 2) return breakTimber(this,o,stage,nx,nz,dx,dz,speed,reduced,null,lateral)
    const r = random(o.x * 11 + stage, o.z * 31)
    const glass = !o.damage && !o.hit
    const count = reduced ? 4 : stage === GLASS ? 22 : 16
    const base = o.y || 0
    if (stage === COLLAPSE) {
      // Floor sections shear away at different rates and fall under gravity.
      const sill = o.hit && o.roof ? 7 : 0
      const span = o.h - sill
      const n = Math.min(reduced ? 3 : 7, Math.ceil(span / 5))
      for (let i = 0; i < n; i++) {
        const split = .35 + .3 * r()
        const across = r() < .5
        for (const side of [-1, 1]) {
          const fraction = side < 0 ? split : 1 - split
          const offset = side * (1 - fraction) * .5
          const outward = 3 + 13 * i / n + r() * 10
          const drift = r() * 16 - 6
          this.chip(o.x + (across ? offset * o.w : 0), base + sill + (i + .5) * span / n,
            o.z + (across ? 0 : offset * o.d), nx * outward + dx * drift,
            7 - 16 * r(), nz * outward + dz * drift,
            o.w * .91 * (across ? fraction : 1), span / n * .73, o.d * .91 * (across ? 1 : fraction),
            r() < .5 ? 0x757580 : o.color, r, base, 'box', true)
        }
      }
    }
    // Start near the street corner of the leading face. Sweep *across*
    // that face, clear of the solid shell, instead of firing into the road.
    const alongX = Math.abs(dx) >= Math.abs(dz)
    const fx = alongX ? Math.sign(dx) : 0, fz = alongX ? 0 : Math.sign(dz)
    const side = Math.sign(dx * nz - dz * nx)
    const across = alongX ? o.d : o.w
    const x = o.x - fx * (o.w * .5 + .15), z = o.z - fz * (o.d * .5 + .15)
    const height = Math.min(o.h - 1, 23)
    if (!reduced) {
      const edge = -.46 * across * side
      this.impacts.sparks.burst(x - fz * edge, base + Math.min(height * .74, 3.6 + 5 * hash(o.x, o.z, stage)), z + fx * edge,
        fx, fz, -5, glass ? 1.16 : .83, false, glass, side)
    }
    for (let i = 0; i < count; i++) {
      // A very fast front can skip straight to cladding or collapse.
      const pane = glass && (stage === GLASS || i % 3 === 0)
      const span = (r() * .78 - .49) * across * side
      const size = pane ? .27 + r() * .77 : .35 + r() ** 2 * 1.45
      const kick = side * (4 + r() * (pane ? 17 : 10)), peel = 1 + r() * 5
      this.fragment(x - fz * span, base + .6 + r() * height, z + fx * span,
        -fz * kick - fx * peel, 1 + r() * 10, fx * kick - fz * peel,
        size, pane ? 'glass' : i % 2 ? 'stone' : 'panel', i % 3 ? o.color : 0xb0a79c, i, r, base)
    }
    o.damage = stage
    if (stage === COLLAPSE) {
      this.record?.(o)
      o.hit = true
    }
  }
  rock(batch, o) {
    const r = o.recoil
    const t = r ? (this.time-r.start)/.42 : 0
    const shift = r ? r.distance * Math.sin(Math.PI*t) * (1-t) : 0
    if (o.motor) return setPivot(batch,o,Math.cos(o.yaw),-Math.sin(o.yaw),o.roll||0,
      (r?.dx||0)*shift,.87*Math.abs(o.roll||0),(r?.dz||0)*shift,1.095)
    setPivot(batch, o, 1, 0, o.roll, (r?.dx || 0)*shift, Math.abs(o.roll), (r?.dz || 0)*shift, .73)
  }
  // Roll about the long axis, keeping the lower wheel or door on the road.
  skid(batch, o) {
    const s = o.skid
    const t = s ? clamp((this.time-s.start)/skidDuration) : 1
    const travel = t*(2-t)
    const angle = o.tipped ? Math.PI*.5 : s.tip ? Math.PI*.5*smooth(0,tipContact,t) : .09*Math.sin(Math.PI*t)
    if (o.motor) {
      // A parked touring car retains its roll in the model frame, including
      // when the next impact throws it from its side.
      const a=o.tipped?0:angle,roll=s?.roll||1
      const sin=Math.sin(a),cos=Math.cos(a)
      const lift=Math.max(.87*sin+1.095*cos,.985*sin+.695*cos)-1.095
      return setPivot(batch,o,roll*Math.cos(o.yaw),-roll*Math.sin(o.yaw),a,
        (s?.x||0)*travel,lift,(s?.z||0)*travel,1.095)
    }
    const lift = 1.025*Math.sin(angle) + .73*(Math.cos(angle)-1)
    setPivot(batch,o,o.tipped || s.roll,0,angle,(s?.x || 0)*travel,lift,(s?.z || 0)*travel,.73)
  }
  passSwimmer(world,o,p,dx,dz,mach,reduced,onBreak) {
    if (o.flight || this.time<o.restUntil || p.air>=o.h+2 || Math.abs(o.y-p.y)>o.h+2) return
    const x=o.x-p.x,z=o.z-p.z, ahead=x*dx+z*dz
    const lateral=Math.abs(z*dx-x*dz)
    const reach=mach<1 ? 5+8*smooth(0,.24,mach) : 17+19*smooth(1,10,mach)+12*smooth(10,100,mach)
    const lead=mach<1 ? 4+6*smooth(0,.24,mach)+.51*p.v : Math.min(99,p.v*.83+10)
    const extra=6*(o.size-1)
    if (ahead>=0 && ahead<lead+extra-.42*lateral && lateral<reach+extra)
      launchAnimal(this,world,o,p,dx,dz,false,reduced,mach,onBreak)
  }
  draw(batch, drawMover) {
    drawSplashes(batch,this)
    for (const body of this.bodies) {
      const { o, age: t } = body
      if (!o) continue
      if (o.type === 'floe') {
        drawFloePiece(batch,body)
        continue
      }
      if (o.type === 'iceberg') {
        drawIce(batch,body)
        continue
      }
      if (o.halves) {
        drawShipPiece(batch,body)
        continue
      }
      if (o.type === 'turbine') {
        drawTurbinePiece(batch,body)
        continue
      }
      if (o.type === 'basalt') {
        drawBlock(batch,body)
        continue
      }
      if (o.type === 'tower') {
        drawChimney(batch,body)
        continue
      }
      const giant = o.species==='araucaria'
      const y = giant ? -Math.max(0,t-.87)*8 : t * (body.vy - 15 * t)
      if (y < -o.h) continue
      const angle = giant ? Math.min(1.58,body.tilt+t*(.52+t)*body.spin) : body.tilt+t*body.spin
      const travel = giant ? Math.max(0,t-.34) : t
      setPivot(batch, o, body.nx, body.nz, angle,
        body.nx * body.shift + travel * body.vx, body.drop + y, body.nz * body.shift + travel * body.vz, body.pivotHeight)
      // Keep rigid objects intact as they leave the debris pool, including
      // short reduced-motion arcs that finish above the ground.
      batch.opacity = clamp((body.life - t) / .18)
      if (o.type === 'car') drawMover(batch, o, t, 0, true)
      else for (const a of o.parts) if (a[0] !== 'dark') batch.put(...a)
      batch.transform = null
      batch.opacity = 1
    }
    for (const c of this.fragments) {
      if (c.life <= 0) continue
      if (icicleGeometry[c.type]) {
        drawFallingIce(batch,c)
        continue
      }
      if (plateGeometry[c.type]) {
        drawSlab(batch,c)
        continue
      }
      if (c.delay>0 && !c.support && !archGeometry[c.type] && !ironGeometry[c.type] && !rimGeometry[c.type] && !crystalPiece(c.type)) continue
      const s = clamp(c.life * 5)
      batch.put(c.type, c.x, c.y, c.z, c.w * s, c.h * s, c.d * s, c.color, (c.yaw || 0) + c.spin, (c.pitch || 0) + c.spin * .76, (c.roll || 0) + c.spin * .44)
    }
  }
}

// Reuse the original car, sign and crown parts as one rotating body.
const pivot = new Matrix4(), axis = new Vector3(), center = new Vector3()
function setPivot(batch, o, nx, nz, angle, x, y, z, height) {
  const cy = (o.y || 0) + height
  pivot.makeRotationAxis(axis.set(nz, 0, -nx), angle)
  center.set(-o.x, -cy, -o.z).applyMatrix4(pivot)
  pivot.setPosition(center.x + o.x + x, center.y + cy + y, center.z + o.z + z)
  batch.transform = pivot
}

// The second impulse picks up the same pieces visible on the ground.
function rubble({ x, z, w, d, color }, emit) {
  for (let i = 0; i < 7; i++) {
    const u = hash(x, z, i), v = hash(z, x, i + 10)
    emit(x + w * (u - .5) * .78, .4, z + d * (v - .5) * .78,
      w * .28, .5 + v, d * .27, i % 2 ? 0x64606a : color, u, v * .32)
  }
}

// Partial damage keeps the original collision volume. Full collapse leaves
// a low, non-blocking footprint, distinct from a direct punch-through.
export function drawDamage(b, o, far) {
  const { x, z, w, h, d, damage } = o
  if (o.species) {
    if (!far) drawRoot(b,o)
    return true
  }
  if (o.type === 'tower' && o.tile.age === 1) {
    drawFactory(b,o,far)
    return true
  }
  if (o.type === 'tower' && o.tile.age === 2) {
    drawTimber(b,o,far)
    return true
  }
  if (o.type !== 'tower') {
    if (!far) {
      const tree = o.type === 'tree', size = tree ? .31 : .19
      b.put('box', x, (o.y || 0) + .28, z, size, .56, size, tree ? 0x70473e : o.color)
    }
    return true
  }
  if (damage === COLLAPSE) {
    b.put('ground', x, .06, z, w, .035, d, 0x49434a)
    if (!far && !o.swept) rubble(o, (...part) => b.put('box', ...part))
    return true
  }
  if (o.hit) return false
  drawShell(b, o, far)
  return true
}

// When the runner punches through the lower floors, keep any damage above.
export function drawShell(b, o, far, base = 0) {
  const { x, z, w, d, damage } = o
  const h = o.h - base
  if (damage === GLASS) {
    b.put('shattered', x, base + h * .5, z, w, h, d, o.color)
    if (!far) for (let i = 1; i < o.parts.length; i++)
      if (o.parts[i][2] >= base) b.put(...o.parts[i])
  } else {
    b.put('box', x, base + h * .5, z, w * .56, h, d * .56, 0x454652)
    const floors = Math.ceil(h / 3.4)
    if (!far) {
      for (let i = 1; i <= floors; i++)
        b.put('box', x, base + h * i / floors - .18, z, w * .96, .36, d * .96, 0xa39688)
      for (const a of [-1, 1]) for (const s of [-1, 1])
        b.put('box', x + a * w * .41, base + h * .5, z + s * d * .41, .56, h, .56, 0x857e7d)
    }
  }
}
