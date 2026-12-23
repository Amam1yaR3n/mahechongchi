import { BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from 'three'
import { random } from './rules.js'
import { elevation, GRAVITY } from './terrain.js'
import { directSpeed } from './impact-speed.js'
import { rockDistance, rockHit, landRock } from './rock-hull.js'

// Neighbours share the buried edge of each fracture. Above the incandescent
// lip the sides retreat independently, leaving a narrow V between the slabs.
const A=[-3.1,-1.1], B=[.48,-2.67], C=[3.42,-.24], D=[2.86,.87], E=[-.6,2.3], F=[-2.34,1.74]
const a=[-4.9,-3], b=[.68,-4.3], c=[5.53,-1.57], d=[4.06,2.3], e=[-.92,4.1], f=[-5.08,2.52]
const slabs=[
  // outline in XZ, mean height, two slopes, cooled surface colour
  [[A,B,C,D,E,F], .75, .032,-.041,0x4a3847],
  [[a,[-3.25,-4.58],[-.43,-5.21],b,B,A], .53,-.046,.065,0x423141],
  [[b,[3.82,-4.21],[6.4,-2.88],c,C,B], .62,-.066,.026,0x523947],
  [[c,[7.25,-.6],[6.78,1.98],[5.4,3.04],d,D,C], .47,-.053,-.042,0x3b2d3e],
  [[D,d,[2.93,3.5],[.14,5.07],e,E], .59,.046,-.105,0x503847],
  [[E,e,[-3.95,4.1],f,F], .53,.06,-.058,0x483347],
  [[f,[-7.31,1.13],[-6.84,-.75],a,A,F], .68,.074,.018,0x392c3e],
]
const blocks={}
export const plateGeometry={}
for(const [i,[outline,h,sx,sz,color]] of slabs.entries()){
  const name='crustSlab'+i
  const u=outline.reduce((s,p)=>s+p[0],0)/outline.length
  const v=outline.reduce((s,p)=>s+p[1],0)/outline.length
  const centre=new Vector3(u,.31,v),points=[],planes=[],positions=[],heat=[]
  const top=(x,z)=>h+sx*(x-u)+sz*(z-v)
  const rings=outline.map(([x,z],j)=>{
    const vertex=(k,y,fire)=>{
      const X=u+(x-u)*k,Z=v+(z-v)*k
      const p=new Vector3(X,typeof y==='function'?y(X,Z):y,Z)
      points.push(p)
      return {p,fire}
    }
    const q=Math.sin(7*i+4*j)
    return [vertex(.955,-.12,.51+.35*q),vertex(1,.095+.057*q,.88+.12*q),vertex(.956+.022*q,(x,z)=>top(x,z)-.154,.39+.29*q),
      vertex(.864+.067*q,top,0)]
  })
  function face(a,b,c,tone,split=false){
    for(const {p,fire} of [a,b,c]){
      positions.push(p.x-u,p.y-centre.y,p.z-v)
      const edge=split && p===b.p,tip=split && p===a.p
      heat.push(fire,tone,edge ? 1 : tip ? .48 : 0,tip?1:0)
    }
  }
  const bottom={p:new Vector3(u,-.12,v),fire:.87},cap={p:new Vector3(u,h,v),fire:0}
  for(let j=0;j<rings.length;j++){
    const r=rings[j],s=rings[(j+1)%rings.length]
    face(bottom,r[0],s[0],.73)
    // A few fractures taper to a point before crossing the cold surface.
    const split=(i===0 && j===2) || (i===2 && j===0) || (i===4 && j===1) || (i===6 && j===3)
    face(cap,s[3],r[3],.86+.094*Math.cos(3*i+j),split)
    for(let k=0;k<3;k++){
      face(r[k],r[k+1],s[k],.83)
      face(s[k],r[k+1],s[k+1],.98)
    }
    const n=new Vector3().subVectors(s[1].p,r[1].p)
    n.set(n.z,0,-n.x).normalize()
    planes.push({n,limit:n.dot(r[1].p),pad:.19})
  }
  // The runner's sole bridges the bevel, but never the missing slab.
  const normal=new Vector3(-sx,1,-sz).normalize()
  planes.push({n:normal,limit:normal.dot(cap.p),pad:.83*normal.y+.045})
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(positions,3))
  g.setAttribute('firing',new Float32BufferAttribute(heat,4))
  g.computeVertexNormals()
  plateGeometry[name]=g
  blocks[name]={centre,points,planes,color,top}
}

export function seedPlate(tile){
  const r=random(tile.i-1919,tile.j+3721)
  const density=tile.iron || tile.columns.length ? .14 : .43
  if(tile.kind==='desert' || tile.fountain || r()>density)return
  for(let j=0;j<24;j++){
    const x=tile.x+52*r()-26,z=tile.z+52*r()-26,s=.84+.36*r()
    if(Math.hypot(x,z-33)<16*s ||
      tile.columns.some(v=>Math.hypot(v.x-x,v.z-z)<v.w*.6+10*s) ||
      tile.objects.some(v=>Math.hypot(v.x-x,v.z-z)<v.w*.75+9*s) ||
      tile.giants?.some(v=>Math.hypot(v.x-x,v.z-z)<v.radius+10*s))continue
    const yaw=r()*6.28,cos=Math.cos(yaw),sin=Math.sin(yaw),y=elevation(tile.land,x,z)
    const X=p=>x+s*(cos*p.x+sin*p.z),Z=p=>z+s*(cos*p.z-sin*p.x)
    const level=p=>Math.abs(elevation(tile.land,X(p),Z(p))-y)<.08*s
    if(!Object.values(blocks).every(b=>b.points.every(level)))continue
    const parts=Object.entries(blocks).map(([name,{centre:p,color}])=>
      [name,X(p),y+s*p.y,Z(p),s,s,s,color,yaw])
    tile.plate={type:'lavaPlate',tile,x,y,z,s,yaw,parts,w:15*s,d:15*s,h:.92*s,hit:false}
    tile.objects.push(tile.plate)
    return
  }
}

export function plateHeight(o,x,z,ground){
  if(!o || o.hit || Math.abs(x-o.x)>o.w/2 || Math.abs(z-o.z)>o.d/2)return ground
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  const u=((x-o.x)*c-(z-o.z)*sn)/o.s,v=((z-o.z)*c+(x-o.x)*sn)/o.s
  for(const [name] of o.parts){
    const {planes,top}=blocks[name]
    if(planes.every(({n,limit})=>n.y || n.x*u+n.z*v<=limit+.08))
      ground=Math.max(ground,o.y+o.s*top(u,v))
  }
  return ground
}

// Match the sole's support test, including seams, rather than the tile bounds.
export function plateFooting(tile,p,surface){
  if(p.age!==6 || p.air || p.wall || !tile?.plate)return surface
  const height=plateHeight(tile.plate,p.x,p.z,-Infinity)
  return Math.abs(height-p.y)<.05?'lavaPlate':surface
}

export const plateDistance=(o,p)=>rockDistance(blocks,o,p)

export function crossPlate(wave,o,p,dx,dz,ds,kmh,reduced,sound){
  if(kmh<directSpeed.platePiece || o.hit)return false
  const whole=kmh>=directSpeed.lavaPlate
  let hit,changed=false
  while((hit=rockHit(blocks,o,p,dx,dz,ds))){
    if(!breakPlate(wave,o,dx,dz,reduced,whole,hit.part))break
    // A stride may lift several individual slabs. The fast ripple is one event.
    const size=whole?3:hit.part[0]==='crustSlab0'?2:1
    sound?.rockHit(true,p.v,size*o.s,whole?'lavaPlate':'platePiece')
    changed=true
  }
  return changed
}

export function breakPlate(wave,o,nx,nz,reduced,whole,target,listener,onBreak){
  if(o.hit)return false
  const power=reduced?.53:1
  let count=0,sumX=0,sumZ=0
  for(let i=o.parts.length-1;i>=0;i--){
    const part=o.parts[i],[name,x,y,z,s,,,color,yaw]=part
    const u=(x-o.x)/s,v=(z-o.z)/s,along=u*nx+v*nz
    if(!whole && (target?target!==part:along>0))continue
    o.parts.splice(i,1)
    count++
    sumX+=x
    sumZ+=z
    const r=random(x*93,z*67),side=(u*nz-v*nx)*2.3
    const push=whole?10:5
    const b=wave.chip(x,y,z,(nx*push+nz*side)*power,(whole?13+5*r():10+3*r())*power,
      (nz*push-nx*side)*power,s,s,s,color,r,o.y,name,true)
    b.yaw=yaw
    b.delay=whole?(6+along)*.013:0
    b.gravity=GRAVITY
    b.life=1.36
    // Limit the initial angular speed so the leading edge lifts clear.
    const speed=Math.hypot(b.vx,b.vz),{centre,points}=blocks[name]
    const ux=(b.vx*Math.cos(yaw)-b.vz*Math.sin(yaw))/speed
    const uz=(b.vz*Math.cos(yaw)+b.vx*Math.sin(yaw))/speed
    let reach=0
    for(const p of points)reach=Math.max(reach,(p.x-centre.x)*ux+(p.z-centre.z)*uz)
    b.turn=Math.min((4.8+2*r())*power,.91*b.vy/(reach*s))
    b.axis=Math.atan2(b.vz,-b.vx)
    for(let k=0;k<(reduced?1:4);k++){
      const q=(.09+.21*r())*s
      const ember=wave.chip(x+.6-k*.4,y,z,(nx*5+12*r()-6)*power,(5+9*r())*power,
        (nz*5+12*r()-6)*power,q,q*1.6,q,0xff8c18,r,o.y,'meltBead')
      ember.delay=b.delay
      ember.bounce=false
      ember.gravity=GRAVITY
    }
  }
  if(!count)return false
  if(!o.parts.length){
    o.hit=true
    wave.record?.(o)
  }
  if(onBreak){
    const x=sumX/count-listener.x,z=sumZ/count-listener.z
    const pan=x*Math.cos(listener.yaw)+z*Math.sin(listener.yaw)
    onBreak(whole?'lavaPlate':'platePiece',Math.hypot(x,z,o.y+.31*o.s-listener.y),pan)
  }
  return true
}

const rotation=new Matrix4(),axis=new Vector3(),vertex=new Vector3()
function pose(b){
  return rotation.makeRotationAxis(axis.set(Math.sin(b.axis),0,Math.cos(b.axis)),b.spin)
}
export function drawSlab(batch,b){
  batch.transform=pose(b).setPosition(b.x,b.y,b.z)
  batch.put(b.type,0,0,0,b.w,b.h,b.d,b.color,b.yaw)
  batch.transform=null
}

// A rotating thin slab usually strikes the ground on a corner first.
export function fallSlab(wave,world,b,reduced){
  if(b.vy>=0)return
  const m=pose(b),c=Math.cos(b.yaw),sn=Math.sin(b.yaw)
  const {centre,points}=blocks[b.type]
  for(const p of points){
    const u=p.x-centre.x,v=p.z-centre.z
    vertex.set(c*u+sn*v,p.y-centre.y,c*v-sn*u).multiplyScalar(b.w).applyMatrix4(m)
    const x=b.x+vertex.x,z=b.z+vertex.z
    if(b.y+vertex.y>world.height(x,z))continue
    b.life=0
    return landRock(wave,world,{x,z,w:b.w,color:b.color},reduced)
  }
}
