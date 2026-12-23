import { breakSmoker } from './hydrothermal.js'
import { sweepArch } from './lava-arch.js'
import { breakDome } from './lava-dome.js'
import { scatterPumice } from './pumice.js'
import { breakSulfur } from './sulfur.js'
import { splitBomb } from './lava-bomb.js'
import { directSpeed, speedKmh, wakeMach, wakeStage, waveFactor } from './impact-speed.js'
import { BufferGeometry, Float32BufferAttribute, CylinderGeometry } from 'three'
import { clamp, hash, random } from './rules.js'
import { surfaceFeedback } from './surface.js'

// Match the eleven faces of the existing cone. After the first fracture
// each face can lose its rim and its lower flank separately. The mesh
// origin stays inside the rock so it tumbles about its own centre.
const sides = 11, step = 2*Math.PI/sides, foot = .16
const cleared = (1<<(2*sides))-1
const radius = h => .68-.54*h
const centre = [[.39,.29],[.79,.15]]
function sector(layer) {
  const [height, reach] = centre[layer]
  const points = [], cuts = []
  function face(a,b,c,cut=0,core=cut) {
    points.push(...a,...b,...c)
    cuts.push(cut,height,reach,cut,height,reach,core,height,reach)
  }
  function ring(left,right,inside) {
    const at = (s,h) => [Math.sin(s*step/2)*radius(h),h-height,Math.cos(step/2)*radius(h)-reach]
    return [at(-1,left),at(1,right),[0,inside-height,-reach]]
  }
  const fault = ring(.52,.68,.59)
  const low = layer ? fault : ring(foot,foot,foot)
  const high = layer ? ring(1,1,1) : fault
  // Recess the fractured surfaces. Unequal interior ridges catch the light
  // while the original perimeter still fits the neighbouring sector.
  function broken(ring,centre,heat) {
    for (let i=0; i<ring.length; i++)
      face(ring[i],ring[(i+1)%ring.length],centre,1,heat[i])
  }
  if (layer) face(...high)
  else broken(high,[.014,.139,-.046],[1.82,2.38,1.53])
  broken([low[2],low[1],low[0]],[.012,layer ? -.09 : -.18,-.02],[2.4,1.7,2.12])
  face(low[0],low[1],high[0])
  face(low[1],high[1],high[0])
  broken([low[1],low[2],high[2],high[1]],[.026,.04,-.04],[1.64,2.16,1.73,2.65])
  broken([low[2],low[0],high[0],high[2]],[-.012,-.055,.026],[2.34,1.71,2.54,1.82])
  const g = new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('cut',new Float32BufferAttribute(cuts,3))
  g.computeVertexNormals()
  return g
}
export const volcanicGeometry = {
  rim:sector(1), flank:sector(0),
  talus:new CylinderGeometry(radius(foot),.68,1,sides),
}

export function volcanicField(tile) {
  // The catalogue also contains the five smoke puffs of each active vent.
  // Keep the originals intact for the map.
  tile.vents = []
  let vent
  for (const a of tile.landmarks) {
    if (a[0]==='volcano') {
      const [,x,cy,z,w,h,,color,yaw] = a
      vent = {type:'vent',x,y:cy-h/2+6,z,w,h,color,yaw,cone:a,smoke:[],lost:0,rubble:[]}
      tile.vents.push(vent)
    } else if (a[0]==='smoke') vent.smoke.push(a)
  }
  tile.scenery = []
}

function sectorPart(v,i,layer) {
  const a = v.yaw+(i+.5)*step, [height,reach] = centre[layer]
  return [layer?'rim':'flank',v.x+Math.sin(a)*reach*v.w,v.y-6+v.h*height,
    v.z+Math.cos(a)*reach*v.w,v.w,v.h,v.w,v.color,a]
}

export function drawVent(b,v) {
  if (!v.lost) b.put(...v.cone)
  else {
    const h=v.h*foot
    b.put('talus',v.x,v.y-6+h/2,v.z,v.w,h,v.w,0x49363d,v.yaw)
    for (let i=0; i<sides; i++) for (let layer=0; layer<2; layer++)
      if (!(v.lost & (1<<(2*i+layer)))) b.put(...sectorPart(v,i,layer))
    for (const a of v.rubble) b.put(...a)
  }
  if (!v.lost) for (const a of v.smoke) b.put(...a)
}

const ash = surfaceFeedback('plain',5)
const plume = {...ash,dust:0x594955,crest:0xad8577,opacity:1.22}
const basalt = [0x493842,0x67474a,0x342c38,0x815953]
function burst(wave,x,y,z,floor,nx,nz,dx,dz,speed,r,scale,hot,reduced) {
  const power = (.64+.74*clamp(speed/130))*(reduced ? .56:1)
  const count = reduced ? 3 : hot ? 17 : 7
  for (let i=0; i<count; i++) {
    const glow = hot && i%4===1
    const size = scale*(glow ? .21+.44*r() : .12+1.28*r()**3)
    const kick = (6+r()*22)*power, carry=Math.min(speed*.49,12+28*r())*power
    const c = wave.chip(x+(r()-.5)*scale,y+r()*scale,z+(r()-.5)*scale,
      nx*kick+dx*carry,(4+24*r())*power,nz*kick+dz*carry,
      size,size*(.36+.55*r()),size*(glow ? 1.56 : 1.3),glow ? 0xff621a : basalt[i%4],
      r,floor,glow ? 'cinder' : 'stone')
    c.life += .29
    c.bounce = !glow
  }
}

function fracture(wave,world,v,i,layer,nx,nz,dx,dz,speed,reduced) {
  const [type,x,y,z,w,h,d,color,a] = sectorPart(v,i,layer)
  const r = random(x*103,z*227)
  const power = (.74+.72*clamp((speed-50)/95))*(reduced ? .52:1)
  const lift = layer ? 10+r()*23 : 5+r()*14
  const push = (13+r()*22)*power, carry=(4+r()*12)*power
  const vx = nx*push+dx*carry+Math.sin(a)*12*power
  const vz = nz*push+dz*carry+Math.cos(a)*12*power
  const block = wave.chip(x,y,z,vx,lift*power,vz,w,h,d,color,r,v.y-2,type,true)
  block.yaw = a
  block.gravity = 43
  block.turn = (r()-.5)*(layer ? 8 : 5)*power
  if (layer || r()<.46) burst(wave,x,y,z,v.y,nx,nz,dx,dz,speed,r,1.4+r()*1.6,true,reduced)
  if (!layer) {
    // The broken apron stays on the ground when the airborne pieces expire.
    const size = 1.2+r()*3.8, dist=(.27+.21*r())*w
    const X = v.x+Math.sin(a)*dist+nx*4, Z = v.z+Math.cos(a)*dist+nz*4
    const Y = world.height(X,Z)
    v.rubble.push(['stone',X,Y,Z,size*1.7,size,size*1.3,basalt[i%4],a,r()-.5])
    wave.impacts.dust.burst(X,Y,Z,nx,nz,dx,dz,speed*.37,plume,1.35+r()*1.4,reduced,'collapse')
  }
  v.lost |= 1 << (2*i + layer)
  if (v.lost === cleared) wave.record?.(v)
}

function stripSmoke(wave,v,nx,nz,dx,dz,reduced) {
  for (const [,x,y,z,w,h,d,c,a] of v.smoke) {
    const push = (11+3*a)*(reduced ? .42:1)
    const puff = wave.chip(x,y,z,nx*push+dx*push*.4,3,nz*push+dz*push*.4,
      w,h,d,c,random(x,z),v.y,'smoke',true)
    puff.gravity = -3
    puff.turn = .3
    puff.life = .47+a*.16
  }
}

// A slanting front reaches the runner-facing sectors first. The far side
// of a cone can survive a glancing pass, even after the rim gives way.
export function erode(wave,world,tile,p,dx,dz,width,lead,actualMach,moved,reduced,onBreak) {
  if (tile.age!==p.age) return false
  const mach=actualMach/waveFactor*(1+Number.EPSILON)
  if (wakeStage(wakeMach.lavaBomb,actualMach)) for (const o of tile.bombs ?? []) {
    if (o.hit || o.u===undefined || Math.abs(o.y-p.y-1)>o.size+4) continue
    const x=o.x-p.x,z=o.z-p.z,side=z*dx-x*dz,ahead=x*dx+z*dz
    if (Math.abs(side)>width || ahead< -moved || ahead+.4*Math.abs(side)>lead*.68) continue
    const sign=side<0?-1:1
    if (splitBomb(wave,world,o,-dz*sign,dx*sign,reduced))
      onBreak?.('lavaBomb',Math.hypot(side,ahead,o.y-p.y-1),side)
  }
  let dirty = false
  const raft=tile.pumice
  const drift=wakeStage(wakeMach.pumice,actualMach)
  if (raft && !raft.hit && drift && p.y<raft.h+2 && p.y> -2) {
    const x=raft.x-p.x,z=raft.z-p.z,side=z*dx-x*dz,ahead=x*dx+z*dz
    const sign=side<0?-1:1
    if (Math.abs(side)<width+3 && ahead>=-moved-4 && ahead+.4*Math.abs(side)<lead*.72)
      scatterPumice(wave,world,raft,p,-dz*sign,dx*sign,reduced,drift>=2,null,onBreak)
  }
  const arch=tile.arch
  const archLevel=wakeStage(wakeMach.lavaArch,actualMach)
  if (arch && !arch.hit && archLevel && p.y<arch.y+arch.h+3 && p.y>arch.y-5) {
    const x=arch.x-p.x,z=arch.z-p.z,side=z*dx-x*dz,ahead=x*dx+z*dz
    const sign=side<0?-1:1
    if (Math.abs(side)<width+5*arch.s && ahead>=-moved-4 && ahead+.4*Math.abs(side)<lead &&
        sweepArch(wave,arch,-dz*sign,dx*sign,reduced,archLevel>=2,p,onBreak)) dirty=true
  }
  const chimney=tile.smoker
  const pipeLevel=wakeStage(wakeMach.smoker,actualMach)
  if (chimney && !chimney.hit && pipeLevel && p.y<chimney.h+3 && p.y> -3) {
    const x=chimney.x-p.x,z=chimney.z-p.z,side=z*dx-x*dz,ahead=x*dx+z*dz
    const sign=side<0?-1:1
    if (Math.abs(side)<=width+2 && ahead>=-moved-2 && ahead+.42*Math.abs(side)<=lead*.76 &&
        breakSmoker(wave,world,chimney,pipeLevel>=2,-dz*sign,dx*sign,reduced)) {
      dirty=true
      onBreak?.(chimney.hit?'smoker':'smokerLip',Math.hypot(side,ahead),side)
    }
  }
  if (p.air>6) return dirty
  for (const o of tile.objects) {
    if (o.hit || (o.type!=='rock' && o.type!=='sulfur' && o.type!=='lavaDome')) continue
    const x=o.x-p.x, z=o.z-p.z, side=z*dx-x*dz, ahead=x*dx+z*dz, y=o.y||0
    const gap=Math.abs(side), size=o.h
    if (gap>width || ahead< -moved || ahead+.46*gap>lead*.58 || Math.abs(p.y-y)>6+size) continue
    if (o.type==='lavaDome') {
      const sign=side<0?-1:1
      const level=wakeStage(wakeMach.lavaDome,actualMach)
      if (level && breakDome(wave,o,-dz*sign,dx*sign,reduced,level>=2,null,p,onBreak)) dirty=true
      continue
    }
    if (o.type==='sulfur') {
      const sign=side<0?-1:1
      const level=wakeStage(wakeMach.sulfur,actualMach)
      if (!level) continue
      const whole=level>=2
      if (breakSulfur(wave,o,-dz*sign,dx*sign,reduced,whole)) {
        dirty=true
        onBreak?.(whole?'sulfur':'sulfurSide',Math.hypot(side,ahead,y-p.y),side)
      }
      continue
    }
    if (mach<1+Math.max(0,size-.75)*(1.8+hash(o.x,o.z,45)*2.4)) continue
    const sign=side<0?-1:1, nx=-dz*sign, nz=dx*sign
    const r=random(o.x*85,o.z*13)
    const push=(11+13*r())*(reduced ? .52:1)
    const [,X,Y,Z,w,h,d,color,yaw] = o.parts[0]
    const piece=wave.chip(X,Y,Z,nx*push+dx*push,1.1*push,nz*push+dz*push,
      w,h,d,color,r,y,'stone')
    piece.yaw=yaw
    piece.spin=0
    if (size>.77) {
      burst(wave,o.x,y,o.z,y,nx,nz,dx,dz,p.v,r,size*.63,false,reduced)
      wave.impacts.dust.burst(o.x,y,o.z,nx,nz,dx,dz,p.v,ash,1.32,reduced)
    }
    dirty = o.hit = true
    wave.record?.(o)
    onBreak?.(size > .77 ? 'rock' : 'gravel', Math.hypot(side, ahead), side)
  }
  if (mach<2) return dirty
  // Large faces must start coming apart while the summit is still in view.
  const reach = lead+Math.min(33,p.v*.43)
  for (const v of tile.vents) {
    const x=v.x-p.x, z=v.z-p.z, ahead=x*dx+z*dz, side=z*dx-x*dz
    const gap=Math.abs(side), depth=v.w*.56
    if (v.lost===cleared || ahead< -moved-depth || gap>width+depth ||
        ahead>reach+depth || p.y>v.y+v.h || v.y-p.y>10) continue
    const previous = v.lost
    const sign=side<0?-1:1, nx=-dz*sign, nz=dx*sign
    for (let i=0; i<sides; i++) {
      const a=v.yaw+(i+.5)*step
      const cross=Math.sin(a)*nx+Math.cos(a)*nz
      const along=Math.sin(a)*dx+Math.cos(a)*dz
      const distance=gap+cross*depth
      const weak=hash(v.x+i,v.z,59)
      const front=reach-ahead-along*depth-.39*Math.abs(distance)
      const resistance=2+weak*1.2+clamp(distance/25)*3.4
      const out=distance<0 ? -1 : 1
      for (let layer=1; layer>=0; layer--) {
        const bit=1<<(2*i+layer)
        if (v.lost&bit) continue
        if (distance>width+(layer ? 8 : 3) || front<reach*((layer ? .01 : .14)+weak*.14) ||
            mach<resistance*(layer ? 1 : 1.48)) break
        fracture(wave,world,v,i,layer,nx*out,nz*out,dx,dz,p.v,reduced)
        dirty = true
      }
    }
    if (v.lost !== previous) {
      if (!previous) stripSmoke(wave,v,nx,nz,dx,dz,reduced)
      // Adjacent sectors can shear in one frame. Emit once per cone.
      onBreak?.('stone', Math.hypot(Math.max(0, gap-depth), Math.max(0, ahead-depth)), side)
    }
  }
  return dirty
}

// Intersect the swept runner with each wedge of the same eleven-sided
// cone used by the pressure front. Removing a lower wedge also takes
// the unsupported rim. A high pass only clips the crown.
export function strikeVent(world,v,p,dx,dz,ds,reduced,kmh=speedKmh(p)) {
  const x=p.x-v.x,z=p.z-v.z,h=(p.y-v.y+6)/v.h
  if(v.lost===cleared || h>1 || h+1.65/v.h<foot || Math.hypot(x,z)>.68*v.w+ds+.3)return false
  const wave=world.pressure, before=v.lost
  for(let i=0;i<sides;i++){
    if((v.lost & (3<<(2*i)))===(3<<(2*i)))continue
    const angle=v.yaw+(i+.5)*step
    const s=Math.sin(angle), c=Math.cos(angle)
    const radial=x*s+z*c, across=x*c-z*s
    const dr=dx*s+dz*c, da=dx*c-dz*s
    const half=Math.tan(step/2)
    const reach=radius(Math.max(h,foot))*v.w*Math.cos(step/2)
    let start=0,end=ds
    for(const [gap,speed] of [[radial-reach,dr],[across-half*radial,da-half*dr],[-across-half*radial,-da-half*dr]]){
      if(speed<0)start=Math.max(start,(.3-gap)/speed)
      else if(speed>0)end=Math.min(end,(.3-gap)/speed)
      else if(gap>.3)end=-1
    }
    if(start>end)continue
    const sign=Math.sign(s*(-dz)+c*dx)||1
    const limit=.59+.08*clamp((across+da*start)/(reach*half),-1,1)
    for(let layer=1;layer>=(h>limit?1:0);layer--){
      const bit=1<<(2*i+layer)
      if(v.lost&bit)continue
      if (kmh < directSpeed.vent) return start > 0 ? 'blocked' : false
      fracture(wave,world,v,i,layer,-dz*sign,dx*sign,dx,dz,p.v,reduced)
    }
  }
  if(v.lost===before)return false
  if(!before)stripSmoke(wave,v,-dz,dx,dx,dz,reduced)
  world.dirty=true
  return true
}

export function blastVent(wave, world, v, stage, nx, nz, dx, dz, speed, reduced) {
  const previous = v.lost
  if (previous === cleared) return false
  for (let i = 0; i < sides; i++) {
    const a = v.yaw + (i+.5)*step
    // At the edge only the rim facing the source shears away.
    if (stage < 3 && Math.sin(a)*nx + Math.cos(a)*nz > 0) continue
    for (let layer = 1; layer >= (stage === 1 ? 1 : 0); layer--) {
      const bit = 1 << (2*i + layer)
      if (v.lost & bit) continue
      fracture(wave, world, v, i, layer, nx, nz, dx, dz, speed, reduced)
    }
  }
  if (!previous) stripSmoke(wave, v, nx, nz, dx, dz, reduced)
  return previous !== v.lost
}
