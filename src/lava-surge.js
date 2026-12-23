import * as T from 'three'
import { random, clamp, MAX_SPEED, pace, LIGHT } from './rules.js'
export { faultDistance } from './terrain.js'
import { GRAVITY, terrainStride, faultDistance } from './terrain.js'
import { turbulence } from './dust.js'
import { env } from './graphics.js'

const LIMIT = 768
const SONIC = pace(120).v, HYPER = pace(360).v, C = pace(LIGHT).v

// Use the game's scene speeds so the growing front follows the chase
// camera through the sonic, light and final superluminal stretches.
function intensity(speed,reduced) {
  const sonic = clamp((speed-SONIC)/(HYPER-SONIC))
  const light = clamp((speed-HYPER)/(C-HYPER))
  const beyond = clamp((speed-C)/(MAX_SPEED-C))
  return (.19*sonic+.46*light+.35*beyond)*(reduced ? .36 : 1)
}

// On each terrain triangle the floor changes linearly along the flight.
// Intersect the parabola with that plane before entering the next face.
function flight(world,x,y,z,vx,vy,vz) {
  const limit = (vy + Math.sqrt(vy*vy+2*GRAVITY*(Math.max(y,0)+20))) / GRAVITY
  let t = 0, floor = y
  while (t < limit) {
    const dt = terrainStride(x+vx*t,z+vz*t,vx,vz,limit-t)
    const end = t+dt
    const next = world.height(x+vx*end,z+vz*end)
    if (y+(vy-.5*GRAVITY*end)*end <= next) {
      const clearance = Math.max(0,y+(vy-.5*GRAVITY*t)*t-floor)
      const rise = vy-GRAVITY*t-(next-floor)/dt
      return t+(rise+Math.sqrt(rise*rise+2*GRAVITY*clearance))/GRAVITY
    }
    t = end
    floor = next
  }
  return limit
}

function streams() {
  const g = new T.InstancedBufferGeometry()
  const positions = [], indices = [], sides = 10, rings = 17
  // Duplicate the seam so the wrapped material never interpolates
  // backwards across the circumference.
  const stride = sides+1
  for (let i=0; i<=rings; i++) for (let j=0; j<=sides; j++) {
    positions.push(j/sides,i/rings,0)
    if (i===rings || j===sides) continue
    const k = i*stride+j
    indices.push(k,k+1,k+stride,k+1,k+1+stride,k+stride)
  }
  g.setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  for (const name of ['vent','velocity','shape'])
    g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(LIMIT*4),4).setUsage(T.DynamicDrawUsage))
  return g
}

// Share the flight data with soft light around the hot stream. The
// terrain still occludes the far side of a vent as the camera turns.
function radiance(mesh,clock) {
  const g = new T.InstancedBufferGeometry(), quad = new T.PlaneGeometry(2,2)
  g.setIndex(quad.index)
  g.setAttribute('position',quad.attributes.position)
  for (const key of ['vent','velocity','shape']) g.setAttribute(key,mesh.geometry.attributes[key])
  const glow = new T.Mesh(g,new T.ShaderMaterial({
    uniforms: {clock, depthMap:{value:null}, soft:{value:false}}, transparent:true, depthWrite:false,
    blending:T.CustomBlending, blendSrc:T.SrcAlphaFactor, blendDst:T.OneFactor,
    blendSrcAlpha:T.ZeroFactor, blendDstAlpha:T.OneFactor,
    vertexShader: `
      attribute vec4 vent, velocity, shape;
      uniform float clock;
      varying vec4 halo;
      void main(){
        float age=clock-vent.w;
        float t=max(age-shape.y*.82, min(age*.45,.04));
        if(age<0. || t>=velocity.w || t>.42){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 p=vent.xyz+t*(velocity.xyz-vec3(0.,${(GRAVITY*.5).toFixed(1)}*t,0.));
        vec4 eye=viewMatrix*vec4(p,1.);
        float radius=shape.x*mix(3.8,7.4,step(.5,shape.w));
        float gain=smoothstep(2.,5.,-eye.z)*(1.-smoothstep(32.,77.,-eye.z));
        gain*=smoothstep(.0,.055,age)*(1.-smoothstep(.055,.42,t));
        halo=vec4(position.xy,gain,radius);
        eye.xy+=position.xy*radius;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec4 halo;
      uniform sampler2D depthMap;
      uniform bool soft;
      void main(){
        float k=max(0.,1.-dot(halo.xy,halo.xy));
        float gain=halo.z;
        if(soft){
          vec2 st=gl_FragCoord.xy/vec2(textureSize(depthMap,0));
          float depth=texture2D(depthMap,st).r;
          float gap=(depth-gl_FragCoord.z)/max(1.-depth,.000001)/gl_FragCoord.w;
          // Let the near part of the halo light the lip of the vent.
          gain*=smoothstep(-.85*halo.w,.12*halo.w,gap);
        }
        gl_FragColor=vec4(1.,.19,.012,.30*k*k*k*gain);
      }`,
  }))
  glow.frustumCulled = false
  return glow
}

export class LavaSurge {
  constructor(clock) {
    this.clock = clock
    this.mesh = new T.Mesh(streams(),new T.ShaderMaterial({
      uniforms: { clock, field: {value:turbulence()}, blueHour:env.blueHour }, vertexShader, fragmentShader,
      transparent: true, side:T.DoubleSide, forceSinglePass:true,
      // The speed pass stores scene depth in alpha.
      blending:T.CustomBlending, blendSrc:T.SrcAlphaFactor, blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.ZeroFactor, blendDstAlpha:T.OneFactor,
    }))
    this.mesh.frustumCulled = false
    this.glow = radiance(this.mesh,clock)
    this.reset()
  }
  reset() {
    this.mesh.visible = false
    this.next = this.until = this.mesh.geometry.instanceCount = this.glow.geometry.instanceCount = 0
  }
  render(renderer,camera,depth) {
    if (!this.mesh.visible) return
    const u = this.glow.material.uniforms
    u.depthMap.value = depth ?? null
    u.soft.value = !!depth
    // Use the soft intersection when the scene depth is available.
    // Direct rendering still needs the hardware depth test.
    this.glow.material.depthTest = !depth
    this.glow.geometry.instanceCount = this.mesh.geometry.instanceCount
    renderer.render(this.glow,camera)
    renderer.render(this.mesh,camera)
  }
  update(time) {
    if (this.mesh.visible && time>=this.until) this.reset()
  }
  lead(speed,reduced) {
    // Give the jets time to rise before the runner reaches them. At
    // maximum speed retain room for the passing jets in the instance pool.
    return Math.min(speed*(reduced ? .18 : .23), reduced ? 23 : 41+14*clamp((speed-C)/(MAX_SPEED-C)))
  }
  front(world,p,dx,dz,ahead,elapsed,reduced) {
    const heat = intensity(p.v,reduced)
    const reach = reduced ? 0 : clamp((heat-.24)/.42)
    // Pressure samples are evenly spaced, ruptures are not. Seed at the
    // swept location (not the current frame) and let the two sides fail
    // independently. A strong rupture can have a scatter of smaller vents.
    const r = random(Math.round((p.x+dx*ahead)*100),Math.round((p.z+dz*ahead)*100))
    for (const side of [-1,1]) {
      const nx = -dz*side, nz = dx*side
      if (!reduced && r()<.105) continue
      const size = reduced ? .57 : .49+1.43*r()**1.12
      const sites = reduced ? 1 : 1+Math.floor(r()*(1.1+.49*size+1.62*reach))
      const center = (r()-.5)*4.4
      const inner = 1.22+1.6*heat*heat
      const width = 3.6+reach*7.2
      const target = r()**2.2
      for (let k=0; k<sites; k++) {
        const a0 = ahead+center+(k ? (r()-.5)*6 : 0)
        const b0 = inner+width*(k===1 ? 1-target : k ? .06 : target)
        let best = .115, x, z, along
        for (let j=0; j<40; j++) {
          const a = a0+4.6*(r()-.5)
          const b = inner+width*(k>1 ? r()**2.5 : r())
          const X = p.x+dx*a+nx*b, Z = p.z+dz*a+nz*b
          const score = faultDistance(X,Z)+.006*Math.abs(a-a0)+.011*Math.abs(b-b0)
          if (score>=best) continue
          best = score
          x = X
          z = Z
          along = a
        }
        if (x===undefined || !world.at(x,z)) continue
        const y = world.height(x,z)
        if (Math.abs(y-p.y)>6+heat*10) continue
        const delay = r()**2*(k ? .068 : .025)
        const start = this.clock.value-elapsed+(along-ahead)/p.v+delay
        const strength = (1-.19*side*(p.turn || 0))*(k ? .4+1.05*r()**1.55 : size)
        this.erupt(world,x,y,z,nx,nz,dx,dz,start,strength,p.v,reduced)
      }
    }
  }
  erupt(world,x,y,z,nx,nz,dx,dz,start,strength,speed,reduced) {
    const g = this.mesh.geometry, { vent, velocity, shape } = g.attributes
    const heat = intensity(speed,reduced)
    const r = random(x*193,z*89)
    // A wide, low fan throws material sideways. A short impulse breaks
    // free of the ground while its slower neighbours are still rising.
    const fan = !reduced && r()<.22
    const pulse = !reduced && r()<.26
    const pressure = (.9+.38*r())*(fan ? .6 : 1)
    const lift = strength**.85*pressure*(1+1.2*heat+3.55*heat*heat)
    // Soften the fastest ejecta at low speed without flattening the
    // tips into a common height. Open up the range as pressure grows.
    const ceiling = 23+155*heat*heat
    const span = Math.sqrt(strength)*(fan ? 1.25 : .29+.65*r())*(1+heat+1.48*heat*heat)
    const thickness = strength*(.83+.55*r())*(fan ? 1.26 : 1)*(1+.79*heat+2.15*heat*heat)
    const before = this.next
    const count = reduced ? 5 : Math.round(4+strength*(7+4*r()+3*heat))
    const streams = reduced ? 1 : 2+Math.floor(strength*(1+2*r()+heat))
    const delay = (.025+.106*r())*(1-.43*heat)
    const lean = (r()-.5)*16
    // A second mouth opens a short distance along the same hot seam.
    // Reject samples on the runner's side and across changes in relief.
    let sx=x, sy=y, sz=z, best=.108
    const reach = (.43+.54*r())*(1+.65*heat)
    const angle = Math.PI*2*r()
    if (!reduced) for (let j=0; j<12; j++) {
      const a = angle+j*Math.PI/6
      const ox = reach*Math.cos(a), oz = reach*Math.sin(a)
      if (nx*ox+nz*oz<0) continue
      const d = faultDistance(x+ox,z+oz)
      if (d>=best) continue
      const floor = world.height(x+ox,z+oz)
      if (Math.abs(floor-y)>reach*.7) continue
      sx=x+ox
      sy=floor
      sz=z+oz
      best=d
    }
    for (let k=0; k<count; k++) {
      const stream = k<streams
      const second = !reduced && (k===1 || (k>2 && r()<.36))
      const X = second ? sx : x, Y = second ? sy : y, Z = second ? sz : z
      const across = (stream ? 1.6+10*r() : 1+19*r())*span
      const along = ((second ? -lean : lean)+(r()-.5)*(stream ? 13 : 26))*(1+2.4*heat) + (.034+.1*heat)*speed
      const vx = nx*across+dx*along, vz = nz*across+dz*along
      const rise = k===0 ? 12.6 : stream ? 3+9*r() : 4+14*r()
      const vy = ceiling*Math.tanh(rise*lift/ceiling)
      const life = flight(world,X,Y,Z,vx,vy,vz)
      if (life<.055) continue
      const radius = (k===0 ? .195 : stream ? .04+.12*r() : .016+.106*r()**2.35)*thickness
      const duration = stream ? (pulse && !second ? .024+.042*r() : .084+.17*r())
        : radius*(1.5+2.1*r())/Math.hypot(vx,vy,vz)
      const born = start + (second ? delay : 0) + (k===0 ? 0 : r()*(stream ? .043 : .084)*(1-.58*heat))
      const i = this.next++ % LIMIT
      vent.setXYZW(i,X,Y,Z,born)
      velocity.setXYZW(i,vx,vy,vz,life)
      // Pack type and launch intensity together. Airborne drops keep
      // their original heat even if the runner stops or changes speed.
      shape.setXYZW(i,radius,duration,r(),stream ? 1+heat : -heat)
      this.until = Math.max(this.until,born+duration+life)
    }
    if (before===this.next) return
    vent.needsUpdate = velocity.needsUpdate = shape.needsUpdate = true
    g.instanceCount = Math.min(LIMIT,this.next)
    this.mesh.visible = true
  }
}

const vertexShader = `
attribute vec4 vent, velocity, shape;
uniform float clock;
uniform sampler2D field;
varying vec3 radial, offset, view;
varying vec4 heat;
void main(){
  float age=clock-vent.w, duration=shape.y;
  float stream=step(.5,shape.w), power=abs(shape.w-stream);
  if(age<0. || age>velocity.w+duration){gl_Position=vec4(2.,2.,2.,1.);return;}
  const float gravity=${GRAVITY.toFixed(1)};
  // Each section leaves the vent a little later than the one ahead.
  // Clamp both ends to the actual launch and landing times.
  float first=max(0.,age-duration), last=min(velocity.w,age);
  float t=mix(first,last,position.y);
  float u=(age-t)/duration;
  vec3 v=velocity.xyz;
  vec3 travel=t*(v-vec3(0.,.5*gravity*t,0.));
  vec3 tangent=normalize(v-vec3(0.,gravity*t,0.));
  vec3 across=normalize(vec3(-v.z,0.,v.x));
  vec3 up=cross(across,tangent);
  // The coordinate u travels with each parcel. Distort each ring around
  // its circumference as well as along the jet, so the outline rolls.
  float seed=shape.z, phase=seed*53.;
  float a=6.2831853*position.x;
  vec2 q=vec2(cos(a),sin(a));
  float aspect=clamp(length(v)*duration/(6.2831853*shape.x),.37,4.8);
  vec2 skin=vec2(position.x+.22*u+.09*sin(8.*u+phase)+seed,u*aspect+phase);
  float roll=textureLod(field,skin*vec2(1.,.61),2.1).r-.5;
  float taper=pow(max(0.,4.*u*(1.-u)),.42);
  float neck=1.-smoothstep(.0,.14,abs(u-.12-.3*seed));
  float swell=sin(u*(11.+16.*seed)+phase)+.58*sin(33.*u+phase*2.);
  float root=stream*(1.-smoothstep(.0,.075,t));
  float bulk=1.+roll*(.5+.72*stream)+stream*(.22*swell-.91*neck*smoothstep(.035,.18,t))+.48*root;
  float radius=shape.x*taper*clamp(bulk,.065,1.94)*smoothstep(.0,.025,age);
  vec3 n=across*q.x+up*q.y;
  vec3 curl=across*sin(13.*u+phase)+up*cos(16.*u-phase);
  // Work in local offsets for derivatives, even far from the world origin.
  offset=travel+radius*n+stream*shape.x*taper*.42*curl;
  // Submerge the open end of the stream. Broaden the foot where
  // the lava pools against the edges of the crack.
  offset.y-=root*shape.x*1.7;
  offset.xz+=root*radius*.42*n.xz;
  vec3 p=vent.xyz+offset;
  radial=n+tangent*(1.-2.*u)*mix(1.5,.37,stream);
  view=cameraPosition-p;
  heat=vec4(t,seed,power,length(view)/(1.+power*.88));
  gl_Position=projectionMatrix*(viewMatrix*vec4(p,1.));
}`

const fragmentShader = `
uniform float blueHour;
varying vec3 radial, offset, view;
varying vec4 heat;
void main(){
  // Match the large colour planes of the basalt and the warm fault
  // underneath. Only the geometry, cooling and light change the colour.
  vec3 face=normalize(cross(dFdx(offset),dFdy(offset)));
  vec3 N=normalize(mix(normalize(radial),face,.36));
  float facing=max(0.,dot(N,normalize(view)));
  float light=.5+.5*dot(N,normalize(vec3(-.68,.65,-.34)));
  float warm=.06+.48*facing+.36*light+.12*heat.y+.04*heat.z-.86*heat.x;
  warm+=.14*(1.-smoothstep(.0,.16,heat.x));
  vec3 shade=mix(vec3(.69,.18,.08),vec3(.48,.13,.17),blueHour);
  vec3 col=mix(shade,vec3(1.,.355,.07),smoothstep(.26,.61,warm));
  col=mix(col,vec3(1.,.805,.17),smoothstep(.56,.88,warm));
  col*=1.-blueHour*vec3(.055,.085,.0);
  float alpha=smoothstep(2.1,4.4,heat.w)*(1.-smoothstep(31.,55.,heat.w));
  if(alpha<.05) discard;
  gl_FragColor=vec4(col,alpha);
}`
