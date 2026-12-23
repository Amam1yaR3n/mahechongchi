import * as T from 'three'
import { waveTexture } from './ocean.js'
import { Sparks } from './sparks.js'
import { feedbackAt } from './surface.js'
import { IceChips } from './ice-chips.js'
import { IceCracks } from './ice-cracks.js'
import { LavaSurge } from './lava-surge.js'
import { Dust } from './dust.js'
import { TerrainKick } from './terrain-kick.js'
import { Asphalt } from './asphalt.js'

const LIMIT = 24, LIFE = .56

// The curved volumes only displace the view through the air. No surface
// colour or outline is drawn into the scene, even when impacts overlap.
export class ImpactWaves {
  constructor() {
    const g = new T.InstancedBufferGeometry()
    const grid = new T.PlaneGeometry(1, 1, 6, 40)
    g.setIndex(grid.index)
    g.setAttribute('position', grid.attributes.position)
    g.setAttribute('uv', grid.attributes.uv)
    for (const key of ['origin', 'direction', 'shape']) {
      const a = new T.InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4)
      g.setAttribute(key, a.setUsage(T.DynamicDrawUsage))
    }
    this.field = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
    this.u = {
      noiseMap: { value: waveTexture() }, sceneDepth: { value: null },
      clock: { value: 0 }, resolution: { value: new T.Vector2() },
    }
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      uniforms: this.u, vertexShader, fragmentShader,
      transparent: true, side: T.DoubleSide, forceSinglePass: true,
      depthTest: false, depthWrite: false, blending: T.AdditiveBlending,
    }))
    this.mesh.frustumCulled = false
    this.dust = new Dust(this.u.clock)
    this.sparks = new Sparks(this.u.clock)
    this.asphalt = new Asphalt(this.u.clock, this.dust, this.sparks)
    this.cracks = new IceCracks(this.u.clock)
    this.ice = new IceChips(this.u.clock, this.cracks)
    this.terrain = new TerrainKick(this.u.clock, this.dust, this.ice)
    this.lava = new LavaSurge(this.u.clock)
    this.reset()
  }
  reset() {
    this.dust.reset()
    this.asphalt.reset()
    this.terrain.reset()
    this.sparks.reset()
    this.ice.reset()
    this.cracks.reset()
    this.lava.reset()
    this.mesh.visible = false
    this.mesh.geometry.instanceCount = 0
    this.u.clock.value = this.until = this.next = 0
  }
  update(time) {
    this.u.clock.value = time
    this.dust.update(time)
    this.asphalt.update(time)
    this.terrain.update(time)
    this.sparks.update(time)
    this.ice.update(time)
    this.cracks.update(time)
    this.lava.update(time)
    if (time >= this.until) {
      this.mesh.visible = false
      this.mesh.geometry.instanceCount = this.next = 0
    }
  }
  render(renderer, camera, depth) {
    if (this.asphalt.group.visible) renderer.render(this.asphalt.group, camera)
    if (this.terrain.group.visible) renderer.render(this.terrain.group, camera)
    if (this.cracks.mesh.visible) renderer.render(this.cracks.mesh, camera)
    this.lava.render(renderer, camera, depth)
    this.dust.render(renderer, camera, depth)
    if (this.ice.mesh.visible) renderer.render(this.ice.mesh, camera)
    if (this.sparks.mesh.visible) renderer.render(this.sparks.mesh, camera)
  }
  hit(o, nx, nz, dx, dz, gap, speed, reduced) {
    const tower = o.type === 'tower'
    // Intersect the inward ray with the wall, including oblique approaches.
    const face = tower ? .5 / Math.max(Math.abs(nx) / o.w, Math.abs(nz) / o.d) : 0
    const x = o.x - nx * face, z = o.z - nz * face
    const y = o.y || 0
    const g = this.mesh.geometry
    const { origin, direction, shape } = g.attributes
    const time = this.u.clock.value
    // A cluster of trunks or adjacent lanes can share one pressure crest.
    for (let i = 0; i < g.instanceCount; i++) {
      if (time - origin.getW(i) > .095 || (shape.getY(i) > 0) !== tower) continue
      if (direction.getX(i) * nx + direction.getY(i) * nz < .9) continue
      if ((origin.getX(i) - x) ** 2 + (origin.getZ(i) - z) ** 2 < 36) return
    }
    const i = this.next++ % LIMIT
    const scale = tower ? Math.min(1.65, .9 + o.h * .026) : o.type === 'car' ? .94 : 1.08
    origin.setXYZW(i, x, y, z, time)
    direction.setXYZW(i, nx, nz, dx, dz)
    shape.setXYZW(i, Math.min(gap, 18), tower ? o.damage : 0,
      Math.min(speed * .26, 26), scale)
    origin.needsUpdate = direction.needsUpdate = shape.needsUpdate = true
    g.instanceCount = Math.min(LIMIT, this.next)
    this.until = time + LIFE
    this.mesh.visible = true
    const surface = feedbackAt(o.tile ?? { kind: 'city' }, x, z)
    const blowback = tower && o.damage < 3 ? -1 : 1
    const force = tower ? .66 + .31*o.damage : scale
    this.dust.burst(x, y, z, nx*blowback, nz*blowback, dx, dz, speed, surface, force, reduced, 'impact')
  }
  // Accumulate low-frequency distortion before the speed pass samples the
  // scenery. The warped colours keep the same shutter and lighting as their
  // surroundings. The caller binds its output target immediately afterwards.
  distort(renderer, camera, target) {
    if (!this.mesh.visible) return null
    const w = Math.ceil(target.width / 2), h = Math.ceil(target.height / 2)
    this.field.setSize(w, h)
    this.u.resolution.value.set(w, h)
    this.u.sceneDepth.value = target.depthTexture
    renderer.setRenderTarget(this.field)
    renderer.render(this.mesh, camera)
    return this.field.texture
  }
}

const vertexShader = `
attribute vec4 origin, direction, shape;
uniform float clock;
uniform vec2 resolution;
varying vec4 band;
varying vec3 flow;
void main(){
  float t=(clock-origin.w)/${LIFE};
  if(t>=1.){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  float wall=step(.5,shape.y);
  float scale=shape.w;
  float spread=t*(1.65-.65*t);
  float u=uv.x, v=uv.y*2.-1.;
  float up=max(v,0.), foot=max(-v,0.);
  float seed=fract(origin.w*13.71+direction.x*.37+direction.y*.23);
  float radius=(3.5+8.5*spread)*scale*(1.+.1*max(0.,shape.y-1.));
  float depth=min(shape.x+3.,10.)+spread*4.;
  float inward=(u-.61)*depth*1.3;
  // The pressure rebounds from a standing wall but escapes through rubble.
  float rebound=step(.5,shape.y)-step(2.5,shape.y);
  float outward=mix(7.2*spread*scale,-.55-.75*spread,rebound);
  float reach=max(1.5,shape.x+outward);
  float curl=up*up*(.32+.68*up);
  float offset=outward+inward-curl*radius*.9-foot*foot*reach;
  float drift=shape.z*t*.2;
  float along=drift-1.6-7.*up+1.45*inward-foot*(11.+shape.z*.42);
  float lift=.19+.21*spread+up*radius*mix(1.05,1.56,wall)+.75*foot*spread;
  vec2 pos=origin.xz+direction.xy*offset+direction.zw*along;
  gl_Position=projectionMatrix*viewMatrix*vec4(pos.x,origin.y+lift,pos.y,1.);
  band=vec4(u,v,t,seed);
  // Project the outward impulse into the same lens as the world, including
  // bends. A little upward flow carries the pressure along the facade.
  vec4 air=projectionMatrix*viewMatrix*vec4(direction.x,up*.85,direction.y,0.);
  vec2 axis=air.xy-gl_Position.xy*air.w/max(gl_Position.w,.01);
  axis.x*=resolution.x/resolution.y;
  flow=vec3(axis/max(.25,length(axis)),shape.x+offset);
}`

const fragmentShader = `
uniform sampler2D noiseMap, sceneDepth;
uniform vec2 resolution;
varying vec4 band;
varying vec3 flow;
void main(){
  float u=band.x,v=band.y,t=band.z;
  vec2 p=vec2(u-.58*t,v*.91)+band.w*5.;
  vec3 swirl=texture2D(noiseMap,p*.135).rgb-.5;
  vec3 curl=texture2D(noiseMap,p*.29+.08*swirl.rg+vec2(0.,.09*t)).rgb-.5;
  float d=u-.58+.22*swirl.b+.092*curl.r;
  float density=exp(-d*d*11.)*smoothstep(0.,.35,u)*(1.-smoothstep(.71,1.,u));
  density*=1.-smoothstep(.18,1.,abs(v));
  density*=smoothstep(0.,.09,t)*(1.-smoothstep(.14,.96,t));
  density*=smoothstep(.0,2.5,flow.z)*smoothstep(2.,9.,1./gl_FragCoord.w);

  // Fade into occluding surfaces instead of cutting a hard line at the road.
  float z=texture2D(sceneDepth,gl_FragCoord.xy/resolution).r;
  float gap=(z-gl_FragCoord.z)/max(.000001,1.-z)/gl_FragCoord.w;
  density*=smoothstep(0.,1.4,gap);
  vec2 tangent=vec2(-flow.y,flow.x);
  vec2 push=flow.xy*(d*3.7+swirl.r+.44*curl.g)+tangent*(swirl.g+.38*curl.b);
  vec2 shift=push*density*.72;
  // Encode a signed vector as differences between three unsigned channels.
  // A neutral clear contributes zero and impulses can add or cancel.
  float bias=max(0.,-min(shift.x,shift.y));
  gl_FragColor=vec4(shift+bias,bias,1.);
}`
