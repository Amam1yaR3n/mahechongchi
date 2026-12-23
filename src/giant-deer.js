import { clamp, random } from './rules.js'
import { elevation } from './terrain.js'
import { smooth } from './motion.js'
import { snowClearing } from './snow-clearing.js'

// Include the sweep of either antler when the head turns. Only the
// broad phase uses this envelope. Contact uses the individual tines.
export const stagReach=5.65
const runLength=6

// Camps and icicles are placed after the deer. Keep the entire first
// stride corridor clear, including the sweep of the turning antlers.
export function blocksDeerRun(o,x,z,width){
  if(o.type!=='giantDeer')return false
  const dx=-Math.sin(o.yaw),dz=-Math.cos(o.yaw)
  const u=x-o.x,v=z-o.z
  const along=clamp(u*dx+v*dz,0,runLength*o.size)
  return Math.hypot(u-dx*along,v-dz*along)<stagReach*o.size+.65*width
}

function space(tile,x,z,size){
  return snowClearing(tile,x,z,size,stagReach*size)
}

export function seedDeer(tile){
  if(tile.kind==='sea' || tile.kind==='desert')return
  const r=random(tile.i+3707,tile.j-9301)
  const occupied=tile.movers.some(v=>v.type!=='person')
  const grove=tile.kind==='forest' || tile.land?.inland
  if(r()>(occupied?(grove?.26:.093):(grove?.78:.56)))return
  const size=.88+.26*r()
  for(let i=0;i<38;i++){
    const x=tile.x+(r()-.5)*62,z=tile.z+(r()-.5)*62,yaw=2*Math.PI*r()
    if(Math.hypot(x,z-33)<16 ||
      tile.movers.some(v=>Math.hypot(x-v.x,z-v.z)<(v.size?7*v.size+10:10)) ||
      !space(tile,x,z,size))continue
    // Start on a clear run rather than immediately turning into a trunk.
    const dx=-Math.sin(yaw)*size,dz=-Math.cos(yaw)*size
    if(!space(tile,x+dx*runLength/2,z+dz*runLength/2,size) ||
       !space(tile,x+dx*runLength,z+dz*runLength,size))continue
    const offset=r()*7
    tile.movers.push({type:'giantDeer',tile,x,z,y:elevation(tile.land,x,z),size,yaw,
      w:2*stagReach*size,d:2*stagReach*size,h:7.25*size,hit:false,
      offset,phase:offset,stride:r(),path:r()<.5?-1:1,walk:0,look:0,watch:0})
    return
  }
}

export const braceEnd=.65
export const deerBrace=o=>o.alert?o.alert.amount*(1-smooth(.26,braceEnd,o.alert.age)):0

// Diagonal pairs share a stride. A forehoof can still be swinging
// when the raised shoulders have returned to their neutral position.
export function deerStep(o,side,end,out){
  const phase=(o.stride+(end===side?.5:0))%1
  const swing=clamp((phase-.54)/.46)
  out.x=side*(end<0?.401:.39)
  out.z=end<0?-1.019:1.068
  out.lift=Math.sin(swing*Math.PI)*o.walk
  out.step=phase<.54?phase-.27:.27-.54*smooth(0,1,swing)
  return out
}

const frontPose={}
export function deerFootfall(o){
  const a=o.alert
  if(a.age<braceEnd || a.planted===3)return
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw)
  let x=0,y=0,z=0,count=0
  for(const side of [-1,1]){
    const bit=side<0?1:2
    if(a.planted&bit)continue
    const pose=deerStep(o,side,-1,frontPose)
    if(pose.lift>1e-5)continue
    const Z=pose.z+3.04*pose.step
    const X=o.x+(pose.x*c+Z*s)*o.size,W=o.z+(Z*c-pose.x*s)*o.size
    x+=X
    z+=W
    y+=o.y+clamp((elevation(o.tile.land,X,W)-o.y)/o.size,-.4,.4)*o.size
    count++
    a.planted|=bit
  }
  if(count)return {x:x/count,y:y/count,z:z/count,count}
}

export function trot(o,time,p){
  const dt=o.clock===undefined?0:clamp(time-o.clock,0,.1)
  o.clock=time
  if(o.flight)return
  const {tile,x,z,size}=o
  o.phase+=dt
  const dx=p?p.x-x:40,dz=p?p.z-z:0
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw)
  const attention=1-smooth(6,17,Math.hypot(dx,dz))
  // Turn both ears first. The heavier rack follows with a short lag.
  o.watch+=(attention-o.watch)*(1-Math.exp(-10*dt))
  const bearing=Math.atan2(s*dz-c*dx,-s*dx-c*dz)
  o.look+=(clamp(bearing,-.67,.67)*attention-o.look)*(1-Math.exp(-4*dt))
  o.walk=smooth(-.74,.08,Math.sin(o.phase*.92))*(1-o.watch)*(1-(o.alert?.amount??0))
  const step=3.28*o.walk*dt*Math.sqrt(size)
  if(!step)return
  const heading=o.yaw+step*o.path*.086
  const u=x-step*Math.sin(heading),v=z-step*Math.cos(heading)
  const edge=(X,Z)=>Math.max(Math.abs(X-tile.x),Math.abs(Z-tile.z))
  const crowd=tile.movers.some(a=>a!==o && !a.hit &&
    Math.hypot(a.x-u,a.z-v)<4.9*size+(a.size?3.7*a.size:1.7) &&
    (u-a.x)**2+(v-a.z)**2<(x-a.x)**2+(z-a.z)**2)
  if(crowd || edge(u,v)>Math.max(38,edge(x,z)) || !space(tile,u,v,size)){
    o.yaw+=1.48*o.path*dt
    o.stride+=dt*.66
    return
  }
  o.x=u
  o.z=v
  o.y=elevation(tile.land,u,v)
  o.yaw=heading
  o.stride+=step/(3.04*size)
}
