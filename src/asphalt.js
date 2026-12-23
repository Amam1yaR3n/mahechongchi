import * as T from 'three'
import { random } from './rules.js'
import { surfaceKind } from './terrain.js'
import { surfaceFeedback } from './surface.js'
import { env } from './graphics.js'

// The two carriageways on each modern city tile end at the curbs.
export function asphaltAt(world, x, z) {
  const tile = world.at(x, z)
  return tile?.age === 0 && tile.kind === 'city' &&
    Math.min(Math.abs(x - tile.x), Math.abs(z - tile.z)) < 9.9 &&
    surfaceKind(tile, x, z) === 'city'
}

// A compact toe print, a rearward fan of cracks and loose aggregate.
const LIFE = 2.1, MAX_VERTICES = 3072
const cut = 0, lip = 1, top = 2, bevel = 3, edge = 4, bottom = 5

function makePatch(clock) {
  const g = new T.BufferGeometry()
  for (const [name, size] of [['position', 3], ['piece', 4], ['flight', 4]])
    g.setAttribute(name, new T.BufferAttribute(new Float32Array(MAX_VERTICES * size), size)
      .setUsage(T.DynamicDrawUsage))
  const mesh = new T.Mesh(g, new T.ShaderMaterial({
    uniforms: { clock, blueHour: env.blueHour, start: { value: 0 } },
    vertexShader, fragmentShader, side: T.DoubleSide, forceSinglePass: true,
    transparent: true, blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
  }))
  mesh.frustumCulled = false
  return mesh
}

export class Asphalt {
  constructor(clock, dust, sparks) {
    this.clock = clock
    this.dust = dust
    this.sparks = sparks
    this.toe = new T.Vector3()
    this.from = new T.Vector3()
    this.group = new T.Group()
    this.reset()
  }
  reset() {
    for (const mesh of this.group.children) mesh.visible = false
    this.group.visible = false
    this.next = 0
    this.last = -10
    this.emitting = false
  }
  update(time) {
    if (!this.group.visible) return
    for (const mesh of this.group.children)
      if (time - mesh.material.uniforms.start.value >= LIFE) mesh.visible = false
    this.group.visible = time - this.last < LIFE
  }
  get age() {
    return this.clock.value - this.last
  }
  // The toe can scrape across intact pavement. Keep its clock separate
  // from the fractured road patch and its screen-space pressure front.
  scrape(shoe, yaw, power, low, light = true) {
    this.emitting = true
    this.scrapeStart = this.clock.value
    this.from.copy(shoe)
    this.sampleTime = 0
    this.power = power
    this.low = low
    this.yaw = yaw
    this.light = light
  }
  // Sample the moving toe at fixed times during extension. The road mark
  // remains at the planted location and each departing spark is independent.
  follow(runner, moving) {
    if (!this.emitting) return
    if (!moving) {
      this.emitting = false
      return
    }
    runner.pushOffPoint(this.toe)
    const end = this.clock.value - this.scrapeStart
    if (end <= this.sampleTime) return
    this.sparks.scrape(this.from, this.toe, this.sampleTime, end, this.scrapeStart, this.yaw,
      this.power, this.low, this.light)
    this.from.copy(this.toe)
    this.sampleTime = end
    if (end >= .068) this.emitting = false
  }
  strike(world, p, shoe, power, reduced, low) {
    if (p.age || p.air || p.wall || power < .18 || !asphaltAt(world, p.x, p.z) ||
        !asphaltAt(world, shoe.x, shoe.z)) return false
    // Four slots cover the lifetime at the shortest rearm interval.
    const slot = this.next++ % 4
    if (!this.group.children[slot]) this.group.add(makePatch(this.clock))
    const mesh = this.group.children[slot]
    this.last = mesh.material.uniforms.start.value = this.clock.value
    mesh.visible = this.group.visible = true
    mesh.position.set(shoe.x, 0, shoe.z)
    mesh.rotation.y = -p.yaw
    const { position, piece, flight } = mesh.geometry.attributes
    const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw)
    if (!reduced && this.sparks) this.scrape(shoe, p.yaw, power, low, false)
    else this.emitting = false
    const road = (x, z) => asphaltAt(world, shoe.x + cos*x - sin*z, shoe.z + sin*x + cos*z)
    const r = random(shoe.x*173, shoe.z*241)
    let n = 0, ox = 0, oz = 0, delay = 0, vx = 0, vy = 0, vz = 0, spin = 0
    function tri(a, b, c, face) {
      for (const v of [a, b, c]) {
        position.setXYZ(n, v[0], v[1], v[2])
        piece.setXYZW(n, ox, oz, delay, face)
        flight.setXYZW(n++, vx, vy, vz, spin)
      }
    }
    // A pale broken edge borders just one side of each tapered seam.
    const scale = (.55 + .68*power) * (reduced ? .53 : 1.24)
    const propagation = reduced ? 106 : 160
    function split(x, z, angle, length, width, count, fork, noise = r) {
      let left = [x,.032,z], right = left, rim = left
      for (let i = 0; i < count; i++) {
        const a = angle + (noise()-.5)*1.14, step = length/count*(.7+.6*noise())
        x += Math.sin(a)*step
        z -= Math.cos(a)*step
        const w = width*(1-(i+.65)/count)*(.6+.7*noise())
        const point = k => [x + Math.cos(a)*w*k,.032,z + Math.sin(a)*w*k]
        const l = point(-1), h = point(1), e = point(1.44)
        if (!road(l[0], l[2]) || !road(e[0], e[2])) break
        delay = Math.hypot(x,z) / propagation
        tri(left, right, h, cut); tri(left, h, l, cut)
        tri(right, rim, e, lip); tri(right, e, h, lip)
        left = l; right = h; rim = e
        if (fork && i === 2) split(x, z, a + (r() < .5 ? -.86 : .86), length*.39, width*.52, 4, false)
      }
    }
    // Local +Z points back along the track. The loaded shoe tears the
    // surface towards the camera, with only short cracks ahead of the toe.
    for (const side of [-1, 1]) {
      split(0, 0, side*.97, 1.35*scale, .047*scale, 5, false)
      split(0, .08, side*1.92, 2.7*scale, .071*scale, 8, !low)
      split(0, .13, side*2.68, (side < 0 ? 3.65 : 2.96)*scale, .092*scale, 9, !low)
    }

    // Break a faceted slab out of a socket of exactly the same shape.
    // Velocities stay in the departure frame through subsequent turns.
    function slab(x, z, w, d, thickness, side, size) {
      const count = size === 'grit' ? 4 : 6
      const ring = [], phase = r()*.9
      for (let i = 0; i < count; i++) {
        const a = phase + i*2*Math.PI/count, radius = .77+.35*r()
        const u = x + Math.cos(a)*w*radius, v = z + Math.sin(a)*d*radius
        if (!road(u,v)) return
        ring.push([u,.034,v])
      }
      ox = x; oz = z
      delay = Math.hypot(x,z) / propagation
      const center = [x,.034,z]
      const inset = (v, f, y) => [x+(v[0]-x)*f,y,z+(v[2]-z)*f]
      if (size !== 'grit') {
        const pit = ring.map(v => inset(v,.4+.34*r(),.034))
        for (let i = 0; i < count; i++) {
          const j = (i+1)%count
          tri(center, pit[i], pit[j], cut)
          tri(pit[i], ring[i], ring[j], 6+r())
          tri(pit[i], ring[j], pit[j], 6+r())
        }
        // Hairline fractures leave the socket at its corners, including
        // where the main split would otherwise end under a lifted slab.
        if (!low && !reduced && size === 'plate') {
          const noise = random(x*175, z*63)
          for (let i = 0; i < count; i += 2) {
            const [u,,v] = ring[i]
            const a = Math.atan2(u-x,z-v)
            split(u, v, a, (.42+noise()*.72)*scale, .033*scale, 4, false, noise)
          }
          delay = Math.hypot(x,z) / propagation
        }
      }
      if (reduced || size === 'pit') return
      const big = size === 'plate'
      vx = side*(big ? 1.4+2.8*r() : 4+17*r())*scale
      vy = (big ? 3.2+2.2*r() : 4+14*r()) * scale
      vz = (big ? 1+2*r() : 5+17*r()) * scale
      spin = -side*(big ? 5+3*r() : 18+26*r())
      const crown = ring.map(v => inset(v,.91,.04))
      const base = ring.map(v => inset(v,.8+.25*r(),.03-thickness*(.62+.55*r())))
      const shoulder = ring.map(v => inset(v,1,.04-.19*thickness))
      for (let i = 0; i < count; i++) {
        const j = (i+1)%count
        tri(center, crown[i], crown[j], top)
        tri(crown[i], crown[j], shoulder[i], bevel)
        tri(shoulder[i], shoulder[j], crown[j], bevel)
        tri(shoulder[i], shoulder[j], base[i], edge)
        tri(base[i], base[j], shoulder[j], edge)
        tri([x,.03-thickness,z], base[i], base[j], bottom)
      }
    }
    slab(0, .12, .32*scale, .52*scale, 0, 0, 'pit')
    if (!reduced) for (const side of [-1, 1]) {
      if (road(side*.28, .15)) this.dust.burst(shoe.x, 0, shoe.z,
        .8*side*cos-.6*sin, .8*side*sin+.6*cos, sin, -cos, 0,
        surfaceFeedback('city', 0), .64*scale, false, 'scrape')
      const s = scale*(side < 0 ? 1 : .73)
      slab(side*.42*s, .27*s, .28*s, .46*s, .12*s, side, 'plate')
      const count = low ? 5 : 10
      for (let i = 0; i < count; i++) {
        const w = (.03+.118*r()**2)*scale
        slab(side*(.08+r()*.69)*scale, r()*.64*scale, w, w*(.75+.9*r()), w*.81, side, 'grit')
      }
    }
    mesh.geometry.setDrawRange(0,n)
    for (const attr of [position, piece, flight]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, n*attr.itemSize)
      attr.needsUpdate = true
    }
    return true
  }
}

const vertexShader = `
attribute vec4 piece, flight;
uniform float clock, start;
varying vec3 original, point;
varying float face, t;
void main(){
  t=clock-start-piece.z;
  face=piece.w;
  original=(modelMatrix*vec4(position,1.)).xyz;
  vec3 p=position;
  if(face>=2. && face<=5.){
    float age=max(0.,t);
    vec3 d=position-vec3(piece.x,0.,piece.y);
    float a=flight.w*age;
    vec3 axis=normalize(vec3(.57*sin(piece.x*4.),.36*cos(piece.y*5.),1.));
    d=d*cos(a)+cross(axis,d)*sin(a)+axis*dot(axis,d)*(1.-cos(a));
    // At full speed the scene lens stretches the road by several times.
    // Keep the trajectory, but let the airborne pieces retain their shape.
    float stretch=abs((projectionMatrix*modelViewMatrix[2]).w);
    d.z/=mix(1.,max(1.,sqrt(stretch)),smoothstep(.005,.035,age));
    p=vec3(piece.x,0.,piece.y)+d+flight.xyz*age/(1.+1.25*age);
    p.y-=32.*age*age;
  }
  point=(modelMatrix*vec4(p,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}`

const fragmentShader = `
uniform float blueHour;
varying vec3 original, point;
varying float face, t;
// Sample the original road markings in the unbroken tile's coordinates.
vec2 paint(vec2 p){
  float zebra=step(abs(mod(p.x-.05,1.5)-.75),.41)*step(p.x,8.75)*step(abs(p.y-11.4),1.2);
  float stopBar=step(abs(p.x-4.86),4.45)*step(abs(p.y-13.35),.16);
  float dash=step(abs(p.x-5.),.0765)*step(abs(mod(p.y-12.8,6.)-3.),1.58)*step(14.2,p.y);
  float border=step(abs(p.x-9.42),.075)*step(10.,p.y);
  return vec2(max(max(zebra,stopBar),max(dash,border)),step(abs(p.x-.16),.063)*step(13.5,p.y));
}
void main(){
  vec3 norm=normalize(cross(dFdx(point),dFdy(point)));
  if(t<0.||point.y<.018) discard;
  vec3 cell=fract(floor(original*52.)*vec3(.1031,.103,.0973));
  cell+=dot(cell,cell.yzx+33.33);
  float grit=fract((cell.x+cell.y)*cell.z);
  vec3 sun=mix(vec3(1.,.71,.36),vec3(.46,.79,1.),blueHour);
  vec3 c=vec3(.071,.063,.093)+.052*(grit-.5);
  if(face>5.5){
    c+=vec3(.082,.084,.11)+sun*(face-6.)*.19;
  }else if(face>1.5){
    float light=.24+.76*max(0.,dot(norm,normalize(vec3(.34,.8,-.52))));
    if(face<2.5){
      vec2 p=abs(mod(original.xz+48.,96.)-48.);
      vec2 stripe=max(paint(p),paint(p.yx));
      c=mix(vec3(.32,.34,.42),vec3(.99,.94,.79),stripe.x);
      c=mix(c,vec3(1.,.71,.25),stripe.y)*(.42+.68*light);
    }else if(face<3.5) c=sun*(.39+.72*light);
    else c=vec3(.19,.18,.22)*light+sun*(.092+.22*blueHour);
    c+=.10*(grit-.5);
  }else if(face>.5) c=sun*(.35+.5*exp(-t*13.));
  gl_FragColor=vec4(c,1.-smoothstep(1.36,2.1,t));
}`
