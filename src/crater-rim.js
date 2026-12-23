import { Euler, Quaternion, Triangle, Vector3, Float32BufferAttribute } from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { random, SIZE } from './rules.js'
import { GRAVITY, TERRAIN_STEP as step } from './terrain.js'
import { landRock, rockHit } from './rock-hull.js'
import { surfaceFeedback } from './surface.js'

// Broken arcs on either side of the impact track. Each wedge has a
// steep sawn inner face, a tilted crown and a long apron of ejecta.
// Bearing, arc half-width, inner radius, outer toe, height, crown shear.
const profile=[
  [-36,15,7.52,11.4,1.52, .47],
  [-63,16,7.13,13.3,3.98,-.52],
  [-91,15,7.28,12.6,5.12, .18],
  [-117,14,6.85,14.1,7.18,-.33],
  [-143,15,7.37,12.9,3.21, .62],
  [ 42,17,7.54,12.2,2.41,-.28],
  [ 73,17,7.08,12.8,4.18, .46],
  [102,15,7.32,11.8,2.87,-.61],
  [135,16,7.68,11.1,1.17,-.36],
]
const blocks={}
export const rimGeometry={}
for(const [index,[angle,span,inner,outer,h,lean]] of profile.entries()){
  const name='craterWedge'+index
  function at(f,y,t){
    const a=(angle+span*t)*Math.PI/180,r=inner+f*(outer-inner)
    return new Vector3(Math.sin(a)*r,y,Math.cos(a)*r)
  }
  const points=[
    at(-.06,-1.32,-.89),at(-.02,-1.34,.97),at(.54,-.89,1.09),
    at(1,-.42,.44),at(.97,-.5,-.76),at(.45,-.85,-1.08),
    at(.08+lean*.2,h*(.61-.33*lean),-.85),at(.08-lean*.21,h*(.59+.34*lean),.89),
    at(.23,h,lean),at(.48,h*.87,lean-.26),at(.58,h*.49,.87),
    at(.78,h*.29,-.71),at(.94,h*.14,.21),
  ]
  const centre=points.reduce((sum,p)=>sum.add(p),new Vector3()).divideScalar(points.length)
  const g=new ConvexGeometry(points),{position,normal}=g.attributes,planes=[],strata=[]
  for(let i=0;i<position.count;i++){
    const p=new Vector3().fromBufferAttribute(position,i)
    const n=new Vector3().fromBufferAttribute(normal,i)
    if(i%3===0)planes.push({n,limit:n.dot(p),pad:.3+.54*Math.abs(n.y)})
    const u=(Math.hypot(p.x,p.z)-inner)/(outer-inner)
    strata.push(p.y/h+.61*u+lean*(p.x*-.053+p.z*.048)+.054*Math.sin(1.7*p.x-.67*p.z),u,p.y/h)
  }
  g.setAttribute('strata',new Float32BufferAttribute(strata,3))
  g.translate(-centre.x,-centre.y,-centre.z)
  rimGeometry[name]=g
  blocks[name]={centre,points,planes,h}
}

const stride=SIZE/step+1
export function seedCrater(tile){
  const r=random(tile.i+4223,tile.j-1837)
  const busy=tile.cluster || tile.fountain || tile.plate || tile.bubble || tile.iron
  // Prefer ground left open by the smaller formations.
  const chance=busy ? .055 : tile.columns.length ? .36 : .68
  if(tile.kind==='desert' || r()>chance)return
  for(let k=0;k<30;k++){
    const a=4+Math.floor(9*r()),b=4+Math.floor(9*r()),at=b*stride+a
    const x=tile.x-SIZE/2+a*step,z=tile.z-SIZE/2+b*step,s=.94+.16*r()
    if(Math.hypot(x,z-33)<21 ||
      tile.columns.some(v=>Math.hypot(v.x-x,v.z-z)<v.w*.61+18) ||
      tile.objects.some(v=>Math.hypot(v.x-x,v.z-z)<Math.max(.75*v.w+18,
        v.s ? 21.3*s+10*v.s : 0)) ||
      tile.giants?.some(v=>Math.hypot(v.x-x,v.z-z)<v.radius+19))continue
    const land=tile.land
    let level=true
    if(land)for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++)
      if(land.heights[at+j*stride+i]!==0)level=false
    if(!level)continue

    // The depression belongs to this era only. Leave all boundary
    // vertices and the shared terrain used when changing ages intact.
    const heights=land?land.heights.slice():new Float32Array(stride**2)
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)
      heights[at+j*stride+i]=-s*(i*j?.44:i||j?1.17:2.92)
    tile.originalLand=land
    tile.grid=tile.land={...land,x:tile.x-SIZE/2,z:tile.z-SIZE/2,heights}
    if(!land)tile.props=tile.props.filter(a=>a[0]!=='lava')
    const yaw=(r()-.5)*Math.PI,c=Math.cos(yaw),sn=Math.sin(yaw)
    const parts=Object.entries(blocks).map(([name,{centre:v}])=>
      [name,x+s*(v.x*c+v.z*sn),s*v.y,z+s*(v.z*c-v.x*sn),s,s,s,0x995749,yaw])
    tile.crater={type:'craterRim',tile,x,y:0,z,s,w:28.2*s,d:28.2*s,h:7.18*s,yaw,parts,hit:false}
    tile.objects.push(tile.crater)
    return
  }
}
export const rimHit=(o,p,dx,dz,ds)=>rockHit(blocks,o,p,dx,dz,ds)
// A launch in the hollow has to reach each wall separately.
const triangle=new Triangle(),origin=new Vector3()
export function rimDistance(o,p,part){
  const [name,x,y,z,s]=part
  const {centre,planes}=blocks[name]
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  origin.set((p.x-x)*c-(p.z-z)*sn,p.y-y,(p.x-x)*sn+(p.z-z)*c).divideScalar(s)
  offset.copy(origin).add(centre)
  if(planes.every(({n,limit})=>n.dot(offset)<=limit))return 0
  const pos=rimGeometry[name].attributes.position
  let best=Infinity
  for(let i=0;i<pos.count;i+=3){
    triangle.a.fromBufferAttribute(pos,i)
    triangle.b.fromBufferAttribute(pos,i+1)
    triangle.c.fromBufferAttribute(pos,i+2)
    triangle.closestPointToPoint(origin,offset)
    best=Math.min(best,origin.distanceToSquared(offset))
  }
  return Math.sqrt(best)*s
}

export const rimHeight=(name,s)=>blocks[name].h*s

// Locate the fracture at the released stone, including radial hits from inside the bowl.
export function rimSound(p,onBreak,kind,part,count=1){
  if(!onBreak)return
  const [name,x,y,z,s]=part,u=x-p.x,v=z-p.z
  const weight=.71+.26*Math.min(1,rimHeight(name,s)/6)+.035*Math.min(4,count-1)
  onBreak(kind,Math.hypot(u,y-p.y,v),u*Math.cos(p.yaw)+v*Math.sin(p.yaw),weight)
}

const ash=surfaceFeedback('plain',6)
export function breakRim(wave,o,nx,nz,reduced,whole,target){
  if(o.hit || !o.parts.includes(target))return false
  const r=random(target[1]*29,target[3]*51),power=reduced?.53:1
  const start=Math.atan2(target[1]-o.x,target[3]-o.z)
  for(let i=o.parts.length-1;i>=0;i--){
    const part=o.parts[i]
    if(!whole && part!==target)continue
    o.parts.splice(i,1)
    const [name,x,y,z,s,,,color,yaw]=part
    const angle=Math.atan2(x-o.x,z-o.z)
    // Release in both directions along the lip. A single breach falls
    // inwards while a full rupture throws the crown out of the basin.
    const push=whole?8:-5
    const b=wave.chip(x,y,z,(nx*9+push*Math.sin(angle))*power,(11+r()*6)*power,
      (nz*9+push*Math.cos(angle))*power,s,s,s,color,r,0,name,true)
    r() // Preserve the old spin draw after moving wedges out of the loose stone pool.
    b.yaw=yaw
    b.spin=0
    b.turn=(r()<.5?-1:1)*power*(1.4+r())
    b.delay=part===target?0:.115*Math.acos(Math.cos(angle-start))
    b.gravity=GRAVITY
    b.life=2
    b.bounce=false
  }
  wave.impacts.dust.burst(target[1],0,target[3],nx,nz,nz,-nx,19,ash,1.27*power,reduced,'impact')
  if(!o.parts.length){
    o.hit=true
    wave.record?.(o)
  }
  return true
}

const rotation=new Quaternion(),angles=new Euler(),offset=new Vector3()
export function fallRim(wave,world,b,reduced){
  if(b.vy>=0)return
  const {centre,points}=blocks[b.type]
  rotation.setFromEuler(angles.set(b.spin*.76,b.yaw+b.spin,b.spin*.44,'YXZ'))
  let gap=Infinity,x,z
  for(const v of points){
    offset.copy(v).sub(centre).applyQuaternion(rotation).multiplyScalar(b.w)
    const X=b.x+offset.x,Z=b.z+offset.z,d=b.y+offset.y-world.height(X,Z)
    if(d<gap){gap=d;x=X;z=Z}
  }
  if(gap>0)return
  b.life=0
  return landRock(wave,world,{x,z,color:b.color,w:b.w},reduced)
}
