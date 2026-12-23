import * as T from 'three'
import { clamp, random } from './rules.js'
import { feedbackAt, hasFrozenWater } from './surface.js'
import { shoreDistance, terrainStride } from './terrain.js'
import { env } from './graphics.js'

const LIMIT = 4096, LIFE = 3.2

function frozen(world, age, x, z, margin) {
  const tile = world.at(x,z)
  if (tile?.grid?.shore) return shoreDistance(tile.grid,x,z) > margin
  return feedbackAt(tile,x,z,age)?.id === 'ice'
}

// Shore distance is linear inside each terrain triangle. Test the crossings
// too so a crack cannot jump across a narrow point of land into another bay.
function onSheet(world, age, x, z, dx, dz, width) {
  let t = 0
  do {
    t += terrainStride(x+dx*t,z+dz*t,dx,dz,1-t)
    if (!frozen(world,age,x+dx*t,z+dz*t,width*1.5)) return false
  } while (t < 1)
  return true
}

export class IceCracks {
  constructor(clock) {
    this.clock = clock
    const g = new T.InstancedBufferGeometry(), quad = new T.PlaneGeometry(1,1)
    g.setIndex(quad.index)
    g.setAttribute('position',quad.attributes.position)
    for (const name of ['ends','across','pulse'])
      g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(LIMIT*4),4).setUsage(T.DynamicDrawUsage))
    this.mesh = new T.Mesh(g,new T.ShaderMaterial({
      uniforms: { clock, blueHour: env.blueHour }, vertexShader, fragmentShader,
      transparent: true, side: T.DoubleSide, forceSinglePass: true, depthWrite: false,
      // Leave the depth encoded in alpha intact for the speed pass.
      blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    }))
    this.mesh.frustumCulled = false
    this.reset()
  }
  reset() {
    this.mesh.visible = false
    this.next = this.until = this.mesh.geometry.instanceCount = 0
  }
  update(time) {
    if (this.mesh.visible && time >= this.until) this.reset()
  }
  strike(world,p,x,z,reduced,force=0) {
    if (!hasFrozenWater(p.age) || !frozen(world,p.age,x,z,.2)) return
    const r = random(x*173,z*239), speed = clamp(p.v/55)
    const reach = (force ? 4+9*force : 1.1+2.9*speed)*(reduced ? .67 : 1)
    const width = force ? .16+.12*force : .08+.06*speed
    const rays = (force ? 7+Math.round(4*force) : 4) - (reduced ? 2 : 0)
    const angle = p.yaw + r()*1.6
    for (let i=0; i<rays; i++) {
      const a = angle + (i+.56*r())*2*Math.PI/rays
      this.branch(world,p,x,z,a,reach*(.55+.54*r()),width*(.65+.35*r()),
        this.clock.value-.009,r,!reduced && (force || i%2===0))
    }
  }
  front(world,p,x,z,reduced,elapsed) {
    if (!hasFrozenWater(p.age) || !frozen(world,p.age,x,z,.34)) return
    const r = random(x*79,z*157), speed = clamp((p.v-52)/105)
    for (const side of [-1,1]) {
      const a = p.yaw + side*(.43+1.21*r())
      const reach = (7+5*r()+3*speed)*(reduced ? .63 : 1)
      this.branch(world,p,x,z,a,reach,.12+.06*r()+.03*speed,this.clock.value-elapsed,r,!reduced)
      if (!reduced) {
        const back = p.yaw + side*(1.91+.96*r())
        this.branch(world,p,x,z,back,reach*(.31+.26*r()),.093,this.clock.value-elapsed,r,true)
      }
    }
  }
  branch(world,p,x,z,angle,length,width,time,r,fork) {
    const g = this.mesh.geometry, { ends,across,pulse } = g.attributes
    const count = Math.max(3,Math.ceil(length/.86))
    const split = fork ? Math.ceil(count*(.14+.15*r())) : -1
    const speed = 48 + p.v*2.6
    let a = angle + (r()-.5)*.8, nx = Math.cos(a)*width, nz = Math.sin(a)*width
    for (let j=1; j<=count; j++) {
      const span = length/count*(.56+.88*r())
      const dx = Math.sin(a)*span, dz = -Math.cos(a)*span
      if (!onSheet(world,p.age,x,z,dx,dz,width)) break

      // Adjacent strips share the bisector at each turn. The wide blue
      // seam narrows to a hairline without holes at the elbows.
      const b = angle + (r()-.5)*1.18
      const w = width*(1-.94*j/count)*(.71+.48*r())/Math.cos((a-b)*.5)
      const mx = Math.cos((a+b)*.5)*w, mz = Math.sin((a+b)*.5)*w
      const end = time + span/speed, i = this.next++ % LIMIT
      ends.setXYZW(i,x,z,x+dx,z+dz)
      across.setXYZW(i,nx,nz,mx,mz)
      pulse.setXYZW(i,time,end,width,r())
      x += dx
      z += dz
      time = end
      nx = mx
      nz = mz
      a = b
      if (j===split || (fork && count>=8 && j===split+4)) {
        const direction = angle + (r()<.5 ? -1 : 1)*(.61+.7*r())
        this.branch(world,p,x,z,direction,length*(.23+.21*r()),width*.6,time,r,false)
      }
    }
    if (this.next) {
      ends.needsUpdate = across.needsUpdate = pulse.needsUpdate = true
      g.instanceCount = Math.min(LIMIT,this.next)
      this.mesh.visible = true
      this.until = Math.max(this.until,time+LIFE)
    }
  }
}

const vertexShader = `
attribute vec4 ends, across, pulse;
uniform float clock;
varying vec4 seam;
void main(){
  if(clock > pulse.y + ${LIFE}){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float t=position.x+.5, side=position.y*2.;
  vec2 point=mix(ends.xy,ends.zw,t)+side*mix(across.xy,across.zw,t);
  seam=vec4(side,clock-mix(pulse.x,pulse.y,t),pulse.zw);
  gl_Position=projectionMatrix*(viewMatrix*vec4(point.x,.014,point.y,1.));
}`

const fragmentShader = `
varying vec4 seam;
uniform float blueHour;
void main(){
  float age=seam.y, footprint=fwidth(seam.x), aa=min(.54,footprint*.42);
  if(age<0.) discard;
  float tip=1.-smoothstep(0.,.12,age);
  float fade=1.-smoothstep(1.45,${LIFE},age);
  float d=abs(seam.x+.1*(seam.w-.5));
  float deep=1.-smoothstep(.12-aa,.23+aa,d);
  float edge=1.-smoothstep(.41-aa,1.,d);
  float shine=.32+.52*seam.w+.23*tip;
  vec3 frost=mix(vec3(.14,.55,.78),vec3(.96,1.,1.),shine+.46*seam.x);
  vec3 blue=mix(vec3(.04,.32,.51),vec3(.015,.14,.27),smoothstep(.03,.17,seam.z));
  vec3 c=mix(frost,blue,deep);
  c*=mix(vec3(1.),vec3(.61,.81,1.),blueHour);
  // As the branch tapers below a pixel, suppress alternating dark
  // and bright samples along the almost horizontal distant edges.
  float coverage=1.-smoothstep(.92,2.8,footprint);
  gl_FragColor=vec4(c,coverage*edge*fade*(.74+.24*tip));
}`
