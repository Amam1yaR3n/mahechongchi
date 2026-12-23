import { Euler, Float32BufferAttribute, Quaternion, Triangle, Vector3 } from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random } from './rules.js'
import { elevation, GRAVITY, shoreDistance } from './terrain.js'
import { blocksDeerRun } from './giant-deer.js'

// The snow cornice and the hanging ice each have a closed fracture face.
// Keep the origin near their centre of mass for the subsequent tumble.
const points={},planes={}
export const icicleGeometry={}
function cut(name,vertices){
  points[name]??=[]
  points[name].push(...vertices)
  const g=new ConvexGeometry(vertices),{position,normal}=g.attributes
  const faces=[],colors=[]
  planes[name]??=[]
  planes[name].push(faces)
  for(let i=0;i<position.count;i+=3){
    const n=new Vector3().fromBufferAttribute(normal,i)
    const a=new Vector3().fromBufferAttribute(position,i)
    faces.push({n,d:n.dot(a)})
    for(let j=i;j<i+3;j++){
      const y=position.getY(j)
      if(name==='iceLedge'){
        if(n.y>.26 || y>.32)colors.push(.93,.99,1)
        else if(y>.06)colors.push(.69,.9,1)
        else colors.push(.1,.39,.71)
      }else{
        const u=(.26-y)/1.04
        colors.push(.125+.53*u,.61+.38*u,.89+.11*u)
      }
    }
  }
  g.setAttribute('deposit',new Float32BufferAttribute(colors,3))
  icicleGeometry[name]=icicleGeometry[name]?mergeGeometries([icicleGeometry[name],g]):g
}
const rim=[[-.47,-.44],[-.32,-.5],[.42,-.5],[.5,-.22],[.44,.36],[.27,.462],[-.145,.5],[-.36,.451],[-.5,.21]]
const shelf=(k,y)=>rim.map(([x,z])=>new Vector3(x*k,y+(y>0?.41*x+.14*z+.1*Math.sin(15*x):0),z*k))
cut('iceLedge',[...shelf(.89,-.5),...shelf(1,.055),...shelf(.88,.401),new Vector3(-.16,.94,-.27),new Vector3(.31,.69,.09)])
const prism=[[-.48,-.14],[-.25,-.43],[.24,-.39],[.5,.02],[.29,.41],[-.17,.49],[-.41,.28]]
const ring=(y,k,x,z)=>prism.map(([u,v])=>new Vector3(u*k+x,y,v*k+z))
const neck=ring(.131,.83,0,0)
cut('icicle',[...ring(.26,1.29,.045,-.045),...neck])
cut('icicle',[...neck,...ring(-.17,.572,.038,-.026),
  ...ring(-.56,.24,-.015,.041),new Vector3(-.089,-.74,.096)])

// Face the open side of the last buttress. Shoot back into the *tilted*
// glacier at the attachment height, then check the lane below independently.
export function seedIcicles(tile,peakHit){
  if(!tile.peaks.length || tile.kind==='desert')return
  const r=random(tile.i+3791,tile.j-691)
  if(r()>(tile.kind==='sea'?.86:.53))return
  for(let j=0;j<tile.peaks.length;j+=5){
    const end=tile.peaks[j+2].x<tile.x?4:0
    const peak=tile.peaks[j+end]
    let yaw=peak.part[8]+Math.PI/2
    if(Math.sin(yaw)*(tile.x-peak.x)+Math.cos(yaw)*(tile.z-peak.z)<0)yaw+=Math.PI
    const sn=Math.sin(yaw),c=Math.cos(yaw),s=.88+r()*.29
    for(const offset of [0,-3.5,3.5]){
      const u=offset*s
      const x=peak.x+c*u+sn*(peak.w*.62+3.5*s),z=peak.z-sn*u+c*(peak.w*.62+3.5*s)
      if(Math.max(Math.abs(x-tile.x),Math.abs(z-tile.z))>37 || Math.hypot(x-tile.x,z-tile.z-33)<14)continue
      if(tile.kind!=='sea' && shoreDistance(tile.grid,x,z)>-6*s)continue
      const y=elevation(tile.land,x,z),h=4.84*s
      const t=peakHit(peak,{x,y:y+h+.59*s,z},-sn*9*s,-c*9*s,0)
      if(t===null || t>.77 || t<.19)continue
      const at=(a,b)=>({x:x+(a*c+b*sn)*s,z:z+(b*c-a*sn)*s})
      if(tile.objects.some(a=>Math.hypot(a.x-x,a.z-z)<5.9*s+.63*a.w) ||
        tile.movers.some(a=>Math.hypot(a.x-x,a.z-z)<6.9*s+(a.size?6*a.size:2.5) ||
          blocksDeerRun(a,x,z,16*s)))continue
      if([-4.4,0,4.4].some(a=>{
        const v=at(a,0)
        return Math.abs(elevation(tile.land,v.x,v.z)-y)>.21*s
      }))continue
      const left=at(-4.8,-1.45)
      if(tile.peaks.some(p=>[.1,1.75].some(dy=>
        peakHit(p,{...left,y:y+dy},9.6*s*c,-9.6*s*sn)!==null)))continue
      const face=at(-4.5,0)
      if(tile.peaks.some(p=>[1,2.9,4.5].some(dy=>
        peakHit(p,{...face,y:y+dy*s},9*s*c,-9*s*sn,.81*s)!==null)))continue
      const depth=(t*9+2.93)*s,front=1.66*s
      const mx=(front-depth*.5)*sn,mz=(front-depth*.5)*c
      const parts=[['iceLedge',x+mx,y+h+.65*s,z+mz,10.4*s,1.3*s,depth,0xffffff,yaw]]
      // Two long teeth, split by a window. Smaller runnels hang a little
      // farther back than the main row and end well above a runner.
      const mirror=r()<.5?-1:1
      function hang(a,b,w,length){
        const p=at(a*mirror,b)
        const l=(length+.155)*s
        parts.push(['icicle',p.x,y+h+.155*s-.26*l,p.z,w*s,l,w*.88*s,
          r()<.5?0xf0ffff:0xd8f6ff,yaw+6.28*r()])
      }
      hang(-3.79,-.54,.63,1.27+r()*.5)
      hang(-3.13,-.34,.36,1.66+r()*.69)
      hang(-2.27,-.17,1.37,4.07+.3*r())
      hang(-1.39,.06,.59,2.26+r()*.5)
      hang(-.71,.14,.71,1.12+r()*.75)
      hang(.09,.25,.49,.56+r()*.48)
      hang(.95,.25,.94,2.14+r()*.47)
      hang(1.97,.16,1.19,3.5+.46*r())
      hang(2.87,-.06,.43,1.14+r()*.59)
      hang(3.43,-.43,.9,1.9+r()*.49)
      for(const a of [-3.48,-1.91,-1.04,.52,1.69,2.64,3.19])
        hang(a,-.69,.26+.16*r(),.51+r()*1.16)
      const o={type:'icicle',tile,x,y,z,s,yaw,w:16*s,d:16*s,h:h+1.89*s,parts,hit:false}
      peak.icicles=tile.icicles=o
      tile.objects.push(o)
      return
    }
  }
}

// Sweep the standing capsule against each convex section in turn. In
// particular the flared neck must not fill the space between the tips.
export function icicleHit(o,p,dx,dz,ds){
  if(o.hit || p.y>o.y+o.h || Math.hypot(p.x-o.x,p.z-o.z)>ds+9*o.s)return null
  let hit=null
  for(const part of o.parts){
    const [name,x,y,z,w,h,d,,yaw]=part
    if(name==='icicle' && (p.y+1.67<y-.74*h || Math.hypot(p.x-x,p.z-z)>ds+w+.35))continue
    const c=Math.cos(yaw),s=Math.sin(yaw)
    for(const hull of planes[name]){
      let enter=0,exit=hit?.travel??ds
      for(const f of hull){
        const nx=f.n.x*c/w+f.n.z*s/d,ny=f.n.y/h,nz=f.n.z*c/d-f.n.x*s/w
        const gap=nx*(p.x-x)+ny*(p.y+.83-y)+nz*(p.z-z)-f.d-
          .54*Math.abs(ny)-.3*Math.hypot(nx,ny,nz)
        const rate=nx*dx+nz*dz
        if(rate<0)enter=Math.max(enter,-gap/rate)
        else if(rate>0)exit=Math.min(exit,-gap/rate)
        else if(gap>0)exit=-1
        if(enter>exit)break
      }
      if(enter<=exit)hit={part,travel:enter}
    }
  }
  return hit
}

const tri=new Triangle(),point=new Vector3(),near=new Vector3()
export function icicleDistance(part,p){
  const [name,x,y,z,w,h,d,,yaw]=part
  const c=Math.cos(yaw),s=Math.sin(yaw)
  point.set(c*(p.x-x)-s*(p.z-z),p.y-y,s*(p.x-x)+c*(p.z-z))
  const position=icicleGeometry[name].attributes.position
  let best=Infinity
  const size=new Vector3(w,h,d)
  for(let i=0;i<position.count;i+=3){
    tri.setFromAttributeAndIndices(position,i,i+1,i+2)
    tri.a.multiply(size)
    tri.b.multiply(size)
    tri.c.multiply(size)
    best=Math.min(best,tri.closestPointToPoint(point,near).distanceToSquared(point))
  }
  return Math.sqrt(best)
}

function scatter(wave,x,y,z,r,reduced,floor,count,scale){
  for(let j=0;j<(reduced?Math.ceil(count*.32):count);j++){
    const a=j*2.4+.6*r(),speed=(2+7*r())*(reduced?.44:1)
    const s=(.07+.23*r())*scale
    const b=wave.chip(x,y,z,Math.sin(a)*speed,1.8+.94*speed,Math.cos(a)*speed,
      s,s*.62,s*(1+r()),j%3?0x96e2ff:0xedffff,r,floor,'iceSplinter')
    b.gravity=GRAVITY
    b.bounce=false
  }
}

export function icicleMaterial(o,part){
  if(part[0]==='iceLedge')return 'iceLedge'
  return part[5]>=3.5*o.s?'icicleLong':'icicleShort'
}

function soundAt(listener,onBreak,kind,part){
  if(!onBreak)return
  const x=part[1]-listener.x,z=part[3]-listener.z
  const distance=Math.hypot(x,part[2]-listener.y,z)
  if(distance<90)onBreak(kind,distance,x*Math.cos(listener.yaw)+z*Math.sin(listener.yaw))
}

// A single strike releases one tooth. The lip remains attached until
// its own fracture, the last tooth, or the supporting cap gives way.
export function shedIce(wave,o,nx,nz,reduced,target=null,listener,onBreak,source='wave'){
  if(o.hit || target && !o.parts.includes(target))return false
  const f=reduced?.48:1
  const all=!target || target[0]==='iceLedge'
  const partHit=target??o.parts[0]
  const kind=source==='support'?'icicleSupport':icicleMaterial(o,partHit)+(source==='direct'?'Hit':'')
  soundAt(listener,onBreak,kind,partHit)
  for(let i=o.parts.length-1;i>=0;i--){
    const part=o.parts[i]
    if(!all && part!==target && o.parts.length>1)continue
    o.parts.splice(i,1)
    const [name,x,y,z,w,h,d,color,yaw]=part
    const ledge=name==='iceLedge',r=random(x*37,z*107)
    const speed=f*(ledge?3:all?1+r()*2:6+r()*3)
    const b=wave.chip(x,y,z,nx*speed,ledge?1.6:-.35,nz*speed,w,h,d,color,r,o.y,name,true)
    b.iceSize=icicleMaterial(o,part)
    if(!ledge)b.iceFall=o.fall??={}
    // The last individual tooth takes the lip with it without the usual delay.
    if(ledge && !all)soundAt(listener,onBreak,'iceLedgeFree',part)
    b.yaw=yaw
    b.turn=f*(ledge?-.62:all?(i%2?1:-1)*(1.3+r()):4.6)
    b.delay=all?(ledge?.19:.015*Math.max(0,5*o.s+nx*(x-o.x)+nz*(z-o.z))):0
    b.life=1.8
    b.gravity=GRAVITY
    if(!ledge && h>3*o.s){
      scatter(wave,x,y+.23*h,z,r,reduced,o.y,6,.58)
      if(!all)scatter(wave,x,y-.55*h,z,r,reduced,o.y,8,.62)
    }
  }
  if(!o.parts.length){
    if(o.fall)o.fall.full=true
    o.hit=true
    wave.record?.(o)
  }
  return true
}

const angles=new Euler(),rotation=new Quaternion(),axis=new Vector3(),rest=new Quaternion()
// A strike below the centre of mass carries the tip forward. Resolve
// the torque in world space, independently of the original facet angle.
function tumble(b){
  axis.set(-b.vz,0,b.vx).normalize()
  rest.setFromAxisAngle(point.set(0,1,0),b.yaw)
  rotation.setFromAxisAngle(axis,b.spin).multiply(rest)
}
export function drawFallingIce(batch,b){
  tumble(b)
  angles.setFromQuaternion(rotation,'YXZ')
  batch.put(b.type,b.x,b.y,b.z,b.w,b.h,b.d,b.color,angles.y,angles.x,angles.z)
}
export function fallIcicle(wave,world,b,reduced){
  if(b.vy>0)return
  tumble(b)
  let contact=null
  for(const v of points[b.type]){
    point.set(v.x*b.w,v.y*b.h,v.z*b.d).applyQuaternion(rotation)
    const x=b.x+point.x,z=b.z+point.z,y=world.height(x,z),gap=b.y+point.y-y
    if(gap<=0 && (!contact || gap<contact.gap))contact={x,y,z,gap}
  }
  if(!contact)return
  b.life=0
  const {x,y,z}=contact,r=random(x*83,z*31)
  if(b.type==='iceLedge'){
    for(let j=-3;j<=3;j++){
      const X=b.x+j*b.w*.14*Math.cos(b.yaw),Z=b.z-j*b.w*.14*Math.sin(b.yaw)
      const Y=world.height(X,Z)
      scatter(wave,X,Y+.16,Z,r,reduced,Y,6,2.36)
    }
  }else{
    scatter(wave,x,y+.08,z,r,reduced,y,5+Math.ceil(b.h*2),.42+.81*b.w)
    // Continue the fracture up the shaft from its first contact point.
    for(const u of [-.44,-.13,.18]){
      point.set(0,u*b.h,0).applyQuaternion(rotation)
      scatter(wave,b.x+point.x,b.y+point.y,b.z+point.z,r,reduced,y,3,b.w)
    }
  }
  if(b.w>=.75)wave.impacts.cracks.strike(world,{age:3,v:18,yaw:Math.atan2(b.vx,-b.vz)},x,z,reduced,b.w>4?.47:.21)
  return contact
}

// The exposed tips are several metres out in front of the cliff. Test
// them individually, not against the bounding box of the whole glacier.
export function passIcicles(wave,world,o,p,dx,dz,width,lead,level,moved,reduced,onBreak){
  if(o.hit || level<1 || p.y>o.y+o.h+2 || p.y<o.y-4)return
  for(let i=o.parts.length-1;i>=0;i--){
    const a=o.parts[i]
    if(a[0]!=='icicle' || (level<2 && icicleMaterial(o,a)==='icicleShort'))continue
    const x=a[1]-p.x,z=a[3]-p.z
    const ahead=x*dx+z*dz,side=z*dx-x*dz
    const gap=Math.hypot(side,Math.max(0,a[2]-.74*a[5]-p.y-2))
    if(ahead< -moved || gap>width || ahead+.61*gap>.76*lead)continue
    const sign=Math.sign(side)||1
    if(!shedIce(wave,o,-dz*sign,dx*sign,reduced,level>=2?null:a,p,onBreak))continue
    world.dirty=true
    if(o.hit)return
  }
}
