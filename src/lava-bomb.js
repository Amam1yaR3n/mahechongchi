import { BufferGeometry, Euler, Float32BufferAttribute, Quaternion, Vector3 } from 'three'
import { clamp, random, mix } from './rules.js'
import { elevation, shoreDistance } from './terrain.js'
import { feedbackAt } from './surface.js'
import { impactSplash } from './sea-reptile.js'

// A spindle thrown from the vent, wound around the local Z axis. Three
// interlocking wedges share the same ridges, both intact and in flight.
const third = Math.PI * 2 / 3
const profile = [
  // length, radius, twist, width of the glowing cut
  [-1.16, 0, -.52, 0], [-.54, .37, -.39, .06], [-.13, .56, .06, .16],
  [.33, .53, -.09, .085], [.72, .32, .26, .19], [.94, 0, .46, 0],
]
function shell() {
  const points = [], heat = []
  const rings = profile.map(([z,r,a,gap]) => {
    const at = (u,k=1) => [r*k*Math.cos(a+u),r*k*Math.sin(a+u),z]
    return [at(0,.88),at(gap),at(third*.45,1.06),at(third-gap),at(third,.88),[0,0,z]]
  })
  function face(a,b,c,h) {
    points.push(...a,...b,...c)
    heat.push(h,h,h)
  }
  for (let i=1; i<rings.length; i++) {
    const lo=rings[i-1], hi=rings[i]
    for (let j=0; j<lo.length; j++) {
      const k=(j+1)%lo.length
      const h=j>=4 ? .72 : j===0 || j===3 ? (i===2 || i===4 ? 1 : .62) : 0
      if (i>1) face(lo[j],lo[k],hi[j],h)
      if (i<rings.length-1) face(lo[k],hi[k],hi[j],h)
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('heat',new Float32BufferAttribute(heat,1))
  g.computeVertexNormals()
  return g
}
export const bombCrust=shell()
const crust=[0x593a42,0x392d3d,0x754542]

// Keep a whole trajectory inside one tile. Reject landings on a flank,
// a neighbouring outcrop, steep relief or the edge of a shoreline.
export function seedBombs(tile) {
  const r=random(tile.i+958,tile.j-611)
  for (const vent of tile.vents) {
    if (!vent.smoke.length || r()>.78) continue
    const size=1.75+r()*.8
    for (let k=0;k<12;k++) {
      const a=Math.atan2(tile.x-vent.x,tile.z-vent.z)+(r()-.5)*2.4
      const reach=vent.w*.68+10+r()*17
      const x=vent.x+Math.sin(a)*reach,z=vent.z+Math.cos(a)*reach
      if (Math.max(Math.abs(x-tile.x),Math.abs(z-tile.z))>41 ||
          Math.abs(shoreDistance(tile.grid,x,z))<3 ||
          tile.vents.some(v=>Math.hypot(x-v.x,z-v.z)<.68*v.w+4) ||
          tile.bombs?.some(o=>Math.hypot(x-o.endX,z-o.endZ)<6) ||
          tile.objects.some(o=>Math.hypot(x-o.x,z-o.z)<3+o.w*.5) ||
          tile.giants?.some(o=>Math.hypot(x-o.x,z-o.z)<o.radius+4)) continue
      const y=elevation(tile.land,x,z), top=vent.y+vent.h-6
      if (y>top-5 || [0,1,2,3].some(j=>Math.abs(elevation(tile.land,
        x+2*Math.cos(j*Math.PI/2),z+2*Math.sin(j*Math.PI/2))-y)>1.2)) continue
      const lift=top-y+30+r()*16
      const o={type:'lavaBomb',tile,vent,size,x:vent.x,y:top,z:vent.z,
        endX:x,endY:y+size*.34,endZ:z,top,lift,reach,yaw:a,pitch:0,roll:0,
        w:2.32*size,d:2.32*size,h:2.32*size,hit:false,phase:r()*6}
      tile.bombs ??= []
      tile.bombs.push(o)
      break
    }
  }
}

export function drawBomb(b,o,trail=true) {
  if (o.hit || o.u===undefined) return
  const {x,y,z,yaw,pitch,roll,size:s}=o
  for (let i=0;i<3;i++) b.put('bombCrust',x,y,z,s,s,s,crust[i],yaw,pitch,roll+i*third)
  if (o.shadow) b.put(...o.shadow)
  if (!trail || o.u>=1) return
  // The small fragments lag along the same parabola, not a screen-space streak.
  for (let i=0;i<6;i++) {
    const t=o.u-.024*(i+1)
    if (t<=0) break
    const w=s*(.22-.029*i), offset=.36*Math.sin(i*7+o.phase)
    b.put(i%3===2?'stone':'cinder',mix(o.vent.x,o.endX,t)+offset,
      altitude(o,t),mix(o.vent.z,o.endZ,t)-offset,w,w,w*1.4,i%3===2?crust[0]:0xff8126,yaw,pitch)
  }
}
const altitude=(o,u)=>mix(o.top,o.endY,u)+o.lift*u*(1-u)

export function updateBombs(wave,world,p,dt,moved,reduced,onBreak) {
  for (const tile of world.tiles.values()) {
    if (!tile.bombs || tile.age!==p.age) continue
    for (const o of tile.bombs) {
      if (o.hit || o.u===1) continue
      if (o.u===undefined) {
        if (o.vent.lost || !moved || p.starting ||
            Math.hypot(o.x-p.x,o.z-p.z)>clamp(32+p.v*2.1,68,169)) continue
        o.u=0
        // Compress flight time along with the scene at very high speeds.
        o.duration=Math.min(Math.sqrt(2*o.lift/42),Math.max(.46,125/p.v))
      }
      const t=o.u=clamp(o.u+dt/o.duration)
      o.x=mix(o.vent.x,o.endX,t)
      o.y=altitude(o,t)
      o.z=mix(o.vent.z,o.endZ,t)
      o.pitch=Math.atan2(o.top-o.endY-o.lift*(1-2*t),o.reach)
      o.roll=o.phase+t*(reduced?.45:5.8)
      if (t<1) continue
      const r=random(o.x*13,o.z*23), ground=feedbackAt(tile,o.x,o.z,5)
      const floor=world.height(o.x,o.z)
      if (ground.liquid) {
        impactSplash(wave,world,o.x,o.z,o.yaw,'head',reduced?.18:.39,reduced,r)
        o.hit=true
      } else {
        const height=(dx,dz)=>elevation(tile.land,o.x+dx,o.z+dz)
        const pitch=Math.atan((height(0,-1)-height(0,1))*.5)
        const tilt=Math.atan((height(1,0)-height(-1,0))*.5*Math.cos(pitch))
        o.shadow=['sandShadow',o.x,floor+.048,o.z,o.size*1.9,1,o.size*1.6,0x391d27,0,pitch,tilt]
        wave.impacts.dust.burst(o.x,floor,o.z,Math.sin(o.yaw),Math.cos(o.yaw),
          0,0,31,ground,1.65,reduced,'collapse')
      }
      const x=o.x-p.x,z=o.z-p.z,distance=Math.hypot(x,z,floor-p.y)
      if (distance<90) onBreak?.(ground.liquid?'waterDrop':'rockDrop',distance,
        x*Math.cos(p.yaw)+z*Math.sin(p.yaw),.93)
    }
  }
}

// Clip the runner's swept vertical capsule against the taper of the spindle.
// A landing can leave a runner inside the hull. Allow walking back out.
const axis=new Vector3(), orientation=new Quaternion(), angles=new Euler()
export function bombHit(o,p,dx,dz,ds) {
  if (o.u===undefined || o.hit) return null
  const x=p.x-o.x,y=p.y+.83-o.y,z=p.z-o.z
  if (Math.hypot(x,y,z)>1.16*o.size+1.2+ds) return null
  orientation.setFromEuler(angles.set(o.pitch,o.yaw,o.roll,'YXZ'))
  let enter=0,exit=ds
  for (let j=0;j<8;j++) {
    const a=j*Math.PI/4
    for (let i=1;i<profile.length;i++) {
      const [lo,r]=profile[i-1],[hi,s]=profile[i]
      const slope=1.06*(s-r)/(hi-lo)
      axis.set(Math.cos(a),Math.sin(a),-slope).applyQuaternion(orientation)
      const gap=axis.x*x+axis.y*y+axis.z*z-(1.06*r-slope*lo)*o.size
        -.55*Math.abs(axis.y)-.3*axis.length()
      const speed=axis.x*dx+axis.z*dz
      if (speed<0) enter=Math.max(enter,-gap/speed)
      else if (speed>0) exit=Math.min(exit,-gap/speed)
      else if (gap>0) return null
      if (enter>exit) return null
    }
  }
  return enter
}

export function splitBomb(wave,world,o,nx,nz,reduced) {
  if (o.hit || o.u===undefined) return false
  o.hit=true
  wave.record?.(o)
  const r=random(o.x*67,o.z*113),f=reduced?.48:1,s=o.size
  const floor=world.height(o.x,o.z)
  orientation.setFromEuler(angles.set(o.pitch,o.yaw,0,'YXZ'))
  for (let i=0;i<3;i++) {
    const angle=o.roll+i*third
    axis.set(Math.cos(angle+third/2),Math.sin(angle+third/2),0).applyQuaternion(orientation)
    const piece=wave.chip(o.x,o.y,o.z,(nx*15+axis.x*12)*f,(11+axis.y*9)*f,
      (nz*15+axis.z*12)*f,s,s,s,crust[i],r,floor,'bombCrust',true)
    piece.yaw=o.yaw
    piece.pitch=o.pitch
    piece.roll=angle
    piece.turn=(i===1?-7:5)*f
    piece.bounce=true
  }
  for (let i=0;i<(reduced?3:11);i++) {
    const a=r()*6.28,w=.1+r()*.46
    const c=wave.chip(o.x,o.y,o.z,(nx*13+Math.sin(a)*17)*f,(5+r()*18)*f,
      (nz*13+Math.cos(a)*17)*f,w,w,w*1.6,0xff8226,r,floor,'cinder')
    c.bounce=false
    c.life=.26+r()*.39
  }
  return true
}
