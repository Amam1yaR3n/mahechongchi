import { Capture, accretion } from './black-hole.js'
import { approachPulsar } from './pulsar.js'
import { stellarSurface } from './binary-star.js'
import * as T from 'three'
import { clamp, mix, MAX_SPEED, LIGHT_KMH, SPACE, pace, random } from './rules.js'
import { ringSurface } from './ring-planet.js'
import { eclipseSurface, solarDepth } from './eclipse-planet.js'
import { EclipseSuns } from './eclipse-suns.js'
import { iceSurface, polarCurtains } from './ice-planet.js'
import { magmaSurface } from './magma-planet.js'
import { cloudVolume } from './cumulus.js'
import { PlanetEntry, atmosphere, extraDepth } from './planet-entry.js'
import { contact, PlanetImpact } from './planet-impact.js'
import { smooth } from './motion.js'

// Both axes are rates. Returning the drag to neutral holds the new heading.
export function steerFlight(p, input, dt, locked=false, director) {
  if (locked) {
    // Keep the pilot's approach angle, but discard all residual steering.
    p.running = true
    p.turn = p.climb = 0
    return
  }
  const response = 1-Math.exp(-8*dt)
  p.turn = mix(p.turn, p.running ? input.turn : 0, response)
  p.climb = mix(p.climb, p.running ? input.climb : 0, response)
  if (!p.running) return
  const precision = director ? director.guide(p,input,dt) : 1
  p.yaw += p.turn*1.52*dt*precision
  p.pitch = clamp(p.pitch+p.climb*1.16*dt*precision, -1.45, 1.45)
}

const forward = new T.Vector3(0,0,-1)
export const DAWN = 0, RINGS = 1, ECLIPSE = 2, BINARY = 3
export const COMET = 4, MAGMA = 5, AURORA = 6, PULSAR = 7
export const BLACK_HOLE = 8
const planetTypes = new Map([[PULSAR,'pulsar'],[BINARY,'binaryStars'],[RINGS,'ringPlanet'],[DAWN,'rockPlanet'],[MAGMA,'magmaPlanet'],[AURORA,'icePlanet'],[ECLIPSE,'eclipsePlanet']])
const types = [RINGS, DAWN, ECLIPSE, BINARY, COMET, MAGMA, AURORA, PULSAR, BLACK_HOLE]
export const unit = 680, depthScale = 20
const firstPass = 7.4

// Use every type once per round. Remember the last four across round
// boundaries so the last sight of one round cannot immediately return.
function* encounters(rng, opening) {
  const recent = []
  while (true) {
    const remaining = types.slice()
    while (remaining.length) {
      const choices = remaining.filter(type=>!recent.includes(type))
      const type = !recent.length ? RINGS : recent.length===1 ? opening :
        choices[Math.floor(rng()*choices.length)]
      remaining.splice(remaining.indexOf(type),1)
      recent.push(type)
      if (recent.length>4) recent.shift()
      yield type
    }
  }
}

// Ice, passing planets and the trail share one trajectory. The distant
// star field keeps its slower parallax while the foreground accelerates.
export class Observatory {
  constructor(grain, opening=DAWN) {
    this.opening = opening
    this.systems = Array.from({length:4}, () => new System(grain))
    this.entry = new PlanetEntry()
    this.capture = new Capture(grain)
    this.impacts = [new PlanetImpact(),new PlanetImpact(),new PlanetImpact()]
    this.position = new T.Vector3()
    this.eye = new T.Vector3()
    this.velocity = new T.Vector3()
    this.exposure = new T.Vector3()
    this.frame = new T.Matrix3()
    this.angles = new T.Euler(0,0,0,'YXZ')
    this.rotation = new T.Matrix4()
    this.heading = new T.Quaternion()
    this.aim = new T.Quaternion()
    this.chase = new T.Quaternion()
    this.bearing = new T.Vector3()
    this.pull = new T.Vector3()
    this.offset = new T.Vector3()
    this.swing = new T.Vector3()
    this.suns = new EclipseSuns(grain)
    this.sunView = new T.Vector3()
    this.pass = { sunView:this.sunView, range:0, span:1, width:1, direction:this.velocity }
    this.reset()
  }
  reset(seed = Math.floor(Math.random()*0x100000000)) {
    this.rng = random(seed,73)
    this.route = encounters(this.rng,this.opening===RINGS ? DAWN : Math.abs(this.opening))
    this.arc = random(seed,91)()*2*Math.PI
    this.lean = this.coast = 0
    this.rings = null
    this.chase.identity()
    this.shot = null
    this.capture.active = false
    this.pass.horizon = null
    this.suns.reset()
    this.orbitLength = 0
    this.controlsLocked = false
    this.pass.cinematic = false
    for (const hit of this.impacts) hit.time = -1
    this.position.set(0,0,0)
    this.offset.set(0,0,0)
    this.swing.set(0,0,0)
    this.eye.set(0,0,0)
    this.exposure.set(0,0,0)
    this.pass.eclipse=null
    this.pass.clouds = null
    this.pass.meteorOpacity = 1
    this.pass.heating = this.pass.descent = this.pass.distance = this.pass.speed = this.pass.intensity = 0
    this.time = this.serial = this.distance = this.next = 0
    this.incoming = null
    this.aimTarget = null
    this.readyTime = 0
    this.approachSeconds = 8
    this.active = false
    for (const system of this.systems) system.mesh.visible = system.live = false
  }
  // Work in the pilot's frame, independent of the chase camera's bank and
  // lag. A small drag towards a real surface arms the correction. Straight
  // flight through the rings, between two stars or past the disc stays free.
  guide(p,input,dt) {
    const system = this.incoming
    if (!system?.live || !this.active || system.index===COMET || this.shot || system.opacity<.5) return 1
    const force = Math.hypot(input.turn,input.climb)
    if (force>.58) {
      this.aimTarget=null
      return 1
    }
    const inverse=this.aim.copy(this.heading).invert()
    let target, x, y, gain=0
    for (const body of system.targets) {
      const local=this.bearing.subVectors(body.attractor,this.position).applyQuaternion(inverse)
      const ahead=-local.z, r=body.bodies[0].w
      if (ahead<=r) continue
      const gap=Math.hypot(local.x,local.y)
      const aimed=this.aimTarget===body
      // Give small cores an angular margin even when they are only a
      // few pixels wide. Keep a little hysteresis on the chosen twin.
      const margin=(.34+.065*ahead)*(aimed ? 1.45 : 1)
      const weight=(1-smooth(.72*r,r+margin,gap))*smooth(r,2.4*r,ahead)
      const closing=local.x*p.turn+local.y*p.climb>.004*gap
      const onCourse=gap<.9*r && force>.01
      if (weight<=gain || !(aimed || closing || onCourse)) continue
      target=body
      gain=weight
      x=local.x/ahead
      y=local.y/ahead
    }
    this.aimTarget=target
    if (!target) return 1
    const assist=gain*(1-smooth(.16,.58,force))
    const correction=assist*Math.min(1-Math.exp(-3.6*dt),.24*dt/Math.max(.001,Math.hypot(x,y)))
    p.yaw+=x*correction/Math.max(.25,Math.cos(p.pitch))
    p.pitch+=y*correction
    return 1-.82*assist
  }
  schedule(dt,speed,steering) {
    // Give the pilot a beat to choose a heading after the camera returns.
    // Stopping or spending ten seconds inside a spiral can't use it up.
    if (this.controlsLocked || this.shot || this.capture.active) {
      this.readyTime=-1.2
      return
    }
    if (!dt || this.distance<this.next || this.suns.crossing) return
    this.readyTime+=dt
    if (this.readyTime<0 || (this.serial && steering>.12 && this.readyTime<1.5)) return
    const slot=this.systems.find(s=>!s.live)
    if (!slot) return
    // Reserve time at cruising speed and leave room at the near end for
    // the dive. Keep the introductory belt on its original flight path.
    const range=this.serial ? Math.max(firstPass,2.4+speed*this.approachSeconds) : firstPass
    slot.place(this,this.serial++,range)
    if (slot.eclipse) this.suns.track(slot)
    this.next=this.distance+range
    this.incoming=slot
    this.aimTarget=null
    this.readyTime=0
    if (this.serial>1) this.approachSeconds=7.8+1.8*this.rng()
  }
  // Bend the route towards nearby bodies. The guide heading stays under
  // player control. A smooth displacement returns to zero after the pass.
  advance(ds, blend) {
    const { velocity, position, pull, offset, bearing, heading } = this
    pull.set(0,0,0)
    for (const system of this.systems) {
      if (!system.live) continue
      bearing.copy(system.attractor).sub(position).add(offset)
      const along = bearing.dot(velocity)
      bearing.addScaledVector(velocity,-along)
      const gap = bearing.length()
      const weight = (1-smooth(0,4.6,Math.abs(along))) * (1-smooth(2.1,4,gap))
      pull.addScaledVector(bearing, weight*blend/Math.max(1,gap))
    }
    // Lag the camera's shoulder behind the passage. Work in the local
    // frame so an orbit or a dive has the same response as level flight.
    bearing.copy(pull).applyQuaternion(this.aim.copy(heading).invert())
    this.swing.lerp(bearing,1-Math.exp(-ds*2.3))
    if (!ds) return
    pull.multiplyScalar(.25).sub(offset).multiplyScalar(1-Math.exp(-ds*3))
    offset.add(pull)
    velocity.multiplyScalar(ds).add(pull).normalize()
  }
  // Retain wrecks independently of the four encounter slots. Only the
  // nearest intersection along this frame's swept path can stop the frame.
  collide(ds,speed,dt) {
    this.pass.cinematic = false
    this.pass.approach = 0
    for (const hit of this.impacts) {
      if (hit.time<0) continue
      hit.time += dt
      if (this.shot===hit && hit.time>hit.end) this.shot=null
    }
    const capture = this.capture
    if (capture.active) {
      const travel = capture.move(this,ds,dt)
      if (capture.active) return travel
    }
    const shot = this.shot
    if (shot) ds = shot.travel(ds,dt)
    if (ds<=0) return 0
    let nearest = Infinity, rock
    for (const s of this.systems) {
      if (!s.live || !s.fracturable) continue
      for (const body of s.targets) {
        const delta = this.bearing.subVectors(this.position,body.attractor)
        const d = contact(delta,this.velocity,ds+.6*speed,body.bodies[0].w)
        if (d<nearest) { nearest=d; rock=body }
      }
    }
    // The orbital slot can be reused while a scarred planet is still
    // visible. A later head-on pass through that scar must still work.
    let hit, reverse=false
    for (const previous of this.impacts) {
      if (!previous.graze || previous.time<1.4) continue
      const delta = this.bearing.subVectors(this.position,previous.center)
      const d = contact(delta,this.velocity,ds+.6*speed,previous.radius)
      if (d<nearest) { nearest=d; hit=previous; reverse=false }
      if(previous.binary) {
        const pair=previous.pair
        const other=contact(delta.subVectors(this.position,pair.other),this.velocity,ds+.6*speed,pair.otherRadius)
        if(other<nearest) { nearest=other; hit=previous; reverse=true }
      }
    }
    // The luminous disc is traversable. Begin the spiral at its outer
    // lanes only when the current bearing intersects the central shadow.
    if (!shot) for (const s of this.systems) {
      if (!s.live || s.index!==BLACK_HOLE) continue
      const delta = this.bearing.subVectors(this.position,s.attractor)
      const r = s.bodies[0].w
      if (contact(delta,this.velocity,Infinity,r)===Infinity) continue
      const rim = this.reduced ? r : 4.25*r
      const d = delta.lengthSq()<rim*rim ? 0 : contact(delta,this.velocity,ds,rim)
      if (d<nearest) { nearest=d; rock=s; hit=null }
    }
    if (rock?.index===BLACK_HOLE && !hit) {
      capture.begin(rock,this.bearing.copy(this.position).addScaledVector(this.velocity,nearest),this)
      rock.live = rock.mesh.visible = false
      this.onImpact?.(capture)
      if (!capture.active) this.onBurst?.(capture)
      return capture.active ? nearest : ds
    }
    if (!rock && !hit) return ds
    this.pass.approach = this.reduced ? 0 : 1-smooth(0,.6,nearest/speed)
    if (nearest>ds) return ds
    if (!hit) {
      hit = this.impacts.find(h=>h.time<0) || this.impacts.reduce((a,b)=>a.time>b.time?a:b)
      const system=rock.system ?? rock
      hit.type = planetTypes.get(system.index)
      if(rock.binary) hit.pair.capture(rock)
      hit.variation = system.variation
      hit.ringSide = Math.sign(rock.bodies[0].x) || 1
      hit.clock = system.clock
      hit.center.copy(rock.attractor)
      hit.local.copy(system.inverse)
      hit.radius = rock.bodies[0].w
      system.live = system.mesh.visible = false
    }
    if(reverse) {
      const pair=hit.pair
      this.bearing.copy(hit.center)
      hit.center.copy(pair.other)
      pair.other.copy(this.bearing)
      const r=hit.radius
      hit.radius=pair.otherRadius
      pair.otherRadius=r
      pair.cold=!pair.cold
      pair.align(hit.center,hit.radius)
    }
    hit.strike(this.bearing.copy(this.position).addScaledVector(this.velocity,nearest),
      this.velocity,speed,this.heading,this.reduced,this.entry.amount)
    this.shot = hit
    this.onImpact?.(hit)
    return nearest
  }
  place(camera, hero, p, m, moved, reduced, elapsed = moved / Math.max(1,p.v)) {
    this.reduced = reduced
    const blend = m.fusion
    const portrait = clamp((1.25-camera.aspect)/.8)
    const side = 1-.56*portrait
    const turn = p.turn || 0, climb = p.climb || 0
    this.heading.setFromEuler(this.angles.set(p.pitch || 0,-p.yaw,0))
    this.velocity.copy(forward).applyQuaternion(this.heading)
    // The opening pull uses real time. After that the same speedometer
    // reading drives the same lens in normal and accelerated games. Each
    // doubling adds perspective without a hard top speed or a fisheye cut.
    const rush = reduced ? 0 : smooth(3.2,7.8,m.spaceTime)
    const c = pace(p.game ?? SPACE,7).kmh/LIGHT_KMH
    const doublings = Math.max(0,Math.log2(c/100))
    const intensity = reduced ? 0 : doublings/(4+doublings)
    const power = intensity*blend
    this.pass.intensity = power
    const boost = 1.45*Math.min(1,2*MAX_SPEED/p.v)+.68*intensity*intensity
    const gain = reduced ? .42 : 1 + rush*boost
    let ds = moved/unit * gain
    const speed = p.v/unit * gain
    // Several planets can occupy live slots at once, even after a flyby.
    // Compare altitudes in radii, ignoring planets behind the pilot.
    let rock, nearest = Infinity
    for (const s of this.systems) {
      if (!s.live || !s.fracturable) continue
      for (const body of s.targets) {
        const toward = this.bearing.subVectors(body.attractor,this.position)
        const gap = toward.lengthSq()/body.bodies[0].w**2
        if (gap<nearest && toward.dot(this.velocity)>0) { rock=body; nearest=gap }
      }
    }
    if (this.capture.active) rock=undefined
    const scale = this.entry.scale(this,rock,speed,blend)
    ds *= scale
    if (!this.capture.active) this.advance(ds, reduced ? 0 : blend)
    ds = this.collide(ds,speed,elapsed)
    // Integrate the shutter in seconds, independently of display refresh.
    const shutter = speed*(.018+.052*power*power)
    this.exposure.copy(this.velocity).multiplyScalar(moved && !reduced ? blend*shutter/(1+shutter/.43) : 0)
    this.position.addScaledVector(this.velocity,ds)
    const hit = this.shot
    if (hit) {
      if (ds>0) hit.step(this.position)
      if (!hit.graze && !hit.burstPlayed && hit.time>=hit.burst) {
        hit.burstPlayed = true
        this.onBurst?.(hit)
      }
    }
    const capture = this.capture
    if (capture.active && !capture.burstPlayed && capture.time>=capture.burst) {
      capture.burstPlayed=true
      this.onBurst?.(capture)
    }
    // Count the curved path for the ribbon, but only forward progress
    // for the encounter scheduler and the age of neighbouring systems.
    if (capture.active && capture.time>0 && capture.time<=capture.burst) this.orbitLength+=ds
    else this.distance+=ds
    this.time = m.spaceTime
    const boom = p.v*(.21+.045*rush+.08*power)
    const range = mix(Math.min(12,m.range ?? 12),560*Math.tanh(boom/560),blend)
    // Like the terrestrial lens, leave room to read the inside of a turn.
    const wide = rush*10.5 + 32*intensity*(1-.32*(m.tight ?? 0))
    camera.fov = mix(m.fov ?? 82,(reduced ? 72 : 82+wide) + (10-.4*wide)*portrait,blend)
    // Outside a close pass the camera can coast past the flight line.
    // Give the boom and the aim different response times so steering
    // leads the frame. Keep the original close follow through the rings.
    const dt = moved / Math.max(1,p.v)
    const swingX = reduced ? 0 : blend*this.swing.x, swingY = reduced ? 0 : blend*this.swing.y
    const weight = Math.hypot(swingX,swingY)
    let room = 1
    for (const system of this.systems) {
      if (system.live && system.index===RINGS) {
        room = Math.min(room,smooth(2.15,4.9,this.position.distanceTo(system.origin)))
      }
    }
    // Let the camera slide out slowly after a flyby. Short gaps at high
    // speed should not send the boom swinging from side to side.
    this.coast = mix(this.coast,room*(1-.8*clamp(weight)),1-Math.exp(-dt*2.6))
    this.lean = mix(this.lean,turn,1-Math.exp(-dt*8))
    const open = reduced ? 0 : blend*room*this.coast
    const steer = mix(turn,this.lean,open)
    const response = mix(6.4,2.85+1.05*portrait,open)
    if (!this.active || reduced) this.chase.copy(this.heading)
    else this.chase.slerp(this.heading,1-blend*Math.exp(-dt*response))
    this.active = blend > 0
    // A broad arc in the horizontal plane gives even a straight flight
    // parallax and changing distance. Limit its rate at extreme speeds.
    this.arc += ds/(1.15+.55*speed)
    const angle = this.arc+.38*Math.sin(this.arc*.71)
    const sweep = open*Math.sin(angle)*(1-.75*this.lean**2)
    const retreat = open*(.5+.5*Math.cos(angle))*(1-.7*clamp(weight))
    const depth = range*(1+.29*weight+.43*retreat)
    const radius = range*Math.tan(camera.fov*Math.PI/360)
    const height = radius*(.36-.11*power-.13*weight+.085*swingY-.075*retreat)
    const bank = reduced ? 0 : -.23*steer*blend-.09*swingX
    const lateral = side*radius*((.035-.09*open*side)*steer-.34*swingX+.31*sweep)
    camera.position.set(lateral,mix(1.22,height,blend),depth)
      .applyQuaternion(this.aim.copy(this.heading).slerp(this.chase,.45-(.29-.26*portrait)*open)).add(hero)
    this.aim.setFromEuler(this.angles.set(
      mix(-.038,0,blend)-climb*.04,
      side*.07*steer,
      bank))
    camera.quaternion.copy(this.chase).multiply(this.aim)
    this.pass.range = range
    this.pass.distance = (this.distance+this.orbitLength)*unit
    this.pass.speed = speed*unit*scale
    this.pass.span = range*(.83+.12*power)
    this.pass.width = radius*mix(.105,.082-.014*power,blend)
    if (hit && !reduced) {
      // A second atmosphere may already surround the chase camera. Blend
      // into its dive over the return shot rather than switching in one tick.
      const hold=hit.descent*(1-smooth(.04,.22,hit.time-hit.delay))*blend
      this.entry.amount=mix(hold,this.entry.amount,smooth(-1.12,0,hit.time-hit.end))
    }
    this.pass.meteorOpacity = hit?.delay && !reduced
      ? 1-smooth(.01,.16,hit.time)+smooth(-.025,.052,hit.time-hit.exitTime) : 1
    this.pass.clouds = !rock?.binary && !rock?.pulsar && rock?.live && this.entry.amount>.9 ? rock : null
    this.entry.frame(camera,hero,this,rock,unit,dt)
    if (this.shot && blend>0) this.shot.direct(camera,hero,this,unit,blend)
    this.pass.horizon=capture.active ? capture : null
    if (capture.active) capture.direct(camera,hero,this,unit)
    // An orbital flyby can fill the view without crossing the atmosphere.
    // Hand off only on an inbound path through the cloud shell. Keep it
    // through contact and the camera's return, including a grazing shot.
    const diving = this.controlsLocked
      ? rock?.live && this.entry.amount>0
      : rock?.live && this.entry.amount>.9 && this.entersAtmosphere(rock)
    this.controlsLocked = this.pass.cinematic || (moved>0 && !!diving)
    camera.userData.vista = this.pass
    this.frame.setFromMatrix4(this.rotation.makeRotationFromQuaternion(camera.quaternion))
    this.eye.subVectors(camera.position,hero).multiplyScalar(1/unit).add(this.position)

    this.pass.eclipse=null
    if(hit?.type==='eclipsePlanet' && !hit.graze && !reduced && hit.time>=hit.delay) {
      const star=this.sunView.copy(hit.center).addScaledVector(hit.solarAxis,-solarDepth*hit.radius)
        .sub(this.eye).multiplyScalar(1/hit.radius).applyQuaternion(this.aim.copy(camera.quaternion).invert())
      if(star.z< -1 && hit.time<hit.burst+.94) this.pass.eclipse=hit
    }

    this.schedule(dt,reduced ? speed : p.v/unit*(1+boost),Math.hypot(turn,climb))
    this.rings = null
    for (const system of this.systems) {
      if (!system.live) continue
      system.update(this)
      if (system.index===RINGS && system.mesh.visible &&
          (!this.rings || system.eye.lengthSq()<this.rings.eye.lengthSq())) this.rings = system
    }
    this.suns.update(this)
  }
  entersAtmosphere(rock) {
    const relative=this.bearing.subVectors(this.position,rock.attractor)
    const top=rock.bodies[0].w*1.288
    return relative.lengthSq()<=top*top || contact(relative,this.velocity,Infinity,top)<Infinity
  }
}

class System {
  constructor(grain) {
    this.frame = new T.Matrix3()
    this.inverse = new T.Matrix3()
    this.basis = new T.Matrix4()
    this.origin = new T.Vector3()
    this.attractor = new T.Vector3()
    this.meteor = new T.Vector3()
    this.trailAxis = new T.Vector3()
    this.eye = new T.Vector3()
    this.center = new T.Vector3()
    this.bodies = Array.from({length:2}, () => new T.Vector4())
    // Keep gravity at the barycentre, but sweep against the two visible photospheres.
    this.single=[this]
    this.stars=this.bodies.map((sphere,i)=>({
      binary:true, cold:i===1, system:this, bodies:[sphere], attractor:new T.Vector3(),
      get live(){ return this.system.live },
    }))
    this.mesh = vistas(this,grain)
    this.aurora = polarCurtains(grain,depthScale)
    this.mesh.add(this.aurora)
  }
  get targets() { return this.index===BINARY ? this.stars : this.single }
  get pulsar() { return this.index===PULSAR }
  get ringed() { return this.index===RINGS }
  get volcanic() { return this.index===MAGMA }
  get eclipse() { return this.index===ECLIPSE }
  get icy() { return this.index===AURORA }
  get fracturable() { return planetTypes.has(this.index) }
  place(rig, serial, range=13.5) {
    this.live = true
    this.start = rig.distance
    this.index = rig.route.next().value
    this.inverse.setFromMatrix4(this.basis.makeRotationFromQuaternion(rig.heading)).transpose()
    if (serial) {
      const tilt = (rig.rng()-.5)*(this.index===RINGS ? 1.65 : .82)
      this.inverse.premultiply(this.frame.setFromMatrix4(this.basis.makeRotationZ(tilt)))
    }
    this.range = range
    // The last flyby's gravity offset decays. Seed along the resting course.
    this.origin.copy(forward).applyQuaternion(rig.heading).multiplyScalar(this.range).add(rig.position).sub(rig.offset)
    const [a,b] = this.bodies
    const side = serial && rig.rng()<.5 ? -1 : 1
    this.variation = serial ? rig.rng() : 0
    this.birth = rig.time
    this.clock=0
    b.set(0,0,0,0)
    switch(this.index) {
      case DAWN:
        // A first uninterrupted flight intersects the rocky planet.
        a.set(serial===1 ? -.13 : -.71,serial===1 ? -.23 : -1.91,0,1.57)
        break
      case RINGS:
        // The preview aims at the globe. Ordinary straight flight threads the rings.
        if (!serial && rig.opening===RINGS) a.set(.54,-.21,0,1.02)
        else a.set(1.68*side,-.13,0,1.02)
        break
      case ECLIPSE:
        if (serial<types.length) a.set(-.68,.16,0,1.04)
        else a.set(-1.34,.58,0,1.04)
        break
      case BINARY:
        this.preview=serial===1 && Math.abs(rig.opening)===BINARY
        this.phase=.68+.38*this.variation
        if(this.preview){
          // Offset the preview flight to either star; keep the space between them clear in play.
          const cold=rig.opening<0
          this.center.set(cold ? -1.43 : 1.24,cold ? .19 : -.16,0)
          this.origin.add(this.center.applyMatrix3(this.frame.copy(this.inverse).transpose()))
        }
        break
      case COMET:
        a.set(-.86,.21,0,.077)
        break
      case MAGMA:
        // The first lava world is reachable on a straight run. Later
        // encounters keep the offset approach for deliberate turns.
        if (serial<types.length) a.set(.11,-.12,0,1.08)
        else a.set(1.21,.69,0,1.08)
        break
      case AURORA:
        if (serial<types.length) a.set(-.16,-.23,0,1.27)
        else a.set(-.84,-1.32,0,1.27)
        break
      case PULSAR:
        // Only the compact star is solid. The lobes stay traversable.
        if(serial===1 && rig.opening===PULSAR) a.set(-.068,.016,0,.15)
        else a.set(-1.12,.33,0,.15)
        break
      case BLACK_HOLE:
        if(serial===1 && rig.opening===BLACK_HOLE) a.set(-.24,.07,0,.51)
        else a.set(-1.31,.29,0,.51)
        break
    }
    // Preserve the system's bearing as its angular size changes. The
    // binary has a stationary barycentre rather than a fixed primary.
    if (this.index===BINARY) this.center.set(-.28,0,0)
    else this.center.set(a.x,a.y,a.z)
    this.attractor.copy(this.center).applyMatrix3(this.frame.copy(this.inverse).transpose()).add(this.origin)
  }
  update(rig) {
    const previous=this.clock ?? 0
    this.clock = rig.reduced ? 0 : rig.time-this.birth
    if (this.index===BINARY) {
      // Opposite sides of a common, slightly inclined orbital plane.
      // Ease the orbital clock into the local timescale of the dive.
      // This prevents the target from slipping under a locked camera.
      const span=rig.position.distanceTo(this.origin)
      if(this.preview) this.phase=.13+(rig.reduced ? 0 : .72*smooth(4,13.5,span))
      else this.phase-=.22*Math.max(0,this.clock-previous)*smooth(2.85,5.55,span)
      const phase=this.phase
      const x = Math.cos(phase), y = Math.sin(phase)
      this.bodies[0].set(-.28-.96*x,.82*y,.46*y,.66)
      this.bodies[1].set(-.28+1.49*x,-1.27*y,-.71*y,.34)
      this.frame.copy(this.inverse).transpose()
      for (const star of this.stars)
        star.attractor.copy(star.bodies[0]).applyMatrix3(this.frame).add(this.origin)
    }
    this.eye.subVectors(rig.eye,this.origin).applyMatrix3(this.inverse)
    if (this.fracturable) {
      this.meteor.subVectors(rig.position,this.origin).applyMatrix3(this.inverse)
      this.trailAxis.copy(rig.velocity).negate().applyMatrix3(this.inverse)
      this.mesh.material.uniforms.heating.value=rig.pass.clouds===this ? rig.pass.heating : 0
    }
    this.frame.multiplyMatrices(this.inverse,rig.frame)
    const dist = this.eye.length()
    const age = rig.distance-this.start
    const lifetime = this.range+12
    const retreat = rig.position.distanceTo(this.origin)-this.range
    if (age>=lifetime || retreat>2) {
      this.live = this.mesh.visible = false
      return
    }
    this.eye.sub(this.center).multiplyScalar(1+extraDepth(dist,this.range)).add(this.center)
    const main = this.bodies[0]
    const gap = Math.hypot(main.x-this.eye.x,main.y-this.eye.y,main.z-this.eye.z)
    const near = this.fracturable ? 1 : smooth(.98,1.13,gap/main.w)*smooth(.23,.53,gap)
    const away = this.index===RINGS ? 3.7 : 1.9
    const behind = (main.x-this.eye.x)*this.frame.elements[6]+
      (main.y-this.eye.y)*this.frame.elements[7]+(main.z-this.eye.z)*this.frame.elements[8]
    const reveal=smooth(0,.09,age/this.range)
    this.opacity = near*reveal*(1-smooth(0,2,retreat))*(1-smooth(lifetime-4,lifetime,age))*
      (1-smooth(away*.4,away,behind))
    this.mesh.visible = this.live && this.opacity>.001
    this.mesh.renderOrder = 1+1/(1+gap)
    this.aurora.visible=this.icy && this.mesh.visible
    if(this.icy) this.aurora.approach(this)
  }
}
// The rays share the camera's lens and rotation with the projected runner.
// Intersections in the local frame supply the parallax and mutual shadows.
function vistas(rig, grain) {
  const mesh = new T.Mesh(new T.PlaneGeometry(2,2), new T.ShaderMaterial({
    uniforms: {
      vapor:{value:cloudVolume()}, trailAxis:{value:rig.trailAxis}, heating:{value:0},
      grain: {value:grain}, orientation:{value:rig.frame}, eye:{value:rig.eye}, clock:{value:0},
      meteor:{value:rig.meteor}, bodies:{value:rig.bodies}, shot:{value:0}, variation:{value:0}, opacity:{value:0},
    },
    depthTest:false, depthWrite:false, transparent:true, premultipliedAlpha:true,
    vertexShader:`
      varying vec3 ray;
      uniform mat3 orientation;
      uniform vec3 eye;
      void main(){
        vec2 lens=vec2(projectionMatrix[0].x,projectionMatrix[1].y);
        vec2 pos=position.xy;
        // Distant systems cover only a few pixels. Bound their draw to a
        // projected box containing the longest plume and the outer rings.
        vec3 c=-eye*orientation;
        if(c.z < -9.){
          vec2 mid=c.xy/-c.z;
          vec2 halfSize=7.*(1.+abs(mid))/(-c.z-7.);
          pos=clamp((mid+pos*halfSize)*lens,-1.,1.);
        }
        ray=orientation*vec3(pos/lens,-1.);
        gl_Position=vec4(pos,0.,1.);
      }`,
    fragmentShader,
  }))
  mesh.renderOrder = 1
  mesh.frustumCulled = false
  mesh.onBeforeRender = () => {
    const u = mesh.material.uniforms
    u.shot.value = rig.index
    u.clock.value = rig.clock
    u.opacity.value = rig.opacity
    u.variation.value = rig.variation
  }
  return mesh
}

const fragmentShader = `
varying vec3 ray;
uniform mat3 orientation;
uniform vec3 eye;
uniform vec3 meteor;
uniform vec4 bodies[2];
uniform float shot, opacity, variation, clock;
uniform sampler2D grain;
vec3 v;
vec4 sky;
const vec3 ice=vec3(.35,.64,1.);
const vec3 amber=vec3(1.,.72,.43);
float sq(float x){return x*x;}
float noise(vec2 p){return texture2D(grain,p/256.).r;}
${atmosphere}
${magmaSurface}
${iceSurface}
${eclipseSurface}
void over(vec3 color,float alpha){
  sky=mix(sky,vec4(color,1.),alpha);
}
// Signed distance to the apparent limb in units of the body's radius.
float sphere(vec3 center,float radius,out vec3 n){
  vec3 c=center-eye;
  float depth=dot(c,v);
  vec3 q=(v*depth-c)/radius;
  n=q-v*sqrt(max(0.,1.-dot(q,q)));
  return depth>0. ? length(q)-1. : 2.;
}
float disc(float h){
  float edge=clamp(.65*fwidth(h),.00015,.25);
  return 1.-smoothstep(-edge,edge,h);
}
// A sun that stays at a fixed angular size would give away a new system
// while its planet is still only a point. Keep both in perspective.
float sunDistance(vec3 sun){
  float d=length(eye);
  vec3 source=7.*sun-eye*max(0.,1.-5./max(.001,d));
  return length(v-normalize(source))*length(source)/7.;
}
void dawn(){
  vec3 n;
  vec3 sun=normalize(vec3(-.127+.17*variation,-.121,-1.));
  float h=sphere(bodies[0].xyz,bodies[0].w,n);
  float cover=disc(h);
  float dist=sunDistance(sun);
  float day=smoothstep(-.56,.0,dot(n,sun));
  float altitude=length(eye-bodies[0].xyz)/bodies[0].w-1.;
  float descent=1.-smoothstep(.46,2.3,altitude);
  float glint=exp(-dist*6.8);
  vec3 rim=mix(ice,amber,glint);
  sky.rgb+=amber*(.26*exp(-dist*8.)+1.24*exp(-dist*51.));
  sky.rgb+=vec3(1.,.93,.71)*(1.-smoothstep(.013,.015,dist));
  if(cover>0.){
    vec2 p=vec2(n.x+.29*n.z,n.z-.33*n.y)*22.;
    float warp=field(p*.38);
    float cloud=field(p+3.*warp);
    float detail=field(p*7.+vec2(6.*cloud,4.*warp));
    float light=pow(1.-max(0.,-dot(v,n)),2.);
    float white=smoothstep(.38,.68,cloud*.66+detail*.34);
    vec3 sea=mix(vec3(.004,.01,.024),vec3(.095,.29,.52),day);
    vec3 land=mix(sea,vec3(.42,.59,.74)*(.054+day),white);
    float lights=smoothstep(.61,.79,detail)*smoothstep(.50,.61,warp)*noise(p*55.);
    vec3 globe=land+amber*lights*.44*(1.-day)+rim*light*(.19+.6*day);
    if(descent>0.) globe=mix(globe,terrain(n,altitude),descent);
    over(globe,cover);
  }
  sky.rgb+=rim*(.32*exp(-abs(h)*35.)+.75*exp(-abs(h)*185.));
  sky.rgb+=amber*glint*(.41*exp(-abs(h)*10.)+1.32*exp(-abs(h)*75.));
  if(descent>0.) sky=atmosphere(sky,altitude,descent);
}
${ringSurface}
void rings(){
  vec3 c=bodies[0].xyz;
  float radius=bodies[0].w;
  float hand=c.x<0. ? -1. : 1.;
  vec3 axis=pole(hand), sun=ringSun(hand);
  vec3 n;
  float h=sphere(c,radius,n), cover=disc(h);
  vec3 o=(eye-c)/radius;
  float side=dot(o,axis);
  float slope=dot(v,axis);
  float t=-side/(abs(slope)<.0001 ? .0001 : slope);
  vec3 cut=o+t*v;
  float r=length(cut);
  float band=bands(r)*smoothstep(.002,.035,abs(side));
  vec3 dust=vec3(.96,.83,.67)*(.25+.73*band);
  vec3 shadow=cut-sun*max(0.,dot(-cut,sun));
  dust*=.12+.88*smoothstep(.94,1.03,length(shadow));
  // A moving pool of reflected light at the actual plane intersection.
  vec3 gap=c+radius*cut-meteor;
  dust+=vec3(.46,.67,1.)/(1.+135.*dot(gap,gap));
  if(t>0. && dot(cut,v)>=0.)over(dust,band);
  if(cover>0.){
    over(gasBelts(n,-v,hand,length(o)-1.),cover);
  }
  if(t>0. && dot(cut,v)<0.)over(dust,band);
  sky.rgb+=amber*.087*exp(-abs(h)*32.)*smoothstep(-.23,.29,dot(n,sun));
  float altitude=length(o)-1.;
  if(altitude<.63) {
    vec4 air=cumulus(sky,o,altitude,false,false,false);
    air.rgb=air.rgb*vec3(1.16,.91,.66)+vec3(.061,.026,.007)*air.a;
    sky=mix(sky,air,1.-smoothstep(.32,.63,altitude));
  }
}
// Photospheric cells, cooler spots and a thin irregular corona.
${stellarSurface}
void star(vec4 body,bool blue){
  vec3 n;
  float h=sphere(body.xyz,body.w,n);
  if(h>1.99) return;
  float cover=disc(h);
  float altitude=length(eye-body.xyz)/body.w-1.;
  if(cover>0.) over(stellarSkin(n,-dot(v,n),altitude,clock,blue),cover);
  vec2 radial=normalize(n.xy+vec2(.00001));
  float flame=field(radial*14.+vec2(clock*.48,0.));
  float jet=noise(radial*97.+flame*3.);
  float corona=exp(-max(0.,h)*(25.-18.*flame))*(.09+.45*flame*jet);
  vec3 tint=baseLight(blue);
  sky.rgb+=tint*(.21*exp(-max(0.,h)*2.4)+corona+.59*exp(-abs(h)*65.))*
           (1.-smoothstep(1.4,1.99,h));
}
void binary(){
  bool farBlue=distance(eye,bodies[1].xyz)>distance(eye,bodies[0].xyz);
  star(bodies[farBlue?1:0],farBlue);
  star(bodies[farBlue?0:1],!farBlue);
}
// Coordinates along and across a plume where the sight line passes it.
vec3 plume(vec3 center,vec3 axis){
  vec3 p=eye-center;
  float k=dot(v,axis), d=dot(axis,p);
  float t=(k*d-dot(v,p))/max(.0001,1.-k*k);
  return vec3(d+k*t,dot(p,cross(axis,v))/sqrt(max(.0001,1.-k*k)),t);
}
void comet(){
  vec4 body=bodies[0];
  vec3 axis=normalize(vec3(1.,.36,-.46));
  vec3 q=plume(body.xyz,axis);
  if(q.z>0. && q.x>0. && q.x<5.){
    float x=q.x;
    float ion=q.y/(.048+.037*x);
    float dust=(q.y-.17*x-.034*x*x)/(.072+.143*x);
    float strand=noise(vec2(x*.9-clock*.3,ion*6.));
    float fan=noise(vec2(x*.75-clock*.15,dust*17.));
    float flow=smoothstep(0.,.2,x)*(1.-smoothstep(2.1,5.,x));
    vec3 gas=vec3(.21,.56,1.)*(.45+.61*strand)*exp(-ion*ion)*exp(-.33*x);
    vec3 sand=vec3(1.,.83,.57)*(.55+.43*fan)*exp(-dust*dust)*exp(-.46*x);
    sky.rgb+=(gas+sand)*flow;
  }
  vec3 n;
  float h=sphere(body.xyz,body.w,n);
  if(dot(body.xyz-eye,v)>0.){
    float r=1.+h;
    // Only a diffuse coma and two plumes mark this traversable flyby.
    sky.rgb+=vec3(.28,1.,.84)*(.63*exp(-.36*r)+.8*exp(-r*r*.43));
    sky.rgb+=vec3(1.,.96,.79)*exp(-2.3*r*r);
  }
}
void magma(){
  vec4 body=bodies[0];
  vec3 n;
  float h=sphere(body.xyz,body.w,n), cover=disc(h);
  vec3 origin=(eye-body.xyz)/body.w;
  float altitude=length(origin)-1.;
  float descent=1.-smoothstep(.46,2.3,altitude);
  if(cover>0.){
    float rim=pow(1.-clamp(-dot(v,n),0.,1.),3.);
    over(lavaMap(n,altitude,clock,0.,rim),cover);
  }
  sky.rgb+=vec3(1.,.15,.014)*(.68*exp(-abs(h)*81.)+.21*exp(-abs(h)*14.));
  if(descent>0.) sky=mix(sky,cumulus(sky,origin,altitude,true,false,false),descent);
}
void aurora(){
  vec4 body=bodies[0];
  vec3 n;
  float h=sphere(body.xyz,body.w,n), cover=disc(h);
  vec3 origin=(eye-body.xyz)/body.w;
  float altitude=length(origin)-1.;
  if(cover>0.) over(frozenShelf(n,altitude,-v),cover);
  sky.rgb+=vec3(.18,.74,1.)*.48*exp(-abs(h)*59.);
  if(altitude<1.18) sky=cumulus(sky,origin,altitude,false,true,false);
}
${approachPulsar}
${accretion}
// Analytic image of a black hole: the near stream crosses the shadow,
// while the far stream bends above and below the bright photon ring.
void blackHole(){
  vec3 c=bodies[0].xyz-eye;
  if(dot(c,v)<=0.) return;
  vec3 normal=normalize(vec3(.14,1.,.23));
  vec3 sight=normalize(c);
  vec3 right=cross(sight,normal);
  right=length(right)>.001 ? normalize(right) : vec3(1.,0.,0.);
  vec3 up=cross(right,sight);
  vec2 p=vec2(dot(v,right),dot(v,up))*length(c)/bodies[0].w;
  p*=2./(1.+dot(sight,v));
  sky=discLight(p,abs(dot(normal,sight)),clock,0.);
  sky*=smoothstep(0.,.28,dot(sight,v));
}
void main(){
  v=normalize(ray);
  sky=vec4(0.);
  if(shot==${DAWN}.) dawn();
  else if(shot==${RINGS}.) rings();
  else if(shot==${BINARY}.) binary();
  else if(shot==${COMET}.) comet();
  else if(shot==${MAGMA}.) magma();
  else if(shot==${AURORA}.) aurora();
  else if(shot==${PULSAR}.) pulsar();
  else if(shot==${BLACK_HOLE}.) blackHole();
  else if(shot==${ECLIPSE}.){
    vec4 body=bodies[0];
    vec3 origin=(eye-body.xyz)/body.w;
    float altitude=length(origin)-1.;
    vec3 n;
    float h=sphere(body.xyz,body.w,n), cover=disc(h);
    if(cover>0.) over(nightside(n,altitude,-v),cover);
    sky.rgb+=vec3(1.,.64,.32)*exp(-abs(h)*138.)*.74;
    if(altitude<1.18) sky=cumulus(sky,origin,altitude,false,false,true);
  }
  // Keep an unresolved body visible as one faint point until its lit
  // surface can carry the image. The point never follows player speed.
  vec3 toBody=bodies[0].xyz-eye;
  float d=length(toBody);
  if(d>32. && dot(v,toBody)>0.){
    float separation=length(cross(v,toBody/d));
    vec3 tint=shot==${MAGMA}. ? amber : mix(ice,amber,.48);
    sky.rgb+=tint*.72*smoothstep(32.,108.,d)*exp(-sq(separation/.0046));
  }
  gl_FragColor=sky*opacity;
}`
