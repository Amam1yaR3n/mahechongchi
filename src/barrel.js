import { clamp, random, sweep } from './rules.js'

// The same meridian drives the coopered staves and the ground contact.
export const count=14, arc=2*Math.PI/count, half=.765, belly=.57
export const profile=[[0,belly],[.251,.563],[.482,.522],[.653,.477],[half,.447]]
export function radius(h){
  const y=Math.abs(h)
  for(let i=1;i<profile.length;i++){
    const [a,r]=profile[i-1],[b,s]=profile[i]
    if(y<=b)return r+(s-r)*(y-a)/(b-a)
  }
  return profile.at(-1)[1]
}
export const hoops=[-.661,-.251,.251,.661].map(y=>{
  const width=Math.abs(y)>.5 ? .091 : .112
  return {y,width,radius:radius(Math.abs(y)-width/2)+.032}
})
export const rim=hoops[1].radius
export const tipTime=.54, rollTime=1.46
const chord=2*rim*Math.sin(arc/2)

// Keep one unobstructed rolling lane along the factory front. The two
// stationary installations each occupy at most one of four quadrants.
export function seedBarrel(tile){
  if(tile.age!==1||tile.kind!=='city')return
  const first=!tile.i&&!tile.j,r=random(tile.i-871,tile.j+1263)
  // Prefer an empty loading apron to a third piece of equipment.
  const occupied=[tile.waterTower,tile.boiler].filter(Boolean)
  const spare=!occupied.length&&!tile.movers.some(o=>o.motor||o.type==='coach'||o.type==='coalWagon')
  const chance=spare ? .72 : [.51,.29,.12][occupied.length]
  if(!first&&r()>chance)return
  const seats=[[1,-1],[-1,1],[-1,-1],[1,1]].filter(([side,front])=>
    !occupied.some(o=>o.front===front&&(o.x-tile.x)*side>0))
  const [side,front]=seats[first?0:Math.floor(r()*seats.length)]
  const x=tile.x+side*(first?31.2:26.9+r()*12.43),z=tile.z-front*12.37
  const o={type:'barrel',tile,x,y:.031,z,front,yaw:front===1?0:Math.PI,
    w:2*rim,h:2*half,d:2*rim,color:0xce712d,hit:false}
  tile.barrel=o
  tile.objects.push(o)
}

const face=Math.cos(arc/2)
// The stave seams straddle a flat on the hoop. Account for the bevels
// at the ends of both materials, especially near the initial tipping point.
const edges=profile.map(([h,r])=>[h,r-.013*Math.sin(arc/2)])
for(const band of hoops.slice(2)){
  const h=band.y+band.width/2
  edges.push([h,(band.radius-.008)*face],[h-.011,band.radius*face])
}

// Integrate the support function piecewise. At every angle the centre
// pivots about the actual stave or band edge touching the pavement.
export function tipSupport(angle){
  let y=0,z=0,lo=0
  for(const [h,r] of edges){
    let a=0,b=angle
    for(const [H,R] of edges){
      if(H===h&&R===r)continue
      if(R>r)b=Math.min(b,Math.atan((h-H)/(R-r)))
      else if(R<r)a=Math.max(a,Math.atan((H-h)/(r-R)))
    }
    if(b>a)z+=h*(Math.sin(b)-Math.sin(a))+r*(Math.cos(a)-Math.cos(b))
    y=Math.max(y,h*Math.cos(angle)+r*Math.sin(angle))
    lo=Math.max(lo,h*Math.sin(angle)+r*Math.cos(angle))
  }
  return {y,z,extent:lo}
}

const tipped=tipSupport(Math.PI*.5)

// Roll from flat to flat instead of sliding a rotating cylinder. One
// polygon edge travels exactly one chord along the ground per step.
export function barrelPose(o,time){
  const t=o.tumble
  if(!t)return {x:o.x,y:half,z:o.z,pitch:0,spin:0,extent:rim}
  const dt=Math.max(0,time-t.start)
  const u=clamp(dt/tipTime),angle=Math.PI*.5*u*(.56+.44*u)
  const pivot=u===1?tipped:tipSupport(angle)
  const v=clamp((dt-tipTime)/rollTime)
  const steps=t.steps*v*(2-v),n=Math.floor(steps)
  const phase=Math.asin((steps-n-.5)*chord/rim)
  const spin=t.side*t.end*((n+.5)*arc+phase)
  return {x:t.x+t.side*steps*chord,z:t.z-t.end*pivot.z,
    y:v?rim*Math.cos(phase):pivot.y,extent:pivot.extent,pitch:-o.front*t.end*angle,spin}
}

export function rollBarrel(o,time){
  if(!o.tumble||o.hit||o.resting)return
  const pose=barrelPose(o,time)
  o.x=pose.x;o.z=pose.z
  o.h=pose.y*2;o.d=pose.extent*2
  o.resting=time>=o.tumble.start+tipTime+rollTime
}

export function barrelContact(o,p,dx,dz,time){
  const y=p.y-o.y
  if(o.hit||y>=o.h||Math.abs(p.x-o.x)>1+Math.abs(dx)||Math.abs(p.z-o.z)>1.31+Math.abs(dz))return null
  if(o.tumble){
    const h=Math.max(0,y-o.h/2)
    const width=o.resting?Math.sqrt(Math.max(0,rim*rim-h*h)):rim
    const hit=sweep(p.x,p.z,dx,dz,{x:o.x,z:o.z,w:width*2,d:o.d})
    if(hit){
      const tipped=o.resting||Math.abs(barrelPose(o,time??o.tumble.start).pitch)>=Math.PI/4
      hit.kind=tipped&&hit.axis==='z'?'barrelHead':'barrelBand'
    }
    return hit
  }
  // Circular swept contact leaves the empty diagonal corners passable.
  const x=p.x-o.x,z=p.z-o.z,dot=x*dx+z*dz,v=dx*dx+dz*dz
  if(dot>=0)return null
  const low=Math.max(0,y-half)
  let r=radius(low),kind='barrelLip'
  for(const band of hoops)if(band.y+band.width/2>low&&band.radius>r){
    r=band.radius
    kind='barrelBand'
  }
  const det=dot*dot-v*(x*x+z*z-(r+.3)**2)
  if(det<0)return null
  const t=Math.max(0,(-dot-Math.sqrt(det))/v)
  return t<=1?{t,kind,axis:Math.abs(x+t*dx)>Math.abs(z+t*dz)?'x':'z'}:null
}

export function barrelDistance(o,p){
  const x=Math.abs(p.x-o.x),z=Math.abs(p.z-o.z),y=Math.max(0,p.y-o.y-o.h)
  if(!o.tumble)return Math.hypot(Math.max(0,Math.hypot(x,z)-rim),y)
  return Math.hypot(Math.max(0,x-rim),Math.max(0,z-o.d/2),y)
}

export function strikeBarrel(world,o,split,dx,dz,reduced,offset=0){
  if(o.hit||!split&&o.tumble)return false
  const wave=world.pressure,start=wave.time
  if(split){
    o.loss={start,pose:barrelPose(o,start),dx,dz,reduced}
    o.hit=true
    wave.record?.(o)
  }else{
    const side=Math.sign(dx-.97*offset)||o.front
    const end=Math.abs(dz)>.18?-Math.sign(dz):o.front
    o.tumble={start,x:o.x,z:o.z,side,end,steps:reduced?6:11}
  }
  wave.activeBarrels?.add(o)
  world.dirty=true
  return true
}
