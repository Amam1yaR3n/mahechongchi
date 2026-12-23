import { clamp, random } from './rules.js'
import { smooth } from './motion.js'
import { elevation } from './terrain.js'
import { snowClearing } from './snow-clearing.js'

// The head pivots well forward of the shoulders. Reserve room for a
// sideways sweep of the long front horn even before the next step.
export function rhinoBounds(o){
  const c=Math.abs(Math.cos(o.yaw)),s=Math.abs(Math.sin(o.yaw))
  o.w=(3.8*c+9.7*s)*o.size
  o.d=(9.7*c+3.8*s)*o.size
  o.h=4.92*o.size
}
function pasture(tile,x,z,size){
  if(!snowClearing(tile,x,z,size,5*size))return false
  const y=elevation(tile.land,x,z)
  // Keep the shovel stroke clear of steep changes in the snow.
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    if(Math.abs(elevation(tile.land,x+4.4*size*Math.sin(a),z+4.4*size*Math.cos(a))-y)>.22*size)return false
  }
  return true
}
export function seedRhino(tile){
  if(tile.kind==='sea' || tile.kind==='desert')return
  const r=random(tile.i+1763,tile.j-3397)
  const occupied=tile.movers.some(o=>o.type==='animal' || o.type==='saberCat')
  if(r()>(occupied?.085:tile.kind==='plain'?.58:.27))return
  const size=.91+.28*r()
  for(let i=0;i<28;i++){
    const x=tile.x+58*r()-29,z=tile.z+58*r()-29
    if(Math.hypot(x,z-33)<17 ||
      tile.movers.some(a=>Math.hypot(x-a.x,z-a.z)<(a.size?7*a.size+9:10)) ||
      !pasture(tile,x,z,size))continue
    const offset=r()*8
    const o={type:'woollyRhino',tile,x,y:elevation(tile.land,x,z),z,size,yaw:r()*Math.PI*2,
      phase:offset,offset,path:r()<.5?1:-1,walk:0,stride:r(),hit:false}
    rhinoBounds(o)
    tile.movers.push(o)
    return
  }
}

// Pause before dipping the nose. The head sweeps past the midline,
// flicks snow aside, then comes up before the first hoof lifts.
export function forage(phase){
  const t=phase%8
  const down=smooth(.25,1.12,t)*(1-smooth(2.1,2.67,t))
  const sweep=smooth(1.16,2.17,t)
  return {down,turn:down*(.33-.76*sweep),walk:smooth(2.69,3.39,t)*(1-smooth(7.25,7.92,t))}
}
// Keep the warning footfall and the visible front hoof on the same phase.
export const stampDuration=.32
export function rhinoHoof(o,side,end,tuck,out){
  const front=end<0,x=side*(front?.747:.712),z=front?-1.284:1.391
  const u=(o.stride+(side>0?.5:0)+(front?.18:0))%1
  const swing=clamp((u-.68)/.32),lift=Math.sin(Math.PI*swing)*o.walk
  const stomp=front && side===o.alert?.side ? Math.sin(Math.PI*clamp(o.alert.age/stampDuration))*o.alert.strength : 0
  const reach=u<.68?u-.34:.34-.68*smooth(0,1,swing)
  out.x=x
  out.z=z
  out.lift=lift
  out.stomp=stomp
  out.Z=z+2.36*reach*(1-tuck)-stomp*.32-end*.26*tuck
  return out
}

export function stampPoint(o){
  const {x,Z,lift}=rhinoHoof(o,o.alert.side,-1,0,{})
  if(lift>1e-5)return
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw)
  const X=o.x+(x*c+Z*s)*o.size,z=o.z+(Z*c-x*s)*o.size
  const y=o.y+clamp((elevation(o.tile.land,X,z)-o.y)/o.size,-.37,.37)*o.size
  return {x:X,y,z}
}

export function amble(o,time){
  const dt=o.clock===undefined?0:clamp(time-o.clock,0,.1)
  o.clock=time
  if(o.flight)return
  const {tile,size}=o,alert=o.alert?.amount??0
  o.phase+=dt
  o.walk=forage(o.phase).walk*(1-alert)
  const travel=1.49*Math.sqrt(size)*dt*o.walk
  if(!travel)return
  const yaw=o.yaw+o.path*.061*travel
  const x=o.x-travel*Math.sin(yaw),z=o.z-travel*Math.cos(yaw)
  const edge=(x,z)=>Math.max(Math.abs(x-tile.x),Math.abs(z-tile.z))
  const close=tile.movers.some(a=>a!==o && !a.hit &&
    Math.hypot(x-a.x,z-a.z)<5*size+(a.size?4*a.size:1.5) &&
    (x-a.x)**2+(z-a.z)**2<(o.x-a.x)**2+(o.z-a.z)**2)
  if(close || edge(x,z)>Math.max(38,edge(o.x,o.z)) || !pasture(tile,x,z,size)){
    o.yaw+=o.path*.86*dt
    o.stride+=.46*dt
  }else{
    o.x=x
    o.z=z
    o.yaw=yaw
    o.y=elevation(tile.land,x,z)
    o.stride+=travel/(2.36*size)
  }
  rhinoBounds(o)
}
