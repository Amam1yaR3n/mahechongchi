import { BufferGeometry, Float32BufferAttribute, Vector3, Plane, Euler, Quaternion } from 'three'
import { random } from './rules.js'
import { elevation, shoreDistance } from './terrain.js'

// A short rhombic prism with unequal pyramids and two narrow bevels.
// The broken tips and roots meet at the same waist as the intact surface.
const outline = [[.5,0],[.09,.37],[-.09,.37],[-.5,0],[-.09,-.37],[.09,-.37]]
const ring = (y,k) => outline.map(([x,z])=>[k*x,y,k*z])
const bottom = [0,-.5,0], top = [.057,.5,-.025]
const foot = ring(-.25,.89), waist = ring(.12,1)
const planes = []
const tipCentre=.215, rootCentre=-.12
function crystal(upper,lower) {
  const points=[]
  function face(a,b,c) {
    points.push(...a,...b,...c)
    if (upper && lower) planes.push(new Plane().setFromCoplanarPoints(
      new Vector3(...a),new Vector3(...b),new Vector3(...c)))
  }
  for (let i=0;i<6;i++) {
    const j=(i+1)%6
    if (upper) face(waist[i],top,waist[j])
    if (lower) {
      face(foot[i],foot[j],bottom)
      face(foot[i],waist[i],waist[j])
      face(foot[i],waist[j],foot[j])
    }
    if (i>0 && i<5) {
      if (!upper) face(waist[0],waist[j],waist[i])
      if (!lower) face(waist[0],waist[i],waist[j])
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.computeVertexNormals()
  // Rotate broken halves about their own centres of mass.
  if (!upper || !lower) g.translate(0,upper ? -tipCentre : -rootCentre,0)
  return g
}
export const sulfurGeometry = {
  sulfur: crystal(true,true), sulfurTip: crystal(true,false), sulfurRoot: crystal(false,true),
}

// Each habit grows out of the same small deposit. The largest crystal
// forms the spine. Shorter, warmer crystals fill the spaces at the base.
const habit = [
  // bearing, distance from root, length, girth, inclination, colour
  [0,0,1,.38,.13,0xffec37],
  [1.36,.16,.76,.34,.53,0xffd82f],
  [4.26,.19,.69,.32,.64,0xfff064],
  [2.84,.18,.53,.29,.38,0xffb51a],
  [5.47,.18,.43,.25,.74,0xffc51e],
  [.59,.21,.38,.26,.91,0xffed61],
  [3.66,.28,.29,.19,.82,0xffbb21],
]
function cluster(tile,x,z,y,r) {
  const size=2.85+2.35*r(), yaw=r()*Math.PI*2, parts=[]
  const shape=random(x*97,z*71)
  const growth=.7+.55*shape(), spread=.79+.35*shape()
  let h=0
  for (const [angle,offset,length,width,lean,color] of habit) {
    const a=yaw+angle+(r()-.5)*.36, tilt=lean*(.8+.4*r())*spread
    const l=length*size*(.92+.16*r())*(offset ? growth : 1), w=width*size
    if (length<.6 && parts.length>=4 && shape()<.32) continue
    const dx=Math.sin(a), dz=Math.cos(a), ox=x+dx*offset*size, oz=z+dz*offset*size
    const lift=.27*l, reach=lift*Math.sin(tilt)
    const Y=elevation(tile.land,ox,oz)+lift*Math.cos(tilt)
    parts.push(['sulfur',ox+dx*reach,Y,oz+dz*reach,w,l,w,color,a,tilt])
    h=Math.max(h,Y+.5*l-y)
  }
  const height=(dx,dz)=>elevation(tile.land,x+dx,z+dz)
  const pitch=Math.atan((height(0,-1)-height(0,1))*.5)
  const tilt=Math.atan((height(1,0)-height(-1,0))*.5*Math.cos(pitch))
  const shadow=['sulfurShadow',x,y+.055,z,size*1.22,1,size*1.19,0x522827,0,pitch,tilt]
  return {type:'sulfur',tile,x,y,z,h,w:size*1.58,d:size*1.58,parts,shadow,hit:false}
}

export function seedSulfur(tile) {
  const {i,j,land,vents,objects}=tile
  if (tile.kind==='sea') return
  const r=random(i-1701,j+347)
  if (r()>(vents.length ? .76 : .21)) return
  let left=1+Math.floor(r()*3)
  for (let k=0;k<objects.length && left;k++) {
    const rock=objects[k]
    if (rock.type!=='rock') continue
    const {x,z}=rock,y=rock.y??0
    if (Math.max(Math.abs(x-tile.x),Math.abs(z-tile.z))>41 ||
        Math.hypot(x,z-33)<15 || shoreDistance(tile.grid,x,z)>-5) continue
    const gap=Math.min(...vents.map(v=>Math.hypot(x-v.x,z-v.z)-.68*v.w))
    if (gap<4 || (gap>23 && r()>.23) ||
        tile.bombs?.some(b=>Math.hypot(b.endX-x,b.endZ-z)<6) ||
        tile.giants?.some(g=>Math.hypot(g.x-x,g.z-z)<g.radius+5) ||
        objects.some(o=>o!==rock && Math.hypot(o.x-x,o.z-z)<(o.type==='sulfur'?10:3+o.w*.5))) continue
    // Avoid overhangs and levitating side crystals on steep ash slopes.
    if (outline.some(([u,v])=>Math.abs(elevation(land,x+u*5,z+v*5)-y)>.65)) continue
    objects[k]=cluster(tile,x,z,y,r)
    left--
  }
}

const rotation=new Quaternion(), angles=new Euler(), n=new Vector3()
// Sweep a vertical capsule against each surviving prism. Transform face
// normals by the inverse scale to preserve the narrow cuts near the tips.
export function sulfurHit(o,p,dx,dz,ds) {
  if (o.hit || p.y>o.y+o.h+.1 || Math.abs(p.x-o.x)>o.w*.5+ds+.4 ||
      Math.abs(p.z-o.z)>o.d*.5+ds+.4) return null
  let nearest=null
  for (const part of o.parts) {
    const [,x,y,z,w,h,,,yaw,pitch]=part
    rotation.setFromEuler(angles.set(pitch,yaw,0,'YXZ'))
    let lo=0, hi=ds
    for (const plane of planes) {
      n.copy(plane.normal)
      n.x/=w; n.y/=h; n.z/=w
      n.applyQuaternion(rotation)
      const gap=n.x*(p.x-x)+n.y*(p.y+.83-y)+n.z*(p.z-z)+plane.constant
        -.54*Math.abs(n.y)-.3*n.length()
      const rate=dx*n.x+dz*n.z
      if (rate<0) lo=Math.max(lo,-gap/rate)
      else if (rate>0) hi=Math.min(hi,-gap/rate)
      else if (gap>0) hi=-1
      if (lo>hi) break
    }
    if (lo<=hi && (!nearest || lo<nearest.travel)) nearest={part,travel:lo}
  }
  return nearest
}

// Direct side hits remove one crystal. A near-sonic wake strips only
// exposed crystals on the windward side. The spine holds the cluster.
export function breakSulfur(wave,o,nx,nz,reduced,whole,struck) {
  if (o.hit) return false
  const r=random(o.x*73,o.z*107), f=reduced?.47:1
  let changed=false
  for (let i=o.parts.length-1;i>=0;i--) {
    const part=o.parts[i], [,x,y,z,w,h,d,color,yaw,pitch]=part
    if (!whole && (i===0 || (struck ? struck!==part : (x-o.x)*nx+(z-o.z)*nz>0))) continue
    changed=true
    o.parts.splice(i,1)
    const sx=Math.sin(yaw),sz=Math.cos(yaw)
    for (const cap of [false,true]) {
      const spread=(cap?7:3)+r()*4, push=(cap?13:6)+r()*6
      const lift=h*(cap?tipCentre:rootCentre), offset=lift*Math.sin(pitch)
      const piece=wave.chip(x+sx*offset,y+lift*Math.cos(pitch),z+sz*offset,
        (nx*push+sx*spread)*f,(cap?12:5)*f,
        (nz*push+sz*spread)*f,w,h,d,color,r,o.y,cap?'sulfurTip':'sulfurRoot')
      piece.yaw=yaw
      piece.pitch=pitch
      piece.spin=0
      piece.turn=(cap?1:-1)*(3+r()*4)*f
      piece.bounce=false
    }
    for (let j=0;j<(reduced?1:4);j++) {
      const a=r()*Math.PI*2, s=.07+.23*r()
      const fleck=wave.chip(x,y+h*.12,z,(nx*12+Math.sin(a)*11)*f,(6+15*r())*f,
        (nz*12+Math.cos(a)*11)*f,s,s*1.46,s,color,r,o.y,'sulfur')
      fleck.life=.32+.38*r()
    }
  }
  if (!o.parts.length) {
    o.hit=true
    wave.record?.(o)
  }
  return changed
}
