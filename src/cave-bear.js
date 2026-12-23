import { clamp, random } from './rules.js'
import { smooth } from './motion.js'
import { elevation } from './terrain.js'
import { snowClearing } from './snow-clearing.js'

export const bearReach=4.12
export function bearBounds(o){
  const c=Math.abs(Math.cos(o.yaw)),s=Math.abs(Math.sin(o.yaw))
  const length=8.24-3.08*o.rear
  o.w=(3.7*c+length*s)*o.size
  o.d=(length*c+3.7*s)*o.size
  o.h=(4.18+2.86*Math.sin(o.rear*Math.PI*.5))*o.size
}

// Choose the quieter edges of fir groves and ice faces. Leave the
// open snow between the herds to the bigger grazers.
export function seedBear(tile){
  if(tile.kind==='sea' || tile.kind==='desert')return
  const r=random(tile.i-6871,tile.j+7849)
  const shelter=tile.kind==='forest'||tile.kind==='ridge'||tile.peaks.length
  const company=tile.movers.some(a=>a.type!=='person')
  if(r()>(shelter?(company?.135:.6):(company?.039:.18)))return
  const size=.9+.24*r()
  let site,best=Infinity
  for(let i=0;i<32;i++){
    const x=tile.x+64*r()-32,z=tile.z+64*r()-32
    if(Math.hypot(x,z-33)<19 ||
       tile.movers.some(a=>Math.hypot(x-a.x,z-a.z)<(a.size?7*a.size+10:12)) ||
       !snowClearing(tile,x,z,size,bearReach*size))continue
    let gap=Infinity
    for(const a of tile.objects)if(a.type==='tree' || a.h>1)
      gap=Math.min(gap,Math.hypot(x-a.x,z-a.z)-a.w*.65)
    for(const {bounds:{min,max}} of tile.peaks)
      gap=Math.min(gap,Math.hypot(Math.max(0,min.x-x,x-max.x),Math.max(0,min.z-z,z-max.z)))
    const score=Math.abs(9-gap)
    if(!site || score<best){site={x,z};best=score}
    if(score<1.4)break
  }
  if(!site)return
  const {x,z}=site,offset=r()*12
  const o={type:'caveBear',tile,x,y:elevation(tile.land,x,z),z,yaw:r()*Math.PI*2,size,
    phase:offset,offset,path:r()<.5?-1:1,stride:r(),watch:0,walk:0,rear:rise(offset),hit:false}
  bearBounds(o)
  tile.movers.push(o)
}

// Both heels settle before the spine rotates. Lower the wrists to
// the snow before the next stride, even after an interrupted stand.
function rise(t){
  return smooth(.36,1.53,t)*(1-smooth(3.56,4.58,t))
}
// Rendering and the first load-bearing paw after a warning share this stride.
export function bearStep(o,side,front,out){
  const phase=(o.stride+(side<0?.5:0)+(front?.84:0))%1
  const swing=clamp((phase-.63)/.37)
  out.x=side*(front?.779:.663)
  out.lift=Math.sin(Math.PI*swing)*o.walk
  out.z=(front?-1.223:1.052)+(phase<.63?phase-.315:.315-.63*smooth(0,1,swing))*2.13*o.walk
  return out
}

const frontPose={}
export function bearSetDown(o){
  const a=o.alert
  // At .02 the wrist has settled to within a few mm of the snow.
  if(!a.raised || a.planted || o.rear>.02)return
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw)
  let x=0,y=0,z=0,n=0
  for(const side of [-1,1]){
    const pose=bearStep(o,side,true,frontPose)
    if(pose.lift>1e-5)continue
    const X=o.x+(pose.x*c+pose.z*s)*o.size,Z=o.z+(pose.z*c-pose.x*s)*o.size
    x+=X
    z+=Z
    y+=o.y+clamp((elevation(o.tile.land,X,Z)-o.y)/o.size,-.38,.38)*o.size
    n++
  }
  if(!n)return
  a.planted=true
  return {x:x/n,y:y/n,z:z/n}
}

export function lumber(o,time,p){
  const dt=o.clock===undefined?0:clamp(time-o.clock,0,.1)
  o.clock=time
  if(o.flight)return
  const {x,z,yaw,tile,size}=o
  o.phase+=dt
  const t=(o.phase-(o.cycleStart??0))%12
  const dx=(p?.x??x+40)-x,dz=(p?.z??z)-z,c=Math.cos(yaw),s=Math.sin(yaw)
  const interest=(1-smooth(7,19,Math.hypot(dx,dz)))*smooth(-3,1,-s*dx-c*dz)
  const bearing=clamp(Math.atan2(s*dz-c*dx,-s*dx-c*dz),-.53,.53)
  o.watch+=(interest*bearing-o.watch)*(1-Math.exp(-4*dt))
  const alarm=o.alert?.amount??0
  const standing=rise(t),target=Math.max(standing,.72*alarm)
  o.rear+=clamp(target-o.rear,-1.56*dt,1.5*dt)
  if(.72*alarm>standing && o.rear>.04)o.alert.raised=true
  o.walk=smooth(4.64,5.35,t)*(1-smooth(11.18,11.95,t))*(1-alarm)*(1-smooth(0,.11,o.rear))
  const step=o.walk*dt*1.74*Math.sqrt(size)
  if(step){
    const heading=yaw+step*o.path*.09
    const X=x-step*Math.sin(heading),Z=z-step*Math.cos(heading)
    const edge=(u,v)=>Math.max(Math.abs(u-tile.x),Math.abs(v-tile.z))
    const close=tile.movers.some(a=>a!==o && !a.hit &&
      Math.hypot(X-a.x,Z-a.z)<4*size+(a.size?4*a.size:2) &&
      (X-a.x)**2+(Z-a.z)**2<(x-a.x)**2+(z-a.z)**2)
    if(close || edge(X,Z)>Math.max(38,edge(x,z)) ||
        !snowClearing(tile,X,Z,size,bearReach*size)){
      o.yaw+=o.path*dt*.85
      o.stride+=dt*.45
    }else{
      o.x=X
      o.z=Z
      o.y=elevation(tile.land,X,Z)
      o.yaw=heading
      o.stride+=step/(2.13*size)
    }
  }
  bearBounds(o)
}
