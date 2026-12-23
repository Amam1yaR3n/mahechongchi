import * as T from 'three'
import { hasLiquidWater, usesWaterWall, wakeBoost, wakeDrive } from './surface.js'
import { clamp, random } from './rules.js'
import { GRAVITY } from './terrain.js'
import { waveTexture } from './ocean.js'
import { SeaKick } from './sea-kick.js'

// A footfall throws a short fan of water. The supporting shoe then sheds
// finer spray until toe-off. Positions and launch velocities stay in world
// space so airborne droplets cannot swivel with the next turn.
const CAPACITY = 384, LIFE = .32
export class FootSpray {
  constructor() {
    this.kick = new SeaKick()
    this.contact = new T.Vector3()
    const quad = new T.PlaneGeometry(2, 2)
    const g = new T.InstancedBufferGeometry()
    g.setIndex(quad.index)
    g.setAttribute('position', quad.attributes.position)
    for (const name of ['source', 'velocity', 'drop'])
      g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4)
        .setUsage(T.DynamicDrawUsage))
    this.clock = { value: 0 }
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      uniforms: { clock: this.clock, waves: { value: waveTexture() } }, vertexShader, fragmentShader,
      transparent: true, depthWrite: false,
      blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    }))
    this.mesh.frustumCulled = false
    this.reset()
  }
  reset() {
    this.kick.reset()
    this.next = this.until = this.remainder = this.clock.value = 0
    this.mesh.visible = this.support = false
    this.mesh.geometry.instanceCount = 0
    this.random = random(1873, 59)
  }
  pushOff(world, p, shoe, force, reduced, low) {
    if (!this.kick.strike(world, p, shoe, force, reduced)) return false
    this.splash(p, shoe, force, low ? 120 : 260, this.kick.shape)
    return true
  }
  scuff(p, shoe, force, reduced, low) {
    // Throw a low fan off the shoe without starting the breaking wave.
    this.splash(p, shoe, force, reduced ? 10 : low ? 46 : 94, null)
  }
  splash(p, shoe, force, count, shape) {
    const g = this.mesh.geometry, { source, velocity, drop } = g.attributes
    const dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw)
    const r = this.random, power = shape ? Math.sqrt(force) : .24+.62*Math.sqrt(force)
    // A heavy spray flies back from the plant. Faster, finer spindrift
    // travels partway with the shoe and overtakes the rising wave lips.
    for (let i = 0; i < count; i++) {
      const j = this.next++ % CAPACITY
      const sign = i % 2 ? 1 : -1
      const heavy = i % 5 < 2
      const foam = i % 5 === 0
      const back = r() * .24, lateral = sign * (.025 + .08*r())
      const cross = sign * (12 + (heavy ? 27 : 39)*r()) * power * (shape?.x ?? .43)
      const carry = !shape ? -7*r() + p.v*.26*r() : heavy ? 6 - 32*r() : p.v*(.56+.43*r()) - 3
      const up = (foam ? 5+17*r() : 12+37*r()) * power * (shape?.y ?? .27)
      const radius = (foam ? .18+.21*r() : .018+.082*r()**2) * power
      source.setXYZW(j, shoe.x-dx*back-dz*lateral, .09, shoe.z-dz*back+dx*lateral, this.clock.value)
      velocity.setXYZW(j, dx*carry-dz*cross, up, dz*carry+dx*cross, radius)
      drop.setXYZW(j, +foam, .35+.65*r(), sign, r()*.011)
    }
    source.needsUpdate = velocity.needsUpdate = drop.needsUpdate = true
    g.instanceCount = Math.min(CAPACITY, this.next)
    this.mesh.visible = true
    this.until = this.clock.value + LIFE
  }
  update(p, runner, step, wet, moved, dt, reduced, inland = false) {
    if (!dt) return
    if (!hasLiquidWater(p.age)) {
      if (this.mesh.visible || this.kick.mesh.visible) this.reset()
      return
    }
    const time = this.clock.value += dt
    const moving = wet && moved > 0 && !p.air && !p.wall && !p.blocked
    this.kick.update(dt, runner, moving && inland === (this.kick.kind !== 'sea'))
    const plant = moving && runner.footContact(this.contact)
    const trailing = !usesWaterWall(p.game, inland)
    const spilling = moving && trailing && !reduced
    const strike = plant && (step || !this.support)
    this.support = plant
    if (!plant && !spilling) {
      this.remainder = 0
      if (this.mesh.visible && time >= this.until && !this.kick.mesh.visible) this.reset()
      return
    }
    const r = this.random
    const g = this.mesh.geometry, { source, velocity, drop } = g.attributes
    const speed = clamp(p.v / 84)
    const boost = spilling ? wakeBoost(p.v) : 0
    const drive = spilling ? wakeDrive(p.v) : 0
    const power = (.57 + .43 * speed) * (reduced ? .58 : 1)
    const side = runner.stepSide ? -1 : 1
    const dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw)
    this.remainder += dt * (reduced ? 120 : spilling ? 1140 + 920 * drive : 860)
    const steady = Math.floor(this.remainder)
    this.remainder -= steady
    const pairs = Math.round(steady * Math.min(.36, .62 * drive))
    const count = steady + (strike ? (reduced ? 12 : 80) : 0)
    if (!count) return
    for (let i = 0; i < count; i++) {
      const j = this.next++ % CAPACITY
      // Feed both shoulders continuously, independent of the planted foot.
      // Backdate the launch point as well as the age on long frames.
      if (i < pairs * 2) {
        const sign = i % 2 ? -1 : 1
        const age = r() * dt
        const back = .45 + r() * .95 + p.v * age
        const lateral = sign * (.38 + .68 * r())
        const cross = sign * (11 + 25 * drive) * (.7 + .77 * r())
        const up = (9 + 32 * drive) * (.68 + .85 * r())
        const carry = p.v * (.86 + .13 * r())
        const radius = .008 + .038 * drive * r() ** 2
        source.setXYZW(j, p.x - dx*back - dz*lateral, .21 + .48*drive*r(),
          p.z - dz*back + dx*lateral, time - age)
        velocity.setXYZW(j, dx*carry - dz*cross, up, dz*carry + dx*cross, radius)
        // Kind 2 stretches along the outward/upward launch slope.
        drop.setXYZW(j, 2, .45 + .55*r(), cross/up, 0)
        continue
      }
      // A fraction of the displaced water outruns the rolling lip. It
      // keeps shedding small drops between the two planted phases.
      if (spilling && (!plant || (i < steady && i % 3 !== 0))) {
        const sign = r() < (strike ? .64 : .5) ? side : -side
        const back = .25 + .78 * r()
        const cross = sign * (8 + 15 * speed + 14 * boost) * (.70 + .63 * r())
        const carry = p.v * (.57 + .36 * r())
        const up = (4.9 + 4.5 * speed + 5 * boost) * (.72 + .56 * r())
        const lateral = sign * (.08 + .76 * back) * (.69 + .47 * r())
        source.setXYZW(j, p.x - dx*back - dz*lateral, .12 + .16 * back,
          p.z - dz*back + dx*lateral, time)
        velocity.setXYZW(j, dx*carry - dz*cross, up, dz*carry + dx*cross, (.008 + .021 * r() ** 2) * (1 + .55 * boost))
        drop.setXYZW(j, 0, .35 + .65*r(), sign, r() * .023)
        continue
      }
      const foam = i % 4 === 0
      const sign = r() < .66 ? side : -side
      const lateral = sign * (.04 + r() * .13)
      const back = r() * .34
      const cross = sign * (2.4 + 12.6 * r()) * power
      const up = (foam ? .6 + 2 * r() : 2.5 + r() * (strike ? 7 : 4.6)) * power
      const carry = p.v * (.8 + r() * .17) - 3 * r()
      const radius = (foam ? .075 + .105*r() : .014 + .051*r() ** 2) * power * (trailing ? .74 : 1)
      source.setXYZW(j, this.contact.x - dx*back - dz*lateral, p.y + .065,
        this.contact.z - dz*back + dx*lateral, time)
      velocity.setXYZW(j, dx*carry - dz*cross, up, dz*carry + dx*cross, radius)
      drop.setXYZW(j, foam ? 1 : 0, r(), sign, r() * .016)
    }
    source.needsUpdate = velocity.needsUpdate = drop.needsUpdate = true
    g.instanceCount = Math.min(CAPACITY, this.next)
    this.mesh.visible = true
    this.until = time + LIFE
  }
}

const vertexShader = `
uniform float clock;
attribute vec4 source, velocity, drop;
varying vec2 point;
varying vec3 light;
void main(){
  float t=clock-source.w+drop.w;
  float duration=min(${LIFE},2.*velocity.y/${GRAVITY.toFixed(2)}+.025);
  if(t>=duration){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float age=t/duration;
  float height=velocity.y*t-.5*${GRAVITY.toFixed(2)}*t*t;
  vec3 pos=source.xyz+vec3(velocity.x*t/(1.+1.35*t),height,velocity.z*t/(1.+1.35*t));
  vec4 eye=viewMatrix*vec4(pos,1.);
  float radius=velocity.w*(1.-.58*age*age);
  bool jet=drop.x>1.5;
  vec2 axis=normalize(vec2(drop.z,jet ? 1.-${GRAVITY.toFixed(2)}*t/velocity.y : .6+drop.y-2.3*age));
  float stretch=jet ? 2.+5.*drop.y*(1.-age) : mix(1.4+2.2*(1.-age)*drop.y,1.52,drop.x);
  eye.xy+=radius*(axis*position.x*stretch+vec2(-axis.y,axis.x)*position.y);
  gl_Position=projectionMatrix*eye;
  point=position.xy;
  light=vec3(jet ? 0. : drop.x,drop.y,(1.-smoothstep(.55,1.,age))*smoothstep(.9,2.8,gl_Position.w));
}`
const fragmentShader = `
uniform sampler2D waves;
varying vec2 point;
varying vec3 light;
void main(){
  vec2 uv=point*vec2(1.,1.-.36*point.x);
  float d=dot(uv,uv);
  vec4 froth=texture2D(waves,uv*.24+light.y);
  float coverage=1.-smoothstep(.28,.9,d+light.x*(.91*froth.g-.4));
  coverage*=mix(1.,smoothstep(.2,.68,froth.b+.42*froth.a),light.x);
  vec3 tint=mix(vec3(.08,.6,.93),vec3(.97,1.,1.),.26+.52*light.y+.31*light.x*froth.a);
  vec2 spot=point-vec2(.31,.18);
  tint+=vec3(.6,.43,.25)*exp(-8.*dot(spot,spot));
  gl_FragColor=vec4(tint,coverage*light.z*(1.-.28*light.x));
}`
