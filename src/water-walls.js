import * as T from 'three'
import { hasLiquidWater, usesWaterWall, wakeBoost, wakeDrive } from './surface.js'
import { smooth } from './motion.js'
import { clamp, mix } from './rules.js'
import { currentAt, shoreDistance } from './terrain.js'
import { waveTexture } from './ocean.js'
import { env } from './graphics.js'
import { surgeVertex, surgeFragment } from './inland-wake.js'

// Each row spans one breaker, from its foaming foot over the lip to the
// open sea. The two sides share a single indexed mesh and the ocean noise.
const BACK = 48, FRONT = 24, ROWS = 2 * (BACK + FRONT), COLS = 38
const HISTORY = BACK + 2
const WALL_HEIGHT = 13.88
const WAKE_RISE = .69, WAKE_BOOST = 1.32
function breakers() {
  const grid = new T.BufferGeometry()
  const index = [], spray = [], shape = []
  for (const side of [-1, 1]) {
    for (let i = 0; i <= ROWS; i++) {
      for (let j = 0; j <= COLS; j++) {
        const a = shape.length / 3, b = a + COLS + 1
        const u = j <= 22 ? j / 22 : j <= 32 ? 1 + (j - 22) / 10 : 3 + (j - 33) / 5
        shape.push(u, i * .5 - BACK, side)
        if (i < ROWS && j < COLS && j !== 32) {
          const target = j < 32 ? index : spray
          target.push(a, b, a + 1, a + 1, b, b + 1)
        }
      }
    }
  }
  grid.setIndex(index.concat(spray))
  grid.addGroup(0, index.length, 0)
  grid.addGroup(index.length, spray.length, 1)
  grid.setAttribute('shape', new T.Float32BufferAttribute(shape, 3))
  grid.setAttribute('position', new T.BufferAttribute(new Float32Array(shape.length), 3).setUsage(T.DynamicDrawUsage))
  grid.setAttribute('across', new T.BufferAttribute(new Float32Array(shape.length / 3 * 2), 2).setUsage(T.DynamicDrawUsage))
  grid.setAttribute('surge', new T.BufferAttribute(new Float32Array(shape.length / 3 * 4), 4).setUsage(T.DynamicDrawUsage))
  return grid
}

function depth(world, x, z) {
  return shoreDistance(world.at(x, z)?.grid, x, z)
}

export class WaterWalls {
  constructor() {
    this.path = Array.from({ length: HISTORY }, () => new T.Vector3())
    this.last = new T.Vector3()
    this.u = {
      age: env.age, low: env.low, high: env.high, blueHour: env.blueHour, sun: env.sun, hero: env.hero,
      waves: { value: waveTexture() }, time: { value: 0 }, travel: { value: 0 },
      height: { value: 0 }, span: { value: 0 }, power: { value: 0 }, cool: { value: 0 },
      boost: { value: 0 }, drive: { value: 0 },
    }
    const material = {
      uniforms: this.u, vertexShader, fragmentShader,
      side: T.DoubleSide, forceSinglePass: true, transparent: true,
      // Surface depth clips the light trail, but keep the exposure channel
      // from the underlying scene for the final speed pass.
      blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    }
    // Transparent spray must draw after both solid faces without occluding
    // their crests or other droplets through empty parts of the sheet.
    const layers = material => [
      new T.ShaderMaterial(material),
      new T.ShaderMaterial({ ...material, depthWrite: false }),
    ]
    this.ocean = layers(material)
    this.wake = layers({ ...material, vertexShader: surgeVertex, fragmentShader: surgeFragment })
    this.mesh = new T.Mesh(breakers(), this.ocean)
    this.mesh.frustumCulled = false
    this.reset()
  }
  reset() {
    this.mesh.visible = false
    this.leftHeight = this.rightHeight = 0
    this.wakeLevel = this.wakeRise = 0
    this.mesh.material = this.ocean
    this.elapsed = 0
    this.strike = -1
    this.side = 0
    this.level = this.count = this.index = this.offset = 0
    this.u.time.value = this.u.travel.value = this.u.power.value = 0
  }
  // Track the travelled centreline at unit intervals even on slow frames.
  // The third component is the game's continuous (unwrapped) heading.
  record(p, moved, wet) {
    const pulse = this.side * (1 - smooth(.012, .115, this.elapsed - this.strike))
    const stamp = this.elapsed
    const contact = +wet
    const last = this.last
    if (!this.count) {
      last.set(p.x, p.z, p.yaw)
      Object.assign(last, { stamp, pulse, contact })
      Object.assign(this.path[0].copy(last), { stamp, pulse, contact })
      this.index = this.count = 1
      return
    }
    // Keep the original time of passage when the runner stops. Each
    // cross-section continues to spread out from its own point of impact.
    if (!moved) return
    const total = this.offset + moved
    const steps = Math.floor(total)
    for (let i = 1; i <= steps; i++) {
      const t = (i - this.offset) / moved
      const row = this.path[this.index].set(mix(last.x, p.x, t), mix(last.y, p.z, t), mix(last.z, p.yaw, t))
      row.stamp = mix(last.stamp, stamp, t)
      row.pulse = mix(last.pulse, pulse, t)
      row.contact = mix(last.contact, contact, t)
      this.index = (this.index + 1) % HISTORY
      this.count = Math.min(HISTORY, this.count + 1)
    }
    last.stamp = stamp
    last.pulse = pulse
    last.contact = contact
    this.offset = total - steps
    last.set(p.x, p.z, p.yaw)
  }
  update(world, p, dt, moved, reduced = false, aspect = 1, stepSide = null) {
    if (!hasLiquidWater(p.age)) {
      if (this.count) this.reset()
      return
    }
    if (!dt) return
    const water = world.at(p.x, p.z)?.grid
    const wet = moved > 0 && !p.blocked && !p.wall && !p.air && shoreDistance(water, p.x, p.z) > 0
    if (!wet && !this.count) return
    this.level = clamp(this.level + dt * (wet ? 3.8 : -1.42))
    if (!this.level) {
      this.reset()
      return
    }
    this.elapsed += dt
    if (wet) {
      const wall = usesWaterWall(p.game, water.inland)
      // Start the split at roughly the outgoing crest height, then use
      // the normal entry ramp. Keep the path intact through the switch.
      if (wall && this.mesh.material === this.wake) this.level = Math.min(this.level, .26)
      this.mesh.material = wall ? this.ocean : this.wake
      if (stepSide !== null) {
        this.strike = this.elapsed
        this.side = stepSide ? -1 : 1
      }
    }
    const trailing = this.mesh.material === this.wake
    this.record(p, moved, wet)
    const u = this.u
    const speed = smooth(42, 82, p.v)
    const power = u.power.value = smooth(0, 1, this.level)
    u.time.value += dt * (reduced ? .26 : 1)
    // At extreme speeds retain some surface motion between rendered frames.
    const travel = trailing ? Math.min(moved, 61 * dt) : moved
    u.travel.value += travel * (reduced ? .015 : .1)
    const surgeHeight = trailing ? wakeBoost(p.v) : 0
    const boost = u.boost.value = reduced ? 0 : surgeHeight
    const drive = u.drive.value = trailing && !reduced ? wakeDrive(p.v) : 0
    const height = trailing ? .61 + WAKE_RISE * speed + WAKE_BOOST * boost + 1.35 * drive : WALL_HEIGHT
    u.height.value = height * (reduced ? .21 : 1)
    const framing = .63 + .37 * smooth(.44, 1.4, aspect)
    u.span.value = (3.2 + 1.95 * speed) * framing
    u.cool.value = smooth(140, 355, p.game)
    this.mesh.position.set(p.x, 0, p.z)
    const { position, across, surge } = this.mesh.geometry.attributes
    const history = this.offset + this.count - 1
    const curve = (p.turn || 0) * Math.min(.018, 1.25 / p.v)
    const release = this.elapsed - this.last.stamp
    let left = 0, right = 0
    // The shared wake only displaces water behind the feet.
    for (let i = 0; i <= ROWS; i++) {
      const d = i * .5 - BACK
      const envelope = smooth(-BACK, -14, d) * (1 - smooth(-1, FRONT, d))
      let x, z, yaw, age = release, pulse = 0, contact = 0
      if (d < 0) {
        const back = Math.min(-d, history)
        const cursor = back === history ? this.count : back < this.offset ? back / this.offset : 1 + back - this.offset
        const k = Math.floor(cursor), f = cursor - k
        const a = k ? this.path[(this.index + HISTORY - k) % HISTORY] : this.last
        const b = f ? this.path[(this.index + HISTORY - k - 1) % HISTORY] : a
        x = mix(a.x, b.x, f)
        z = mix(a.y, b.y, f)
        yaw = mix(a.z, b.z, f)
        if (trailing) {
          age = this.elapsed - mix(a.stamp, b.stamp, f)
          pulse = mix(a.pulse, b.pulse, f)
          contact = mix(a.contact, b.contact, f)
        }
      } else {
        // A short bow wave leads the feet, bending gently into a turn.
        yaw = p.yaw + d * curve
        x = p.x + d * Math.sin(p.yaw + .5 * d * curve)
        z = p.z - d * Math.cos(p.yaw + .5 * d * curve)
      }
      const rx = Math.cos(yaw), rz = Math.sin(yaw)
      const grid = world.at(x, z)?.grid
      const current = trailing ? Math.max(0, currentAt(grid, x, z)) : 0
      const center = shoreDistance(grid, x, z)
      let radius = 0, row = envelope * smooth(0, 5, history + Math.min(0, d))
      if (trailing) {
        // A short impulse, then a spreading front slowed by the water
        // it entrains. Distance and time both contribute, even at rest.
        const spread = (.65 + .21 * speed + .27 * boost) * Math.max(0, -d) + 5.8 * age
        radius = .12 + framing * spread / (1 + .138 * spread / (1 + .28 * boost))
        // Feather the leading edge as the last toe-off spreads and subsides.
        const tip = smooth(0, .68 + Math.min(2.7, 12 * release), -d)
        row *= tip * contact * mix(1, .78, current) * smooth(0, 4, center)
          * (1 - smooth(.12, .63, age)) * (1 - smooth(4 + 5 * boost, Math.min(BACK, 32 + 12 * boost), -d))
      } else row *= smooth(0, 17, center)
      for (let k = 0; k < 2; k++) {
        const sx = k ? rx : -rx, sz = k ? rz : -rz
        const near = trailing ? radius : 5, far = trailing ? 1.42 * radius + .45 : 11
        const shore = row > 0 ? Math.min(depth(world, x + sx * near, z + sz * near),
          depth(world, x + sx * far, z + sz * far)) : 0
        const lift = row * smooth(0, trailing ? 3 : 12, shore)
        if (k) right = Math.max(right, lift)
        else left = Math.max(left, lift)
        const base = (k * (ROWS + 1) + i) * (COLS + 1)
        for (let j = 0; j <= COLS; j++) {
          position.setXYZ(base + j, x - p.x, lift, z - p.z)
          across.setXY(base + j, sx, sz)
          if (trailing) surge.setXYZW(base + j, radius, current, pulse, Math.max(0, center))
        }
      }
    }
    this.mesh.visible = Math.max(left, right) * power > .002
    // Drive the bed from the crest still on water. Keep the sound independent
    // of the reduced-motion height cap and limit the mix at light speed.
    this.wakeLevel = wet && trailing ? power * (left + right) * .5 : 0
    this.wakeRise = trailing ? clamp((WAKE_RISE * speed + WAKE_BOOST * surgeHeight) / (WAKE_RISE + WAKE_BOOST)) : 0
    // Only the split should trigger the opening impact.
    const scale = trailing ? 0 : power * u.height.value
    this.leftHeight = left * scale
    this.rightHeight = right * scale
    if (this.mesh.visible) {
      position.needsUpdate = across.needsUpdate = true
      if (trailing) surge.needsUpdate = true
    }
  }
}

const vertexShader = `
attribute vec3 shape;
attribute vec2 across;
uniform float time,travel,height,span,power;
uniform sampler2D waves;
varying vec4 v;
varying vec3 pos;
void main(){
  float u=shape.x, d=shape.y, side=shape.z;
  float t=min(u,1.), outer=u>2.5 ? 0. : max(0.,u-1.);
  float phase=travel+d+side*32.;
  // Keep the large breakers steady as the surface races past them.
  vec2 drift=vec2(.026,.013*side)*(d+.18*travel)+vec2(.29*side,.1*t-.043*time);
  vec3 swell=textureLod(waves,drift,3.).rgb-.5;
  vec3 rough=textureLod(waves,vec2(phase*.042+side*.15,.14*t-.09*time)+.05*swell.rg,2.).rgb-.5;
  float energy=position.y*power;
  float h=height*energy*(1.+.35*swell.b+.19*rough.b);
  float y=pow(sin(t*1.570796),2.6)*(1.-smoothstep(0.,1.,outer));
  float width=span*(.23+.77*power)*(.56+.44*(1.-smoothstep(0.,22.,d)));
  float bow=width*(.10+.90*(1.-pow(1.-t,2.5)));
  bow*=1.+.08*swell.g+.08*rough.b;
  float lip=.16*sin(t*3.14159)-.084*smoothstep(.75,1.,t);
  // Spray carries outward momentum from the foot of the breaker. Lean
  // the crest outward without widening its footprint at the waterline.
  float fan=.29*height*energy*smoothstep(.12,.91,t)*(1.-outer);
  float lateral=bow+fan+h*(lip+.058*rough.r+.026*swell.r)+outer*(5.+h*.31);
  // A torn sheet lifts off each crest and breaks into airborne droplets.
  if(u>2.5){
    float spray=u-3.;
    lateral-=h*(.005+spray*(.063+.10*rough.g));
    y=.93+spray*(.42+.25*rough.b);
  }
  pos=vec3(position.x,h*y-.063,position.z)+vec3(across.x,0.,across.y)*lateral;
  v=vec4(phase,u,energy,side);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
}`

const fragmentShader = `
uniform sampler2D waves;
uniform float time,cool;
varying vec4 v;
varying vec3 pos;
void main(){
  float u=v.y, energy=v.z;
  if(energy<.002)discard;
  if(u>2.5){
    float rise=u-3.;
    vec2 at=vec2(v.x*.13,(rise-.84*time)*.36);
    vec4 a=texture2D(waves,at);
    vec4 b=texture2D(waves,at*2.7+.14*a.rg);
    vec4 flakes=texture2D(waves,at*8.4+b.rg*.13);
    float burst=a.b*.4+b.b*.33+flakes.b*.27;
    float cutoff=rise+.32-1.14*burst;
    float mist=.46*(1.-smoothstep(-.31,.44,cutoff));
    float spray=1.-smoothstep(-.11,.09,cutoff-.47*(flakes.a-.4));
    float alpha=(mist+spray*.79)*smoothstep(0.,.14,rise)*(1.-smoothstep(.71,1.,rise));
    gl_FragColor=vec4(.83,.98,1.,alpha*smoothstep(.03,.55,energy));
    return;
  }
  float rim=1.-abs(1.-u);
  vec2 uv=vec2(v.x*.043+v.w*.26,u*.45-time*.21);
  vec4 surge=texture2D(waves,uv);
  vec4 chop=texture2D(waves,uv*vec2(2.7,1.65)+.089*surge.rg+vec2(.04,-.1)*time);
  vec4 fine=texture2D(waves,uv*vec2(7.4,5.2)+.09*chop.rg+vec2(0.,-.4)*time);
  float light=.42*surge.b+.32*chop.b+.26*fine.b;
  float lace=.46*fine.a+.32*chop.a+.22*surge.a;
  float crest=smoothstep(.71,1.,rim+.32*(light-.47)+.24*(lace-.45));
  float foot=1.-smoothstep(.15,.42,u+.25*(light-.45)+.043*(lace-.48));
  float foam=crest+.78*foot+.34*smoothstep(.53,.86,light)*lace;
  // Shear small ripples up and along the face. Stronger reflections on
  // the curved lip break up the silhouette without an extra scene pass.
  vec2 flow=vec2(v.x*.16+u*1.45,u*.92-time*.59);
  vec4 eddy=texture2D(waves,flow+.067*surge.rg+.041*chop.rg);
  float streak=smoothstep(.57,.8,.54*eddy.b+.34*chop.b+.12*fine.b);
  vec4 froth=texture2D(waves,flow*vec2(4.1,2.6)+.1*eddy.rg);
  foam+=streak*.46+.14*eddy.a*smoothstep(.38,.8,light);
  foam+=.72*foot*(froth.b-.39)+.28*smoothstep(.3,.7,foot)*froth.a;
  float film=smoothstep(.31,.9,rim);
  vec3 deep=mix(vec3(.015,.22,.36),vec3(.016,.095,.25),cool);
  vec3 sea=mix(vec3(.04,.69,.75),vec3(.018,.45,.67),cool);
  vec3 col=mix(deep,sea,clamp(.62*rim+1.7*(light-.35),0.,1.));
  col+=vec3(.03,.39,.27)*film*(.37+light);
  col*=.8+.38*eddy.b;
  col+=vec3(.13,.33,.32)*smoothstep(.51,.85,eddy.r)*light;
  float caustic=smoothstep(.56,.83,.54*chop.r+.22*surge.g+.24*fine.r);
  col+=vec3(.18,.53,.58)*caustic*(.28+film);
  col=mix(col,vec3(.84,.98,1.),clamp(foam*(.54+.66*light+.105*lace),0.,1.));
  float alpha=smoothstep(.0,.15,energy)*(1.-smoothstep(1.3,1.95,u));
  float wash=smoothstep(.0,.28,pos.y+.13*(light-.5)+.18*(froth.b-.5));
  alpha*=wash;
  gl_FragColor=vec4(col,alpha);
}`
