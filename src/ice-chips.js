import * as T from 'three'
import { clamp, random } from './rules.js'
import { feedbackAt, hasFrozenWater } from './surface.js'
import { GRAVITY } from './terrain.js'
import { env } from './graphics.js'

const LIMIT = 384
// A chipped pentagonal plate with a recessed underside and a narrow frosted
// bevel. Duplicate vertices along each break for independent facet normals.
function plate() {
  const points = [], faces = []
  const rim = [[-.59,-.24],[-.19,-.52],[.53,-.29],[.39,.38],[-.32,.55]]
  const ring = (s,y,x) => rim.map(([a,b]) => [x+a*s,y,b*s])
  const bottom = ring(.76,-.5,.07), edge = ring(1,.24,0), top = ring(.84,.5,-.018)
  function triangle(a,b,c,face) {
    points.push(...a,...b,...c)
    faces.push(face,face,face)
  }
  // A soft contact shadow shares the same instance and launch data.
  triangle([-1,0,-1],[-1,0,1],[1,0,-1],-1)
  triangle([1,0,-1],[-1,0,1],[1,0,1],-1)
  for (let i=0; i<rim.length; i++) {
    const j = (i+1)%rim.length
    triangle(bottom[i],edge[i],bottom[j],0)
    triangle(bottom[j],edge[i],edge[j],0)
    triangle(edge[i],top[i],edge[j],1)
    triangle(edge[j],top[i],top[j],1)
    if (i && j) {
      triangle(top[0],top[j],top[i],2)
      triangle(bottom[0],bottom[i],bottom[j],0)
    }
  }
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points,3))
  g.setAttribute('facet', new T.Float32BufferAttribute(faces,1))
  for (const name of ['origin','velocity','shape'])
    g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(LIMIT*4),4).setUsage(T.DynamicDrawUsage))
  g.setAttribute('supportY',new T.InstancedBufferAttribute(new Float32Array(2*LIMIT),2).setUsage(T.DynamicDrawUsage))
  return g
}

export class IceChips {
  constructor(clock, cracks) {
    this.clock = clock
    this.cracks = cracks
    this.sole = new T.Vector3()
    this.mesh = new T.Mesh(plate(), new T.ShaderMaterial({
      uniforms: { clock, sun: env.sun, blueHour: env.blueHour },
      vertexShader, fragmentShader,
      // Keep scene depth in the alpha channel for the final speed pass.
      transparent: true, blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    }))
    this.mesh.frustumCulled = false
    this.reset()
  }
  reset() {
    this.support = this.mesh.visible = false
    this.next = this.mesh.geometry.instanceCount = this.until = 0
    this.lastLanding = -1
    this.rng = random(317,89)
  }
  update(time) {
    if (this.mesh.visible && time >= this.until) this.reset()
  }
  foot(world, p, runner, step, moved, reduced) {
    if (!hasFrozenWater(p.age)) return
    const plant = moved > 0 && !p.air && !p.blocked && !p.wall && runner.footContact(this.sole)
    const strike = plant && (step || !this.support)
    this.support = plant
    if (!strike || this.clock.value-this.lastLanding < .09) return
    const { x,z } = this.sole
    if (feedbackAt(world.at(x,z),x,z,p.age)?.id !== 'ice') return
    const floor=world.at(x,z)?.floe?world.height(x,z):0
    if(!floor)this.cracks?.strike(world,p,x,z,reduced)
    this.burst(p,x,z,reduced,'step',runner.stepSide ? -1 : 1,0,floor,world)
  }
  land(world,p,force,reduced) {
    if (force < .14 || !hasFrozenWater(p.age) || feedbackAt(world.at(p.x,p.z),p.x,p.z,p.age)?.id !== 'ice') return
    this.lastLanding = this.clock.value
    const floor=world.at(p.x,p.z)?.floe?world.height(p.x,p.z):0
    if(!floor)this.cracks?.strike(world,p,p.x,p.z,reduced,force)
    this.burst(p,p.x,p.z,reduced,'land',0,force,floor,world)
  }
  // Launch in the contact frame once. Previously ejected pieces retain
  // their momentum when the player turns, stops or leaves the ice.
  burst(p,x,z,reduced,source,side,force=0,floor=0,world=null) {
    const front = source === 'front', landing = source === 'land'
    const r = this.rng, time = this.clock.value
    const speed = clamp((p.v-34)/92)
    const stride = source === 'step' ? .68 + .32*clamp(p.v/48) : 1
    const power = (.7 + .5*speed + .46*force) * stride * (reduced ? .55 : 1)
    const count = landing ? (reduced ? 6 : 16+Math.ceil(18*force))
      : front ? (reduced ? 1 : 5) : (reduced ? 3 : Math.ceil(12*stride))
    const dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw)
    const g = this.mesh.geometry, { origin,velocity,shape } = g.attributes
    for (let k=0; k<count; k++) {
      const i = this.next++ % LIMIT
      const large = front ? k===0 : k%4===0
      const sign = front ? side : landing ? (k%2 ? -1 : 1) : (r()<.72 ? side : -side)
      const outward = 1 - .23*sign*(p.turn || 0)
      const across = sign * (5 + 12*r()) * power * outward
      const carry = p.running && !p.blocked ? p.v * (front ? .14+.39*r() : .61+.36*r()) : 0
      const along = carry + (r()-.5)*(landing ? 19 : 4)
      const up = Math.min(14, (large ? 6+5*r() : 3+10*r()) * power)
      const size = (large ? .26+.28*r() : .036+.15*r()**2) * power * (front ? 1 : .81)
      const spin = sign*(large ? 6+r()*9 : 13+r()*15)*(reduced ? .52 : 1)
      // A chip that clears the moving edge lands on the lower sheet.
      const vx=dx*along-dz*across,vz=dz*along+dx*across,t=2*up/GRAVITY
      const end=floor?Math.min(floor,world.height(x+vx*t,z+vz*t)):0
      g.attributes.supportY.setXY(i,floor,end)
      origin.setXYZW(i,x,z,time,r()*6.28)
      velocity.setXYZW(i,vx,up,vz,spin)
      shape.setXYZW(i,size,size*(.22+.36*r()),size*(.81+.85*r()),r())
    }
    g.attributes.supportY.needsUpdate=true
    origin.needsUpdate = velocity.needsUpdate = shape.needsUpdate = true
    g.instanceCount = Math.min(LIMIT,this.next)
    this.until = time + 1.2
    this.mesh.visible = true
  }
}

const vertexShader = `
attribute vec2 supportY;
attribute vec4 origin, velocity, shape;
attribute float facet;
varying vec3 view, local;
varying float face, tint;
uniform float clock;
mat2 rotate2(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main(){
  float t=clock-origin.z;
  const float g=${GRAVITY.toFixed(1)};
  float speed=sqrt(velocity.y*velocity.y+2.*g*(supportY.x-supportY.y));
  float hit=(velocity.y+speed)/g;
  float after=max(0.,t-hit);
  float bounce=.64*speed/g;
  float slide=max(0.,after-bounce);
  if(slide>.31 || t<0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  float flight=min(t,hit);
  float y=max(0.,supportY.x-supportY.y+flight*(velocity.y-.5*g*flight))+.5*g*after*max(0.,bounce-after);
  float travel=flight+.59*min(after,bounce)+.37*slide*(1.-slide);
  // Slow the rotation on impact and settle on the nearest broad face.
  float angle=velocity.w*(flight+.38*min(after,bounce));
  float rest=3.14159*floor(velocity.w*(hit+.38*bounce)/3.14159+.5);
  angle=mix(angle,rest,smoothstep(.0,bounce+.04,after));
  float scale=(1.-smoothstep(.09,.31,slide))*smoothstep(0.,.032,t);
  vec3 v=position;
  // Vary the taper and skew of the broken sides within one instance batch.
  v.x*=1.+v.z*(shape.w-.5)*2.2;
  v.z+=v.x*(fract(shape.w*13.)-.5)*.7;
  v*=shape.xyz;
  mat2 roll=rotate2(angle), yaw=rotate2(origin.w+velocity.w*travel*.41);
  v.xy=roll*v.xy;
  v.xz=yaw*v.xz;
  vec2 xz=origin.xy+velocity.xz*travel;
  float base=.5*shape.y*abs(cos(angle))+.6*shape.x*abs(sin(angle));
  vec3 point=vec3(xz.x,y+base*scale+.01,xz.y)+v*scale;
  if(facet<0.){
    vec2 span=shape.xz*scale*(.87+.34*y);
    point=vec3(xz.x,.019,xz.y);
    point.xz+=yaw*(position.xz*span);
  }
  point.y+=supportY.y;
  gl_Position=projectionMatrix*(viewMatrix*vec4(point,1.));
  view=cameraPosition-point;
  local=position;
  face=facet;
  tint=facet<0. ? y : shape.w;
}`

const fragmentShader = `
varying vec3 view, local;
varying float face, tint;
uniform float blueHour;
uniform vec3 sun;
void main(){
  float dist=length(view);
  float alpha=smoothstep(2.5,4.8,dist)*(1.-smoothstep(34.,68.,dist));
  if(face<0.){
    float shade=(1.-smoothstep(.01,.88,dot(local.xz,local.xz)))*(1.-smoothstep(.04,1.35,tint));
    if(shade*alpha<.04) discard;
    gl_FragColor=vec4(.02,.105,.21,.46*shade*alpha);
    return;
  }
  vec3 N=normalize(cross(dFdx(view),dFdy(view))), V=normalize(view);
  vec3 sky=reflect(-V,N);
  float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
  float glint=pow(max(0.,dot(sky,sun)),26.);
  float light=.5+.5*dot(N,normalize(vec3(-.6,.73,-.4)));
  vec3 core=mix(vec3(.045,.28,.51),vec3(.44,.87,1.),.31+.36*light+.28*local.y+.18*tint);
  float band=local.y+.31*local.x-.18*local.z;
  float frost=smoothstep(.12,.49,band+.07*sin(42.*local.z+19.*local.x));
  float reflection=smoothstep(.36,.54,sky.y+.21*band);
  core+=vec3(.27,.22,.16)*frost+.16*reflection;
  vec3 white=vec3(.89,.99,1.);
  vec3 c=face<.5 ? core : face<1.5 ? white : mix(core,white,.39+.53*light);
  c=mix(c,white,.5*rim+.25*smoothstep(.55,1.,sky.y));
  c*=mix(vec3(1.),vec3(.62,.81,1.),blueHour);
  c+=vec3(.8,.94,1.)*glint;
  if(alpha<.04) discard;
  gl_FragColor=vec4(c,alpha);
}`
