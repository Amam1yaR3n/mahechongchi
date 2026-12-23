import { Matrix4, Vector3, Float32BufferAttribute } from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { random, clamp } from './rules.js'
import { elevation, faultDistance, GRAVITY } from './terrain.js'
import { smooth } from './motion.js'
import { directSpeed } from './impact-speed.js'

// A slightly pinched foot and a broad crown. Staggering the parallels
// keeps the highlights broken into broad, triangular facets.
const shell=[],mouth=[]
function ring(points,y,r,count,offset,jitter){
  for(let i=0;i<count;i++){
    const a=i*2*Math.PI/count+offset
    const size=r*(1+jitter*Math.sin(a*3+offset)*Math.cos(2*a))
    points.push(new Vector3(size*Math.sin(a),y,size*Math.cos(a)))
  }
}
for(const [y,r,offset] of [[0,.79,0],[.17,.962,.18],[.37,1,.04],[.61,.94,.25],[.81,.741,.08],[.949,.407,.27]])
  ring(shell,y,r,13,offset,.025)
shell.push(new Vector3(.044,1,-.03))
ring(mouth,-.22,3.8,12,.2,.12)
ring(mouth,.07,3.43,12,0,.11)
ring(mouth,.15,2.28,12,.21,.05)
mouth.push(new Vector3(0,.17,0))
export const bubbleFilm=new ConvexGeometry(shell)
export const bubblePool=new ConvexGeometry(mouth)
// Each vertex has a release time. The same tear line clips the film
// and launches its droplets, including on a tilted or compressed bubble.
function release(x,y,z){
  return (1-y)/(.98+.12*Math.sin(8*x-5*z)+.085*Math.sin(10*z))
}
const {position}=bubbleFilm.attributes
const times=[]
for(let i=0;i<position.count;i++)times.push(release(position.getX(i),position.getY(i),position.getZ(i)))
bubbleFilm.setAttribute('releaseTime',new Float32BufferAttribute(times,1))
const planes=[]
for(let i=0;i<bubbleFilm.attributes.position.count;i+=3){
  const n=new Vector3().fromBufferAttribute(bubbleFilm.attributes.normal,i)
  const p=new Vector3().fromBufferAttribute(bubbleFilm.attributes.position,i)
  planes.push({n,d:n.dot(p)})
}

export function seedBubble(tile){
  const r=random(tile.i+4651,tile.j-944)
  const busy=tile.plate || tile.iron || tile.columns.length
  if(tile.fountain || tile.kind==='desert' || r()>(busy ? .185 : .54))return
  for(let j=0;j<32;j++){
    const x=tile.x+60*r()-30,z=tile.z+60*r()-30
    if(faultDistance(x,z)>.12)continue
    const s=.79+r()*.43,y=elevation(tile.land,x,z)
    if(Math.hypot(x,z-33)<12*s ||
       tile.columns.some(a=>Math.hypot(x-a.x,z-a.z)<a.w*.59+6*s) ||
       tile.objects.some(a=>Math.hypot(x-a.x,z-a.z)<.75*a.w+7*s) ||
       tile.giants?.some(a=>Math.hypot(x-a.x,z-a.z)<a.radius+7*s))continue
    const yaw=r()*2*Math.PI,c=Math.cos(yaw),sn=Math.sin(yaw)
    if(mouth.some(v=>Math.abs(elevation(tile.land,x+s*(c*v.x+sn*v.z),z+s*(c*v.z-sn*v.x))-y)>.12*s))continue
    const period=4.1+r()*1.52
    tile.bubble={type:'magmaBubble',x,y,z,yaw,s,tile,period,phase:r()*period,w:6*s,d:6*s,h:4.53*s,hit:false}
    tile.objects.push(tile.bubble)
    return
  }
}

// Seconds since the last spontaneous rupture. Only an intact film can
// catch a foot or a pressure front. A passing foot flattens and tilts it.
function elapsed(o,time){
  return (time+o.phase)%o.period
}
const flexRate=11,flexLife=.76
function inflate(o,t,time,reduced){
  const u=smooth(.91,o.period-.67,t)
  const wobble=(reduced ? .24 : 1)*Math.sin(t*15)*smooth(.73,1,u)
  const f=o.flex,age=f?time-f.time:Infinity
  const push=age>=0 && age<flexLife ? Math.sin(flexRate*age)*Math.exp(-4*age)*(reduced ? .48 : 1) : 0
  const h=(.16+u*(4.02+wobble*.094))*(1-.67*push)
  return {h:o.s*h,r:o.s*(1.02+1.53*Math.sqrt(u)+.52*push-.032*wobble),
    x:f?f.dx*push*h*o.s*.8:0,z:f?f.dz*push*h*o.s*.8:0}
}
export function bubbleShape(o,time,reduced){
  const t=elapsed(o,time)
  return o.hit || t<.91 ? null : inflate(o,t,time,reduced)
}

// Transform the exact face planes, including the sideways lean. For
// a radial pulse return separation; for a stride clip the swept capsule.
function contact(o,form,p,dx,dz,ds){
  if(!form)return Infinity
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  const X=p.x-o.x,Y=p.y+.83-o.y-.12*o.s,Z=p.z-o.z
  let start=0,end=ds,gap=0
  for(const {n,d} of planes){
    const x=(n.x*c+n.z*sn)/form.r,z=(n.z*c-n.x*sn)/form.r
    const y=(n.y-x*form.x-z*form.z)/form.h
    const length=Math.hypot(x,y,z)
    const offset=x*X+y*Y+z*Z-d-.54*Math.abs(y)-.29*length
    if(ds===undefined){
      gap=Math.max(gap,offset/length)
      continue
    }
    const rate=x*dx+z*dz
    if(rate<0)start=Math.max(start,-offset/rate)
    else if(rate>0)end=Math.min(end,-offset/rate)
    else if(offset>0)return Infinity
    if(start>end)return Infinity
  }
  return ds===undefined?gap:start
}
export function bubbleDistance(o,p,time,reduced){
  return contact(o,bubbleShape(o,time,reduced),p)
}

// Use the current film, including a temporary lean, before it disappears.
const strength=form=>.64+.36*clamp((form.h+.5*form.r)/5.45)
function cue(onBreak,p,kind,x,y,z,weight){
  if(!onBreak)return
  x-=p.x
  z-=p.z
  const distance=Math.hypot(x,y-p.y,z)
  if(distance<90)onBreak(kind,distance,x*Math.cos(p.yaw)+z*Math.sin(p.yaw),weight)
}
export function popBubble(wave,o,dx,dz,reduced,listener,onBreak){
  const form=bubbleShape(o,wave.time,reduced)
  if(!form)return false
  o.burst={form,time:wave.time,dx,dz}
  o.hit=true
  wave.bubbleContacts?.add(o)
  wave.record?.(o)
  cue(onBreak,listener,'magmaBubble',o.x+form.x,o.y+.12*o.s+form.h,o.z+form.z,strength(form))
  return true
}
export function crossBubble(wave,o,p,dx,dz,ds,kmh,reduced,sound){
  if(o.hit || Math.hypot(o.x-p.x,o.z-p.z)>ds+4*o.s)return false
  const form=bubbleShape(o,wave.time,reduced)
  if(contact(o,form,p,dx,dz,ds)>ds)return false
  if(kmh>=directSpeed.magmaBubble){
    if(!popBubble(wave,o,dx,dz,reduced))return false
    sound?.bubbleHit?.(true,strength(form))
    return true
  }
  if(!o.flex || wave.time-o.flex.time>.8){
    o.flex={time:wave.time,dx,dz}
    wave.bubbleContacts?.add(o)
    sound?.bubbleHit?.(false,strength(form))
  }
  return false
}

const shear=new Matrix4()
function filmPose(o,form,open,dx,dz){
  const {x,y,z,s,yaw}=o
  const r=form.r*(1+open*.22),h=form.h*(1-.83*open)
  const c=Math.cos(yaw),sn=Math.sin(yaw)
  const leanX=(form.x+open*s*dx)*(1-open),leanZ=(form.z+open*s*dz)*(1-open)
  return shear.set(r*c,leanX,r*sn,x, 0,h,0,y+.12*s, -r*sn,leanZ,r*c,z, 0,0,0,1)
}
function film(b,o,form,open,dx,dz){
  b.transform=filmPose(o,form,open,dx,dz)
  // The red instance channel carries the retreat of the torn edge.
  b.put('bubbleFilm',0,0,0,1,1,1,Math.round(open*255)<<16)
  b.transform=null
}

// Drops leave successive heights as the tear runs down the film. Each
// one follows a ballistic path and turns its long axis into the velocity.
const origin=new Vector3(),drop={}
function dropPose(o,form,t,dx,dz,force,i){
  const v=shell[13*(2+i%4)+(i*5)%13]
  const u=release(v.x,v.y,v.z),age=t-.23*u
  if(age<0)return
  const a=o.yaw+Math.atan2(v.x,v.z)
  origin.copy(v).applyMatrix4(filmPose(o,form,u,dx,dz))
  const speed=force*(4.8+2.4*Math.cos(i*1.9))
  const vx=speed*Math.sin(a)+dx*force*8,vz=speed*Math.cos(a)+dz*force*8
  const vy=force*(7.2+4.8*Math.sin(i*1.54))
  drop.x=origin.x+age*vx
  drop.z=origin.z+age*vz
  drop.y=origin.y+age*(vy-.5*GRAVITY*age)
  drop.floor=elevation(o.tile.land,drop.x,drop.z)
  drop.vx=vx
  drop.vz=vz
  drop.fall=vy-GRAVITY*age
  drop.age=age
  return drop
}
const sprayForce=(o,form,reduced)=>(reduced ? .57 : 1)*Math.sqrt(o.s)*(.52+.48*form.h/(4.18*o.s))
function spray(b,o,form,t,dx,dz,reduced){
  const force=sprayForce(o,form,reduced)
  for(let i=0;i<26;i+=reduced?3:1){
    const bead=dropPose(o,form,t,dx,dz,force,i)
    if(!bead || bead.y<=bead.floor)continue
    const {x,y,z,age,vx,vz,fall}=bead
    const w=(.19+.14*Math.cos(i*3.7))*o.s
    const length=w*(1.38+2.6*(1-smooth(0,.12,age)))+.014*Math.abs(fall)
    b.put('meltBead',x,y,z,w,length,w,fall>0?0xffba2d:0xff5d0c,
      Math.atan2(vx,vz),Math.atan2(Math.hypot(vx,vz),fall))
  }
}

// Only player contacts need follow-up audio. Natural cycles never enter this set.
export function updateBubbleContacts(wave,p,reduced,onBreak){
  for(const o of wave.bubbleContacts){
    const t=wave.time-(o.burst??o.flex).time
    if(o.burst){
      // Bead zero is the widest in both visual modes. Track its true path
      // even when the camera does not render the spray.
      if(t<.91){
        const {form,dx,dz}=o.burst
        const bead=dropPose(o,form,t,dx,dz,sprayForce(o,form,reduced),0)
        if(!bead || bead.y>bead.floor)continue
        cue(onBreak,p,'bubbleDrop',bead.x,bead.floor,bead.z,.51*strength(form))
      }
    }else{
      // The damped sine first crosses its rest position at pi/11.
      const form=bubbleShape(o,wave.time,reduced)
      if(form && t<Math.PI/flexRate)continue
      if(form && t<flexLife)cue(onBreak,p,'bubbleReturn',o.x+form.x,o.y+.12*o.s+form.h,o.z+form.z,strength(form)*(reduced?.72:1))
    }
    wave.bubbleContacts.delete(o)
  }
}

export function drawBubble(b,o,time,reduced,icon=false,far=false){
  const t=icon?o.period-.31:o.hit?time-o.burst.time:elapsed(o,time)
  const heat=o.hit?1-smooth(.34,1.29,t):1
  if(!heat)return
  const {x,y,z,s,yaw}=o
  const scale=s*heat*(1+.13*Math.sin(t*14)*Math.exp(-4*t))
  const live=t>=.91 && !o.hit ? inflate(o,t,time,reduced) : null
  // Follow the contact ring as the foot of the film widens.
  const rim=live ? Math.round(255*clamp(live.r*.84/(3*scale))) : 0
  const ripple=Math.round(255*clamp(t/.9))
  b.put('bubblePool',x,y,z,scale,s*heat,scale,(ripple<<16)|(rim<<8),yaw)
  if(t>=.91){
    if(live)film(b,o,live,0,0,0)
    return
  }
  const {dx,dz,form}=o.burst ?? {dx:0,dz:0,form:inflate(o,o.period,time-t,reduced)}
  if(t<.23)film(b,o,form,t/.23,dx,dz)
  if(!far)spray(b,o,form,t,dx,dz,reduced)
}
