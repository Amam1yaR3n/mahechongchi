import * as T from 'three'
import { clamp, mix } from './rules.js'
import { BinaryImpact } from './binary-star.js'
import { transitSpeed } from './ring-planet.js'
import { starPosition } from './eclipse-planet.js'
import { smooth } from './motion.js'

const V = T.Vector3
const pressureHold = .56
// p is the start of the sweep, relative to the centre. The result is a
// distance along a unit direction. A segment can cross both sides in one tick.
export function contact(p, dir, length, radius) {
  const b = -p.dot(dir), c = p.lengthSq()-radius*radius
  if (b<=0 || c<0 || b*b<c) return Infinity
  const d = c/(b+Math.sqrt(b*b-c))
  return d<=length ? d : Infinity
}

export class PlanetImpact {
  constructor() {
    this.type = 'rockPlanet'
    this.center = new V()
    this.entry = new V()
    this.exit = new V()
    this.axis = new V()
    this.normal = new V()
    this.tangent = new V()
    this.up = new V()
    this.local = new T.Matrix3()
    this.frame3 = new T.Matrix3()
    this.offset = new V()
    this.target = new V()
    this.rotation = new T.Quaternion()
    this.frame = new T.Matrix4()
    this.lastPose = new T.Quaternion()
    this.solarAxis = new V()
    this.pair = new BinaryImpact()
    this.ringSide = 1
    this.pole = new V()
    this.contactArm = new V()
    this.contactAim = new T.Quaternion()
    this.inverse = new T.Quaternion()
    this.time = -1
  }
  strike(point, velocity, speed, heading, reduced, descent=0) {
    this.entry.subVectors(point,this.center).normalize()
    this.axis.copy(velocity)
    this.up.set(0,1,0).applyQuaternion(heading)
    if (this.type==='eclipsePlanet') {
      this.solarAxis.fromArray(starPosition).negate().normalize()
        .applyMatrix3(this.frame3.copy(this.local).transpose())
    }
    if(this.pulsar) {
      this.pole.set(.34,1,.32).normalize().applyMatrix3(this.frame3.copy(this.local).transpose())
      const dir=this.normal.copy(this.pole).applyQuaternion(this.inverse.copy(heading).invert())
      this.inclination=Math.atan2(dir.x,dir.y)
    }
    if (this.type==='ringPlanet') {
      this.pole.set(.034*this.ringSide,1,.024).normalize()
        .applyMatrix3(this.frame3.copy(this.local).transpose())
      if (this.pole.dot(this.up)<0) this.pole.negate()
    }
    if(this.binary) {
      const dir=this.normal.copy(this.pair.offset).applyQuaternion(this.inverse.copy(heading).invert())
      const angle=Math.atan2(dir.y*Math.sign(dir.x),Math.abs(dir.x))
      this.pair.bank=(angle<0 ? 1 : -1)*Math.max(0,.98-Math.abs(angle))
    }
    this.incidence = clamp(-this.entry.dot(velocity))
    this.graze = this.incidence<.36
    this.exit.copy(this.entry).addScaledVector(velocity,2*this.incidence)
    this.normal.copy(this.entry).addScaledVector(velocity,this.incidence)
    this.tangent.set(1,0,0).applyQuaternion(heading)
    // Orbit on the near side of an oblique impact, so the trench is visible.
    if (this.normal.dot(this.tangent)<0) this.tangent.negate()
    this.tangent.addScaledVector(this.normal,1.7).normalize()
    this.up.addScaledVector(this.tangent,-this.tangent.dot(this.up)).normalize()
    this.lastTime = -1
    this.time = 0
    this.descent = descent
    // Only a descent onto intact terrain has a surface close-up. The
    // through-flight, moving plates and orbital camera share a later zero.
    this.delay = !reduced && !this.graze && descent>.94 ? 1.24 : 0
    this.hold = this.delay + (reduced ? 0 : this.graze ? .025 : .055)
    this.chord = 2*this.radius*this.incidence
    this.progress = 0
    this.waveHit = Infinity
    this.exitTime = Infinity
    this.burst = this.graze ? .38 : Infinity
    this.limit = this.graze || reduced ? Infinity : this.chord/1.52
    this.exited = this.burstPlayed = false
  }
  get pulsar() { return this.type==='pulsar' }
  get binary() { return this.type==='binaryStars' }
  get extension() { return this.pulsar ? .76 : this.binary ? this.pair.reply : 0 }
  get end() {
    return this.graze ? 1.25 : this.burst+2.06+this.extension
  }
  travel(ds,dt) {
    if (!ds || this.time<this.hold) return 0
    if (this.graze || this.limit===Infinity) return ds
    if (!this.exited) return Math.min(ds,this.limit*dt)
    // Let the meteor clear the limb without dragging the planet out of
    // frame. Return to orbital speed as the camera leaves the debris.
    const release=smooth(.13,1.4,this.time-this.burst-this.extension)
    if(this.pulsar) return mix(Math.min(ds,this.radius*1.32*dt),ds,release)
    if(this.binary) return mix(Math.min(ds,this.radius*.81*dt),ds,release)
    return mix(Math.min(ds,this.radius*1.58*dt),ds,release)
  }
  step(position) {
    if (this.exited || this.time<=this.hold) return
    this.offset.subVectors(position,this.center)
    this.progress=clamp((this.offset.dot(this.axis)+this.chord*.5)/this.chord)
    if (this.offset.lengthSq()<this.radius**2) return
    this.exited = true
    this.progress = 1
    this.exitTime = this.time
    this.exit.copy(this.offset).normalize()
    if (!this.graze) this.burst = this.exitTime+pressureHold
  }
  get lift() {
    return this.delay ? smooth(.65,this.delay,this.time) : 0
  }
  // Mean radius shared by the GPU front and the camera in planet units.
  get frontRadius() {
    const age=this.time-this.burst
    if (this.graze || age<0) return 0
    if (this.pulsar) return 1+age*15.5
    if (this.binary) return 1+age*this.pair.speed
    // Resolve the transit across the belt before the front races past the lens.
    if (this.type==='ringPlanet') return .91+transitSpeed*age+20*Math.max(0,age-.48)**2
    return .91+18.8*Math.max(0,age-.045)/(1+.58*age)
  }
  // Remember the incoming view. Recenter on the point of contact, then
  // withdraw in log distance so the first few metres remain legible.
  surface(camera,hero,pass,unit) {
    const {time:t,contactArm,contactAim,offset,rotation} = this
    if (!t) {
      contactArm.subVectors(camera.position,hero).multiplyScalar(1/(unit*this.radius))
      contactAim.copy(camera.quaternion)
      this.contactFov=camera.fov
      this.contactWidth=pass.width
      this.contactSpan=pass.span
    }
    // The next live target may be many radii away. Keep the fading
    // meteor at its contact scale until the surface absorbs it.
    pass.width=this.contactWidth
    pass.span=this.contactSpan
    pass.heating=0
    const rise=this.lift
    const face=smooth(.17,this.delay,t)
    const depth=contactArm.length()
    const recoil=.042*Math.sin(t*52)*Math.exp(-8*t)
    const distance=depth*Math.pow(.17/depth,rise)*(1+recoil)
    offset.copy(contactArm).normalize().lerp(this.entry,face).normalize()
    rotation.setFromRotationMatrix(this.frame.lookAt(offset,this.target.set(0,0,0),this.up))
    camera.position.copy(offset).multiplyScalar(unit*this.radius*distance).add(hero)
    camera.quaternion.copy(contactAim).slerp(rotation,smooth(0,.48,t))
    camera.rotateZ(.018*Math.sin(63*t)*Math.exp(-7*t))
    camera.fov=mix(this.contactFov,68+7*clamp((1.25-camera.aspect)/.8),rise)
    pass.cinematic=true
  }
  // Start at the actual chase pose. Swing round the impact point, frame
  // both the ejecta and the departing meteor, then fall in behind it.
  direct(camera,hero,rig,unit,blend) {
    const { time:t, radius:r, tangent, axis, up, offset, target, rotation } = this
    const pass = rig.pass
    const end = this.end
    const follow = 1-blend*(1-smooth(this.graze ? -.92 : -1.12,0,t-end))
    if (t>=end || rig.reduced) return
    if (t<this.delay) return this.surface(camera,hero,pass,unit)
    const intoOrbit = this.delay ? 1 : smooth(0,.22,t)
    const amount = (1-follow)*intoOrbit
    const portrait = clamp((1.25-camera.aspect)/.8)
    const blast = t-this.burst
    const load = this.graze ? 0 : smooth(0,pressureHold,t-this.exitTime)
    const around = this.graze ? smooth(0,.59,t) : smooth(-.02,1,this.progress)
    const swing = this.graze ? 0 : smooth(.09,1.06,blast)
    const theta = around*(this.graze ? 1.16 : 1.69)+.13*load+.34*swing
    const reach = smooth(this.delay,this.delay+.65,t)
    const last=blast-this.extension
    const leave = this.graze ? smooth(.24,end,t) : smooth(.26,2.06,last)
    const kick = this.graze ? 0 : smooth(.069,.334,blast)
    const draw = load*(1-kick)*(1-.75*portrait)
    const room = this.graze ? 0 : portrait*smooth(.48,1,this.progress)
    let distance = 1.17+(.83+.85*portrait)*reach+.46*around+1.7*leave
      +1.49*kick-.12*load-.19*draw+room*.67
    offset.copy(this.entry).multiplyScalar(Math.cos(theta))
      .addScaledVector(tangent,Math.sin(theta)).addScaledVector(up,.19*reach-.25*swing).normalize()
    if(this.type==='eclipsePlanet' && !this.graze){
      // Sweep from the crater into totality. Stay on the shadow axis
      // until the first plates separate, then slide past the exposed star.
      const align=smooth(.0,.91,this.progress)
      offset.copy(this.entry).lerp(this.solarAxis,align)
        .addScaledVector(tangent,.13*reach*(1-align)-.09*load-1.35*swing)
        .addScaledVector(up,.09*reach*(1-align)-.19*swing).normalize()
    }
    if(this.type==='ringPlanet' && !this.graze){
      // Rise out of the equatorial plane and leave room for the whole
      // ellipse. Keep the planet centred until the outer band lifts off.
      const rise=reach*(1-.65*swing)
      offset.addScaledVector(this.pole,rise*(.65+.32*kick-.75*this.pole.dot(offset))).normalize()
      distance+=reach*(1.51+2.45*portrait)+.41*draw-kick*(.54-.53*portrait)
    }
    target.subVectors(rig.position,this.center).multiplyScalar(1/r)
    const separation = target.length()
    const lead = portrait*smooth(.65,2,separation)
    // Dolly back at very high speeds so the exit stays in frame.
    offset.multiplyScalar(distance+Math.max(0,separation-1.35)*(.38+1.26*portrait))
      .addScaledVector(target,.62*leave)
    target.multiplyScalar(.09+.41*leave+(.26*lead+.11*load-.126*room)*(1-leave))
    if(this.type==='ringPlanet' && !this.graze)
      target.addScaledVector(this.pole,-(.36+.14*(1-kick))*reach*(1-leave))
    if(this.binary && !this.graze) {
      offset.copy(this.entry).lerp(this.normal.copy(axis).negate(),reach)
        .addScaledVector(tangent,.25*reach).normalize().multiplyScalar(distance+separation)
        .addScaledVector(this.normal.subVectors(rig.position,this.center),leave/r)
      this.pair.frame(this,offset,target,portrait,smooth(0,1.12,t-this.delay),kick,blast)
    }
    if(this.pulsar && !this.graze) {
      // Hold the magnetic axis broadside for the final two polar jets.
      const reveal=smooth(0,.93,t-this.delay)
      const back=this.normal.copy(axis).negate()
      back.addScaledVector(this.pole,-.66*back.dot(this.pole))
        .addScaledVector(tangent,.83-.51*load+.39*kick).normalize()
      const pull=3.47+1.17*portrait-.49*load+4.35*kick+2.73*swing
      offset.copy(this.entry).lerp(back,reveal).normalize()
        .multiplyScalar(mix(1.17,pull,reveal)+separation*leave)
      target.multiplyScalar(.16+.84*leave)
      offset.addScaledVector(target,leave)
    }
    const shock = blend*Math.exp(-t*13)
    offset.addScaledVector(axis,.049*shock*Math.cos(78*t))
    target.addScaledVector(up,.048*shock*Math.sin(69*t))
    const look = this.frame.lookAt(offset,target,up)
    rotation.setFromRotationMatrix(look)
    const back = target.copy(rig.position).sub(this.center).multiplyScalar(1/r)
    offset.sub(back)
    // The chase view can be on the opposite side of the orbit.
    // Blend framing in camera coordinates
    // so the arm and lens cannot take opposite routes past 180 degrees.
    const length = offset.length()
    offset.normalize().applyQuaternion(this.inverse.copy(rotation).invert())
    target.subVectors(camera.position,hero)
    const chase = target.length()/(unit*r)
    target.normalize().applyQuaternion(this.inverse.copy(camera.quaternion).invert())
    camera.quaternion.slerp(rotation,amount)
    if(this.lastTime>=0) {
      this.lastPose.rotateTowards(camera.quaternion,4.1*(t-this.lastTime))
      camera.quaternion.copy(this.lastPose)
    } else this.lastPose.copy(camera.quaternion)
    this.lastTime=t
    offset.lerp(target,follow).normalize().applyQuaternion(camera.quaternion)
    offset.multiplyScalar(mix(length,chase,follow)*r*unit).add(hero)
    // A grazing approach has no surface hold. Carry the incoming arm
    // with the damped rotation while blending into the orbital shot.
    if (intoOrbit<1)
      camera.position.copy(target).multiplyScalar(chase*r*unit).applyQuaternion(camera.quaternion).add(hero)
    camera.position.lerp(offset,intoOrbit)
    if(this.graze){
      // A skim can start at right angles to the chase view. Keep the
      // meteor inside the lens while the short orbital arm takes over.
      offset.subVectors(camera.position,hero).applyQuaternion(this.inverse.copy(camera.quaternion).invert())
      offset.z=Math.max(offset.z,offset.length()*.48)
      const edge=offset.z*.49
      offset.x=Math.max(-edge*camera.aspect,Math.min(edge*camera.aspect,offset.x))
      offset.y=Math.max(-edge,Math.min(edge,offset.y))
      camera.position.copy(offset.applyQuaternion(camera.quaternion)).add(hero)
    }
    const tremor=load*(1-kick)*(.004*Math.sin(68*t)+.002*Math.sin(109*t))
    // Use the long dimension of narrow screens for the two centres.
    if(this.binary && !this.graze)
      camera.rotateZ(this.pair.bank*portrait*smooth(.1,1.12,t-this.delay)*(1-smooth(.24,1.58,last)))
    if(this.pulsar && !this.graze) {
      const roll=(1.12-.97*portrait)-this.inclination
      camera.rotateZ(roll*smooth(.06,1.22,t-this.delay)*(1-smooth(.15,1.71,last)))
    }
    camera.rotateZ(shock*.034*Math.sin(t*54)+tremor)
    // A short recoil and a slower settling motion, both causal. Keep the
    // translation separate from the damped orbit to avoid steering it.
    const firing = !this.graze && blast>=0
    let recoil=0
    if (firing) {
      const echo=this.binary && last>0 ? smooth(0,.037,last)*Math.exp(-5*last) : 0
      const first = smooth(0,.034,blast)*Math.exp(-8.7*blast)+1.66*echo
      if (this.waveHit===Infinity) {
        const lens=target.subVectors(camera.position,hero).multiplyScalar(1/unit).add(rig.position)
        if (this.frontRadius*r>=lens.distanceTo(this.center)) this.waveHit=blast
      }
      const age = Math.max(0,blast-this.waveHit)
      const wave = smooth(0,.057,age)*Math.exp(-4.78*age)
      const span=unit*r*amount
      camera.translateX(span*(.084*first*Math.sin(71*blast)-.19*wave*Math.sin(36*age)))
      camera.translateY(span*(.12*first*Math.sin(53*blast+.37)+.25*wave*Math.sin(43*age+.7)))
      camera.translateZ(span*.38*wave)
      camera.rotateZ(amount*(.045*first*Math.sin(43*blast)-.087*wave*Math.sin(27*age)+.077*(kick-swing)))
      recoil=amount*(3*first+11*wave+(this.type==='ringPlanet' ? 0 : 5*(kick-swing)))
    }
    camera.fov = mix(camera.fov,68+portrait*7-3*load+3*kick-2.6*draw,amount)+recoil
    const scale = camera.position.distanceTo(hero)
    pass.width = mix(pass.width,scale*.025,amount)
    pass.span = mix(pass.span,Math.min(545,scale*.58),amount)
    pass.cinematic = true
  }
}
