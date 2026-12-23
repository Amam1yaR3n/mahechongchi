import * as T from 'three'
import { clamp, mix, random } from './rules.js'
import { smooth } from './motion.js'
import { feedbackAt, hasFrozenWater } from './surface.js'
import { shoreDistance } from './terrain.js'
import { env } from './graphics.js'
import { turbulence } from './dust.js'

// From the compressed track, over the rolling lip, to undisturbed snow.
const PROFILE = [[0, 0], [.16, .16], [.37, .53], [.54, .85], [.69, .96],
  [.84, 1], [.98, .86], [1.05, .57], [1.2, .23], [1.56, 0]]
const ROWS = 64, COLS = PROFILE.length, STEP = .6, LIFE = .53
const SPRAY = 768

function layer(scene, geometry, uniforms, vertexShader, fragmentShader) {
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, side: T.DoubleSide, forceSinglePass: true,
    transparent: true, depthWrite: false,
    // Preserve the exposure channel for the speed pass.
    blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
  }))
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)
  return mesh
}

function banks(scene, uniforms) {
  const g = new T.BufferGeometry()
  const index = []
  for (let i = 0; i < ROWS - 1; i++) for (let j = 0; j < 2 * COLS; j++) {
    if (j % COLS === COLS - 1) continue
    const a = i * 2 * COLS + j, b = a + 2 * COLS
    index.push(a, a+1, b, b, a+1, b+1)
  }
  g.setIndex(index)
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(ROWS * COLS * 6), 3).setUsage(T.DynamicDrawUsage))
  g.setAttribute('profile', new T.BufferAttribute(new Float32Array(ROWS * COLS * 8), 4).setUsage(T.DynamicDrawUsage))
  return layer(scene, g, uniforms, `
    attribute vec4 profile;
    varying vec4 bank;
    void main(){
      bank=profile;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`, `
    uniform sampler2D field;
    uniform float blueHour;
    varying vec4 bank;
    void main(){
      float u=bank.x;
      vec2 uv=vec2(bank.z*.072,(u-bank.w*2.2)*.58);
      float rolling=texture2D(field,uv).r-.5;
      float powder=texture2D(field,uv*3.4+rolling*.36).r-.5;
      float grain=texture2D(field,uv*13.+powder*.16).r-.5;
      float dust=rolling*.87+powder*.51+grain*.27;
      float crest=smoothstep(.12,.85,u+dust*.28);
      float shade=clamp(.16+crest*.82+dust-.4*smoothstep(.81,1.26,u),0.,1.);
      vec3 col=mix(vec3(.23,.47,.72),vec3(.98,1.,1.),shade);
      col*=mix(vec3(1.),vec3(.53,.72,.98),blueHour);
      float veil=smoothstep(.0,.23,u)*(1.-smoothstep(.65,1.51,u));
      float edge=smoothstep(.0,.44,1.13-u+dust);
      gl_FragColor=vec4(col,bank.y*veil*mix(.3,1.,edge)*clamp(.95+dust,0.,1.));
    }`)
}

// Detached powder drifts beyond the solid crest. Granules follow short
// ballistic arcs, while the lighter clouds slow down and expand.
function spray(scene, uniforms) {
  const quad = new T.PlaneGeometry(2, 2)
  const g = new T.InstancedBufferGeometry()
  g.setIndex(quad.index)
  g.setAttribute('position', quad.attributes.position)
  for (const name of ['birth', 'drift'])
    g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(SPRAY*4), 4).setUsage(T.DynamicDrawUsage))
  const mesh = layer(scene, g, uniforms, `
    attribute vec4 birth, drift;
    uniform float clock;
    varying vec4 cloud;
    varying float opacity;
    void main(){
      float age=clock-birth.w;
      bool mist=drift.w>.18;
      float t=age/(mist ? .48 : .36);
      if(t>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 p=birth.xyz+drift.xyz*age*(mist ? 1.-.51*t : 1.);
      p.y-=(mist ? 9. : 21.)*age*age;
      vec4 eye=viewMatrix*vec4(p,1.);
      float radius=drift.w*(mist ? .42+1.6*sqrt(t) : 1.-.65*t);
      eye.xy+=position.xy*radius;
      gl_Position=projectionMatrix*eye;
      float seed=fract(birth.x*.49+birth.z*.12);
      cloud=vec4(position.xy,t,seed);
      opacity=smoothstep(1.8,4.5,-eye.z)*smoothstep(0.,.13,t)*(1.-smoothstep(.33,1.,t))*(mist ? .39 : 1.);
      if(!mist)cloud.w=-1.;
    }`, `
    varying vec4 cloud;
    varying float opacity;
    uniform sampler2D field;
    uniform float blueHour;
    void main(){
      float d=dot(cloud.xy,cloud.xy);
      float shade=1., alpha=1.-smoothstep(.36,1.,d);
      if(cloud.w>=0.){
        vec2 uv=cloud.xy*.38+cloud.w+vec2(.0,-.4*cloud.z);
        float n=texture2D(field,uv).r-.5;
        float detail=texture2D(field,uv*4.+n*.27).r-.5;
        alpha*=smoothstep(.04,.86,.67-d+1.65*n+.62*detail);
        shade=.91+.14*cloud.y+.4*n+.23*detail;
      }
      vec3 c=mix(vec3(.91,.98,1.),vec3(.62,.8,1.),blueHour);
      gl_FragColor=vec4(c*shade,opacity*alpha);
    }`)
  mesh.renderOrder = 1
  return mesh
}

export class SnowWave {
  constructor() {
    // Keep the snow in focus after the long exposure, using the same
    // camera and depth as the hills, animal silhouettes and trees.
    this.scene = new T.Scene()
    this.clock = { value: 0 }
    const uniforms = { clock: this.clock, field: { value: turbulence() }, blueHour: env.blueHour }
    this.mesh = banks(this.scene, uniforms)
    this.spray = spray(this.scene, uniforms)
    this.rows = Array.from({ length: ROWS }, () => ({}))
    this.reset()
  }
  get visible() {
    return this.mesh.visible || this.spray.visible
  }
  reset() {
    this.leftHeight = this.rightHeight = 0
    this.clock.value = this.until = this.next = this.count = this.remainder = this.travel = 0
    this.mesh.visible = this.spray.visible = this.join = false
    this.spray.geometry.instanceCount = 0
    this.mesh.geometry.setDrawRange(0, 0)
    this.rng = random(114, 607)
  }
  scatter(world, row, side) {
    const { x, z, dx, dz, born, strength, speed, narrow } = row
    const X = x - dz*side, Z = z + dx*side
    if (shoreDistance(world.at(X,Z)?.grid, X, Z) > -1) return
    const floor = world.height(X, Z)
    const g = this.spray.geometry
    const { birth, drift } = g.attributes
    const r = this.rng
    for (let k = 0; k < 5; k++) {
      const i = this.next++ % SPRAY
      const kick = side*narrow*(10 + r()*15 + speed*.1)*(1-.21*side*row.turn)
      const carry = speed*(.08+.29*r())
      const rise = (k === 0 ? 20 + r()*6 : 8 + r()*21) * strength * (1-.22*side*row.turn)
      const radius = k === 0 ? .93+.68*r() : .016+.066*r()**3
      birth.setXYZW(i, X, floor+.16, Z, born)
      drift.setXYZW(i, dx*carry-dz*kick, rise, dz*carry+dx*kick, radius)
    }
    birth.needsUpdate = drift.needsUpdate = true
    g.instanceCount = Math.min(SPRAY, this.next)
    this.until = born + .48
    this.spray.visible = true
  }
  update(world, p, dt, moved, reduced = false, aspect = 1.78) {
    if (!hasFrozenWater(p.age)) {
      if (this.visible || this.join) this.reset()
      return
    }
    if (!dt) return
    const now = this.clock.value += dt
    if (this.spray.visible && now >= this.until) {
      this.spray.visible = false
      this.next = this.spray.geometry.instanceCount = 0
    }
    const contact = moved > 0 && !p.blocked && !p.wall && !p.air && p.game >= 120 &&
      feedbackAt(world.at(p.x,p.z), p.x, p.z)?.id === 'snow'
    if (contact) {
      const dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw)
      const power = smooth(46, 120, p.v)
      const strength = (.83+.42*power) * (.46+.54*smooth(120, 154, p.game)) * (reduced ? .35 : 1)
      const narrow = mix(.58, 1, smooth(.45, 1.15, aspect))
      const lead = Math.min(11, p.v*.087)
      const X = p.x + dx*lead, Z = p.z + dz*lead
      // Sample the moving front by distance; a sharp turn sweeps an arc
      // even if the feet themselves have only moved a short distance.
      const lastX = this.join ? this.lastX : X - dx*moved
      const lastZ = this.join ? this.lastZ : Z - dz*moved
      const length = Math.hypot(X-lastX, Z-lastZ)
      this.remainder += length
      while (this.remainder >= STEP) {
        this.remainder -= STEP
        const t = 1 - this.remainder / length
        const row = this.rows.pop()
        this.rows.unshift(row)
        row.x = mix(lastX, X, t)
        row.z = mix(lastZ, Z, t)
        row.dx = dx
        row.dz = dz
        row.born = now - (1-t)*dt
        row.strength = strength
        row.turn = p.turn || 0
        row.speed = p.v
        row.narrow = narrow
        row.along = this.travel += STEP
        row.join = this.join
        row.sinceStart = this.join ? this.rows[1].sinceStart + 1 : 0
        this.join = true
        this.count = Math.min(ROWS, this.count+1)
        if (!reduced && shoreDistance(world.at(row.x,row.z)?.grid, row.x, row.z) < 0) {
          this.scatter(world, row, -1)
          this.scatter(world, row, 1)
        }
      }
      this.lastX = X
      this.lastZ = Z
    } else {
      this.remainder = 0
      this.join = false
    }
    this.shape(world, now)
  }
  shape(world, now) {
    this.leftHeight = this.rightHeight = 0
    while (this.count && now - this.rows[this.count-1].born > LIFE) this.count--
    this.mesh.visible = this.count >= 2
    if (!this.mesh.visible) return
    const g = this.mesh.geometry
    const { position, profile } = g.attributes
    let index = 0, fromTip = 0
    for (let i = 0; i < this.count; i++) {
      const { x,z,dx,dz,born,strength,speed,narrow,along,turn } = this.rows[i]
      const age = now - born
      const rise = smooth(0, Math.min(.105, 12/speed), age)
      // Feather the last few metres on either side of a jump, stop or
      // shoreline. Both end rows have zero opacity across a gap.
      if (i && !this.rows[i-1].join) fromTip = 0
      const taper = smooth(0, 6, Math.min(fromTip++, this.rows[i].sinceStart, this.count-1-i))
      const amp = strength*rise*taper*(1-smooth(.12,LIFE,age))
      for (const side of [-1,1]) {
        // A turn throws more of the moving snow to the outside.
        const load = 1 - .25*side*turn
        const width = narrow*(.64+1.75*amp*load)
        const spread = side*narrow*(.52 + Math.min(22,speed*.19)*age*load)
        const X = x - dz*spread, Z = z + dx*spread
        const endX = X - dz*width*side*1.56, endZ = Z + dx*width*side*1.56
        const floor = world.height(X,Z), outer = world.height(endX,endZ)
        const coast = Math.max(shoreDistance(world.at(X,Z)?.grid,X,Z),
          shoreDistance(world.at(endX,endZ)?.grid,endX,endZ))
        const depth = smooth(0,2,-coast)
        const ripple = .24*Math.sin(along*1.34+side*1.6-age*14)+.12*Math.sin(along*3.21+side)
        const height = amp*depth*load*(2.37+ripple)
        // Use the actual crest after shoreline clipping and turn loading.
        if (side < 0) this.leftHeight = Math.max(this.leftHeight, height)
        else this.rightHeight = Math.max(this.rightHeight, height)
        const fade = smooth(0,.52,height) * taper * (1-smooth(.26,LIFE,age))
        for (const [u,h] of PROFILE) {
          const t = u/1.56
          position.setXYZ(index, mix(X,endX,t), mix(floor,outer,t)+h*height-.055, mix(Z,endZ,t))
          profile.setXYZW(index++, u, fade, along + side*32, age)
        }
      }
    }
    position.needsUpdate = profile.needsUpdate = true
    g.setDrawRange(0,(this.count-1)*2*(COLS-1)*6)
  }
}
