import { Box3, Triangle, BufferGeometry, Euler, Float32BufferAttribute, Matrix4, Vector3 } from 'three'
import { elevation } from './terrain.js'
import { directKmh, sizeFactor } from './impact-speed.js'
import { clamp, hash, mix, MACH_KMH } from './rules.js'
import { smooth } from './motion.js'
import { animalScale, animalSound } from './wildlife.js'

// The shoulder and wrist share a chord. The outside panel sweeps back
// around the wrist independently of the shoulder's up/down stroke.
function membrane(outer) {
  const a=[0,0,outer ? -.32 : -.6], b=[0,0,outer ? 1.5 : 2.25]
  const c=[1,0,outer ? .23 : -.32], d=[1,0,outer ? .27 : 1.5]
  const e=[.48,.085,outer ? .55 : .73], trailing=[.48,-.09,outer ? 1.21 : 2.15]
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(
    [a,b,e, b,trailing,e, trailing,d,e, e,d,c, a,e,c].flat(),3))
  g.computeVertexNormals()
  return g
}
export const wingGeometry={wingArm:membrane(false),wingTip:membrane(true)}
const clearance=o=>5.5*Math.max(1,o.size)

export function makeFlock(tile) {
  tile.flock=[]
  tile.scenery=tile.landmarks.filter(part=>{
    if (part[0]!=='pterosaur') return true
    const [,x,y,z,base,,,color,heading]=part
    const size=base*animalScale(x,z)
    const seed=hash(x,z,139), phase=seed*2*Math.PI
    const dir=Math.cos(heading)>0 ? 1 : -1
    const low=tile.grid?.shore && tile.kind!=='ridge'
    const level=y-elevation(tile.land,x,z)
    tile.flock.push({type:'pterosaur',x,y,z,size,color,seed,dir,phase,beat:phase,time:0,
      cx:x,cz:z,level:low ? 8+seed*11 : Math.max(15,level-3), yaw:-dir*Math.PI/2,
      roll:0,pitch:0,fold:0,flail:0,glide:0,rest:0})
    return false
  })
}

// Cruise on broad ovals through the original flock's territory. Heading
// follows the tangent, so birds can turn without ever sliding backwards.
function cruise(o,world,dt) {
  o.time+=dt
  const a=o.phase+o.time*(.32+.12*o.seed), b=a*1.73+o.phase
  const x=o.cx+o.dir*30*Math.sin(a), z=o.cz+17*Math.cos(a)
  const floor=world.height(x,z)
  const y=floor+Math.max(clearance(o),o.level+4.4*Math.sin(b)+1.2*Math.sin(a))
  const yaw=Math.atan2(-o.dir*30*Math.cos(a),17*Math.sin(a))
  o.glide=smooth(-.38,.38,Math.sin(b-.6))
  o.beat+=dt*((4.8+o.seed*1.7)/Math.sqrt(o.size)+o.flail*5)
  o.x=x
  o.z=z
  o.y=y
  o.yaw=yaw
  o.pitch=.25*Math.cos(b)+.06*Math.sin(o.beat)
  o.roll=o.dir*(.14+.42*Math.sin(a)**4)
  o.fold=o.flail=0
}

export function blastFlyer(o,wave,p,dx,dz,mach,reduced,onSound) {
  if (!o.gust && o.rest<=0) strike(o,wave,p,dx,dz,mach,reduced,false,onSound)
}

function strike(o,wave,p,dx,dz,mach,reduced,direct,onSound) {
  const x=o.x-p.x,z=o.z-p.z
  const ahead=dx*x+dz*z, lateral=dx*z-dz*x
  const height=Math.abs(o.y-p.y), gap=Math.max(0,Math.abs(lateral)-7*o.size)
  const intensity=smooth(1,10,mach)+smooth(10,100,mach)
  const reach=mach<1 ? 5+9*smooth(0,.35,mach) : 23+intensity*13
  if (!p.radial && !direct && (ahead<0 || height>reach || gap>reach || Math.hypot(gap,height)>reach+5)) return
  if (!p.radial && !direct && ahead>Math.min(110,p.v*(mach<1 ? .72 : .89)+12)-gap*.35-o.seed*6) return
  const side=Math.sign(lateral)||1, fringe=clamp((height/reach-.56)*2.3)
  const force=(1-.73*fringe)*(reduced ? .28 : 1)
  const response=mach/Math.max(1,sizeFactor(o))
  const hard=response>=(direct ? .6 : 3) && force>.48
  const speed=direct ? 17*force : mach<1 ? 7 : (13+intensity*13)*force
  const carry=mach<1 ? 0 : Math.min(18,p.v*.16)
  const cross=ahead/(p.v-carry)
  const overhead=!p.radial && !direct && hard && response>=10 && wave.time>=wave.nextFlyover && height<30 &&
    cross>.4 && cross<1.22 && Math.abs(lateral)<Math.min(26,35*cross)
  if (overhead) wave.nextFlyover=wave.time+1.35
  const drift=overhead ? -lateral/cross : side*speed*(.73+o.seed*.54)
  const stall=!direct && hard && o.seed<.32 && !overhead
  const backward=hard && !stall && (o.seed>.75 || dx*Math.sin(o.yaw)-dz*Math.cos(o.yaw)>.8)
  const duration=hard ? 1.12+.46*intensity+.35*o.seed : .76
  const vy=overhead ? (p.y+12-o.y)/cross+9*cross :
    stall ? -8 : mach<1 ? 5 : (7+intensity*(7+7*o.seed))*force
  o.gust={direct,t:0,x:o.x,y:o.y,z:o.z,yaw:o.yaw,pitch:o.pitch,roll:o.roll,
    vx:p.radial ? dx*speed : dx*carry-dz*drift,vz:p.radial ? dz*speed : dz*carry+dx*drift,vy,side,force,hard,stall,backward,overhead,
    duration,turns:hard ? 1+Number(response>=10)+Number(response>=100) : 0,
    bank:direct ? 1.15*force : mach<1 ? .49 : 1.24*force,avoid:!direct && mach<1}
  if (!o.gust.avoid) wave.record?.(o)
  if (!o.gust.avoid) animalSound(o,p,direct ? 'pterosaurHit' : 'pterosaur',onSound,
    direct ? .85+.18*clamp(p.v/83) : .6+.4*force)
}

// An impulse never follows a steering player. Near the ground, flare the
// wings early, then bank back onto the moving flight path.
function gustPose(o,world,dt,p,onSound) {
  const f=o.gust, previous=f.t, t=f.t+=dt
  const u=clamp(t/f.duration)
  const recover=smooth(f.duration,f.duration+1.85,t)
  const fade=1-recover
  const travel=Math.min(t,f.duration)+.4*(1-Math.exp(-3*Math.max(0,t-f.duration)))
  o.x=mix(o.x,f.x+f.vx*travel,fade)
  o.z=mix(o.z,f.z+f.vz*travel,fade)
  const floor=world.height(o.x,o.z)
  const ballistic=f.y+travel*(f.vy-(f.hard ? 9 : 3.5)*travel)
  const min=floor+clearance(o)
  const y=min+.5*(ballistic-min+Math.hypot(ballistic-min,3))
  o.y=Math.max(min,mix(o.y,y,fade))
  const rise=smooth(0,.18,t), flare=smooth(.73,1,u)
  const push=rise*(1-smooth(.65,1.16,t/f.duration))
  const roll=f.side*f.turns*2*Math.PI*(u+.46*u*(1-u))
  // Unwrap the heading before blending through the +/- pi seam.
  const delta=o.yaw-(f.heading??f.yaw)
  f.heading=(f.heading??f.yaw)+Math.atan2(Math.sin(delta),Math.cos(delta))
  o.yaw=mix(f.yaw,f.heading,recover)+
    f.side*(f.avoid ? .9 : 1.3*f.force)*rise*fade
  o.pitch=mix(o.pitch,f.pitch,fade)+push*(f.stall ? -1.21 : .39*Math.sin(t*5)*f.force)+.48*flare*fade
  o.roll=mix(o.roll,f.roll,fade)+f.side*f.bank*push
  if (f.backward) o.pitch+=roll*f.side
  else o.roll+=roll
  o.fold=f.hard ? push*(f.stall ? 1.14 : .83+.31*Math.sin(t*7+o.phase)) : push*.2
  o.flail=rise*fade*(f.hard ? 1 : .6)
  // Cue the first recovery stroke, not the end of the return to cruise.
  if (previous<f.duration && t>=f.duration && t-f.duration<.25)
    animalSound(o,p,'pterosaurRecover',onSound,f.avoid ? .3 : f.hard ? .94 : .72)
  if (recover>=1) {
    o.gust=null
    o.rest=1.5
  }
}

export function updateFlocks(world,wave,p,dt,moved,reduced,mach,onSound) {
  const dx=Math.sin(p.yaw), dz=-Math.cos(p.yaw)
  for (const tile of world.tiles.values()) {
    if (!tile.flock) continue
    for (const o of tile.flock) {
      cruise(o,world,dt)
      o.rest-=dt
      if (moved && !p.blocked && !p.wall && !o.gust && o.rest<=0)
        strike(o,wave,p,dx,dz,mach,reduced,false,onSound)
      if (o.gust) gustPose(o,world,dt,p,onSound)
    }
  }
}

const root=new Matrix4(), arm=new Matrix4(), tip=new Matrix4(), angle=new Euler(), scale=new Vector3()
export function drawFlyer(b,o,near) {
  const {size,color,beat,flail}=o
  root.makeRotationFromEuler(angle.set(o.pitch,o.yaw,o.roll,'YXZ'))
  root.scale(scale.setScalar(size)).setPosition(o.x,o.y,o.z)
  b.transform=root
  b.put('haunch',0,0,0,1.27,1.27,4.35,color)
  b.put('limb',0,.32,-1.77,.84,1.97,.84,color,0,-1.17)
  b.put('stone',0,.73,-2.64,1.04,1.12,1.62,0xd87638)
  b.put('taper',0,.64,-4.05,.91,2.7,.64,0xf8c471,0,-1.64)
  b.put('taper',0,1.24,-1.86,.78,2.42,.84,0x92392e,0,1.06)
  for (const side of [-1,1]) {
    if (near) {
      b.put('stone',side*.43,.85,-2.9,.18,.21,.23,0x211c26)
      b.put('taper',side*.37,-.18,2.1,.38,1.78,.37,0x723e31,0,1.78,-side*.21)
    }
    const lag=side*(.08+flail*.91), t=beat+lag
    const sweep=clamp(o.fold+flail*.32*Math.sin(t*1.4),0,1.24)
    const lift=.14+(.52*(1-o.glide)+.09+flail*.36)*Math.sin(t)+
      flail*side*.32*Math.cos(beat*.7)
    arm.makeRotationFromEuler(angle.set(0,-side*sweep*.32,side*lift,'YXZ'))
    arm.setPosition(side*.34,.14,-.9).premultiply(root)
    b.transform=arm
    b.put('wingArm',0,0,0,side*3.67,1,1,color)
    // Keep both ends of the wrist seam fixed while the tip folds.
    const bend=-.21+.4*Math.sin(t-.98)*(1-o.glide+flail)
    const reach=4.88*Math.cos(bend)
    tip.set(side*reach*Math.cos(.23+sweep),0,0,side*3.67,
      4.88*Math.sin(bend),1,0,0, reach*Math.sin(.23+sweep),0,1,0, 0,0,0,1)
    b.transform=tip.premultiply(arm)
    b.put('wingTip',0,0,0,1,1,1,0xce693d)
    b.transform=root
  }
  b.transform=null
}

// Transform the rendered bones and membrane triangles into the running
// frame. This tests the full step, including folded tips and banked wings.
const volume=new Box3(), face=new Triangle(), view=new Matrix4(), local=new Matrix4()
const center=new Vector3(), bone=new Vector3(), rotation=new Euler()
export function flyerHit(o,p,dx,dz,ds){
  volume.min.set(-.3,0,-.3)
  volume.max.set(.3,1.7,ds+.3)
  view.set(dz,0,-dx,dx*p.z-dz*p.x, 0,1,0,-p.y, dx,0,dz,-dx*p.x-dz*p.z, 0,0,0,1)
  let hit=false
  drawFlyer({put(type,x,y,z,w,h,d,color,yaw=0,rx=0,rz=0){
    if(hit)return
    local.multiplyMatrices(view,this.transform)
    const geo=wingGeometry[type]
    if(geo){
      const data=geo.attributes.position
      for(let i=0;i<data.count;i+=3){
        for(const [j,v] of [face.a,face.b,face.c].entries()){
          v.fromBufferAttribute(data,i+j)
          v.x*=w
          v.applyMatrix4(local)
        }
        if(volume.intersectsTriangle(face)){hit=true;return}
      }
    }else{
      const body=type==='haunch'||type==='stone'
      const span=body?d:h,radius=w*.48
      rotation.set(rx,yaw,rz,'YXZ')
      for(let j=-3;j<=3;j++){
        const along=j*(span*.5-radius)/3
        center.set(x,y,z).add(bone.set(0,body?0:along,body?along:0).applyEuler(rotation)).applyMatrix4(local)
        if(volume.distanceToPoint(center)<=radius*o.size){hit=true;return}
      }
    }
  }},o,true)
  return hit
}

export function brushFlyers(world,p,dx,dz,ds,mach,reduced,onSound){
  for(const tile of world.tiles.values())for(const o of tile.flock??[]){
    const reach=10*o.size+2
    if(o.gust?.direct || Math.abs(o.y-p.y)>reach ||
       Math.abs(o.x-p.x)>reach+ds || Math.abs(o.z-p.z)>reach+ds)continue
    if(mach>=directKmh(o)/MACH_KMH && flyerHit(o,p,dx,dz,ds)) strike(o,world.pressure,p,dx,dz,mach,reduced,true,onSound)
  }
}
