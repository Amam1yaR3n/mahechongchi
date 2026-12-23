import { random } from './rules.js'
import { surfaceFeedback } from './surface.js'

// Sweep the runner's vertical capsule through the actual convex stones.
// Face planes stay in object space even as individual blocks detach.
export function rockHit(blocks,o,p,dx,dz,ds){
  if(o.hit || p.y>o.y+o.h || Math.hypot(p.x-o.x,p.z-o.z)>ds+o.w*.5+.4)return null
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  const X=(p.x-o.x)*c-(p.z-o.z)*sn,Y=p.y+.83-o.y,Z=(p.z-o.z)*c+(p.x-o.x)*sn
  const vx=dx*c-dz*sn,vz=dz*c+dx*sn
  let closest=null
  for(const part of o.parts){
    const {planes}=blocks[part[0]]
    let enter=0,exit=ds
    for(const {n,limit,pad} of planes){
      const gap=n.x*X+n.y*Y+n.z*Z-o.s*limit-pad,rate=n.x*vx+n.z*vz
      if(rate<0)enter=Math.max(enter,-gap/rate)
      else if(rate>0)exit=Math.min(exit,-gap/rate)
      else if(gap>0)exit=-1
      if(enter>exit)break
    }
    if(enter<=exit && (!closest || enter<closest.travel))closest={travel:enter,part}
  }
  return closest
}

// Distance to the closest surviving stone for the radial pressure pulse.
// Ignore any empty space between the surviving blocks.
export function rockDistance(blocks,o,p){
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  const X=(p.x-o.x)*c-(p.z-o.z)*sn,Y=p.y+1-o.y,Z=(p.z-o.z)*c+(p.x-o.x)*sn
  let nearest=Infinity
  for(const part of o.parts){
    const {planes,points}=blocks[part[0]]
    let distance=0
    for(const {n,limit} of planes){
      distance=Math.max(distance,n.x*X+n.y*Y+n.z*Z-limit*o.s-Math.abs(n.y))
    }
    // On a shallow flank the nearest face plane can extend far beyond
    // its rim. Also bound the front by the horizontal silhouette.
    if(points){
      const length=Math.hypot(X,Z)
      let edge=-Infinity
      for(const v of points)edge=Math.max(edge,X*v.x+Z*v.z)
      if(length>0)distance=Math.max(distance,length-o.s*edge/length)
    }
    nearest=Math.min(nearest,distance)
  }
  return nearest
}

const basalt=surfaceFeedback('plain',6)
const ash={...surfaceFeedback('plain',5),opacity:.64}
// Large pieces retain their faceted shape until they hit the terrain.
export function landRock(wave,world,b,reduced){
  const {x,z,color}=b,y=world.height(x,z),r=random(x*87,z*59)
  const a=r()*6.28,nx=Math.sin(a),nz=Math.cos(a)
  wave.impacts.dust.burst(x,y,z,nx,nz,nz,-nx,21,world.age===6?basalt:ash,.85,reduced,'collapse')
  for(let j=0;j<(reduced?3:10);j++){
    const u=r()*6.28,d=(.34+r()**2*1.33)*b.w,f=reduced?.53:1
    wave.chip(x,y+.5,z,Math.sin(u)*9*f,(4+r()*9)*f,Math.cos(u)*9*f,
      d,d*.67,d*1.3,color,r,y,'stone')
  }
  return {x,y,z}
}
