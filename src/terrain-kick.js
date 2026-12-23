import * as T from 'three'
import { random } from './rules.js'
import { feedbackAt } from './surface.js'
import { asphaltAt } from './asphalt.js'

// The three colours are the exposed bed, the raised edge and the material
// thrown above it. Keep these in display space like the other impact passes.
function material(id, bed, rim, fleck, spread, rise, grain) {
  const rgb = hex => new T.Vector3(hex >> 16, hex >> 8 & 255, hex & 255).divideScalar(255)
  return { id, bed: rgb(bed), rim: rgb(rim), fleck: rgb(fleck), spread, rise, grain }
}
const profiles = {
  paving: material('paving', 0x353348, 0xb8afaa, 0xffefca, 1, .74, .26),
  coal: material('coal', 0x181525, 0x645963, 0xffab55, 1.13, .97, .43),
  rock: material('rock', 0x482c29, 0xcf9770, 0xffda99, 1.04, 1.1, .22),
  basalt: material('basalt', 0x250f22, 0xdd3913, 0xffda52, 1.22, 1.3, .23),
  ice: material('ice', 0x0c609d, 0x79edff, 0xf5ffff, 1.26, 1.21, .16),
  earth: material('earth', 0x522c19, 0xb57942, 0xffd78c, .99, .84, .6),
  grass: material('grass', 0x4b2a1e, 0x709633, 0xc9df69, 1.08, 1.02, .5),
  jungle: material('jungle', 0x263621, 0x228448, 0xaff460, 1.18, 1.27, .42),
  wetSand: material('wetSand', 0x844a28, 0xe4a354, 0xc7ffff, 1.24, .62, .66),
  sand: material('sand', 0xa4420b, 0xffa125, 0xffeb99, 1.16, 1.14, 1),
  snow: material('snow', 0x4373ac, 0x96d5ff, 0xffffff, 1.3, 1.22, 1),
  ash: material('ash', 0x322734, 0x826965, 0xff8441, 1.16, 1.31, .92),
}

export function kickProfile(world, x, z, age) {
  const surface = feedbackAt(world.at(x, z), x, z, age)
  if (surface?.id === 'asphalt') return asphaltAt(world, x, z) ? null : profiles.paving
  return profiles[surface?.id] ?? null
}

// 8 seams of 11 strips, plus two 6-sided chunks and 46 smaller chips.
const LIFE = 1.6, CAPACITY = 8*11*18 + 2*6*6 + 46*4*6
function patch(clock) {
  const geometry = new T.BufferGeometry()
  for (const [key, size] of [['position',3],['pivot',4],['flight',4],['tint',3]])
    geometry.setAttribute(key, new T.BufferAttribute(new Float32Array(CAPACITY*size),size).setUsage(T.DynamicDrawUsage))
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    uniforms: { clock, start: { value: 0 } }, vertexShader, fragmentShader,
    side: T.DoubleSide, transparent: true, forceSinglePass: true,
    blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
  }))
  mesh.frustumCulled = false
  return mesh
}

// The mark stays on the original terrain triangle. Only the short pressure
// front tracks the toe during extension. Three slots cover the .56s rearm.
export class TerrainKick {
  constructor(clock, dust, ice) {
    this.clock = clock
    this.dust = dust
    this.ice = ice
    this.group = new T.Group()
    this.toe = new T.Vector3()
    this.reset()
  }
  get age() { return this.clock.value - this.last }
  reset() {
    for (const mesh of this.group.children) mesh.visible = false
    this.group.visible = false
    this.profile = null
    this.next = 0
    this.last = -10
  }
  update(time) {
    if (!this.group.visible) return
    for (const mesh of this.group.children)
      if (time - mesh.material.uniforms.start.value >= LIFE) mesh.visible = false
    this.group.visible = this.group.children.some(mesh => mesh.visible)
  }
  follow(runner, moving) {
    if (moving && this.age < .07) runner.pushOffPoint(this.toe)
  }
  strike(world, p, shoe, force, reduced, low) {
    if (p.air || p.wall || p.blocked || force < .18) return false
    const style = kickProfile(world, p.x, p.z, p.age)
    if (!style || kickProfile(world, shoe.x, shoe.z, p.age) !== style) return false
    this.last = this.clock.value
    this.profile = style
    this.toe.copy(shoe)
    if (style.id === 'ice') {
      // This also suppresses the ordinary step crack during the first stride.
      this.ice.land(world, { ...p, x: shoe.x, z: shoe.z }, force, reduced)
      return true
    }
    const slot = this.next++ % 3
    if (!this.group.children[slot]) this.group.add(patch(this.clock))
    const mesh = this.group.children[slot]
    mesh.material.uniforms.start.value = this.last
    mesh.visible = this.group.visible = true
    const surface = feedbackAt(world.at(shoe.x, shoe.z), shoe.x, shoe.z, p.age)
    const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw)
    const scale = (.72+.82*force)*(reduced ? .47 : 1)
    const floor = world.height(shoe.x, shoe.z)
    const offset = world.at(shoe.x,shoe.z).kind === 'city' ? .068 : .038
    mesh.position.set(shoe.x, floor+offset, shoe.z)
    mesh.rotation.y = -p.yaw
    const sample = (x, z, lift = 0) => {
      const u = shoe.x+cos*x-sin*z, v = shoe.z+sin*x+cos*z
      if (kickProfile(world, u, v, p.age) !== style) return null
      return [x, world.height(u,v)-floor+lift, z]
    }
    const g = mesh.geometry, { position, pivot, flight, tint } = g.attributes
    const rng = random(shoe.x*127, shoe.z*237)
    const hard = ['paving','coal','rock','basalt'].includes(style.id)
    const turf = !!surface.leaves
    const hot = surface.ember || style.id === 'ash' || style.id === 'coal'
    const { bed, rim, fleck } = style
    let n = 0, origin = [0,0,0], vx = 0, vy = 0, vz = 0, spin = 0
    function tri(a,b,c,color,shade=1) {
      for (const v of [a,b,c]) {
        position.setXYZ(n,...v)
        pivot.setXYZW(n,...origin,Math.hypot(origin[0],origin[2])/190)
        flight.setXYZW(n,vx,vy,vz,spin)
        tint.setXYZ(n++,color.x*shade,color.y*shade,color.z*shade)
      }
    }
    // A jagged fracture on hard ground, a widening plough mark with
    // two displaced banks on loose surfaces. Leave gaps at material edges.
    const lanes = hard ? (low || reduced ? 4 : 8) : 3
    for (let k=0; k<lanes; k++) {
      const side = k%2 ? 1 : -1
      const angle = hard ? side*(.32+.61*Math.floor(k/2)) : (k-1)*.62
      const length = (hard ? 2.2+2*rng() : k===1 ? 2.5 : 3.35)*scale
      const count = low ? 6 : 11
      let prev
      for (let i=0; i<=count; i++) {
        const f = i/count, d = length*f
        const u = Math.sin(angle)*d+(rng()-.5)*scale*(hard ? .39 : .12)*Math.min(i,1)
        const v = Math.cos(angle)*d
        const w = (hard ? .09 : .24+.28*f)*(1-.83*f)*scale*(.53+.8*rng())
        const point = (a,h) => sample(u+Math.cos(angle)*w*a, v-Math.sin(angle)*w*a, h)
        const row = [point(-1,0), point(.45,.006), point(1,hard ? .024 : w*.74), point(1.8,0)]
        if (row.some(v => !v)) break
        origin = row[1]
        if (prev) for (let j=0;j<3;j++) {
          const color = j===0 ? bed : j===1 && surface.ember ? fleck : rim
          const shade = j===2 ? .64 : .93+.21*rng()
          tri(prev[j],row[j],row[j+1],color,shade)
          tri(prev[j],row[j+1],prev[j+1],color,shade)
        }
        prev = row
      }
    }
    if (!reduced) for (const side of [-1,1]) {
      if (!sample(.19*side,.12)) continue
      this.dust.burst(shoe.x, floor, shoe.z, side*cos*.83-sin*.56, side*sin*.83+cos*.56,
        sin,-cos,p.v*.83,surface,(surface.loose ? .93 : .88)*scale,false,'scrape')
      // Flip a heavy block or clump from each edge. Finer debris keeps
      // more forward speed and crosses the lens after the sockets pass.
      const count = low ? 11 : 24
      for (let i=0;i<count;i++) {
        const big = i===0, leaf = turf && i%3===1, spark = hot && i%3===1
        const x = side*scale*(.24+.4*rng()), z = scale*rng()*.68
        const center = sample(x,z)
        if (!center) continue
        origin = center
        const w = scale*(big ? (hard || turf ? .43 : .21) : leaf ? .084 : spark ? .041 : .037+.095*rng()**2)
        const h = w*(leaf || spark ? .07 : hard ? .94 : .53)
        const ring = []
        const sides = big ? 6 : 4
        for (let j=0;j<sides;j++) {
          const a = (j+.23)*Math.PI*2/sides
          const v = sample(x+w*Math.cos(a),z+w*Math.sin(a)*(leaf ? 2.6 : 1.38))
          if (!v) break
          ring.push(v)
        }
        if (ring.length!==sides) continue
        vx = side*(big ? 6 : 9+23*rng())*scale
        vy = (big ? 13 : 5+24*rng())*style.rise*scale
        vz = big ? -p.v*.38 : 7-p.v*(.43+.54*rng())
        spin = -side*(big ? 10 : 13+26*rng())
        const cap = [x,center[1]+h*.36,z], base = [x,center[1]-h,z]
        for (let j=0;j<sides;j++) {
          const a = ring[j], b = ring[(j+1)%sides]
          tri(cap,a,b,leaf || spark || (!big && i%5===0) ? fleck : rim,.72+.43*rng())
          tri(base,b,a,spark || leaf ? rim : bed,.86+.6*rng())
        }
      }
    }
    g.setDrawRange(0,n)
    for (const a of Object.values(g.attributes)) {
      a.clearUpdateRanges()
      a.addUpdateRange(0,n*a.itemSize)
      a.needsUpdate = true
    }
    return true
  }
}

const vertexShader = `
uniform float clock,start;
attribute vec4 pivot,flight;
attribute vec3 tint;
varying vec3 color;
varying float opacity;
void main(){
  float t=clock-start-pivot.w;
  vec3 p=position;
  float fade=1.-smoothstep(1.,${LIFE},t);
  if(flight.w!=0.){
    vec3 d=position-pivot.xyz;
    float a=t*flight.w;
    vec3 axis=normalize(vec3(.67,flight.x*.046,1.));
    d=d*cos(a)+cross(axis,d)*sin(a)+axis*dot(axis,d)*(1.-cos(a));
    float stretch=abs((projectionMatrix*modelViewMatrix[2]).w);
    d.z/=max(1.,sqrt(stretch));
    p=pivot.xyz+d+flight.xyz*t/(1.+1.1*t);
    p.y-=27.*t*t;
    fade=1.-smoothstep(.17,.49,t);
  }
  vec4 eye=modelViewMatrix*vec4(p,1.);
  opacity=step(0.,t)*fade*smoothstep(.85,2.4,-eye.z);
  color=tint;
  gl_Position=projectionMatrix*eye;
}`
const fragmentShader = `
varying vec3 color;
varying float opacity;
void main(){
  if(opacity<.01) discard;
  gl_FragColor=vec4(color,opacity);
}`
