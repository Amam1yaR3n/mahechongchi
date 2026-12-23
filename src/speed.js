import * as T from 'three'
import { turbulence } from './dust.js'
import { waveTexture } from './ocean.js'
import { breakthrough } from './breakthrough.js'
import { timeRift } from './time-rift.js'
import { horizonPass } from './black-hole.js'
import { sunbeams, solarRadius } from './eclipse-planet.js'
import { Meteor } from './meteor.js'
import { travelDirection } from './motion.js'
import { LIGHT, SPACE, MAX_SPEED, hash } from './rules.js'

// Stretch world positions along the travel axis about the plane through the
// runner. One shared transform keeps the road, its paint and all props joined.
// In camera coordinates the map is v -> v + axis * gain * dot(axis, v - hero).
export class SceneLens {
  constructor() {
    this.camera = new T.PerspectiveCamera()
    this.axis = new T.Vector3()
    this.travel = new T.Vector3()
    this.relative = new T.Vector3()
    this.stretch = new T.Matrix4()
    this.focus = new T.Vector2()
    this.direction = new T.Vector4()
    this.viewProjection = new T.Matrix4()
    this.previous = new T.Matrix4()
    this.reproject = new T.Matrix4()
    this.shift = new T.Matrix4()
    this.reset()
  }
  reset() {
    this.time = -1
    this.exposure = 0
    this.reproject.identity()
  }
  update(camera, hero, p, m) {
    const lens = this.camera
    lens.position.copy(camera.position)
    lens.quaternion.copy(camera.quaternion)
    lens.updateMatrixWorld()
    travelDirection(this.travel, p)
    this.axis.copy(this.travel).transformDirection(lens.matrixWorldInverse)
    const { x, y, z } = this.axis
    // Leave room between foreground and skyline. Extra compression is for
    // deep space, where there are no buildings or trees to read.
    const stretch = p.age === 7 ? 1.36 : .16
    const gain = (m.strength * (.24 + .77 * m.wide) + stretch * (m.warp ?? 0)) * (1 - m.rise)
    // Scale the depth axis with the camera retreat so the near end of
    // the wake still reaches the viewer while the runner recedes.
    const s = (1 + gain) * (m.pullback ?? 1) - 1
    const anchor = this.relative.copy(hero).applyMatrix4(lens.matrixWorldInverse).dot(this.axis)
    this.stretch.set(
      1+s*x*x, s*x*y, s*x*z, -s*x*anchor,
      s*y*x, 1+s*y*y, s*y*z, -s*y*anchor,
      s*z*x, s*z*y, 1+s*z*z, -s*z*anchor,
      0, 0, 0, 1,
    )
    lens.projectionMatrix.multiplyMatrices(camera.projectionMatrix, this.stretch)
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert()
    // The point at infinity of every line parallel to travel. A finite aim
    // point would drift during lateral camera motion, especially in a bend.
    const dir = this.direction.set(x, y, z, 0).applyMatrix4(lens.projectionMatrix)
    this.focus.set(.5 + .5 * dir.x / dir.w, .5 + .5 * dir.y / dir.w)
    this.viewProjection.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse)

    const dt = m.time - this.time
    const distance = m.distance - this.distance
    const cut = this.time < 0 || dt < 0 || dt > .1 || this.aspect !== camera.aspect ||
      this.age !== p.age || distance < 0 || distance > (p.age === 7 ? p.v ?? MAX_SPEED : MAX_SPEED) * dt + .001
    // Redrawing the same frame preserves the last shutter.
    if (!cut && dt === 0) return lens
    if (cut) {
      this.reproject.identity()
      this.exposure = 0
    } else {
      // NDC now -> world -> previous NDC. Multiply in JS double precision
      // before uploading, since long runs can be far from the world origin.
      this.reproject.copy(this.previous)
      if (p.age === 7) {
        // Account for the moving origin in space.
        this.shift.makeTranslation(this.travel.multiplyScalar(distance))
        this.reproject.multiply(this.shift)
      }
      this.reproject.multiply(lens.matrixWorld).multiply(lens.projectionMatrixInverse)
      this.exposure = distance > 0 ? (.023 + .075 * m.wide) * m.strength / dt : 0
    }
    this.previous.copy(this.viewProjection)
    this.aspect = camera.aspect
    this.time = m.time
    this.distance = m.distance
    this.age = p.age
    return lens
  }
}

export class SpeedPass {
  constructor(renderer, wake, walls, impacts, footSpray, snowWave) {
    this.renderer = renderer
    this.lens = new SceneLens()
    this.meteor = new Meteor()
    this.wake = wake
    this.walls = walls
    this.impacts = impacts
    this.footSpray = footSpray
    this.snowWave = snowWave
    this.target = new T.WebGLRenderTarget(1, 1, { depthTexture: new T.DepthTexture(1, 1) })
    this.shortExposure = new T.WebGLRenderTarget(1, 1)
    // A short column of exposures per bearing, from the focus to the viewport edge.
    this.rays = new T.WebGLRenderTarget(2048, 8, {
      depthBuffer: false, wrapS: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter,
    })
    // Reuse the final bearings across the cut. The wake needs its own
    // live exposure while the last terrestrial light is still fading.
    this.departure = this.rays.clone()
    this.departureTime = -1
    this.u = {
      colorMap: { value: this.target.texture },
      depthMap: { value: this.target.depthTexture },
      airFlow: { value: null },
      hasAirFlow: { value: false },
      reproject: { value: this.lens.reproject },
      focus: { value: this.lens.focus },
      warp: { value: 0 },
      tunnel: { value: 0 },
      fusion: { value: 0 },
      rift: { value: new T.Vector2() },
      launch: { value: new T.Vector2() },
      center: { value: new T.Vector2() },
      toRunner: { value: new T.Matrix4() },
      wakePath: { value: wake.lightPath },
      spill: { value: 0 },
    }
    for (const key of ['strength', 'exposure', 'aspect', 'charge', 'release', 'pulseAge', 'tier', 'reverseTime',
      'cool', 'energy', 'space', 'samples', 'impact', 'approach']) this.u[key] = { value: 0 }
    this.coord = new T.Vector3()
    this.flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.plane = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: this.u, depthWrite: true, depthFunc: T.AlwaysDepth,
      vertexShader: 'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: fragment,
    }))
    this.horizon = horizonPass(this.plane,this.u.colorMap)
    this.sunbeams = new T.Mesh(this.plane.geometry,new T.ShaderMaterial({
      uniforms:{image:this.u.colorMap,depthMap:this.u.depthMap,star:{value:new T.Vector2()},
        power:{value:0},aspect:{value:1},extent:{value:1}},
      depthWrite:true,depthFunc:T.AlwaysDepth,
      vertexShader:this.plane.material.vertexShader,fragmentShader:sunbeams,
    }))
    this.iceBlur = new T.Mesh(this.plane.geometry, new T.ShaderMaterial({
      uniforms: { image:{value:this.shortExposure.texture}, focus:{value:new T.Vector2()},
        power:{value:0}, aspect:{value:1}, samples:{value:0} },
      depthTest:false, depthWrite:false, transparent:true, premultipliedAlpha:true,
      vertexShader:this.plane.material.vertexShader, fragmentShader:iceExposure,
    }))
    this.integrate = new T.Mesh(this.plane.geometry, new T.ShaderMaterial({
      uniforms: { image: { value: this.shortExposure.texture }, focus: this.u.focus,
        aspect: this.u.aspect, samples: this.u.samples, frameWeight: { value: 1 } },
      depthTest: false, depthWrite: false, transparent: true,
      vertexShader: this.plane.material.vertexShader, fragmentShader: rayFragment,
    }))
    this.zoom = new T.Mesh(this.plane.geometry, new T.ShaderMaterial({
      uniforms: { image: { value: this.shortExposure.texture }, focus: this.u.focus, space: this.u.space,
        turbulence: { value: waveTexture() }, charge: this.u.charge, release: this.u.release,
        pulseAge: this.u.pulseAge, tier: this.u.tier, launch: this.u.launch, energy: this.u.energy,
        slipstream: { value: new T.Vector4() }, boom: { value: new T.Vector3() },
        vapourField: { value: turbulence() }, strideFx: { value: new T.Vector4() },
        kickBed: { value: new T.Vector3() }, kickRim: { value: new T.Vector3() },
        kickFleck: { value: new T.Vector3() }, kickShape: { value: new T.Vector3() },
        waterShape: { value: new T.Vector2(1,1) }, asphalt: { value: 0 }, seaKick: { value: 0 }, toe: { value: new T.Vector2() },
        rays: { value: this.rays.texture }, afterglow: { value: this.departure.texture },
        tunnel: this.u.tunnel, fusion: this.u.fusion, center: this.u.center,
        rift: this.u.rift, warp: this.u.warp, aspect: this.u.aspect, samples: this.u.samples },
      depthTest: false, depthWrite: false,
      vertexShader: this.plane.material.vertexShader, fragmentShader: zoomFragment,
    }))
  }
  renderForeground(rocks, camera, samples) {
    const { renderer, shortExposure, iceBlur, coord } = this
    const u = iceBlur.material.uniforms
    // Use the flight vanishing point, not the screen centre or the offset
    // meteor. Project only the direction so camera translation cancels.
    coord.copy(camera.userData.vista.direction).transformDirection(camera.matrixWorldInverse)
    coord.applyMatrix4(camera.projectionMatrix)
    u.focus.value.set(.5+.5*coord.x,.5+.5*coord.y)
    u.power.value = camera.userData.vista.intensity
    u.aspect.value = camera.aspect
    u.samples.value = samples
    const {width,height} = renderer.domElement
    shortExposure.setSize(width,height)
    const alpha = renderer.getClearAlpha()
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(shortExposure)
    renderer.render(rocks,camera)
    renderer.autoClear = false
    renderer.render(this.meteor.mesh,camera)
    renderer.setRenderTarget(null)
    renderer.setClearAlpha(alpha)
    renderer.render(iceBlur,this.flat)
    renderer.autoClear = true
  }
  render(scene, actors, camera, hero, p, m, samples, reduced, backdrop, rocks) {
    const { renderer, target, u, coord } = this
    // Rocks and meteor share perspective and depth. Only the moving
    // foreground enters the shutter, keeping the sky and planets sharp.
    const eclipse=backdrop && camera.userData.vista?.eclipse
    const capture=backdrop && camera.userData.vista?.horizon
    const horizon=capture && capture.time<capture.burst+1.58 ? capture : null
    if(eclipse || horizon){
      // Sample the sky before the foreground meteor. The eclipse uses
      // its depth, the black hole remaps the light of the actual stars.
      const {width,height}=renderer.domElement
      target.setSize(width,height)
      renderer.setRenderTarget(target)
      renderer.render(backdrop,camera)
      renderer.setRenderTarget(null)
    }
    if(horizon){
      this.horizon.update(horizon,camera)
      renderer.render(this.horizon,this.flat)
    } else if(eclipse){
      const light=this.sunbeams.material.uniforms
      const star=camera.userData.vista.sunView
      coord.copy(star).applyMatrix4(camera.projectionMatrix)
      light.star.value.set(.5+.5*coord.x,.5+.5*coord.y)
      light.aspect.value=camera.aspect
      light.extent.value=.5*camera.projectionMatrix.elements[5]*solarRadius/-star.z
      const age=Math.max(0,eclipse.time-eclipse.burst)
      light.power.value=eclipse.progress*(1.46+1.44*Math.exp(-age*7))*(1-Math.min(1,age/.94))
      renderer.render(this.sunbeams,this.flat)
    } else if(backdrop) renderer.render(backdrop,camera)
    u.fusion.value = m.fusion ?? 0
    if (u.fusion.value > 0) {
      this.meteor.update(camera, hero, p, m, reduced)
      if (rocks?.visible && !reduced && !camera.userData.vista.cinematic && camera.userData.vista.intensity>.001 && p.running) {
        this.renderForeground(rocks,camera,samples)
      } else {
        renderer.autoClear = false
        if (rocks?.visible && !reduced) renderer.render(rocks,camera)
        renderer.render(this.meteor.mesh, camera)
        renderer.autoClear = true
      }
      if (u.fusion.value === 1) {
        this.lens.reset()
        return
      }
    } else this.meteor.reset()
    this.wake.u.actorProjection.value.copy(camera.projectionMatrix)
    this.wake.u.zoom.value.set(0, 0, camera.aspect, 0)
    const immerse = !reduced && m.tunnel > .001
    const transit = !reduced && m.transit > .001
    const leaving = transit && m.transitTime < 0
    // Carry the light from consecutive lava fans through the fast tunnel.
    // A single bright jet must not flash across an entire screen edge.
    const lavaTunnel = immerse && p.age === 6
    const accumulate = leaving || lavaTunnel
    const dt = m.time - this.departureTime
    this.departureTime = accumulate ? m.time : -1
    // A released front outlives the shutter when the player stops abruptly.
    const gust = m.gust ?? 0
    const crossing = transit || m.charge > .001 || m.release > .001 || m.launch > .001 || gust > .001
    if (!reduced && (m.strength > .008 || m.cool > .001 || crossing)) {
      const canvas = renderer.domElement
      target.setSize(canvas.width, canvas.height)
      const lens = this.lens.update(camera, hero, p, m)
      u.spill.value = this.wake.mesh.visible && p.age !== 7 ? this.wake.u.power.value : 0
      if (u.spill.value) {
        const relative = coord.subVectors(camera.position, this.wake.mesh.position)
        u.toRunner.value.copy(lens.matrixWorld).setPosition(relative).multiply(lens.projectionMatrixInverse)
      }
      coord.copy(hero).project(camera)
      u.center.value.set(.5 + .5 * coord.x, .5 + .5 * coord.y)
      u.warp.value = m.warp
      u.tunnel.value = m.tunnel
      u.aspect.value = camera.aspect
      u.samples.value = samples
      u.exposure.value = this.lens.exposure
      u.strength.value = m.strength
      // Let each terrain's own colour survive the long exposure.
      u.cool.value = m.cool * (1 - m.tunnel)
      u.energy.value = m.energy
      u.launch.value.set(m.launchAge ?? 0, m.launch ?? 0)
      const terrain = this.impacts?.terrain
      const road = this.impacts?.asphalt
      const sea = this.footSpray?.kick
      const zoomUniforms = this.zoom.material.uniforms
      const boom = m.boom ?? 0
      zoomUniforms.strideFx.value.set(gust, m.restart?.gust ?? 0,
        m.restart?.echo ? 2 : m.restart?.dense ? 1 : 0, ((m.time - (m.launchAge ?? 0)) * .39) % 1)
      if (boom) {
        coord.copy(hero).y += .36
        coord.project(camera)
        zoomUniforms.boom.value.set(.5 + .5 * coord.x, .5 + .5 * coord.y, boom)
      } else zoomUniforms.boom.value.z = 0
      zoomUniforms.asphalt.value = m.launch && road?.age < .44 ? 1 : 0
      zoomUniforms.seaKick.value = m.launch && sea?.age < .44 ? 1 : 0
      const profile = m.launch && terrain?.age < .44 ? terrain.profile : null
      if (profile) {
        zoomUniforms.kickBed.value.copy(profile.bed)
        zoomUniforms.kickRim.value.copy(profile.rim)
        zoomUniforms.kickFleck.value.copy(profile.fleck)
        zoomUniforms.kickShape.value.set(profile.spread, profile.rise, profile.grain)
      } else zoomUniforms.kickShape.value.set(0,0,0)
      if (zoomUniforms.seaKick.value) {
        zoomUniforms.waterShape.value.copy(sea.shape)
        if (!sea.following) u.launch.value.y = 0
      }
      if (gust || profile || zoomUniforms.asphalt.value || zoomUniforms.seaKick.value) {
        const strike = profile ? terrain : zoomUniforms.seaKick.value ? sea : road
        // Follow the extending shoe, then let the air slip behind the runner.
        coord.copy(hero)
        coord.y -= .93
        if (!gust) coord.lerp(strike.toe, Math.max(0, Math.min(1, (.068-strike.age)/.043)))
        coord.project(camera)
        zoomUniforms.toe.value.set(.5 + .5 * coord.x, .5 + .5 * coord.y)
      } else if (m.launchGrounded) {
        // A shoe straddling two materials can miss both surface effects.
        // Keep the shoulder wave without adding the airborne fallback ring.
        u.launch.value.y = 0
      }
      u.pulseAge.value = m.eventAge
      u.charge.value = m.charge
      u.release.value = m.release
      u.tier.value = m.target === SPACE ? 4 : m.target === LIGHT ? 3 : m.target === 360 ? 2 : 1
      // Radial air streaks would still draw lines across the star field.
      if (p.age === 7) zoomUniforms.slipstream.value.set(0, 0, 0, 0)
      else zoomUniforms.slipstream.value.set(((m.flowDistance ?? 0) % 72) / 72, m.slipstream ?? 0,
        m.surge ?? 0, m.reverse ?? 0)
      u.reverseTime.value = m.reverse * (1 - m.tunnel)
      u.space.value = +(p.age === 7)
      u.impact.value = m.impact
      u.rift.value.set(transit ? m.transitTime : 0, transit ? m.transit : 0)
      u.approach.value = m.approach
      renderer.setRenderTarget(target)
      renderer.render(scene, lens)
      u.airFlow.value = this.impacts?.distort(renderer, lens, target) ?? null
      u.hasAirFlow.value = !!u.airFlow.value
      const zoom = immerse || m.warp > .005 || crossing
      if (zoom && !immerse && !transit)
        this.wake.u.zoom.value.set(u.focus.value.x, u.focus.value.y, camera.aspect, m.warp)
      if (zoom) this.shortExposure.setSize(canvas.width, canvas.height)
      renderer.setRenderTarget(zoom ? this.shortExposure : null)
      this.plane.material.blending = backdrop && !zoom ? T.AdditiveBlending : T.NoBlending
      if (backdrop && !zoom) renderer.autoClear = false
      renderer.render(this.plane, this.flat)
      // Keep the world's depth and projection for the luminous trails.
      // They share the final radial exposure without being color graded twice.
      renderer.autoClear = false
      if (this.walls?.mesh.visible) renderer.render(this.walls.mesh, lens)
      if (sea?.mesh.visible) renderer.render(sea.mesh, lens)
      this.impacts?.render(renderer, lens, target.depthTexture)
      if (this.snowWave?.visible) renderer.render(this.snowWave.scene, lens)
      renderer.render(this.wake.mesh, lens)
      if (this.footSpray?.mesh.visible) renderer.render(this.footSpray.mesh, lens)
      if (zoom) {
        if (immerse || transit) {
          // Fold the body and scarf into the same image as the landscape,
          // even on the first slow stride in the new era.
          renderer.clearDepth()
          renderer.render(actors, camera)
        }
        if (immerse || leaving) {
          const exposure = accumulate ? this.departure : this.rays
          // Blend only the small strip of bearings. This keeps a single
          // road marking or lava glint from dominating the entire exit.
          const duration = Math.max(leaving ? .095 * m.transit : 0, lavaTunnel ? .12 * m.tunnel : 0)
          this.integrate.material.uniforms.frameWeight.value = accumulate && dt >= 0 && dt < .1
            ? 1 - Math.exp(-dt / duration) : 1
          this.zoom.material.uniforms.rays.value = exposure.texture
          renderer.setRenderTarget(exposure)
          renderer.render(this.integrate, this.flat)
        }
        renderer.setRenderTarget(null)
        this.zoom.material.blending = backdrop ? T.AdditiveBlending : T.NoBlending
        renderer.render(this.zoom, this.flat)
      }
    } else {
      this.lens.reset()
      if (backdrop) renderer.autoClear = false
      renderer.render(scene, camera)
      renderer.autoClear = false
      if (this.walls?.mesh.visible) renderer.render(this.walls.mesh, camera)
      if (this.footSpray?.kick?.mesh.visible) renderer.render(this.footSpray.kick.mesh, camera)
      this.impacts?.render(renderer, camera, null)
      if (this.snowWave?.visible) renderer.render(this.snowWave.scene, camera)
      renderer.render(this.wake.mesh, camera)
      if (this.footSpray?.mesh.visible) renderer.render(this.footSpray.mesh, camera)
    }
    if (!immerse && !transit) {
      renderer.clearDepth()
      renderer.render(actors, camera)
    }
    renderer.autoClear = true
  }
}

// Short, outward exposure of the foreground. Preserve dark silhouettes in
// front of bright planets by integrating coverage along with radiance.
const iceExposure = `
varying vec2 st;
uniform sampler2D image;
uniform vec2 focus;
uniform float power,aspect;
uniform int samples;
void main(){
  vec2 ray=st-focus;
  float r=length(ray*vec2(aspect,1.));
  float edge=smoothstep(.06,.73,r);
  float gain=power*edge;
  vec2 at=focus+ray*(1.-.19*gain);
  vec4 head=texture2D(image,at);
  if(gain<.01){gl_FragColor=head;return;}
  float extent=(.055+.46*power)*gain;
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  vec4 sum=vec4(0.);
  for(int i=0;i<16;i++){
    if(i>=samples) break;
    float t=(float(i)+jitter)/float(samples);
    sum+=texture2D(image,at-ray*extent*t*t);
  }
  vec4 trail=sum/float(samples);
  trail.rgb*=1.+gain*.94;
  gl_FragColor=mix(head,trail,min(.9,1.33*gain));
}`

// Each column samples one line through the actual rendered image, including
// the runner. Overlapping exposures keep the bright and dark parts of a
// passing surface moving outwards instead of flattening them to one colour.
const rayFragment = `
varying vec2 st;
uniform sampler2D image;
uniform vec2 focus;
uniform float aspect,frameWeight;
uniform int samples;
void main(){
  float angle=st.x*6.2831853;
  vec2 dir=vec2(cos(angle)/aspect,sin(angle));
  vec2 bounds=abs(step(vec2(0.),dir)-focus)/max(abs(dir),vec2(.00001));
  vec2 ray=dir*min(bounds.x,bounds.y);
  vec3 sum=vec3(0.);
  float weight=0.;
  int n=samples*4;
  for(int i=0;i<n;i++){
    float t=(float(i)+.5)/float(n);
    float u=t*(.22+.78*t);
    vec3 c=texture2D(image,focus+ray*u).rgb;
    float d=(u-st.y)*3.5;
    float w=.22+1./(1.+d*d);
    sum+=c*c*w;
    weight+=w;
  }
  gl_FragColor=vec4(sqrt(sum/weight),frameWeight);
}`

// Alpha from the first exposure carries cloud depth below .2 and compressed
// surface proximity above .25. Sample the same ray for every layer, but let
// each surface set its own shutter and stop at gaps in depth.
// The zoom pass samples the image at this radial scale. Use the same map
// to put the wake roots where the unfiltered runner will be composited.
const radialScale = `
float zoomScale(float r,float rim,float strength,float space){
  return 1.+strength*(.34*exp(-r*5.)-.24*rim)*mix(.53,1.,space);
}`

const zoomFragment = `
${radialScale}
varying vec2 st;
uniform sampler2D image,rays;
uniform vec2 focus,center;
uniform float aspect,warp,space,tunnel,fusion,asphalt,seaKick;
${breakthrough}
${timeRift}
uniform int samples;
void main(){
  vec2 radial=st-focus;
  float r=length(radial*vec2(aspect,1.));
  float strength=warp*smoothstep(.026,.19,r);
  // Keep the first fragments and spray legible below the horizon.
  float debris=max(step(.1,kickShape.x),max(asphalt,seaKick))*(1.-smoothstep(.07,.18,launch.x))*smoothstep(-.06,.2,-radial.y);
  strength*=1.-.88*debris;
  float stretch=tunnel*(1.-.94*debris);
  float rim=smoothstep(.06,.9,r);
  float scale=zoomScale(r,rim,strength,space);
  vec4 fold=vec4(0.,0.,0.,1.);
  if(rift.y>.001) fold=foldTime(radial);
  vec2 ray=radial*scale;
  vec4 barrier=vec4(0.,0.,0.,1.);
  if(charge>.001 || release>.001) barrier=crossBarrier(ray);
  if(slipstream.y+slipstream.z>.001) barrier.rgb+=passingAir(st-focus);
  if(strideFx.x>.001){
    vec4 gust=shoeGust(ray);
    barrier=vec4(gust.rgb+gust.a*barrier.rgb,barrier.a*gust.a);
  }
  if(launch.y>.001){
    vec4 shock=pushOff(ray);
    barrier=vec4(barrier.rgb+shock.rgb*(1.-release),barrier.a*shock.a);
  }
  if(boom.z>.001){
    vec4 air=sonicBoom(ray);
    barrier=vec4(air.rgb+barrier.rgb*air.a,barrier.a*air.a);
  }
  if(rift.y>.001) barrier=vec4(fold.rgb+fold.a*barrier.rgb,fold.a*barrier.a);
  vec4 front=texture2D(image,focus+ray);
  if(tier==3. && release>.001){
    // Resolve the two sides of the split from the actual scene.
    vec2 split=ray*.038*release*rim;
    front.r=texture2D(image,focus+ray-split).r;
    front.b=texture2D(image,focus+ray+split).b;
  }
  if(warp<=.005 && tunnel<=.001){
    gl_FragColor=vec4(front.rgb*barrier.a+barrier.rgb,1.-fusion);
    return;
  }
  vec3 head=front.rgb;
  vec3 streak=vec3(0.);
  if(tunnel>.001){
    vec2 dir=radial*vec2(aspect,1.);
    // Gather the coloured bearings toward the projected trajectory
    // before the long, narrow meteor takes over.
    if(fusion>0.){
      vec2 axis=(focus-center)*vec2(aspect,1.);
      vec2 across=vec2(-axis.y,axis.x)/max(.00001,length(axis));
      dir+=across*dot(dir,across)*fusion*2.8;
    }
    float angle=atan(dir.y,dir.x+.000001)/6.2831853;
    // Near the vanishing point a pixel spans many bearings. Filter by
    // arc length, without a derivative discontinuity at the angle seam.
    float radius=max(1.,r*float(textureSize(image,0).y));
    float footprint=float(textureSize(rays,0).x)/(6.2831853*radius);
    float lod=log2(max(1.,1.45*footprint))+fusion*3.7;
    vec2 bounds=abs(step(vec2(0.),radial)-focus)/max(abs(radial),vec2(.00001));
    vec2 at=vec2(angle,1./min(bounds.x,bounds.y));
    vec3 beam=textureLod(rays,at,lod).rgb;
    vec3 nearby=textureLod(rays,at,lod+3.).rgb;
    // Recover local contrast lost to exposure averaging. Every colour
    // comes from the scene, including the highlights inside the wake.
    streak=max(vec3(0.),beam+.62*(1.-fusion)*(beam-nearby));
    streak=mix(streak,head,.095)*mix(1.16,1.52,space);
    // Keep faint integrated light from tinting the black between stars.
    if(space>.5){
      float silver=dot(streak,vec3(.29,.46,.25));
      streak=vec3(.76,.87,1.)*max(0.,silver-.07*smoothstep(.015,.08,r));
    }
    // Leave a short translucent impression at the source of the light.
    float body=1.-smoothstep(.018,.067,length((st-center)*vec2(aspect,1.)));
    if(body>0.){
      vec3 imprint=head*2.;
      for(int i=0;i<6;i++){
        imprint+=texture2D(image,focus+radial*(1.08-.105*float(i))).rgb;
      }
      streak=mix(streak,imprint*.125,.32*body);
    }
    if(stretch>=.999){
      gl_FragColor=vec4(streak*barrier.a+barrier.rgb,1.-fusion);
      return;
    }
  }
  float layer=front.a;
  float sweep=layer<.22 ? smoothstep(.021,.17,layer) : smoothstep(.40,.84,layer);
  sweep=mix(sweep,1.,space);
  vec3 trail=vec3(0.),high=vec3(0.);
  vec4 passing=vec4(0.);
  float total=0.;
  int count=min(samples,12);
  float reach=strength*(.94+.61*rim)*mix(.21,1.,sweep);
  float offset=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.0058388,.06711))));
  float visibility=1.;
  for(int i=0;i<count;i++){
    float t=(float(i)+.24+.52*offset)/float(count);
    // Include a short outward interval to catch the trailing edge of a
    // nearby object as it uncovers the background.
    float zoom=exp(-(t-.24*(1.-sweep))*reach);
    vec4 tap=texture2D(image,focus+ray*zoom);
    float nearer=smoothstep(.05,.19,tap.a-layer)*smoothstep(.46,.81,tap.a);
    float overlap=nearer*(1.-smoothstep(.0,.54,t))*visibility;
    passing+=vec4(tap.rgb,1.)*overlap;
    // Receding planes (asphalt, facades) have a continuous depth slope.
    // Allow for it, but reject a more distant layer behind a silhouette.
    float gap=abs(layer-tap.a);
    float slope=layer<.22 ? .04 : .19*(1.-zoom);
    float occlusion=smoothstep(.045+slope,.118+slope,gap);
    visibility=min(visibility,1.-occlusion*(.98-.34*sweep));
    float w=(1.-.74*t)*visibility;
    trail+=w*tap.rgb;
    high=max(high,tap.rgb*w);
    total+=w;
  }
  float coverage=clamp(total*2./float(count),0.,1.);
  vec3 col=mix(head,trail/total,mix(.18,.77,sweep)*strength*coverage);
  col+=max(high-.47,0.)*.76*strength*sweep;
  // Retain the narrow leading edge of bright reflections amid the long tail.
  col+=max(head-col,0.)*strength*.49;
  // Only a nearer surface may spill across an edge. A bright sky never
  // paints through a dark tree canopy or a roof.
  col=mix(col,passing.rgb/max(.001,passing.a),strength*min(.43,passing.a*.31));
  col*=1.-.22*strength*smoothstep(.04,.52,-radial.y);
  gl_FragColor=vec4(mix(col,streak,stretch)*barrier.a+barrier.rgb,1.-fusion);
}`

const fragment = `
varying vec2 st;
uniform sampler2D colorMap,depthMap,airFlow;
uniform bool hasAirFlow;
uniform mat4 reproject,toRunner;
uniform vec3 wakePath[3];
uniform float spill;
float distanceSquared(vec3 p,vec3 a,vec3 b){
  vec3 ab=b-a;
  vec3 d=p-a-ab*clamp(dot(p-a,ab)/max(.0001,dot(ab,ab)),0.,1.);
  return dot(d,d);
}
uniform vec2 center,focus;
uniform int samples;
uniform float cool,energy,space,impact,approach,aspect,strength,exposure,reverseTime,warp;
const vec3 cyan=vec3(.16,.9,1.);

void main(){
  vec2 ratio=vec2(aspect,1.);
  vec2 delta=st-focus, p=delta*ratio;
  float r=length(p);
  float edge=smoothstep(.04,.48,r);
  vec2 uv=st;
  if(hasAirFlow){
    vec3 field=texture2D(airFlow,st).rgb;
    vec2 shift=field.xy-field.z;
    // Bound overlapping impulses and leave the centre of the view calm.
    uv+=shift*(.041/(1.+length(shift)))*smoothstep(.015,.12,r)/ratio;
  }
  vec4 src=texture2D(colorMap,uv);
  float depth=texture2D(depthMap,uv).r;
  gl_FragDepth=depth;
  bool sky=depth>.999995;
  // Pack the proximity at the same UV as the color, including shock waves.
  // The midpoint corresponds to about 15 units at the current near plane.
  float proximity=(1.-depth)/(.004+1.-depth);
  float layer=sky ? .2*src.a : .25+.75*proximity;
  float sweep=sky ? smoothstep(.105,.85,src.a) : smoothstep(.2,.79,proximity);
  float preserve=warp*(1.-space)*(1.-sweep);
  // Sky alpha holds the optical depth of the finite cloud layer.
  if(sky && space<.5) depth=1.-src.a*.003;
  vec4 prev=reproject*vec4(uv*2.-1.,depth*2.-1.,1.);
  vec2 velocity=uv-(prev.xy/max(prev.w,.001)*.5+.5);
  float protect=smoothstep(.018,.132,r);
  vec2 flow=velocity*exposure*protect*(1.-.86*preserve);
  float extent=length(flow*ratio);
  float cap=(.045+.65*edge)*strength*(1.-.56*warp)*(1.-.88*preserve);
  flow*=cap/max(.00001,cap+extent*.73);
  float nearWeight=smoothstep(.00085,.008,1.-depth);
  vec3 sum=src.rgb*.35, radiance=vec3(0.);
  float weights=.35;
  if(extent>.00045){
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.0058388))));
    for(int i=0;i<samples;i++){
      float u=(float(i)+jitter)/float(samples);
      // A little forward exposure softens the leading edge of a nearby
      // object. Preserve the longer history on the trailing side.
      vec2 at=uv-flow*(u-.12+.15*nearWeight-.19*sweep*warp*(1.-space));
      vec4 tap=texture2D(colorMap,at);
      float z=texture2D(depthMap,at).x;
      // Only let a small amount of background bleed past a foreground edge.
      float dz=abs(depth-z)/max(.00012,1.-depth);
      float separation=smoothstep(.24,.85,dz);
      if(sky!=(z>.999995)) separation=1.;
      float weight=(1.-.27*u)*mix(1.,mix(.55,.055+.25*sweep,warp*(1.-space)),separation);
      if(sky && z>.999995) weight=1.-.44*u;
      sum+=weight*tap.rgb;
      weights+=weight;
      if(z<.999995) radiance+=tap.rgb*(1.-tap.a)*(1.-u*.76)*(1.-.92*separation*warp*(1.-space));
    }
    radiance/=float(samples);
  }
  vec3 base=mix(sum/weights,src.rgb,.037+.15*(1.-edge)+.35*preserve);
  float y=dot(base,vec3(.26,.57,.17));
  vec3 night=vec3(.015,.028,.078)+pow(y,1.68)*vec3(.43,.65,.92);
  night+=vec3(.23,.23,.37)*(base-vec3(y));
  if(sky) night=mix(night,base,.66+.19*warp);
  else night=mix(night,vec3(.012,.029,.089)+pow(y,1.9)*vec3(.49,.73,1.08)+
    .14*(base-vec3(y)),warp*.71);
  vec3 col=space>.5?base*1.42:mix(base,night,cool);
  float white=dot(radiance,vec3(.32,.57,.11));
  vec3 colored=mix(radiance,vec3(.26,.79,1.)*white+vec3(.86,.1,.45)*max(0.,radiance.r-radiance.g),cool);
  col+=colored*strength*(3.12+1.5*warp);
  col*=1.-.28*smoothstep(.25,.98,length((st-.5)*vec2(1.2,1.)));
  float core=exp(-length(p*vec2(2.,5.))*2.3);
  col+=approach*strength*vec3(.12,.27,.41)*core;
  // The far end turns violet while the receding foreground stays blue.
  col+=reverseTime*vec3(.33,-.07,.16)*col.b*(.45+core);
  col+=vec3(1.,.64,.29)*edge*impact*.14;
  float nearHero=exp(-length((st-center)*ratio*vec2(1.55,1.))*16.);
  col*=1.-energy*nearHero*.66;
  col+=cyan*energy*(.18+.12*warp)*nearHero*(1.-space);
  // Illuminate only nearby surfaces, reconstructing their 3D position
  // from scene depth. The light fades as the trail rises above the ground.
  if(spill>.001 && depth>.0 && depth<.995 && !sky){
    vec4 h=toRunner*vec4(uv*2.-1.,depth*2.-1.,1.);
    vec3 point=h.xyz/h.w;
    float d=min(distanceSquared(point,wakePath[0],wakePath[1]),
                distanceSquared(point,wakePath[1],wakePath[2]));
    vec3 light=mix(vec3(1.,.4,.09),vec3(.19,.54,1.),energy);
    col+=light*spill*(.37*exp(-4.3*d)+.094*exp(-1.15*d));
  }
  gl_FragColor=vec4(col,space>.5?1.:layer);
}`

// Sample the runner's path independently of the stride. Keep the last
// 12 scene units even if a single frame crosses most of the visible wake.
const STEP = .3, COUNT = 40
const LAYERS = 3, STRIDE = (COUNT + 1) * 4
function sample() {
  return {
    center: new T.Vector3(), right: new T.Vector3(),
    sources: Array.from({length: 4}, () => new T.Vector3()),
    push: [0, 0],
  }
}

function ribbonIndex(layers) {
  const index = []
  for (let i = 0; i < COUNT; i++) {
    for (let k = 0; k < layers; k++) {
      const start = STRIDE * k + i * 4
      for (const j of [start, start + 2]) index.push(j, j + 1, j + 4, j + 4, j + 1, j + 5)
    }
  }
  return new T.Uint16BufferAttribute(index, 1)
}

function ribbons() {
  const geometry = new T.BufferGeometry()
  for (const name of ['position', 'trail', 'section']) {
    const size = name === 'section' ? 4 : 3
    geometry.setAttribute(name, new T.BufferAttribute(new Float32Array(STRIDE * LAYERS * size), size)
      .setUsage(T.DynamicDrawUsage))
  }
  return geometry
}

// The exposure buffer's alpha stores scene depth. Add light to RGB only.
const lightBlend = {
  transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
  blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor,
  blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
}

// Light fragments inherit forward momentum at emission. They keep that
// heading when the runner steers, spreading out and dropping under gravity.
const SPARKS = 32
class Sparks {
  constructor(uniforms) {
    const geometry = new T.BufferGeometry()
    this.pool = Array.from({ length: SPARKS }, () => ({
      start: new T.Vector3(), velocity: new T.Vector3(), right: new T.Vector3(),
    }))
    const index = []
    for (let j = 0; j < SPARKS * 4; j += 4) index.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
    geometry.setIndex(index)
    this.pos = new T.BufferAttribute(new Float32Array(SPARKS * 12), 3).setUsage(T.DynamicDrawUsage)
    this.uv = new T.BufferAttribute(new Float32Array(SPARKS * 12), 3).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('position', this.pos)
    geometry.setAttribute('spark', this.uv)
    this.mesh = new T.Mesh(geometry, new T.ShaderMaterial({
      ...lightBlend, uniforms,
      vertexShader: `
        attribute vec3 spark;
        varying vec3 v;
        void main(){
          v=spark;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec3 v;
        uniform float glints,power,energy;
        void main(){
          float d=dot(v.xy,v.xy);
          vec3 tint=mix(vec3(1.6,.81,.19),vec3(1.02,1.38,1.6),energy);
          gl_FragColor=vec4(tint,2.15*glints*power*v.z*(exp(-d*4.)+.16*exp(-d*2.)));
        }`,
    }))
    this.mesh.frustumCulled = false
  }
  reset() {
    this.serial = 0
    for (const chip of this.pool) chip.age = 1
    this.mesh.visible = false
  }
  emit(point, lag, speed) {
    const n = ++this.serial
    if (n % 3) return
    const chip = this.pool[n % SPARKS]
    const k = n % 2
    const out = (k ? 1 : -1) * (2.3 + hash(n, 1) * 5.6)
    const forward = speed * (.8 + .12 * hash(n, 2))
    const { x, z } = chip.right.copy(point.right)
    chip.start.copy(point.center)
    chip.start.y += .48
    chip.velocity.set(z * forward + x * out, .35 + hash(n, 3) * 3.5, -x * forward + z * out)
    chip.age = lag / speed
    chip.size = .028 + .052 * hash(n, 4) ** 2
  }
  draw(origin) {
    let j = 0
    for (const chip of this.pool) {
      const t = chip.age
      if (t >= .24) continue
      const { start, velocity, right, size } = chip
      const x = start.x - origin.x + velocity.x * t
      const y = start.y - origin.y + velocity.y * t - 5 * t * t
      const z = start.z - origin.z + velocity.z * t
      const alpha = Math.min(1, Math.max(0, t - .041) * 21) * (1 - t / .24)
      for (let i = 0; i < 4; i++) {
        const s = (i & 1) ? 1 : -1, r = i < 2 ? -1 : 1
        this.pos.setXYZ(j,
          x + size * (right.x * s - right.z * r * 1.5),
          y + size * s * .48,
          z + size * (right.z * s + right.x * r * 1.5))
        this.uv.setXYZ(j++, s, r, alpha)
      }
    }
    this.mesh.visible = j > 0
    this.mesh.geometry.setDrawRange(0, j / 4 * 6)
    this.pos.needsUpdate = this.uv.needsUpdate = true
  }
}

// The body, a rolling outer layer and the two shorter heel streams share
// one draw. Each layer has its own 3D centre; the width faces the viewer
// around the recorded travel axis, even when the camera is level with it.
const plumeVertex = `
  ${radialScale}
  attribute vec3 trail;
  attribute vec4 section;
  uniform mat4 actorProjection;
  uniform vec4 zoom;
  uniform float gap;
  varying vec4 flow;
  varying vec2 source;
  void main(){
    vec3 right=vec3(section.x,0.,section.y);
    vec3 centre=position-right*trail.x;
    vec3 eye=cameraPosition-modelMatrix[3].xyz-centre;
    vec2 normal=vec2(dot(eye,right),eye.y);
    // Keep the cross section stable when looking straight down the tube.
    float slope=normal.x/max(.24,abs(normal.y));
    vec3 across=normalize(right-vec3(0.,slope,0.));
    vec4 v=modelViewMatrix*vec4(centre+across*trail.x,1.);
    // The runner uses an unstretched camera. Match it at the attachment
    // and hand off to the scene lens only after clearing the heel.
    float handoff=smoothstep(.18,1.65*gap,trail.y);
    vec4 root=actorProjection*v;
    if(handoff<1. && zoom.w>0. && root.w>.01){
      vec2 radial=.5*root.xy/root.w+.5-zoom.xy;
      float r=length(radial*vec2(zoom.z,1.));
      float scale=zoomScale(r,smoothstep(.06,.9,r),zoom.w*smoothstep(.026,.19,r),0.);
      root.xy+=2.*radial*(scale-1.)*root.w;
    }
    gl_Position=mix(root,projectionMatrix*v,handoff);
    flow=vec4(trail.x/abs(trail.z),trail.y,sign(trail.z),section.z);
    source=vec2(section.w,slope*inversesqrt(1.+slope*slope));
  }`

const plumeFragment = `
  uniform float power,energy,flowTime,reverseTime,sonic,coast;
  uniform sampler2D field;
  varying vec4 flow;
  varying vec2 source;
  float bell(float x){return exp(-x*x);}
  void main(){
    float side=flow.z;
    float shoe=step(1.5,flow.w);
    float roll=step(.5,flow.w)-shoe;
    float z=flow.y;
    float age=z/mix(4.3+1.55*sonic+side*.32,1.92+.96*sonic,shoe);
    float fade=(1.-smoothstep(.17,1.,age))*smoothstep(coast,coast+.047,z);
    float t=flowTime*5.6;
    float phase=z*1.85-t+side*1.86+flow.w*2.47;
    // Fold the faster inner stream through a slower, thinning mantle.
    float twist=sin(phase+.62*sin(phase*.63)+source.y*side);
    float eddy=texture2D(field,vec2(.11*z-.066*t+.24*side,.39*flow.x+.035*twist+.32*flow.w)).r-.5;
    float x=flow.x+.14*age*twist+eddy*(.08+.32*age);
    float ripple=sin(phase*1.68+4.2*x+.58*twist);
    float density=clamp(.55+.22*twist+.15*ripple+.54*eddy,0.,1.);
    float w=.18+.10*density+.16*age;
    float mist=bell(x/(.59+.09*ripple));
    float spine=bell(x/w);
    float rim=bell((x-.29*twist)/(.07+.09*age+.03*density));
    float hot=bell(x/max(.07+.042*age,.48*fwidth(x)));
    float breakup=mix(1.,smoothstep(.08,.88,density),smoothstep(.08,.86,age));
    float edge=1.-smoothstep(.65,1.,abs(flow.x));
    vec3 tint=mix(vec3(.025,.65,1.),vec3(.33,.23,.98),.43+.34*side+.21*roll);
    tint=mix(vec3(1.,.55,.21),tint,energy);
    tint=mix(tint,vec3(.42,.61,1.),reverseTime);
    vec3 ice=mix(vec3(1.,.86,.63),vec3(.68,.97,1.),energy);
    float strand=bell((x+.19*ripple+.12*twist)/(.043+.07*age));
    vec3 gas=tint*(.20*mist+.33*spine+.40*density*rim)*(.96+.85*eddy);
    gas+=ice*(.27*hot+.24*rim*density+.28*strand*(1.-density))*(1.-age)*(1.-.8*roll);
    float load=mix(.78,.46,roll)+shoe*(.21+.34*source.x);
    gl_FragColor=vec4(gas,power*load*edge*breakup*fade*(.65+.35*sonic));
  }`

export class Wake {
  constructor() {
    this.path = Array.from({ length: COUNT }, sample)
    this.lightPath = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
    this.delta = new T.Vector3()
    this.heel = new T.Vector3()
    this.current = sample()
    this.previous = sample()
    const geometry = ribbons()
    this.positions = geometry.attributes.position
    this.coords = geometry.attributes.trail
    this.sections = geometry.attributes.section
    this.fullIndex = ribbonIndex(LAYERS)
    this.reducedIndex = ribbonIndex(1)
    geometry.setIndex(this.fullIndex)
    this.u = {
      power: { value: 0 }, flowTime: { value: 0 }, energy: { value: 0 }, glints: { value: 0 },
      gap: { value: 1 }, reverseTime: { value: 0 }, sonic: { value: 0 },
      coast: { value: 0 }, actorProjection: { value: new T.Matrix4() }, zoom: { value: new T.Vector4() },
      field: { value: turbulence() },
    }
    this.mesh = new T.Mesh(geometry, new T.ShaderMaterial({
      ...lightBlend, uniforms: this.u, vertexShader: plumeVertex, fragmentShader: plumeFragment,
    }))
    this.mesh.frustumCulled = false
    this.sparks = new Sparks(this.u)
    this.mesh.add(this.sparks.mesh)
    this.reset()
  }
  reset() {
    this.sparks.reset()
    this.count = this.index = this.remainder = 0
    this.valid = false
    this.inSpace = false
    this.time = null
    this.surfaceGain = 1
    this.previous.push.fill(0)
    this.u.coast.value = 0
    this.mesh.visible = false
    this.mesh.geometry.setDrawRange(0, 0)
  }
  update(position, p, m, moved, reduced = false, runner, ground) {
    const dt = this.time == null ? 0 : Math.max(0, m.time - this.time)
    this.time = m.time
    const gain = !p.air && (ground?.liquid || ground?.loose || ground?.id === 'snow') ? .66 : 1
    this.surfaceGain += (gain - this.surfaceGain) * (this.valid ? 1 - Math.exp(-dt * 9) : 1)
    this.u.power.value = m.trail * this.surfaceGain * (reduced ? 1 - (m.fusion ?? 0) : 1)
    this.u.flowTime.value = reduced ? 0 : (m.flowDistance ?? m.distance) / 79
    this.u.glints.value = reduced ? 0 : Math.max(m.energy, .64 * (m.sonic ?? 0))
    this.u.reverseTime.value = p.age === 7 ? 0 : m.reverse ?? 0
    this.u.energy.value = m.energy
    this.u.sonic.value = m.sonic ?? 0
    // This distance controls expansion and projection, never a blank gap.
    this.u.gap.value = 1.18 - .31 * (m.warp ?? 0) - (p.age === 7 ? .22 : 0)
    if (p.wall || m.trail < .002 || m.fusion === 1) {
      this.reset()
      return
    }
    const { current: head, previous } = this
    head.right.set(Math.cos(p.yaw), 0, Math.sin(p.yaw))
    head.center.copy(position)
    const space = p.age === 7
    if (runner) {
      const planted = runner.wakeSources(head.sources)
      for (let k = 0; k < 2; k++) {
        head.push[k] = planted === k && !p.air && !space ? 1 : previous.push[k] * Math.exp(-dt * 26)
      }
    }
    if (!this.valid) {
      this.valid = true
      this.inSpace = space
      previous.center.copy(position)
      previous.right.copy(head.right)
      for (let k = 0; k < 4; k++) previous.sources[k].copy(head.sources[k])
      previous.push[0] = head.push[0]
      previous.push[1] = head.push[1]
      if (!space) return
    }
    // In space the runner stays at the origin; translate old samples instead.
    if (space) {
      travelDirection(this.delta, p).multiplyScalar(-moved)
      if (!this.inSpace) {
        this.delta.sub(previous.center)
        this.inSpace = true
      }
      for (const chip of this.sparks.pool) chip.start.add(this.delta)
      previous.center.add(this.delta)
      for (const point of this.path) point.center.add(this.delta)
    }
    const length = previous.center.distanceTo(position)
    // A steep climb may cover much more vertical distance than ground
    // travel. Only a horizontal discontinuity invalidates the old path.
    if (length > COUNT * STEP && Math.hypot(previous.center.x - position.x,
      previous.center.z - position.z) > moved + .01) {
      this.reset()
      return
    }
    this.u.coast.value = moved || reduced ? 0 : this.u.coast.value + 8 * dt
    const speed = Math.max(1, p.v)
    if (this.u.glints.value > 0) {
      for (const chip of this.sparks.pool) chip.age += dt || moved / speed
    } else this.sparks.reset()
    const total = this.remainder + length
    const steps = Math.floor(total / STEP)
    // At peak speed a single frame can replace the entire ribbon. Sample
    // the visible end of the segment instead of treating it as a teleport.
    for (let j = Math.max(1, steps - COUNT + 1); j <= steps; j++) {
      const t = (j * STEP - this.remainder) / length
      const point = this.path[this.index]
      point.right.lerpVectors(previous.right, head.right, t).normalize()
      point.center.lerpVectors(previous.center, position, t)
      for (let k = 0; k < 4; k++) point.sources[k].lerpVectors(previous.sources[k], head.sources[k], t)
      for (let k = 0; k < 2; k++) point.push[k] = previous.push[k] + t * (head.push[k] - previous.push[k])
      if (this.u.glints.value > 0) this.sparks.emit(point, length * (1 - t), speed)
      this.index = (this.index + 1) % COUNT
      this.count = Math.min(this.count + 1, COUNT)
    }
    this.remainder = total - steps * STEP
    this.previous = head
    this.current = previous
    this.mesh.visible = this.count > 1
    if (!this.mesh.visible) return
    // Camera-independent, runner-relative vertices keep precision on long runs.
    this.mesh.position.copy(position)
    if (this.u.glints.value > 0) this.sparks.draw(position)
    this.drawRibbons(position, head, reduced, speed)
  }
  drawRibbons(position, head, reduced, speed) {
    for (let k = 0; k < 3; k++) {
      // Interpolate the ground spill continuously as samples advance.
      const cursor = Math.min(this.count, 1 + (.42 + k * 1.48 - this.remainder) / STEP)
      const i = Math.floor(cursor)
      const a = this.path[(this.index + COUNT - i) % COUNT]
      const b = this.path[(this.index + COUNT - i - 1) % COUNT]
      this.lightPath[k].lerpVectors(a.center, b.center, cursor - i).sub(position)
      this.lightPath[k].y += .49
    }
    const time = this.u.flowTime.value
    const layers = reduced ? 1 : LAYERS
    // Air immediately behind each shoe retains some forward momentum.
    // Sample an older pose on the same path without moving the bend. Cap
    // the delay so the whole visible arc fits inside the 12-unit history.
    const lag = Math.min(3.85, Math.max(1, speed / 21))
    for (let i = 0; i <= this.count; i++) {
      const point = i ? this.path[(this.index + COUNT - i) % COUNT] : head
      const distance = i ? this.remainder + (i - 1) * STEP : 0
      const spread = 1 - Math.exp(-distance / this.u.gap.value)
      const right = point.right
      const pose = Math.min(this.count, i + distance * (lag - 1) / STEP)
      const slot = Math.floor(pose)
      const a = i ? this.path[(this.index + COUNT - slot) % COUNT] : head
      const b = slot === this.count ? a : this.path[(this.index + COUNT - slot - 1) % COUNT]
      const blend = pose - slot
      for (let k = 0; k < 2; k++) {
        const side = k ? 1 : -1
        const spin = side * (distance * 1.52 - time * 3.6) + k * 2.1
        const curl = Math.sin(spin) * spread, lift = Math.cos(spin) * spread
        for (let layer = 0; layer < layers; layer++) {
          const heel = layer === 2, roll = layer === 1
          const anchor = heel ? this.heel.lerpVectors(a.sources[k + 2], b.sources[k + 2], blend) : point.sources[k]
          this.delta.subVectors(point.center, position).add(anchor)
          // Air rolls outward and down off the hips. The outer eddy peels
          // away in both height and depth, so it separates in side views.
          const width = heel ? .105 + .32 * spread : .16 + .41 * spread + .035 * distance
          if (heel) {
            // Gradually shed fore/aft ankle motion after toe-off so the
            // recovering leg cannot pull a folded loop through the foot.
            const along = (anchor.x * right.z - anchor.z * right.x) * .72 * spread
            this.delta.x -= along * right.z
            this.delta.z += along * right.x
            this.delta.addScaledVector(right, side * .17 * spread + .049 * curl)
            this.delta.y += (.26 - anchor.y) * .52 * spread
          } else {
            this.delta.addScaledVector(right, side * .21 * spread + (roll ? .23 : .058) * curl)
            this.delta.y += (roll ? .215 : .047) * lift - .28 * spread
          }
          const { x, y, z } = this.delta
          const dx = right.x * width, dz = right.z * width
          const j = layer * STRIDE + i * 4 + k * 2
          const impulse = heel ? a.push[k] + blend * (b.push[k] - a.push[k]) : 0
          this.sections.setXYZW(j, right.x, right.z, layer, impulse)
          this.sections.setXYZW(j + 1, right.x, right.z, layer, impulse)
          this.coords.setXYZ(j, -width, distance, side * width)
          this.coords.setXYZ(j + 1, width, distance, side * width)
          this.positions.setXYZ(j, x - dx, y, z - dz)
          this.positions.setXYZ(j + 1, x + dx, y, z + dz)
        }
      }
    }
    this.mesh.geometry.setIndex(reduced ? this.reducedIndex : this.fullIndex)
    // Stop submitting triangles once even the longest plume is transparent.
    this.mesh.geometry.setDrawRange(0, Math.min(this.count, 1 + Math.ceil(6.17 / STEP)) * layers * 12)
    this.positions.needsUpdate = this.coords.needsUpdate = this.sections.needsUpdate = true
  }
}
