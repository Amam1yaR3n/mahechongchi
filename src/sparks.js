import * as T from 'three'
import { random } from './rules.js'

const LIMIT = 384
// Keep capacity for direct contact even on a street of simultaneous breaks.
const WAVE_BURST = 120, WAVE_RATE = 360

// One batch of short ballistic traces and local light at the point of contact.
// Project the two ends independently so even glancing strikes have depth.
export class Sparks {
  constructor(clock) {
    const g = new T.InstancedBufferGeometry()
    const quad = new T.PlaneGeometry(2, 2)
    g.setIndex(quad.index)
    g.setAttribute('position', quad.attributes.position)
    for (const key of ['birth', 'launch', 'tint']) {
      const a = new T.InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4)
      g.setAttribute(key, a.setUsage(T.DynamicDrawUsage))
    }
    this.clock = clock
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      uniforms: { clock }, vertexShader, fragmentShader,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      side: T.DoubleSide, forceSinglePass: true,
    }))
    this.mesh.frustumCulled = false
    this.reset()
  }
  reset() {
    this.waveBudget = WAVE_BURST
    this.lastTime = 0
    this.mesh.visible = false
    this.next = this.until = this.mesh.geometry.instanceCount = 0
  }
  update(time) {
    this.waveBudget = Math.min(WAVE_BURST, this.waveBudget + WAVE_RATE * (time - this.lastTime))
    if (this.mesh.visible && time >= this.until) this.reset()
    this.lastTime = time
  }
  // One contact glint, then a diminishing fan of grit leaving the toe.
  // Use the same birth times even when a frame covers most of the kick.
  scrape(from, to, t0, t1, start, yaw, power, low, light = false) {
    const g = this.mesh.geometry, { birth, launch, tint } = g.attributes
    const dx = Math.sin(yaw), dz = -Math.cos(yaw)
    const count = light ? Math.ceil((8+22*power)*(low ? .55 : 1)) : low ? 22 : 44
    const first = Math.ceil(t0*count/.068), last = Math.min(count, Math.ceil(t1*count/.068))
    if (first >= last) return
    const scale = light ? .21+.58*power : .7 + .72*power
    for (let j = first; j < last; j++) {
      const t = j*.068/count, u = (t-t0)/(t1-t0)
      const i = this.next++ % LIMIT
      const r = random(j, 279)
      const kick = (j%2 ? -1 : 1)*(9+32*r())*scale
      const back = (9+21*r())*scale
      birth.setXYZW(i, from.x+(to.x-from.x)*u, .052+Math.max(0,from.y+(to.y-from.y)*u),
        from.z+(to.z-from.z)*u, start+t)
      launch.setXYZW(i, -dx*back-dz*kick, (light ? scale : 1)*(1.5+10*r()), -dz*back+dx*kick, j ? .084+.065*r() : .07)
      tint.setXYZW(i, 1, .44+.39*r(), .14, j ? (.045+.073*r())*scale*(1-.55*j/count) : -1.69*scale)
    }
    this.until = Math.max(this.until, start+.22)
    birth.needsUpdate = launch.needsUpdate = tint.needsUpdate = true
    g.instanceCount = Math.min(LIMIT, this.next)
    this.mesh.visible = true
  }
  // A pressure strike sends one dimmer fan down the struck side. Direct
  // impacts keep both fans and never consume the pressure allowance.
  burst(x, y, z, dx, dz, speed, scale, metal, glass, waveSide = 0) {
    const g = this.mesh.geometry, { birth, launch, tint } = g.attributes
    const count = waveSide ? (metal ? 14 : glass ? 11 : 5)
      : Math.round((metal ? 54 : glass ? 32 : 14) * scale)
    if (waveSide) {
      if (this.waveBudget < count + 1) return
      this.waveBudget -= count + 1
    }
    const r = random(x * 273, z * 139)
    for (let j = 0; j <= count; j++) {
      const i = this.next++ % LIMIT
      const side = waveSide || (j % 2 ? -1 : 1)
      const offset = j ? side * r() * .42 * scale : 0
      const kick = side * (7 + 27 * r()) * scale * (waveSide ? 1.23 : 1)
      const carry = waveSide ? speed * (.35 + .65 * r()) : speed ? speed * (.48 + .58 * r()) : -2 - 3 * r()
      const rise = (r() - (waveSide && metal ? .12 : .3)) * (waveSide ? 32 : metal ? 23 : 29) * scale
      const life = j ? .12 + r() * .23 + (waveSide ? .065 : 0) : .115
      const start = this.clock.value + (j ? r() ** 3 * .045 : 0)
      birth.setXYZW(i, x - dz * offset, y + offset * (r() - .5), z + dx * offset, start)
      launch.setXYZW(i, dx * carry - dz * kick, rise, dz * carry + dx * kick, life)
      // Negative width selects the soft contact light in the same draw.
      const width = j ? (.042 + .082 * r() ** 2) * scale : -scale * 2.4
      const light = waveSide ? (j ? .66 : .46) : 1
      if (glass && j % 4 !== 1) tint.setXYZW(i, .36 * light, .81 * light, light, width)
      else tint.setXYZW(i, light, (.32 + r() * .34) * light, (metal ? .045 : .21) * light, width)
      this.until = Math.max(this.until, start + life)
    }
    birth.needsUpdate = launch.needsUpdate = tint.needsUpdate = true
    g.instanceCount = Math.min(LIMIT, this.next)
    this.mesh.visible = true
  }
}

const vertexShader = `
attribute vec4 birth, launch, tint;
uniform float clock;
varying vec4 shade;
varying vec3 shape;
void main(){
  float t=clock-birth.w, age=t/launch.w;
  if(age<0. || age>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  shape=vec3(position.xy,tint.w);
  vec4 eye=viewMatrix*vec4(birth.xyz,1.);
  // At the leading front (30–50 m away) a normal spark would project
  // to a fraction of a pixel. Widen and expose distant traces for longer.
  // Red or blue carries the peak light level, unity for direct hits.
  float intensity=max(tint.r,tint.b);
  float farHit=(1.-step(.99,intensity))*smoothstep(4.,36.,-eye.z);
  if(tint.w<0.){
    eye.xy+=position.xy*(-tint.w)*(1.+1.1*farHit)*vec2(1.45,.78)*(.63+.65*age);
  }else{
    // A short shutter at the leading tip leaves a tapered, cooling tail.
    float u=.5+.5*position.x;
    float s=max(0.,t-(1.-u)*min(t,(.035+.065*farHit)*(1.-.68*age)));
    vec3 v=launch.xyz;
    eye.xyz+=mat3(viewMatrix)*(v*s-vec3(0.,16.*s*s,0.));
    vec3 dir=mat3(viewMatrix)*(v-vec3(0.,32.*s,0.));
    vec2 axis=dir.xy-dir.z*eye.xy/min(-.01,eye.z);
    eye.xy+=vec2(-axis.y,axis.x)/max(.01,length(axis))*position.y*tint.w*(1.+7.4*farHit);
  }
  shade=vec4(tint.rgb/intensity,intensity*(1.-age)*smoothstep(.75,2.7,-eye.z));
  gl_Position=projectionMatrix*eye;
}`
const fragmentShader = `
varying vec4 shade;
varying vec3 shape;
void main(){
  vec2 p=shape.xy;
  float y=p.y*p.y;
  if(shape.z<0.){
    float glow=exp(-dot(p,p)*6.);
    float glint=exp(-y*560.-p.x*p.x*4.);
    gl_FragColor=vec4(shade.rgb*(.83*glow+.7*glint),shade.a*shade.a);
  }else{
    float u=.5+.5*p.x;
    float core=exp(-y*38./(.23+.77*u));
    float tail=u*(1.-smoothstep(.86,1.,u));
    gl_FragColor=vec4(shade.rgb*(.42*exp(-y*4.)+2.1*core)+.64*u*core,shade.a*tail);
  }
}`
