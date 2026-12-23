import * as T from 'three'
import { mix } from './rules.js'
import { smooth } from './motion.js'

const V = T.Vector3
const spiral = 6.8
// The lens and the sound envelopes share a local clock. Keep the last
// 1.36 s and the recoil in real time regardless of the length of the orbit.
const plungeCue = 1.96
const collapseCue = 3.32
const collapse = spiral+collapseCue-plungeCue
const origin = new V()
const zAxis = new V(0,0,1)

// Keep the guide camera on the same turn as the meteor until it climbs.
function azimuth(t) {
  return t*(.64+t*(.46+.089*t))+.00006*t**6-.081*(1-Math.exp(-t/.30))
}

// The meteor actually orbits in the inclined plane of the disc. Store a
// world-space basis at capture so neither steering nor the camera moves it.
export class Capture {
  constructor(grain) {
    this.type='blackHole'
    this.singularity=true
    this.grain=grain
    this.burst=collapse
    this.end=collapse+2.34
    this.spiral=spiral
    this.cueStart=spiral-plungeCue
    this.center=new V()
    this.normal=new V()
    this.radial=new V()
    this.tangent=new V()
    this.axis=new V()
    this.arm=new V()
    this.point=new V()
    this.rotation=new T.Matrix4()
    this.aim=new T.Quaternion()
    this.bank=new T.Quaternion()
    this.pivot=new T.Quaternion()
    this.inverse=new T.Matrix3()
    this.head=new V()
    this.view=new V()
    this.pole=new V()
    this.zero=new V()
    this.stream=new T.Vector4()
  }
  begin(system,point,rig) {
    this.active=!rig.reduced
    this.burstPlayed=rig.reduced
    this.time=0
    this.clock=system.clock
    this.radius=system.bodies[0].w
    this.center.copy(system.attractor)
    this.axis.set(0,0,-1).applyQuaternion(rig.heading)
    this.normal.set(.14,1,.23).normalize().applyMatrix3(this.inverse.copy(system.inverse).transpose())
    this.radial.subVectors(point,this.center)
    if (this.radial.dot(this.normal)<0) this.normal.negate()
    this.height=this.radial.dot(this.normal)
    this.radial.addScaledVector(this.normal,-this.height)
    this.start=this.radial.length()
    if (this.start<1e-6) this.radial.set(1,0,0).applyMatrix3(this.inverse).projectOnPlane(this.normal)
    this.radial.normalize()
    this.tangent.crossVectors(this.normal,this.radial)
    // Choose the upright side once. Approaching from below the disc must
    // not make slerp take the opposite half-turn halfway through a bank.
    const up=this.point.set(0,1,0).applyQuaternion(rig.heading)
    const upright=up.dot(this.normal)
    this.roll=Math.atan2(-up.dot(this.tangent),upright)*(1-smooth(.48,.83,upright))
  }
  // Both the head and every point on the cooling trail follow this
  // continuous orbit, including between frames at the fastest turn.
  orbitRadius(t) {
    const outer=mix(this.start,4.14*this.radius,smooth(0,1.1,t))
    // The first turn draws inward fastest. Thereafter the radius decays
    // more slowly so the growing angular speed also raises linear speed.
    return outer*Math.exp(-.36*(1-Math.exp(-1.6*t))-.022*t-.64*(t/spiral)**2.4)
  }
  orbitAt(out,t) {
    const fall=1-smooth(spiral,spiral+.58,t)
    const r=this.orbitRadius(t)*fall
    const phi=azimuth(t)
    return out.copy(this.center)
      .addScaledVector(this.radial,r*Math.cos(phi))
      .addScaledVector(this.tangent,r*Math.sin(phi))
      .addScaledVector(this.normal,this.height*(1-smooth(0,1.1,t))+.16*this.radius*smooth(.08,1.1,t)*fall)
  }
  move(rig,ds,dt) {
    if (!ds) return 0
    this.time+=dt
    const t=this.time, age=t-this.burst
    if (t>=this.end || rig.reduced) {
      this.active=false
      if (!this.burstPlayed) {
        this.burstPlayed=true
        rig.onBurst?.(this)
      }
      return ds
    }
    if (age>0) {
      rig.velocity.copy(this.axis)
      const escape=this.radius*dt*(1.8+2.8*smooth(0,.95,age))
      return mix(escape,ds,smooth(.78,2.18,age))
    }
    this.orbitAt(this.point,t).sub(rig.position)
    const travel=this.point.length()
    if (travel>0) rig.velocity.copy(this.point).normalize()
    return travel
  }
  direct(camera,hero,rig,unit) {
    const t=this.time, age=t-this.burst, r=this.radius
    const u=Math.min(1,t/spiral), plunge=t-spiral
    const {pass}=rig
    const enter=smooth(0,.76,t), leave=smooth(.58,2.34,age)
    const weight=this.weight=enter*(1-leave)
    pass.cinematic=true
    // The last visible segment follows the head under the photon ring.
    this.trailTime=Math.min(t,.20+1.54*u**1.35)
    pass.meteorOpacity=1-smooth(.58,.78,plunge)+smooth(.025,.24,age)
    if (age>=0) pass.span=mix(pass.span,Math.max(4,this.center.distanceTo(rig.position)*unit),weight)
    pass.width=mix(pass.width,r*unit*(.155+.066*smooth(1.36,3.34,t)-.087*smooth(3.94,6.8,t)),weight)
    // Skim the inner bend, then let the head overtake the camera.
    // Ease the tracking clock to rest without reversing the pan.
    const lift=smooth(1.64,3.54,t)*(1-smooth(.24,1.17,plunge))
    const swing=Math.min(.98,Math.max(0,t-2.2))
    const follow=Math.min(t,2.2)+swing*(1-.5*swing/.98)
    const theta=.22+.97*lift+.19*smooth(4.22,6.6,t)*(1-smooth(.24,1.17,plunge))+.31*smooth(.08,1.24,age)
    const yaw=azimuth(follow)-.78*smooth(.06,.91,t)+.78*smooth(2.9,5.9,t)-.49*smooth(0,1.1,age)
    const kick=age<0 ? 0 : Math.sin(13*age)*Math.exp(-5*age)
    const range=5.65-2.06*smooth(.08,1.22,t)+1.85*smooth(1.75,3.22,t)
      -2.59*smooth(3.12,6.93,t)+.39*smooth(.24,1.3,plunge)+2.8*smooth(-.02,.55,age)+.64*kick
    this.arm.copy(this.radial).multiplyScalar(Math.cos(yaw)*Math.cos(theta))
      .addScaledVector(this.tangent,Math.sin(yaw)*Math.cos(theta))
      .addScaledVector(this.normal,Math.sin(theta))
      .multiplyScalar(r*range/Math.min(1,camera.aspect**.78))
    this.aim.setFromRotationMatrix(this.rotation.lookAt(this.arm,origin,this.normal))
    this.aim.multiply(this.bank.setFromAxisAngle(zAxis,this.roll+.21-.54*smooth(.08,1.42,t)+.64*lift-.8*smooth(3.46,6.63,t)+.7*smooth(.08,1.12,plunge)+.16*kick))
    this.arm.addScaledVector(this.point.subVectors(this.center,rig.position),1-smooth(.12,.99,age))
    // Blend the boom in camera coordinates. In world space its midpoint
    // could cut across the head when crossing the disc from a steep angle.
    this.arm.multiplyScalar(unit).applyQuaternion(this.bank.copy(this.aim).invert())
    // Pivot at the eye, keeping the horizon in the shot while the
    // foreground is close. A taller frame needs a little more lead.
    const track=(.72+.15*Math.max(0,1-camera.aspect))*(1-smooth(2.29,3.32,t))
    if (track>0) {
      this.point.copy(this.arm).normalize()
      this.pivot.setFromUnitVectors(zAxis,this.point)
      this.bank.identity().slerp(this.pivot,track)
      this.aim.multiply(this.bank)
      this.arm.applyQuaternion(this.bank.invert())
    }
    camera.position.sub(hero).applyQuaternion(this.bank.copy(camera.quaternion).invert())
      .lerp(this.arm,weight)
    camera.quaternion.slerp(this.aim,weight)
    camera.position.applyQuaternion(camera.quaternion).add(hero)
    camera.fov=mix(camera.fov,65+8*lift+13*track+9*kick,weight)
    this.inverse.setFromMatrix4(this.rotation.makeRotationFromQuaternion(camera.quaternion)).transpose()
    this.view.subVectors(this.center,rig.position).addScaledVector(this.point.subVectors(hero,camera.position),1/unit)
      .applyMatrix3(this.inverse).multiplyScalar(1/r)
    this.head.subVectors(hero,camera.position).applyMatrix3(this.inverse).normalize()
    this.pole.copy(this.normal).applyMatrix3(this.inverse)
    this.zero.copy(this.radial).applyMatrix3(this.inverse)
    this.stream.set(u,azimuth(Math.min(spiral,t)),this.center.distanceTo(rig.position)/r,
      smooth(.18,.87,t)*(1-smooth(.24,1.08,plunge)))
  }
}

// Common image for the free-flight system, its record portrait and capture.
// The near stream eclipses the shadow. A second image of the far stream
// wraps around both limbs, fading as the camera rises over the disc.
export const accretion=`
vec4 discLight(vec2 p,float inclination,float seconds,float t) {
  float crush=smoothstep(1.84,3.13,t);
  float shrink=1.-smoothstep(2.56,3.15,t);
  if(shrink<.001) return vec4(0.);
  float scale=shrink*(1.+.075*sin(t*12.)*crush);
  p/=scale;
  float r=length(p);
  if(r>5.) return vec4(0.);
  float tilt=clamp(inclination,.088,.99);
  float bend=exp(-.52*p.x*p.x)*(1.-smoothstep(.23,.96,tilt));
  float gap=abs(r-1.);
  float side=1.-.52*clamp(p.x,-1.,1.);
  vec3 hot=vec3(1.,.87,.62), ember=vec3(1.,.32,.072);
  float line=exp(-gap*95.)+.27*exp(-gap*15.);
  vec3 light=(hot*line*(1.2+crush*2.)+.22*ember*exp(-gap*3.))*side;
  float farY=abs(p.y)-bend*(p.y>0.?1.04:.89);
  float front=1.-smoothstep(-.065,.065,p.y);
  float back=smoothstep(.97,1.11,r)*smoothstep(-.16,.12,farY);
  for(int j=0;j<2;j++){
    // The far sheet rises continuously from the equator to the limb.
    // Keep a nonzero slope inside the bend to avoid flat vertical bands.
    float cover=j==0 ? front : (1.-front)+front*.43*bend*back;
    float raised=.5*(farY+sqrt(farY*farY+.009));
    float height=mix(raised,abs(p.y),tilt*.83);
    vec2 q=vec2(p.x,(j==0 ? p.y : height)/tilt);
    float d=length(q);
    if(cover<.001 || d<1.01 || d>4.5) continue;
    float stream=(d-1.)/(1.-.85*crush);
    float spin=seconds*.65+1.8*t*t;
    float angle=atan(q.y,q.x)-spin/(1.+.36*stream)+stream*(.65+1.8*crush);
    vec2 arc=vec2(cos(angle),sin(angle));
    float lane=stream+.038*arc.x+.02*sin(3.*angle)+.09*spin;
    float strand=noise(vec2(lane*26.,arc.x*2.3+arc.y))+.54*noise(vec2(lane*80.,arc.y*4.));
    float flare=pow(max(0.,cos(2.*angle+.7*stream)),6.);
    float flux=exp(-stream*.76)*smoothstep(.035,.29,stream)*(1.-smoothstep(2.3,3.5,stream));
    vec3 tint=mix(ember,hot,clamp(flux*.84+crush*.62+.16*flare,0.,1.));
    float filaments=.12+1.44*strand*strand+(.44+2.*crush)*flare;
    light+=tint*flux*filaments*cover*side*(1.+crush*1.25);
  }
  light+=ember*.21*exp(-abs(p.y)*3.6-.46*abs(p.x))*smoothstep(.83,1.26,r)*(1.-smoothstep(3.,4.5,r));
  return vec4(light,1.-smoothstep(.98,1.03,r))*smoothstep(0.,.06,shrink);
}
`

// Reproject the actual sky in the same stereographic coordinates as the
// photon ring. The inverse map keeps stars fixed outside the lens.
export function horizonPass(plane,image) {
  const mesh=new T.Mesh(plane.geometry,new T.ShaderMaterial({
    uniforms:{image,grain:{value:null},head:{value:null},center:{value:null},pole:{value:null},
      zero:{value:null},stream:{value:null},lens:{value:new T.Vector2()},seconds:{value:0},t:{value:0}},
    depthWrite:false,depthTest:false,
    vertexShader:plane.material.vertexShader,
    fragmentShader:`
uniform sampler2D image,grain;
uniform vec3 center,pole,head,zero;
uniform vec4 stream;
uniform vec2 lens;
uniform float t,seconds;
varying vec2 st;
float noise(vec2 p){return texture2D(grain,p/256.).r;}
${accretion}
vec2 rotateArc(vec2 p,float a){
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c)*p;
}
// Two unwinding sheets of plasma. At each azimuth a different part of
// the old disc overtakes the outward travelling lens.
vec3 ribbons(vec2 p,float age,float tilt){
  vec2 q=vec2(p.x,p.y/(.36+.67*tilt));
  float r=length(q);
  float front=.12+age*(9.8-1.49*age);
  float u=r/front;
  if(u>1.6) return vec3(0.);
  float a=atan(q.y,q.x)-age*2.4+1.54*log(.1+u);
  float arm=cos(a*2.+.38*sin(a));
  float lane=u-.17*arm;
  float eddy=noise(vec2(7.*cos(a),lane*9.+age));
  lane+=.038*eddy;
  float filaments=noise(vec2(lane*64.,sin(a)*3.));
  float fine=noise(vec2(lane*172.,sin(a)*6.+age*2.));
  float power=exp(-abs(lane-.89)*7.)*(.22+filaments*filaments*2.3+fine*.52);
  power+=exp(-abs(lane-.63)*24.)*fine;
  float curl=sin(a-.24+.18*log(.03+u));
  power+=exp(-abs(curl)*5.)*noise(vec2(curl*98.,u*4.))*(1.-smoothstep(.68,1.13,u));
  float flecks=noise(vec2(cos(a)*82.,lane*27.));
  float knots=pow(max(0.,flecks),8.)*5.;
  vec3 tint=mix(vec3(1.,.28,.065),vec3(1.,.88,.68),clamp(.25+power*.41,0.,1.));
  return tint*power*(.74+knots)*(.72+.45*arm)*(1.-smoothstep(1.16,1.58,u))
    *(1.-smoothstep(.23,1.58,age))*smoothstep(0.,.15,u);
}
// Grazing view of the gas. Intersect the actual orbital plane so the
// near edge can sweep past the eye while the far image bends over the
// photon sphere. Differential rotation shears the disturbed gas into arcs.
vec3 whirl(vec3 ray,float shadow){
  float denom=dot(ray,pole);
  if(denom>=-.001 || stream.w<=0.) return vec3(0.);
  vec3 pos=ray*(dot(center,pole)/denom)-center;
  float rad=length(pos);
  if(rad<1.01 || rad>5.6) return vec3(0.);
  float wind=stream.x;
  float d=rad-stream.z;
  float spin=stream.y;
  float angle=atan(dot(pos,cross(pole,zero)),dot(pos,zero));
  float shear=angle-spin*.28+3.4*log(rad)+.64*sin(2.*angle-.15*spin);
  float curl=sin(shear)+.38*cos(3.*shear+rad*2.);
  float crest=sin(2.*angle+4.8*log(rad)-spin*.36);
  float zone=exp(-abs(d)*1.5);
  float lane=rad+(.028+.074*wind)*curl+.076*wind*crest+.013*spin;
  vec2 arc=vec2(cos(shear),sin(shear));
  float a=noise(vec2(lane*15.,arc.x*2.4+arc.y));
  float b=noise(vec2(lane*56.+a*1.6,arc.y*5.));
  float threads=noise(vec2(lane*133.,arc.y*7.+arc.x));
  float flame=pow(max(0.,.65*a+.67*b+.24*threads),3.);
  float swirl=pow(max(0.,crest),5.);
  float light=flame*(.09+.67*swirl+.42*zone)+threads*.11;
  light*=smoothstep(1.02,1.4,rad)*(1.-smoothstep(3.28,5.52,rad));
  vec3 glow=mix(vec3(1.,.235,.045),vec3(1.,.79,.42),min(1.,light*.83));
  return glow*light*stream.w*(1.-shadow)*(.72+.69*wind);
}
void main(){
  vec3 ray=normalize(vec3((2.*st-1.)/lens,-1.));
  vec3 sight=normalize(center);
  vec3 right=cross(sight,pole);
  if(length(right)<.001) right=cross(sight,abs(sight.y)<.9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.));
  right=normalize(right);
  vec3 up=cross(right,sight);
  float dist=length(center);
  vec2 p=vec2(dot(ray,right),dot(ray,up))*2.*dist/max(.001,1.+dot(ray,sight));
  float r=length(p);
  float age=t-${collapseCue};
  float pull=smoothstep(0.,.54,t)*(1.-smoothstep(2.98,3.22,t));
  float stress=smoothstep(1.35,3.07,t);
  float wave=age<0. ? 0. : exp(-abs(r-8.*age)*1.65)*(1.-smoothstep(.47,1.42,age));
  float twist=(.47+3.8*stress)*pull/(1.+.32*r*r)-.49*wave;
  float k=1.-pull*(1.78+3.2*stress)/(.35+r*r);
  vec2 b=rotateArc(p,twist)*(k-.37*wave)/dist*.5;
  vec3 src=sight*(1.-dot(b,b))+2.*(right*b.x+up*b.y);
  vec2 uv=.5+.5*lens*src.xy/max(.001,-src.z);
  vec2 bounds=min(uv,1.-uv);
  float valid=smoothstep(.0,.043,min(bounds.x,bounds.y));
  vec3 sky=mix(texture2D(image,st).rgb,texture2D(image,uv).rgb,valid*(1.-smoothstep(5.,10.,r)));
  float blackout=smoothstep(2.63,3.145,t)*(1.-smoothstep(-.01,.49,age));
  float tilt=abs(dot(pole,sight));
  vec4 light=discLight(p,tilt,seconds,t);
  light.rgb*=1.-stream.w*(.24+.49*stream.x)*smoothstep(1.04,1.23,r);
  light.rgb+=whirl(ray,light.a);
  // Cool the gas at the head. The wake is shaded by the ribbon itself.
  // Project its true ray into this lens so parallax survives the bank.
  if(t<2.16){
    vec2 h=vec2(dot(head,right),dot(head,up))*2.*dist/max(.001,1.+dot(head,sight));
    float clearing=exp(-length(p-h)*5.);
    float cut=smoothstep(.05,.74,t)*(1.-smoothstep(2.02,2.16,t));
    light.rgb*=1.-.94*smoothstep(.04,.58,clearing)*cut*smoothstep(0.,.54,dot(h,p));
    light.rgb+=vec3(.28,.63,1.)*clearing*clearing*cut*smoothstep(0.,.54,dot(h,p));
  }
  vec3 color=light.rgb+sky*(1.-light.a)*(1.-.975*blackout)*(1.+wave*4.);
  if(age<0.){
    float pin=smoothstep(3.02,3.17,t);
    color+=vec3(1.,.77,.46)*pin*(exp(-r*49.)+.11*exp(-r*7.));
  }else{
    float flash=exp(-age*8.);
    color+=ribbons(p,age,tilt);
    color+=vec3(1.,.84,.62)*flash*(3.9*exp(-r*1.8)+.72*exp(-r*.42)+exp(-abs(p.y)*34.-abs(p.x)*.45));
  }
  gl_FragColor=vec4(color,1.);
}`,
  }))
  const spray=discSpray(mesh)
  mesh.add(spray)
  mesh.update=(hit,camera)=>{
    const u=mesh.material.uniforms
    u.grain.value=hit.grain
    u.head.value=hit.head
    u.center.value=hit.view
    u.pole.value=hit.pole
    u.zero.value=hit.zero
    u.stream.value=hit.stream
    u.lens.value.set(camera.projectionMatrix.elements[0],camera.projectionMatrix.elements[5])
    u.seconds.value=hit.clock+hit.time
    spray.update(hit)
    // Stretch the build-up, retaining the timing of the final collapse.
    const turn=hit.time/spiral
    // Match slope and value at the start of the existing 1.36 s pinch.
    const ease=hit.cueStart/6
    u.t.value=turn<1 ? (plungeCue-ease)*turn+ease*turn**7 : hit.time-hit.cueStart
  }
  return mesh
}

// Emit packets from the swept orbit, not once per render. Their initial
// angular velocity follows the head. On leaving the fast inner lanes they
// spread vertically, drift outwards and lose angular speed.
function discSpray(lens) {
  const packets=196, grains=6, life=.74
  const geometry=new T.InstancedBufferGeometry()
  geometry.setIndex(lens.geometry.index)
  geometry.setAttribute('position',lens.geometry.attributes.position)
  geometry.instanceCount=packets*grains
  const launch=new T.InstancedBufferAttribute(new Float32Array(packets*4),4,false,grains)
  geometry.setAttribute('launch',launch.setUsage(T.DynamicDrawUsage))
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:lens.material.uniforms, transparent:true, blending:T.AdditiveBlending,
    depthTest:false, depthWrite:false,
    vertexShader:`
      uniform vec3 center,zero,pole;
      uniform vec2 lens;
      uniform vec4 stream;
      attribute vec4 launch;
      varying vec2 spot;
      varying vec3 radiance;
      void main(){
        float n=float(gl_InstanceID);
        vec3 seed=fract((n+1.)*vec3(.75487767,.5698403,.324718));
        float age=launch.w;
        float elapsed=age*${life};
        float outflow=(seed.x-.18)*(1.+seed.y*2.8);
        float radius=launch.x+elapsed*outflow;
        float speed=launch.z*(.24+.59*seed.z);
        float a=launch.y+speed*elapsed/(1.+elapsed*.62);
        vec3 tangent=cross(pole,zero);
        vec3 radial=zero*cos(a)+tangent*sin(a);
        vec3 drift=radial*outflow+cross(pole,radial)*radius*speed/(1.+elapsed*.62);
        float lift=(seed.y-.5)*(.47+seed.z*1.46);
        vec3 p=center+radial*radius+pole*(.16+lift*elapsed-.21*elapsed*elapsed);
        drift+=pole*(lift-.42*elapsed);
        float z=max(.05,-p.z);
        vec2 dir=normalize(drift.xy+p.xy*drift.z/z);
        float width=(.006+.014*seed.x*seed.x)*(.68+.32*stream.x);
        float lengthwise=width+min(.155,length(drift)*(.001+.006*seed.z));
        vec2 offset=dir*position.x*lengthwise+vec2(-dir.y,dir.x)*position.y*width;
        gl_Position=vec4((p.xy+offset)*lens/z,0.,1.);
        spot=position.xy;
        float glow=smoothstep(0.,.055,age)*(1.-smoothstep(.07,.97,age));
        glow*=stream.w*(.18+2.15*pow(seed.z,4.))*smoothstep(1.03,1.24,radius);
        radiance=mix(vec3(1.,.28,.046),vec3(1.,.86,.57),seed.z)*glow;
      }`,
    fragmentShader:`
      varying vec2 spot;
      varying vec3 radiance;
      void main(){
        float d=dot(spot,spot);
        gl_FragColor=vec4(radiance*(exp(-d*7.)+.13*exp(-d*2.8)),1.);
      }`,
  }))
  mesh.frustumCulled=false
  mesh.update=hit=>{
    const time=hit.time
    mesh.visible=time>.5 && time<hit.spiral+life
    if (!mesh.visible) return
    const newest=Math.floor(time*packets/life)
    for(let i=0;i<packets;i++) {
      const birth=(newest-i)*life/packets
      const slot=(newest-i+packets)%packets
      if(birth<.5 || birth>hit.spiral) {
        launch.setXYZW(slot,1,0,1,1)
        continue
      }
      const angle=azimuth(birth)
      launch.setXYZW(slot,hit.orbitRadius(birth)/hit.radius,angle,
        (azimuth(birth+.001)-angle)*1000,(time-birth)/life)
    }
    launch.needsUpdate=true
  }
  return mesh
}
