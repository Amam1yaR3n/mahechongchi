import { Box3, Euler, Matrix4, Triangle, Vector3 } from 'three'
import { campGeometry, campOrigins } from './camp-model.js'
import { random } from './rules.js'
import { elevation } from './terrain.js'
import { snowClearing } from './snow-clearing.js'
import { blocksDeerRun } from './giant-deer.js'

function shelter(tile,x,y,z,yaw,s,fire){
  const c=Math.cos(yaw),sn=Math.sin(yaw),parts=[]
  function put(type,side=1,along=0,tint=0xffffff){
    const v=campOrigins[type],u=v.x*side,w=v.z*side+along
    parts.push([type,x+s*(u*c+w*sn),y+s*v.y,z+s*(w*c-u*sn),s,s,s,tint,yaw+(side<0?Math.PI:0)])
  }
  for(const side of [-1,1]){
    for(const t of [-1,0,1])put('campHide',side,t*1.987,t===0?0xffe5cf:0xffffff)
    put('campPole',side,-3.081)
    put('campPole',side,3.081)
  }
  put('campRidge')
  put('campRibL',1,3.345)
  put('campRibR',1,3.345)
  return {type:'iceCamp',tile,x,y,z,yaw,s,fire,parts,w:10*s,d:10*s,h:5.56*s,hit:false}
}

// Fit the tent and the separate fire ring after all existing paths are
// known. Keep the doorway facing the group without moving the walkers.
export function seedCamp(tile){
  if(tile.kind==='sea' || tile.kind==='desert')return
  const r=random(tile.i+9623,tile.j-2693)
  const group=tile.movers.filter(a=>a.type==='person')
  if(r()>(group.length?.38:.058))return
  const host=group[0]
  for(let i=0;i<30;i++){
    const yaw=(r()-.5)*1.28+(r()<.5?0:Math.PI)
    const s=.94+.18*r(),c=Math.cos(yaw),sn=Math.sin(yaw)
    const dist=9+5*r(),side=r()*7-3.5
    const x=host?host.x-dist*sn+side*c:tile.x+56*r()-28
    const z=host?host.origin-dist*c-side*sn:tile.z+56*r()-28
    if(Math.max(Math.abs(x-tile.x),Math.abs(z-tile.z))>32 || Math.hypot(x,z-33)<17 ||
      !snowClearing(tile,x,z,s,5.37*s))continue
    const y=elevation(tile.land,x,z)
    const at=(u,v)=>({x:x+s*(u*c+v*sn),z:z+s*(v*c-u*sn)})
    const fire=at(5.22,2.34)
    if(!snowClearing(tile,fire.x,fire.z,s,1.7*s))continue
    fire.y=elevation(tile.land,fire.x,fire.z)
    const near=({x:X,z:Z},a)=>Math.hypot(X-a.x,Math.max(0,Math.abs(Z-(a.type==='person'?a.origin:a.z))-(a.type==='person'?2:0)))
    if(tile.movers.some(a=>near({x,z},a)<(a.size?10+7*a.size:8.12*s) ||
      near(fire,a)<(a.size?5+6*a.size:2.48*s) ||
      blocksDeerRun(a,x,z,10*s) || blocksDeerRun(a,fire.x,fire.z,3.4*s)))continue
    let level=true
    for(const u of [-3.27,0,3.27])for(const v of [-3.36,0,3.36]){
      const pos=at(u,v)
      if(Math.abs(elevation(tile.land,pos.x,pos.z)-y)>.122*s)level=false
    }
    if(!level || Math.abs(y-fire.y)>.25*s)continue
    for(const a of [0,1,2,3]){
      const pos=at(5.22+1.21*Math.cos(1.57*a),2.34+1.21*Math.sin(1.57*a))
      if(Math.abs(elevation(tile.land,pos.x,pos.z)-fire.y)>.057*s)level=false
    }
    if(!level)continue
    tile.camp=shelter(tile,x,y,z,yaw,s,fire)
    tile.objects.push(tile.camp)
    return
  }
}

export function drawCamp(b,o,near){
  const {x,y,z,s,yaw,fire}=o
  if(near){
    if(!o.hit)b.put('sandShadow',x,y+.06,z,8.86*s,.01,9.39*s,0x43262a,yaw)
    b.put('sandShadow',fire.x,fire.y+.05,fire.z,3.71*s,.01,3.42*s,0x6b3c2a,yaw)
  }
  for(const a of o.parts){
    b.put(...a)
    if(!near || a[0]!=='campHide')continue
    const X=a[1]+1.574*s*Math.cos(a[8]),Z=a[3]-1.574*s*Math.sin(a[8])
    b.put('sandShadow',X,elevation(o.tile.land,X,Z)+.038,Z,1.12*s,.01,3.17*s,0x332b32,yaw)
  }
  b.put('campHearth',fire.x,fire.y,fire.z,s,s,s,0xffffff,yaw)
}

export function drawFire(b,o,time,reduced,icon=false){
  const {fire:{x,y,z},s,gust}=o
  const t=time+o.x*.724
  const u=gust?Math.max(0,time-gust.start):2
  const bend=u<1.4?Math.sin(Math.min(1,u*4)*1.57)*Math.exp(-2.61*u)*gust.force:0
  const dx=bend?bend*gust.dx:0,dz=bend?bend*gust.dz:0
  if(o.hit && u>1.4)return
  if(!o.hit){
    const w=reduced?.07:.2
    if(!icon){
      const light=(5.91+w*1.6*Math.sin(t*7.26))*s
      b.put('sandShadow',x,y+.035,z,light,.01,light,0xff912c)
    }
    for(let i=0;i<6;i++){
      const a=i*2.399,d=i===5?0:.316
      const h=(i===5?1.41:.82)+w*Math.sin(t*7.26+i*3.61)+w*.43*Math.sin(12*t+i)
      b.put('campFlame',x+s*(Math.sin(a)*d+dx*.11),y+.29*s,z+s*(Math.cos(a)*d+dz*.11),
        s*.71,s*h,s*.66,i===5?0xffde52:i%2?0xff9217:0xff4e12,a,
        .11*Math.sin(3*t+i)+dz*Math.cos(a)+dx*Math.sin(a),dz*Math.sin(a)-dx*Math.cos(a))
    }
    if(!icon)for(let i=0;i<(reduced?2:7);i++){
      const k=((t*.86+i*.317)%1+1)%1,a=i*2.49+t
      const r=.047*s*(1-k*k)
      b.put('cinder',x+s*(.42*Math.sin(a)+k*dx*2),y+s*(.75+1.73*k),z+s*(.37*Math.cos(a)+k*dz*2),
        r,r*1.72,r,0xff981e)
    }
  }
  if(icon)return
  for(let i=0;i<5;i++){
    const k=((t*.338+i*.2)%1+1)%1
    if(o.hit && k<u/1.4)continue
    const d=s*Math.sin(k*Math.PI)*(.51+.67*k)
    b.put('ventSteam',x+s*(k*.73+.15*Math.sin(5*k+t)+dx*k*2.7),y+s*(1.24+k*3.77),
      z+s*(.13*Math.cos(6*k+t)+dz*k*2.7),d,d*.91,d,0x89766d,i+t*.31)
  }
}

// Sweep the player's body in travel coordinates. Test the actual triangles
// so the tunnel, pole forks and gaps left by missing panels remain open.
const m=new Matrix4(),view=new Matrix4(),box=new Box3(),bound=new Box3(),face=new Triangle()
const origin=new Vector3(),closest=new Vector3()
function trace(o,p,dx,dz,ds,radial){
  view.set(dz,0,-dx,dx*p.z-dz*p.x,0,1,0,-p.y,dx,0,dz,-dx*p.x-dz*p.z,0,0,0,1)
  box.min.set(-.3,0,-.3)
  box.max.set(.3,1.7,ds+.3)
  let travel=radial?Infinity:ds,part=null
  for(const a of o.parts){
    const [name,x,y,z,s,,,,yaw]=a
    const g=campGeometry[name]
    m.makeRotationY(yaw).scale(closest.setScalar(s)).setPosition(x,y,z).premultiply(view)
    if(!radial && !box.intersectsBox(bound.copy(g.boundingBox).applyMatrix4(m)))continue
    const data=g.attributes.position
    for(let i=0;i<data.count;i+=3){
      face.a.fromBufferAttribute(data,i).applyMatrix4(m)
      face.b.fromBufferAttribute(data,i+1).applyMatrix4(m)
      face.c.fromBufferAttribute(data,i+2).applyMatrix4(m)
      if(radial){
        face.closestPointToPoint(origin,closest)
        travel=Math.min(travel,closest.length())
        continue
      }
      if(!box.intersectsTriangle(face))continue
      part=a
      box.max.z=.3
      if(box.intersectsTriangle(face))return {travel:0,part}
      let low=0
      while(travel-low>.0005){
        const mid=(travel+low)*.5
        box.max.z=.3+mid
        if(box.intersectsTriangle(face))travel=mid
        else low=mid
      }
      box.max.z=.3+travel
    }
  }
  return radial?travel:part?{travel,part}:null
}
export function campHit(o,p,dx,dz,ds){
  if(o.hit || p.y>o.y+o.h || Math.hypot(p.x-o.x,p.z-o.z)>ds+5*o.s+.43)return null
  return trace(o,p,dx,dz,ds,false)
}
export const campDistance=(o,p)=>trace(o,p,0,1,0,true)

export function campMaterial(name){
  return name==='campHide'?'campHide':name==='campRibL'||name==='campRibR'?'campBone':'campWood'
}

function campSound(o,p,onSound,kind,point,weight,accent){
  if(!onSound)return
  const x=point.x-p.x,z=point.z-p.z
  onSound(kind,Math.hypot(x,point.y-p.y,z),x*Math.cos(p.yaw)+z*Math.sin(p.yaw),weight*o.s,accent??kind,o)
}

export function fanFire(wave,o,dx,dz,reduced,p,onSound,direct=false){
  if(o.hit || o.gust && wave.time-o.gust.start<=1.4)return
  o.gust={dx,dz,start:wave.time,force:reduced?.23:1.31}
  campSound(o,p,onSound,direct?'campBrush':'campGust',o.fire,reduced?.71:1)
}
export function passFire(wave,o,p,dx,dz,ds,reduced,onSound){
  const {x,y,z}=o.fire
  if(o.hit || p.y>y+1.55*o.s)return
  const u=Math.max(0,Math.min(ds,(x-p.x)*dx+(z-p.z)*dz))
  if(Math.hypot(x-p.x-dx*u,z-p.z-dz*u)<1.55*o.s)fanFire(wave,o,dx,dz,reduced,p,onSound,true)
}

// Tear a single hide or break the frame, leaving the cold stone ring
// in place. Wind takes only one panel per passing front.
export function breakCamp(wave,o,nx,nz,reduced,collapse,part,p,onSound){
  if(o.hit)return false
  const direct=!!part
  if(!collapse && !part){
    if(wave.time<o.nextTear)return false
    let gap=Infinity
    for(const a of o.parts)if(a[0]==='campHide'){
      const depth=nx*(a[1]-o.x)+nz*(a[3]-o.z)
      if(depth<gap){gap=depth;part=a}
    }
    if(!part)return false
    o.nextTear=wave.time+1.3
  }
  const power=reduced?.48:1,r=random(o.x*103,o.z*89)
  let removed=0,hides=0
  for(let i=o.parts.length-1;i>=0;i--){
    const a=o.parts[i]
    if(!collapse && (a!==part || a[0]!=='campHide'))continue
    const [name,x,y,z,s,,,color,yaw]=a
    const flap=name==='campHide'
    const speed=(flap?6+r()*5:4+r()*4)*power,side=(r()-.5)*8*power
    const chip=wave.chip(x,y,z,nx*speed-nz*side,(flap?6+r()*3:3+r()*5)*power,
      nz*speed+nx*side,s,s,s,color,r,o.y,flap?'campLoose':name,true,flap)
    chip.yaw=yaw
    chip.campDrop=campMaterial(name)+'Drop'
    chip.turn=(i%2?1:-1)*power*(flap?4:2.1)
    chip.life=flap?1.67:1.42
    if(flap){
      hides++
      for(let k=0;k<(reduced?2:6);k++){
        const d=s*(.055+.174*r()),v=(r()-.5)*1.73*s
        const flake=wave.chip(x-s*1.39*Math.cos(yaw)+v*Math.sin(yaw),y+2.16*s,
          z+s*1.39*Math.sin(yaw)+v*Math.cos(yaw),chip.vx*.43+(r()-.5)*3,1+r()*3*power,
          chip.vz*.43+(r()-.5)*3,d,d*.65,d*1.27,0xe5f4ff,r,o.y,'stone')
        flake.life=.71
      }
    }
    o.parts.splice(i,1)
    removed++
  }
  if(!removed)return false
  if(collapse){
    o.hit=true
    o.gust={dx:nx,dz:nz,start:wave.time,force:power}
    const {x,y,z}=o.fire
    for(let i=0;i<(reduced?4:14);i++){
      const a=r()*Math.PI*2,v=r()*3.7*power
      wave.chip(x,y+.45,z,nx*power*6+Math.sin(a)*v,3+r()*6*power,nz*power*6+Math.cos(a)*v,
        .061,.124,.057,0xff9b17,r,y,'cinder')
    }
    wave.record?.(o)
    // A full collapse is one event, even with six hides on the frame.
    const accent=direct ? campMaterial(part[0]) : hides?'campBillow':null
    const point=direct?{x:part[1],y:part[2],z:part[3]}:o
    campSound(o,p,onSound,direct?'campHit':'iceCamp',point,1,accent)
    campSound(o,p,onSound,'campOut',o.fire,reduced?.81:1)
  }else{
    campSound(o,p,onSound,direct?'campTear':'campPeel',{x:part[1],y:part[2],z:part[3]},1)
  }
  return true
}

// Watch the first descending edge of each rotating piece, independently of
// the centre crossing the snow or the fragment reaching the end of its life.
const pivots=new Map(),angles=new Euler(),spin=new Matrix4()
export function campLanding(b){
  if(b.vy>=0 || b.life<=0)return
  let points=pivots.get(b.type)
  if(!points){
    const pos=campGeometry[b.type].attributes.position,unique=new Map()
    for(let i=0;i<pos.count;i++){
      const v=new Vector3().fromBufferAttribute(pos,i)
      unique.set(v.toArray().join(),v)
    }
    points=[...unique.values()]
    pivots.set(b.type,points)
  }
  const scale=b.w*Math.min(1,b.life*5)
  spin.makeRotationFromEuler(angles.set(b.spin*.76,b.yaw+b.spin,b.spin*.44,'YXZ'))
  const e=spin.elements
  let bottom=Infinity,tip
  for(const v of points){
    const h=e[1]*v.x+e[5]*v.y+e[9]*v.z
    if(h<bottom){bottom=h;tip=v}
  }
  if(b.y+scale*bottom>b.floor)return
  const x=b.x+scale*(e[0]*tip.x+e[4]*tip.y+e[8]*tip.z)
  const z=b.z+scale*(e[2]*tip.x+e[6]*tip.y+e[10]*tip.z)
  return {x,y:b.floor,z}
}
