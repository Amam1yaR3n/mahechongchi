import * as T from 'three'
import { depthScale } from './observatory.js'
import { random } from './rules.js'
import { smooth } from './motion.js'

// Keep the same rocks at the same coordinates when the player turns back.
// Wrapping happens only outside the visible sphere, in all three axes.
export function orbitalRocks(rig, grain) {
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute('position', new T.IcosahedronGeometry(1,2).attributes.position)
  const scattered = 540
  geometry.instanceCount = scattered+200
  const rocks = new T.InstancedBufferAttribute(new Float32Array(geometry.instanceCount*4),4)
  geometry.setAttribute('rock',rocks)
  const rng = random(185,32)
  for (let i=0; i<scattered; i++) {
    rocks.setXYZW(i,rng()*4,rng()*4,rng()*4,.002+.024*rng()**4)
  }
  // A denser layer lies along the ring plane, in the planet's own frame.
  for (let i=scattered; i<geometry.instanceCount; i++) {
    const x = (rng()<.5 ? -1 : 1)*(.12+.87*rng()**2)
    rocks.setXYZW(i,x,-.11+.22*rng()**3,4*rng()-2,.003+.029*rng()**4)
  }
  const uniforms = {
    grain: {value:grain}, frame: {value:rig.frame}, eye: {value:rig.eye},
    clearance:{value:1}, source: {value:rig.position}, time: {value:0}, light: {value:new T.Vector3(-.85,.39,-.41).normalize()},
    tint: {value:new T.Vector3(1,.86,.68)},
    ringEye: {value:new T.Vector3()}, ringFrame: {value:new T.Matrix3()},
    belt: {value:scattered}, opacity: {value:0},
  }
  const field = new T.Mesh(geometry, new T.ShaderMaterial({
    uniforms, transparent:true, vertexShader, fragmentShader,
  }))
  field.frustumCulled = false
  field.renderOrder = 3
  const chips = iceChips(rig,uniforms.clearance)
  field.add(chips)
  field.update = () => {
    uniforms.clearance.value=rig.suns.clearance*(1-(rig.pass.horizon?.weight ?? rig.pass.descent ?? 0))
    field.visible = rig.active && !rig.reduced && uniforms.clearance.value>.001
    // Keep unrelated foreground ice out of the sightline to the core.
    // Bring the field back as the chase camera clears the actual ejecta.
    const hit=rig.shot
    if (hit && !hit.graze && rig.pass.cinematic) {
      uniforms.clearance.value*=1-smooth(.08,.53,hit.progress)*(1-smooth(.82,1.91,hit.time-hit.burst-hit.extension))
    }
    chips.visible = rig.exposure.lengthSq() > 0 && !rig.pass.cinematic
    // Nearby ice supplies relative motion while the distant sky holds
    // its scale. Fade with the existing clearance above the cloud tops.
    const passing=smooth(.04,.52,rig.entry.framing)
    chips.material.uniforms.power.value = Math.max(rig.pass.intensity,.8*passing)
    uniforms.time.value = rig.time
    geometry.instanceCount = rig.rings ? rocks.count : scattered
    if (rig.rings) {
      uniforms.ringEye.value.copy(rig.rings.eye)
      uniforms.ringFrame.value.copy(rig.rings.frame)
      uniforms.opacity.value = rig.rings.opacity
    }
  }
  return field
}
const vertexShader = `
attribute vec4 rock;
uniform mat3 frame;
uniform vec3 eye, source;
uniform float time, clearance;
uniform int belt;
uniform float opacity;
uniform vec3 ringEye;
uniform mat3 ringFrame;
varying vec3 surface, point, toMeteor;
mat2 spin(float a){
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c);
}
void main(){
  bool ice = gl_InstanceID>=belt;
  mat3 view = ice ? ringFrame : frame;
  vec3 center = ice ? rock.xyz-ringEye : mod(.76*rock.xyz-eye+1.52,3.04)-1.52;
  float d = length(center);
  float scale = clearance*smoothstep(.085,.18,d)*(ice ? opacity*(1.-smoothstep(2.,3.8,d)) : 1.-smoothstep(1.03,1.51,d));
  if(scale<.001 || (center*view).z>rock.w*2.){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  float phase = float(gl_InstanceID)*43.79;
  vec3 p = position;
  p *= 1.+.16*sin(5.*p.y+phase)*cos(4.*p.z)+.09*sin(8.*p.x+3.*p.z+phase);
  p *= vec3(1.18,.65+.2*sin(phase),.88);
  surface = p;
  p.xy = spin(phase+time*.4*cos(phase))*p.xy;
  p.xz = spin(phase*.4+time*.22)*p.xz;
  point = center+p*rock.w*scale;
  vec3 local = point*view;
  toMeteor = ((source-eye)*frame)*transpose(view)-point;
  gl_Position = projectionMatrix*vec4(local*${depthScale}.,1.);
}`

const fragmentShader = `
uniform sampler2D grain;
uniform vec3 light, tint;
varying vec3 surface, point, toMeteor;
float stone(vec2 uv){
  return texture2D(grain,uv*9.).r+.68*texture2D(grain,uv*37.).r+.37*texture2D(grain,uv*103.).r;
}
void main(){
  vec3 n = normalize(cross(dFdx(point),dFdy(point)));
  vec3 v = normalize(-point);
  vec3 uv = surface/256.;
  vec3 weights = normalize(cross(dFdx(surface),dFdy(surface)));
  float crag = dot(weights*weights,vec3(stone(uv.yz),stone(uv.zx),stone(uv.xy)));
  float diffuse = max(0.,dot(n,light));
  float rim = pow(1.-max(0.,dot(n,v)),3.);
  vec3 color = tint*(.032+.41*diffuse+.36*rim*smoothstep(-.4,.35,dot(n,light)));
  color += vec3(.13,.18,.25)*max(0.,dot(n,vec3(-.48,-.74,-.41)));
  float reflected = max(0.,dot(n,normalize(toMeteor)))/(1.+95.*dot(toMeteor,toMeteor));
  color += vec3(.63,.82,1.)*reflected;
  gl_FragColor = vec4(color*crag*crag,1.);
}`

// A much closer layer than the chunky rocks. Project each chip at both
// ends of the shutter so only passing debris gets a short exposure trail.
function iceChips(rig,clearance) {
  const quad = new T.PlaneGeometry(2,2)
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position',quad.attributes.position)
  const count = geometry.instanceCount = 1792
  const chip = new T.InstancedBufferAttribute(new Float32Array(count*4),4)
  const rng = random(731,42)
  for (let i=0; i<count; i++) chip.setXYZW(i,rng()*1.5,rng()*1.5,rng()*1.5,rng())
  geometry.setAttribute('chip',chip)
  const mesh = new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms: {
      frame: {value:rig.frame}, eye: {value:rig.eye}, travel: {value:rig.exposure}, power: {value:0}, clearance,
    },
    transparent:true, depthWrite:false,
    vertexShader:`
      attribute vec4 chip;
      uniform mat3 frame;
      uniform vec3 eye, travel;
      uniform float power, clearance;
      varying vec2 uvChip;
      varying float opacity, size;
      void main(){
        vec3 p=(mod(chip.xyz-eye+.75,1.5)-.75)*frame;
        vec3 q=p+travel*frame;
        float d=length(p);
        if(d>=.75 || p.z>-.042 || q.z>-.042){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec2 a=p.xy/-p.z, b=q.xy/-q.z;
        vec2 delta=a-b;
        float len=length(delta);
        vec2 dir=delta/max(.00001,len);
        size=chip.w*chip.w;
        float width=min(.014,(.0011+.0024*size)/-p.z);
        float extent=min(.27+.54*power,len)+width*2.;
        vec2 local=a+dir*(.5*extent*(position.x-1.)+width)
                    +vec2(-dir.y,dir.x)*position.y*width;
        gl_Position=projectionMatrix*vec4(local,-1.,1.);
        uvChip=position.xy;
        float weight=gl_InstanceID<1024 ? 1. : smoothstep(.15,.92,power);
        opacity=clearance*smoothstep(.085,.17,d)*(1.-smoothstep(.45,.74,d))*
          smoothstep(.002,.03,len)*(.18+.6*size)*weight;
      }`,
    fragmentShader:`
      varying vec2 uvChip;
      varying float opacity, size;
      void main(){
        float profile=1.-smoothstep(.06,1.,abs(uvChip.y));
        float fade=smoothstep(-1.,.62,uvChip.x)*(1.-smoothstep(.63,1.,uvChip.x));
        vec3 ice=mix(vec3(.44,.51,.63),vec3(.94,.89,.79),size);
        float facet=.34+.66*smoothstep(-.28,.09,uvChip.y+.12*uvChip.x);
        gl_FragColor=vec4(ice*facet,opacity*profile*fade);
      }`,
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=4
  return mesh
}
