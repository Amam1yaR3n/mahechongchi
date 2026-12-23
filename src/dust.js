import * as T from 'three'
import { env } from './graphics.js'
import { random, clamp } from './rules.js'

const CAPACITY = 192, LIFE = .94, SAND_LIFE = 1.48
let noiseMap

// Tileable turbulence shared by the rolling edge and the finer drifting grit.
export function turbulence() {
  if (noiseMap) return noiseMap
  const size = 128, data = new Uint8Array(size * size)
  const r = random(902, 172)
  const values = Float32Array.from(data, r)
  const fade = x => x*x*(3-2*x)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let n = 0, amp = .53
    for (let grid = 4; grid <= size; grid *= 2) {
      const u = x * grid / size, v = y * grid / size
      const i = Math.floor(u), j = Math.floor(v)
      const a = fade(u-i), b = fade(v-j)
      const k = (i+1) % grid, l = (j+1) % grid
      const top = values[i+j*size]*(1-a) + values[k+j*size]*a
      const bottom = values[i+l*size]*(1-a) + values[k+l*size]*a
      n += amp * ((1-b)*top + b*bottom)
      amp *= .5
    }
    data[x+y*size] = 255 * clamp(n)
  }
  noiseMap = new T.DataTexture(data, size, size, T.RedFormat)
  noiseMap.wrapS = noiseMap.wrapT = T.RepeatWrapping
  noiseMap.magFilter = T.LinearFilter
  noiseMap.minFilter = T.LinearMipmapLinearFilter
  noiseMap.generateMipmaps = true
  noiseMap.needsUpdate = true
  return noiseMap
}

export class Dust {
  constructor(clock) {
    const quad = new T.PlaneGeometry(2, 2)
    const g = new T.InstancedBufferGeometry()
    g.setIndex(quad.index)
    g.setAttribute('position', quad.attributes.position)
    for (const name of ['birth', 'drift', 'tint'])
      g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(CAPACITY*4), 4).setUsage(T.DynamicDrawUsage))
    for (const key of ['sand', 'contact', 'surge'])
      g.setAttribute(key, new T.InstancedBufferAttribute(new Float32Array(CAPACITY), 1).setUsage(T.DynamicDrawUsage))
    this.clock = clock
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      uniforms: { clock, field: { value: turbulence() }, blueHour: env.blueHour, hero: env.hero,
        depthMap: { value: null }, soft: { value: false } },
      vertexShader, fragmentShader, transparent: true, depthWrite: false,
      blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    }))
    this.mesh.frustumCulled = false
    this.reset()
  }
  reset() {
    this.mesh.visible = false
    this.next = this.until = this.mesh.geometry.instanceCount = 0
  }
  update(time) {
    if (this.mesh.visible && time >= this.until) this.reset()
  }
  render(renderer, camera, depth) {
    if (!this.mesh.visible) return
    const u = this.mesh.material.uniforms
    u.depthMap.value = depth ?? null
    u.soft.value = !!depth
    renderer.render(this.mesh, camera)
  }
  burst(x, y, z, nx, nz, dx, dz, speed, surface, force, reduced, source = 'wake', surge = 0, elapsed = 0) {
    if (!surface || surface.liquid) return
    const scrape = source === 'scrape'
    const impact = source !== 'wake', contact = source === 'contact' || scrape
    const g = this.mesh.geometry, { birth, drift, tint, sand } = g.attributes
    const r = random(x*83, z*103)
    const { loose, dust: color, opacity, lift: height } = surface
    const count = reduced ? 1 : contact ? 4 : impact ? 6 : loose ? 2 : 3
    for (let j = 0; j < count; j++) {
      const i = this.next++ % CAPACITY
      sand.setX(i, +loose)
      g.attributes.surge.setX(i, surge)
      g.attributes.contact.setX(i, +contact)
      if (loose) {
        // A dense skirt stays low while the finer material rolls
        // out above it. Both retain their launch direction through turns.
        const crest = j % 2
        // Let the pale crest outgrow the low skirt. Adjacent bursts
        // share the same swell so the rolling edge stays coherent.
        const swell = surge * (1 + .16 * Math.sin(x * .14 + z * .11))
        const size = force * (1 + r() * .38) * (reduced ? .65 : 1) * (1 + swell * (crest ? .93 : .52))
        const along = (r() - .5) * 1.6
        const carry = impact ? speed * (.52 + .15 * r()) : Math.min(23, speed * (.08 + .1 * r()))
        const kick = (5 + 3 * r() + 2 * crest) * size * (1 + .45 * swell)
        const lift = (1.1 + 1.5 * r() + 3.6 * crest) * size * height * (1 + 1.3 * swell * crest)
        birth.setXYZW(i, x + dx * along, y + .12, z + dz * along, this.clock.value - elapsed)
        drift.setXYZW(i, nx * kick + dx * carry, lift, nz * kick + dz * carry, size)
        const shade = crest ? surface.crest : color
        tint.setXYZW(i, (shade>>16)/255, ((shade>>8)&255)/255, (shade&255)/255,
          (crest ? .64 : .82) * opacity * (reduced ? .38 : 1))
        continue
      }
      const size = force * (.77 + .62*r()) * (reduced ? .63 : 1)
      const along = scrape ? -.26*r() : (r()-.5)*(contact ? 1.2 : impact ? 9 : 5)
      const cross = scrape ? .32*r() : r()*1.6 - .8
      const carry = contact ? speed*(.42+.38*r()) : Math.min(34, speed*(.14+.26*r()))
      const kick = (contact ? 10 : impact ? 3 : 9) + 7*r()
      birth.setXYZW(i, x+nx*cross+dx*along, scrape ? y+.07 : y+.14+(contact ? .32*size : 0), z+nz*cross+dz*along, this.clock.value)
      drift.setXYZW(i, nx*kick+dx*carry, (.55+1.9*r()+contact*3)*size*height, nz*kick+dz*carry, size)
      tint.setXYZW(i, (color>>16)/255, ((color>>8)&255)/255, (color&255)/255,
        (impact ? .49 : .35)*opacity*(reduced ? .32 : 1))
    }
    birth.needsUpdate = drift.needsUpdate = tint.needsUpdate = true
    sand.needsUpdate = g.attributes.surge.needsUpdate = g.attributes.contact.needsUpdate = true
    this.mesh.visible = true
    g.instanceCount = Math.min(CAPACITY, this.next)
    this.until = Math.max(this.until, this.clock.value + (loose ? SAND_LIFE : LIFE))
  }
}

const vertexShader = `
attribute vec4 birth, drift, tint;
attribute float sand, contact, surge;
uniform float clock;
uniform vec3 hero;
varying vec4 cloud;
varying vec4 shade;
varying vec3 ground;
void main(){
  float t=(clock-birth.w)/mix(${LIFE},${SAND_LIFE},sand);
  if(t>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float seed=fract(dot(birth.xz,vec2(.317,.517)));
  float rise=mix(t,1.-(1.-t)*(1.-t),sand);
  // A faster front rolls up sooner, then hangs for the same 1.48 s.
  rise+=surge*rise*(1.-rise);
  float radius=drift.w*(1.45+4.7*sqrt(rise))*(1.+.64*surge*surge);
  vec3 at=birth.xyz+drift.xyz*rise*(1.-.46*rise);
  at.y+=rise*rise*drift.y*mix(.44,-.18,sand);
  vec4 eye=viewMatrix*vec4(at,1.);
  if(eye.z>=-2.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec2 span=position.xy*radius*vec2(1.10,.42+.31*t+.15*sand+.20*surge);
  eye.xy+=span;
  gl_Position=projectionMatrix*eye;
  ground=vec3(at.y-birth.y+span.y,radius,sand);
  cloud=vec4(position.xy,t,seed);
  float fade=smoothstep(0.,.09-.04*contact,rise)*(1.-smoothstep(.27,1.,t));
  // Direct hits start at arm's length. Preserve the two plumes beside
  // the runner while still fading out before they reach the camera.
  float nearHit=max(sand,contact);
  // Fade by projected depth as the speed lens overtakes each near plume.
  fade*=mix(1.,smoothstep(.5,7.,gl_Position.w),surge);
  fade*=smoothstep(2.-1.4*nearHit,6.-4.*nearHit,distance(hero.xz,at.xz))*smoothstep(2.,9.-5.2*nearHit,-eye.z);
  shade=vec4(tint.rgb,fade*tint.a);
}`

const fragmentShader = `
uniform sampler2D field,depthMap;
uniform bool soft;
uniform float blueHour;
varying vec4 cloud;
varying vec4 shade;
varying vec3 ground;
void main(){
  vec2 uv=cloud.xy;
  float t=cloud.z;
  vec2 p=uv*.39+cloud.w;
  // Billows curl back at the top while the bottom spreads along the ground.
  p.x+=sin(uv.y*2.+cloud.w*6.)*.18*t;
  p.y-=t*.34;
  float n=texture2D(field,p).r;
  float grain=texture2D(field,p*3.7+vec2(n*.24,t*.64)).r;
  float edge=.87-dot(uv,uv)+(n-.5)*2.02+(grain-.5)*.71;
  float alpha=smoothstep(.06,.84,edge)*(1.-smoothstep(.61,1.,dot(uv,uv)));
  float light=.44+.29*uv.y+.54*n+.22*grain+.17*(1.-alpha);
  float sand=ground.z;
  light=mix(light,.91+.28*uv.y+.65*(n-.5)+.34*(grain-.5),sand);
  if(soft){
    // Soften the intersection with asphalt, hills and passing geometry.
    vec2 size=vec2(textureSize(depthMap,0));
    vec2 st=gl_FragCoord.xy/size;
    float depth=texture2D(depthMap,st).r;
    float separation=(depth-gl_FragCoord.z)/max(1.-depth,.000001)/gl_FragCoord.w;
    alpha*=smoothstep(0.,ground.y*(.65-.36*sand),separation);
    float side=abs(st.x-.5)*size.x/size.y;
    alpha*=mix(.23+.77*smoothstep(.025,.32,side),smoothstep(.035,.24,side),sand);
  }else{
    alpha*=smoothstep(-.14,.21,ground.x/ground.y);
  }
  vec3 tint=mix(shade.rgb,shade.rgb*vec3(.48,.62,.88),blueHour);
  gl_FragColor=vec4(tint*light,alpha*shade.a*(.48+.94*n));
}`
