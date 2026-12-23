import { random, clamp } from './rules.js'
import { smooth } from './motion.js'

const radius=4.15, straight=15, half=straight+Math.PI*radius
export const horseLap=2*half, stride=3.14

// Keep the entire course on one arm of the street. Pedestrians cross at
// z=11.45, ox carts turn on the transverse road, and curbs start at x=10.
export function horsePoint(o,d){
  const n=Math.floor(d/half), u=d-n*half
  const bend=Math.max(0,u-straight)/radius
  const sign=n%2?-1:1
  return {
    x:o.tile.x-sign*radius*Math.cos(bend),
    z:o.tile.z+o.arm*30+sign*(Math.min(straight,u)-straight/2+radius*Math.sin(bend)),
    yaw:n*Math.PI+bend,
  }
}

function place(o,d){
  Object.assign(o,horsePoint(o,d))
  o.travel=d
  const s=Math.sin(o.yaw),c=Math.cos(o.yaw)
  const absX=Math.abs(s),absZ=Math.abs(c)
  o.w=1.01*absZ+3.79*absX
  o.d=1.01*absX+3.79*absZ
  o.bank=(horsePoint(o,d+1.14).yaw-horsePoint(o,d-1.14).yaw)*.214
}

export function seedHorse(tile){
  if(tile.age!==2||tile.kind!=='city'||tile.giants?.length)return
  const r=random(tile.i+1783,tile.j-6391), first=!tile.i&&!tile.j
  if(!first&&r()>(tile.oxCart?.29:.69))return
  const o={type:'horse',tile,arm:first||r()<.5?1:-1,size:1,h:2.78,y:0,
    speed:first?4.67:4.21+r()*.84,offset:first?3.23:r()*horseLap,
    color:0xe3ded2,hit:false,bonus:0}
  tile.horse=o
  canter(o,0)
  tile.movers.push(o)
}

export function canter(o,time){
  o.clock=time
  if(o.flight)return
  o.y=0
  place(o,o.offset+time*o.speed+o.bonus)
}

const beatGap=.216,stance=.273
function print(o,d,front,side){
  const a=horsePoint(o,d),x=side*.208,z=front?.704:-.684
  return [a.x+x*Math.cos(a.yaw)+z*Math.sin(a.yaw),a.z-x*Math.sin(a.yaw)+z*Math.cos(a.yaw)]
}

// Each leg lands at the midpoint of its stance. Keep that print fixed
// on the street until breakover, even when crossing the seam of a bend.
export function horseFoot(o,front,side){
  const beat=(front?beatGap:0)+(side>0?beatGap:0)
  const phase=o.travel/stride-beat
  const t=phase-Math.floor(phase)
  const start=o.travel+(stance*.5-t)*stride
  const u=Math.max(0,(t-stance)/(1-stance)), blend=u*u*(3-2*u)
  const [x,z]=print(o,start,front,side),[X,Z]=u?print(o,start+stride,front,side):[x,z]
  const dx=x+blend*(X-x)-o.x,dz=z+blend*(Z-z)-o.z
  const s=Math.sin(o.yaw),c=Math.cos(o.yaw),lift=Math.sin(u*Math.PI)**2
  return {x:dx*c-dz*s,z:dx*s+dz*c,y:lift*(front?.36:.308),lift,u}
}

// Select the newest planted beat. The diagonal is a single sound at
// the midpoint of two prints. Do not replay old beats across a time jump.
export function horseStep(o,previous,landing=false){
  const f=o.flight
  const travel=landing?f.start+f.duration*o.speed+f.extra:o.travel
  const cycle=Math.floor(travel/stride),phase=travel/stride-cycle
  const beat=phase>=2*beatGap?2:phase>=beatGap?1:0
  const at=(cycle+beat*beatGap)*stride
  if(!landing&&(at<=previous||travel-at>stance*stride))return
  const d=at+stance*.5*stride
  let [x,z]=print(o,d,beat!==0,beat===2?1:-1)
  if(beat===1){
    const [X,Z]=print(o,d,false,1)
    x=(x+X)/2
    z=(z+Z)/2
  }
  const kind=landing?(beat===1?'horseDiagonal':'horseLand')
    :beat===0?'horseHindDrop':beat===1?'horsePairDrop':'horseForeDrop'
  return {x,y:0,z,kind}
}

// Resolve the impulse along the clear street. A thrown horse can land
// and resume the same canter without being teleported out of a building.
export function horseLeap(o,p,dx,dz,direct,reduced){
  const side=Math.sign(dx*Math.cos(o.yaw)-dz*Math.sin(o.yaw))||1
  const force=(reduced?.48:1)*(.84+.16*clamp(p.v/70))
  const height=force*(direct?1.39:1.83),duration=Math.sqrt(8*height/27)
  // Choose a landing on the diagonal or the leading forefoot. Changing
  // the airborne distance preserves the phase of the next planted step.
  const landing=o.travel+duration*o.speed+force*1.58
  const phase=landing/stride-Math.floor(landing/stride)
  const extra=force*1.58+stride*(clamp(phase,.24,.55)-phase)
  return {age:0,start:o.travel,direct,reduced,dx,dz,nx:dx,nz:dz,side,force,height,
    duration,extra,tuck:0,roll:0,pitch:0,dip:0,landed:false}
}

export function advanceHorse(o,dt){
  const f=o.flight
  f.age+=dt
  const u=clamp(f.age/f.duration), arc=4*u*(1-u)
  const settle=Math.max(0,f.age-f.duration)
  const d=f.start+f.age*o.speed+f.extra*(1-(1-u)**2)
  place(o,d)
  const slip=f.side*f.force*1.32*arc*arc
  o.x+=slip*Math.cos(o.yaw)
  o.z-=slip*Math.sin(o.yaw)
  o.y=arc*f.height
  f.tuck=smooth(0,.19,u)*(1-smooth(.64,.99,u))
  f.pitch=-.39*f.force*Math.sin(2*Math.PI*u)
  f.roll=-f.side*.37*arc*f.force
  f.dip=f.force*.194*Math.sin(Math.PI*clamp(settle/.29))
  if(settle<.32)return false
  o.bonus=d-o.offset-o.clock*o.speed
  return true
}
