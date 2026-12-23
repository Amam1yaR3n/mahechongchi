import { Euler, Quaternion, Triangle, Vector3, Float32BufferAttribute, OctahedronGeometry } from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { random } from './rules.js'
import { elevation, faultDistance, GRAVITY } from './terrain.js'

// A bladed octagonal habit with a sloping table and two opposing cleavage
// planes. All three fragments meet exactly on the same two sections.
const outline=[[-.5,-.09],[-.32,-.39],[.27,-.46],[.48,-.21],
  [.5,.14],[.22,.45],[-.31,.39],[-.49,.22]]
const ring=(height,sx,sz,k=1,shift=0)=>outline.map(([u,v])=>{
  const x=k*u+shift,z=k*v
  return new Vector3(x,height+sx*x+sz*z,z)
})
const base=ring(-.18,0,0),low=ring(.194,.20,.083),high=ring(.49,-.145,-.064)
const bevel=ring(.718,.16,-.07),table=ring(.892,.16,-.07,.54,.092)
const planes=[],pieces={}
export const crystalGeometry={crystalFleck:new OctahedronGeometry(.5)}

function blade(name,points,cuts=[]){
  const centre=name==='crystalBlade'?new Vector3():
    points.reduce((v,p)=>v.add(p),new Vector3()).divideScalar(points.length)
  const shape=new ConvexGeometry(points)
  const {position,normal}=shape.attributes,grain=[]
  for(let i=0;i<position.count;i+=3){
    const n=new Vector3().fromBufferAttribute(normal,i)
    const corners=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
    if(name==='crystalBlade')planes.push({n,d:n.dot(corners[0])})
    const exposed=cuts.some(row=>corners.every(v=>row.some(p=>p.distanceToSquared(v)<1e-10)))
    for(const v of corners)grain.push(v.x,v.y,v.z,exposed?1:0)
  }
  shape.setAttribute('crystalPoint',new Float32BufferAttribute(grain,4))
  shape.translate(-centre.x,-centre.y,-centre.z)
  crystalGeometry[name]=shape
  if(name!=='crystalBlade')pieces[name]={centre,vertices:points.map(p=>p.clone().sub(centre))}
}
blade('crystalBlade',[...base,...bevel,...table])
blade('crystalFoot',[...base,...low],[low])
blade('crystalHeart',[...low,...high],[low,high])
blade('crystalCrown',[...high,...bevel,...table],[high])

// Each fan has its own direction of growth. Keep the inside edges open
// right down to foot level, even at the smallest scale.
const habit=[
  // ground X,Z, length, breadth, thickness, yaw, pitch, roll, body tint
  [-2.37,-.35,8.82,2.45,1.75,-.23,-.09, .15,0x49dca2],
  [-3.26, .09,6.34,1.87,1.24, .39,-.08, .64,0x62d37a],
  [-2.12, .86,4.74,1.62,1.29, .14, .45, .32,0x9bdd62],
  [-3.49,-.92,3.42,1.28,1.44,-.62,-.43, .83,0x58b977],
  [-1.69,1.38,2.23,1.09, .94,-.14, .57, .17,0x78ef9c],
  [ 2.26,-.53,6.69,2.04,1.72, .17,-.23,-.41,0x6fe393],
  [ 2.98, .15,4.91,1.84,1.39,-.56, .22,-.83,0x8cdb66],
  [ 1.99, .72,3.33,1.32,1.32,-.34, .46,-.21,0x3dc798],
  [ 3.21,1.02,2.46,1.17,1.08, .65, .69,-.59,0x88ed92],
]
const rotation=new Quaternion(),angles=new Euler(),point=new Vector3()
function orient(part){
  return rotation.setFromEuler(angles.set(part[9],part[8],part[10],'YXZ'))
}
export function seedCluster(tile){
  const r=random(tile.i-387,tile.j+6523)
  const busy=tile.fountain || tile.iron || tile.bubble || tile.plate
  if(tile.kind==='desert' || r()>(busy ? .085 : tile.columns.length ? .185 : .49))return
  for(let j=0;j<22;j++){
    const x=tile.x+54*r()-27,z=tile.z+54*r()-27,s=.81+.41*r()
    if(faultDistance(x,z)<.45 || Math.hypot(x,z-33)<14*s ||
      tile.columns.some(v=>Math.hypot(x-v.x,z-v.z)<.59*v.w+8*s) ||
      tile.objects.some(v=>Math.hypot(x-v.x,z-v.z)<Math.max(.75*v.w+8*s,
        v.s ? 11.25*s+9*v.s : 0)) ||
      tile.giants?.some(v=>Math.hypot(x-v.x,z-v.z)<v.radius+9*s))continue
    const yaw=(r()-.5)*2.42,c=Math.cos(yaw),sn=Math.sin(yaw),y=elevation(tile.land,x,z)
    const parts=[]
    let h=0
    for(const [u,v,l,w,d,a,b,k,color] of habit){
      const X=x+s*(u*c+v*sn),Z=z+s*(v*c-u*sn),Y=elevation(tile.land,X,Z)
      if(Math.abs(Y-y)>.32*s)break
      const part=['crystalBlade',X,Y,Z,s*w,s*l,s*d,color,yaw+a,b,k]
      orient(part)
      // The outer blades lean far enough for one corner to emerge.
      // Sink only that blade until its whole end face is under the slope.
      for(const p of base){
        point.set(p.x*w,p.y*l,p.z*d).applyQuaternion(rotation).multiplyScalar(s)
        const floor=elevation(tile.land,X+point.x,Z+point.z)
        part[2]=Math.min(part[2],floor-point.y-.046*s)
      }
      if(Y-part[2]>.37*s)break
      for(const p of table){
        point.set(p.x*w,p.y*l,p.z*d).applyQuaternion(rotation)
        h=Math.max(h,part[2]-y+s*point.y)
      }
      parts.push(part)
    }
    if(parts.length!==habit.length)continue
    tile.cluster={type:'crystalCluster',tile,x,y,z,s,yaw,w:15*s,d:15*s,h,parts,hit:false}
    tile.objects.push(tile.cluster)
    return
  }
}

// Transform the face normals of each surviving blade, preserving the
// inclined upper table and the passage between the two fans.
export function crystalHit(o,p,dx,dz,ds){
  if(o.hit || p.y>o.y+o.h || Math.hypot(p.x-o.x,p.z-o.z)>ds+o.w*.5+.4)return null
  let nearest=null
  for(const part of o.parts){
    const [,x,y,z,w,h,d]=part
    orient(part)
    let enter=0,exit=ds
    for(const {n,d:limit} of planes){
      point.set(n.x/w,n.y/h,n.z/d).applyQuaternion(rotation)
      const gap=point.x*(p.x-x)+point.y*(p.y+.83-y)+point.z*(p.z-z)-limit-
        .54*Math.abs(point.y)-.3*point.length()
      const rate=point.x*dx+point.z*dz
      if(rate<0)enter=Math.max(enter,-gap/rate)
      else if(rate>0)exit=Math.min(exit,-gap/rate)
      else if(gap>0)exit=-1
      if(enter>exit)break
    }
    if(enter<=exit && (!nearest || enter<nearest.travel))nearest={part,travel:enter}
  }
  return nearest
}

function side(o,part){
  return Math.sign((part[1]-o.x)*Math.cos(o.yaw)-(part[3]-o.z)*Math.sin(o.yaw))
}

// The push-off pulse starts at the planted foot. An inclined face can
// extend well past the actual blade, so measure to its finite triangles.
const triangle=new Triangle(),origin=new Vector3(),scale=new Vector3()
export function crystalDistance(part,p){
  const [,x,y,z,w,h,d]=part
  origin.set(p.x-x,p.y-y,p.z-z).applyQuaternion(orient(part).invert())
  scale.set(w,h,d)
  point.copy(origin).divide(scale)
  if(planes.every(({n,d})=>n.dot(point)<=d))return 0
  const pos=crystalGeometry.crystalBlade.attributes.position
  let best=Infinity
  for(let i=0;i<pos.count;i+=3){
    triangle.a.fromBufferAttribute(pos,i).multiply(scale)
    triangle.b.fromBufferAttribute(pos,i+1).multiply(scale)
    triangle.c.fromBufferAttribute(pos,i+2).multiply(scale)
    triangle.closestPointToPoint(origin,point)
    best=Math.min(best,origin.distanceToSquared(point))
  }
  return Math.sqrt(best)
}

export const crystalCue=[null,'crystalBlade','crystalFan','crystalCluster']

export function breakCluster(wave,o,nx,nz,reduced,stage,target,listener,onBreak){
  if(o.hit || target && !o.parts.includes(target))return false
  const f=reduced ? .53 : 1
  const fan=target?side(o,target):Math.sign(-nx*Math.cos(o.yaw)+nz*Math.sin(o.yaw)) || 1
  let count=0,sumX=0,sumY=0,sumZ=0
  for(let i=o.parts.length-1;i>=0;i--){
    const part=o.parts[i],[,x,y,z,w,h,d,color,yaw,pitch,roll]=part
    if(stage===1 && part!==target || stage===2 && side(o,part)!==fan)continue
    o.parts.splice(i,1)
    count++
    orient(part)
    const r=random(x*41,z*67),speed=(7+r()*4)*f
    const delay=target ? Math.hypot(x-target[1],z-target[3])*.019 :
      .014*(5*o.s+(x-o.x)*nx+(z-o.z)*nz)
    for(const [name,{centre}] of Object.entries(pieces)){
      point.set(centre.x*w,centre.y*h,centre.z*d).applyQuaternion(rotation)
      // Centre each pressure sound on the released hearts, including the
      // lean of a lone outer blade reached by a radial pulse.
      if(onBreak && name==='crystalHeart'){
        sumX+=x+point.x
        sumY+=y+point.y
        sumZ+=z+point.z
      }
      const spread=(centre.y*10+1.6)*f,lift=(8+13*centre.y+2*r())*f
      const b=wave.chip(x+point.x,y+point.y,z+point.z,
        nx*speed+spread*(x-o.x)/3,lift,nz*speed+spread*(z-o.z)/2,
        w,h,d,color,r,y,name,true)
      // Store the three sections separately from the flecks they shed.
      // Preserve the seeded turn and lift sequence when skipping random spin.
      r()
      b.yaw=yaw
      b.pitch=pitch
      b.roll=roll
      // The crown must clear the next section before the foot pulls free.
      b.delay=delay+.064*(.78-centre.y)
      b.gravity=GRAVITY
      b.turn=(i%2?1:-1)*(name==='crystalHeart'?-1:1)*f*(2.1+2.8*r())
      b.life=1.95
    }
  }
  if(!count)return false
  if(!o.parts.length){
    o.hit=true
    wave.record?.(o)
  }
  if(onBreak){
    const x=sumX/count-listener.x,y=sumY/count-listener.y,z=sumZ/count-listener.z
    const lateral=x*Math.cos(listener.yaw)+z*Math.sin(listener.yaw)
    const size=stage===1?target[5]/8:count/(stage===2?4:9)
    onBreak(crystalCue[stage],Math.hypot(x,y,z),lateral,.72+.28*Math.min(1,size))
  }
  return true
}

export function drawCrystalShadow(batch,o){
  for(const fan of [-1,1]){
    if(!o.parts.some(p=>side(o,p)===fan))continue
    const x=o.x+fan*2.6*o.s*Math.cos(o.yaw),z=o.z-fan*2.6*o.s*Math.sin(o.yaw)
    batch.put('crystalShadow',x,elevation(o.tile.land,x,z)+.048,z,7.2*o.s,1,6.3*o.s,0x120c21,o.yaw)
  }
}

export const crystalPiece=name=>!!pieces[name]

export function fallCrystal(wave,world,b,reduced){
  if(b.vy>=0)return
  rotation.setFromEuler(angles.set(b.pitch+.76*b.spin,b.yaw+b.spin,b.roll+.44*b.spin,'YXZ'))
  for(const v of pieces[b.type].vertices){
    point.set(v.x*b.w,v.y*b.h,v.z*b.d).applyQuaternion(rotation)
    const x=b.x+point.x,z=b.z+point.z,y=world.height(x,z)
    if(b.y+point.y>y)continue
    b.life=0
    const r=random(x*71,z*49)
    for(let i=0;i<(reduced?2:6);i++){
      const a=2.4*i,k=(reduced?3:7)*r(),s=(.09+.22*r())*b.w
      const chip=wave.chip(x,y+.13,z,.34*b.vx+k*Math.sin(a),2+.82*k,.34*b.vz+k*Math.cos(a),
        s,s*(1.2+r()),s*.61,i%3?b.color:0xd6ffbf,r,y,'crystalFleck')
      chip.gravity=GRAVITY
      chip.bounce=false
    }
    return {x,y,z}
  }
}
