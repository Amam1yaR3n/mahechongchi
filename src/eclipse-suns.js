import * as T from 'three'
import { smooth } from './motion.js'
import { extraDepth, fieldNoise } from './planet-entry.js'
import { starPosition, solarRadius, starlight } from './eclipse-planet.js'

// A companion survives both the encounter slot and the broken shell.
// Retain its local axes so the same granules show through the opening cracks.
export class EclipseSuns extends T.Group {
  constructor(grain) {
    super()
    this.grain=grain
    this.center=new T.Vector3(...starPosition)
    this.delta=new T.Vector3()
    this.direction=new T.Vector3()
    this.toSun=new T.Vector3()
  }
  reset() {
    this.crossing=false
    this.clearance=1
    this.nearest=null
    for (const sun of this.children) sun.visible=false
  }
  track(planet) {
    let sun=this.children.find(s=>!s.visible)
    if (!sun) {
      sun=light(this.grain)
      this.add(sun)
    }
    sun.visible=true
    sun.approaching=true
    sun.local.copy(planet.inverse)
    sun.origin.copy(planet.attractor)
    sun.sector.copy(planet.origin)
    sun.radius=planet.bodies[0].w
    sun.birth=planet.birth
    sun.start=planet.start
    sun.range=planet.range
    sun.material.uniforms.opacity.value=0
  }
  update(rig) {
    this.crossing=false
    this.clearance=1
    this.nearest=null
    for (const sun of this.children) {
      if (!sun.visible) continue
      const u=sun.material.uniforms
      const eye=this.delta.subVectors(rig.eye,sun.origin).applyMatrix3(sun.local)
      const star=u.star.value.copy(this.center).addScaledVector(eye,-1/sun.radius)
      const distance=star.length()
      const age=rig.distance-sun.start
      // The meteor reaches the gas before the chase camera does. Measure
      // both in stellar radii, before applying any distant perspective.
      const toSun=this.toSun.subVectors(rig.eye,rig.position).applyMatrix3(sun.local)
        .multiplyScalar(1/sun.radius).add(star).divideScalar(solarRadius)
      const direction=this.direction.copy(rig.velocity).applyMatrix3(sun.local)
      sun.meteorDistance=toSun.length()
      sun.eyeDistance=distance/solarRadius
      sun.ahead=toSun.dot(direction)
      if (!this.nearest || sun.meteorDistance<this.nearest.meteorDistance) this.nearest=sun
      this.clearance=Math.min(this.clearance,smooth(1.14,1.86,distance/solarRadius))
      // Do not send another planet into the foreground during a transit.
      if (distance<solarRadius*1.35 || (distance<16 &&
          star.dot(direction)>.84*distance))
        this.crossing=true
      if (sun.approaching) {
        // Use the planet's perspective while still inbound. Keep a copy
        // of its reference point so slot recycling cannot move this star.
        const dist=rig.eye.distanceTo(sun.sector)
        if (eye.z<=0 || dist<=3) sun.approaching=false
        else star.addScaledVector(eye,-smooth(0,3,eye.z)*extraDepth(dist,sun.range)/sun.radius)
      }
      u.frame.value.multiplyMatrices(sun.local,rig.frame)
      u.clock.value=rig.reduced ? 0 : rig.time-sun.birth
      // A star already overhead stays visible however far the pilot has
      // flown. Recycle only after receding well beyond the stellar system.
      const range=Math.max(35,sun.range+12)
      u.opacity.value=smooth(0,.09,age/sun.range)*(1-smooth(range,range+19,distance))
      if (distance>=range+19) sun.visible=false
    }
  }
}

function light(grain) {
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{
      grain:{value:grain},star:{value:new T.Vector3()},frame:{value:new T.Matrix3()},
      opacity:{value:0},clock:{value:0},
    },
    transparent:true, premultipliedAlpha:true, depthWrite:false, depthTest:false,
    vertexShader:`
      uniform mat3 frame;
      uniform vec3 star;
      varying vec3 sight;
      void main(){
        vec2 lens=vec2(projectionMatrix[0].x,projectionMatrix[1].y);
        // Bound the quad to the full corona when it clears the eye plane.
        vec3 c=star*frame;
        float span=3.6*${solarRadius};
        vec2 pos=position.xy;
        if(c.z < -span){
          vec2 mid=c.xy/-c.z;
          vec2 halfSize=span*(1.+abs(mid))/(-c.z-span);
          pos=clamp((mid+pos*halfSize)*lens,-1.,1.);
        }else if(c.z>span) pos=vec2(2.);
        sight=frame*vec3(pos/lens,-1.);
        gl_Position=vec4(pos,0.,1.);
      }`,
    fragmentShader:`
      uniform sampler2D grain;
      uniform float clock,opacity;
      uniform vec3 star;
      varying vec3 sight;
      float noise(vec2 p){return texture2D(grain,p/256.).r;}
      ${fieldNoise}
      ${starlight}
      // Short chords at the exit reveal the sky through thinning plasma.
      vec4 corona(vec3 ray){
        vec3 eye=-star/starRadius;
        float b=dot(-eye,ray);
        float h=sqrt(max(0.,b*b-dot(eye,eye)+1.));
        float far=max(0.,b+h), near=max(0.,b-h);
        float path=far-near;
        if(path<=0.) return vec4(0.);
        vec3 p=eye+ray*(near+.29*path);
        vec3 q=eye+ray*(near+.71*path);
        vec2 uv=p.xy+vec2(.37,.63)*p.z;
        float eddy=field(uv*5.+clock*.11);
        float veil=field((q.yz+q.x*vec2(.48,-.82))*9.+eddy*2.-clock*.18);
        float fil=field(uv*32.+veil*3.);
        float heat=smoothstep(.42,1.08,.66*eddy+.59*veil+.39*fil);
        vec3 color=mix(vec3(.28,.031,.014),vec3(1.16,.71,.26),heat);
        color+=vec3(.4,.32,.19)*smoothstep(.57,.86,fil)*heat;
        float alpha=1.-exp(-path*(1.2+2.1*veil));
        return vec4(color*alpha,alpha);
      }
      void main(){
        vec3 ray=normalize(sight);
        float inside=1.-smoothstep(1.,1.27,length(star)/starRadius);
        vec4 light=vec4(0.);
        if(inside<1.) light=photosphere(star,ray,clock);
        if(inside>0.) light=mix(light,corona(ray),inside);
        gl_FragColor=light*opacity;
      }`,
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=.5
  mesh.local=new T.Matrix3()
  mesh.origin=new T.Vector3()
  mesh.sector=new T.Vector3()
  return mesh
}
