import { directSpeed, speedKmh } from './impact-speed.js'
import { BufferGeometry, Float32BufferAttribute, CylinderGeometry, Matrix4 } from 'three'
import { clamp, random } from './rules.js'
import { elevation } from './terrain.js'
import { surfaceFeedback } from './surface.js'

// A pair of matching, uneven hexagonal ends. The displacement is in
// metres, so strata of different heights fit without a step at the seam.
function prism() {
  const points = [], joint = []
  const offsets = [.27,-.63,-.19,.78,.06,-.4]
  function ring(y,r,heat) {
    // A narrow bevel gives the long edges a separate plane of light.
    return offsets.flatMap((dy,i)=>[-1,1].map(side=>{
      const a=i*Math.PI/3+side*.065
      return [r*Math.sin(a),y,r*Math.cos(a),dy,heat]
    }))
  }
  function face(...corners) {
    for (const [x,y,z,dy,heat] of corners) {
      points.push(x,y,z)
      joint.push(dy,heat)
    }
  }
  const rings=[ring(-.5,.45,.54),ring(-.459,.5,0),ring(.459,.5,0),ring(.5,.45,.54)]
  for (let i=0; i<rings[0].length; i++) {
    const j=(i+1)%rings[0].length
    for (let k=0; k<3; k++) {
      const lo=rings[k], hi=rings[k+1]
      face(lo[i],lo[j],hi[i],hi[i],lo[j],hi[j])
    }
    face(rings[3][i],rings[3][j],[0,.5,0,0,1.45])
    face(rings[0][j],rings[0][i],[0,-.5,0,0,1.45])
  }
  const g = new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('joint',new Float32BufferAttribute(joint,2))
  g.computeVertexNormals()
  return g
}

const shaft = prism()
export const basaltGeometry = {
  basalt:shaft, splitBasalt:shaft,
  caprock:new CylinderGeometry(.42,.51,1,6).toNonIndexed(),
  hotSeam:new CylinderGeometry(.5,.5,1,6),
}

// The original landmark consists of shaft, hot seam and lid triples.
// Keep its placement seed and catalogue separate from breakable scenery.
export function basaltField(tile) {
  tile.columns = []
  tile.scenery = []
  for (let i=0; i<tile.landmarks.length; i+=3) {
    const [,x,,z,,length] = tile.landmarks[i]
    const h=length-6, y=elevation(tile.land,x,z)
    const r=random(x*61,z*83)
    const w=4.54+r()*.79, yaw=r()*Math.PI/3
    const color=[0x372739,0x463044,0x432835,0x342536][Math.floor(r()*4)]
    const root = Math.min(h*.33,1.04+r()*2.5)
    const count = Math.max(1,Math.round((h-root)/(5.8+r()*4)))
    const levels=[-4,root]
    for (let k=1; k<count; k++) levels.push(root+(h-root)*(k+.48*(r()-.5))/count)
    levels.push(h)
    tile.columns.push({type:'basalt',x,y,z,h,w,yaw,color,levels,weak:r(),delay:r(),
      top:levels.length-1, capped:true})
  }
}

export function drawColumn(b,o) {
  const {x,y,z,w,h,yaw,color,levels,top,capped}=o
  if (!top) {
    b.put('stone',x,y-.15,z,w,.76,w,color,yaw)
    return
  }
  for (let i=1; i<=top; i++) {
    const a=levels[i-1], d=levels[i]-a
    const type=!capped && (i===top || i===1) ? 'splitBasalt' : 'basalt'
    b.put(type,x,y+a+d/2,z,w,d,w,color,yaw)
  }
  if (capped) {
    b.put('hotSeam',x,y+h,z,w*.89,.83,w*.89,0xff6812,yaw)
    b.put('caprock',x,y+h+1.02,z,w,1.55,w,0x533344,yaw)
  }
}

const crust = surfaceFeedback('plain',6)
function splinters(wave,o,x,y,z,nx,nz,dx,dz,power,reduced,heavy) {
  const r=random(x*37+y,z*91)
  const count=reduced ? 3 : heavy ? 19 : 9
  for (let i=0; i<count; i++) {
    const hot=i%3===0
    const angle=r()*2*Math.PI
    const ax=Math.sin(angle), az=Math.cos(angle)
    const push=power*(4+13*r()), scatter=power*(6+12*r())
    const size=hot ? .17+.58*r() : .25+r()**2*(heavy ? 2.15 : 1.17)
    const c=wave.chip(x+ax*1.8,y+.25,z+az*1.8,nx*push+ax*scatter+dx*7,
      (3+r()*20)*power,nz*push+az*scatter+dz*7,size,size*(.48+r()),size*1.32,
      hot ? 0xff6514 : o.color,r,Math.min(y,o.y),hot ? 'cinder' : 'stone')
    c.bounce=!hot
    c.life+=.22
  }
}

function shear(wave,o,keep,nx,nz,dx,dz,power,reduced) {
  const {x,y,z,levels,top}=o, base=levels[keep]
  const r=random(x*71+base,z*19)
  const lean=(r()-.23)*.77
  const yaw=Math.atan2(nx+dx*lean,nz+dz*lean)
  const ux=Math.sin(yaw), uz=Math.cos(yaw)
  // The stack starts rotating as a unit. At release each block inherits
  // its own tangential velocity, with the far end moving fastest.
  const hinge=.15+.14*r(), rate=(1.6+r()*.85)*power
  const lift=(6+r()*9)*power, kick=(8+13*r())*power
  for (let i=keep+1; i<=top; i++) {
    const h=levels[i]-levels[i-1], arm=levels[i]-base-h/2
    const item=wave.bodies[wave.bodyIndex++ % wave.bodies.length]
    const slip=(r()-.5)*19*power
    Object.assign(item,{o,age:0,life:2.55,h,base,arm,hinge,rate,ux,uz,
      spin:rate*(.55+r()*1.42), twist:(r()-.5)*5*power,
      vx:kick*ux+slip*uz+dx*7*power, vz:kick*uz-slip*ux+dz*7*power,
      vy:lift+(r()-.4)*11*power,power,reduced})
    pose(item)
  }
  o.top=keep
  splinters(wave,o,x,y+base,z,nx,nz,dx,dz,power,reduced,true)
  wave.impacts.dust.burst(x,y+base,z,nx,nz,dx,dz,14,crust,1.6*power,reduced,'impact')
}

function pose(item) {
  const {o,age,arm,base,ux,uz,rate,hinge}=item
  const t=Math.min(age,hinge), flight=age-t
  const angle=rate*t*t/(2*hinge), s=Math.sin(angle), c=Math.cos(angle)
  const reach=arm*(s+flight*rate*c)
  item.x=o.x+ux*reach+item.vx*flight
  item.z=o.z+uz*reach+item.vz*flight
  item.y=o.y+base+arm*(c-flight*rate*s)+flight*(item.vy-19*flight)
  item.angle=angle+flight*item.spin
  item.yaw=o.yaw+flight*item.twist
}

export function fallBlock(wave,world,item) {
  pose(item)
  if (item.age<=item.hinge) return
  const {o,x,y,z,angle,h,ux,uz,power,reduced}=item
  const floor=world.height(x,z)
  const bottom=y-.5*(h*Math.abs(Math.cos(angle))+o.w*Math.abs(Math.sin(angle)))
  if (bottom>floor || Math.hypot(x-o.x,z-o.z)<o.w*.66) return
  item.o=null
  wave.impacts.dust.burst(x,floor,z,ux,uz,-uz,ux,0,crust,2*power,reduced,'impact')
  splinters(wave,o,x,floor,z,ux,uz,-uz,ux,power*.72,reduced,false)
  return { x, y: floor, z }
}

const tilt = new Matrix4()
export function drawBlock(b,item) {
  const {o,x,y,z,angle,yaw,h,ux,uz}=item
  b.transform=tilt.makeRotationAxis({x:uz,y:0,z:-ux},angle).setPosition(x,y,z)
  b.put('splitBasalt',0,0,0,o.w,h,o.w,o.color,yaw)
  b.transform=null
}

function uncap(wave,o,nx,nz,dx,dz,power,reduced) {
      const cap=wave.chip(o.x,o.y+o.h+1.02,o.z,nx*(16+o.delay*16)*power+dx*9,
        (8+o.weak*15)*power,nz*(16+o.delay*16)*power+dz*9,o.w,1.55,o.w,
        0x533344,random(o.x,o.z),o.y,'caprock',true)
      cap.yaw=o.yaw
      cap.turn=(o.delay-.5)*11*power
      splinters(wave,o,o.x,o.y+o.h,o.z,nx,nz,dx,dz,power,reduced,false)
      o.capped=false
}

function breakBase(wave,o,nx,nz,dx,dz,power,reduced) {
  splinters(wave,o,o.x,o.y+.36,o.z,nx,nz,dx,dz,power,reduced,true)
  o.top=0
  wave.record?.(o)
}

// Clip against the six flat faces. A blow to a joint releases the stack
// above that joint, keeping the lower courses solid on a later crossing.
export function strikeColumn(world,o,p,dx,dz,ds,reduced,kmh=speedKmh(p)) {
  const h=p.y-o.y
  if(!o.top || h>o.levels[o.top]+(o.capped?1.8:0) || h< -4 ||
    Math.abs(o.x-p.x)>o.w*.5+.3+ds || Math.abs(o.z-p.z)>o.w*.5+.3+ds)return false
  let enter=0,exit=ds
  for(let i=0;i<6;i++){
    const a=o.yaw+(i+.5)*Math.PI/3,nx=Math.sin(a),nz=Math.cos(a)
    const gap=(p.x-o.x)*nx+(p.z-o.z)*nz-o.w*.45-.3
    const speed=dx*nx+dz*nz
    if(speed>0)exit=Math.min(exit,-gap/speed)
    else if(speed<0)enter=Math.max(enter,-gap/speed)
    else if(gap>0)return false
    if(enter>exit)return false
  }
  if (kmh < directSpeed.basalt) return enter > 0 ? 'blocked' : false
  const side=Math.sign((o.z-p.z)*dx-(o.x-p.x)*dz)||1
  const nx=-dz*side,nz=dx*side,power=(reduced?.55:1)*(.88+.38*clamp(p.v/80))
  const wave=world.pressure
  if(o.capped)uncap(wave,o,nx,nz,dx,dz,power,reduced)
  if(h<=o.levels[o.top]){
    let keep=1
    while(keep<o.top && o.levels[keep+1]<h)keep++
    if(o.top>keep)shear(wave,o,keep,nx,nz,dx,dz,power,reduced)
    if(h<=o.levels[1]){
      breakBase(wave,o,nx,nz,dx,dz,power,reduced)
    }
  }
  world.dirty=true
  return true
}

// The leading edge catches the loose lids. The deeper front shears the
// shaft, then undercuts surviving tall stumps only on a close, fast pass.
export function breakColumns(wave,tile,p,dx,dz,width,lead,mach,moved,reduced,onBreak) {
  if (p.age!==6 || p.air>5 || mach<1) return false
  let dirty=false
  const reach=lead+Math.min(37,p.v*.46)
  for (const o of tile.columns) {
    if (!o.top) continue
    const x=o.x-p.x,z=o.z-p.z, ahead=x*dx+z*dz, side=z*dx-x*dz
    const gap=Math.abs(side)-o.w*.5
    if (ahead< -moved-o.w*.5 || ahead>reach || gap>width+11 ||
        p.y>o.y+o.levels[o.top]+5 || o.y>p.y+13) continue
    const front=(reach-ahead-.46*Math.max(0,gap))/reach
    if (front<o.delay*.09) continue
    const sign=side<0 ? -1 : 1, nx=-dz*sign, nz=dx*sign
    const power=(.83+.59*clamp((p.v-50)/103))*(reduced ? .57 : 1)
    const wasCapped = o.capped, previousTop = o.top
    if (wasCapped) {
      uncap(wave,o,nx,nz,dx,dz,power,reduced)
      dirty=true
    }
    const direct=gap<1.25
    if (gap>width+4 || mach<1.57+o.weak*(direct ? .58 : 1.36) || front<.13+.19*o.delay) {
      if (wasCapped) onBreak?.('rock', Math.hypot(side, ahead), side)
      continue
    }
    const deep=direct || (mach>=7+o.weak*6 && front>.34 && gap<width*.86)
    const keep=deep ? 1 : Math.max(1,Math.floor((o.levels.length-1)*(.26+.38*o.weak)))
    if (o.top>keep) {
      shear(wave,o,keep,nx,nz,dx,dz,power,reduced)
      dirty=true
    }
    // Grind down just the bases in the runner's path. Stumps on either
    // shoulder retain their torn silhouette after the wave has passed.
    if (direct && front>.54) {
      breakBase(wave,o,nx,nz,dx,dz,power,reduced)
      dirty=true
    }
    if (o.top < previousTop || wasCapped)
      onBreak?.(o.top < previousTop ? 'stone' : 'rock', Math.hypot(side, ahead), side)
  }
  return dirty
}

// A radial hit can take the remaining stump left by a passing runner.
export function blastColumn(wave, o, stage, nx, nz, dx, dz, reduced) {
  if (!o.top) return false
  const power = (.68 + .27*stage) * (reduced ? .57 : 1)
  const { top, capped } = o
  if (capped) uncap(wave, o, nx, nz, dx, dz, power, reduced)
  if (stage >= 2 && top > 1) shear(wave, o, 1, nx, nz, dx, dz, power, reduced)
  if (stage === 3) {
    breakBase(wave,o,nx,nz,dx,dz,power,reduced)
  }
  return capped || o.top < top
}
