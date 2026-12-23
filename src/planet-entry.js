import * as T from 'three'
import { clamp, mix } from './rules.js'
import { cumulus } from './cumulus.js'
import { smooth } from './motion.js'

// Fractional increase in eye distance shared by a planet and its backlight.
// The initial point opens into a silhouette, then reaches true scale at 3.
export function extraDepth(distance,range) {
  const far=Math.max(0,(distance-3)/(range-3))
  return (14*far**2+226*far**6)/Math.max(distance,1)
}

// Local scale for the dive. The route, collision radius and steering stay
// in orbital coordinates. Limit the fraction of remaining altitude crossed
// per second so thin air and low clouds are readable even at high speed.
export class PlanetEntry {
  constructor() {
    this.amount = 0
    this.framing = 0
    this.skyFov = 0
    this.relative = new T.Vector3()
    this.arm = new T.Vector3()
    this.aim = new T.Quaternion()
    this.rotation = new T.Quaternion()
    this.previous = new T.Quaternion()
    this.following = false
    this.euler = new T.Euler(0,0,0,'YXZ')
  }
  scale(rig, planet, speed, blend) {
    this.amount = 0
    this.framing = 0
    if (!rig.active) this.following=false
    if (!planet || !blend || rig.reduced) return 1
    this.relative.subVectors(rig.position,planet.attractor)
    const radius = planet.bodies[0].w
    const altitude = this.relative.length()/radius-1
    const inward = -this.relative.normalize().dot(rig.velocity)
    // An ordinary crossing passes through the belt at full speed. Ease
    // into the dive only when the trajectory approaches the planet itself.
    const miss=(altitude+1)*Math.sqrt(Math.max(0,1-inward*inward))
    const aim=planet.ringed || planet.binary || planet.pulsar ? 1-smooth(1.02,1.31,miss) : 1
    // Enter the same local flight scale on large and compact bodies.
    // Keep travel, framing and atmospheric effects on separate curves.
    const approach = aim*blend*(1-smooth(.52,2.1,altitude))*smooth(-.06,.48,inward)
    this.amount = approach
    const target=blend*(1-smooth(.98,1.29,miss))*smooth(.12,.44,inward)
    // Use log altitude for even growth across orders of magnitude.
    // A double star must first resolve into a single inbound target.
    const start=planet.binary ? 2.95 : 3.55
    const progress=clamp(Math.log(start/Math.max(.8,altitude))/Math.log(start/.8))
    this.framing=target*mix(progress,smooth(0,1,progress),.46)
    if (!approach && (!target || speed<=radius*2.9)) return 1
    // Approach relative to the cloud banks, then the ground. Their
    // apparent expansion depends on the distance to each, not the
    // planet centre. Keep the faster approach until the tops are close.
    const h = Math.max(0,altitude)
    const ground = (.085+1.75*h)*(1-.725*smooth(.012,.052,h))
    const cloud = (2.23-.26*smooth(.18,.48,h))*Math.max(0,h-.15)
    // The surface footprint is proportional to h + .025 (see surface).
    // Stars have no cloud belt: accelerate all the way to the crust
    // instead of lingering at the height of an invisible cloud deck.
    const stellar=planet.binary || planet.pulsar
    const plunge=(h+.025)*(2.38+2.8*.16/(h+.16))
    const bank=Math.hypot(ground,cloud)
    const rush=Math.min(1.04+.58*smooth(.56,.81,h),2.72*(h-.126))
    const rate=stellar ? plunge : Math.max(bank,rush)
    const local=mix(bank,rate,target*(1-smooth(.69,.94,h)))
    const limit=radius*local
    // At orbital speed a small star can pass through the entire lens in
    // a handful of ticks. Ease into the local speed limit before the
    // cloud bank for fast, inbound trajectories only.
    const outer=radius*(1.44*h+3*Math.max(0,h-2.15)**2)
    const entry=mix(limit,outer,smooth(.56,1.1,h))
    const orbit=mix(1,Math.min(1,entry/speed),target*smooth(2.9,4,speed/radius))
    return mix(orbit,Math.min(1,limit/speed),approach)
  }
  frame(camera,hero,rig,planet,unit,dt) {
    const wasFollowing=this.following
    this.following=this.amount>0
    this.skyFov=!rig.shot && (this.framing || this.amount) ? camera.fov : 0
    this.compose(camera,hero,rig,planet,unit)
    if (rig.reduced || rig.shot?.time>0) { this.following=false; return }
    // A fast turn can carry a near miss out of the atmosphere in a
    // single frame. Rotate the boom and camera together until the chase
    // catches up, preserving the head's screen position throughout.
    const delta=wasFollowing ? this.previous.angleTo(camera.quaternion) : 0
    if (delta>4.5*dt) {
      this.previous.rotateTowards(camera.quaternion,4.5*dt)
      this.rotation.copy(camera.quaternion).invert().premultiply(this.previous)
      camera.position.sub(hero).applyQuaternion(this.rotation).add(hero)
      camera.quaternion.copy(this.previous)
      this.following=true
    }
    if (this.following) this.previous.copy(camera.quaternion)
  }
  compose(camera,hero,rig,planet,unit) {
    const {pass,heading} = rig
    const amount = this.amount
    pass.descent = amount
    pass.heating = 0
    if (!amount && !this.framing) return
    const altitude = planet ? Math.max(0,rig.position.distanceTo(planet.attractor)/planet.bodies[0].w-1) : 0
    // A shallow pass can leave the hot layer before the peak.
    pass.heating = smooth(.84,1,amount)*smooth(.062,.22,altitude)*(1-smooth(.28,.746,altitude))
    const portrait = clamp((1.25-camera.aspect)/.8)
    const dive = 1-smooth(0,.66,altitude)
    const shoulder=smooth(.022,.135,altitude)*(1-smooth(.27,.47,altitude))
    const passage=smooth(.015,.072,altitude)*(1-smooth(.235,.396,altitude))
    const side = (1-.4*portrait)*(.53-.31*dive+.135*shoulder-.142*passage)
    // Sweep up over the luminous flank as the head enters the cloud,
    // then settle behind it for the ground strike. Use altitude so an
    // oblique approach follows the same beats without a timed camera cut.
    const arc = smooth(.075,.22,altitude)*(1-smooth(.25,.71,altitude))
    const lift = (.21-.06*portrait)*arc
    const unitScale=planet?.pulsar ? planet.bodies[0].w : 1
    const depth = Math.min(pass.range,unit*unitScale*(.014+.24*altitude))
    // Settle into the cloud lens before the first bank. Widening the
    // field here would cancel the forward motion of the terrain.
    const fov = 75+8*portrait+(4+4*pass.intensity)*smooth(.015,.12,altitude)
      +6*smooth(.25,1.55,altitude)
    this.arm.set(side*(1-.38*arc),.165+lift,1).multiplyScalar(depth).applyQuaternion(heading).add(hero)
    this.aim.setFromEuler(this.euler.set(.155-.13*dive-.77*lift,.62*side*(1-.38*arc),-.12+.1*dive+.22*arc))
      .premultiply(heading)
    camera.quaternion.slerp(this.aim,amount)
    camera.position.lerp(this.arm,amount)
    camera.fov=mix(camera.fov,fov,amount)
    // Narrow the luminous train along with the boom. Its apparent length
    // still comes from the recorded 3D path, not a stretched overlay.
    pass.span=mix(pass.span,depth*.78,amount)
    pass.width=mix(pass.width,depth*Math.tan(fov*Math.PI/360)*.023,amount)
    // During the hold the closest live body may be the next planet.
    if (planet && (!rig.shot || !rig.shot.time || rig.shot.time>=rig.shot.end-1.12))
      this.surface(camera,hero,rig,planet.bodies[0].w*unit,planet.attractor,altitude,portrait,dive,arc)
  }
  surface(camera,hero,rig,radius,center,altitude,portrait,dive,arc) {
    // Keep the flight camera on flybys. On an inbound trajectory, turn
    // toward the patch of surface directly under the meteor.
    const {heading,pass}=rig
    const normal=this.relative.subVectors(rig.position,center).normalize()
    const back=this.arm.set(0,0,1).applyQuaternion(heading)
    const inward=clamp(normal.dot(back))
    const miss=(1+altitude)*Math.sqrt(1-inward*inward)
    const focus=this.framing
    if (!focus) return
    this.following=true

    // A corner ray spans the diagonal half-angle. Fit this inside the
    // angular radius of the disc, including room for the offset boom.
    const boom=Math.min(pass.range,radius*(.009+.20*altitude))
    const distance=1+altitude+1.16*boom/radius
    const diagonal=Math.hypot(1,camera.aspect)
    // Meet the incoming lens at .8 radii, with the limb outside all four corners.
    const base=Math.tan(camera.fov*Math.PI/360)
    // The diagonal footprint is (h + boom/radius) * field. Add a
    // constant to that footprint near contact, so the lens opens mostly
    // in the final metres and never cancels the rush over the terrain.
    const field=.47+.010*(1-smooth(.22,.78,altitude))/(.009+1.2*altitude)
    const lens=Math.min(base,field/diagonal)
    const room=Math.max(0,Math.asin(1/distance)-Math.atan(lens*diagonal))
    const tilt=Math.min(.82,(.46+.12*smooth(0,.12,altitude))*room/Math.max(.01,Math.acos(inward)))
    this.aim.setFromUnitVectors(back,normal).multiply(heading).slerp(heading,tilt)
    const lateral=normal.dot(this.arm.set(1,0,0).applyQuaternion(heading))
    const bank=-.58*Math.tanh(3*lateral)*(1-smooth(.3,1.6,altitude))*(1-smooth(.65,1.08,miss))
    this.aim.multiply(this.rotation.setFromEuler(this.euler.set(0,0,bank-.12+.1*dive+.16*arc)))

    // Interpolate the head's projected position, so a narrow lens on a
    // small body cannot crop the meteor during the handoff.
    this.arm.subVectors(camera.position,hero).applyQuaternion(this.rotation.copy(camera.quaternion).invert())
    const depth=this.arm.z*Math.pow(boom/this.arm.z,focus)
    const tan=base*Math.pow(lens/base,focus)
    const x=mix(this.arm.x/(base*this.arm.z),.20-.08*portrait-.09*arc,focus)
    const y=mix(this.arm.y/(base*this.arm.z),.30+.18*arc-.09*dive,focus)
    pass.width=depth*tan*mix(pass.width/(base*this.arm.z),.023,focus)
    pass.span=depth*mix(pass.span/this.arm.z,.78,focus)
    camera.quaternion.slerp(this.aim,focus)
    camera.position.set(x*tan,y*tan,1).multiplyScalar(depth).applyQuaternion(camera.quaternion).add(hero)
    camera.fov=Math.atan(tan)*360/Math.PI
  }
}

// Included in the rocky planet shader. These are intersections of each
// camera ray with concentric shells, in units of one planetary radius.
export const fieldNoise = `
float field(vec2 p){
  float f=0.,amp=.53;
  for(int i=0;i<6;i++){
    f+=amp*noise(p);
    p=mat2(1.76,1.06,-1.06,1.76)*p;
    amp*=.515;
  }
  return f;
}
`
export const geography = fieldNoise + `
vec2 atlas(vec3 p){
  return p.xy+vec2(.21,-.34)*(p.z-1.);
}
float mountains(vec2 p){
  float h=0., w=.52;
  for(int i=0;i<5;i++){
    float ridge=1.-abs(2.*noise(p)-1.);
    h+=ridge*ridge*w;
    p=mat2(1.79,1.12,-1.12,1.79)*p;
    w*=.49;
  }
  return h;
}
vec3 terrain(vec3 n,float height){
  vec2 q=atlas(n);
  vec2 bend=vec2(field(q*12.),field(q*11.+43.));
  vec2 p=q+.041*(bend-.5);
  float rock=field(p*47.);
  float continent=field(6.2*p+vec2(2.3,8.6))+.32*(rock-.5);
  float shore=smoothstep(.445,.47,continent);
  float water=smoothstep(.20,.48,continent);
  vec3 ocean=mix(vec3(.003,.018,.052),vec3(.024,.17,.246),water*water);
  vec2 ridgeUV=116.*q+2.3*bend+vec2(.26*rock,.38*rock);
  float detail=mountains(q*980.+bend*4.);
  float ridge=mountains(ridgeUV);
  float light=clamp(.52+3.9*(ridge-mountains(ridgeUV+vec2(.124,-.085))),0.,1.);
  float summit=smoothstep(.54,.82,.8*ridge+.2*detail+.32*(rock-.45)+.31*(continent-.55));
  vec3 land=mix(vec3(.023,.046,.082),vec3(.135,.149,.167),rock);
  land=mix(land,vec3(.37,.49,.59),summit)*(.27+light*.75)*(.67+.82*detail);
  // Fine relief only resolves under the lowest deck.
  if(height<.1){
    vec2 micro=q*4100.+vec2(detail,rock)*2.7;
    float slope=mountains(micro)-mountains(micro+vec2(.15,-.1));
    land*=1.+(1.-smoothstep(.012,.1,height))*clamp(slope*3.6,-.52,.88);
  }
  vec3 ground=mix(ocean,land,shore);
  // Fractal coast lights remain fixed to the surface as mountain ranges
  // resolve into individual ridges. Fade unresolved points at altitude.
  float cities=smoothstep(.47,.71,field(q*97.))*shore*(1.-smoothstep(.47,.64,continent));
  float district=noise(q*1040.);
  float roads=smoothstep(.71,.95,district)+.4*exp(-abs(district-.53)*58.);
  float lamps=smoothstep(.56,.91,noise(q*8920.))*(1.-smoothstep(.03,.14,height));
  ground+=vec3(1.34,.79,.32)*cities*(.055+roads*(.29+lamps*2.6)+.095*lamps);
  float rim=pow(1.-clamp(-dot(v,n),0.,1.),2.);
  float haze=clamp(.25*height+.84*rim,0.,.94);
  return mix(ground,vec3(.074,.225,.475),haze)+vec3(.38,.58,.72)*rim;
}

`
export const atmosphere = geography + cumulus + `
vec4 atmosphere(vec4 base,float altitude,float amount){
  vec3 origin=(eye-bodies[0].xyz)/bodies[0].w;
  vec4 air=cumulus(base,origin,altitude,false,false,false);
  float limb=length(cross(origin,v))-1.;
  float facing=smoothstep(.0,.26,-dot(origin,v));
  float glow=facing*exp(-abs(limb)*12.)*smoothstep(.245,.5,altitude);
  air.rgb+=vec3(.047,.23,.61)*glow;
  air.a=max(air.a,.71*glow);
  return mix(base,air,amount);
}
`
