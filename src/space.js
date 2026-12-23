import * as T from 'three'
import { prepareClouds } from './cumulus.js'
import { cloudWake } from './cloud-wake.js'
import { fractureView } from './planet-fracture.js'
import { Observatory, depthScale } from './observatory.js'
import { orbitalRocks } from './orbital-rocks.js'
import { distantWorlds } from './distant-worlds.js'
import { clamp, mix, random } from './rules.js'

const starsVertex = `
attribute vec3 shine;
uniform vec2 offset;
uniform float altitude;
uniform float pixels, zoom;
varying vec3 tint;
varying float size;
void main(){
  vec3 star=position;
  float power=shine.x;
  // Nearby stars have parallax, fading before the volume wraps.
  // Moving their centers never changes a point into a streak.
  if(shine.z>0.){
    star=mod(star-vec3(offset.x,altitude,offset.y)+1.,2.)-1.;
    float d=length(star);
    power*=smoothstep(.12,.3,d)*(1.-smoothstep(.72,1.,d));
    star*=100.;
  }
  vec3 v=mat3(viewMatrix)*star;
  gl_Position=projectionMatrix*vec4(v,1.);
  gl_Position.xy*=zoom;
  float blaze=pow(max(0.,power-.64)*2.78,4.);
  size=2.6+3.*power+38.*blaze;
  gl_PointSize=size*pixels;
  vec3 ice=mix(vec3(.52,.73,1.),vec3(.97,.99,1.),smoothstep(.08,.6,shine.y));
  tint=mix(ice,vec3(1.,.69,.44),smoothstep(.65,1.,shine.y));
  // A wide-angle lens spreads the same sky over more pixels at the edges.
  float edge=1.-abs(v.z)/max(.001,length(v));
  tint*=power*(.66+.62*power+2.5*blaze)*(1.+.9*edge);
}`
const starsFragment = `
varying vec3 tint;
varying float size;
uniform float reveal;
void main(){
  vec2 p=abs(gl_PointCoord-.5)*size;
  float r=dot(p,p);
  float glow=exp(-r*2.45);
  if(size>4.){
    float peak=smoothstep(4.,28.,size);
    glow+=.18*exp(-r*.38)+peak*(.065*exp(-r*.022)
          +.18*exp(-min(p.x,p.y)*3.2-r*.018));
  }
  gl_FragColor=vec4(tint*glow*reveal,1.);
}`

// Generate a narrow strip around a tilted great circle. The same density
// controls the unresolved light and the distribution of individual stars,
// so the dust lanes cut through both. Longitude wraps at every octave.
function* milkyWay(uniforms, addStar) {
  const rng = random(81, 76)
  const grid = Float32Array.from({ length: 256*256 }, () => rng() - .5)
  function noise(u, v, frequency) {
    const x = u*frequency, y = v*frequency
    const i = Math.floor(x), j = Math.floor(y)
    const a = i & (frequency-1) & 255, b = (i+1) & (frequency-1) & 255
    const c = (j & 255)*256, d = ((j+1) & 255)*256
    const f = x-i, g = y-j
    const s = f*f*(3-2*f), t = g*g*(3-2*g)
    return mix(mix(grid[c+a],grid[c+b],s),mix(grid[d+a],grid[d+b],s),t)
  }
  const width = 1024, height = 128, span = Math.PI/4, tau = 2*Math.PI
  const tilt = new T.Quaternion().setFromEuler(new T.Euler(.14, 0, .59, 'ZXY'))
  const data = new Uint8ClampedArray(width*height*4)
  const point = new T.Vector3()
  for (let j = 0; j < height; j++) {
    if (j % 4 === 0) yield .6 + .4*j/height
    const y = (j+.5-height/2)/width
    const feather = clamp(Math.min(j,height-1-j)/12)
    for (let i = 0; i < width; i++) {
      const u = (i+.5)/width
      const bulge = Math.exp(-((u-.412)**2)*510)
      const warm = .78*bulge + .10 + .52*noise(u,.32+y,16)
      const broad = noise(u,y+.16,16)
      const warp = y + .016*broad + .006*noise(u,y+.27,64)
      const dust = noise(u,warp,32)+.61*noise(u,warp,64)+.39*noise(u,warp,128)
        +.29*noise(u,warp,256)+.23*noise(u,warp,512)
      const lane = warp + .008*noise(u,y+.4,32)+.006*dust
      const clear = 1-.92*Math.exp(-lane*lane*23000)*clamp(.7+1.6*dust)
      const radius = warp/(.019+.009*bulge+.008*broad)
      const density = feather*Math.exp(-radius*radius)*clear*(.47+.54*bulge)
        *clamp(.47+.49*broad-.84*dust)*(1+.75*(rng()-.5))
      const index = (j*width+i)*4
      const light = 255*density
      data[index] = light*(.44+.65*warm)
      data[index+1] = light*(.62+.18*warm)
      data[index+2] = light*(1.24-.51*warm)
      data[index+3] = 255
      // Jitter within each texel to avoid a grid even on very wide displays.
      for (let count = 6*density+rng(); count >= 1; count--) {
        const lon = ((i+rng())/width-.5)*tau, lat = ((j+rng())/height-.5)*span
        point.set(-Math.sin(lon)*Math.cos(lat), Math.sin(lat), -Math.cos(lon)*Math.cos(lat))
          .multiplyScalar(100).applyQuaternion(tilt)
        addStar(point, .067+.37*rng()**2.4, .53*rng()+.39*warm)
      }
    }
  }
  const texture = new T.DataTexture(new Uint8Array(data.buffer), width, height)
  texture.wrapS = T.RepeatWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  const geometry = new T.SphereGeometry(100,128,16,Math.PI/2,tau,(Math.PI-span)/2,span)
  geometry.applyQuaternion(tilt)
  const belt = new T.Mesh(geometry, new T.ShaderMaterial({
    // Only the viewing direction and lens affect the Milky Way, never travel.
    uniforms: { zoom: uniforms.zoom, reveal: uniforms.reveal, field: { value: texture } },
    side: T.BackSide, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      varying vec2 st;
      uniform float zoom;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.xy*=zoom;
      }`,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D field;
      uniform float reveal;
      void main(){
        gl_FragColor=vec4(texture2D(field,st).rgb*.61*reveal,1.);
      }`,
  }))
  belt.frustumCulled = false
  return belt
}

// Fractions refer to completed layers, star groups and galaxy rows.
export function* prepareSky() {
  for (const fraction of prepareClouds()) yield .4*fraction
  yield .4
  const uniforms = {
    pixels: { value: 1 }, zoom: { value: 1 }, reveal: { value: 1 }, offset: { value: new T.Vector2() }, altitude: {value:0},
  }
  const rng = random(7, 142), position = [], shine = []
  function addStar(v, power, temperature, nearby = 0) {
    position.push(v.x,v.y,v.z)
    shine.push(power, temperature, nearby)
  }
  const v = new T.Vector3()
  // A few luminous foreground stars against a much deeper, finer field.
  for (let i = 0; i < 43000; i++) {
    if (i % 4096 === 0) yield .4 + .12*i/43000
    const azimuth = rng()*Math.PI*2, y = rng()*2-1, r = Math.sqrt(1-y*y)
    v.set(100*r*Math.sin(azimuth), 100*y, 100*r*Math.cos(azimuth))
    addStar(v, i<4100 ? .31+.69*rng()**3.3 : .1+.4*rng()**3, rng())
  }
  // Loose clusters break up the quieter sky above and below the galaxy.
  for (let k = 0; k < 52; k++) {
    if (k % 8 === 0) yield .52 + .06*k/52
    const axis = new T.Quaternion().setFromEuler(new T.Euler(Math.asin(1.8*rng()-.9), 2*Math.PI*rng(), 0, 'YXZ'))
    const radius = 2+8*rng()
    for (let i = 0; i < 240; i++) {
      const r = radius*rng()**1.7, angle = rng()*Math.PI*2
      v.set(r*Math.cos(angle), r*Math.sin(angle), -100).applyQuaternion(axis)
      addStar(v, .065+.33*rng()**4, rng()*.75)
    }
  }
  for (const [bearing, elevation, slope] of [[.82,.15,-.55], [-1.48,-.21,.48], [2.65,.13,.25]]) {
    const axis = new T.Quaternion().setFromEuler(new T.Euler(elevation, -bearing, slope, 'YXZ'))
    for (let i = 0; i < 1700; i++) {
      const r = rng()**1.6, angle = (i%2)*Math.PI + r*5 + rng()*1.3
      v.set(12*r*Math.cos(angle), 4*r*Math.sin(angle)+rng()-.5, -100).applyQuaternion(axis)
      addStar(v, .045+.18*rng(), r<.19 ? .97 : rng()*.52)
    }
  }
  for (let i = 0; i < 5800; i++) {
    v.set(rng()*2-1, rng()*2-1, rng()*2-1)
    addStar(v, .27+.52*rng()**2, rng(), 1)
  }
  const belt = yield* milkyWay(uniforms, addStar)
  const points = new T.BufferGeometry()
  points.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  points.setAttribute('shine', new T.Float32BufferAttribute(shine, 3))
  const stars = new T.Points(points, new T.ShaderMaterial({
    uniforms, vertexShader: starsVertex, fragmentShader: starsFragment,
    depthWrite: false, blending: T.AdditiveBlending,
  }))
  stars.frustumCulled = false
  return { uniforms, belt, stars }
}

function immediateSky() {
  const steps = prepareSky()
  let step
  do step = steps.next(); while (!step.done)
  return step.value
}

export class DeepSpace {
  constructor(opening, sky = immediateSky()) {
    this.scene = new T.Scene()
    this.scene.background = new T.Color(0x000000)
    const uniforms = this.uniforms = sky.uniforms
    const r = random(72,19)
    const grain = new T.DataTexture(Uint8Array.from({length:256*256},()=>256*r()),256,256,T.RedFormat)
    grain.wrapS = grain.wrapT = T.RepeatWrapping
    grain.magFilter = T.LinearFilter
    grain.minFilter = T.LinearMipmapLinearFilter
    grain.generateMipmaps = grain.needsUpdate = true
    this.director = new Observatory(grain,opening)
    this.distantWorlds = distantWorlds(uniforms)
    this.cloudWake = cloudWake(this.director,grain)
    this.rocks = orbitalRocks(this.director, grain)
    this.fractures = this.director.impacts.map(hit=>fractureView(hit,this.director,grain,depthScale))
    this.scene.add(sky.belt, sky.stars, this.distantWorlds, this.director.suns,
      ...this.director.systems.map(s=>s.mesh), ...this.fractures, this.cloudWake)
  }
  reset() {
    this.director.reset()
    this.cloudWake.reset()
    this.uniforms.altitude.value = 0
    this.uniforms.offset.value.set(0, 0)
  }
  update(camera, height, yaw, moved, transit) {
    const { pixels, zoom, reveal, offset } = this.uniforms
    pixels.value = clamp(Math.min(height, height*camera.aspect*1.5)/810, .82, 1.85)
    // Keep the distant sky at its orbital scale as the local lens settles
    // into a dive. Foreground ice and the destination retain parallax.
    const skyFov=this.director.entry.skyFov || camera.fov
    const skyTan=Math.tan(skyFov*Math.PI/360)
    const framing=Math.min(1,camera.aspect*Math.min(1.36,1.35*skyTan))
    zoom.value=framing*(Math.tan(camera.fov*Math.PI/360)/skyTan)
    reveal.value = 1-transit
    const direction = this.director.velocity
    const active = this.director.active
    offset.value.x = (offset.value.x + (active ? direction.x : Math.sin(yaw))*moved/15500) % 2
    offset.value.y = (offset.value.y + (active ? direction.z : -Math.cos(yaw))*moved/15500) % 2
    this.uniforms.altitude.value = (this.uniforms.altitude.value + direction.y*moved/15500) % 2
    this.rocks.update()
    this.cloudWake.update()
    for (const view of this.fractures) view.update()
    return this.scene
  }
}
