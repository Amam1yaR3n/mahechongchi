import { clamp, random } from './rules.js'
import { elevation } from './terrain.js'
import { snowClearing as clear } from './snow-clearing.js'
import { smooth } from './motion.js'

export function saberBounds(o){
  const c=Math.abs(Math.cos(o.yaw)),s=Math.abs(Math.sin(o.yaw))
  o.w=(1.44*c+5.5*s)*o.size
  o.d=(5.5*c+1.44*s)*o.size
  o.h=2.76*o.size
}

export function seedSaber(tile){
  if(tile.kind==='sea' || tile.kind==='desert')return
  const r=random(tile.i-2657,tile.j+7129)
  const herd=tile.movers.some(o=>o.type==='animal')
  if(r()>(herd?.10:tile.kind==='forest'?.55:.41))return
  const size=.88+.32*r()
  for(let i=0;i<26;i++){
    const x=tile.x+60*r()-30,z=tile.z+60*r()-30
    if(Math.hypot(x,z-33)<12 || !clear(tile,x,z,size,4.2*size) ||
      tile.movers.some(o=>Math.hypot(x-o.x,z-o.z)<(o.size?7*o.size+6:8)))continue
    const offset=6.28*r()
    const o={type:'saberCat',tile,x,y:elevation(tile.land,x,z),z,size,yaw:6.28*r(),
      hit:false,phase:offset,offset,stride:r(),walk:1,path:r()>.5?-1:1,look:0,watch:0}
    saberBounds(o)
    tile.movers.push(o)
    return
  }
}

export function stalk(o,time,p){
  const dt=o.clock===undefined ? 0 : clamp(time-o.clock,0,.1)
  o.clock=time
  if(o.flight)return
  o.phase+=dt
  const {tile,size}=o,dx=p?p.x-o.x:40,dz=p?p.z-o.z:0
  const distance=Math.hypot(dx,dz),c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  const attention=1-smooth(6,14,distance)
  const turn=Math.atan2(sn*dz-c*dx,-sn*dx-c*dz)
  o.watch+=(attention-o.watch)*(1-Math.exp(-6*dt))
  o.look+=(attention*clamp(turn,-.8,.8)-o.look)*(1-Math.exp(-8*dt))
  const pause=Math.max(o.watch,o.alert?.amount??0)
  o.walk=smooth(-.9,-.16,Math.sin(o.phase*1.02))*(1-pause)
  const travel=1.84*Math.sqrt(size)*o.walk*dt
  const heading=o.yaw+o.path*.092*travel
  const x=o.x-travel*Math.sin(heading),z=o.z-travel*Math.cos(heading)
  const edge=(x,z)=>Math.max(Math.abs(x-tile.x),Math.abs(z-tile.z))
  const close=tile.movers.some(a=>a!==o && !a.hit &&
    Math.hypot(x-a.x,z-a.z)<(a.size?4*a.size+3:3.7) &&
    (x-a.x)**2+(z-a.z)**2<(o.x-a.x)**2+(o.z-a.z)**2)
  if(close || edge(x,z)>Math.max(39,edge(o.x,o.z)) || !clear(tile,x,z,size,2.74*size)){
    o.yaw+=o.path*dt*1.5
    o.stride+=dt*.65
    o.walk=0
  }else{
    o.x=x
    o.z=z
    o.yaw=heading
    o.stride+=travel/(2.08*size)
  }
  o.y=elevation(tile.land,o.x,o.z)
  saberBounds(o)
}
