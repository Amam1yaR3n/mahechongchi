import { carSpeed, motorSpeed, directKmh, directSpeed, speedKmh } from './impact-speed.js'
import { meetSwimmers, landAnimalHit } from './animal-contact.js'
import { snowAnimal, wildlife } from './wildlife.js'
import { strikeGiants } from './giants/motion.js'
import { brushFlyers } from './pterosaur.js'
import { brushCycads, partRafts } from './primeval.js'
import { rimHit, breakRim, rimHeight } from './crater-rim.js'
import { crystalHit, crystalCue, breakCluster } from './crystal-cluster.js'
import { crossBubble } from './magma-bubble.js'
import { crossPlate, plateFooting, plateHeight } from './lava-plate.js'
import { fountainHit, breakFountain, crossPool, pulse as fountainPulse } from './lava-fountain.js'
import { ironHit, breakIron } from './meteoric-iron.js'
import { strikeColumn } from './basalt.js'
import { archHit, breakArch } from './lava-arch.js'
import { domeHit, breakDome } from './lava-dome.js'
import { strikePumice } from './pumice.js'
import { smokerHit, breakSmoker, jetEntry } from './hydrothermal.js'
import { sulfurHit, breakSulfur } from './sulfur.js'
import { bombHit, splitBomb } from './lava-bomb.js'
import { storeContact, storeSpeed, strikeStore, soundStore } from './granary.js'
import { lanternContact, lanternSpeed, strikeLantern, soundLantern } from './stone-lantern.js'
import { gateContact, gateSpeed, strikeGate, soundGate } from './paifang.js'
import { stallContact, stallSpeed, strikeStall, soundStall } from './market-stall.js'
import { pileContact, pileSpeed, strikePile, soundPile } from './coal-pile.js'
import { barrelContact, strikeBarrel } from './barrel.js'
import { boilerContact, strikeBoiler } from './boiler.js'
import { towerContact, damageWaterTower } from './water-tower.js'
import { wagonHit, strikeWagon } from './coal-wagon.js'
import { motorHit } from './motorcar.js'
import { oxContact, strikeOx } from './ox-cart.js'
import { coachHit, breakCoach } from './horse-coach.js'
import { crossFloe, floeHeight, floeFooting } from './ice-floe.js'
import { icicleHit, icicleMaterial, shedIce } from './icicle.js'
import { campHit, campMaterial, breakCamp, passFire } from './ice-camp.js'
import { strikeVent } from './volcanic.js'
import { eaveHit } from './eave.js'
import { lampHit, antennaHit, snapAntenna } from './street.js'
import { remnantHit, breakRemnant } from './tower-remains.js'
import { pagodaHit, breakTimber } from './timber.js'
import { factoryHit, openBay, strikeStack } from './factory.js'
import { peakHit, breakPeak } from './glacier.js'
import { breakShip, shipHit, shipRigSounds } from './ship.js'
import { breakTurbine, turbineHit } from './turbine.js'
import { contact } from './contact.js'
import { sweep, MACH_KMH } from './rules.js'
import { brace } from './people.js'
import { advanceHeight, elevation, surfaceKind } from './terrain.js'
import { landingForce } from './motion.js'
import { surfaceFeedback } from './surface.js'

export function soundFooting(tile,p,surface){
  return p.age===3?floeFooting(tile,p,surface):plateFooting(tile,p,surface)
}

// The same swept movement and impact dispatch run in all eras and at
// every preview rate. Only a completed step earns acceleration time.
export function createMovement(p, world, motion, sound, fx, reduced) {
  const animalContact = {}
  function stopAt(o, dx, dz, axis, detail = false) {
    if (!p.blocked) {
      const type = o?.type
      if (o) contact(world, o, p, dx, dz, axis, 0, false, reduced, detail)
      p.bump = 1
      p.shake = 0.055
      if (o?.motor) sound.carHit(false, p.v, detail.material, detail.kmh >= motorSpeed.nudge)
      else if (type === 'car' || type === 'coalWagon') sound.carHit(false, p.v, detail?.kind)
      else if (type === 'tower') sound.towerHit(false, p.v)
      else if (type === 'tree') sound.treeHit(false, p.v)
      else if (type === 'sulfur' || type === 'smoker' || type === 'lavaArch' || type === 'fountain') sound.rockHit(false, p.v, o.h, type)
      else if (type === 'lavaDome' || type === 'iron' || type === 'crystalCluster' || type === 'craterRim') sound.rockHit(false, p.v, detail.height, detail.kind)
      else if (type === 'lavaBomb') sound.rockHit(false, p.v, o.size, type)
      else if (type === 'rock' || type === 'basalt' || type === 'vent') sound.rockHit(false, p.v, o.h)
      else if (type === 'turbine') sound.turbineHit(false, p.v)
      else if (o?.halves) sound.shipKnock(type, p.v)
      else sound.blockedHit(type, p.v, o, detail)
    }
    p.blocked = true
  }
  function shatter(o, dx, dz, axis, travel, detail = false) {
    // Only a structural hit records a factory collapse inside contact().
    const intactGlass = p.age !== 2 && !o.damage
    if (o.halves) shipRigSounds(o.type, o.damage, 3, sound.onPressureBreak)
    if (o.type !== 'mesa') o.hit = true
    // These direct hits remove the entire object here. A high-rise keeps
    // its upper storeys until breakTower. Other models report their own end state.
    if (o.type === 'person' || o.type === 'rock' || (o.type === 'tower' && !p.age && !o.roof))
      world.pressure.record?.(o)
    if (o.parts) world.dirty = true
    p.shake = Math.max(p.shake, o.type === 'tower' ? 0.099 : 0.042)
    motion.hit(o.type === 'tower')
    if (!contact(world, o, p, dx, dz, axis, travel, true, reduced, detail, sound.onPressureBreak)) fx.smash(o, p, dx, dz)
    if (wildlife(o)) return // launchAnimal already reported the impact.
    if (o.type === 'car') {
      if (o.motor) {
        const stage = o.skid ? (o.skid.tip && !o.tipped ? 'tip' : 'slide')
          : detail.kmh >= motorSpeed.throw ? 'throw' : 'lift'
        sound.carHit(detail.kmh >= motorSpeed.tip, p.v, stage)
      } else sound.carHit(speedKmh(p) >= carSpeed.tip, p.v)
      if (o.skid && !o.tipped) {
        const side = o.skid.z * dx - o.skid.x * dz
        sound.onPressureBreak?.('skid', 0, side * 2, o.skid.tip ? .42 : .57, o.motor ? 'motorSkid' : 'skid')
      }
    }
    else if (o.type === 'tower' && p.age === 2) sound.materialHit('timberHit', p.v)
    else if (o.type === 'tower') sound.towerHit(true, p.v, intactGlass)
    else if (o.type === 'tree') sound.treeHit(true, p.v)
    else if (o.type === 'rock') sound.rockHit(true, p.v, o.h)
    else if (o.type === 'turbine') sound.turbineHit(true, p.v, detail.part)
    else sound.materialHit(o.type, p.v, o.h)
  }
  function settle(support, dt) {
    const speed = advanceHeight(p, support, dt)
    if (p.air) {
      p.peak = Math.max(p.peak, p.air)
      return
    }
    if (!p.peak) return
    const force = landingForce(speed, p.peak)
    p.peak = 0
    if (!motion.land(force)) return
    fx.land(p, force, world, reduced)
    world.pressure.impacts.ice.land(world, p, force, reduced)
    const tile = world.at(p.x, p.z)
    sound.land(force, soundFooting(tile, p, surfaceKind(tile, p.x, p.z)), p.age)
  }
  function stopBefore(o, dx, dz, axis, distance, detail = false) {
    const travel = Math.max(0, distance - .004)
    p.x += dx * travel
    p.z += dz * travel
    settle(world.height(p.x, p.z), travel / p.v)
    stopAt(o, dx, dz, axis, detail)
    return false
  }
  function move(dx, dz, ds, kmh = speedKmh(p)) {
    if (p.age === 7) {
      p.y = 0
      p.wall = null
      return true
    }
    if (p.wall) {
      const { o, axis, dir } = p.wall
      const side = axis === 'x' ? 'z' : 'x',
        along = axis === 'x' ? dx : dz
      p[side] += (axis === 'x' ? dz : dx) * ds
      p.y += along * dir * ds
      if (p.y >= (o.y || 0) + o.h) {
        p[axis] += dir * 0.65
        p.y = (o.y || 0) + o.h
        p.air = p.fall = p.peak = 0
        p.wall = null
      } else if (p.y <= (o.y || 0) || Math.abs(p[side] - o[side]) > (side === 'x' ? o.w : o.d) * 0.5) {
        p.wall = null
        p.y = Math.max(world.height(p.x, p.z), p.y)
      }
      return true
    }
    const nx = p.x + dx * ds, nz = p.z + dz * ds
    const tile = world.at(nx, nz)
    if (!tile) return false
    // A rewind can leave the runner on open water or inside a new building.
    // Keep water running. Starting inside a solid permits an exit, never
    // a free strike. Normal stops leave a .004 gap before the next step.
    if (!p.age && p.game < 45 && surfaceFeedback(surfaceKind(tile, nx, nz), p.age)?.liquid) {
      stopAt()
      return false
    }
    const giant = strikeGiants(world,p,dx,dz,ds,reduced,sound.onGiantHit,kmh,stopAt)
    if (giant === 'blocked') return false
    if (giant) {
      p.shake = Math.max(p.shake,.052)
      motion.hit(false)
    }
    const turbine = world.turbines.length && turbineHit(world.turbines, p, nx - p.x, nz - p.z)
    if (turbine) {
      const { o, axis, t } = turbine
      if (kmh >= directSpeed.turbine && turbine.part) {
        const point={x:p.x+dx*ds*t,y:p.y+1,z:p.z+dz*ds*t,blade:turbine.blade}
        const side=Math.sign((o.z-p.z)*dx-(o.x-p.x)*dz)||1
        breakTurbine(world.pressure,world,o,turbine.part==='blade'?1:2,p,-dz*side,dx*side,dx,dz,reduced,point)
        motion.hit(false)
        sound.onPressureBreak?.(turbine.part,0,side)
      } else if (kmh >= directSpeed.turbine) shatter(o, dx, dz, axis, ds * t, turbine)
      else if (t > 0) return stopBefore(o, dx, dz, axis, ds * t)
    }
    for (const peak of world.peaks) {
      const t = peakHit(peak,p,nx-p.x,nz-p.z)
      if (t === null) continue
      if (kmh < directSpeed.iceberg) {
        if (!t) continue
        return stopBefore(peak, dx, dz, 'z', ds*t)
      }
      const side = Math.sign((peak.z-p.z)*dx-(peak.x-p.x)*dz) || 1
      breakPeak(world.pressure,world,peak,3,p,dx,dz,side,reduced,ds*t,sound.onPressureBreak)
      sound.materialHit('iceberg', p.v)
      p.shake = Math.max(p.shake,.056)
      motion.hit(false)
    }
    for (const vent of world.vents) {
      const result = strikeVent(world,vent,p,dx,dz,ds,reduced,kmh)
      if (result === 'blocked') return stopBefore(vent, dx, dz, 'z', 0)
      if (result) {
        sound.rockHit(true, p.v, vent.h)
        p.shake = Math.max(p.shake,.065)
        motion.hit(false)
      }
    }
    for (const column of world.columns) {
      const result = strikeColumn(world,column,p,dx,dz,ds,reduced,kmh)
      if (result === 'blocked') return stopBefore(column, dx, dz, 'z', 0)
      if (result) {
        sound.rockHit(true, p.v, column.h)
        p.shake = Math.max(p.shake,.06)
        motion.hit(false)
      }
    }
    for (const o of tile.bombs ?? []) {
      const travel = bombHit(o,p,dx,dz,ds)
      if (travel === null) continue
      if (kmh < directSpeed.lavaBomb) {
        if (travel === 0) continue
        return stopBefore(o,dx,dz,'z',travel)
      }
      if (!splitBomb(world.pressure,world,o,dx,dz,reduced)) continue
      motion.hit(false)
      sound.rockHit(true,p.v,o.size,o.type)
      p.shake = Math.max(p.shake,.044)
    }
    let support = elevation(tile.land, nx, nz)
    for (const group of [tile.objects, tile.movers, tile.fringe])
      for (const o of group) {
        if (o.type==='granary') {
          let hit
          while((hit=storeContact(o,p,nx-p.x,nz-p.z))){
            if(kmh<storeSpeed(hit.group))return stopBefore(o,dx,dz,hit.axis,hit.distance,hit)
            if(!strikeStore(world,o,hit.group,dx,dz,reduced))break
            motion.hit(false)
            p.shake=Math.max(p.shake,o.hit?.082:.026)
            soundStore(o,sound.onPressureBreak,0,0,hit)
          }
          continue
        }
        if (o.type==='stoneLantern') {
          const first=o.bursts?.length??0
          let hit,last
          while((hit=lanternContact(o,p,nx-p.x,nz-p.z))&&kmh>=lanternSpeed(hit.group)){
            if(!strikeLantern(world,o,hit.group,dx,dz,reduced))break
            last=hit
          }
          if(last){
            motion.hit(false)
            p.shake=Math.max(p.shake,o.hit?.044:.017)
            soundLantern(o,sound.onPressureBreak,0,0,first,last)
          }
          if(hit)return stopBefore(o,dx,dz,hit.axis,hit.distance,hit)
          continue
        }
        if (o.type==='paifang') {
          let hit
          while((hit=gateContact(o,p,nx-p.x,nz-p.z))){
            if(kmh<gateSpeed(hit.group))return stopBefore(o,dx,dz,hit.axis,hit.distance,hit)
            if(!strikeGate(world,o,hit.group,dx,dz,reduced))break
            motion.hit(false)
            p.shake=Math.max(p.shake,o.hit?.076:.031)
            soundGate(o,sound.onPressureBreak,0,0,hit)
          }
          continue
        }
        if (o.type==='stall') {
          let hit
          while((hit=stallContact(o,p,nx-p.x,nz-p.z))){
            if(kmh<stallSpeed(hit.group))return stopBefore(o,dx,dz,hit.axis,ds*hit.t,hit)
            if(!strikeStall(world,o,hit.group,dx,dz,reduced))break
            motion.hit(false)
            p.shake=Math.max(p.shake,o.hit?.049:.016)
            soundStall(o,sound.onPressureBreak,0,0,hit)
          }
          continue
        }
        if (o.type==='coalPile') {
          let hit
          while((hit=pileContact(o,p,nx-p.x,nz-p.z))){
            if(kmh<pileSpeed(hit.group))return stopBefore(o,dx,dz,hit.axis,ds*hit.t,hit)
            if(!strikePile(world,o,hit.group,dx,dz,reduced))break
            motion.hit(false)
            p.shake=Math.max(p.shake,o.hit?.061:.022)
            soundPile(o,sound.onPressureBreak,0,0,hit)
          }
          continue
        }
        if (o.type==='barrel') {
          const hit=barrelContact(o,p,nx-p.x,nz-p.z,world.pressure.time)
          if(!hit||!hit.t)continue
          const split=kmh>=directSpeed.barrel
          const offset=p.x+dx*ds*hit.t-o.x
          if(kmh>=directSpeed.barrelTip&&strikeBarrel(world,o,split,dx,dz,reduced,offset)){
            motion.hit(false)
            p.shake=Math.max(p.shake,split?.043:.018)
            sound.materialHit(split?(o.tumble?'barrelCrush':'barrelSplit'):'barrelTip',p.v)
            if(split)continue
          }
          return stopBefore(o,dx,dz,hit.axis,ds*hit.t,hit)
        }
        if (o.type==='boiler') {
          let hit=boilerContact(o,p,nx-p.x,nz-p.z)
          if(!hit||!hit.t)continue
          const wreck=kmh>=directSpeed.boiler
          if(kmh>=directSpeed.boilerValve&&strikeBoiler(world,o,wreck,dx,dz,reduced)){
            motion.hit(false)
            p.shake=Math.max(p.shake,wreck?.065:.024)
            sound.onPressureBreak?.(wreck?'boilerHit':'boilerShear',0,0,1,wreck?hit.kind:undefined,o)
            if(wreck)continue
            if(hit.lever)hit=boilerContact(o,p,nx-p.x,nz-p.z)
            if(!hit)continue
          }
          return stopBefore(o,dx,dz,hit.axis,ds*hit.t,hit)
        }
        if (o.type==='waterTower') {
          let hit
          while ((hit=towerContact(o,p,nx-p.x,nz-p.z))) {
            const speed=hit.part==='tank'?directSpeed.waterTower:
              hit.part==='pipe'?directSpeed.tankPipe:directSpeed.tankLeg
            if(kmh<speed){
              if(!hit.t)break
              return stopBefore(o,dx,dz,hit.axis,ds*hit.t,hit)
            }
            const part=kmh>=directSpeed.waterTower?'tank':hit.part
            if(!damageWaterTower(world,o,part,dx,dz,reduced))break
            motion.hit(false)
            p.shake=Math.max(p.shake,o.hit?.076:.028)
            if (o.hit) sound.onPressureBreak?.('tankHit',0,0,1,hit.kind,o)
            else sound.onPressureBreak?.(part==='pipe'?'tankSplit':'tankSnap',0,0)
          }
          continue
        }
        if (o.type==='coalWagon') {
          const wave=world.pressure
          const hit=wagonHit(o,p,nx-p.x,nz-p.z,wave.time)
          if (!hit) continue
          const derail=kmh>=directSpeed.coalWagon
          if (kmh>=directSpeed.coalLoad && strikeWagon(wave,o,derail,dx,dz,reduced)) {
            if (derail) {
              motion.hit(false)
              p.shake=Math.max(p.shake,.062)
              sound.carHit(true,p.v,'wagonDerail')
            } else sound.onPressureBreak?.(hit.load?'wagonSweep':'wagonTip',0,0)
            if (derail || hit.load) continue
          }
          if (!hit.t) continue
          return stopBefore(o,dx,dz,hit.axis,ds*hit.t,hit)
        }
        if (o.type==='oxCart') {
          if (o.hit || Math.abs(p.x-o.x)>5+ds || Math.abs(p.z-o.z)>5+ds) continue
          const hit=oxContact(o,p,nx-p.x,nz-p.z)
          if (!hit) continue
          const split=kmh>=directSpeed.oxCart
          if (kmh>=directSpeed.oxLoad && strikeOx(world.pressure,o,split,dx,dz,reduced)) {
            sound.materialHit(split?'oxCart':'oxSpill',p.v,split||hit.load||!hit.t?hit.kind:null)
            if (split) {
              motion.hit(false)
              p.shake=Math.max(p.shake,.051)
              continue
            }
            if (hit.load) continue
          }
          if (!hit.t) continue
          return stopBefore(o,dx,dz,hit.axis,ds*hit.t,hit)
        }
        if (o.type==='coach') {
          if (o.hit || Math.abs(p.x-o.x)>5+ds || Math.abs(p.z-o.z)>5+ds) continue
          const impact=coachHit(o,p,nx-p.x,nz-p.z)
          if (!impact) continue
          if (kmh<directSpeed.coach) {
            if (!impact.t) continue
            return stopBefore(o,dx,dz,impact.axis,ds*impact.t,impact)
          }
          breakCoach(world.pressure,o,dx,dz,reduced,p,sound.onPressureBreak,impact)
          motion.hit(false)
          p.shake=Math.max(p.shake,.043)
          continue
        }
        if (o.type==='floe') {
          if(crossFloe(world.pressure,o,p,dx,dz,ds,kmh,reduced,sound.onPressureBreak)){
            motion.hit(false)
            p.shake=Math.max(p.shake,o.hit?.043:.018)
          }
          support=floeHeight(o,nx,nz)
          continue
        }
        if (o.type==='icicle') {
          let hit
          while((hit=icicleHit(o,p,dx,dz,ds))){
            if(kmh<directSpeed[hit.part[0]]){
              if(!hit.travel)break
              return stopBefore(o,dx,dz,'z',hit.travel,{kind:icicleMaterial(o,hit.part)})
            }
            if(!shedIce(world.pressure,o,dx,dz,reduced,hit.part,p,sound.onPressureBreak,'direct'))break
            world.dirty=true
            motion.hit(false)
            p.shake=Math.max(p.shake,o.hit?.047:.022)
          }
          continue
        }
        if (o.type==='iceCamp') {
          let hit
          while((hit=campHit(o,p,dx,dz,ds))){
            const frame=hit.part[0]!=='campHide'
            if(kmh<(frame?directSpeed.iceCamp:directSpeed.campHide)){
              if(!hit.travel)break
              return stopBefore(o,dx,dz,'z',hit.travel,{kind:campMaterial(hit.part[0])})
            }
            if(!breakCamp(world.pressure,o,dx,dz,reduced,kmh>=directSpeed.iceCamp,hit.part,p,sound.onPressureBreak))break
            world.dirty=true
            motion.hit(false)
            p.shake=Math.max(p.shake,o.hit?.052:.021)
          }
          passFire(world.pressure,o,p,dx,dz,ds,reduced,sound.onPressureBreak)
          continue
        }
        if (o.type==='horse' || snowAnimal(o)) {
          const detail=o.type==='horse'||o.type==='woollyRhino'||o.type==='giantDeer'||o.type==='caveBear'?animalContact:false
          const travel=landAnimalHit(o,p,dx,dz,ds,detail)
          if (travel===null) continue
          if (kmh<directKmh(o)) {
            if (!travel) continue
            return stopBefore(o,dx,dz,'z',travel,detail)
          }
          shatter(o,dx,dz,'z',travel,detail)
          continue
        }
        if (o.type === 'craterRim') {
          let hit
          while ((hit=rimHit(o,p,dx,dz,ds))) {
            const height=rimHeight(hit.part[0],hit.part[4])
            if (kmh<directSpeed.rimBlock) {
              if (!hit.travel) break
              return stopBefore(o,dx,dz,'z',hit.travel,{height,kind:'rimBlock'})
            }
            const whole=kmh>=directSpeed.craterRim
            if(!breakRim(world.pressure,o,dx,dz,reduced,whole,hit.part))break
            world.dirty=true
            motion.hit(false)
            sound.rockHit(true,p.v,height,whole?'craterRim':'rimBlock')
            p.shake=Math.max(p.shake,o.hit?.093:.048)
          }
          continue
        }
        if (o.type === 'crystalCluster') {
          const stage=kmh>=directSpeed.crystalCluster ? 3 : kmh>=directSpeed.crystalFan ? 2 :
            kmh>=directSpeed.crystalBlade ? 1 : 0
          let hit
          while ((hit=crystalHit(o,p,dx,dz,ds))) {
            if (!stage) {
              if (!hit.travel) break
              return stopBefore(o,dx,dz,'z',hit.travel,{height:hit.part[5],kind:'crystalBlade'})
            }
            if(!breakCluster(world.pressure,o,dx,dz,reduced,stage,hit.part))break
            world.dirty=true
            motion.hit(false)
            sound.rockHit(true,p.v,hit.part[5],crystalCue[stage])
            p.shake=Math.max(p.shake,.016*stage)
          }
          continue
        }
        if (o.type === 'magmaBubble') {
          if (crossBubble(world.pressure,o,p,dx,dz,ds,kmh,reduced,sound)) {
            motion.hit(false)
            p.shake=Math.max(p.shake,.018)
          }
          continue
        }
        if (o.type === 'lavaPlate') {
          if (crossPlate(world.pressure,o,p,dx,dz,ds,kmh,reduced,sound)) {
            world.dirty=true
            motion.hit(false)
            p.shake=Math.max(p.shake,o.hit?.043:.016)
          }
          support=plateHeight(o,nx,nz,support)
          continue
        }
        if (o.type === 'fountain') {
          let hit
          while ((hit=fountainHit(o,p,dx,dz,ds))) {
            if (kmh<directSpeed.fountainRim) {
              if (!hit.travel) break
              return stopBefore(o,dx,dz,'z',hit.travel)
            }
            if (!breakFountain(world.pressure,o,dx,dz,reduced,kmh>=directSpeed.fountain,hit.part)) break
            world.dirty=true
            motion.hit(false)
            sound.rockHit(true,p.v,(o.hit?5:2)*o.s,o.hit?'fountain':'fountainRim')
            p.shake=Math.max(p.shake,o.hit?.057:.027)
          }
          if (crossPool(world.pressure,o,p,dx,dz,ds,reduced))
            sound.crossFountain?.(fountainPulse(o,world.pressure.time))
          continue
        }
        if (o.type === 'iron') {
          let hit
          while ((hit=ironHit(o,p,dx,dz,ds))) {
            const kind=hit.loose?'ironScale':'iron',height=(hit.loose?2:8)*o.s
            if (kmh < directSpeed[kind]) {
              if (!hit.travel) break
              if (!p.blocked && !reduced)
                world.pressure.impacts.sparks.burst(p.x+dx*hit.travel,p.y+.91,p.z+dz*hit.travel,dx,dz,0,.48,true,false)
              return stopBefore(o,dx,dz,'z',hit.travel,{kind,height})
            }
            if (!reduced) {
              const travel=hit.travel-.23
              world.pressure.impacts.sparks.burst(p.x+dx*travel,p.y+.94,p.z+dz*travel,dx,dz,-9,hit.loose?.92:1.4,true,false)
            }
            if(!breakIron(world.pressure,o,dx,dz,reduced,!hit.loose,hit.part))break
            world.dirty=true
            motion.hit(false)
            sound.rockHit(true,p.v,height,kind)
            p.shake=Math.max(p.shake,hit.loose?.036:.081)
          }
          continue
        }
        if (o.type === 'pumice') {
          const power=strikePumice(world,o,p,dx,dz,ds,kmh,reduced,sound)
          if(power){
            motion.hit(false)
            p.shake=Math.max(p.shake,.021*power)
          }
          continue
        }
        if (o.type === 'lavaDome') {
          let hit
          while ((hit=domeHit(o,p,dx,dz,ds))) {
            const core=hit.part[0]==='domeCore',toe=hit.part[0].startsWith('domeLobe')
            const kind=core?'lavaDome':toe?'domeLobe':'domeShell'
            const height=(core?5.93:toe?1.5:2.5)*o.s
            if (kmh < (core ? directSpeed.lavaDome : directSpeed.domeShell)) {
              if (!hit.travel) break
              return stopBefore(o,dx,dz,'z',hit.travel,{kind,height})
            }
            if (!breakDome(world.pressure,o,dx,dz,reduced,core,hit.part)) break
            world.dirty=true
            motion.hit(false)
            sound.rockHit(true,p.v,height,kind)
            p.shake=Math.max(p.shake,core?.068:.032)
          }
          continue
        }
        if (o.type === 'lavaArch') {
          let hit
          while ((hit=archHit(o,p,dx,dz,ds))) {
            if (kmh < (hit.side ? directSpeed.lavaArch : directSpeed.archCrown)) {
              if (!hit.travel) break
              return stopBefore(o,dx,dz,'z',hit.travel)
            }
            const kind = o.fallen ? 'archPier' : hit.side ? 'lavaArch' : 'archCrown'
            if (!breakArch(world.pressure,o,dx,dz,reduced,hit)) break
            world.dirty=true
            motion.hit(false)
            sound.rockHit(true,p.v,(hit.side?8:5)*o.s,kind)
            p.shake=Math.max(p.shake,hit.side?.073:.046)
          }
          continue
        }
        if (o.type === 'smoker') {
          let hit = smokerHit(o,p,dx,dz,ds)
          const jet = jetEntry(o,p,dx,dz,hit?.travel ?? ds,world.pressure.time,reduced)
          if (jet !== null) sound.crossJet?.(jet)
          while (hit) {
            const limit = hit.layer ? directSpeed.smokerLip : directSpeed.smoker
            if (kmh < limit) {
              if (hit.travel === 0) break
              return stopBefore(o,dx,dz,'z',hit.travel)
            }
            if (!breakSmoker(world.pressure,world,o,!hit.layer,dx,dz,reduced,hit.pipe)) break
            motion.hit(false)
            const kind = hit.layer ? 'smokerLip' : o.hit ? 'smoker' : 'smokerSide'
            sound.rockHit(true,p.v,hit.pipe.s*(hit.layer ? 2 : 5),kind)
            p.shake = Math.max(p.shake,hit.layer ? .03 : .055)
            hit = smokerHit(o,p,dx,dz,ds)
          }
          continue
        }
        if (o.type === 'sulfur') {
          // One long step can clip a side tip and then reach the spine.
          let impact
          while ((impact = sulfurHit(o,p,dx,dz,ds))) {
            const spine = impact.part === o.parts[0]
            if (kmh < (spine ? directSpeed.sulfur : directSpeed.sulfurSide)) {
              if (impact.travel === 0) break
              return stopBefore(o,dx,dz,'z',impact.travel)
            }
            if (!breakSulfur(world.pressure,o,dx,dz,reduced,spine,impact.part)) break
            world.dirty = true
            sound.rockHit(true,p.v,impact.part[5],spine?'sulfur':'sulfurSide')
            motion.hit(false)
            p.shake = Math.max(p.shake,spine ? .041 : .018)
          }
          continue
        }
        const base = o.y || 0
        if (o.antenna && p.y >= base + o.h - .02) {
          const tip = antennaHit(o,p,nx-p.x,nz-p.z)
          if (tip && (tip.t > 0 || kmh >= directSpeed.antenna)) {
            if (kmh < directSpeed.antenna) return stopBefore(o,dx,dz,tip.axis,ds*tip.t,tip)
            const side = Math.sign((o.antenna[3]-p.z)*dx-(o.antenna[1]-p.x)*dz) || 1
            snapAntenna(world,o,p,-dz*side,dx*side,dx,dz,reduced)
            sound.materialHit('pole', p.v)
            motion.hit(false)
          }
        }
        if (o.hit) {
          if (o.type !== 'tower' || !o.roof || o.damage === 3 || p.age !== 0) continue
          if (p.y >= o.h-.02 && Math.abs(nx-o.x) <= o.w*.5+.25 && Math.abs(nz-o.z) <= o.d*.5+.25)
            support = Math.max(support,o.h)
          const hit = remnantHit(o,p,nx-p.x,nz-p.z)
          if (hit) {
            if (kmh < directKmh(o)) return stopBefore(o,dx,dz,hit.axis,ds*hit.t)
            breakRemnant(world,o,hit,p,dx,dz,reduced)
            if (o.damage === 3) sound.towerHit(true, p.v)
            else sound.materialHit('post', p.v)
            motion.hit(o.damage === 3)
            p.shake = Math.max(p.shake,.064)
          }
          continue
        }
        if (p.age === 2 && o.type === 'tower') {
          const eave = eaveHit(o,p,nx-p.x,nz-p.z)
          if (eave) {
            const breakEave = eave.low
            if (kmh < (breakEave ? directSpeed.eave : directKmh(o))) {
              if (!eave.t) continue
              return stopBefore(o,dx,dz,eave.axis,ds*eave.t)
            }
            if (breakEave) {
              const point = {x:p.x+dx*ds*eave.t,y:eave.y,z:p.z+dz*ds*eave.t,side:eave.side}
              breakTimber(world.pressure,o,1,-dz,dx,dx,dz,p.v,reduced,point)
              sound.materialHit('tiles', p.v)
              world.dirty = true
              motion.hit(false)
            } else {
              shatter(o,dx,dz,eave.axis,ds*eave.t,eave)
              continue
            }
          }
        }
        if (p.y >= base + o.h - 0.02) {
          const storey = o.type === 'tower' && pagodaHit(o,p,nx-p.x,nz-p.z)
          if (storey) {
            if (kmh < directKmh(o)) {
              if (!storey.t) continue
              return stopBefore(o,dx,dz,storey.axis,ds*storey.t)
            }
            shatter(o,dx,dz,storey.axis,ds*storey.t,true)
            continue
          }
          const stack = o.type === 'tower' && strikeStack(world,o,p,dx,dz,ds,reduced,kmh)
          if (stack === 'blocked') return stopBefore(o,dx,dz,'z',0)
          if (stack) {
            sound.materialHit('stack', p.v)
            p.shake = Math.max(p.shake,.04)
            motion.hit(false)
          }
          if (
            o.type === 'tower' &&
            Math.abs(nx - o.x) <= o.w * 0.5 + 0.25 &&
            Math.abs(nz - o.z) <= o.d * 0.5 + 0.25
          )
            support = base + o.h
          continue
        }
        const factory = p.age===1 && o.type==='tower'
        const impact = factory ? factoryHit(o,p,nx-p.x,nz-p.z)
          : o.motor ? motorHit(o,p,nx-p.x,nz-p.z)
          : o.type === 'pole' ? lampHit(o,p,nx-p.x,nz-p.z)
          : o.halves ? shipHit(o, p, nx - p.x, nz - p.z, world.pressure.time)
          : sweep(p.x, p.z, nx - p.x, nz - p.z, o)
        if (o.type==='person' && kmh>=directSpeed.person &&
            (!impact || kmh<directSpeed.personLaunch)) {
          if (impact || sweep(p.x,p.z,nx-p.x,nz-p.z,o,.78)) {
            const side=Math.sign((o.z-p.z)*dx-(o.x-p.x)*dz)||1
            brace(world.pressure,o,-dz*side,dx*side,1,impact?0:1,1,reduced,!!impact)
          }
          continue
        }
        if (!impact) continue
        const detail = o.motor ? { ...impact, kmh } : o.type === 'pole' ? impact : false
        if (kmh >= directKmh(o)) {
          const intactWindows = factory && !o.hit && !o.damage
          if (factory && openBay(world,o,p,dx,dz,impact,ds,reduced)) {
            motion.hit(false)
            if (intactWindows) sound.onPressureBreak?.('pane',0,0)
            sound.onPressureBreak?.('facade',0,0)
            continue
          }
          if (o.halves && impact.part) {
            const point={...impact,x:p.x+dx*ds*impact.t,y:p.y+1,z:p.z+dz*ds*impact.t}
            const side=Math.sign((o.z-p.z)*dx-(o.x-p.x)*dz)||1
            breakShip(world.pressure,world,o,impact.part==='sail'?1:2,p,-dz*side,dx*side,dx,dz,reduced,point)
            motion.hit(false)
            sound.onPressureBreak?.(impact.part,0,side)
            continue
          }
          shatter(o, dx, dz, impact.axis, ds * impact.t, detail)
          continue
        }
        if (impact.t === 0 && p.age) continue
        if (o.type === 'tower' && p.game >= 35) {
          const axis = impact.axis,
            dir = Math.sign(axis === 'x' ? dx : dz)
          p.wall = { o, dir, axis }
          p.air = p.fall = p.peak = 0
          p[axis] = o[axis] - dir * ((axis === 'x' ? o.w : o.d) * 0.5 + 0.27)
          p.y += 0.01
          return true
        }
        return stopBefore(o, dx, dz, impact.axis, ds * impact.t, detail)
      }
    if (p.age === 4) {
      const uprooted = kmh >= directSpeed.cycad ? brushCycads(world,tile,p,dx,dz,ds,reduced) : 0
      for (let i = 0; i < uprooted; i++) sound.materialHit('shrub', p.v)
      if (kmh >= directSpeed.raft) partRafts(world,tile,p,dx,dz,ds,reduced)
      if (kmh >= .9*directSpeed.pterosaur) brushFlyers(world,p,dx,dz,ds,kmh/MACH_KMH,reduced,sound.onPressureBreak)
      meetSwimmers(world,p,dx,dz,ds,reduced,sound.onPressureBreak)
    }
    p.x = nx
    p.z = nz
    settle(support, ds / p.v)
    return true
  }
  return { move, settle }
}
