import { BufferGeometry, Float32BufferAttribute, Vector3, Euler, Quaternion, Triangle } from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { clamp, random } from './rules.js'
import { smooth } from './motion.js'
import { shoreDistance } from './terrain.js'
import { impactSplash } from './sea-reptile.js'
import { directSpeed } from './impact-speed.js'

// Two weathered profiles, a broad buoyant slab and the steeper broken
// pieces trailing behind it. The wet skirt extends below the waterline.
const bed=[
  [-.85,-.22],[-.44,-.86],[.33,-.81],[.89,-.47],
  [.95,.22],[.44,.7],[-.33,.86],[-.95,.51],
]
const hulls={}
function stone(name,broken){
  const points=[]
  for(let i=0;i<bed.length;i++){
    const [x,z]=bed[i],t=broken?.78+.14*Math.sin(i*3):1
    points.push(new Vector3(x*.76,-.49,z*.73*t),
      new Vector3(x,.16+.11*Math.sin(i*2),z*t),
      new Vector3(.77*x-.075,(broken?.74:.55)+.125*Math.sin(i*2.67+.1),.77*z*t))
  }
  points.push(new Vector3(-.34,broken?1.13:.84,.13),new Vector3(.29,broken?.81:.76,-.25))
  const shell=new ConvexGeometry(points),pos=shell.attributes.position
  const planes=hulls[name]=[],vertices=[],tones=[]
  function face(a,b,c,tone){
    vertices.push(...a,...b,...c)
    for(let i=0;i<3;i++)tones.push(tone,tone,tone)
  }
  // Cut tapered, six-sided gas pockets into selected broad faces.
  // Retain all three outer edges so the neighbouring facets stay sealed.
  for(let i=0;i<pos.count;i+=3){
    const corners=[0,1,2].map(j=>new Vector3().fromBufferAttribute(pos,i+j))
    const tri=new Triangle(...corners),n=tri.getNormal(new Vector3())
    planes.push({n,limit:n.dot(corners[0])})
    const [a,b,c]=corners,centre=tri.getMidpoint(new Vector3())
    const tone=centre.y<.18?.6:centre.y<.42?.78:1
    const r=random(Math.round(a.x*77+b.y*34),Math.round(c.z*99))
    const radius=2*tri.getArea()/(a.distanceTo(b)+b.distanceTo(c)+c.distanceTo(a))
    if(centre.y<.29 || radius<.112 || r()<(broken?.54:.32)){
      face(a,b,c,tone)
      continue
    }
    const size=radius*(.31+.36*r())
    const pit=centre.clone().addScaledVector(n,-.86*size)
    const at=v=>v.clone().sub(centre).setLength(size*(.81+.18*r())).add(centre)
    const ring=corners.flatMap((v,j)=>[at(v),at(v.clone().lerp(corners[(j+1)%3],.5))])
    for(let j=0;j<3;j++){
      const u=corners[j],v=corners[(j+1)%3]
      const l=ring[2*j],m=ring[2*j+1],h=ring[(2*j+2)%6]
      face(u,v,m,tone)
      face(u,m,l,tone)
      face(v,h,m,tone)
      face(l,m,pit,.36)
      face(m,h,pit,.51)
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(vertices,3))
  g.setAttribute('deposit',new Float32BufferAttribute(tones,3))
  g.computeVertexNormals()
  return g
}
export const pumiceGeometry={
  pumiceSlab:stone('pumiceSlab',false),pumiceShard:stone('pumiceShard',true),
}

// Two staggered ribbons. Leave a continuous channel between the two,
// even with the individual rock motion and the player's shoulder width.
const drift=[
  // across, along, radius, shape, colour
  [-3.93,.2,2.61,0,0xe5cfae],
  [-7.44,1.46,1.18,1,0xb88c70],
  [-5.76,-3.29,1.27,0,0xe8c69b],
  [-3.14,3.86,.95,1,0xd9b68d],
  [3.56,-1.44,1.89,1,0xd7c4a9],
  [6.62,-2.1,1.14,0,0xc99c7b],
  [4.63,1.38,1.04,0,0xe4d2b6],
  [2.66,3.4,.64,1,0xb98b71],
]
export function seedPumice(tile){
  if(tile.kind!=='sea')return
  const r=random(tile.i+383,tile.j-1967)
  // Use the open stretches between volcanic islands before sharing a vent.
  const chance=tile.smoker ? .22 : tile.vents.length ? .65 : .85
  if(r()>chance)return
  for(let k=0;k<16;k++){
    const x=tile.x+r()*54-27,z=tile.z+r()*54-27
    if(shoreDistance(tile.grid,x,z)<22 ||
      tile.vents.some(v=>Math.hypot(v.x-x,v.z-z)<v.w*.68+14) ||
      tile.bombs?.some(b=>Math.hypot(b.endX-x,b.endZ-z)<15) ||
      tile.smoker && Math.hypot(tile.smoker.x-x,tile.smoker.z-z)<21)continue
    const yaw=(r()-.5)*1.53,s=.85+r()*.36,c=Math.cos(yaw),sn=Math.sin(yaw)
    const rocks=drift.map(([u,v,size,shape,color],i)=>{
      const X=x+s*(u*c+v*sn),Z=z+s*(v*c-u*sn)
      return {x:X,z:Z,s:size*s*(.94+.09*r()),yaw:r()*6.28,phase:r()*6.28,
        type:shape?'pumiceShard':'pumiceSlab',color,main:i===0,shore:shoreDistance(tile.grid,X,Z)}
    })
    if(rocks.some(a=>a.shore<a.s+8))continue
    const o={type:'pumice',x,y:0,z,yaw,s,w:22*s,d:22*s,h:3*s,rocks,tile,hit:false}
    tile.objects.push(o)
    tile.pumice=o
    return
  }
}

// Match the ocean's three long waves and the flat area under the runner.
// All vertices of a rock share one rigid pose, including its collision hull.
function water(x,z,shore,p,t){
  const weight=smooth(1,19,shore)*smooth(38,156,(x-p.x)**2+(z-p.z)**2)
  return weight*(.21*Math.sin(.094*x+.158*z-.94*t)+.13*Math.sin(-.17*x+.137*z-1.13*t)
    +.09*Math.sin(.063*x-.261*z-1.34*t))
}
export function pumicePose(a,p,time,reduced){
  const t=p.world??time,phase=a.phase,power=reduced?.35:1
  const sway=a.push,age=sway?time-sway.start:0
  const slide=sway?smooth(0,.24,age)*(1-smooth(sway.hold,sway.hold+1.35,age)):0
  const x=a.x+power*.16*Math.sin(.82*t+phase)+(sway?.dx??0)*slide
  const z=a.z+power*.13*Math.cos(.67*t+phase)+(sway?.dz??0)*slide
  const height=(u,v)=>water(x+u,z+v,a.shore,p,t)
  const y=height(0,0)+.045*power*Math.sin(1.74*t+phase)
  const yaw=a.yaw+.054*power*Math.sin(.86*t+phase)+slide*.32
  const c=Math.cos(yaw),sn=Math.sin(yaw)
  const pitch=(height(-sn,-c)-height(sn,c))*.5+.036*power*Math.cos(t+phase)
  const roll=(height(c,-sn)-height(-c,sn))*.5+.048*power*Math.sin(t*.79+phase)
  return {x,y,z,yaw,pitch,roll}
}

export function drawPumice(b,o,p,time,reduced,icon=false){
  if(o.hit)return
  const near=!icon && Math.hypot(o.x-p.x,o.z-p.z)<68
  for(const a of o.rocks){
    const {x,y,z,yaw,pitch,roll}=pumicePose(a,p,time,reduced)
    const s=a.s
    b.put(a.type,x,y,z,s,s,s,a.color,yaw,pitch,roll)
    if(!near)continue
    for(let i=0;i<6;i++){
      const angle=yaw+i*Math.PI/3,d=s*(.87+.035*Math.sin(3*i+time))
      const w=.54+.29*Math.sin(4*i+1.86*time+a.phase)
      b.put('ventFoam',x+Math.sin(angle)*d,.032,z+Math.cos(angle)*d,
        w*s,.072,.15*s,0xb5e5ea,angle)
    }
  }
}

const angles=new Euler(),rotation=new Quaternion(),n=new Vector3()
// Test the current rigid hull, ignoring the small decorative cavities.
// The gaps between individual stones have no collision volume.
function contact(a,pose,p,dx,dz,ds){
  const {x,y,z,yaw,pitch,roll}=pose
  if(Math.hypot(x-p.x,z-p.z)>ds+1.25*a.s+.35)return null
  rotation.setFromEuler(angles.set(pitch,yaw,roll,'YXZ'))
  let enter=0,exit=ds
  for(const face of hulls[a.type]){
    n.copy(face.n).applyQuaternion(rotation)
    const gap=n.x*(p.x-x)+n.y*(p.y+.83-y)+n.z*(p.z-z)-a.s*face.limit-.54*Math.abs(n.y)-.3
    const rate=n.x*dx+n.z*dz
    if(rate<0)enter=Math.max(enter,-gap/rate)
    else if(rate>0)exit=Math.min(exit,-gap/rate)
    else if(gap>0)return null
    if(enter>exit)return null
  }
  return enter
}

export function pumiceContacts(o,p,dx,dz,ds,time,reduced){
  const hits=[]
  if(o.hit || p.y>o.h+.6 || Math.hypot(p.x-o.x,p.z-o.z)>ds+13*o.s+2)return hits
  for(const rock of o.rocks){
    const pose=pumicePose(rock,p,time,reduced)
    const travel=contact(rock,pose,p,dx,dz,ds)
    if(travel!==null)hits.push({rock,pose,travel})
  }
  return hits.sort((a,b)=>a.travel-b.travel)
}

export function pumiceDistance(o,p,time,reduced){
  let range=Infinity
  for(const a of o.rocks){
    const {x,y,z}=pumicePose(a,p,time,reduced)
    range=Math.min(range,Math.hypot(Math.max(0,Math.hypot(p.x-x,p.z-z)-a.s*.9),
      Math.max(0,p.y-y-a.s,y-p.y-2)))
  }
  return range
}

// A small ring of broken foam follows each skip without covering the
// entire cluster with the much larger splash from a structural hit.
function ripples(wave,x,z,size,reduced){
  const count=reduced?4:9
  for(let i=0;i<count;i++){
    const a=i*Math.PI*2/count,k=Math.sin(a),l=Math.cos(a)
    const b=wave.chip(x+k*size,.048,z+l*size,k*3,0,l*3,
      size*.94,.14,.31,0xc4f6ff,()=>.5,-1,'ventFoam')
    b.gravity=b.spin=b.turn=0
    b.life=.49
    b.yaw=a
  }
}

function launch(wave,a,pose,nx,nz,reduced){
  const {x,y,z,yaw,pitch,roll}=pose
  const r=random(79*x,131*z),f=reduced?.57:1
  // The large slab splits. The smaller stones leave the water intact.
  const count=a.main?5:1
  for(let i=0;i<count;i++){
    const u=2*Math.PI*i/count,spread=a.main?8:0
    const s=a.s*(a.main?.27+.19*r():1)
    const b=wave.chip(x+Math.sin(u)*spread*.14,y,z+Math.cos(u)*spread*.14,
      (nx*15+Math.sin(u)*spread)*f,(6+r()*4)*f,(nz*15+Math.cos(u)*spread)*f,
      s,s,s,a.color,r,0,a.main?'pumiceShard':a.type,true)
    b.yaw=yaw+u
    b.pitch=pitch
    b.roll=roll
    b.turn=(r()>.5?1:-1)*(4+3*r())*f
    b.gravity=30
    b.bounce=true
    b.life=1.65
  }
}

// Preserve the downward speed on entry, then lose most of the vertical
// energy in one smaller hop. Use the same height as the visible swell.
export function skipPumice(wave,world,b,p,reduced){
  if(b.vy>=0)return
  const shore=shoreDistance(world.at(b.x,b.z)?.grid,b.x,b.z)
  const floor=water(b.x,b.z,shore,p,p.world??wave.time)
  if(b.y>floor)return
  if(shore<1){
    b.life=0
    return
  }
  ripples(wave,b.x,b.z,b.w*.76,reduced)
  if(!b.bounce){
    b.life=0
    return floor
  }
  b.bounce=false
  b.y=floor
  b.vy*=-.48
  b.vx*=.71
  b.vz*=.71
  b.turn*=.68
  return floor
}

export function scatterPumice(wave,world,o,p,nx,nz,reduced,whole,target,onBreak){
  if(o.hit)return false
  let count=0,sumX=0,sumZ=0
  for(let i=o.rocks.length-1;i>=0;i--){
    const a=o.rocks[i]
    if(!whole && (a.main || (target?target!==a:(a.x-o.x)*nx+(a.z-o.z)*nz>0)))continue
    const pose=pumicePose(a,p,wave.time,reduced)
    const angle=Math.atan2(nx,nz)
    const turn=angle+(whole && !a.main?Math.sin(a.phase)*1.14:0)
    launch(wave,a,pose,Math.sin(turn),Math.cos(turn),reduced)
    if(a.main)impactSplash(wave,world,pose.x,pose.z,angle,'belly',reduced?.19:.4,reduced,random(o.x,o.z))
    else ripples(wave,pose.x,pose.z,a.s*.82,reduced)
    o.rocks.splice(i,1)
    count++
    sumX+=pose.x
    sumZ+=pose.z
  }
  if(whole){
    o.hit=true
    wave.record?.(o)
  }
  // One passing-wave gesture for the stones actually released. Direct
  // strikes are heard individually in contact order in strikePumice.
  if(count && onBreak){
    const x=sumX/count-p.x,z=sumZ/count-p.z
    const pan=x*Math.cos(p.yaw)+z*Math.sin(p.yaw)
    const weight=whole ? .82+.18*count/8 : .74+.26*Math.min(1,count/3)
    onBreak(whole?'pumice':'pumiceSmall',Math.hypot(x,z,p.y),pan,weight)
  }
  return count>0
}

export function strikePumice(world,o,p,dx,dz,ds,kmh,reduced,sound){
  const wave=world.pressure
  let power=0
  for(const {rock,pose} of pumiceContacts(o,p,dx,dz,ds,wave.time,reduced)){
    if(kmh<(rock.main?directSpeed.pumice:directSpeed.pumiceSmall)){
      if(rock.push && wave.time-rock.push.start<rock.push.hold+.6)continue
      const side=Math.sign((pose.z-p.z)*dx-(pose.x-p.x)*dz)||1
      const offset=side*(rock.s+.58)
      rock.push={start:wave.time,hold:Math.max(.48,(2*rock.s+1)/Math.max(1,p.v)),
        dx:dx*.31-dz*offset,dz:dz*.31+dx*offset}
      ripples(wave,pose.x,pose.z,rock.s*.94,reduced)
      sound?.rockHit(false,p.v,rock.s,rock.main?'pumice':'pumiceSmall')
    }else{
      if(!scatterPumice(wave,world,o,p,dx,dz,reduced,rock.main,rock))continue
      sound?.rockHit(true,p.v,rock.s,rock.main?'pumice':'pumiceSmall')
      power=Math.max(power,rock.main?2:1)
      if(o.hit)break
    }
  }
  return power
}
