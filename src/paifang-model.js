import { Matrix4, Quaternion, Vector3 } from 'three'
import { section } from './animal-facets.js'
import { clamp, random } from './rules.js'

export const plaque=1, left=2, right=4, hall=8, whole=15
const red=0xc13b23, dark=0x702027, gold=0xffb344, light=0xffdc77, bronze=0xb96729
const jade=0x157374, navy=0x183745, tile=0x225567, stone=0xb8afa0
const sides=[-1,1], inner=3.32, outer=8.24
export const gateGeometry={},gateParts=[]

function build(name,paint){
  const type='gate'+name
  const g=section((loft,hull,tri)=>{
    function box(color,x,y,z,w,h,d){
      const pts=[]
      for(const a of sides)for(const b of sides)for(const c of sides)
        pts.push([x+a*w/2,y+b*h/2,z+c*d/2])
      hull(color,pts)
    }
    function drum(color,y,h,r,top=r){
      const pts=[]
      for(let i=0;i<8;i++){
        const a=(i+.5)*Math.PI/4,x=Math.sin(a),z=Math.cos(a)
        pts.push([r*x,y,r*z],[top*x,y+h,top*z])
      }
      hull(color,pts)
    }
    paint(box,drum,hull,tri)
  })
  g.computeBoundingBox()
  gateGeometry[type]=g
}
function place(name,group,x,y,z=0){
  const type='gate'+name,{min,max}=gateGeometry[type].boundingBox
  gateParts.push({type,group,x,y,z,id:gateParts.length,solid:name==='Foot'||name.endsWith('Post'),
    x0:x+min.x,x1:x+max.x,y0:y+min.y,y1:y+max.y,z0:z+min.z,z1:z+max.z})
}

build('Foot',(box,drum)=>{
  box(0x867c79,0,.095,0,1.3,.19,1.46)
  drum(stone,.18,.23,.711,.548)
  drum(0x968885,.41,.47,.55)
  drum(0xded2b5,.88,.16,.64,.56)
  drum(bronze,1.04,.14,.432)
})
for(const main of [false,true]){
  const name=main?'High':'Low', beam=main?6.44:4.53
  const span=main?inner*2:outer-inner, w=main?4.69:3.19
  const eave=beam+(main?1.94:1.21)
  build(name+'Post',(box,drum)=>{
    drum(red,0,eave-1.18,.389,.343)
    for(const y of [0,beam-1.58])drum(gold,y,.122,.418)
    drum(dark,beam-1.45,.17,.41)
  })
  build(name+'Beam',(box,drum,hull)=>{
    box(dark,0,.215,0,span+.89,.43,.63)
    box(gold,0,.051,0,span+.93,.095,.673)
    box(red,0,.268,0,span+1.04,.22,.68)
    box(jade,0,.571,0,span-.24,.323,.398)
    if(main)box(red,0,1.11,0,span+.59,.826,.47)
    const y=eave-beam
    box(navy,0,y-.406,0,span+.78,.301,.69)
    box(bronze,0,y-.079,0,span+1.05,.19,1.04)
    for(const i of [-2,-1,0,1,2]){
      if(main&&i===0)continue
      const x=span*i/4+(main&&Math.abs(i)===1?i*.354:0)
      box(gold,x,y-.392,0,.373,.378,.94)
      box(jade,x,y-.236,0,.802,.164,1.383)
    }
    for(const side of sides){
      // Two stepped corbels cut a small arch out of each opening.
      const x=side*span*.5
      for(const z of sides){
        const v=z*.235
        hull(bronze,[[.19,-1.06],[.5,-.67],[.53,0],[.19,0]].map(([u,y])=>[x-side*u,y,v])
          .flatMap(([u,y,z])=>[[u,y,z],[u,y,0]]))
      }
      box(red,x-side*.599,-.144,0,1.06,.297,.47)
      box(gold,x-side*.558,-.352,0,.681,.151,.5)
      box(jade,x-side*.541,-.52,0,.398,.185,.5)
    }
  })
  // Follow the rise of the hip towards each corner. The fascia and
  // underside share the same turned-up profile as the tiled surface.
  build(name+'Roof',(box,drum,hull,tri)=>{
    const s=main?1:.777
    const levels=[[0,1.53,.612,0],[.139,1.53,.612,0],[.293,1.49,.607,.045],
      [.604,.88,.427,.395],[1.351,.088,.196,1.366]]
    const rings=levels.map(([y,d,b,end])=>{
      const row=[]
      for(const a of sides)for(const u of [-1,-.817,-.56,.56,.817,1]){
        const rise=Math.abs(u)===1?b:Math.abs(u)>.56?b*.226:0
        row.push([a*u*(w-end*s),s*(y+rise),a*d*s])
      }
      return row
    })
    for(let k=1;k<rings.length;k++){
      const a=rings[k-1],b=rings[k]
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length,hip=i%6===5
        const color=k===1?gold:k===2?navy:hip?0x194354:k===3?tile:0x246175
        tri(a[i],a[j],b[i],color)
        tri(a[j],b[j],b[i],color)
      }
    }
    for(const k of [0,4]){
      const a=rings[k]
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length
        tri(a[k?j:i],[0,k?1.351*s:0,0],a[k?i:j],navy)
      }
    }
    const r=w-1.362*s
    box(gold,0,1.427*s,0,r*2+.24,.195*s,.317*s)
    for(const side of sides){
      const pts=[[r-.71,1.485],[r+.08,1.357],[r+.356,1.984],[r+.144,1.918]]
      hull(gold,pts.flatMap(([x,y])=>sides.map(z=>[side*x,y*s,z*.157*s])))
    }
  })
  for(const a of sides){
    const x=a*(main?inner:outer),group=main?hall:a<0?left:right
    place('Foot',group,x,0)
    place(name+'Post',group,x,1.18)
    if(!main||a===1){
      const mid=main?0:a*(outer+inner)/2
      place(name+'Beam',group,mid,beam)
      place(name+'Roof',group,mid,eave)
    }
  }
}

// The two tablets are fixed on opposite faces of the main beam.
for(const face of sides){
  const name=face>0?'Front':'Back'
  build(name,(box,drum,hull)=>{
    box(bronze,0,0,0,3.311,1.648,.224)
    box(light,0,0,.105*face,3.213,1.568,.069)
    box(0x10344a,0,0,.135*face,3.083,1.433,.061)
    // Hand-cut 太平, read from right to left on either approach.
    function stroke(x,y,u,v,w=.118){
      const k=w*.5/Math.hypot(u-x,v-y),dx=k*(v-y),dy=k*(x-u)
      const pts=[]
      for(const [a,b] of [[x,y],[u,v]])for(const s of sides)for(const z of [.161,.207])
        pts.push([face*(a+s*dx),b+s*dy,face*z])
      hull(light,pts)
    }
    stroke(.18,.206,1.179,.206)
    stroke(.694,.552,.613,.008,.14)
    stroke(.618,.062,.427,-.286,.14)
    stroke(.456,-.241,.139,-.484,.134)
    stroke(.711,.173,.929,-.244,.13)
    stroke(.904,-.206,1.219,-.474,.13)
    stroke(.597,-.293,.757,-.491,.119)
    stroke(-1.146,.45,-.208,.45)
    stroke(-.682,.43,-.682,-.558,.139)
    stroke(-1.228,-.133,-.131,-.133)
    stroke(-1.062,.286,-.915,.039)
    stroke(-.293,.295,-.454,.044)
  })
  place(name,plaque,0,7.348,.424*face)
}

const base=new Matrix4()
export function drawPaifang(b,o){
  const prev=b.transform
  b.transform=base.makeRotationY(o.yaw).setPosition(o.x,o.y,o.z)
  for(const p of gateParts)if(!(o.stripped&p.group)){
    if(p.type==='gateFoot')b.put('sandShadow',p.x,.009,.042,2.628,1,2.831,0x251627)
    b.put(p.type,p.x,p.y,p.z,1,1,1,0xffffff)
  }
  b.transform=prev
}

const local=new Matrix4(),rot=new Quaternion(),tilt=new Quaternion()
const up=new Vector3(0,1,0),across=new Vector3(1,0,0),along=new Vector3(0,0,1)
const point=new Vector3(),vertex=new Vector3()
function release(p,event){
  const r=random(391,p.id+631),post=p.type.endsWith('Post'),roof=p.type.endsWith('Roof')
  const sign=Math.sign(p.x)||1,foot=p.type==='gateFoot',tablet=p.group===plaque
  const force=event.reduced?.49:1,side=event.dx,forward=event.dz
  const vx=(tablet?side*1.79:side*2.3+sign*(roof?1.19:foot?.57:.65))*force
  const vz=(tablet?Math.sign(p.z)*3.75+forward*1.25:
    forward*(roof?5.33:post?.8:foot?1.55:2.61)+(r()-.5)*1.43)*force
  const vy=(foot?2.6:tablet?.91:roof?1.23:.7)*force
  const axis=new Vector3(forward||.29,0,-side-sign*.34).normalize()
  const delay=foot?0:post?.032:tablet?0:roof?.168:.106
  const yaw=(r()-.5)*1.06*force
  const land=post?.81:(vy+Math.sqrt(vy*vy+36*p.y))/18
  return {p,post,roof,tablet,vx,vy,vz,delay,axis,yaw,force,land,sign}
}

// Let the columns pivot at their broken feet before sliding. The caps
// separate a beat later, dipping towards the unsupported outer end.
const rebound=.262
function trajectory(a,time){
  const {p,post,roof,tablet,vx,vy,vz,axis,yaw,force,land,sign}=a
  const t=Math.max(0,time-a.delay),u=clamp(t/land),after=Math.max(0,t-land)
  const drift=u*land+.19*(1-Math.exp(-5*after))
  const bounce=clamp(after/rebound),spring=bounce*(1-bounce)*4*force
  rot.setFromAxisAngle(up,yaw*u)
  if(post){
    const tip=clamp(t/.81)
    rot.multiply(tilt.setFromAxisAngle(axis,Math.PI*.5*tip*(.34+.66*tip)-.093*spring))
  }else if(tablet){
    rot.multiply(tilt.setFromAxisAngle(across,-Math.sign(vz||1)*(Math.PI*.5*u-.236*spring)))
  }else{
    rot.multiply(tilt.setFromAxisAngle(along,-sign*force*(roof?.49:.326)*Math.sin(Math.PI*u)))
    rot.multiply(tilt.setFromAxisAngle(across,(roof?.21:.09)*Math.sin(u*Math.PI)+.127*spring))
  }
  const data=gateGeometry[p.type].attributes.position
  let floor=0
  for(let i=0;i<data.count;i++)
    floor=Math.max(floor,-vertex.fromBufferAttribute(data,i).applyQuaternion(rot).y)
  point.set(p.x+vx*drift,Math.max(floor,p.y+(vy-9*t)*t)+.147*spring,p.z+vz*drift)
  return floor
}

function fall(b,a,time){
  const {p,tablet,yaw}=a,floor=trajectory(a,time)
  b.transform=local.makeRotationFromQuaternion(rot).setPosition(point).premultiply(base)
  b.put(p.type,0,0,0,1,1,1,0xffffff)
  if(point.y-floor<.52){
    b.transform=base
    b.put('sandShadow',point.x,.012,point.z,1.38*(p.x1-p.x0),1,tablet?2.57:1.48*(p.z1-p.z0),0x362134,yaw)
  }
}

function pieces(event){
  return event.pieces??=gateParts.filter(p=>event.mask&p.group).map(p=>release(p,event))
}

// Each partial failure keeps its own clock, even if the rest falls later.
export function updateGates(wave,listener,onBreak,landing){
  for(const entry of wave.activeGates){
    const {o,event,checked}=entry,t=wave.time-event.start
    entry.checked=t
    if(listener.age!==2||t>=2.64){
      wave.activeGates.delete(entry)
      continue
    }
    if(!onBreak||Math.hypot(listener.x-o.x,listener.z-o.z)>110)continue
    let pending=false
    for(const a of pieces(event)){
      const {p,post,tablet,roof}=a,first=a.delay+a.land
      if(t<first+rebound)pending=true
      if(t<first||checked>=first+rebound)continue
      const foot=p.type==='gateFoot'
      const kind=foot?'gateFootDrop':post?'gatePostDrop':tablet?'gateTabletDrop':
        roof?'gateRoofDrop':'gateBeamDrop'
      const weight=(foot?.8:post?.85:tablet?.93:roof?.82:.64)*
        (p.group===hall||tablet?1:.88)*(event.reduced?.74:1)
      for(let i=0;i<2;i++){
        const when=first+i*rebound
        if(checked>=when||t<when)continue
        trajectory(a,when)
        // The pivot is at the foot. Pan a fallen column from its middle.
        if(post)point.add(vertex.set(0,(p.y1-p.y0)/2,0).applyQuaternion(rot))
        const at={x:o.x+o.front*point.x,y:o.y+point.y,z:o.z+o.front*point.z}
        landing(onBreak,listener,roof&&i?'gateSettleDrop':kind,at,weight*(i?(roof?.63:.39):1))
      }
    }
    if(!pending)wave.activeGates.delete(entry)
  }
}

export function drawPaifangEffects(b,o,time){
  const parent=b.transform,alpha=b.opacity
  base.makeRotationY(o.yaw).setPosition(o.x,o.y,o.z)
  for(const event of o.bursts){
    const t=time-event.start
    if(t<0||t>=2.64)continue
    b.opacity=alpha*clamp((2.64-t)/.63)
    for(const a of pieces(event))fall(b,a,t)
  }
  b.transform=parent
  b.opacity=alpha
}
