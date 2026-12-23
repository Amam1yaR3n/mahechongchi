import { BufferGeometry, Float32BufferAttribute, Vector3, Triangle, Euler, Quaternion } from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { random } from './rules.js'
import { elevation } from './terrain.js'
import { rockHit, rockDistance } from './rock-hull.js'
import { surfaceFeedback } from './surface.js'

// Buried heel, broad shoulder and a high, swept-back point. All cuts are
// made on this one body, in the same coordinates as the nickel bands.
const outline=[
  [-5.3,-1.3,-1.2],[-3.8,-1.3,3.3],[1.2,-1.3,3.55],[3.3,-1.3,.75],[1.8,-1.3,-3.9],[-3,-1.3,-3],
  [-6.1,1.36,.95],[-4.9,2.26,-2.27],[-2.7,2.54,4.55],[1.33,2.1,4.08],[4.5,2.32,1.35],[3.47,2.87,-3.28],
  [-1.5,3.8,-4.43],[-3.11,5.46,1.15],[-2,5.71,-1.46],[.08,6.1,3.09],[3.15,5.9,3.48],[5.96,5.58,-.45],
  [2.5,7.81,-3.43],[.5,7.32,-2.2],[6.3,8.71,-1.22],[4.63,9.6,-2.1],[2.24,8.67,.27],[4.43,9.19,1.33],
].map(p=>new Vector3(...p))
const mean=points=>points.reduce((v,p)=>v.add(p),new Vector3()).divideScalar(points.length)
const shell=new ConvexGeometry(outline).attributes.position
const faces=[]
for(let i=0;i<shell.count;i+=3)
  faces.push({ring:[0,1,2].map(j=>new Vector3().fromBufferAttribute(shell,i+j)),alloy:0})

// Clip each facet and close the exposed section with a matching polygon.
// Opposite faces of a fracture have the same rim and opposite winding.
function cut(input,x,y,z,d){
  const n=new Vector3(x,y,z),rim=[],left=[],right=[]
  for(const {ring,alloy} of input){
    const a=[],b=[]
    for(let i=0;i<ring.length;i++){
      const v=ring[i],w=ring[(i+1)%ring.length],s=n.dot(v)-d,t=n.dot(w)-d
      if(s<=0)a.push(v)
      if(s>=0)b.push(v)
      if(s===0)rim.push(v)
      if(s*t<0){
        const p=v.clone().lerp(w,s/(s-t))
        rim.push(p)
        a.push(p)
        b.push(p)
      }
    }
    if(a.length>=3)left.push({ring:a,alloy})
    if(b.length>=3)right.push({ring:b,alloy})
  }
  const edge=rim.filter((p,i)=>rim.findIndex(q=>p.distanceToSquared(q)<1e-12)===i)
  const m=mean(edge),u=edge[0].clone().sub(m).normalize(),v=n.normalize().cross(u)
  const angle=p=>Math.atan2(v.dot(p)-v.dot(m),u.dot(p)-u.dot(m))
  edge.sort((a,b)=>angle(a)-angle(b))
  left.push({ring:edge,alloy:1})
  right.push({ring:edge.slice().reverse(),alloy:1})
  return [left,right]
}
const [mass]=cut(faces,.34,.73,.83,7.09)
const [back,lip]=cut(mass,-1,.29,.08,3.46)
const [body,scale]=cut(back,-.07,-.24,1,2.45)
const [base,crown]=cut(body,-.21,1,.12,5.03)
const [heel,point]=cut(base,1,-.39,-.15,.23)
const blocks={}
export const ironGeometry={}
function block(name,facets,loose){
  const points=facets.flatMap(f=>f.ring),centre=mean(points),planes=[]
  const vertices=[],pattern=[]
  function tri(a,b,c,alloy){
    for(const v of [a,b,c]){
      vertices.push(v.x-centre.x,v.y-centre.y,v.z-centre.z)
      pattern.push(v.x,v.y,v.z,alloy)
    }
  }
  for(const {ring,alloy} of facets){
    const m=mean(ring),n=new Triangle(...ring).getNormal(new Vector3())
    planes.push({n,limit:n.dot(m),pad:.3+.54*Math.abs(n.y)})
    // A handful of broad thumbprints in the fusion crust. Narrow facets
    // and the clean, freshly fractured metal stay planar.
    const radius=Math.min(...ring.map((p,i)=>{
      const e=ring[(i+1)%ring.length].clone().sub(p)
      return e.normalize().cross(m.clone().sub(p)).length()
    }))
    const hollow=!alloy && m.y>1 && radius>.78
    if(hollow){
      const inset=p=>p.clone().sub(m).setLength(radius*(.67+.13*Math.sin(2*p.x+p.z))).add(m)
      const floor=m.clone().addScaledVector(n,-.26*radius)
      for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length]
        const v=inset(a.clone().lerp(b,.5)),u=inset(a),w=inset(b)
        tri(a,b,v,0)
        tri(a,v,u,0)
        tri(b,w,v,0)
        tri(u,v,floor,-1)
        tri(v,w,floor,-1)
      }
    }else if(ring.length===3)tri(...ring,alloy)
    else for(let i=0;i<ring.length;i++)tri(ring[i],ring[(i+1)%ring.length],m,alloy)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(vertices,3))
  g.setAttribute('grain',new Float32BufferAttribute(pattern,4))
  g.computeVertexNormals()
  ironGeometry[name]=g
  const corners=points.filter((p,i)=>points.findIndex(q=>p.distanceToSquared(q)<1e-12)===i)
  blocks[name]={points:corners,centre,planes,loose}
}
block('ironLip',lip,true)
block('ironFlake',scale,true)
block('ironHeel',heel,false)
block('ironPoint',point,false)
block('ironCrown',crown,false)

export function seedIron(tile){
  const r=random(tile.i-573,tile.j+2963)
  if(tile.kind==='desert' || r()>(tile.columns.length?.127:.33))return
  for(let k=0;k<14;k++){
    const x=tile.x+56*r()-28,z=tile.z+56*r()-28,s=.83+.4*r()
    const y=elevation(tile.land,x,z),yaw=(r()-.5)*2.18
    if(Math.hypot(x,z-33)<14*s ||
      tile.columns.some(a=>Math.hypot(a.x-x,a.z-z)<.56*a.w+9*s) ||
      tile.giants?.some(a=>Math.hypot(a.x-x,a.z-z)<a.radius+10*s) ||
      tile.objects.some(a=>Math.hypot(a.x-x,a.z-z)<.75*a.w+7*s))continue
    const c=Math.cos(yaw),sn=Math.sin(yaw)
    const X=v=>x+s*(c*v.x+sn*v.z),Z=v=>z+s*(c*v.z-sn*v.x)
    if(outline.some(v=>Math.abs(elevation(tile.land,X(v),Z(v))-y)>.63*s))continue
    const parts=Object.entries(blocks).map(([name,{centre:v}])=>
      [name,X(v),y+s*v.y,Z(v),s,s,s,0x323448,yaw])
    tile.iron={type:'iron',tile,x,y,z,s,yaw,w:14*s,d:14*s,h:9.6*s,parts,hit:false}
    tile.objects.push(tile.iron)
    return
  }
}

export const ironDistance=(o,p)=>rockDistance(blocks,o,p)
// At the outer rim of a radial pulse each exposed plate is reached at
// its own time. A hit on a corner cannot detach a plate beyond the rim.
export function ironPlates(o,p){
  return o.parts.filter(([name,x,,z])=>blocks[name].loose &&
    (x-o.x)*(p.x-o.x)+(z-o.z)*(p.z-o.z)>=0)
    .map(part=>({part,range:ironDistance({...o,parts:[part]},p)}))
}
export function ironHit(o,p,dx,dz,ds){
  const hit=rockHit(blocks,o,p,dx,dz,ds)
  if(hit)hit.loose=blocks[hit.part[0]].loose
  return hit
}

const crust=surfaceFeedback('plain',6)
export function breakIron(wave,o,nx,nz,reduced,whole,target,listener,onBreak){
  if(o.hit)return false
  const r=random(o.x*61,o.z*83),power=reduced?.53:1
  let count=0,sumX=0,sumY=0,sumZ=0
  for(let i=o.parts.length-1;i>=0;i--){
    const part=o.parts[i],[name,x,y,z,s,,,color,yaw]=part
    const sideX=x-o.x,sideZ=z-o.z
    if(!whole && (!blocks[name].loose || (target?target!==part:sideX*nx+sideZ*nz>0)))continue
    count++
    sumX+=x
    sumY+=y
    sumZ+=z
    o.parts.splice(i,1)
    // The buried heel pulls free last. Keep the intact mesh in place
    // until release so that the fracture actually travels through it.
    const top=name==='ironCrown',heavy=!blocks[name].loose
    const push=(heavy?12:16)*power,spread=power*(heavy?3.8:4.8)/s
    const b=wave.chip(x,y,z,nx*push+sideX*spread,(top?15:heavy?10:16)*power,
      nz*push+sideZ*spread,s,s,s,color,r,o.y,name,true)
    b.yaw=yaw
    b.gravity=36
    b.turn=power*(r()<.5?-1:1)*(heavy?1.95:3.3)
    b.delay=whole?(name==='ironHeel'?.066:top?.037:0):0
    b.life=2.2
    b.bounce=true
    if(!reduced && (top || !target && (!whole || name==='ironPoint')))
      wave.impacts.sparks.burst(x,y,z,nx,nz,14,whole?1.35:.84,true,false)
  }
  if(!count)return false
  wave.impacts.dust.burst(o.x,o.y,o.z,nx,nz,nz,-nx,18,crust,(whole?1.6:.76)*power,reduced,'impact')
  if(whole){
    o.hit=true
    wave.record?.(o)
  }
  if(onBreak){
    // A grazing pulse can catch just one lip, several metres off centre.
    const x=(whole?o.x:sumX/count)-listener.x,z=(whole?o.z:sumZ/count)-listener.z
    const y=(whole?o.y:sumY/count)-listener.y
    onBreak(whole?'iron':'ironScale',Math.hypot(x,y,z),x*Math.cos(listener.yaw)+z*Math.sin(listener.yaw))
  }
  return true
}

const rotation=new Quaternion(),angles=new Euler(),offset=new Vector3()
// On a slope the uphill face can hit before the lowest corner. Test the
// rotating hull against the actual terrain before a single short bounce.
export function fallIron(wave,world,b,reduced){
  if(b.vy>=0)return
  const {centre,points}=blocks[b.type]
  rotation.setFromEuler(angles.set(b.spin*.76,b.yaw+b.spin,b.spin*.44,'YXZ'))
  let gap=Infinity,x,y,z
  for(const corner of points){
    offset.copy(corner).sub(centre).applyQuaternion(rotation).multiplyScalar(b.w)
    const u=b.x+offset.x,v=b.z+offset.z,h=world.height(u,v)
    if(b.y+offset.y-h<gap){
      gap=b.y+offset.y-h
      x=u
      y=h
      z=v
    }
  }
  if(gap>0)return
  const speed=Math.hypot(b.vx,b.vz)||1,nx=b.vx/speed,nz=b.vz/speed
  if(!reduced)wave.impacts.sparks.burst(x,y+.12,z,nx,nz,speed,.58,true,false)
  wave.impacts.dust.burst(x,y,z,nx,nz,nz,-nx,12,crust,.84,reduced,'collapse')
  if(b.bounce && b.vy< -6){
    b.bounce=false
    b.y-=gap
    b.vy*=-.36
    b.vx*=.54
    b.vz*=.54
    b.turn*=.62
  }else{
    b.life=0
    const r=random(x*47,z*61)
    for(let j=0;j<(reduced?4:13);j++){
      const a=r()*Math.PI*2,k=(reduced?4:10)*r(),s=(.22+r()*.81)*b.w
      wave.chip(x,y+.21,z,b.vx*.54+Math.cos(a)*k,2+k*.71,b.vz*.54+Math.sin(a)*k,
        s,s*.49,s*1.26,j%3?b.color:0xc6d8e4,r,y,'stone')
    }
  }
  return {x,y,z,loose:blocks[b.type].loose}
}
