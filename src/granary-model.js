import { Matrix4, Quaternion, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { section } from './animal-facets.js'
import { clamp, random } from './rules.js'

export const hatch=1, thatch=2, frame=4, whole=7
const beam=0x883c21,bark=0x54292a,timber=0xa45026,reed=0xe39b49,rope=0x99562d
const bronze=0xc57b32,gold=0xffc149,cream=0xffeb9a,brick=0xad2816,iron=0x303344
const white=0xffffff,steps=Math.PI/6,sides=[-1,1]
const point=(i,r,y)=>[Math.sin(i*steps)*r,y,Math.cos(i*steps)*r]
export const storeGeometry={},storeParts=[]

// Each staved wall and each tied section of thatch spans two faces.
// Neighbouring sections share their edges until the bands break.
function make(type,group,paint,angle=0){
  const g=section((loft,hull,tri)=>{
    function block(color,x,y,z,w,h,d,a=0){
      const c=Math.cos(a),s=Math.sin(a),pts=[]
      for(const i of sides)for(const j of sides)for(const k of sides)
        pts.push([x+(i*w*c+k*d*s)/2,y+j*h/2,z+(k*d*c-i*w*s)/2])
      hull(color,pts)
    }
    function course(i,r1,r2,y1,y2,color,inner=0){
      const back=inner?[point(i-.5,inner,y1),point(i+.5,inner,y1),
        point(i-.5,inner,y2),point(i+.5,inner,y2)]:[[0,y1,0],[0,y2,0]]
      hull(color,[point(i-.5,r1,y1),point(i+.5,r1,y1),
        point(i-.5,r2,y2),point(i+.5,r2,y2),...back])
    }
    paint(block,course,hull,tri)
  })
  g.rotateY(angle)
  g.computeBoundingBox()
  const {min,max}=g.boundingBox,center=g.boundingBox.getCenter(new Vector3())
  storeParts.push({type,group,id:storeParts.length,x:center.x,y:center.y,z:center.z,
    x0:min.x,x1:max.x,y0:min.y,y1:max.y,z0:min.z,z1:max.z})
  g.translate(-center.x,-center.y,-center.z)
  storeGeometry[type]=g
}

make('storePost',frame,block=>{
  block(0x81736a,0,.17,0,1.152,.34,1.152)
  block(0xc3b196,0,.495,0,.953,.31,.953)
  block(beam,0,1.636,0,.654,1.972,.654)
  for(const y of [.784,2.336])block(bark,0,y,0,.712,.187,.712)
  block(bronze,0,2.205,0,.692,.08,.692)
  block(timber,0,2.553,0,1.131,.224,1.131)
})
const post=storeParts.pop()
for(const sx of sides)for(const sz of sides)for(const outer of [false,true]){
  const x=sx*(outer?3.58:1.81),z=sz*(outer?1.81:3.58)
  storeParts.push({...post,id:storeParts.length,x,z,solid:true,
    x0:post.x0+x,x1:post.x1+x,z0:post.z0+z,z1:post.z1+z})
}

for(let k=0;k<6;k++){
  const angle=k*2*steps
  make('storeFloor'+k,frame,(block,course)=>{
    for(let i=0;i<=1;i++){
      course(i,4.812,4.812,2.662,3.033,bark)
      course(i,4.951,4.951,3.032,3.223,timber)
    }
  },angle)
  make('storeWall'+k,frame,(block,course)=>{
    for(let i=0;i<=1;i++){
      course(i,4.48,4.48,3.223,7.152,i?0xe39749:0xeeb15f,4.202)
      for(const y of [3.344,4.22,6.687,7.021]){
        course(i,4.62,4.62,y-.125,y+.125,y===4.22?timber:beam,4.4)
        if(y!==4.22)course(i,4.64,4.64,y+.035,y+.101,bronze,4.549)
      }
      for(const y of [4.839,5.442,6.045])course(i,4.491,4.491,y,y+.049,0xb9662c,4.435)
      const [x,,z]=point(i+.5,4.455,0)
      block(beam,x,5.21,z,.232,4.17,.232,(i+.5)*steps)
      for(const y of [3.4,6.694])block(iron,x,y,z,.298,.253,.286,(i+.5)*steps)
    }
  },angle)
  make('storeStraw'+k,thatch,(block,course,hull)=>{
    for(let i=0;i<=1;i++){
      const sheet=(r,R,y,Y,color)=>hull(color,sides.flatMap(s=>{
        const a=i+s*.5
        return [point(a,r,y),point(a,r,y-.291),point(a,R,Y),point(a,R,Y-.291)]
      }))
      course(i,5.672,5.792,7.151,7.467,i?0xaf6427:0xbc6b28,4.182)
      sheet(5.812,3.675,7.467,8.592,i?0xf4ac32:0xffc04a)
      // A few uneven bundles at the eave break up the cut straw edge.
      for(let b=-2;b<=2;b++){
        const a=i*steps,c=Math.cos(a),s=Math.sin(a)
        const straw=(x,y,z)=>[x*c+z*s,y,z*c-x*s]
        const x=b*.558,lo=7.04+((b+2+i*2)%3)*.081
        hull(b%2?0xe89928:0xffb939,[straw(x-.273,7.48,5.628),straw(x+.281,7.48,5.628),
          straw(x+.20,lo+.08,5.565),straw(x-.221,lo,5.538),straw(x,7.37,5.335)])
      }
      sheet(3.886,1.623,8.572,9.746,i?0xe89128:0xf5a831)
      sheet(1.849,.457,9.708,10.411,i?0xffc551:0xffd25c)
      // Ties follow the pitch of each layer, ending just past the drip edge.
      const line=[[5.81,7.388],[3.74,8.592],[1.68,9.736],[.42,10.44]]
      for(let j=1;j<line.length;j++){
        const pts=[]
        for(const [r,y] of [line[j-1],line[j]])for(const side of sides){
          const a=i+.5+side*.115/r
          pts.push(point(a,r+.086,y+.054),point(a,r-.095,y-.066))
        }
        hull(rope,pts)
      }
    }
  },angle)
}
make('storeKnot',thatch,(block,course)=>{
  for(let i=0;i<12;i++){
    course(i,.532,.334,10.115,10.824,reed)
    course(i,.438,.438,10.638,10.812,rope)
    course(i,.344,.561,10.812,11.126,i%2?0xffc948:0xffdd6c)
  }
})

// The coloured lozenge and the raised ear of millet read from the road.
make('storeSign',frame,(block,course,hull)=>{
  for(const [r,z,color] of [[1.263,4.452,bark],[1.189,4.541,gold],[1.111,4.628,brick]]){
    const pts=[]
    for(const d of [z-.101,z+.015])pts.push([r,5.456,d],[-r,5.456,d],[0,5.456+r,d],[0,5.456-r,d])
    hull(color,pts)
  }
  block(cream,0,5.38,4.674,.083,1.24,.06)
  for(const side of sides)for(let i=0;i<3;i++){
    const y=5.109+i*.263,w=i===2?.342:.456
    hull(gold,[[.014,y],[.197,y+.013],[w,y+.257],[.211,y+.225]]
      .flatMap(([x,h])=>[[side*x,h,4.639],[side*x,h,4.727]]))
  }
  hull(cream,[[0,6.271],[-.13,6.069],[0,5.841],[.13,6.069]]
    .flatMap(([x,h])=>[[x,h,4.652],[x,h,4.74]]))
})
make('storeSpout',frame,block=>{
  block(bark,0,3.315,4.659,2.362,1.72,.72)
  block(0x341e26,0,3.323,5.04,1.596,1.244,.123)
  block(beam,0,4.144,4.933,2.898,.256,.886)
  for(const side of sides){
    block(timber,side*.964,3.284,5.123,.291,1.767,.594)
    block(bronze,side*.964,2.571,5.127,.331,.182,.631)
  }
})
make('storeGate',hatch,block=>{
  for(let i=-2;i<=2;i++)block(i%2?0xb95a26:0xd0702c,i*.307,2.626,5.269,.302,2.489,.217)
  for(const y of [1.599,3.652]){
    block(iron,0,y,5.414,1.609,.193,.12)
    for(const side of sides)block(gold,side*.638,y,5.49,.093,.093,.065)
  }
  block(bark,0,2.572,5.448,1.876,.238,.208)
  block(gold,0,2.539,5.619,.306,.425,.149)
  block(iron,0,2.525,5.71,.067,.145,.064)
})

make('storeFill',frame,(block,course)=>{
  for(let i=0;i<12;i++){
    course(i,4.254,1.318,6.47,6.964,i%2?0xf3ac31:0xffc553)
    course(i,1.322,.21,6.964,7.104,0xffd478)
  }
})

// The intact store uses one instanced draw per structural group.
// The individual, centred pieces are needed only for contact and flight.
const packed=[[frame,'storeBody'],[thatch,'storeRoof']]
for(const [mask,type] of packed){
  const parts=storeParts.filter(p=>p.group===mask)
  storeGeometry[type]=mergeGeometries(parts.map(p=>storeGeometry[p.type].clone().translate(p.x,p.y,p.z)))
}
storeGeometry.spiltMillet=section((loft,hull,tri)=>{
  const r=random(654,23)
  const outer=[],inner=[]
  for(let i=0;i<12;i++){
    outer.push(point(i,.47+r()*.056,0))
    inner.push(point(i,.16+r()*.06,.69+r()*.105))
  }
  for(let i=0;i<12;i++){
    const j=(i+1)%12
    tri(outer[i],outer[j],inner[i],i%2?0xed9b24:0xeeac30)
    tri(outer[j],inner[j],inner[i],0xffb83e)
    tri(inner[i],inner[j],[0,1,0],i%2?0xffd55b:0xffc041)
    tri([0,0,0],outer[j],outer[i],0xdc8f36)
  }
})

const root=new Matrix4()
export function drawGranary(b,o){
  if(o.hit)return
  const prev=b.transform
  b.transform=root.makeRotationY(o.yaw).setPosition(o.x,o.y,o.z)
  b.put('sandShadow',0,.008,0,13.58,1,13.58,0x361e22)
  for(const [mask,type] of packed)if(!(o.stripped&mask))b.put(type,0,0,0,1,1,1,white)
  for(const a of storeParts){
    if(a.type==='storePost')b.put('sandShadow',a.x,.012,a.z,2.47,1,2.47,0x251528)
    if(a.group===hatch&&!(o.stripped&hatch))b.put(a.type,a.x,a.y,a.z,1,1,1,white)
  }
  b.transform=prev
}

const local=new Matrix4(),rot=new Quaternion(),tilt=new Quaternion()
const up=new Vector3(0,1,0),v=new Vector3()
function support(p,q){
  const pos=storeGeometry[p.type].attributes.position
  let low=0
  for(let i=0;i<pos.count;i++)low=Math.min(low,v.fromBufferAttribute(pos,i).applyQuaternion(q).y)
  return -low
}

function release(p,e){
  const r=random(692,p.id+391),roof=p.type.startsWith('storeStraw')
  const post=p.type==='storePost',wall=p.type.startsWith('storeWall')
  const gate=p.group===hatch,sign=p.type==='storeSign'
  const f=e.reduced?.54:1,dir=Math.atan2(p.x,p.z)
  const across=Math.sin(dir),forward=Math.cos(dir)
  const slab=p.type.startsWith('storeFloor')
  const outward=roof?2.983:slab?.35:wall?1.83:post?.91:2.09
  const speed=outward*(roof?.83+.17*f:f)
  const vx=gate?(e.dx<0?-1:1)*4.23*f:
    speed*across+f*(e.dx*1.51+(r()-.5)*1.58)
  const vz=gate?2.64*f:speed*forward+f*(e.dz*1.51+(r()-.5)*1.58)
  const vy=(roof?2.77+r()*1.52:gate?3.25:wall?1.22:1.35+r()*2.52)*f
  const axis=gate?new Vector3(-1,0,0):(roof||wall?new Vector3(forward,0,-across):new Vector3(vz,0,-vx)).normalize()
  const yaw=(r()-.5)*(post?1.64:.75)*f
  const angle=roof?2.44+r()*.39:slab?.144:post||gate||sign?Math.PI/2:wall?1.42:Math.PI
  rot.setFromAxisAngle(up,yaw).multiply(tilt.setFromAxisAngle(axis,angle))
  const land=(vy+Math.sqrt(vy*vy+36*Math.max(0,p.y-support(p,rot))))/18
  return {p,vx,vy,vz,axis,angle,land,yaw,bounce:Math.max(.08,(18*land-vy)*.021),f,
    delay:e.mask&frame?(roof?.126:wall?.067:0)+r()*.063:0}
}
const position=new Vector3()
function trajectory(a,t){
  const {p,land,axis,angle,yaw,vx,vy,vz,bounce,f}=a
  t=Math.max(0,t-a.delay)
  const u=clamp(t/land),after=Math.max(0,t-land),s=clamp(after/bounce)
  const drift=land*u+.103*(1-Math.exp(-5*after))
  rot.setFromAxisAngle(up,yaw*u).multiply(tilt.setFromAxisAngle(axis,
    angle*u*(.28+.72*u)-.136*f*Math.sin(s*Math.PI)))
  const floor=support(p,rot)
  const x=p.x+vx*drift,z=p.z+vz*drift,y=Math.max(floor,p.y+(vy-9*t)*t)+9*bounce*bounce*s*(1-s)
  position.set(x,y,z)
  return floor
}

function fall(b,a,t){
  const {p}=a,floor=trajectory(a,t),{x,y,z}=position
  b.transform=local.makeRotationFromQuaternion(rot).setPosition(position).premultiply(root)
  b.put(p.type,0,0,0,1,1,1,white)
  if(y-floor<.71){
    b.transform=root
    const w=Math.max(p.x1-p.x0,p.z1-p.z0)
    b.put('sandShadow',x,.009,z,w*1.38,1,w*1.38,0x422326)
  }
}

// A short jet through the open slide, then a widening spill. The last
// grains settle against the rising pile instead of falling through it.
const kernels=[cream,0xffc338,0xf9b023,0xffdc73]
const pileRise=t=>clamp((t-.49)/1.01)**.62
const outlet=5.137,apron=6.68
function pour(b,e,t){
  const full=e.mask&frame,r=random(319,838)
  const force=e.reduced?.61:1,n=full?148:128
  b.transform=root
  const rise=pileRise(t)
  const z0=full?0:apron
  const w=full?8.43:3.47,d=full?8.1:2.69
  const high=full?1.642:.807
  if(rise>0)b.put('spiltMillet',0,.005,z0,w*rise,high*rise,d*rise,white)
  for(let i=0;i<(e.reduced?n>>1:n);i++){
    const a=r()*Math.PI*2,k=full?Math.sqrt(r())*3.84:0
    const x=full?Math.sin(a)*k:(r()-.5)*1.22,z=full?Math.cos(a)*k:outlet
    const y=full?5.82+r()*.94:2.863+r()*.746
    const vx=(full?Math.sin(a)*3.94+e.dx*2.54:(r()-.5)*3.43)*force
    const vz=full?(Math.cos(a)*3.94+e.dz*2.54)*force:1.15+r()*2.11*force
    const vy=full?r()*4.22*force:r()*.848
    const size=(full?.208:.117)*(.69+r()*.666)
    const dt=t-i/n*(full?.246:1.23)
    if(dt<=0)break
    const land=(vy+Math.sqrt(vy*vy+36*y))/18
    const after=Math.max(0,dt-land),s=clamp(after/.253)
    const drift=Math.min(dt,land)+.171*(1-Math.exp(-6*after))
    const X=x+vx*drift,Z=z+vz*drift
    const floor=.042+high*Math.max(0,rise-1.88*Math.hypot(X/w,(Z-z0)/d))
    const Y=Math.max(floor,y+(vy-9*dt)*dt)+.602*s*(1-s)
    b.put('stone',X,Y,Z,size*1.77,size,size,kernels[i%4],a+drift*7,a,drift*4.91)
  }
}

// A sector number changes the mesh, but all six sectors use the same material.
export const storeMaterial=type=>type.replace(/\d$/,'')
const weights={storeGate:.87,storePost:.74,storeFloor:.69,storeWall:.79,
  storeStraw:.82,storeKnot:.64,storeSpout:.62,storeSign:.61}
function pieces(e){
  return e.pieces??=storeParts.filter(p=>p.type!=='storeFill'&&(p.group&e.mask)).map(p=>release(p,e))
}

// A hatch stream and the wider spill from a collapsing bin can overlap.
// Track the release instead of the building, which may already be gone.
export function updateStores(wave,listener,onBreak,landing){
  for(const entry of wave.activeStores){
    const {o,event,checked}=entry,t=wave.time-event.start
    entry.checked=t
    if(listener.age!==2||t>=2.97){
      wave.activeStores.delete(entry)
      continue
    }
    if(!onBreak||Math.hypot(listener.x-o.x,listener.z-o.z)>110)continue
    const at=(x,y,z)=>({x:o.x+o.front*x,y:o.y+y,z:o.z+o.front*z})
    const full=event.mask&frame,force=event.reduced ? .74 : 1
    let pending=false
    if(event.mask&(hatch|frame)){
      const duration=full?(event.reduced?1.42:1.68):(event.reduced?1.52:2.14)
      if(t<duration){
        pending=true
        event.elapsed=t
        const u=clamp(t/(full?.89:.53))
        const y=(full?6.29:3.23)*(1-u*u)+pileRise(t)*(full?1.642:.807)
        const z=full?0:outlet+(apron-outlet)*u
        landing(onBreak,listener,full?'storeSpill':'storePour',at(0,y,z),force,undefined,event)
      }
    }
    for(const a of pieces(event)){
      const first=a.delay+a.land
      if(t<first+a.bounce)pending=true
      if(t<first||checked>=first+a.bounce)continue
      const kind=storeMaterial(a.p.type)
      for(let i=0;i<2;i++){
        const when=first+i*a.bounce
        if(checked>=when||t<when)continue
        trajectory(a,when)
        const point=at(position.x,position.y,position.z)
        landing(onBreak,listener,kind+'Drop',point,weights[kind]*force*(i ? .38 : 1))
      }
    }
    if(!pending)wave.activeStores.delete(entry)
  }
}

export function drawGranaryEffects(b,o,time){
  const prev=b.transform,alpha=b.opacity
  root.makeRotationY(o.yaw).setPosition(o.x,o.y,o.z)
  for(const e of o.bursts){
    const t=time-e.start
    if(t<0||t>=2.97)continue
    b.opacity=alpha*clamp((2.97-t)/.687)
    for(const a of pieces(e))fall(b,a,t)
    if(e.mask&(hatch|frame))pour(b,e,t)
  }
  b.transform=prev
  b.opacity=alpha
}
