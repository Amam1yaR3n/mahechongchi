import { Euler, Matrix4, Quaternion, Triangle, Vector3 } from 'three'
import { random } from './rules.js'
import { shoreDistance, GRAVITY } from './terrain.js'
import { directSpeed } from './impact-speed.js'
import { floeShapes } from './floe-model.js'

const angles=new Euler(),size=new Vector3(),point=new Vector3()
function pose(o,time,reduced){
  const t=time*1.46+o.phase,f=reduced?.22:1
  const heave=.047*f*Math.sin(t)+o.dip
  const pitch=.012*f*Math.cos(.91*t)+o.pitch
  const roll=.009*f*Math.sin(.84*t)+o.roll
  o.rotation.setFromEuler(angles.set(pitch,o.yaw,roll,'YXZ'))
  o.frame.compose(point.set(o.x,heave*o.s,o.z),o.rotation,size.setScalar(o.s))
  for(const part of o.parts){
    for(let i=0;i<part.source.length;i++)part.points[i].copy(part.source[i]).applyMatrix4(o.frame)
    part.centre.copy(floeShapes[part.name].pivot).applyMatrix4(o.frame)
  }
}

export function seedFloe(tile){
  if(tile.kind!=='sea' || tile.grid?.inland)return
  const r=random(tile.i-9213,tile.j+1897)
  if(r()>(tile.peaks.length?.53:.87))return
  for(let i=0;i<24;i++){
    const x=tile.x+r()*46-23,z=tile.z+r()*46-23,s=.83+.34*r(),yaw=(r()-.5)*2.9
    if(shoreDistance(tile.grid,x,z)<16*s || tile.objects.some(v=>Math.hypot(x-v.x,z-v.z)<10*s+v.w*.6))continue
    if(tile.peaks.some(({bounds:{min,max}})=>Math.hypot(Math.max(0,min.x-x,x-max.x),Math.max(0,min.z-z,z-max.z))<10*s))continue
    const c=Math.cos(yaw),sn=Math.sin(yaw)
    if(Object.values(floeShapes).some(shape=>shape.crown.some(p=>
      shoreDistance(tile.grid,x+s*(p.x*c+p.z*sn),z+s*(p.z*c-p.x*sn))<6)))continue
    const parts=Object.entries(floeShapes).map(([name,shape])=>{
      const source=[...new Set(shape.faces.flat())],points=source.map(()=>new Vector3())
      const vertices=new Map(source.map((v,i)=>[v,points[i]]))
      return {name,source,points,centre:new Vector3(),faces:shape.faces.map(face=>new Triangle(...face.map(v=>vertices.get(v))))}
    })
    const o={type:'floe',tile,x,y:0,z,s,yaw,phase:r()*6.28,frame:new Matrix4(),rotation:new Quaternion(),
      pitch:0,roll:0,dip:0,vp:0,vr:0,vy:0,w:15*s,d:15*s,h:1.42*s,parts,hit:false}
    pose(o,0,false)
    tile.objects.push(o)
    tile.floe=o
    return
  }
}

export function drawFloe(batch,o,icon=false){
  if(o.hit)return
  if(!icon && o.parts.length===3){
    batch.put('iceLead',o.x,.021,o.z,o.s,1,o.s,0xffffff,o.yaw)
    batch.put('floeFlakes',o.x,0,o.z,o.s,o.s,o.s,0xffffff,o.yaw)
  }
  batch.transform=o.frame
  for(const part of o.parts)batch.put(part.name,0,0,0,1,1,1,0xffffff)
  batch.transform=null
}

// Barycentric projection uses the same moving triangles as the mesh,
// including the shallow basin, sloping lip and recessed fracture lines.
export function floeHeight(o,x,z,sample){
  if(!o || o.hit || Math.abs(x-o.x)>8*o.s || Math.abs(z-o.z)>8*o.s)return 0
  for(const part of o.parts)for(let i=0;i<part.faces.length;i++){
    const {a,b,c}=part.faces[i]
    const X=x-a.x,Z=z-a.z,ux=b.x-a.x,uz=b.z-a.z,vx=c.x-a.x,vz=c.z-a.z
    const area=uz*vx-ux*vz
    const u=Z*vx-X*vz,v=X*uz-Z*ux
    if(u>=-1e-8 && v>=-1e-8 && u+v<=area+1e-8){
      if(sample)sample.pond=floeShapes[part.name].pondFaces.has(i)
      return Math.max(0,a.y+((b.y-a.y)*u+(c.y-a.y)*v)/area)
    }
  }
  return 0
}

export function floeFooting(tile,p,surface){
  if(p.age!==3 || p.air || p.wall || !tile?.floe)return surface
  const sample={}
  const top=floeHeight(tile.floe,p.x,p.z,sample)
  if(!top || Math.abs(top-p.y)>.05)return surface
  return sample.pond?'floePond':'floeDeck'
}

function floeSound(p,onBreak,kind,at,weight=1){
  if(!onBreak)return
  const x=at.x-p.x,z=at.z-p.z
  const distance=Math.hypot(x,at.y-p.y,z)
  if(distance<90)onBreak(kind,distance,x*Math.cos(p.yaw)+z*Math.sin(p.yaw),weight)
}

// The weight acts at the foot, not at the floe's centre. Integrate the
// damped response in small steps even on a low frame rate or after a pause.
export function floatIce(o,p,time,dt,reduced,onBreak){
  if(o.hit || !dt)return
  const at=floeHeight(o,p.x,p.z)
  const riding=at>0 && !p.air && !p.wall && Math.abs(p.y-at)<.04
  const load=riding?(reduced?.32:1):0,c=Math.cos(o.yaw),s=Math.sin(o.yaw)
  const u=((p.x-o.x)*c-(p.z-o.z)*s)/o.s,v=((p.z-o.z)*c+(p.x-o.x)*s)/o.s
  for(let left=Math.min(dt,.5);left>0;left-=1/90){
    const h=Math.min(left,1/90)
    o.vy+=((-load*.126-o.dip)*92-6.4*o.vy)*h
    o.vp+=((load*v*.0047-o.pitch)*74-5.6*o.vp)*h
    o.vr+=((-load*u*.0047-o.roll)*74-5.6*o.vr)*h
    o.dip+=h*o.vy
    o.pitch+=h*o.vp
    o.roll+=h*o.vr
  }
  pose(o,time,reduced)
  // Wait for real compression. Passive bobbing and a stationary rider
  // cannot keep firing new creaks.
  if(riding && !o.loaded && o.dip<-.03*load){
    o.loaded=true
    floeSound(p,onBreak,'floeFlex',p)
  }else if(!riding && o.loaded){
    o.loaded=false
    floeSound(p,onBreak,'floeUnload',o)
  }
  if(at>0){
    const height=floeHeight(o,p.x,p.z)
    if(riding && height>0)p.y=height
    else if(!p.wall && (p.air || riding)){
      p.y=Math.max(p.y,height)
      p.air=p.y-height
    }
  }
}

// Clip travel in XZ to each facet, then compare the height at entry
// and exit. A high step can span several banks without touching them.
function touches(part,p,dx,dz,ds){
  next: for(const {a,b,c} of part.faces){
    let start=0,end=ds
    for(const [v,w] of [[a,b],[b,c],[c,a]]){
      const x=w.x-v.x,z=w.z-v.z
      const gap=x*(p.z-v.z)-z*(p.x-v.x),rate=x*dz-z*dx
      if(rate<0)start=Math.max(start,-gap/rate)
      else if(rate>0)end=Math.min(end,-gap/rate)
      else if(gap>0)continue next
      if(end<start)continue next
    }
    if(!p.air)return true
    const u=b.x-a.x,v=b.z-a.z,r=c.x-a.x,s=c.z-a.z
    const y=t=>{
      const x=p.x+dx*t-a.x,z=p.z+dz*t-a.z
      return a.y+((b.y-a.y)*(z*r-x*s)+(c.y-a.y)*(x*v-z*u))/(v*r-u*s)
    }
    if(p.y<=Math.max(y(start),y(end))+.042)return true
  }
  return false
}

export function crossFloe(wave,o,p,dx,dz,ds,kmh,reduced,onBreak){
  if(o.hit || kmh<directSpeed.floePiece || p.y>o.h ||
    Math.hypot(o.x-p.x,o.z-p.z)>o.w*.5+ds)return false
  let changed=false
  for(let i=o.parts.length-1;i>=0;i--){
    const part=o.parts[i]
    if(!touches(part,p,dx,dz,ds))continue
    changed=splitFloe(wave,o,dx,dz,reduced,kmh>=directSpeed.floe?null:part,true,p,onBreak)
    if(o.hit)break
  }
  return changed
}

const nearest=new Vector3()
export function floeDistance(part,p){
  point.set(p.x,p.y,p.z)
  let best=Infinity
  for(const tri of part.faces)
    best=Math.min(best,tri.closestPointToPoint(point,nearest).distanceToSquared(point))
  return Math.sqrt(best)
}

function chips(wave,x,y,z,nx,nz,r,reduced,n){
  for(let i=0;i<(reduced?Math.ceil(n*.33):n);i++){
    const a=r()*6.28,speed=(2+r()*7)*(reduced?.46:1)
    const s=.08+.39*r()**2
    const chip=wave.chip(x,y,z,(nx*.51+Math.cos(a))*speed,1.7+speed*.83,(nz*.51+Math.sin(a))*speed,
      s,s*.5,s*(1+r()),i%2?0x7edcff:0xe4feff,r,0,'iceSplinter')
    chip.gravity=GRAVITY
    chip.bounce=false
  }
}

// Preserve the orientation and pivot of each bank at the moment of
// release. Separate neighbours outward as the travelling impulse lifts them.
export function splitFloe(wave,o,nx,nz,reduced,target=null,stepped=false,listener,onBreak){
  if(o.hit || target && !o.parts.includes(target))return false
  const strength=reduced?.51:1
  const kind=target && (stepped || o.parts.length>1)?'floePiece':'floe'
  floeSound(listener,onBreak,stepped?kind+'Hit':kind,target?.centre??o)
  for(let i=o.parts.length-1;i>=0;i--){
    const part=o.parts[i]
    if(target && target!==part)continue
    o.parts.splice(i,1)
    const {centre,name}=part,r=random(centre.x*61,centre.z*37)
    const x=(centre.x-o.x)/o.s,z=(centre.z-o.z)/o.s
    const spread=target?3.6:2.64
    const vx=(nx*5+spread*x)*strength,vz=(nz*5+spread*z)*strength
    // Enough lift for the trailing corner to clear the sheet before
    // descent, even after compression and with reduced motion.
    const rise=o.s*((stepped?.68:0)+(reduced?1.04:1.73+.38*r()))
    const vy=Math.sqrt(2*GRAVITY*rise)
    const body=wave.bodies[wave.bodyIndex++%wave.bodies.length]
    Object.assign(body,{o,age:0,life:2,name,origin:centre.clone(),rotation:o.rotation.clone(),pose:o.frame.clone(),
      vx,vy,vz,stepped,rebounded:false,axis:new Vector3(-vz,0,vx).normalize(),turn:(r()-.5)*2.3*strength,
      tilt:(reduced?.047:.154)*GRAVITY/vy,delay:target?0:Math.max(0,5+x*nx+z*nz)*.014,reduced,landing:null})
    chips(wave,centre.x,o.s*.76,centre.z,nx,nz,r,reduced,9)
  }
  if(o.loaded && (!listener || !floeHeight(o,listener.x,listener.z)))o.loaded=false
  if(!o.parts.length){
    o.hit=true
    wave.record?.(o)
  }else o.vy+=.51*strength
  return true
}

export function passFloe(wave,o,p,dx,dz,width,lead,level,moved,reduced,onBreak){
  if(o.hit || level<1 || p.y>o.h+1.4 || (level<2 && o.parts.length<3))return
  let nearest=Infinity,first,side
  for(const part of o.parts){
    for(const a of part.points){
      const x=a.x-p.x,z=a.z-p.z,ahead=x*dx+z*dz,lateral=z*dx-x*dz
      const dist=ahead+.61*Math.abs(lateral)
      if(ahead< -moved || Math.abs(lateral)>width || dist>lead*.76 || dist>=nearest)continue
      nearest=dist
      side=lateral
      first=part
    }
  }
  if(!first)return
  const sign=Math.sign(side)||1
  const underfoot=floeHeight(o,p.x,p.z)>0
  splitFloe(wave,o,-dz*sign,dx*sign,reduced,level>=2?null:first,false,p,onBreak)
  if(underfoot && !p.wall)p.air=Math.max(p.air,p.y-floeHeight(o,p.x,p.z))
}

const turn=new Quaternion(),tilt=new Quaternion(),up=new Vector3(0,1,0)
const shift=new Matrix4(),pivot=new Vector3()
export function driftFloe(wave,world,b,listener,onBreak){
  const t=b.age-b.delay
  if(t<=0)return
  const {origin,vx,vz,vy,pose,o,reduced}=b,{base,pivot:centre}=floeShapes[b.name]
  const slide=b.landing?t-b.landing.time:0
  const travel=t-slide+slide*(1-.49*slide/.46)
  const x=origin.x+vx*travel,z=origin.z+vz*travel
  // A direct step drives the broken bank into the lead first. It
  // rebounds after the foot has moved on, whereas a gust lifts it at once.
  const flight=b.stepped?Math.max(0,t-.215):t
  const sink=b.stepped?Math.sin(Math.min(1,t/.048)*Math.PI/2)*.68*o.s:0
  const y=origin.y-sink+flight*(vy-.5*GRAVITY*flight)
  // Lift the leading edge. After contact the sheet skids flat, leaving
  // a short wake of splinters before the last fracture.
  const angle=b.landing?b.landing.tilt*Math.exp(-11*slide)*Math.cos(19*slide):b.tilt*flight
  tilt.setFromAxisAngle(b.axis,angle)
  turn.setFromAxisAngle(up,b.turn*travel).multiply(tilt).multiply(b.rotation)
  pose.compose(pivot.set(x,b.landing?0:y,z),turn,size.setScalar(o.s))
  pose.multiply(shift.makeTranslation(-centre.x,-centre.y,-centre.z))
  if(b.stepped && flight>0 && !b.rebounded){
    b.rebounded=true
    floeSound(listener,onBreak,'floeRebound',{x,y,z})
  }
  if(!b.landing && flight<vy/GRAVITY)return
  let bottom=Infinity,X,Z
  for(const v of base){
    point.copy(v).applyMatrix4(pose)
    if(point.y<bottom){bottom=point.y;X=point.x;Z=point.z}
  }
  if(!b.landing && bottom>0)return
  pose.elements[13]-=bottom
  if(!b.landing){
    b.landing={time:t,tilt:angle}
    wave.impacts.cracks.strike(world,{age:3,v:19,yaw:Math.atan2(vx,-vz)},X,Z,reduced,.39)
    chips(wave,X,.13,Z,0,0,random(X*97,Z*81),reduced,12)
    return {x:X,y:0,z:Z}
  }
  if(slide>=.46){
    floeSound(listener,onBreak,'floeFinish',{x,y:0,z})
    const r=random(x*129,z*37)
    const crown=floeShapes[b.name].crown
    const f=reduced?.48:1
    for(let j=0;j<crown.length;j++){
      point.copy(crown[j]).applyMatrix4(pose)
      chips(wave,point.x,point.y,point.z,vx*.06,vz*.06,r,reduced,3)
      if(j%2)continue
      const u=point.x-x,v=point.z-z
      const w=(1.03+1.38*r())*o.s,h=(.39+.38*r())*o.s
      const chip=wave.chip(x+.71*u,point.y,z+.71*v,.24*vx+u*1.56*f,(4+r()*5)*f,.24*vz+v*1.56*f,
        w,h,w*(.72+.49*r()),0xffffff,r,h*.5,'floeShard',true)
      chip.gravity=GRAVITY
      chip.turn=(r()-.5)*7*f
      chip.yaw=Math.atan2(-v,u)+r()-.5
      chip.floeCore=false
      chip.bounce=true
      chip.life=.7+r()*.22
    }
    const core=wave.chip(x,1.16*o.s,z,vx*.18,6.5*f,vz*.18,3.6*o.s,.94*o.s,2.95*o.s,0xffffff,r,.47*o.s,'floeShard',true)
    core.floeCore=true
    core.bounce=true
    core.turn=2.7*f
    core.gravity=GRAVITY
    core.life=.96
    b.o=null
  }
}

export function drawFloePiece(batch,b){
  pivot.copy(floeShapes[b.name].pivot).applyMatrix4(b.pose)
  batch.put('iceShade',pivot.x,.026,pivot.z,8.6*b.o.s,1,8.2*b.o.s,0x0c334c,b.o.yaw)
  batch.transform=b.pose
  batch.put(b.name,0,0,0,1,1,1,0xffffff)
  batch.transform=null
}
