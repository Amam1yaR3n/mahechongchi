import * as T from 'three'
import { hasLiquidWater } from './surface.js'
import { shoreDistance, surfaceKind } from './terrain.js'
import { waveTexture } from './ocean.js'

// The river throws a narrow, steep sheet. The lake throws a broad,
// lower fan. Shore distance bounds the world-space impact in both cases.
const shapes = {
  sea: new T.Vector2(1, 1),
  river: new T.Vector2(.66, 1.16),
  lake: new T.Vector2(.94, .81),
}

// The dent and breaking rim stay on the sea as the shoe leaves. A single
// patch finishes before the next push can arm (.56 seconds).
export class SeaKick {
  constructor() {
    this.toe = new T.Vector3()
    this.time = { value: 1 }
    this.mesh = new T.Mesh(new T.PlaneGeometry(1, 1, 160, 28), new T.ShaderMaterial({
      uniforms: { elapsed: this.time, shape: { value: shapes.sea }, power: { value: 0 }, reach: { value: 0 }, waves: { value: waveTexture() } },
      vertexShader, fragmentShader, side: T.DoubleSide, forceSinglePass: true,
      transparent: true, depthWrite: false, blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    }))
    this.mesh.frustumCulled = false
    this.reset()
  }
  get age() { return this.time.value }
  reset() {
    this.time.value = 1
    this.mesh.visible = this.following = false
  }
  strike(world, p, shoe, force, reduced) {
    if (reduced || p.air || p.wall || p.blocked || force < .18 || !hasLiquidWater(p.age)) return false
    const kind = surfaceKind(world.at(p.x,p.z),p.x,p.z)
    const tile = world.at(shoe.x, shoe.z)
    if (!shapes[kind] || surfaceKind(tile, shoe.x, shoe.z) !== kind) return false
    const u = this.mesh.material.uniforms
    this.kind = kind
    this.shape = u.shape.value = shapes[kind]
    u.reach.value = tile.grid?.shore ? Math.min(10, shoreDistance(tile.grid, shoe.x, shoe.z)) : 10
    u.power.value = force
    this.toe.copy(shoe)
    this.mesh.position.set(shoe.x, .024, shoe.z)
    this.mesh.rotation.y = -p.yaw
    this.time.value = 0
    this.mesh.visible = this.following = true
    return true
  }
  update(dt, runner, moving) {
    if (!this.mesh.visible) return
    this.time.value += dt
    // After crossing a shore the original impact can finish, but no
    // new crest should follow the runner onto land.
    this.following &&= moving
    if (this.following && this.age < .07) runner.pushOffPoint(this.toe)
    if (this.age >= .55) this.reset()
  }
}

const vertexShader = `
uniform float elapsed, power, reach;
uniform vec2 shape;
varying vec2 patchUV;
varying float height;
varying vec3 spray;
void main(){
  float a=uv.x*6.2831853;
  vec2 dir=vec2(sin(a),cos(a));
  float t=elapsed;
  float drive=.29+.71*sqrt(power);
  float reachNow=min(reach,(.46+9.5*(1.-exp(-8.4*t)))*drive);
  float lift=(1.-exp(-61.*t))*(1.-smoothstep(.105,.39,t));
  // Keep the front low under the passing knee. Split the other side
  // into uneven fingers that fold outward as they fall.
  float back=smoothstep(-.82,.18,dir.y);
  float chop=.11*sin(7.*a)+.09*sin(11.*a+1.)+.07*cos(19.*a-1.)+.05*sin(33.*a);
  float v=uv.y;
  float lip=exp(-pow(abs((v-.67)*6.5),2.));
  float size=reachNow*(.71+.19*back+chop*.23);
  // The sideways lobes break above head height. The gap behind the
  // planted foot lets the chase camera see into the cavity.
  float shoulders=smoothstep(.12,.78,abs(dir.x));
  float fan=(.075+back*(.24+.73*shoulders)*(1.+chop*1.65))*drive*min(1.,reach*.55);
  height=lip*lift*fan;
  float r=size*min(1.,v+height*.25);
  vec3 p=vec3(dir.x*r*shape.x,3.8*height*shape.y,dir.y*r);
  // Use vertical distance along the rising sheet to avoid stretching the
  // foam texture over the entire height of the crest.
  vec4 eye=modelViewMatrix*vec4(p,1.);
  spray=vec3(p.x+.58*p.z,p.y+.16*p.z,-eye.z);
  patchUV=dir*v;
  gl_Position=projectionMatrix*eye;
}`
const fragmentShader = `
uniform float elapsed, power;
uniform sampler2D waves;
varying vec2 patchUV;
varying float height;
varying vec3 spray;
void main(){
  float v=length(patchUV);
  vec4 chop=texture2D(waves,patchUV*.56+elapsed*.12);
  vec4 foam=texture2D(waves,patchUV*1.75+chop.rg*.14);
  vec2 uv=spray.xy*.47-vec2(0.,elapsed*3.8);
  vec4 sprayCoarse=texture2D(waves,uv+.09*chop.rg);
  vec4 drops=texture2D(waves,uv*3.9+.17*sprayCoarse.rg);
  float breaking=smoothstep(.09,.53,height);
  float density=.52*sprayCoarse.b+.31*drops.b+.17*drops.a;
  float edge=v+.13*(chop.b-.5)+.05*(foam.r-.5);
  float lip=exp(-pow(abs(edge-.68)*9.,2.));
  float ripple=exp(-pow(abs(edge-.89)*33.,2.));
  float froth=smoothstep(.73,1.38,.81*lip+.56*foam.a+.52*chop.b+.42*ripple);
  float hollow=1.-smoothstep(.04,.64,edge+.36*elapsed);
  vec3 tint=mix(vec3(.012,.22,.42),vec3(.11,.91,1.),.34*chop.b+.74*lip+.39*height);
  tint=mix(tint,vec3(.004,.051,.16),hollow);
  vec3 frothTint=mix(vec3(.024,.59,.79),vec3(.94,1.,1.),smoothstep(.18,.58,density));
  tint=mix(tint,vec3(.94,1.,1.),froth);
  tint=mix(tint,frothTint,breaking);
  float opacity=.98*hollow+.55*lip+.53*froth+.35*foam.a+.22*height+.32*ripple;
  opacity*=(1.-smoothstep(.89,.99,edge))*smoothstep(.06,.36,foam.b+.4*chop.a);
  float cut=.13+height*.58+.14*chop.g;
  opacity=mix(min(1.,opacity),smoothstep(cut-.14,cut+.1,density),breaking);
  opacity*=smoothstep(.7,2.3,spray.z)*(.44+.56*sqrt(power));
  gl_FragColor=vec4(tint,opacity*(1.-smoothstep(.17,.55,elapsed)));
}`
