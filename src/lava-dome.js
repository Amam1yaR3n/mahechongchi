import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { random } from './rules.js'
import { elevation, shoreDistance } from './terrain.js'
import { rockHit, rockDistance } from './rock-hull.js'

// Radial profiles of a squat, lopsided lava plug. The foot spreads
// outward, while the upper shell buckles around a raised central cap.
// Bearing, foot, lower ledge (r,y), shoulder (r,y), cap (r,y), fissure.
const ribs=[
  [-.34, 8.74, 8.05,.85, 6.84,2.79, 3.21,4.33,.12],
  [ .48, 7.71, 7.56,1.1, 6.03,3.24, 3.98,4.76,.24],
  [1.04, 9.13, 8.55,.62, 6.54,2.75, 3.66,4.53,.061],
  [1.91, 7.32, 7.03,1.3, 5.89,3.63, 3.12,4.92,.17],
  [2.81, 8.67, 8.34,.83, 6.29,3.19, 3.38,5.06,.14],
  [3.47, 7.86, 7.22,1.2, 6.47,2.90, 3.92,4.32,.23],
  [4.45, 9.68, 9.04,.57, 7.65,2.82, 4.04,4.05,.11],
  [5.23, 9.31, 8.47,.93, 6.96,2.25, 3.37,4.16,.056],
]
const colors=[0x382936,0x503842,0x40313a,0x543944,0x483342,0x352b3a,0x4c3341,0x45313f]
const at=(a,r,y)=>new Vector3(.48+Math.sin(a)*r,y,.81*Math.cos(a)*r)
const lines=ribs.map(([a,f,l,y,h,t,k,u])=>[
  at(a,k,-1.04),at(a,f,-1.04),at(a,l,y),at(a,h,t),at(a,k,u)
])
const blocks={}
export const domeGeometry={}

function block(name,points,color,heat,detached=false){
  const g=new ConvexGeometry(points),planes=[],data=[]
  const centre=points.reduce((v,p)=>v.add(p),new Vector3()).multiplyScalar(1/points.length)
  const {position,normal}=g.attributes
  for(let i=0;i<position.count;i++){
    const p=new Vector3().fromBufferAttribute(position,i),n=new Vector3().fromBufferAttribute(normal,i)
    data.push(...heat(p,n))
    if(i%3===0)planes.push({n,limit:n.dot(p),pad:.3+.54*Math.abs(n.y)})
  }
  g.setAttribute('magma',new Float32BufferAttribute(data,4))
  g.translate(-centre.x,-centre.y,-centre.z)
  domeGeometry[name]=g
  if(!detached)blocks[name]={centre,planes,color,points}
  return centre
}

// The dark cap and its buried incandescent column stay in place when
// the thinner flank plates are chipped away.
const cap=lines.flatMap(line=>[line[0],line[4]])
cap.push(new Vector3(-1.7,5.33,-.62),new Vector3(1.52,5.93,-.96),new Vector3(1.89,5.58,.84))
block('domeCore',cap,0x5d3d42,(p,n)=>[p.x,p.z,1,n.y<.15?5+p.y/5:0])

for(let i=0;i<ribs.length;i++){
  const j=(i+1)%ribs.length
  const a=ribs[i][0],b=ribs[j][0],wa=ribs[i][8],wb=ribs[j][8]
  const points=lines[i].concat(lines[j])
  const angle=(a+(j?b:b+2*Math.PI))*.5
  points.push(at(angle,(ribs[i][4]+ribs[j][4])*.52,3.12+.65*Math.sin(i*2)))
  const radial=t=>new Vector3(Math.cos(t),0,-Math.sin(t)/.81).normalize()
  const left=radial(a),right=radial(b)
  block('domeShell'+i,points,colors[i],(p,n)=>{
    const x=p.x-.48,z=p.z/.81
    const exposed=Math.abs(n.dot(left))>.9999 || Math.abs(n.dot(right))>.9999 || n.x*x+n.z*z<-.1
    if(exposed)return [p.x,p.z,1,3+p.y/5]
    const from=t=>Math.abs(x*Math.cos(t)-z*Math.sin(t))
    const rim=Math.abs(Math.hypot(x,z)-(from(a)<from(b)?ribs[i][6]:ribs[j][6]))
    // A negative first coordinate designates an unbranched fissure.
    return [(i%3===0?1:-1)*from(a)/wa,from(b)/wb,rim,p.y/5]
  })
}

// Three older, colder flows have spread past the edge of the plug.
// Each is low enough to clear in a jump and can shear off on its own.
function tongue(name,a,r,w,h,color){
  const point=(u,v,y)=>new Vector3(.48+Math.sin(a)*(r+v)+Math.cos(a)*u*w,
    y*h,.81*Math.cos(a)*(r+v)-Math.sin(a)*u*w)
  const points=[
    point(-.78,-1.9,-.61),point(.84,-1.9,-.61),point(1,.38,-.61),
    point(.43,1.54,-.61),point(-.58,1.24,-.61),point(-1,-.38,-.61),
    point(-.71,-1.82,.75),point(.18,-2.36,1),point(.71,-1.2,.71),
    point(.9,.25,.18),point(.38,1.23,.29),point(-.54,1.02,.17),point(-.89,-.37,.46),
  ]
  block(name,points,color,p=>[-6,6,1,-1-p.y/h])
}
tongue('domeLobeA',.46,8.38,2.86,1.76,0x342633)
tongue('domeLobeB',2.92,8.27,3.42,1.9,0x4d3441)
tongue('domeLobeC',4.64,9.22,2.18,1.33,0x352736)

// Intact domes share one instanced draw. Reuse those same triangles
// as independent pieces only once a player disturbs the crust.
function intact(){
  const position=[],normal=[],magma=[],deposit=[]
  for(const [name,{centre:v,color}] of Object.entries(blocks)){
    const a=domeGeometry[name].attributes
    for(let i=0;i<a.position.count;i++){
      position.push(a.position.getX(i)+v.x,a.position.getY(i)+v.y,a.position.getZ(i)+v.z)
      deposit.push((color>>16)/255,((color>>8)&255)/255,(color&255)/255)
    }
    normal.push(...a.normal.array)
    magma.push(...a.magma.array)
  }
  const g=new BufferGeometry()
  for(const [key,data] of Object.entries({position,normal,magma,deposit}))
    g.setAttribute(key,new Float32BufferAttribute(data,key==='magma'?4:3))
  return g
}
domeGeometry.domeIntact=intact()
const intactCount=Object.keys(blocks).length
export function drawDome(b,o,near){
  if(o.hit)return
  if(near)b.put(...o.shadow)
  if(o.parts.length===intactCount)b.put('domeIntact',o.x,o.y,o.z,o.s,o.s,o.s,0xffffff,o.yaw)
  else for(const a of o.parts)b.put(...a)
}

function dome(tile,x,y,z,s,yaw){
  const c=Math.cos(yaw),sn=Math.sin(yaw),parts=[]
  for(const [name,{centre:v,color}] of Object.entries(blocks))
    parts.push([name,x+s*(v.x*c+v.z*sn),y+s*v.y,z+s*(v.z*c-v.x*sn),s,s,s,color,yaw])
  const shadow=['sandShadow',x,y+.046,z,24*s,1,20*s,0x371c25,yaw]
  return {type:'lavaDome',tile,x,y,z,s,yaw,w:22*s,d:22*s,h:5.93*s,parts,shadow,hit:false}
}

export function seedDome(tile){
  if(tile.kind==='sea' || tile.arch)return
  const r=random(tile.i+1067,tile.j+831)
  // A dome can anchor a plain with no cone, arch or meteor.
  const open=!tile.vents.length && tile.kind==='plain' && !tile.giants?.length &&
    !tile.objects.some(o=>o.type==='sulfur')
  if(r()>(tile.vents.length ? .14 : open ? .75 : .39))return
  for(let i=0;i<14;i++){
    const x=tile.x+58*r()-29,z=tile.z+58*r()-29,s=.79+.47*r()
    const y=elevation(tile.land,x,z),radius=11*s
    if(shoreDistance(tile.grid,x,z)>-radius-2 || Math.hypot(x,z-33)<radius+8 ||
      tile.vents.some(v=>Math.hypot(v.x-x,v.z-z)<v.w*.68+radius+5) ||
      tile.giants?.some(g=>Math.hypot(g.x-x,g.z-z)<g.radius+radius+4) ||
      tile.bombs?.some(b=>Math.hypot(b.endX-x,b.endZ-z)<radius+4) ||
      tile.objects.some(o=>Math.hypot(o.x-x,o.z-z)<radius+o.w*.55+1))continue
    // A curved coastline can intrude into the cooled skirt even when
    // the centre is well inland. Check slope and shoreline around it.
    let clear=true
    for(let k=0;k<16;k++){
      const a=k*Math.PI/8,X=x+Math.sin(a)*radius,Z=z+Math.cos(a)*radius
      if(shoreDistance(tile.grid,X,Z)>-2 || Math.abs(elevation(tile.land,X,Z)-y)>.64*s){
        clear=false
        break
      }
    }
    if(!clear)continue
    tile.dome=dome(tile,x,y,z,s,r()*Math.PI*2)
    tile.objects.push(tile.dome)
    return
  }
}

export const domeHit=(o,p,dx,dz,ds)=>rockHit(blocks,o,p,dx,dz,ds)
export const domeDistance=(o,p)=>rockDistance(blocks,o,p)

// Only the solid cap of the core can fly off. Its liquid underside
// separates into glowing drops below the same top ring.
const lid=cap.filter(p=>p.y>0).concat(new Vector3(.48,3.57,0))
const capCentre=block('domeLid',lid,0x5d3d42,(p,n)=>[1,1,1,n.y<0?1:0],true)

function spatter(wave,o,x,y,z,nx,nz,r,reduced,core){
  const power=reduced?.49:1
  const count=core?(reduced?7:27):(reduced?1:3)
  for(let j=0;j<count;j++){
    const a=r()*6.28,v=power*(core?5+r()*13:3+r()*7)
    const d=(core?.23+.68*r():.12+.28*r())*o.s
    const b=wave.chip(x,y,z,Math.sin(a)*v+nx*4*power,(5+r()*(core?17:8))*power,
      Math.cos(a)*v+nz*4*power,d,d*(core?1.68:1.15),d,[0xff3e12,0xff7217,0xffbc43][j%3],r,o.y,'cinder')
    b.life=.55+.54*r()
    b.bounce=false
    b.turn*=.38
  }
}

// Glancing hits release one slab. A weaker pressure front lifts only
// the crust on the side facing it. The centre is the single score event.
export function breakDome(wave,o,nx,nz,reduced,whole,struck,listener,onBreak){
  if(o.hit)return false
  const r=random(o.x*11,o.z*113),power=reduced?.48:1
  let count=0,hot=false,sumX=0,sumZ=0
  for(let i=o.parts.length-1;i>=0;i--){
    const part=o.parts[i],core=part[0]==='domeCore'
    let [name,x,y,z,s,,,color,yaw]=part
    const dx=x-o.x,dz=z-o.z,length=Math.hypot(dx,dz)
    if(!whole && (core || (struck?part!==struck:dx*nx+dz*nz>-.36*length)))continue
    o.parts.splice(i,1)
    count++
    sumX+=x
    sumZ+=z
    if(name.startsWith('domeShell'))hot=true
    const spread=core?0:(whole?10:5)/length
    if(core){
      name='domeLid'
      x=o.x+s*(capCentre.x*Math.cos(yaw)+capCentre.z*Math.sin(yaw))
      y=o.y+s*capCentre.y
      z=o.z+s*(capCentre.z*Math.cos(yaw)-capCentre.x*Math.sin(yaw))
    }
    const push=core?13:whole?6:11
    const b=wave.chip(x,y,z,(nx*push+dx*spread)*power,(core?15:6+r()*6)*power,
      (nz*push+dz*spread)*power,s,s,s,color,r,o.y+s*.77,name,true)
    b.yaw=yaw
    b.gravity=34
    b.turn=(r()>.5?1:-1)*(2.4+r()*3.8)*power
    b.life=1.8
    spatter(wave,o,x,core?o.y+s*2.6:Math.max(o.y+.3,y),z,nx,nz,r,reduced,core)
  }
  if(whole){
    o.hit=true
    wave.record?.(o)
  }
  // One wave cue per new fracture, even if it peels several plates.
  // Pan to the released material when the wave only clips the outer edge.
  if(count && onBreak){
    const x=(whole?o.x:sumX/count)-listener.x,z=(whole?o.z:sumZ/count)-listener.z
    const side=x*Math.cos(listener.yaw)+z*Math.sin(listener.yaw)
    const kind=whole?'lavaDome':hot?'domeShell':'domeLobe'
    const weight=whole ? .88+.12*count/intactCount : .74+.26*Math.min(1,count/4)
    onBreak(kind,Math.hypot(x,z,o.y-listener.y),side,weight)
  }
  return count>0
}
