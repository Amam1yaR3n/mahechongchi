import * as T from 'three'
import { clamp } from './rules.js'
import { unit, depthScale } from './observatory.js'
import { cloudCoordinates, cloudVolume } from './cumulus.js'
import { travelDirection } from './motion.js'

// Follow a longer section of the same trajectory than the two scarf ribbons.
// Store past positions relative to the runner, in world units. The camera
// projects their curvature, while the glow stays subpixel-safe at a distance.
const COUNT = 140, STEP = 4, ORBIT_COUNT = 704
// Keep normal flight on its original small dynamic buffers. The much
// denser spiral is allocated only on the first capture and reused.
function ribbon(count) {
  const geometry = new T.BufferGeometry(), indices = []
  for (let i = 0; i < count*2; i += 2) indices.push(i,i+1,i+2, i+2,i+1,i+3)
  geometry.setIndex(indices)
  const attribute = (key, width) => {
    const a = new T.BufferAttribute(new Float32Array((count+1)*2*width), width)
    geometry.setAttribute(key, a.setUsage(T.DynamicDrawUsage))
    return a
  }
  return {geometry, coords:attribute('position',3), uv:attribute('uv',2),
    samples:Array.from({length:count},()=>new T.Vector3())}
}

export class Meteor {
  constructor() {
    this.path = Array.from({ length: COUNT }, () => new T.Vector3())
    this.flight = ribbon(COUNT)
    this.samples = this.flight.samples
    this.coords = this.flight.coords
    this.uv = this.flight.uv
    this.point = new T.Vector3()
    this.back = new T.Vector3()
    this.tangent = new T.Vector3()
    this.eye = new T.Vector3()
    this.normal = new T.Vector3()
    this.u = {
      vapor: {value:null}, cloudEye:{value:new T.Vector3()}, cloudHead:{value:new T.Vector3()},
      cloudFrame:{value:new T.Matrix3()}, cloudScale:{value:0},
      spiral: { value: 0 }, swallowed: { value: -1 },
      entry: { value: 0 }, heating: { value: 0 }, fusion: { value: 0 }, drive: { value: 0 }, extent: { value: 0 }, power: { value: 0 },
      clock: { value: 0 }, lifetime: { value: 0 }, glint: { value: 0 }, echo: { value: -1 },
    }
    this.mesh = new T.Mesh(this.flight.geometry, new T.ShaderMaterial({
      uniforms: this.u, transparent: true, blending: T.CustomBlending,
      // Add light without changing the coverage of ice against the sky.
      blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
      depthWrite: false, depthTest: true, side: T.DoubleSide, forceSinglePass: true,
      vertexShader: `
        ${cloudCoordinates}
        uniform vec3 cloudEye, cloudHead;
        uniform mat3 cloudFrame;
        uniform float cloudScale, entry;
        varying float through;
        varying vec2 tail;
        void main(){
          tail=uv;
          // Attenuate each part of the ribbon along its own line of sight.
          through=1.;
          if(cloudScale>0.){
            vec3 point=cloudHead+cloudFrame*position*cloudScale;
            float fog=0.;
            for(int i=0;i<7;i++){
              vec3 samplePos=cloudUV(mix(point,cloudEye,(float(i)+.5)/7.));
              if(samplePos.z>0. && samplePos.z<1.) fog+=textureLod(vapor,samplePos,0.).r;
            }
            through=.39+.61*exp(-fog*length(point-cloudEye)*5.);
          }
          vec4 view=modelViewMatrix*vec4(position,1.);
          view.xyz*=${depthScale/unit};
          gl_Position=projectionMatrix*view;
          // At stellar scales the camera can be closer than the near
          // plane. Keep the ribbon in front of it without changing its
          // projected size or the normal depth test against orbital ice.
          if(entry>.99 && view.z<0.) gl_Position.z=max(gl_Position.z,-.999*gl_Position.w);
        }`,
      fragmentShader,
    }))
    this.mesh.frustumCulled = false
    this.reset()
  }
  reset() {
    this.distance = this.view = this.crossing = this.peak = null
  }
  update(camera, hero, p, m, reduced) {
    const { path, point, back, tangent, eye, normal, u } = this
    const vista = camera.userData.vista
    const distance = vista?.distance ?? m.distance
    const ds = this.distance == null ? 0 : distance - this.distance
    if (vista?.direction) back.copy(vista.direction).negate()
    else travelDirection(back, p).negate()
    if (this.distance == null || ds < 0) {
      for (let i=0; i<COUNT; i++) path[i].copy(back).multiplyScalar(i*STEP)
      this.remainder = 0
    } else if (ds > 0) {
      const steps = Math.floor((ds + this.remainder)/STEP)
      this.remainder += ds - steps*STEP
      for (let i=COUNT-1; i>=0; i--) {
        if (i < steps) path[i].copy(back).multiplyScalar(this.remainder+i*STEP)
        else path[i].copy(path[i-steps]).addScaledVector(back,ds)
      }
    }
    this.distance = distance
    this.mesh.position.copy(hero)
    const clouds=vista?.clouds
    u.cloudScale.value=0
    if (clouds) {
      const sphere=clouds.bodies[0]
      u.cloudHead.value.subVectors(clouds.meteor,sphere).multiplyScalar(1/sphere.w)
      if(u.cloudHead.value.length()<1.37){
        u.cloudEye.value.subVectors(clouds.eye,sphere).multiplyScalar(1/sphere.w)
        u.cloudScale.value=1/(unit*sphere.w)
        u.cloudFrame.value=clouds.inverse
        u.vapor.value=cloudVolume()
      }
    }
    u.entry.value = reduced ? 0 : vista?.descent ?? 0
    u.heating.value = reduced ? 0 : vista?.heating ?? 0
    // The surface absorbs the head and the remaining train burns away.
    u.fusion.value = m.fusion*(vista?.meteorOpacity ?? 1)
    u.drive.value = m.drive
    u.power.value = reduced ? 0 : vista?.intensity ?? 0
    // Leave the wake in the same world as the ice. Only the camera
    // determines its apparent length, width and curvature.
    const range = vista?.range ?? m.range ?? camera.position.distanceTo(hero)
    let transit = Math.min((COUNT-2)*STEP, vista?.span ?? .82*range)
    const width = vista?.width ?? .08*range
    const capture=vista?.horizon
    const orbit=capture && capture.time<capture.burst && vista.meteorOpacity>0 && !reduced
    const blend=u.spiral.value=orbit ? clamp((capture.time-.25)/.32) : 0
    if (blend>0 && !this.orbit) this.orbit=ribbon(ORBIT_COUNT)
    const {geometry,coords,uv,samples}=blend>0 ? this.orbit : this.flight
    this.mesh.geometry=geometry
    this.coords=coords
    this.uv=uv
    this.samples=samples
    const count=samples.length
    if (blend<1) for (let i=0; i<count; i++) {
      const along = transit*i/(count-1)
      const cursor = clamp((along-this.remainder)/STEP, 0, COUNT-2)
      const j = Math.floor(cursor)
      if (along < this.remainder) samples[i].copy(back).multiplyScalar(along)
      else samples[i].lerpVectors(path[j],path[j+1],cursor-j)
    }
    u.swallowed.value=-1
    if (blend>0) {
      // The ordinary fixed-distance history is much shorter than a lap.
      // Sample the actual earlier positions at equal time intervals. Use
      // the measured arc length for the glow, never the end-to-end chord.
      const {time,trailTime}=capture
      const head=capture.orbitAt(point,time)
      transit=0
      samples[0].set(0,0,0)
      for(let i=1;i<count;i++) {
        const at=time-trailTime*i/(count-1)
        capture.orbitAt(tangent,at).sub(head).multiplyScalar(unit)
        if (blend===1) samples[i].copy(tangent)
        else samples[i].lerp(tangent,blend)
        transit+=samples[i].distanceTo(samples[i-1])
      }
      transit=Math.max(1,transit)
      // Sweep the extinction front down the remaining turns as the
      // horizon folds. No part of the wake can jump across the shadow.
      u.swallowed.value=(time-capture.spiral-.13)/.62
    }
    u.lifetime.value = orbit ? capture.trailTime : reduced ? 0 : transit / Math.max(1,vista?.speed ?? p.v)
    u.clock.value = reduced ? 0 : (m.spaceTime ?? m.time)
    // A centred straight flight can fluctuate either side of zero at
    // floating-point precision. Only actual turns should trigger an echo.
    const lateral = point.copy(hero).project(camera).x
    const crossing = vista ? (Math.abs(lateral)<1e-6 ? 0 : lateral) : ((m.spaceTime ?? 0)-4.9)*.56
    u.glint.value = reduced ? 0 : Math.exp(-((crossing/.31)**2)) * m.drive
    // Leave one pool of light at the point of passage, not on a timer.
    // A camera cut, release or a new run must not inherit the last echo.
    if (reduced || this.crossing == null || this.view !== vista || ds < 0 || m.drive < .4) {
      this.peak = null
    } else if (this.peak == null && crossing * this.crossing <= 0 && this.crossing !== crossing) {
      const fraction = crossing/(crossing-this.crossing)
      this.peak = distance - ds*fraction
    }
    this.view = vista
    this.crossing = reduced || m.drive < .4 ? null : crossing
    u.echo.value = this.peak == null ? -1 : (distance-this.peak)/transit

    // Extrude across the eye ray and the local trajectory. The cross
    // section narrows as the plasma cools and approaches the camera.
    eye.subVectors(camera.position,hero)
    normal.crossVectors(back,eye)
    const projection=Math.max(.12,normal.length()/eye.length())
    const extent = transit*(projection+(1-projection)*blend)/width
    u.extent.value = extent
    for (let i=0; i<count; i++) {
      const age = i/(count-1), s = age*extent
      tangent.subVectors(samples[Math.min(count-1,i+1)], samples[Math.max(0,i-1)])
      point.subVectors(eye,samples[i])
      normal.crossVectors(tangent,point)
      if (normal.lengthSq()<1e-12) normal.set(1,0,0).applyQuaternion(camera.quaternion)
      normal.normalize()
      if (!i) tangent.crossVectors(eye,normal).normalize()
      const margin = 1 + 1.6*clamp(1-s/3) + u.heating.value*(2.6+1.4*age)
      const bound = width*margin*(1-.68*age)
      for (let side = -1; side <= 1; side += 2) {
        const k = i*2 + (side < 0 ? 0 : 1)
        point.copy(samples[i]).addScaledVector(normal,side*bound)
        coords.setXYZ(k+2,point.x,point.y,point.z)
        uv.setXY(k+2,s,side*margin)
        if (!i) {
          point.addScaledVector(tangent,-bound)
          coords.setXYZ(k,point.x,point.y,point.z)
          uv.setXY(k,-margin,side*margin)
        }
      }
    }
    coords.needsUpdate = uv.needsUpdate = true
  }
}

const fragmentShader = `
varying float through;
varying vec2 tail;
uniform float entry, heating, fusion, drive, extent, clock, lifetime, glint, echo, power, spiral, swallowed;
float bell(float x){return exp(-x*x);}

float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float eddy(vec2 p){
  vec2 a=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),
             mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
}

// In the frame of the curved train, carry folds and incandescent grains
// away from a steady bow. The outer gas absorbs blue cloud light.
vec4 plasma(float age,float aa){
  float x=tail.x, y=tail.y;
  float lag=age*(.35-.07*power);
  float flow=clock-lag;
  float spread=smoothstep(-.45,2.5,x);
  vec2 p=vec2(-flow*10.,y*1.45);
  float roll=eddy(p);
  float fine=eddy(p*2.4+roll*2.6);
  float turbulence=(roll-.5)+.55*(fine-.5);
  float side=abs(y)+spread*(.84+age)*turbulence;
  float bow=length(vec2(min(0.,x-.06),side));
  float radius=.76+spread*(.32+.21*power)-.52*age;
  float shell=bow-radius;
  float trail=1.-smoothstep(.05,.79,age+.58*spread*turbulence);
  float front=bell(shell/(.14+aa+.27*spread))*trail*exp(-9.*age);
  float flame=bell(bow/(radius+.14))*trail;
  float halo=bell(bow/(1.66*radius+.66))*(1.-smoothstep(.0,.68,age));
  float filaments=smoothstep(.28,.85,fine+.27*roll)*spread;
  vec3 amber=vec3(1.,.29,.025), red=vec3(1.,.075,.009);
  vec3 fire=red*(.35*halo+.92*flame)+amber*(.46*flame+front*(1.6+filaments));
  fire+=vec3(1.,.69,.19)*flame*(.35+1.07*filaments);
  fire+=vec3(1.,.91,.65)*bell(bow/.52)*exp(-8.*age);
  // Break off small streaks on independent paths on either side.
  for(int i=0;i<2;i++){
    float cell=flow*(12.+float(i)*2.)+float(i)*87.;
    float seed=hash(vec2(floor(cell),9.));
    float offset=(float(i)*2.-1.)*(.49+sqrt(age)*(.4+3.81*seed));
    float spark=bell((fract(cell)-.5)/(.087+.069*seed))*bell((y-offset)/(.055+aa));
    fire+=vec3(2.1,.82,.13)*spark*smoothstep(.01,.14,age)*(1.-smoothstep(.38,.81,age));
  }
  float coverage=clamp(.48*halo+.82*flame+.9*front,0.,.98);
  return vec4(fire,coverage)*(1.-smoothstep(3.,3.58,abs(y)));
}

// Slightly uneven ablation. Sample the emission at the time the meteor
// passed each point, so changes in brightness persist in the wake.
float emission(float t){
  return .92+.14*sin(t*6.7+.67*sin(t*3.1))+.07*cos(t*13.8);
}
void main(){
  float s=max(0.,tail.x), age=clamp(s/extent,0.,1.);
  float t=clock-age*lifetime;
  float light=emission(t);
  float fade=pow(1.-age,.73-.31*power);
  float y=tail.y;
  float aa=.46*fwidth(y);

  // A bright hairline within a softly diffusing train. Only the faint
  // outer light drifts; the centre follows the recorded trajectory.
  float width=(.035*(1.-.84*age)+.018*exp(-s*1.6))*sqrt(light);
  float radius=length(vec2(width,aa));
  float core=bell(y/radius)*width/radius;
  float curl=.63*sin(t*9.2+age*3.)+.37*sin(t*17.4+age*10.);
  float drift=.165*curl*smoothstep(.015,.64,age);
  float memory=smoothstep(.0,.105,echo)*(1.-smoothstep(.25,.87,echo));
  float pool=memory*bell((age-echo)/(.058+.13*age));
  float ripple=.5+.5*sin(51.*t+3.*sin(19.*t));
  float spread=.104+.16*sqrt(age);
  float train=bell((y-drift)/spread);
  float veil=bell((y-.125*curl-drift)/(.15+.22*age));
  float mist=bell((y-1.6*drift)/(.26+.31*age));
  float wake=fade*smoothstep(-.08,.035,tail.x)*drive;
  vec3 white=vec3(.97,.988,1.);
  vec3 silver=vec3(.65,.81,1.);
  vec3 glow=white*core*1.52 + silver*(.39*train+.092*mist)*light;
  glow+=silver*(.14+.36*pool)*veil*(.46+.54*ripple);
  glow+=pool*(silver*(.47*train+.27*mist)+white*.36*core);
  // Tiny, short-lived silver flecks remain close to the wake. Their
  // location and brightness are determined by the instant of emission.
  float cell=t*83.;
  vec2 rand=fract(sin(floor(cell)*vec2(7.53,33.31))*832.17);
  float offset=(rand.y-.5)*(.23+.92*sqrt(age));
  float fleck=bell((fract(cell)-.5)/(.052+.075*rand.x));
  float seed=bell((y-offset)/(.023+.79*aa));
  glow+=white*fleck*seed*(.48+pool)*smoothstep(.12,.91,rand.x)*smoothstep(.01,.15,age);
  glow*=wake*(.8+.23*light)*(1.-smoothstep(.76,1.,abs(y)));

  // A tapered pearl of light with a tight leading edge and a longer
  // luminous shoulder on the trailing side.
  float heat=emission(clock)+.13*glint;
  float r=length(tail);
  float tip=length(vec2(min(tail.x,0.)+s*.37,y));
  float head=bell(tip/(.094+.026*heat));
  float sheath=bell(length(vec2((tail.x-.15)/(1.+2.*power),y*2.25))/.62);
  glow+=white*(2.13*head+.59*sheath)*heat;
  glow+=silver*(.53*bell(r/.31)+.16*bell(r/.74)+.052*bell(r/1.48))*heat;

  // A single soft catch of light at closest approach, without a flash
  // across the rest of the sky.
  vec2 q=mat2(.955,-.296,.296,.955)*tail;
  float ray=bell(q.x/(.015+aa))*bell(q.y/1.18)
           +.61*bell(q.y/(.015+aa))*bell(q.x/.85);
  glow+=silver*glint*(.14*ray+.24*bell(r/.61)+.095*bell(r/1.21));
  // At entry the thin white core needs contrast even over sunlit cloud.
  // Leave the additive blend untouched everywhere else.
  float boundary=entry*fade*bell(y/.43)*smoothstep(-.54,-.04,tail.x);
  glow+=entry*(white*core*fade*.98*smoothstep(-.09,.06,tail.x)
      +vec3(1.,.51,.16)*(.53*bell(r/.5)+.16*bell(r/1.1)+.28*train*fade*smoothstep(-.04,.04,tail.x)));
  vec4 color=vec4(glow*(1.-smoothstep(2.,2.58,r)*step(tail.x,0.)),.43*boundary);
  if(spiral>0.){
    // Part the bright disc along the projected ribbon itself. A second
    // screen-space approximation slips off the orbit during a bank.
    // Break up the cooling tip of each older turn. Age, not polar
    // angle, distinguishes overlapping turns at a given bearing.
    float gas=eddy(vec2(t*13.+.8*sin(t*21.),y*1.45));
    float old=smoothstep(.11,.87,age);
    float heatLine=(1.-smoothstep(.36,1.,age))*mix(1.,.04+.96*smoothstep(.31,.78,gas),old);
    float mask=bell(y/.46)*smoothstep(-.62,-.08,tail.x)*heatLine;
    color.a=.92*spiral*mask;
    vec3 blue=vec3(.23,.61,1.);
    float pulse=bell(age/.078);
    float spark=pow(eddy(vec2(t*94.,y*2.1)),6.);
    vec3 frost=mix(silver,blue,smoothstep(.02,.54,age));
    float thread=bell(y/(.073+aa))*.073/(.073+aa);
    color.rgb*=mix(1.,(.46+.54*pulse)*(.08+.92*heatLine),spiral*smoothstep(.08,1.5,s));
    color.rgb+=spiral*heatLine*smoothstep(-.08,.09,tail.x)*
      (frost*((.28+.47*pulse)*bell(y/.22)+.13*bell(y/.52)+.83*thread)
       +white*(1.09*core+.53*thread*fade+1.87*spark*bell(y/.29)));
    color.rgb+=spiral*(white*3.1*bell(tip/.19)+blue*(1.72*bell(r/.61)+.42*bell(r/1.17)));
    color*=smoothstep(swallowed-.055,swallowed+.055,age);
  }
  if(heating>0.){
    vec4 fire=plasma(age,aa)*heating*(1.-smoothstep(.03,.27+heating,age));
    color.rgb*=mix(vec3(1.),vec3(1.,.76,.44),fire.a);
    color.rgb+=fire.rgb;
    color.a+=(1.-color.a)*fire.a;
  }
  gl_FragColor=color*fusion*through;
}`
