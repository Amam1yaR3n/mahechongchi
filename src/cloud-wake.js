import * as T from 'three'
import { random } from './rules.js'
import { smooth } from './motion.js'
import { unit } from './observatory.js'
import { cloudCoordinates, cloudVolume } from './cumulus.js'

// Detached wisps occupy the space between the meteor and the chase camera.
// Leave each launch point in the planet frame after the pilot turns.
const count=108
export function cloudWake(rig,grain) {
  const geometry=new T.InstancedBufferGeometry()
  const quad=new T.PlaneGeometry(2,2)
  geometry.setAttribute('position',quad.attributes.position)
  geometry.setIndex(quad.index)
  geometry.instanceCount=count
  const attribute=name=>{
    const buffer=new T.InstancedBufferAttribute(new Float32Array(4*count),4)
    if(name!=='seed') buffer.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(name,buffer)
    return buffer
  }
  const birth=attribute('birth'), push=attribute('push'), seed=attribute('seed')
  const rng=random(4719,7)
  for(let i=0;i<count;i++) seed.setXYZW(i,rng(),rng(),rng(),rng())
  const uniforms={
    grain:{value:grain}, vapor:{value:cloudVolume()}, frame:{value:new T.Matrix3()},
    eye:{value:new T.Vector3()}, travel:{value:0}, power:{value:0}, volcanic:{value:false}, icy:{value:false}, eclipsed:{value:false}, heating:{value:0},
  }
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader,transparent:true,
    depthWrite:false,depthTest:false,side:T.DoubleSide,forceSinglePass:true,
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=3
  const head=new T.Vector3(), last=new T.Vector3(), launch=new T.Vector3()
  const outward=new T.Vector3(), right=new T.Vector3(), up=new T.Vector3()
  let planet, travel=0, next=0
  mesh.reset=()=>{
    mesh.visible=false
    planet=null
    travel=next=0
    uniforms.travel.value=0
    birth.array.fill(-10)
    birth.needsUpdate=true
  }
  mesh.reset()
  mesh.update=()=>{
    const rock=rig.pass.clouds
    if(!rock || rig.reduced || !rig.active) {
      if(planet) mesh.reset()
      return
    }
    const sphere=rock.bodies[0]
    head.subVectors(rock.meteor,sphere).multiplyScalar(1/sphere.w)
    const eye=uniforms.eye.value.subVectors(rock.eye,sphere).multiplyScalar(1/sphere.w)
    if(head.length()>1.68 || eye.length()<1.028) {
      if(planet) mesh.reset()
      return
    }
    if(rock!==planet) {
      mesh.reset()
      planet=rock
      last.copy(head)
    }
    const boom=Math.max(.0001,head.distanceTo(eye))
    const ds=head.distanceTo(last)
    // The local flight scale compresses most in the dense middle deck.
    // Shed smaller, faster wisps here so the flanks keep streaming past
    // even when the terrain is entirely hidden by cloud.
    const height=head.length()-1
    const deck=1-smooth(.04,.65,height)
    // Recover flight time from the same swept distance as the meteor.
    // This keeps the flow stationary on pause and independent of radius.
    const elapsed=ds*sphere.w*unit/Math.max(.001,rig.pass.speed)
    const advance=elapsed*(4.6+5.7*deck+2*rig.pass.intensity)
    uniforms.eclipsed.value=rock.eclipse
    uniforms.icy.value=rock.icy
    uniforms.volcanic.value=rock.volcanic
    uniforms.frame.value=rock.frame
    uniforms.power.value=rig.pass.intensity
    uniforms.heating.value=rig.pass.heating
    uniforms.travel.value=travel+advance
    mesh.visible=true
    if(!advance) return
    // Emit at fixed travel intervals even at a low refresh rate.
    right.set(1,0,0).applyQuaternion(rig.heading).applyMatrix3(rock.inverse)
    up.crossVectors(rock.trailAxis,right).normalize()
    right.crossVectors(up,rock.trailAxis).normalize()
    const stop=Math.floor((travel+advance)*count)
    next=Math.max(next,stop-count+1)
    for(;next<=stop;next++){
      const i=next%count, at=next/count
      launch.lerpVectors(last,head,(at-travel)/advance)
      const angle=next*2.399963+seed.getX(i)*.65
      // Prefer the flanks. Keep some spray above and below a banking dive.
      outward.copy(right).multiplyScalar(Math.cos(angle)).addScaledVector(up,.66*Math.sin(angle)).normalize()
      launch.addScaledVector(outward,boom*(.025+.052*seed.getZ(i)))
      birth.setXYZW(i,launch.x,launch.y,launch.z,at)
      push.setXYZW(i,outward.x,outward.y,outward.z,boom)
    }
    last.copy(head)
    travel+=advance
    birth.needsUpdate=push.needsUpdate=true
  }
  return mesh
}

const vertexShader=cloudCoordinates+`
uniform mat3 frame;
uniform vec3 eye;
uniform float travel,power;
uniform bool volcanic, icy, eclipsed;
attribute vec4 birth,push,seed;
varying vec2 uvMist,noiseSeed;
varying float alpha,age,shade;
void main(){
  age=(travel-birth.w)*(.98+.83*seed.y);
  gl_Position=vec4(2.,2.,2.,1.);
  if(age>=1. || age<0.) return;
  vec3 uvw=cloudUV(birth.xyz);
  if(uvw.z<=0. || uvw.z>=2.45) return;
  // Sparse vapor above the turrets bridges the last stretch of clear
  // air. Sample the cover below without repeating the 3D tile vertically.
  float veil=smoothstep(.84,1.08,uvw.z)*(1.-smoothstep(1.14,2.45,uvw.z));
  vec2 sampleCloud=textureLod(vapor,vec3(uvw.xy,min(uvw.z,1.)),0.).rg;
  if(veil>0.){
    float tops=textureLod(vapor,vec3(uvw.xy,.74),0.).r;
    sampleCloud.x+=veil*(.21+.29*tops);
    sampleCloud.y=mix(sampleCloud.y,.86,veil);
  }
  if(volcanic) {
    float ash=textureLod(vapor,uvw*vec3(.23,.19,.086),0.).b;
    sampleCloud.x=max(sampleCloud.x,(.19+.42*ash)*(1.-smoothstep(.84,1.08,uvw.z)));
  }
  if(eclipsed) sampleCloud.x=max(sampleCloud.x,.31*(1.-smoothstep(.84,1.08,uvw.z)));
  if(icy) sampleCloud.x=max(sampleCloud.x,.43*(1.-smoothstep(.84,1.08,uvw.z)));
  float dust=smoothstep(.0,.11,uvw.z)*(1.-smoothstep(.95,1.6,uvw.z));
  sampleCloud.x=max(sampleCloud.x,.34*dust);
  if(sampleCloud.x<.02) return;
  float span=push.w;
  vec3 origin=(birth.xyz-eye)*frame;
  vec3 pressure=push.xyz*frame;
  float kick=age*(1.49-.48*age)*(.57+.75*seed.x);
  vec3 location=origin+span*pressure*kick;
  if(-location.z<.09*span) return;
  vec2 center=location.xy/-location.z;
  vec2 flow=normalize(pressure.xy+center*pressure.z+center*.62);
  float size=span/-location.z;
  float width=(.021+.224*seed.z*seed.z)*size*(.51+age)*(1.-.30*dust);
  float extent=width*(1.12+.35*seed.y)+(.074+.17*seed.w)*size*(.49+age+.34*power);
  extent*=1.+veil*.68;
  vec2 uv=position.xy;
  vec2 local=center+flow*uv.x*extent+vec2(-flow.y,flow.x)*uv.y*width;
  gl_Position=projectionMatrix*vec4(local,-1.,1.);
  uvMist=uv;
  noiseSeed=seed.xy*197.;
  shade=sampleCloud.y*.47+seed.w*.53;
  alpha=sampleCloud.x*smoothstep(.023,.185,age)*(1.-smoothstep(.48,.96,age))
       *smoothstep(.09,.28,-location.z/span)*(.40+.29*seed.w);
}`
const fragmentShader=`
uniform sampler2D grain;
uniform float heating;
uniform bool volcanic, icy, eclipsed;
varying vec2 uvMist,noiseSeed;
varying float alpha,age,shade;
float n(vec2 p){return texture2D(grain,p/256.).r;}
void main(){
  vec2 p=uvMist;
  // Curl the compressed leading edge over the darker trailing vapor.
  float twist=noiseSeed.x*.78+age*3.;
  p.y+=.24*sin(twist+2.13*p.x)+.084*cos(twist*4.+p.x*4.);
  vec2 uv=p*vec2(3.5,3.1)+noiseSeed;
  float billow=n(uv*.79+age);
  float curl=n(uv*1.62+1.74*billow-age);
  float spray=n(uv*vec2(3.4,5.6)+curl*2.);
  float mist=.5*billow+.32*curl+.18*spray;
  p.y+=.24*(billow-.5)+.13*(curl-.5);
  float profile=exp(-2.38*p.y*p.y)*(1.-smoothstep(.06,1.,abs(p.x)));
  profile*=1.-smoothstep(.71,1.,abs(uvMist.y));
  float ridge=mist+.12*curl-.15*p.y;
  vec3 tint=mix(vec3(.065,.135,.27),vec3(.86,.96,1.),smoothstep(.29,.87,ridge+.33*shade));
  if(volcanic){
    tint=mix(vec3(.063,.027,.033),vec3(.88,.34,.11),smoothstep(.34,.96,ridge+.21*shade));
    float spark=exp(-560.*uvMist.y*uvMist.y-6.*uvMist.x*uvMist.x)*step(.64,shade);
    tint+=vec3(6.,3.,.56)*spark;
  }
  if(icy){
    tint=mix(vec3(.18,.33,.72),vec3(.43,1.,.87),shade)*(.41+.79*mist);
    float shard=exp(-1300.*uvMist.y*uvMist.y-13.*uvMist.x*uvMist.x);
    tint+=vec3(3.4,6.1,7.)*shard*step(.53,shade);
  }
  if(eclipsed) tint=mix(vec3(.035,.038,.089),vec3(.84,.64,.39),smoothstep(.39,.94,ridge+.16*shade));
  tint+=vec3(1.37,.51,.09)*heating*(1.-smoothstep(.08,.72,age))*mist;
  // Droplets and fine dust catch the light along the actual pressure
  // fronts, even between the denser billows. Narrower than the vapor.
  float grit=smoothstep(.31,.78,shade)*smoothstep(.05,.27,age);
  float line=exp(-1400.*uvMist.y*uvMist.y-7.*uvMist.x*uvMist.x);
  vec3 shine=icy ? vec3(.48,.89,1.) : mix(vec3(.82,.91,1.),vec3(1.,.56,.21),max(heating,volcanic?1.:0.));
  float glint=grit*line;
  float fog=profile*smoothstep(.19,.67,mist);
  gl_FragColor=vec4(tint+shine*3.4*glint,alpha*max(fog,glint));
}`
