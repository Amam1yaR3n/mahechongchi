import { canter, horseLeap, advanceHorse, horseStep } from './courser.js'
import { bearBounds, bearReach, bearSetDown, lumber } from './cave-bear.js'
import { trot, stagReach, deerFootfall } from './giant-deer.js'
import { amble, rhinoBounds, stampDuration, stampPoint } from './woolly-rhino.js'
import { snowLanding } from './snow-clearing.js'
import { saberBounds, stalk } from './saber-cat.js'
import { clamp, hash, MACH_KMH, pace, random } from './rules.js'
import { elevation, shoreDistance } from './terrain.js'
import { feedbackAt } from './surface.js'
import { waterMotion, swimPose, submerge, shedWater, splash, touchWater } from './sea-reptile.js'
import { directKmh, landLiftMach, sizeFactor, waveFactor } from './impact-speed.js'
import { smooth } from './motion.js'

export const snowAnimal = o => o.type==='saberCat' || o.type==='woollyRhino' || o.type==='giantDeer' || o.type==='caveBear'
export const hasWarningCall = o => o.type==='horse' || snowAnimal(o)
export const wildlife = o => o.type==='animal' || o.type==='beast' || o.type==='horse' || snowAnimal(o)

function animalKind(o) {
  if(snowAnimal(o))return o.type
  return o.type==='beast' ? 'marine' : o.tile.age===3 ? 'mammoth' : 'sauropod'
}

// Use the listener's current heading, including after a turn during flight.
export function animalSound(o,p,kind,onSound,strength=1,point=o) {
  if (!onSound) return
  const x=point.x-p.x, z=point.z-p.z
  const size=clamp(Math.sqrt(o.size),.82,1.32)
  const distance=Math.hypot(x,(point.y??0)-p.y,z),side=x*Math.cos(p.yaw)+z*Math.sin(p.yaw)
  // Identify the individual whose warning is interrupted.
  if (hasWarningCall(o)) onSound(kind,distance,side,size*strength,kind,o)
  else onSound(kind,distance,side,size*strength)
}

const waterLevel={ dive:.4, surge:.66, breach:.89, throw:1.07 }
function entrySound(o,p,burst,onSound) {
  const mode=o.flight.mode
  const kind=mode==='dive' ? 'marineDive' : burst.style==='head' ? 'marineHead' :
    burst.style==='side' ? 'marineSide' : 'marineLand'
  animalSound(o,p,kind,onSound,waterLevel[mode],burst)
}

// Sample once at spawn, independently of the terrain and gait streams.
// Mean 1.177, median 1.14. Only the upper tail approaches 3.2.
export function animalScale(x,z) {
  const u=hash(x*97,z*101,173)
  return .74+.8*u+1.66*u**44
}

function bounds(o) {
  if(o.type==='caveBear')return bearBounds(o)
  if(o.type==='giantDeer')return // Full rack sweep is independent of heading.
  if(o.type==='woollyRhino')return rhinoBounds(o)
  if(o.type==='saberCat')return saberBounds(o)
  const size=(o.type==='beast' ? 2 : 1)*o.size
  const c=Math.abs(Math.cos(o.yaw)), s=Math.abs(Math.sin(o.yaw))
  o.w=(3.65*c+6.4*s)*size
  o.d=(6.4*c+3.65*s)*size
  o.h=6*o.size
}

// Search nearby clearings without consuming the terrain's random stream.
export function placeAnimals(tile) {
  const herd=tile.swimmers ? tile.movers.concat(tile.swimmers) : tile.movers
  for (let i=0;i<herd.length;i++) {
    const o=herd[i]
    if (!wildlife(o)) continue
    o.size=animalScale(o.x,o.z)
    const r=random(o.x*61,o.z*53), water=o.type==='beast'
    function clear(x,z,margin=1) {
      if (water) return shoreDistance(tile.grid,x,z)>6*o.size
      if (shoreDistance(tile.grid,x,z)>-Math.max(9,5*o.size*margin)) return false
      for (let k=0;k<i;k++)
        if (Math.hypot(x-herd[k].x,z-herd[k].z)<6*margin*(o.size+herd[k].size)) return false
      const radius=1+(1+4*o.size)*margin
      return !tile.objects.some(a=>a.type==='tree' && (x-a.x)**2+(z-a.z)**2<radius**2)
    }
    // In dense woods, widen the search before giving up turning space.
    if (!clear(o.x,o.z)) for (let j=0;j<96;j++) {
      const x=j ? tile.x+(j<24 ? 52 : 70)*(r()-.5) : o.x
      const z=j ? tile.z+(j<24 ? 48 : 70)*(r()-.5) : o.z-9
      if (clear(x,z,j<48 ? 1 : .7)) { o.x=x; o.z=z; break }
    }
    roam(o,0)
    o.clock=undefined
  }
}

// Walk short arcs at different speeds. The integral of the gait speed
// drives both travel and footfalls, including pauses to browse.
export function roam(o,time,p) {
  if(o.type==='horse')return canter(o,time)
  if(o.type==='caveBear')return lumber(o,time,p)
  if(o.type==='giantDeer')return trot(o,time,p)
  if(o.type==='woollyRhino')return amble(o,time)
  if(o.type==='saberCat')return stalk(o,time,p)
  const water=o.type==='beast'
  const dt=o.clock===undefined ? 0 : time-o.clock
  o.clock=time
  if (o.flight) return
  if (o.yaw===undefined) {
    o.yaw=o.offset*2.47
    o.stride=o.offset
    o.phase=o.offset
    o.path=o.offset<7.5 ? 1 : -1
  }
  o.phase+=dt
  const speed=water ? 1.67 : o.tile.age===3 ? 1.24 : 1.51
  o.walk=water ? 1 : smooth(-.96,-.24,Math.sin(o.phase*.84))
  const travel=speed*Math.sqrt(o.size)*o.walk*clamp(dt,-.1,.1)
  const heading=o.yaw+o.path*travel*(water ? .11 : .16)
  const x=o.x-travel*Math.sin(heading), z=o.z-travel*Math.cos(heading)
  const edge=(x,z)=>Math.max(Math.abs(x-o.tile.x),Math.abs(z-o.tile.z))
  const wet=(x,z)=>shoreDistance(o.tile.grid,x,z)*(water ? -1 : 1)
  const approaching=(a,limit)=>{
    const d=(x-a.x)**2+(z-a.z)**2
    return !a.hit && d<limit && d<(o.x-a.x)**2+(o.z-a.z)**2
  }
  const close=o.tile.movers.some(a=>a!==o && approaching(a,(4*(o.size+(a.size??1)))**2)) ||
    o.tile.objects.some(a=>a.type==='tree' && approaching(a,(1+3.25*o.size)**2) ||
      a.type==='icicle' && approaching(a,(5.4*a.s+5*o.size)**2) ||
      a.type==='iceCamp' && !a.hit && (approaching(a,(5*a.s+5*o.size)**2) ||
        approaching(a.fire,(1.5*a.s+5*o.size)**2)))
  if (close || edge(x,z)>Math.max(39,edge(o.x,o.z)) ||
      (o.tile.age===4 && wet(x,z)>Math.max(-(water ? 6 : 4)*o.size,wet(o.x,o.z)))) {
    // Turn in place at a bank, without reversing the gait or crossing it.
    o.yaw+=o.path*dt
    o.walk=0
  } else {
    o.x=x
    o.z=z
    o.yaw=heading
    o.stride+=travel*2.72/o.size
  }
  o.y=elevation(o.tile.land,o.x,o.z)
  bounds(o)
}

function scatter(wave,world,o,f,landing) {
  const {x,y,z}=o
  const surface=feedbackAt(world.at(x,z),x,z,o.tile.age)
  if (!surface) return
  if (surface.liquid) {
    if (f.mode && !f.entered) return splash(wave,world,o,f,landing)
    return
  }
  wave.impacts.dust.burst(x,y,z,f.nx,f.nz,f.dx,f.dz,landing ? 0 : 14,
    surface,(landing ? 1.08 : .74)*Math.sqrt(o.size),f.reduced,'impact')
}

// Estimate the landing point, including a short skid. Let rough ground
// deflect a throw slightly instead of depositing the animal inside a tree.
function deflect(world,o,f) {
  const duration=2*f.vy/f.gravity+.028
  for (const angle of [0,.29,-.29,.51,-.51]) {
    const s=Math.sin(angle), c=Math.cos(angle)
    const vx=c*f.vx-s*f.vz, vz=c*f.vz+s*f.vx
    const x=o.x+duration*vx, z=o.z+duration*vz
    const tile=world.at(x,z)
    if (!tile || tile.objects.some(a=>!a.hit && (a.type==='tree' && (x-a.x)**2+(z-a.z)**2<24*o.size**2 ||
      a.type==='icicle' && Math.hypot(x-a.x,z-a.z)<5.4*a.s+5*o.size ||
      a.type==='iceCamp' && Math.hypot(x-a.x,z-a.z)<7*a.s+5*o.size))) continue
    if (o.tile.age===4) {
      const shore=shoreDistance(tile.grid,x,z)
      if (o.type==='beast' ? shore<3*o.size : shore>-3*o.size) continue
    }
    f.vx=vx
    f.vz=vz
    break
  }
}

// Keep swimmers in water and land animals on their side of the bank.
// Frozen lakes in the ice age are solid ground.
function bankLimit(world,o,vx,vz,duration) {
  if (o.tile.age===3) return 1
  for (let i=1;i<=12;i++) {
    const t=duration*i/12, x=o.x+vx*t, z=o.z+vz*t
    const wet=shoreDistance(world.at(x,z)?.grid,x,z)
    if (o.type==='beast' ? wet>8*o.size : wet< -3*o.size) continue
    return (i-1)/12
  }
  return 1
}

// Solve the crossing once. Neither steering nor stopping after takeoff
// can drag a flying animal along with the runner.
function flyover(wave,world,o,p,f,lateral) {
  if (wave.time<wave.nextFlyover || Math.abs(lateral)>18 || Math.abs(o.y-p.y)>5) return
  const ahead=(o.x-p.x)*f.dx+(o.z-p.z)*f.dz
  const carry=Math.min(19,p.v*.17), t=ahead/(p.v-carry)
  if (t<.36 || t>1.12 || Math.abs(lateral)>32*t) return
  const vx=f.dx*carry+f.dz*lateral/t, vz=f.dz*carry-f.dx*lateral/t
  const clearance=4+(o.type==='beast' ? 9 : 5)*o.size+2*Math.sin(o.offset)
  const vy=(clearance+p.y-o.y)/t+.5*f.gravity*t
  const duration=2*vy/f.gravity+.028
  const x=o.x+vx*duration, z=o.z+vz*duration, tile=world.at(x,z)
  if (!tile || tile.objects.some(a=>a.type==='tree' && !a.hit && (x-a.x)**2+(z-a.z)**2<24*o.size**2) ||
      bankLimit(world,o,vx,vz,duration)<1) return
  Object.assign(f,{vx,vz,vy,overhead:true})
  wave.nextFlyover=wave.time+1.35
  return true
}

// A flinch stays in place and does not count as a hit.
export function startle(wave,o,side,reduced,strength=1) {
  if (o.flight || o.alert || wave.time<o.restUntil) return
  o.alert={age:0,side,amount:0,strength:strength*(reduced?.3:1)}
  if(o.type==='horse')wave.horseSteps.set(o,{travel:o.travel,end:wave.time+1.3,landed:-Infinity})
  wave.startled.add(o)
  return true
}

export function launchAnimal(wave,world,o,p,dx,dz,direct,reduced,mach=pace(p.game??0,p.age).kmh/MACH_KMH,onSound,listener=p) {
  if (o.flight) return
  if (o.alert) {
    wave.startled.delete(o)
    o.alert=null
  }
  if(o.type==='horse'){
    wave.horseSteps.delete(o)
    o.flight=horseLeap(o,p,dx,dz,direct,reduced)
    o.hit=true
    wave.record?.(o)
    wave.animals.add(o)
    scatter(wave,world,o,o.flight,false)
    animalSound(o,listener,direct?'horseHit':'horse',onSound)
    return
  }
  const lateral=(o.z-p.z)*dx-(o.x-p.x)*dz
  const side=Math.sign(lateral) || 1
  const nx=p.radial ? dx : -dz*side, nz=p.radial ? dz : dx*side
  const rhino=o.type==='woollyRhino',cat=o.type==='saberCat',deer=o.type==='giantDeer'
  const heavy=o.tile.age===3 && !cat && !deer, water=o.type==='beast'
  const strength=clamp(p.v/112)
  const mass=(heavy ? .87 : water ? .83 : 1)*(reduced ? .58 : 1)
  const kick=(direct ? 5+strength*9 : 14+strength*18)*mass
  const response=mach/(water ? Math.max(1,sizeFactor(o)) : sizeFactor(o))
  const tumble=!snowAnimal(o) && !reduced && response>=(water ? 10 : heavy ? 4 : 5)
  const intensity=smooth(3,10,mach)+.55*smooth(66,150,p.v)
  const variation=hash(o.x,o.z,73)
  const carry=Math.min(tumble ? (direct ? 50 : 30) : 78,p.v*(direct ? 1.15 : .28))*(reduced ? .67 : 1)
  const gate=direct ? directKmh(o)/MACH_KMH : landLiftMach(o)/waveFactor
  const rise=water ? 1 : .5+.5*smooth(gate,gate*1.8,mach)
  const vy=(tumble ? 26+10*intensity+5*variation : (12+(direct ? 13 : 12)*strength)*rise)*mass
  const f=o.flight={
    direct,reduced,dx,dz,nx,nz,age:0,landed:false,settle:0,
    vx:nx*kick+dx*carry,vz:nz*kick+dz*carry,vy,
    yaw:o.yaw,spin:side*(direct ? 1.57 : 1.09)*mass,
    rate:tumble ? side*mass*(6.3+1.55*intensity+1.8*variation) : 0,
    flip:direct || variation>.52,
    pitch:0,roll:0,tuck:0,dip:0,gravity:cat ? 44 : heavy ? 36 : 31,
    force:mass,side,ground:o.y,walk:o.walk,
  }
  if (water) {
    f.spray=random(o.x*65,o.z*123)
    waterMotion(f,response)
  }
  if (rhino) {
    // The barrel stays low. The hind feet trail the shoulders and
    // the impulse carries through into a short, heavy landing.
    f.gravity=44
    f.spin*=.49
    f.vy*=.81
    f.vx*=.73
    f.vz*=.73
    snowLanding(world,o,f,5)
  } else if (deer) {
    f.gravity=44
    f.spin*=.61
    f.vy*=1.12
    f.vx*=.68
    f.vz*=.68
    snowLanding(world,o,f,stagReach)
  } else if (o.type==='caveBear') {
    f.rear=o.rear
    f.gravity=42
    f.spin*=.52
    f.vx*=.67
    f.vz*=.67
    snowLanding(world,o,f,bearReach)
  } else if (cat) snowLanding(world,o,f,2.8)
  else if (p.radial || direct || reduced || mach<(water ? 100 : 10) || !flyover(wave,world,o,p,f,lateral)) {
    deflect(world,o,f)
    const limit=bankLimit(world,o,f.vx,f.vz,2*f.vy/f.gravity+.028)
    f.vx*=limit
    f.vz*=limit
  }
  f.duration=2*f.vy/f.gravity
  o.hit=true
  if (f.mode !== 'dive') wave.record?.(o)
  wave.animals.add(o)
  scatter(wave,world,o,f,false)
  const kind=animalKind(o)
  if (f.mode!=='dive') animalSound(o,listener,direct ? kind+'Hit' : kind,onSound,
    (.83+.24*strength)*(water && !direct ? waterLevel[f.mode] : 1))
}

const slideTime=.028
function advanceAnimal(wave,world,o,dt,p,onSound) {
  const f=o.flight
  if(o.type==='horse'){
    const done=advanceHorse(o,dt)
    if(!f.landed && f.age>=f.duration){
      f.landed=true
      scatter(wave,world,o,f,true)
      const point=horseStep(o,0,true)
      animalSound(o,p,point.kind,onSound,.69+.31*f.force,point)
      // Follow the first canter through the existing dip and recovery.
      wave.horseSteps.set(o,{travel:o.travel,end:wave.time+.82,landed:wave.time})
    }
    if(done){
      o.flight=null
      o.hit=false
      o.restUntil=wave.time+.5
      wave.animals.delete(o)
    }
    return
  }
  o.phase+=dt
  if (!f.landed) {
    f.age+=dt
    o.x+=f.vx*dt
    o.z+=f.vz*dt
    o.y+=(f.vy-.5*f.gravity*dt)*dt
    f.vy-=f.gravity*dt
    f.ground=world.height(o.x,o.z)
    const t=f.age, lift=smooth(0,.15,t)
    o.walk=f.walk*(1-lift)
    const high=smooth(0,3.6,o.y-f.ground)
    f.tuck=lift*(.4+.6*high)
    if (o.type==='giantDeer') {
      const u=clamp(t/f.duration),lift=Math.sin(Math.PI*u)*f.force
      f.tuck=lift*(1-smooth(.72,1,u))
      f.pitch=lift*(.62-1.08*u)
      f.roll=f.side*.24*lift
    } else if (o.type==='caveBear') {
      // Start at the actual spine angle, including halfway through a
      // stand. Unfold onto all fours before the landing compression.
      const u=clamp(t/f.duration),lift=Math.sin(Math.PI*u)*f.force
      o.rear=f.rear*(1-smooth(.04,.78,u))
      f.tuck=lift*(1-smooth(.57,.9,u))
      f.pitch=(.42-.91*u)*lift
      f.roll=f.side*(f.direct?.35:.72)*lift
    } else if (o.type==='woollyRhino') {
      const u=clamp(t/f.duration),lift=Math.sin(Math.PI*u)*f.force
      f.tuck=.62*lift
      f.pitch=lift*(.53-.75*u)
      f.roll=f.side*lift*(f.direct?.21:.48)
    } else if (o.type==='saberCat') {
      // Roll into the impulse, then reach down ahead of contact. The
      // feet must be underneath even after a low, reduced-motion hop.
      const u=clamp(t/f.duration),stretch=Math.sin(Math.PI*u)
      f.tuck=stretch*(1-smooth(.53,.91,u))*.96
      f.pitch=.51*f.force*Math.sin(2*Math.PI*u)
      f.roll=f.side*f.force*stretch*(f.direct?.62:1.43)
    } else if (f.rate) {
      const turn=f.rate*t, wobble=.83*lift*Math.sin(.63*turn+o.offset)
      f.pitch=f.flip ? turn : wobble
      f.roll=f.flip ? wobble : turn
    } else {
      const tilt=f.force*lift*(.32+.68*high)
      f.pitch=tilt*((f.direct ? .87 : .35)*Math.cos(3.35*t)+.12)
      f.roll=f.side*tilt*(f.direct ? .37 : 1.13)*Math.sin(.48+t*2.43)
    }
    o.yaw=f.yaw+f.spin*t
    if (f.mode) {
      swimPose(o,f)
      shedWater(wave,o,f,dt)
      const entry=touchWater(wave,world,o,f)
      if (entry) entrySound(o,p,entry,onSound)
    }
    if (o.y>f.ground) return
    o.y=f.ground
    f.landed=true
    if (o.type==='caveBear') {
      o.rear=f.tuck=0
      // Restart on planted paws. A flight can interrupt any part of the cycle.
      o.cycleStart=o.phase-4.11
    }
    if (f.rate) {
      // Keep angular momentum at contact. Settle towards a nearby upright
      // orientation without unwinding all the revolutions in reverse.
      const turn=f.flip ? f.pitch : f.roll, circle=2*Math.PI
      f.residual=turn-circle*Math.round((turn+.16*f.rate)/circle)
    }
    const burst=scatter(wave,world,o,f,true)
    if (burst) entrySound(o,p,burst,onSound)
    else if (!f.mode) {
      // Choose the scraping tail only if the settling slide exceeds 40 cm.
      const sliding=(o.type==='woollyRhino' || o.type==='caveBear') && slideTime*Math.hypot(f.vx,f.vz)>.4
      animalSound(o,p,animalKind(o)+(sliding?'Slide':'Land'),onSound,.76+.32*clamp(-f.vy/34))
    }
    return
  }
  f.settle+=dt
  const t=f.settle
  const damp=Math.exp(-dt*10)
  const slide=(1-damp)*slideTime
  o.x+=f.vx*slide
  o.z+=f.vz*slide
  f.vx*=damp
  f.vz*=damp
  f.ground=o.y=world.height(o.x,o.z)
  f.pitch*=damp
  f.roll*=damp
  if (f.rate) {
    const turn=(f.residual*(1+10*t)+f.rate*t)*Math.exp(-10*t)
    if (f.flip) f.pitch=turn
    else f.roll=turn
  }
  f.tuck*=damp
  o.walk=smooth(.15,.5,t)*(o.type==='beast' ? 1 : smooth(-.96,-.24,Math.sin(o.phase*.84)))
  if (o.type==='caveBear')o.walk=0
  if (f.mode) {
    f.drag*=damp
    if (t<submerge(f,t)) return
  } else {
    f.dip=f.force*Math.sin(t*12)*Math.exp(-t*6)*.94
    if (t<(f.rate ? .73 : .5)) return
  }
  const tile=world.at(o.x,o.z)
  if (tile && tile!==o.tile && tile.age===o.tile.age) {
    const herd=o.lake ? o.tile.swimmers : o.tile.movers
    const i=herd.indexOf(o)
    if (i!==-1) herd.splice(i,1)
    if (o.lake) (tile.swimmers??=[]).push(o)
    else tile.movers.push(o)
    o.tile=tile
  }
  bounds(o)
  o.flight=null
  o.hit=false
  o.restUntil=wave.time+.5
  wave.animals.delete(o)
}

export function updateAnimals(wave,world,dt,p,onSound) {
  for (const o of wave.startled) {
    const a=o.alert
    a.age+=dt
    a.amount=a.strength*smooth(0,.16,a.age)*(1-smooth(.22,1.3,a.age))
    if (o.type==='caveBear') {
      const point=bearSetDown(o)
      if (point) animalSound(o,p,'bearPawDrop',onSound,.44+.54*a.strength,point)
    }
    if (o.type==='giantDeer') {
      const point=deerFootfall(o)
      if (point) animalSound(o,p,point.count===2?'deerPairDrop':'deerHoofDrop',onSound,.5+.4*a.strength,point)
    }
    if (o.type==='woollyRhino' && !a.stamped && a.age>=stampDuration) {
      const hoof=stampPoint(o)
      if (hoof) {
        a.stamped=true
        animalSound(o,p,'rhinoStampDrop',onSound,.44+.58*a.strength,hoof)
      }
    }
    if (a.age>=1.3) {
      o.alert=null
      wave.startled.delete(o)
    }
  }
  for (const o of wave.animals) advanceAnimal(wave,world,o,dt,p,onSound)
  for(const [o,state] of wave.horseSteps){
    if(p.age!==2||wave.time>=state.end){
      wave.horseSteps.delete(o)
      continue
    }
    const step=horseStep(o,state.travel)
    state.travel=o.travel
    if(!step||wave.time-state.landed<.065)continue
    const level=(o.alert?.strength??1)*.23+.48
    animalSound(o,p,step.kind,onSound,level*clamp((state.end-wave.time)/.24),step)
  }
}
