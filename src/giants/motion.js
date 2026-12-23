import { Vector3, Matrix4, Euler, Ray, Box3 } from 'three'
import { giantLimits, speedKmh } from '../impact-speed.js'
import { clamp, random, MACH_KMH } from '../rules.js'
import { shoreDistance } from '../terrain.js'
import { feedbackAt } from '../surface.js'
import { impactSplash } from '../sea-reptile.js'
import { giantGeometry } from './index.js'
import { frame } from './shape.js'

const tau=Math.PI*2
export function giantPose(o,time,reduced=false) {
  const {model,size,yaw,flight:f}=o
  const t=time+o.phase
  const u=f?clamp((time-f.start)/f.duration):0
  const lift=Math.sin(u*Math.PI)*(f?.amplitude??1), side=f?.side??1
  const a={u,brace:0,flight:f,reduced,side,lift:lift*(reduced?.26:1),swing:side*lift*(reduced?.24:1),
    turn:f?.spin?side*tau*u*u*(3-2*u):0}
  if (!f && o.sway) {
    const elapsed=Math.max(0,time-o.sway.start)
    const strength=o.sway.strength??1
    a.brace=strength*(reduced?.3:1)*Math.min(1,elapsed*6)*clamp((1.3-elapsed)/1.1)**2
    a.swing=strength*o.sway.side*Math.sin(elapsed*7)*Math.exp(-elapsed*2.5)*(reduced?.12:.42)
  }
  const pose=model.pose(o,t,a)
  const travel=(pose.travel??0)*size
  const x=o.x-Math.sin(yaw)*travel, z=o.z-Math.cos(yaw)*travel
  const y=o.y+((pose.heave??0)+model.center)*size
  const m=frame(x,y,z,yaw+(pose.yaw??0),pose.pitch,pose.roll,size)
  if(f) {
    const v=u*(1.4-.4*u)
    m.setPosition(f.x+f.dx*v,f.y+(y-f.y)*u+20*f.duration**2*u*(1-u),f.z+f.dz*v)
  }
  return {m,t,a}
}

export function drawGiant(b,o,time,reduced) {
  const {m,t,a}=giantPose(o,time,reduced)
  b.transform=m
  o.model.draw(b,o,t,a)
  b.transform=null
}

// Use the same joint transforms as the draw pass. Only query pieces inside
// the broad phase. Custom meshes supply their own tighter bounds.
const angles=new Euler(), piece=new Matrix4(), localRay=new Ray(), hit=new Vector3()
const box=new Box3(), extent=new Vector3(), padding=new Vector3()
const runnerRay=new Ray()
function touches(length, allowInside) {
  box.expandByVector(padding)
  if (box.containsPoint(localRay.origin)) return allowInside
  return (localRay.intersectBox(box,hit) && hit.distanceToSquared(localRay.origin)<=length*length)
}
function tester(ray,length,allowInside) {
  return {
    contact:false, collision:true,
    put(type,x,y,z,w,h,d,color,ry=0,rx=0,rz=0) {
      if(this.contact) return
      piece.makeRotationFromEuler(angles.set(rx,ry,rz,'YXZ')).setPosition(x,y,z).premultiply(this.transform)
      const scale=piece.getMaxScaleOnAxis()
      localRay.copy(ray).applyMatrix4(piece.invert())
      // Expand along world up transformed into the local frame, so that
      // ankles and head can make contact with tilted or rotating parts.
      const m=piece.elements
      padding.set(Math.abs(m[4]),Math.abs(m[5]),Math.abs(m[6])).multiplyScalar(.54).addScalar(.32/scale)
      extent.set(w,h,d)
      const shape=giantGeometry[type]
      if(!shape) {
        box.setFromCenterAndSize(hit.setScalar(0),extent)
        this.contact=touches(length/scale,allowInside)
        return
      }
      if(!shape.boundingBox) shape.computeBoundingBox()
      for(const bounds of shape.userData.sections??[shape.boundingBox]) {
        box.min.copy(bounds.min).multiply(extent)
        box.max.copy(bounds.max).multiply(extent)
        if(touches(length/scale,allowInside)) {
          this.contact=true
          break
        }
      }
    },
  }
}

function scatter(world,o,f,x,z,land) {
  const wave=world.pressure, surface=feedbackAt(world.at(x,z),x,z,o.tile.age)
  if(!surface) return
  const power=(land?1:.62)*o.size*(o.model.mass??1)*(f.reduced?.48:1)
  if(surface.liquid) {
    // The pressure front displaces water to either side of its travel.
    // Keep direct strikes and the heavier re-entry splash hull-relative.
    const rising=o.model.water && !land && !f.direct
    const angle=rising?Math.atan2(f.dirX,f.dirZ):o.yaw
    impactSplash(wave,world,x,z,angle,land?'side':'wake',rising?power*.62:power,f.reduced,random(x,z))
  } else wave.impacts.dust.burst(x,world.height(x,z),z,-f.dirZ*f.side,f.dirX*f.side,
    f.dirX,f.dirZ,land?0:14,surface,power,f.reduced,'impact')
}

export function launchGiant(world,o,p,dx,dz,direct,reduced,mach) {
  const time=world.pressure.time, {m}=giantPose(o,time,reduced), pos=new Vector3().setFromMatrixPosition(m)
  const crossing=(pos.z-p.z)*dx-(pos.x-p.x)*dz
  const side=Math.sign(crossing)||1
  const limits=giantLimits(o)
  const gate=direct ? limits.hit : limits.lift
  // Just above the cutoff, a heavy body barely clears the ground.
  // Established collapse animations need their full travel to settle.
  const rise=limits.spin>limits.lift && o.type!=='train' ?
    .23+.77*clamp((mach-gate)/(limits.spin-gate)) : 1
  const strength=clamp(p.v/83,.12,1)*(reduced?.4:1)
  const force=strength*Math.sqrt(rise)
  const height=(direct?14:19)*strength*rise*(o.model.lift??1)

  const offset=Math.abs(crossing)
  const breach=!p.radial && o.model.water && !direct && offset<10 && mach>=3.3
  const carry=(direct?32:breach?28:18)*force
  const lateral=p.radial?0:breach?-offset*side*force:(direct?7:23)*force*side
  const f=o.flight={start:time,direct,side,reduced,dirX:dx,dirZ:dz,height,amplitude:Math.sqrt(rise),
    spin:!reduced && mach>=(limits.spin??Infinity)*(1-Number.EPSILON),
    x:pos.x,y:pos.y,z:pos.z,dx:dx*carry-dz*lateral,dz:dz*carry+dx*lateral}
  o.sway=null
  o.model.launch?.(world.pressure,o,f,m,p)
  world.pressure.record?.(o)
  scatter(world,o,f,pos.x,pos.z,false)
  // Preserve shore clearance on re-entry, even across a tile seam.
  let k=1
  while(k>0) {
    const x=pos.x+k*f.dx,z=pos.z+k*f.dz,tile=world.at(x,z)
    if(tile && (o.model.water ? shoreDistance(tile.grid,x,z)>o.radius*.62 :
      shoreDistance(tile.grid,x,z)<-o.radius*.32)) break
    k-=.125
  }
  f.dx*=k
  f.dz*=k
  o.x=pos.x+f.dx
  o.z=pos.z+f.dz
  o.y=world.height(o.x,o.z)
  // Gravity is 40 units/s². A falling meteor can be intercepted high above
  // its landing point, so descent and ascent need different durations.
  const delta=pos.y-o.y-o.model.center*o.size
  f.duration=(Math.sqrt(height)+Math.sqrt(Math.max(0,height+delta)))/Math.sqrt(20)
}

export function strikeGiants(world,p,dx,dz,length,reduced,onStrike,kmh=speedKmh(p),onBlocked) {
  let struck=false
  const time=world.pressure.time
  for(const o of world.giants) {
    if(o.flight || o.rest>time) continue
    const reach=o.radius+length+9
    if((o.x-p.x)**2+(o.z-p.z)**2>reach*reach) continue
    runnerRay.origin.set(p.x,p.y+.86,p.z)
    runnerRay.direction.set(dx,0,dz)
    // A moving limb can overlap the runner between steps. Only block
    // entry into a new part, so the runner can still turn away.
    const limits = giantLimits(o)
    const strong = kmh >= limits.hit * MACH_KMH
    const b=tester(runnerRay,length,strong)
    drawGiant(b,o,time,reduced)
    if(!b.contact) continue
    if (!strong) {
      if (limits.react<=1.1 && !o.sway)
        o.sway={start:time,side:Math.sign((o.z-p.z)*dx-(o.x-p.x)*dz)||1,strength:.35}
      onBlocked?.(o,dx,dz)
      return 'blocked'
    }
    launchGiant(world,o,p,dx,dz,true,reduced,kmh/MACH_KMH)
    onStrike?.(o.type,p.v)
    struck=true
  }
  return struck
}

// Both a natural fall and a deflected flight can end in a landing. Ignore
// old landings when an encounter comes back into view after streaming out.
function reportLanding(o,p,dx,dz,late,onBreak) {
  if(!onBreak || late>=.25) return
  const x=o.x-p.x,z=o.z-p.z
  onBreak(o.type+'Land',Math.hypot(x,o.y-p.y,z),z*dx-x*dz)
}

export function passGiants(world,p,moved,reduced,mach,onBreak) {
  if(!world.giants?.length) return
  const time=world.pressure.time, dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw)
  for(const o of world.giants) {
    const f=o.flight
    if(f) {
      if(time>=f.start+f.duration) {
        scatter(world,o,f,o.x,o.z,true)
        reportLanding(o,p,dx,dz,time-f.start-f.duration,onBreak)
        o.model.land?.(o,f,world)
        o.flight=null
        if(o.model.topples) o.fallen=f.side
        o.rest=o.fallen?Infinity:time+1.6
        const travel=(o.model.pose(o,time+o.phase,{lift:0,brace:0,swing:0,turn:0,u:0}).travel??0)*o.size
        o.x+=Math.sin(o.yaw)*travel
        o.z+=Math.cos(o.yaw)*travel
      }
      continue
    }
    const landedAt=o.model.step?.(world,o,p,time,reduced)
    if(landedAt!==undefined) reportLanding(o,p,dx,dz,time-landedAt,onBreak)
    if(o.sway && time-o.sway.start>2) o.sway=null
    if(!moved || p.blocked || p.wall || o.rest>time) continue
    const limits=giantLimits(o)
    if(mach < (limits.react??limits.lift)*(1-Number.EPSILON)) continue
    if((o.x-p.x)**2+(o.z-p.z)**2>180**2) continue
    const {m}=giantPose(o,time,reduced), center=m.elements
    const x=center[12]-p.x,z=center[14]-p.z
    const along=x*dx+z*dz, lateral=Math.abs(z*dx-x*dz)
    const reach=mach>=10?32:mach>=3?21:10
    if(o.model.water && Math.abs(o.y-p.y)>8) continue
    const vertical=Math.abs(center[13]-p.y)
    // Allow the body to clear the sea before the runner reaches the spray.
    const lead=.64+(o.model.water && !reduced ? .2*clamp((mach-1)/2) : 0)
    if(along < -moved || along>Math.min(112,p.v*lead)+o.radius*.35 ||
      Math.hypot(Math.max(0,lateral-o.radius*.64),Math.max(0,vertical-o.radius))>reach) continue
    if(vertical>o.radius+7) continue
    if(mach < limits.lift*(1-Number.EPSILON)) {
      const side=Math.sign(z*dx-x*dz)||1
      if(!o.sway) o.sway={start:time,side}
      o.model.gust?.(world.pressure,o,{start:time,dx:dx*8-dz*side*12,dz:dz*8+dx*side*12,reduced},m,mach)
      continue
    }
    launchGiant(world,o,p,dx,dz,false,reduced,mach)
    // launchGiant() has moved o to its destination. Use the original centre.
    onBreak?.(o.type,Math.hypot(x,z),z*dx-x*dz)
  }
}
