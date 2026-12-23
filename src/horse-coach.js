import { random, sweep, clamp } from './rules.js'

export const radius=5.3, straight=62, half=straight+Math.PI*radius

// Shared by the animated hooves, sprung cab, loose wheel and their contacts.
export const coachBeat=1.29, cabRate=10, wheelRate=8, coachLifetime=2.6
export const wheelTravel=t=>1-(1-Math.min(t/1.78,1))**2
export function coachSlide(o,t){
  const slide=1-(1-Math.min(1,t/.93))**2
  const kick=o.loss?slide*o.loss.force:0
  const cab={x:o.pivot.x+kick*1.42*(o.loss?.dx||0),z:o.pivot.z+kick*1.42*(o.loss?.dz||0),yaw:o.yaw}
  return {cab,slide,kick}
}

// Parameterise both straights and both semicircles by distance. Keep
// yaw unwrapped so the inner and outer wheels keep their phase at a seam.
export function streetPoint(tile,distance){
  const turns=Math.floor(distance/half),s=distance-turns*half
  const side=turns%2 ? -1 : 1
  const turn=Math.max(0,s-straight)/radius
  return {
    x:tile.x+side*(Math.min(straight,s)-straight/2+radius*Math.sin(turn)),
    z:tile.z-side*radius*Math.cos(turn),
    yaw:Math.PI/2-turns*Math.PI-turn,
  }
}

export function seedCoach(tile){
  if(tile.kind!=='city'||tile.age!==1||tile.giants?.some(o=>o.type==='train'))return
  const r=random(tile.i+497,tile.j-823)
  const first=!tile.i&&!tile.j
  if(!first&&r()>.59)return
  const o={type:'coach',tile,color:0xc5283a,hit:false,y:0,h:2.69,
    offset:first?24:r()*half*2,speed:first?3.6:3.2+.74*r()}
  driveCoach(o,0)
  tile.movers.push(o)
}

export function driveCoach(o,t){
  if(o.hit)return
  const d=o.offset+t*o.speed
  const pivot=streetPoint(o.tile,d),rear=streetPoint(o.tile,d-1.92)
  const horse=streetPoint(o.tile,d+2.54)
  const yaw=(pivot.yaw+rear.yaw)/2
  Object.assign(o,{pivot,horse,yaw,distance:d})
  o.x=pivot.x+.56*Math.sin(yaw)
  o.z=pivot.z+.56*Math.cos(yaw)
  // Broad extent for a pressure front. Direct contacts use the separate
  // oriented volumes below, including the low gap between the shafts.
  o.w=2.38+6.72*Math.abs(Math.sin(yaw))
  o.d=2.38+6.72*Math.abs(Math.cos(yaw))
}

const zones=[
  // frame, lateral offset, lengthwise offset, width, depth, bottom, top, contact
  ['pivot',0,-1.34,1.55,2.2,.64,2.68,'coachCab'],
  ['pivot',0,.16,1.26,.94,.69,1.4,'coachSeat'],
  ['pivot',0,.21,.66,.62,1.4,2.54,'coachDriver'],
  ['pivot',0,-1.92,1.96,1.37,0,1.36,'coachRear'],
  ['front',0,0,1.94,.98,0,.98,'coachFront'],
  ['horse',0,0,.73,1.88,0,1.62,'coachHorse'],
  ['horse',0,1.09,.44,1.01,1.2,2.25,'coachHead'],
]

function localZones(o,p,visit){
  // The traces swing with the horse, independently of the rear axle.
  const dx=o.horse.x-o.pivot.x,dz=o.horse.z-o.pivot.z
  const length=Math.hypot(dx,dz),cos=dz/length,sin=dx/length
  const u=p.x-o.pivot.x,v=p.z-o.pivot.z
  for(const side of [-1,1])
    visit(u*cos-v*sin-side*.583,u*sin+v*cos-length*.5,.15,length,.66,1.13,cos,sin,'coachShaft')
  for(const [frame,X,Z,w,d,bottom,top,kind] of zones){
    const a=frame==='horse'?o.horse:o.pivot,yaw=frame==='pivot'?o.yaw:a.yaw
    const c=Math.cos(yaw),s=Math.sin(yaw),x=p.x-a.x,z=p.z-a.z
    visit(x*c-z*s-X,x*s+z*c-Z,w,d,bottom,top,c,s,kind)
  }
}

export function coachHit(o,p,dx,dz){
  let best=null
  localZones(o,p,(x,z,w,d,bottom,top,c,s,kind)=>{
    if(p.y>=top||p.y+1.8<=bottom)return
    const hit=sweep(x,z,dx*c-dz*s,dx*s+dz*c,{x:0,z:0,w,d})
    if(hit&&(!best||hit.t<best.t)){
      if(Math.abs(s)>Math.abs(c))hit.axis=hit.axis==='x'?'z':'x'
      hit.kind=kind
      best=hit
    }
  })
  if(best){best.x=p.x+dx*best.t;best.z=p.z+dz*best.t}
  return best
}

export function coachDistance(o,p){
  let closest=Infinity
  localZones(o,p,(x,z,w,d,bottom,top)=>{
    closest=Math.min(closest,Math.hypot(Math.max(0,Math.abs(x)-w/2),
      Math.max(0,Math.abs(z)-d/2),Math.max(0,p.y-top,bottom-p.y)))
  })
  return closest
}

function coachSound(p,onBreak,kind,at,height,weight=1,bank,source){
  if(!onBreak)return
  const x=at.x-p.x,z=at.z-p.z,d=Math.hypot(x,height-p.y,z)
  if(d<90)onBreak(kind,d,x*Math.cos(p.yaw)+z*Math.sin(p.yaw),weight,bank,source)
}

export function breakCoach(wave,o,dx,dz,reduced,p,onBreak,impact){
  if(o.hit)return false
  o.hit=true
  o.loss={start:wave.time,side:Math.sign(dx*Math.cos(o.yaw)-dz*Math.sin(o.yaw))||1,
    dx,dz,force:reduced?.42:1,elapsed:0,beat:Math.floor(o.distance/coachBeat)}
  wave.looseCoaches?.add(o)
  if(impact)coachSound(p,onBreak,'coachHit',impact,p.y,1,impact.kind,o)
  else coachSound(p,onBreak,'coach',o,1.2)
  wave.record?.(o)
  return true
}

export function runFree(o,time){
  const elapsed=Math.max(0,time-o.loss.start)
  const d=o.distance+elapsed*o.speed+1.85*(elapsed-(1-Math.exp(-3*elapsed))/3)
  const fade=clamp((coachLifetime-elapsed)/.64)
  return {elapsed,fade,d,horse:streetPoint(o.tile,d+2.54)}
}

// Only follow teams released by contact. The coach and horse diverge on a
// bend, so neither can use the location of the original impact for its tail.
export function updateLooseCoaches(wave,p,onBreak){
  for(const o of wave.looseCoaches){
    const loss=o.loss,t=wave.time-loss.start
    if(t>=coachLifetime || p.age!==1){
      wave.looseCoaches.delete(o)
      continue
    }
    const last=loss.elapsed
    loss.elapsed=t
    const {horse,d,fade}=runFree(o,wave.time)
    if(last<.16 && t>=.16)coachSound(p,onBreak,'coachCall',horse,1.91)
    // One double clop per diagonal plant. Do not replay missed strides.
    const beat=Math.floor(d/coachBeat)
    if(beat>loss.beat){
      loss.beat=beat
      coachSound(p,onBreak,'coachHoof',horse,.076,fade)
    }
    // The cab rocks on the axle twice before it stops sliding. The loose
    // rim hits the road at each zero of the bounce while it rolls onto its side.
    const body=Math.floor(t*cabRate/Math.PI),wheel=Math.floor(t*wheelRate/Math.PI)
    if(body<=2 && body>Math.floor(last*cabRate/Math.PI)){
      const {cab}=coachSlide(o,body*Math.PI/cabRate)
      const at={x:cab.x-1.34*Math.sin(o.yaw),z:cab.z-1.34*Math.cos(o.yaw)}
      coachSound(p,onBreak,'coachAxle',at,.68,(body===1?.79:.42)*(.45+.55*loss.force))
    }
    if(wheel<=4 && wheel>Math.floor(last*wheelRate/Math.PI)){
      const time=wheel*Math.PI/wheelRate,{cab}=coachSlide(o,time)
      const u=wheelTravel(time)*loss.force,c=Math.cos(o.yaw),s=Math.sin(o.yaw)
      const x=loss.side*(.921+u*2.72),z=-1.92+u*1.62
      const at={x:cab.x+c*x+s*z,z:cab.z-s*x+c*z}
      const weight=(.54+.46*loss.force)*[0,.93,.63,.46,.33][wheel]
      coachSound(p,onBreak,'carDrop',at,0,weight,wheel<=2?'coachWheelDrop':'coachRimDrop')
    }
  }
}
