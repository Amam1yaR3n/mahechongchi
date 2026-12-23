import { Matrix4, Quaternion, Vector3 } from 'three'
import { section } from './animal-facets.js'
import { clamp, random } from './rules.js'
import { arc, count, half, radius, profile, hoops, barrelPose, tipTime, rollTime } from './barrel.js'

const sin=Math.sin(arc/2),cos=Math.cos(arc/2),centre=.492
const warm=[0xfff3cb,0xd4a675,0xf6dc9d,0xc49066,0xf7dda7,0xe0b275,0xf3d298]
const rows=[...profile.slice(1).reverse().map(([y,r])=>[-y,r]),...profile]
function quad(tri,a,b,c,d,tint){tri(a,b,c,tint);tri(a,c,d,tint)}

// Each board has a curved face, narrow chamfers, a darker inside and
// exposed end grain. Its origin is near the centre of mass, not the axis.
const caskStave=section((_,hull,tri)=>{
  function row([y,r]){
    const x=r*sin,z=r*cos-centre
    return [[-x+.002,y,z-.009],[-x+.013,y,z],[x-.013,y,z],[x-.002,y,z-.009],
      [(r-.063)*sin,y,z-.065],[-(r-.063)*sin,y,z-.065]]
  }
  const colors=[0xda963e,0xba7231,0x8c5021,0x6b341e,0x924220,0x62311c]
  const bands=rows.map(row)
  for(let k=1;k<bands.length;k++){
    const a=bands[k-1],b=bands[k]
    for(let i=0;i<6;i++){
      const j=(i+1)%6
      quad(tri,a[i],a[j],b[j],b[i],colors[i])
    }
  }
  for(const side of [1,-1]){
    const cap=side>0?bands.at(-1):bands[0].slice().reverse()
    for(let i=1;i<5;i++)tri(cap[0],cap[i],cap[i+1],0xffb659)
  }
})

const oakGrain=section((_,hull,tri)=>{
  function cut(x,y,h,w,c){
    const p=(u,v)=>[x+u,v,radius(v)*cos-centre+.0018]
    tri(p(0,y),p(w,y+h*.33),p(-.004,y+h),c)
  }
  cut(-.049,.315,.153,.014,0x86471e)
  cut(-.074,.329,.082,.007,0xe09449)
  cut(.051,-.473,.16,.012,0x8e4c1f)
  cut(.076,-.447,.089,.007,0x8e4c1f)
  cut(-.082,-.181,.171,.012,0x83441c)
})

// The two halves of the cargo stamp stay attached to their own boards.
const cargoArrow=section((_,hull,tri)=>{
  const point=(x,y)=>[x,y,radius(y)*cos-centre+.004]
  const ink=0x512b21
  function stripe(x,a,b){quad(tri,point(-x,a),point(x,a),point(x,b),point(-x,b),ink)}
  stripe(.105,-.153,-.121)
  stripe(.034,-.094,0)
  stripe(.034,0,.046)
  tri(point(-.098,.043),point(.098,.043),point(0,.157),ink)
})

function hoopGeometry({radius:r,width}){
  const h=width/2
  const shape=[[r-.056,-h],[r-.008,-h],[r,-h+.011],[r,h-.013],[r-.009,h],[r-.056,h]]
  const colors=[0x282637,0x535165,0x303244,0x777a83,0x494b58,0x201d2b]
  return section((_,hull,tri)=>{
    const p=(a,[v,y])=>[Math.sin(a)*v,y,Math.cos(a)*v]
    for(let i=0;i<count;i++){
      const a=(i-.5)*arc,b=a+arc
      for(let k=0;k<shape.length;k++){
        const v=shape[k],w=shape[(k+1)%shape.length]
        quad(tri,p(a,v),p(b,v),p(b,w),p(a,w),colors[k])
      }
      if(i%2===0){
        const m=(a+b)/2,s=Math.sin(m),c=Math.cos(m)
        const studs=[]
        for(const depth of [r*cos-.005,r*cos+.00045])
          for(let j=0;j<6;j++){
            const x=.021*Math.cos(j*Math.PI/3)
            studs.push([s*depth+c*x,.021*Math.sin(j*Math.PI/3),c*depth-s*x])
          }
        hull(0xc0a477,studs)
      }
    }
  })
}

// Clip five lid planks to the same polygon as the inner rim.
const caskHead=section((_,hull)=>{
  const ring=Array.from({length:count},(_,i)=>[.401*Math.sin(i*arc),.401*Math.cos(i*arc)])
  function clip(polygon,x,dir){
    const result=[]
    polygon.forEach((p,i)=>{
      const q=polygon[(i+1)%polygon.length]
      const a=dir*(p[0]-x)>=0,b=dir*(q[0]-x)>=0
      if(a)result.push(p)
      if(a!==b)result.push([x,p[1]+(q[1]-p[1])*(x-p[0])/(q[0]-p[0])])
    })
    return result
  }
  for(let i=-2;i<=2;i++){
    const poly=clip(clip(ring,i*.16-.077,1),i*.16+.077,-1)
    hull([0xd6833a,0xf5a851,0xde8838,0xf6ab51,0xd87c34][i+2],
      poly.flatMap(([x,z])=>[[x,-.029,z],[x,.029,z]]))
  }
})
export const barrelGeometry={caskStave,oakGrain,cargoArrow,caskHead,
  caskRim:hoopGeometry(hoops[0]),caskBand:hoopGeometry(hoops[1])}

const up=new Vector3(0,1,0),right=new Vector3(1,0,0)
const boards=Array.from({length:count},(_,i)=>{
  const a=(i+.5)*arc
  return {type:'caskStave',x:centre*Math.sin(a),y:0,z:centre*Math.cos(a),
    q:new Quaternion().setFromAxisAngle(up,a),grain:i%3===1,tint:warm[(i*3)%7],stamp:i===0||i===count-1}
})
const pieces=[...boards,...hoops.map((h,i)=>({
  type:i===0||i===3?'caskRim':'caskBand',x:0,y:h.y,z:0,q:new Quaternion()
})),...[1,-1].map(s=>({type:'caskHead',x:0,y:s*.695,z:0,
  q:new Quaternion().setFromAxisAngle(right,s===1?0:Math.PI),bung:s===1}))]
const part=new Matrix4(),poseMatrix=new Matrix4(),rot=new Quaternion(),pos=new Vector3()
function drawPart(b,a){
  b.put(a.type,0,0,0,1,1,1,a.tint??0xffffff)
  if(a.grain)b.put('oakGrain',0,0,0,1,1,1,a.tint)
  if(a.stamp)b.put('cargoArrow',0,0,0,1,1,1,0xffffff)
  if(a.bung){
    b.put('band',.156,.036,-.112,.153,.018,.153,0x562c21)
    b.put('band',.156,.054,-.112,.113,.031,.113,0xac5926)
  }
}
function orientation(o,pose){
  return rot.setFromAxisAngle(up,o.yaw).multiply(turn.setFromAxisAngle(right,pose.pitch))
    .multiply(turn.setFromAxisAngle(up,pose.spin))
}
const turn=new Quaternion()
export function drawBarrel(b,o,time){
  const parent=b.transform,opacity=b.opacity
  if(!o.hit){
    const pose=barrelPose(o,time)
    const w=2.16+.75*Math.abs(Math.sin(pose.pitch))
    b.put('sandShadow',pose.x+.083,o.y+.009,pose.z+.026,2.33,1,w,0x251625)
    poseMatrix.makeRotationFromQuaternion(orientation(o,pose)).setPosition(pose.x,o.y+pose.y,pose.z)
    for(const a of pieces){
      b.transform=part.makeRotationFromQuaternion(a.q).setPosition(a.x,a.y,a.z).premultiply(poseMatrix)
      drawPart(b,a)
    }
  }else if(o.loss)scatter(b,o,time)
  b.transform=parent
  b.opacity=opacity
}

// Keep the intact part's exact transform on the separating frame,
// including when a second impact arrives during the tip or roll.
const geometryPoints=new Map()
function clearance(type,q){
  let points=geometryPoints.get(type)
  if(!points){
    points=[]
    const seen=new Set(),v=barrelGeometry[type].attributes.position
    for(let i=0;i<v.count;i++){
      const p=new Vector3().fromBufferAttribute(v,i),key=p.toArray().join(',')
      if(!seen.has(key)){points.push(p);seen.add(key)}
    }
    geometryPoints.set(type,points)
  }
  const e=poseMatrix.makeRotationFromQuaternion(q).elements
  let floor=-Infinity
  for(const p of points)floor=Math.max(floor,-e[1]*p.x-e[5]*p.y-e[9]*p.z)
  return floor
}

function fragments(o){
  const {pose,dx,dz,reduced}=o.loss,force=reduced ? .58 : 1
  const rng=random(Math.round(o.x*173),Math.round(o.z*61))
  const base=orientation(o,pose).clone()
  return pieces.map((a,i)=>{
    const wood=a.type==='caskStave',lid=a.type==='caskHead'
    const offset=new Vector3(a.x,a.y,a.z).applyQuaternion(base)
    const q=base.clone().multiply(a.q)
    const start=offset.clone().add(new Vector3(pose.x,o.y+pose.y,pose.z))
    const direction=wood?Math.atan2(offset.x,offset.z)+.86*Math.sin(2.41*i):i*2.399+1.3
    const finish=new Quaternion().setFromAxisAngle(up,direction+1.3*rng())
    if(wood)finish.multiply(turn.setFromAxisAngle(right,i%3===2?Math.PI/2:-Math.PI/2))
    const floor=clearance(a.type,finish)
    const vy=(2.74+rng()*3.33+(lid ? .82 : 0)+offset.y*1.11)*force
    const land=(vy+Math.sqrt(vy*vy+36*Math.max(0,start.y-o.y-floor)))/18
    const bounce=(land*18-vy)*(wood ? .2 : .34)/9
    const speed=(2.35+rng()*4.07)*force
    const vx=dx*force*2.61+Math.sin(direction)*speed
    // A rearward splinter stops at the wall. Most of the burst vents
    // toward the open street, leaving the nearby factory unobstructed.
    const vz=dz*force*1.15+Math.cos(direction)*speed+o.front*2.42*force
    const back=o.tile.z-o.front*13.59
    const drift=(start.z-back)*o.front
    return {a,start,q,finish,vx,vy,vz,land,bounce,drift,
      twist:!reduced&&(wood||lid)?(i%2?1:-1)*Math.PI*2:0}
  })
}

function fragmentPath(o,f,t){
  const {start,vx,vz,land,bounce,drift}=f
  const u=clamp(t/land),v=clamp((t-land)/bounce)
  const slide=Math.min(t,land)+bounce*v*(1-v*.5)
  const x=start.x+vx*slide,z=start.z+o.front*Math.max(Math.min(0,-drift),vz*slide*o.front)+o.front*Math.max(0,-drift)*u
  const ground=clamp((Math.abs(z-o.tile.z)-9.94)/.14)*o.y
  return {u,v,x,z,ground}
}

const normal=new Vector3(0,0,1)
function scatter(b,o,time){
  const t=Math.max(0,time-o.loss.start)
  if(t>=2.34)return
  const parts=o.loss.parts??=fragments(o)
  b.opacity=1-clamp((t-1.81)/.53)
  for(const f of parts){
    const {a,start,q,finish,vy,land,bounce,twist}=f
    const {u,v,x,z,ground}=fragmentPath(o,f,t)
    rot.slerpQuaternions(q,finish,u)
    rot.multiply(turn.setFromAxisAngle(normal,twist*u+.38*Math.sin(Math.PI*v)))
    const contact=ground+clearance(a.type,rot)
    const y=Math.max(contact,start.y+t*(vy-9*t))+9*bounce*bounce*v*(1-v)
    b.transform=part.makeRotationFromQuaternion(rot).setPosition(pos.set(x,y,z))
    drawPart(b,a)
    b.transform=null
    const size=(a.type==='caskStave'?1.14:1.34)*(.63+.37*clamp(t*3))
    b.put('sandShadow',x+.054,ground+.007,z,size,1,size*.72,0x251724)
  }
}

// The roll track begins at the high point of the tip. Its first heavy
// hit is at tipTime and the last flat arrives at tipTime + rollTime.
const overCentre=.24, ringOut=.19
export function updateBarrels(wave,p,onBreak,landing){
  for(const o of wave.activeBarrels){
    const {loss,tumble}=o
    const t=wave.time-(loss??tumble).start
    if(p.age!==1||t>=(loss?2.34:tipTime+rollTime+ringOut)){
      wave.activeBarrels.delete(o)
      continue
    }
    if(!loss){
      if(t>=overCentre&&onBreak){
        tumble.elapsed=t-overCentre
        const pose=barrelPose(o,wave.time)
        landing(onBreak,p,'barrelRoll',{x:pose.x,y:o.y+pose.y,z:pose.z},tumble.steps===6?.91:1,undefined,o)
      }
      continue
    }
    const last=loss.checked??0
    loss.checked=t
    if(!onBreak)continue
    // The draw pass may not run at all for an off-screen barrel.
    const parts=loss.parts??=fragments(o)
    let pending=false
    for(const f of parts){
      if(t<f.land+f.bounce)pending=true
      const wood=f.a.type==='caskStave',head=f.a.type==='caskHead'
      const kind=wood?'barrelStaveDrop':head?'barrelHeadDrop':'barrelHoopDrop'
      for(let j=0;j<2;j++){
        const at=f.land+f.bounce*j
        if(last>=at||t<at)continue
        const {x,z,ground}=fragmentPath(o,f,at)
        const weight=(head?1:wood?.94:.76)*(j?.37:1)*(loss.reduced?.77:1)
        landing(onBreak,p,kind,{x,y:ground,z},weight)
      }
    }
    if(!pending)wave.activeBarrels.delete(o)
  }
}
