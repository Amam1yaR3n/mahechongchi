import { giantGeometry } from './giants/index.js'
import { makeEave, roofPanel } from './eave.js'
import { floeGeometry, floeFlakes, floeShard, iceLead } from './floe-model.js'
import { icicleGeometry } from './icicle.js'
import { iceGeometry, iceCuts } from './glacier-model.js'
import * as T from 'three'
import { clamp } from './rules.js'
import { visibilityShader } from './visibility.js'
import { sailCloth } from './red-sails.js'
import { shipHull } from './ship.js'
import { cactus, cactusPieces, mesa, sandstone } from './desert.js'
import { plantGeometry } from './primeval.js'
import { hydroGeometry } from './hydrothermal.js'
import { archGeometry } from './lava-arch.js'
import { domeGeometry } from './lava-dome.js'
import { pumiceGeometry } from './pumice.js'
import { sulfurGeometry } from './sulfur.js'
import { bombCrust } from './lava-bomb.js'
import { volcanicGeometry } from './volcanic.js'
import { reptileGeometry } from './sea-reptile.js'
import { waveTexture, swellShader } from './ocean.js'
import { wingGeometry } from './pterosaur.js'
import { personGeometry } from './people.js'
import { storeGeometry } from './granary-model.js'
import { lanternGeometry } from './lantern-model.js'
import { gateGeometry } from './paifang-model.js'
import { stallGeometry } from './market-model.js'
import { pileGeometry } from './coal-pile-model.js'
import { barrelGeometry } from './barrel-model.js'
import { boilerGeometry } from './boiler-model.js'
import { tankGeometry } from './tower-model.js'
import { wagonGeometry } from './wagon-model.js'
import { motorGeometry, steeringRim } from './motor-model.js'
import { oxGeometry } from './ox-cart-model.js'
import { coachGeometry } from './coach-model.js'
import { campGeometry } from './camp-model.js'
import { animalGeometry } from './animal-model.js'
import { rimGeometry } from './crater-rim.js'
import { crystalGeometry } from './crystal-cluster.js'
import { bubbleFilm, bubblePool } from './magma-bubble.js'
import { plateGeometry } from './lava-plate.js'
import { fountainGeometry, meltBead, meltRun, meltPool } from './lava-fountain.js'
import { ironGeometry } from './meteoric-iron.js'
import { basaltGeometry } from './basalt.js'
export const env = {
  haze: { value: new T.Vector3(1, 0.68, 0.51) },
  high: { value: new T.Vector3(0.18, 0.43, 0.76) },
  low: { value: new T.Vector3(1, 0.67, 0.47) },
  sun: { value: new T.Vector3(-0.008, 0.126, -1).normalize() },
  clock: { value: 0 },
  age: { value: 0 },
  hero: { value: new T.Vector3() },
  landingTint: { value: new T.Vector3() },
  landing: { value: new T.Vector4(0, 0, 0, 0) },
  flow: { value: 0 },
  exposure: { value: 0 },
  blueHour: { value: 0 },
  warp: { value: 0 },
  travel: { value: new T.Vector3() },
}
const skyVert = `
varying vec3 ray;
void main(){
 ray=position;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 gl_Position.z=gl_Position.w*.99999;
}`
const skyFrag = `
varying vec3 ray;
uniform vec3 high, low, sun, haze;
uniform float clock, blueHour, warp;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.545);}
float noise(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
void main(){
 vec3 d=normalize(ray);
 float h=max(0.,d.y),r=length(d-sun);
 vec3 col=mix(low,high,smoothstep(.014,.49,h));
 col+=vec3(.26,.16,.06)*exp(-3.*r);
 vec2 uv=d.xz/(h+.04)*vec2(2.,5.)+vec2(.008*clock,0.);
 float cloud=noise(uv)*.64+noise(2.*uv)*.24+noise(5.*uv)*.12;
 col=mix(col,mix(low,vec3(1.,.85,.75),.38), smoothstep(.57,.64,cloud)*.63*smoothstep(.06,.23,h));
 col+=vec3(.26,.26,.13)*exp(-r*8.);
 col=mix(col,vec3(1.,1.,.855),1.-smoothstep(.068,.070,r));
 float ridges=.033+.07*noise(d.xz*7.)+.022*noise(d.xz*42.);
 col=mix(col,mix(high,low,.64),1.-smoothstep(ridges-.002,ridges+.001,h));
 // Two world-space cloud decks above the track. Translation scrolls nearby
 // wisps faster than high cloud; the horizon and sun retain their bearings.
 float inverseDepth=0.;
 if(blueHour>.001){
   float up=max(.04,d.y);
   vec2 ground=cameraPosition.xz;
   vec2 drift=clock*vec2(.28,.09);
   // Use a higher deck to keep the fine wisps readable across frames.
   vec2 lower=(ground+drift-cameraPosition.y*d.xz/up)*.36+d.xz*8./up;
   vec2 upper=(ground+drift*.4-cameraPosition.y*d.xz/up)*.28+d.xz*20./up;
   float fine=noise(lower*.063)*.42+noise(lower*.172)*.36+noise(lower*.39)*.22;
   float bank=noise(upper*.022)*.55+noise(upper*.045)*.29+noise(upper*.10)*.16;
   float cloudCover=smoothstep(.34,.75,fine*.43+bank*.57);
   vec3 twilight=mix(vec3(.32,.48,.68),vec3(.057,.081,.153),smoothstep(.05,.78,h));
   twilight+=vec3(.32,.37,.46)*(cloudCover-.31)*smoothstep(.055,.26,h);
   twilight+=vec3(.45,.33,.26)*exp(-r*8.);
   // Break up the cloud bank with thin sunlit edges and dark gaps. The
   // lighting field lives on the lower deck and moves past the camera.
   if(warp>.001){
     float wisp=noise(lower*.26+fine*.92)*.63+noise(lower*.57)*.37;
     float density=cloudCover*.57+wisp*.43;
     float silver=smoothstep(.64,.82,density);
     vec3 storm=mix(vec3(.014,.019,.058),vec3(.32,.465,.68),smoothstep(.26,.7,density));
     storm+=vec3(.19,.25,.32)*silver;
     twilight=mix(twilight,storm,warp*smoothstep(.11,.56,h));
   }
   float hills=ridges+warp*(.069*noise(d.xz*5.+ground*.0015)+.019*noise(d.xz*133.));
   // Separate the hazy back ridge from the darker, nearer foothills.
   float foothills=.018+.084*noise(d.xz*11.+ground*.004)+.009*noise(d.xz*79.);
   vec3 ridge=mix(vec3(.11,.16,.28),vec3(.087,.13,.22)+h*.77,warp);
   ridge=mix(ridge,vec3(.039,.062,.132)+h*.3,warp*(1.-smoothstep(foothills-.005,foothills+.002,h)));
   twilight=mix(ridge,twilight,smoothstep(hills-.004,hills+.002,h));
   col=mix(col,twilight,blueHour);
   inverseDepth=blueHour*up*(.34+.48*cloudCover)*smoothstep(hills,hills+.07,h);
 }
 col=mix(col,haze,(1.-blueHour)*smoothstep(.005,.115,-d.y));
 gl_FragColor=vec4(col,inverseDepth);
}`
export function makeSky(scene) {
  const mesh = new T.Mesh(
    new T.SphereGeometry(450, 36, 20),
    new T.ShaderMaterial({
      uniforms: env,
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      side: T.BackSide,
      depthWrite: false,
    }),
  )
  mesh.renderOrder = -9
  scene.add(mesh)
  const colors = [
    [0x3682dd, 0xff925e, 0xffb485],
    [0x667898, 0xffb078, 0xf8c39d],
    [0x348bd2, 0xffda9b, 0xffdea2],
    [0x4781a5, 0xdaf2ff, 0xd6f2ff],
    [0x2385b2, 0xfce6a9, 0xc9e8c1],
    [0x68578a, 0xff9569, 0xeabb8a],
    [0x441e43, 0xfe5825, 0xff8251],
  ]
  const target = new T.Vector3()
  return (cam, age, dt, clock, flow, cool = 0) => {
    env.blueHour.value = cool
    mesh.position.copy(cam.position)
    env.age.value = age
    env.clock.value = clock
    env.flow.value = flow
    mesh.visible = age !== 7
    const palette = colors[Math.min(age, 6)]
    for (let i = 0; i < 3; i++) {
      const c = palette[i]
      target.set((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)
      env[['high', 'low', 'haze'][i]].value.lerp(target, clamp(dt * 2))
    }
  }
}
const vertexShader = `
#ifdef CRYSTAL
attribute vec4 crystalPoint;
varying vec4 prism;
#endif
#ifdef BUBBLEFILM
attribute float releaseTime;
varying float tear;
varying vec3 filmNormal;
#endif
#ifdef LAVAPLATE
attribute vec4 firing;
varying vec4 crustHeat;
#endif
#ifdef FOUNTAINBANK
attribute vec2 scoria;
varying vec2 fired;
#endif
#ifdef ANIMALPELT
attribute vec3 pelt;
#endif
#ifdef CRATERWALL
attribute vec3 strata;
varying vec3 bedding;
#endif
#ifdef METEORIC
attribute vec4 grain;
varying vec4 grainPoint;
#endif
#ifdef DOME
attribute vec4 magma;
varying vec4 crust;
#endif
#ifdef ARCHROCK
attribute vec2 vein;
varying vec2 seam;
#endif
#ifdef ICELEAD
attribute vec4 brink;
varying vec4 waterline;
#endif
#ifdef MINERAL
attribute vec3 deposit;
#endif
#ifdef BOMBCRUST
attribute float heat;
varying float molten;
#endif
#ifdef GIANTHULL
attribute float under;
#endif
varying vec3 rgb, norm, local, world;
#ifdef VENTFOAM
${swellShader}
#else
uniform vec3 hero;
uniform float clock;
#endif
attribute vec2 instanceBand;
varying vec2 coverage;
#ifdef GLACIER
varying vec3 icePoint;
attribute vec2 iceFace;
varying vec2 snowFace;
#endif
varying float width;
uniform vec3 travel;
#if defined(BASALT) || defined(SPLITBASALT)
attribute vec2 joint;
varying float fracture;
#endif
#if defined(RIM) || defined(FLANK)
attribute vec3 cut;
varying float exposed;
#endif
#if defined(FIR) || defined(PLANT)
attribute float foliage;
#endif
void main(){
 vec3 pos=position, n=normal;
 #ifdef MELTRUN
 vec2 radii=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));
 pos.xz*=mix(radii.x,radii.y,position.y)/radii;
 #endif
 #ifdef CRYSTAL
 prism=crystalPoint;
 #endif
 #ifdef LAVAPLATE
 crustHeat=firing;
 #endif
 #ifdef FOUNTAINBANK
 fired=scoria;
 #endif
 #ifdef METEORIC
 grainPoint=grain;
 #endif
 #ifdef CRATERWALL
 bedding=strata;
 #endif
 #ifdef DOME
 crust=magma;
 #endif
 #ifdef ARCHROCK
 seam=vein;
 #endif
 #ifdef BOMBCRUST
 molten=heat;
 #endif
 #if defined(BASALT) || defined(SPLITBASALT)
 pos.y+=joint.x/length(instanceMatrix[1].xyz);
 fracture=joint.y;
 #endif
 #ifdef CAMPLOOSE
 // Bend perpendicular to the sloping hide. All painted layers and the
 // two skins share the same material coordinate along the grain.
 float alongHide=dot(pos.xy,vec2(-.57,.82));
 float crest=alongHide*1.42+pos.z*.67-clock*5.+.4*instanceMatrix[3].y;
 vec2 outward=vec2(.82,.57);
 pos.xy+=outward*(.31*sin(crest)+.084*alongHide*alongHide);
 float slope=.44*cos(crest)+.168*alongHide;
 n.xy=mat2(1.,slope,-slope,1.)*n.xy;
 #endif
 #ifdef MARKETLAMP
 float swing=.076*sin(clock*2.42+.48*instanceMatrix[3].x)+.023*sin(clock*4.);
 mat2 sway=mat2(cos(swing),sin(swing),-sin(swing),cos(swing));
 pos.xy=sway*pos.xy;
 n.xy=sway*n.xy;
 #endif
 #ifdef MARKETHEM
 // Use one hinge for the overlapping layers of the embroidered hem.
 float flap=.093*sin(clock*2.5+instanceMatrix[3].x*.418);
 mat2 flapTurn=mat2(cos(flap),sin(flap),-sin(flap),cos(flap));
 pos.yz=flapTurn*pos.yz;
 n.yz=flapTurn*n.yz;
 #endif
 #ifdef SAILCLOTH
 pos.z*=1.+.16*sin(clock*2.6+instanceMatrix[3].y*.46+position.x*3.);
 #endif
 #ifdef SMOKE
 pos.x+=.13*sin(clock+instanceMatrix[3].y);
 pos.y+=.12*sin(clock*.8);
 #endif
 vec4 wp=modelMatrix*instanceMatrix*vec4(pos,1.);
 #ifdef VENTFOAM
 wp.y+=swell(wp.xz,19.);
 #endif
 norm=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*n);
 #ifdef MELTRUN
 vec3 axis=instanceMatrix[1].xyz;
 vec3 radial=vec3(n.x,0.,n.z);
 norm=normalize(vec3(n.x,(radii.x-radii.y-dot(axis,radial))/axis.y,n.z));
 #endif
 vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 #if defined(BRINE) || defined(ICICLE) || defined(ICELEDGE) || defined(CRYSTAL) || defined(CRYSTALFLECK) || defined(SULFURFACET) || defined(GLACIER) || defined(SAILCLOTH) || defined(BOLE) || defined(SCALESTEM) || defined(CLOTH) || defined(BAND) || defined(HAUNCH) || defined(LIMB) || defined(TAPER) || defined(BASALT) || defined(SPLITBASALT)
 norm=normalize(mat3(instanceMatrix)*(n/(sc*sc)));
 #endif
 local=position*sc;width=sc.y;
 #if defined(BUBBLEFILM) || defined(BUBBLEPOOL)
 local=position;
 // The bubble leans under pressure. Use the inverse transpose for its facets.
 vec3 bx=instanceMatrix[0].xyz,by=instanceMatrix[1].xyz,bz=instanceMatrix[2].xyz;
 mat3 surface=mat3(cross(by,bz),cross(bz,bx),cross(bx,by));
 norm=normalize(surface*normal);
 #ifdef BUBBLEFILM
 tear=releaseTime;
 filmNormal=surface*vec3(position.x,2.46*(position.y-.37),position.z);
 #endif
 #endif
 #if defined(WORNROOF) || defined(WORNPANEL)
 local=position;
 width=mod(abs(floor(instanceMatrix[3].x+instanceMatrix[3].z+.5)),13.);
 #endif
 #ifdef ICELEAD
 waterline=brink;
 #endif
 #if defined(ICICLE) || defined(FLOE)
 local=position;
 #endif
 #ifdef GLACIER
 icePoint=position;
 snowFace=iceFace;
 #endif
 #if defined(RIM) || defined(FLANK)
 exposed=cut.x;
 vec2 origin=cut.yz;
 local.xz=(mat3(instanceMatrix)*vec3(position.x,0.,position.z+origin.y)).xz;
 local.y=(position.y+origin.x-.5)*width;
 #endif
 world=wp.xyz;
 // Positive cutoffs describe the detailed model. A negative cutoff
 // selects the complementary pixels of its distant silhouette.
 float band=abs(instanceBand.x);
 float radius=length(instanceMatrix[3].xz-hero.xz);
 float blend=smoothstep(band*.72,max(1.,band),radius);
 coverage=vec2(instanceBand.x<0. ? 1.-blend : 0.,
               instanceBand.x>0. ? blend : 0.);
 coverage.y=max(coverage.y,1.-instanceBand.y);
 // Sweep only the trailing face of a real lamp or reflector. Its leading
 // face stays at its source and the extrusion participates in depth testing.
 #ifdef GLOW
 vec3 back = mat3(instanceMatrix) * position;
 float alignment=dot(back,travel);
 float falloff=1.-smoothstep(11.,38.,length(wp.xyz-cameraPosition));
 float trailing=1.-smoothstep(-.016,.016,alignment);
 wp.xyz-=travel*trailing*falloff*(width<.1?2.25:1.35);
 #endif
 rgb=instanceColor;
 #ifdef ANIMALPELT
 rgb*=pelt;
 #endif
 #ifdef MINERAL
 rgb*=deposit;
 #endif
 #ifdef GIANTHULL
 rgb=mix(rgb,vec3(.71,.85,.88),under);
 #endif
 #ifdef WATERSHEET
 rgb=mix(rgb,vec3(.91,1.,1.),smoothstep(.28,.86,position.y));
 if(norm.y<0.) norm=-norm;
 #endif
 #ifdef MASONRY
 // Slight colour changes between the courses of the broken wall.
 rgb*=.89+.19*fract(floor((position.y+.5)*3.+.001)*.61+floor(position.x*2.6+.1)*.35);
 #endif
 #ifdef ROOFPANEL
 // The exposed edge is the ochre fascia, with timber under the tiles.
 if(abs(normal.y)<.01) rgb=vec3(.92,.62,.27);
 else if(normal.y<0.) rgb=vec3(.48,.19,.13);
 #endif
 #ifdef SANDSHADOW
 local=position;
 #endif
 #ifdef FIR
 rgb=foliage==0. ? vec3(.31,.205,.155) : rgb*foliage;
 #endif
 #ifdef PLANT
 rgb*=foliage;
 #ifndef SCALESTEM
 if(norm.y<0.) norm=-norm;
 #endif
 #endif
 gl_Position=projectionMatrix*viewMatrix*wp;
}`
// Evaluate the expanding rim on actual surfaces, including sloping terrain.
// No projected mesh or extra draw is needed at the point of impact.
export const landingShader = `
uniform vec4 landing;
uniform vec3 landingTint;
vec3 landingLight(vec3 point){
  if(landing.w<=0.) return vec3(0.);
  float delta=abs(length(point.xz-landing.xy)-landing.z);
  float rim=1.-smoothstep(.04,.24+landing.z*.035,delta);
  float glow=1.-smoothstep(.0,1.1+landing.z*.1,delta);
  vec3 tint=landingTint.r>0. ? landingTint : mix(vec3(1.,.68,.29),vec3(.36,.89,1.),blueHour);
  return tint*landing.w*(rim+.42*glow);
}`
// Use the same world coordinates on the old seafloor, city foundations
// and height mesh so glowing faults continue across their boundaries.
export const lavaShader = `
vec3 crust(vec2 p,float t,inout float glow){
 vec2 q=p*.24+.26*sin(p.yx*.58)+.13*sin(p*.97+p.yx*.74);
 float crack=abs(sin(q.x+sin(q.y))+sin(q.y*1.19)+.36*sin(3.*q.x+q.y));
 float heat=1.-smoothstep(.025,.19+fwidth(crack)*.45,crack);
 float pulse=.63+.22*sin(q.y*3.-t*1.6)+.15*sin(q.x*7.+t);
 vec3 base=mix(vec3(.19,.115,.17),vec3(.69,.18,.08),exp(-2.6*crack));
 glow=heat*pulse;
 return base+heat*vec3(1.,.76*pulse,.08);
}`
const fragmentShader = `
#ifdef ICELEAD
varying vec4 waterline;
#endif
#ifdef CRYSTAL
varying vec4 prism;
#endif
#ifdef BUBBLEFILM
varying float tear;
varying vec3 filmNormal;
#endif
#ifdef LAVAPLATE
varying vec4 crustHeat;
#endif
#ifdef FOUNTAINBANK
varying vec2 fired;
#endif
#ifdef CRATERWALL
varying vec3 bedding;
#endif
#ifdef METEORIC
varying vec4 grainPoint;
#endif
#ifdef DOME
varying vec4 crust;
#endif
varying vec3 rgb,norm,local,world;
varying vec2 coverage;
#ifdef GLACIER
varying vec3 icePoint;
varying vec2 snowFace;
#endif
varying float width;
uniform vec3 haze,hero;
uniform float clock, age, flow, blueHour, warp;
#ifdef ARCHROCK
varying vec2 seam;
#endif
#ifdef BOMBCRUST
varying float molten;
#endif
#ifdef WATERSHEET
uniform sampler2D waves;
#endif
#ifdef LAVA
${lavaShader}
#endif
#if defined(GROUND) || defined(LAVA)
${landingShader}
#endif
#if defined(BASALT) || defined(SPLITBASALT)
varying float fracture;
#endif
#if defined(RIM) || defined(FLANK)
varying float exposed;
#endif
${visibilityShader}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.545);}
void main(){
 float dist=length(world-cameraPosition);
 float horizonFade=edgeFade(world.xz-hero.xz);
 if(coverage.x>0. || coverage.y>0. || horizonFade>0.){
   float pixel=screenDoor();
   if(pixel<max(coverage.y,horizonFade) || pixel>=1.-coverage.x)discard;
 }
 #ifdef SANDSHADOW
 float alpha=.42*(1.-smoothstep(.02,.25,dot(local.xz,local.xz)));
 gl_FragColor=vec4(rgb,alpha*(1.-smoothstep(18.,62.,dist)));
 return;
 #endif
 // Keep the third-person silhouette visible inside a shower of debris.
 #if defined(MELTRUN) || defined(MELTBEAD) || defined(BUBBLEFILM)
 // The runner is composited last. Only fade a stream passing through
 // the lens itself, without cutting a hole in the fountain or pool.
 if(dist<1.05)discard;
 if(dist<2.15 && screenDoor()>smoothstep(1.05,2.15,dist))discard;
 #elif !defined(GROUND) && !defined(LAVA) && !defined(BUBBLEPOOL) && !defined(MELTPOOL) && !defined(LAVAPLATE)
 if (dist<12.0 && world.y>hero.y-.79){
   vec3 toHero=hero-cameraPosition;
   float along=dot(world-cameraPosition,toHero)/dot(toHero,toHero);
   if(along<.95){
     float offset=length((world-cameraPosition)-toHero*along);
     if(offset<.9)discard;
     if(offset<1.64 && fract(dot(gl_FragCoord.xy,vec2(.73,.32)))>smoothstep(.9,1.64,offset))discard;
   }
   if(dist<1.05)discard;
 }
 #endif
 float emissive=0.;
 vec3 n=normalize(norm);
 float lit=max(0.,dot(n,normalize(vec3(-.68,.65,-.34))));
 vec3 c=rgb*(vec3(.72,.76,.94)+.19*n.y+vec3(.55,.32,.10)*lit)+lit*vec3(.13,.06,.015);
 #ifdef ICELEAD
 gl_FragColor=vec4(waterline.rgb*mix(vec3(1.),vec3(.56,.7,1.),blueHour),waterline.a*(1.-smoothstep(45.,109.,dist)));
 return;
 #endif
 #ifdef FLOE
 vec3 eye=normalize(cameraPosition-world);
 float light=dot(n,normalize(vec3(-.74,.67,.26)));
 float snow=smoothstep(.53,.87,rgb.r);
 float wash=1.-smoothstep(.025,.24,abs(world.y));
 c=rgb*(.79+.26*max(0.,light)+.08*n.y);
 c=mix(c,vec3(.38,.89,.99),wash*.74);
 c=mix(c,rgb*(.915+.087*light),snow);
 // Fractures stop short of the far rim. Anchor their branches to the
 // sheet, so that a fragment carries its part of the crack with it.
 #ifdef FLOEBOW
 vec2 uv=local.xz-vec2(2.82,.24);
 float v=uv.y;
 float u=uv.x+.52*v-.71*max(0.,v-.84)+.64*max(0.,v-1.41);
 float side=abs(uv.x+.44+(v-.84)*1.47)+max(0.,.84-v)+max(0.,v-1.48);
 float seam=min(abs(u),side);
 float cut=(1.-smoothstep(.005,.032+.5*fwidth(seam),seam))*(1.-smoothstep(.42,2.74,v));
 c=mix(c,vec3(.19,.47,.66),cut*.81*snow);
 #endif
 #ifdef FLOEBACK
 float t=local.x-1.21;
 float crack=abs(local.z+3.79+.39*t-.8*max(0.,t-1.04));
 c=mix(c,vec3(.38,.66,.84),.58*(1.-smoothstep(.0,.06,crack))*(1.-smoothstep(.11,1.14,abs(t-.7)))*snow);
 #endif
 float shine=pow(max(0.,dot(reflect(-eye,n),normalize(vec3(-.46,.68,.54)))),20.);
 c+=vec3(.27,.34,.39)*shine*(1.-snow);
 #ifdef FLOEPOND
 if(local.y>.68 && n.y>.86){
   float pond=1.-smoothstep(.1,.32,rgb.r);
   vec3 bank=c;
   float sky=pow(1.-clamp(dot(eye,n),0.,1.),3.);
   c=mix(vec3(.032,.59,.79),vec3(.63,.95,1.),.16+.69*sky);
   float line=local.z+.087*local.x;
   float glint=1.-smoothstep(.013,.045+fwidth(line)*.44,abs(line+.36));
   float streak=1.-smoothstep(.021,.04+fwidth(line)*.43,abs(line+.65));
   c+=glint*vec3(.52,.41,.39)*(1.-smoothstep(.23,.78,abs(local.x+3.44)));
   c+=streak*vec3(.31,.35,.36)*(1.-smoothstep(.11,.46,abs(local.x+3.81)));
   c=mix(bank,c,pond);
 }
 #endif
 #endif
 #ifdef ICICLE
 vec3 eye=normalize(cameraPosition-world);
 float edge=pow(1.-max(0.,dot(n,eye)),3.);
 float shine=pow(max(0.,dot(reflect(-eye,n),normalize(vec3(-.62,.32,.72)))),14.);
 float v=local.y;
 c=rgb*(.93+.5*max(0.,dot(n,normalize(vec3(-.66,.51,.55)))));
 c=mix(c,vec3(.88,.99,1.),.72*edge+.41*smoothstep(.08,.26,v));
 // A narrow, intermittent reflection along the raised flute.
 float line=abs(local.x-.31*v-.201);
 float stripe=(1.-smoothstep(.0,.023+fwidth(line)*.55,line))*smoothstep(-.47,-.28,v)
   *(1.-smoothstep(.06,.15,v))*smoothstep(.055,.19,abs(local.z));
 c+=vec3(.51,.42,.33)*(shine+.6*stripe);
 c+=vec3(.1,.14,.15)*smoothstep(-.09,.26,reflect(-eye,n).y);
 c=mix(c,vec3(.82,1.,1.),.56*(1.-smoothstep(-.74,-.52,v)));
 #endif
 #ifdef ICELEDGE
 c=rgb*(.76+.26*n.y+.23*lit);
 #endif
 #if defined(WORNROOF) || defined(WORNPANEL)
 // Expose timber only in the cells that released a pantile. The
 // four-sided substrate stays in place, including the raised corners.
 if(n.y>0. && local.z>abs(local.x) && abs(local.x)<.48){
   float col=floor(local.x/.03+16.);
   float x=abs(local.x);
   float rim=.5+.00375*min(1.,x/.2575)+.05625*max(0.,(x-.2575)/.3025);
   float row=(rim-local.z)/.038;
   float seed=floor(width+.5);
   float group=floor((col+seed)/3.);
   float loss=mod(group*group*7.+group*13.+seed*3.+col*5.,31.);
   if(row<2. && loss<(row<1.?18.:9.)){
     vec3 board=vec3(.445,.232,.145)*(.84+.22*hash(vec2(col,floor(row))));
     board*=.64+.36*smoothstep(.0,.12,fract(row));
     c=mix(c,board,1.-smoothstep(40.,86.,dist));
   }
 }
 #endif
 #ifdef MESA
 float layer=world.y+.12*world.x+.26*sin(world.z*.63);
 float band=fract(layer*.29);
 float strata=hash(vec2(floor(layer*1.4),1.));
 c*=.77+.26*strata+.16*smoothstep(.64,.7,band);
 c+=vec3(.22,.14,.08)*(smoothstep(.79,.81,band)-smoothstep(.88,.92,band));
 if(age==3. && n.y>.36) c=vec3(.91,.97,1.);
 #endif
 #if defined(CLIFF) || defined(ROCK)
 if(warp>.001){
   float lateral=dot(world.xz,vec2(.87,.63));
   float strata=world.y+.27*sin(lateral*.84)+.096*sin(lateral*2.2+world.y);
   float fault=lateral*.47+sin(strata*.41+lateral*.13)*.72;
   float slab=hash(vec2(floor(fault),floor(strata*.38)));
   float strataID=floor(strata*2.7+slab);
   float value=hash(vec2(strataID,floor(fault*.54)));
   float detail=1.-smoothstep(.05,.22,fwidth(strata));
   float chips=mix(.5,hash(vec2(floor(lateral*3.3),floor(strata*13.))),detail);
   float vein=smoothstep(.904,.974,fract(strata*2.7+slab))*smoothstep(.55,.92,value);
   c*=mix(1.,.15+.47*value+.27*chips+.65*slab,warp);
   c+=vec3(.38,.49,.69)*vein*warp;
   emissive=vein*chips*warp*detail;
 }
 #endif
 #if defined(TREE) || defined(MAPLE) || defined(STONE)
 if(warp>.001){
   vec2 uv=(local.xy+local.z*vec2(.57,.91))*8.;
   float facets=mix(hash(floor(uv)),.5,smoothstep(.42,1.53,length(fwidth(uv))));
   c*=1.+warp*(facets-.48)*1.39;
   emissive=warp*smoothstep(.92,1.,facets)*lit;
 }
 #endif
 #if defined(TOWER) || defined(SHATTERED)
 if(abs(n.y)<.2){
  float x=abs(n.x)>.5?local.z:local.x;
  float y=local.y+width*.5;
  float id=fract(width*.219);
  vec2 uv=vec2(x/(1.16+id),y/2.75);
  vec2 f=fract(uv);
  float on=hash(floor(uv)+floor(width));
  float windowX=step(.105,f.x)*step(f.x,.905);
  float windowY=step(.17,f.y)*step(f.y,.86);
  if(id>.65){windowX=step(.056,f.x);windowY=step(.08,f.y);}
  vec3 glass=mix(c*.52,c*1.22+vec3(.07,.04,.0),on*.6+lit*.34+smoothstep(.0,45.,y)*.25);
  if(on>.843)glass=mix(glass,vec3(1.,.80,.43),.56+lit*.15);
  if(age==1.){
    windowX=step(.24,f.x)*step(f.x,.78);
    windowY=step(.18,f.y)*step(f.y,.82);
    glass=on>.68?vec3(1.,.65,.28):vec3(.18,.16,.2);
    if(abs(f.x-.5)<.03||abs(f.y-.58)<.034)glass*=.36;
  }
  #ifdef SHATTERED
  // Keep the original window grid around dark, jagged openings.
  vec2 pane=(f-vec2(.5,.51))*vec2(1.25,1.54);
  float rim=max(abs(pane.x),abs(pane.y))+.23*hash(floor(uv*9.));
  if(on<.94){
    glass=mix(vec3(.032,.05,.09)+.09*on,vec3(.57,.84,.96),smoothstep(.97,1.13,rim));
    on=0.;
  }
  #endif
  if(y<3.5)glass*=.7;
  c=mix(c,glass,windowX*windowY);
  emissive=windowX*windowY*step(.907,on)*.62;
  c*=.74+.26*smoothstep(0.,11.,y);
 }
 #endif
 #ifdef LAVA
 c=crust(world.xz,clock,emissive);
 #endif
 #ifdef SAILCLOTH
 float seam=abs(local.y/width);
 c*=1.06-.26*smoothstep(.28,.5,seam);
 c=mix(c,vec3(1.,.65,.23),.6*smoothstep(.45,.49,seam));
 #endif
 #ifdef STACK
 float h=local.y/width+.5;
 if(h>.62 && fract(h*8.)>.56)c=vec3(.98,.85,.71);
 #endif
 #ifdef GLACIER
 // Large facets and one pale band of compressed ice close to the foot.
 float h=icePoint.y;
 float sunward=dot(n,normalize(vec3(-.72,.74,.25)));
 float shine=clamp(.39+.73*sunward,0.,1.);
 vec3 deep=vec3(.027,.175,.427);
 vec3 wall=mix(deep,rgb,shine);
 wall=mix(wall,vec3(.44,.92,.99),.38*shine+.36*h);
 c=wall*(.67+.48*smoothstep(-.04,.55,h));
 float shelf=h-.12*icePoint.x+.052*icePoint.z+.09*abs(icePoint.x-.15);
 c+=vec3(.045,.088,.065)*step(.18,shelf)*step(shelf,.223);
 c+=vec3(.034,.062,.055)*step(.255,shelf)*step(shelf,.268);
 vec3 snow=mix(vec3(.46,.73,.91),vec3(1.,1.,1.),shine);
 if(snowFace.y<.078)c=mix(c,snow,.46);
 if(snowFace.x>.5 || snowFace.y<.031) c=snow;
 // Cold reflected light at the foot of grounded ice.
 #if defined(ICEBERG) || defined(ICEBASE)
 c=mix(c,vec3(.51,.87,.94),.78*(1.-smoothstep(.0,.42,abs(world.y))));
 #endif
 if(snowFace.x<-.5) c=mix(vec3(.12,.42,.72),vec3(.66,.96,1.),shine);
 #ifndef ICEBERG
 if(snowFace.x>-.5){
   float split=(${iceCuts[1]})*width;
   float lower=(${iceCuts[0]})*width;
   // Short angular branches follow the two breaks through the blue ice.
   float u=local.x+.61*local.z;
   float v=local.z-.38*local.x;
   float bend=1.6*abs(fract(.137*u+.074*v)-.5)-.4;
   float notch=.84*abs(fract(.34*v-.21*u)-.5)-.21;
   float a=split+bend+notch, b=lower+.67*notch-.82*bend;
   float seam=abs(a)<abs(b)?a:b;
   float spur=abs(u+.36*split-.52*abs(split-.9));
   float w=.055+.08*abs(fract(.18*v)-.5);
   float edge=min(.14,fwidth(seam)*.54);
   float line=1.-smoothstep(.0,w+edge,abs(seam));
   float fork=(1.-smoothstep(.0,.082+edge,spur))*(1.-smoothstep(.35,2.65,abs(split)));
   c=mix(c,deep,max(line*.92,fork*.76));
   c=mix(c,vec3(.89,1.,1.),.84*(1.-smoothstep(.0,.048+edge,abs(seam-w))));
 }
 #endif
 #endif
 #if defined(VOLCANO) || defined(RIM) || defined(FLANK)
 float h=local.y/width+.5;
 float angle=atan(local.x,local.z);
 float fault=angle*9.+.7*sin(5.*angle+h*4.);
 c*=.9+.14*sin(fault)+.11*sin(fault*4.+h*8.);
 c+=vec3(.25,.08,.02)*smoothstep(.64,1.,h);
 float vein=abs(sin(angle*7.+sin(h*12.+angle)*.28));
 float hot=max(smoothstep(.91,.96,h),smoothstep(.26,.91,h)*(1.-smoothstep(.03,.21,vein)));
 c+=hot*vec3(1.,.31+.12*sin(h*33.+clock*2.),.02);
 emissive=hot;
 #if defined(RIM) || defined(FLANK)
 if(exposed>.5){
   float heat=smoothstep(1.53,2.16,exposed)*smoothstep(.16,.42,h);
   c=mix(c*vec3(1.13,.82,.76),vec3(1.65,.38,.035),heat);
   c+=vec3(.23,.063,.016)*smoothstep(1.16,1.59,exposed);
   emissive=heat;
 }
 #endif
 #endif
 #ifdef DARK
 c=rgb;
 #endif
 #ifdef GROUND
 c=rgb+lit*.021;
 if(dist<36. && width>.18){
   vec2 cellID=floor(world.xz*vec2(4.1,2.8));
   float detail=hash(mod(cellID,257.));
   float grain=hash(mod(floor(world.xz*vec2(.91,.79)),317.));
   float nearGround=smoothstep(.06,.44,flow)*(1.-smoothstep(19.,36.,dist));
   c*=1.+(detail*.57+grain*.43-.5)*.68*nearGround;
   vec2 joint=abs(fract(world.xz/5.)-.5);
   if(rgb.b>rgb.r && rgb.b>rgb.g) c*=1.-.27*nearGround*(1.-smoothstep(.002,.011,min(joint.x,joint.y)));
   float glint=smoothstep(.928,1.,detail)*nearGround*grain;
   c+=vec3(.21,.24,.26)*glint;
   emissive=.55*glint;
   float fleck=mix(hash(mod(floor(world.xz*vec2(12.3,8.7)),211.)),.5,
     smoothstep(.063,.25,length(fwidth(world.xz))));
   float patchLight=smoothstep(-.6,.73,sin(.68*world.x+.33*world.z)+.73*sin(.26*world.z-.27*world.x));
   float spark=smoothstep(.94,.994,fleck)*smoothstep(.58,.91,grain)*nearGround*patchLight;
   c*=1.+(patchLight-.57)*warp*nearGround*.35;
   c*=1.+(fleck-.5)*warp*nearGround*.82;
   c+=vec3(.55,.76,.84)*spark*warp;
   emissive+=spark*warp;
 }
 if(width<.027 && rgb.g>.67){
   vec2 marks=abs(fract(world.xz/8.)-.5);
   emissive=.22+.72*(1.-smoothstep(.015,.075,min(marks.x,marks.y)));
 }
 if(rgb.g>rgb.r && rgb.g>rgb.b){
   float lawn=hash(floor(world.xz/vec2(1.2,.59)));
   c*=.92+.13*lawn;
 }
 #endif
 #ifdef ICESPLINTER
 c=rgb*(.84+.26*n.y+.19*lit);
 c+=.43*pow(max(0.,dot(reflect(normalize(world-cameraPosition),n),normalize(vec3(-.6,.59,.47)))),8.);
 #endif
 #ifdef SHARD
 // Alternating sky and street reflections as the broken panes tumble.
 float gleam=pow(max(0.,dot(reflect(normalize(world-cameraPosition),n),normalize(vec3(-.7,.7,-.3)))),10.);
 c=rgb*(.42+.55*abs(n.y))+vec3(.94,.98,1.)*gleam;
 emissive=.32+.68*gleam;
 #endif
 #if defined(BASALT) || defined(SPLITBASALT)
 // A thin hot vein branches down from a newly exposed joint.
 float edge=abs(local.y/width);
 float face=atan(local.x,local.z);
 c*=1.-.55*fracture;
 c+=vec3(.085,.049,.074)*smoothstep(.88,.98,cos(face*6.));
 #ifdef SPLITBASALT
 float seam=(.5-edge)*width;
 float shift=abs(fract(local.y*.81+width)-.5);
 float branch=abs(sin(1.5*face+width+.78*shift));
 float crack=(1.-smoothstep(.02,.12,branch))*(1.-smoothstep(.18,1.6,seam));
 float heat=max(smoothstep(.09,.57,fracture),max(crack,1.-smoothstep(.04,.22,seam)));
 c+=vec3(.41,.066,.014)*max(0.,1.-1.24*seam);
 c=mix(c,vec3(1.55,.32+.47*smoothstep(.42,1.26,fracture),.055),heat);
 emissive=heat;
 #endif
 #endif
 #ifdef BRINE
 c=rgb*(.94+.1*n.y+.11*n.x);
 #endif
 #if defined(PUMICESLAB) || defined(PUMICESHARD)
 float wet=1.-smoothstep(.06,.24,local.y/width);
 c=mix(c,c*vec3(.42,.51,.67)+vec3(.025,.09,.14),wet);
 #endif
 #ifdef CRYSTAL
 vec3 view=normalize(cameraPosition-world);
 vec3 ray=reflect(-view,n);
 float face=clamp(.28+.4*lit+.31*n.y+.21*n.z,0.,1.);
 float rim=pow(1.-abs(dot(view,n)),3.);
 vec3 deep=rgb*vec3(.18,.43,.54)+vec3(.033,.031,.114);
 c=mix(deep,rgb,face+.21*prism.y);
 // A thin growth band just inside the table and the reflection of
 // the opposite face. Both remain aligned when the blade separates.
 float split=prism.y+.29*prism.x-.28*prism.z;
 float band=prism.y-.16*prism.x+.07*prism.z;
 float inner=smoothstep(.38,.39,split);
 float bevel=1.-smoothstep(.002,.007+fwidth(band)*.56,abs(band-.623));
 bevel*=smoothstep(-.23,.25,prism.x+.34*prism.z);
 c*=.82+.21*inner;
 c+=vec3(.035,.13,.115)*inner;
 c+=vec3(.27,.28,.14)*bevel*(1.-smoothstep(14.,48.,dist));
 float needle=abs(prism.x+.19*prism.z+.21-.13*prism.y);
 float glint=(1.-smoothstep(.001,.017,needle))*smoothstep(.2,.66,band);
 c+=vec3(.35,.45,.32)*glint*smoothstep(.06,.34,prism.z);
 c=mix(c,vec3(.78,1.,.83),smoothstep(.63,.89,prism.y)*(.19+.61*face));
 c+=vec3(.22,.32,.28)*rim;
 c+=vec3(.44,.49,.32)*pow(max(0.,dot(ray,normalize(vec3(-.47,.66,.41)))),19.);
 c+=vec3(.35,.068,.003)*(1.-smoothstep(-.77,-.11,ray.y));
 c=mix(vec3(.14,.094,.16),c,smoothstep(.015,.31,prism.y));
 if(prism.w>.5){
   float edge=smoothstep(.32,.46,max(abs(prism.x),abs(prism.z)));
   c=mix(rgb,vec3(.91,1.,.79),.22+.45*lit+.29*edge);
   if(prism.x-.67*prism.z>.17)c+=vec3(.21,.14,.18);
 }
 emissive=.12+.28*rim+.15*prism.w;
 #endif
 #ifdef CRYSTALFLECK
 c=rgb*(.81+.67*lit)+.16;
 emissive=.4;
 #endif
 #ifdef SULFURFACET
 // Honey-coloured bases, sulphur yellow shoulders and pale, flat facets.
 float height=local.y/max(.001,width);
 #ifdef SULFURTIP
 height+=.215;
 #elif defined(SULFURROOT)
 height-=.12;
 #endif
 float lightFace=clamp(.32+.67*lit+.23*n.y+.19*n.z,0.,1.);
 vec3 gold=mix(rgb*vec3(.74,.59,.33),rgb,lightFace);
 c=mix(gold*vec3(.89,.68,.51),gold,smoothstep(-.29,.11,height));
 c=mix(c,vec3(.979,1.,.67),smoothstep(.1,.48,height)*(.29+.65*lightFace));
 float gleam=pow(max(0.,dot(reflect(normalize(world-cameraPosition),n),normalize(vec3(-.6,.8,.24)))),24.);
 c+=vec3(.16,.22,.39)*gleam;
 #if defined(SULFURROOT) || defined(SULFURTIP)
 if(abs(height-.12)<.0001) c=mix(c,vec3(1.,1.,.77),.83);
 #endif
 #endif
 #ifdef LAVAPLATE
 float split=abs(crustHeat.z-.46+.24*abs(crustHeat.w-.34));
 float fissure=(1.-smoothstep(.0,.054,split+.052*crustHeat.w))*(1.-smoothstep(.39,.69,crustHeat.w));
 float fire=max(smoothstep(.18,.78,crustHeat.x),fissure);
 float hot=max(.48*fissure,smoothstep(.51,1.,crustHeat.x));
 vec3 magma=mix(vec3(.94,.103,.018),vec3(1.42,.64,.09),hot);
 c=mix(c*crustHeat.y,magma,fire);
 emissive=fire*.93;
 #endif
 #ifdef FOUNTAINBANK
 float glow=smoothstep(.11,.75,fired.x);
 float rim=smoothstep(.54,.92,fired.y);
 c=c*(.68+.39*rim)+vec3(.69,.105,.016)*glow;
 c+=vec3(.42,.085,.01)*rim*smoothstep(.15,.28,fired.x);
 emissive=.68*glow;
 #endif
 #if defined(MELTBEAD) || defined(MELTRUN)
 float core=abs(dot(n,normalize(cameraPosition-world)));
 c=rgb*vec3(1.38,.98,.69)*(.82+.24*lit);
 c+=vec3(.23,.13,.047)*core;
 c.g*=.58+.52*core;
 #ifdef MELTRUN
 c.g*=.9+.1*sin(1.4*world.y-10.*clock);
 #endif
 emissive=.84;
 #endif
 #ifdef BUBBLEFILM
 float opening=rgb.r;
 float lip=tear-opening;
 if(opening>0. && lip<0.)discard;
 vec3 eye=normalize(cameraPosition-world);
 // A continuous reflection crosses the angular facets of the film.
 vec3 sheen=normalize(mix(n,normalize(filmNormal),.69));
 float roll=1.-abs(dot(eye,sheen));
 float rim=smoothstep(.27,1.,roll);
 float shine=max(0.,dot(sheen,normalize(eye+normalize(vec3(-.56,.84,.32)))));
 vec3 amber=mix(vec3(.97,.124,.009),vec3(.56,.033,.029),smoothstep(.15,.86,local.y));
 float band=1.-smoothstep(.02,.36,abs(reflect(-eye,sheen).y-.04));
 c=amber*(.83+.34*lit)*(1.-.43*band)+vec3(.42,.27,.045)*rim;
 c+=vec3(.56,.39,.063)*(1.-smoothstep(.03,.4,local.y));
 c+=vec3(.39,.14,.06)*pow(shine,6.)+vec3(.65,.74,.54)*smoothstep(.978,.99,shine);
 if(!gl_FrontFacing)c=vec3(.88,.19,.019)+vec3(.32,.32,.01)*local.y;
 float fire=opening>0.?1.-smoothstep(.015,.095,lip):0.;
 c+=vec3(.69,.67,.14)*fire;
 emissive=.28+.38*rim+.31*fire;
 #endif
 #ifdef BUBBLEPOOL
 float r=length(local.xz);
 float ring=1.-smoothstep(.04,.29,abs(r-3.43*sqrt(rgb.r)));
 float edge=smoothstep(2.17,3.72,r+.2*sin(local.z*2.1+local.x)*cos(local.x*2.6));
 c=mix(vec3(1.26,.43,.039),vec3(.38,.039,.035),edge)+vec3(.1,.08,.01)*lit;
 c+=vec3(.42,.44,.072)*ring*(1.-rgb.r);
 if(rgb.g>0.)c+=vec3(.31,.26,.064)*(1.-smoothstep(.015,.17,abs(r-3.*rgb.g)));
 emissive=.82-.51*edge;
 #endif
 #ifdef MELTPOOL
 float edge=smoothstep(1.1,2.64,length(local.xz*vec2(1.21,.86)));
 c=mix(vec3(1.37,.63,.068),vec3(.76,.07,.025),edge)+.13*lit;
 emissive=.94-.5*edge;
 #endif
 #ifdef CRATERWALL
 // The cut exposes a hot layer below two folded beds of pale ash.
 float layer=bedding.x;
 float hot=(1.-smoothstep(.008,.019+fwidth(layer)*.6,abs(layer-.27)))*(1.-smoothstep(.14,.47,bedding.y));
 vec3 bed=mix(vec3(.21,.117,.157),vec3(.53,.235,.19),step(.33,layer));
 bed=mix(bed,vec3(.32,.155,.177),step(.446,layer));
 bed=mix(bed,vec3(.74,.41,.259),step(.65,layer));
 bed=mix(bed,vec3(.43,.252,.245),step(.72,layer));
 bed=mix(bed,vec3(.79,.485,.326),step(.94,layer));
 c=bed*((.63+.14*n.x-.11*n.z)+.8*lit)*(.67+.33*smoothstep(-.05,.26,bedding.z));
 c+=hot*vec3(1.16,.33,.035);
 emissive=hot*.79;
 #endif
 #ifdef METEORIC
 // Broad planes of cool metal reflect the hot ground along their lower edges.
 vec3 ray=reflect(normalize(world-cameraPosition),n);
 float glint=pow(max(0.,dot(ray,normalize(vec3(-.42,.57,.71)))),12.);
 vec3 fire=vec3(.47,.104,.019)*(1.-smoothstep(-.65,.08,ray.y));
 vec3 sky=vec3(.23,.335,.51)*smoothstep(-.18,.92,ray.y);
 if(grainPoint.w>.5){
   // Interleaved nickel bands on the cut. Coordinates follow each piece
   // through flight, so the pattern stays continuous before separation.
   vec3 q=grainPoint.xyz;
   float a=dot(q,vec3(.36,.61,-.29)), b=dot(q,vec3(.83,-.12,.46));
   float h=.72*a-.93*b;
   float fine=1.-smoothstep(.024,.18,max(fwidth(a),fwidth(b)));
   float u=abs(fract(a*1.1)-.5), v=abs(fract(b*.79)-.5);
   float blade=abs(fract(h*.62)-.5);
   float bands=u<.043 && b>-.54 ? .16 :
     blade<.14 && a<4.95 ? (blade<.09 ? -.093 : .065) :
     v<.057 && h>1.8 ? .12 : u<.16 && h<2.4 ? -.067 : .018;
   float slab=.46+.053*sin(floor(a*1.1+.5)*4.)+fine*bands;
   c=vec3(.91,.96,1.)*(slab+.1*lit)+fire+.58*sky+.32*glint;
 }else{
   c=c*.57+sky*.58+fire*.65+vec3(.52,.68,.86)*glint;
   if(grainPoint.w<-.5)c*=.63;
 }
 #endif
 #ifdef DOME
 if(crust.w>2.){
   // Hot centre between two uneven cooling margins on the exposed face.
   float core=step(4.5,crust.w);
   float cut=crust.w-3.-2.*core;
   float ridge=abs(fract(.21*crust.x-.18*crust.y)-.5);
   float depth=abs(cut-.56+.43*ridge);
   float heat=1.-smoothstep(.055,.43+.12*core,depth);
   c=mix(c*.69,vec3(1.31,.115+.26*core+.25*heat,.032),heat);
   emissive=.87*heat;
 }else{
   float channel=min(abs(crust.x),crust.y);
   float depth=max(.0,crust.w);
   float flowLine=min(channel-.33-.71*depth,crust.z*5.-.58);
   // A short angular split branches off only one edge of a plate.
   float split=abs(crust.x-(6.1-abs(depth-.3)*16.))*.78;
   float taper=smoothstep(.15,.3,depth)*(1.-smoothstep(.32,.65,depth));
   flowLine=min(flowLine,split-.47*taper+max(0.,.23-depth)*8.);
   float hot=(1.-smoothstep(-.12,.16,flowLine))*smoothstep(.02,.18,depth);
   float pulse=.5+.5*sin(clock*2.16+world.x*.57+world.z*.43);
   c*=.79+.28*smoothstep(.0,.85,depth);
   c+=vec3(.47,.062,.009)*(1.-smoothstep(.0,1.93,flowLine))*.81*depth;
   c=mix(c,vec3(1.49,.19+.32*depth+.12*pulse,.026),hot);
   if(crust.w<-.6){
     float edge=1.-smoothstep(.024,.069,abs(crust.w+1.17));
     c+=vec3(.23,.046,.006)*edge;
   }
   emissive=.84*hot;
 }
 #endif
 #ifdef ARCHROCK
 float fissure=.67*seam.y-.039-seam.x;
 float core=smoothstep(-.022,.021,fissure);
 float glow=smoothstep(-.38,.04,fissure)*smoothstep(.01,.11,seam.y);
 c+=vec3(.48,.061,.002)*glow;
 c=mix(c,vec3(1.38,.16+1.48*seam.y,.027),core);
 emissive=core*.76;
 #endif
 #ifdef BOMBCRUST
 if(molten>0.){
   c=vec3(1.44,.12+.43*molten*molten,.027);
   emissive=molten;
 }
 #endif
 #ifdef LANTERNPANE
 if(rgb.r>.7){
   float phase=clock*4.6+floor(world.x*.25);
   float x=dot(local.xz,vec2(n.z,-n.x));
   float glow=1.-smoothstep(.025,.232,length(vec2(x,local.y+.027+.009*sin(phase))));
   c=mix(vec3(1.29,.357,.055),vec3(1.58,1.16,.531),glow);
   emissive=.86+.14*glow;
 }
 #endif
 #ifdef CAMPFLAME
 c=rgb*mix(vec3(1.14,1.39,.53),vec3(1.,.62,.33),smoothstep(.12,.9,local.y));
 c+=vec3(.15,.072,.009)*max(0.,n.y);
 emissive=.92;
 #endif
 #if defined(EMBER) || defined(CINDER) || defined(HOTSEAM)
 c=rgb*vec3(1.8,1.12,.63)+vec3(.32,.06,0.);
 emissive=1.;
 #endif
 #if defined(GLOW) || defined(HEADLAMP)
 c=rgb;
 emissive=1.;
 #endif
 #if defined(GROUND) || defined(LAVA)
 if(n.y>.5) c+=landingLight(world);
 #endif
 float fog=smoothstep(10.,237.,dist);
 float mist=warp*smoothstep(10.,83.,dist)*(1.-smoothstep(83.,165.,dist));
 fog+=mist*.38;
 c=mix(c,mix(haze,vec3(.29,.41,.59),blueHour),clamp(max(horizonFade,fog*.97+.16*smoothstep(0.,90.,dist)),0.,1.));
 #ifdef VENTSTEAM
 float opacity=.41*max(0.,dot(n,normalize(cameraPosition-world)));
 gl_FragColor=vec4(mix(c,vec3(.93,.98,1.),.77),opacity*(1.-smoothstep(72.,152.,dist)));
 #elif defined(SPLITBASALT)
 gl_FragColor=vec4(c,1.-emissive*(1.-smoothstep(44.,113.,dist)));
 #elif defined(WATERSHEET)
 vec2 patchUV=vec2(local.x+.16*local.z,local.y*.47-clock*2.4);
 vec4 chop=texture2D(waves,patchUV*.34);
 vec4 froth=texture2D(waves,patchUV*1.23+.17*chop.rg);
 float density=.50*chop.b+.29*froth.b+.21*froth.a;
 float lip=smoothstep(.59,1.1,local.y/width);
 float alpha=smoothstep(.11+.29*lip,.62+.11*lip,density);
 c=mix(c,vec3(.86,.98,1.),.68*smoothstep(.38,.65,density));
 gl_FragColor=vec4(c,alpha*(1.-smoothstep(78.,131.,dist)));
 #else
 gl_FragColor=vec4(c,1.-emissive*(1.-smoothstep(12.,67.,dist)));
 #endif
}`
// A trunk and three staggered crowns share one instance and material.
// Close each tier so a runner approaching from below sees no gaps.
function makeFir() {
  const points = [], tint = []
  function face(a, b, c, light) {
    points.push(...a, ...b, ...c)
    tint.push(light, light, light)
  }
  function ring(sides, radius, y, rotation) {
    return Array.from({ length: sides }, (_, i) => {
      const a = rotation + 2 * Math.PI * i / sides
      return [Math.cos(a) * radius, y, Math.sin(a) * radius]
    })
  }
  const roots = ring(3, .052, -.08, 0), trunk = ring(3, .031, .39, 0)
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3
    face(roots[i], trunk[i], roots[j], 0)
    face(roots[j], trunk[i], trunk[j], 0)
  }
  for (let k = 0; k < 3; k++) {
    const rim = ring(k === 2 ? 4 : 5, .54 - .104 * k, .195 + .19 * k, k * .61)
    for (let i = 0; i < rim.length; i++) rim[i][1] += .037 * Math.sin(i * 3 + k * 4)
    const tip = [.06 - .055 * k, .62 + .19 * k, .038 * k]
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i], b = rim[(i + 1) % rim.length]
      face(a, tip, b, .73 + .2 * k)
      if (i > 0 && i < rim.length - 1) face(rim[0], a, b, .65 + .08 * k)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('foliage', new T.Float32BufferAttribute(tint, 1))
  g.computeVertexNormals()
  return g
}
// The corners lift away from the lintel. Keep the underside closed for
// the view from street level.
// A shallow, tapered arch with a visible clay lip when it turns edge-on.
function makePantile() {
  const points = []
  function strip(a,b,c,d) { points.push(...a,...b,...c,...a,...c,...d) }
  const at = (t,z,inside) => [t*(.5+.06*z), .48-.73*t*t-.23*inside,z]
  for (let i=0; i<4; i++) {
    const a=i*.5-1, b=a+.5
    const A=at(a,.5,0), B=at(b,.5,0), C=at(b,-.5,0), D=at(a,-.5,0)
    const E=at(a,.5,1), F=at(b,.5,1), G=at(b,-.5,1), H=at(a,-.5,1)
    strip(A,B,C,D)
    strip(H,G,F,E)
    strip(E,F,B,A)
    strip(D,C,G,H)
    if (!i) strip(A,D,H,E)
    if (i===3) strip(B,F,G,C)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.computeVertexNormals()
  return g
}

// Keep each open steel structure in a single instance as it tumbles.
function steelwork(truss) {
  const points = []
  function bar(x,y,w,h,angle=0) {
    const box = new T.BoxGeometry(w,h,1).toNonIndexed().rotateZ(angle).translate(x,y,0)
    points.push(...box.attributes.position.array)
  }
  for (const s of [-1,1]) {
    bar(0,s*.46,1,.08)
    bar(s*.47,0,truss ? .023 : .06,.9)
  }
  if (truss) {
    for (let j=0; j<6; j++) bar((j-2.5)/6,0,.023,.94,(j%2 ? 1 : -1)*Math.atan(1/5.52))
  } else {
    bar(0,0,.045,.88)
    bar(0,.08,.94,.045)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.computeVertexNormals()
  return g
}

function masonry() {
  const points = []
  for (let row=0; row<3; row++) for (let j=0; j<3-row; j++) {
    const brick = new T.BoxGeometry(.32,.31,1).toNonIndexed()
    brick.translate((j-1+row*.5)/3,(row-1)/3,0)
    points.push(...brick.attributes.position.array)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.computeVertexNormals()
  return g
}

function foldedSheet() {
  const points = []
  // Shallow corrugations run into a buckled, torn leading edge.
  const at = (i,j) => [i/10-.5,(i%2)*.1+[0,.05,.44,.3][j],j/3-.5+(j===3 ? .025*(i%3) : 0)]
  for (let i=0; i<10; i++) for (let j=0; j<3; j++) {
    const a=at(i,j), b=at(i+1,j), c=at(i+1,j+1), d=at(i,j+1)
    points.push(...a,...d,...b,...b,...d,...c, ...b,...d,...a,...c,...d,...b)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.computeVertexNormals()
  return g
}
// A tufted crown, kept in a single instance so all lobes bend from one root.
function makeShrub() {
  const points = []
  for (const [x,y,z,r] of [[0,.15,-.08,.44],[-.28,0,.09,.31],[.26,-.03,.12,.36]]) {
    const lobe = new T.IcosahedronGeometry(r).scale(.83,1,1).translate(x,y,z)
    points.push(...lobe.attributes.position.array)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.computeVertexNormals()
  return g
}
// One faceted bough with five-lobed leaf sprays. Keep the whole silhouette
// instanced so the sprays lean and fall with their branch.
function mapleBough() {
  const points = [...new T.IcosahedronGeometry(.51).attributes.position.array]
  const outline = [[0,.04], [.22,.27], [.59,.31], [.29,.48], [.49,.83], [.16,.71],
    [0,1.18], [-.16,.71], [-.49,.83], [-.29,.48], [-.59,.31], [-.22,.27]]
  for (let k = 0; k < 5; k++) {
    const angle = k * 2.4, s = Math.sin(angle), c = Math.cos(angle)
    const tilt = k % 2 ? .43 : -.36
    const point = ([x,y], fold = 0) => {
      const r = .39 + .17 * y + fold
      return [r * s + .38 * x * c, (y - .41) * tilt, r * c - .38 * x * s]
    }
    const center = point([0,.51],.06)
    for (let i = 0; i < outline.length; i++)
      points.push(...center, ...point(outline[i]), ...point(outline[(i + 1) % outline.length]))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points,3))
  g.computeVertexNormals()
  return g
}
const primitive = {
  ...giantGeometry,
  shrub: makeShrub(),
  reed: new T.CylinderGeometry(.09, .42, 1, 5),
  ...plantGeometry,
  ...volcanicGeometry, bombCrust, ...sulfurGeometry, ...hydroGeometry, ...archGeometry, ...domeGeometry, ...pumiceGeometry,
  ...basaltGeometry, ...rimGeometry, ...crystalGeometry, ...ironGeometry, ...plateGeometry, ...fountainGeometry, bubbleFilm, bubblePool, meltBead, meltRun, meltPool,
  ...iceGeometry, ...icicleGeometry, ...floeGeometry, floeFlakes, floeShard, iceLead,
  ...animalGeometry, ...campGeometry, ...coachGeometry, ...oxGeometry, ...motorGeometry, steeringRim, ...wagonGeometry, ...tankGeometry, ...boilerGeometry, ...barrelGeometry, ...pileGeometry, ...stallGeometry, ...gateGeometry, ...lanternGeometry, ...storeGeometry,
  ...personGeometry, headlamp:personGeometry.band,
  cinder: new T.IcosahedronGeometry(.62),
  sash: steelwork(false),
  truss: steelwork(true),
  sheet: foldedSheet(),
  masonry: masonry(),
  flue: new T.CylinderGeometry(.47,.5,1,10),
  blade: new T.CylinderGeometry(.012, .063, 1, 4).translate(0, .5, 0),
  stack: new T.CylinderGeometry(.42, .62, 1, 10),
  eave: makeEave(),
  wornRoof: makeEave(),
  wornPanel: roofPanel.clone().translate(0,0,.32),
  roofPanel,
  pantile: makePantile(),
  volcano: new T.CylinderGeometry(.14, .68, 1, 11),
  smoke: new T.IcosahedronGeometry(.57),
  ventSteam: new T.IcosahedronGeometry(.62,1),
  ventFoam: new T.IcosahedronGeometry(.58),
  ...wingGeometry,
  ...reptileGeometry,
  ...sandstone, ...cactusPieces, cactus, mesa, shipHull, sailCloth,
  sandShadow: new T.PlaneGeometry().rotateX(-Math.PI / 2),
  fir: makeFir(),
  maple: mapleBough(),
  iceSplinter: new T.OctahedronGeometry(.63),
  shard: new T.CylinderGeometry(.58, .61, 1, 3),
  box: new T.BoxGeometry(),
  tree: new T.DodecahedronGeometry(0.575, 0),
  stone: new T.IcosahedronGeometry(0.58, 0),
  peak: new T.CylinderGeometry(0.12, 0.63, 1, 7),
  rock: new T.CylinderGeometry(0.41, 0.61, 1, 8),
}
const materials = {}

// Many models differ only in geometry. Don't make Three compile a distinct
// program for a model name that neither shader tests.
const shaderFlags = new Set(Array.from((vertexShader + fragmentShader)
  .matchAll(/(?:#ifn?def\s+|defined\()([A-Z0-9_]+)/g), match => match[1]))
function materialFor(type) {
  if (materials[type]) return materials[type]
  const foliage = plantGeometry[type]?.attributes.foliage
  const material = new T.ShaderMaterial({
    uniforms: type==='waterSheet' ? { ...env, waves:{ value:waveTexture() } } : env,
    vertexShader,
    fragmentShader,
    defines: {
      [storeGeometry[type] ? 'GRANARY' : rimGeometry[type] ? 'CRATERWALL' : crystalGeometry[type]?.attributes.crystalPoint ? 'CRYSTAL' : plateGeometry[type] ? 'LAVAPLATE' : fountainGeometry[type] ? 'FOUNTAINBANK' : ironGeometry[type] ? 'METEORIC' : archGeometry[type] ? 'ARCHROCK' : domeGeometry[type] ? 'DOME' : type.toUpperCase()]: 1,
      ...((animalGeometry[type]?.attributes.pelt || campGeometry[type] || coachGeometry[type] || oxGeometry[type] || motorGeometry[type] || wagonGeometry[type]?.attributes.pelt || tankGeometry[type]?.attributes.pelt || boilerGeometry[type] || barrelGeometry[type] || pileGeometry[type] || stallGeometry[type] || gateGeometry[type] || lanternGeometry[type] || storeGeometry[type]) && { ANIMALPELT: 1 }),
      ...(foliage && { PLANT: 1 }),
      ...(giantGeometry[type] && { GIANTHULL: 1 }),
      ...((floeGeometry[type] || type==='floeFlakes' || type==='floeShard') && { FLOE: 1, MINERAL: 1 }),
      ...(iceGeometry[type] && { GLACIER: 1 }),
      ...((icicleGeometry[type] || hydroGeometry[type] || pumiceGeometry[type] || type==='domeIntact') && { MINERAL: 1 }),
      ...(sulfurGeometry[type] && { SULFURFACET: 1 }),
      ...(sandstone[type] && { MESA: 1 }),
    },
    side: type === 'bubbleFilm' || type === 'sailCloth' || type === 'maple' || wingGeometry[type] || reptileGeometry[type] || foliage ? T.DoubleSide : T.FrontSide,
    ...((type === 'iceLead' || type === 'sandShadow' || type === 'ventSteam' || type === 'waterSheet') && {
      transparent: true, depthWrite: false,
      forceSinglePass: true,
      blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    }),
  })
  for (const flag in material.defines)
    if (!shaderFlags.has(flag)) delete material.defines[flag]
  return materials[type] = material
}

const modelNames = (...groups) => groups.flatMap(group => Object.keys(group))
const eraModels = [
  [],
  [...modelNames(pileGeometry, barrelGeometry, tankGeometry, boilerGeometry, motorGeometry, wagonGeometry, coachGeometry),
    'stack', 'smoke', 'masonry', 'headlamp', 'envelope', 'hoop'],
  [...modelNames(storeGeometry, gateGeometry, stallGeometry, lanternGeometry, oxGeometry, animalGeometry),
    'roofPanel', 'wornPanel', 'wornRoof', 'sailCloth', 'marketLamp', 'marketHem', 'lanternPane'],
  [...modelNames(iceGeometry, floeGeometry, campGeometry, icicleGeometry, animalGeometry),
    'iceLead', 'iceSplinter', 'sandShadow', 'campFlame', 'iceBase', 'iceberg'],
  modelNames(plantGeometry, wingGeometry, reptileGeometry, animalGeometry, giantGeometry),
  [...modelNames(volcanicGeometry, hydroGeometry, archGeometry, domeGeometry, sulfurGeometry, pumiceGeometry),
    'bombCrust', 'ventFoam', 'ventSteam', 'volcano', 'lava', 'smoke', 'waterSheet'],
  [...modelNames(basaltGeometry, rimGeometry, crystalGeometry, plateGeometry, ironGeometry, fountainGeometry),
    'bubbleFilm', 'bubblePool', 'meltRun', 'meltBead', 'meltPool'],
]

// Compile one upcoming material at a time, using the same instance-color
// variant as Batches without inserting geometry into the visible scene.
export function* prepareMaterials(age, renderer, camera, scene, target) {
  for (const type of eraModels[age] ?? []) {
    if (materials[type]) continue
    const mesh = new T.InstancedMesh(primitive[type] || primitive.box, materialFor(type), 1)
    mesh.setColorAt(0, color)
    // The cut uses the linear speed pass, then the first slow steps draw
    // directly to the canvas. Three keeps separate programs for each.
    const previous = renderer.getRenderTarget()
    try {
      if (target) {
        renderer.setRenderTarget(target)
        renderer.compile(mesh, camera, scene)
        renderer.setRenderTarget(previous)
        yield
      }
      renderer.compile(mesh, camera, scene)
    } finally {
      if (renderer.getRenderTarget() !== previous) renderer.setRenderTarget(previous)
      mesh.dispose()
    }
    yield
  }
}

const m = new T.Matrix4(),
  e = new T.Euler(),
  q = new T.Quaternion(),
  v = new T.Vector3(),
  s = new T.Vector3(),
  color = new T.Color()
// Reuse one GPU buffer per kind; rebuild static transforms only when a region changes.
export class Batches {
  constructor(scene) {
    this.scene = scene
    this.types = {}
    this.changed = new Set()
    this.band = 0
    this.opacity = 1
  }
  // Leaves and loose stones can occupy the same mesh. Accumulate all
  // touched ranges before notifying the renderer, once per buffer.
  updateSlot(mesh, slot, matrix, rebuilt) {
    mesh.setMatrixAt(slot, matrix)
    if (rebuilt) return
    const buffer = mesh.instanceMatrix
    if (!this.changed.has(buffer)) {
      buffer.clearUpdateRanges()
      this.changed.add(buffer)
    }
    buffer.addUpdateRange(slot * 16, 16)
  }
  flushChanges() {
    for (const buffer of this.changed) buffer.needsUpdate = true
    this.changed.clear()
  }
  reset() {
    for (const mesh of Object.values(this.types)) mesh.count = 0
  }
  put(batch, x, y, z, w, h, d, c, ry = 0, rx = 0, rz = 0) {
    let mesh = this.types[batch]
    if (!mesh || mesh.count === mesh.instanceMatrix.count) {
      // Keep mineral and cactus instances separate while sharing one shadow shader.
      const type = batch === 'sulfurShadow' || batch === 'crystalShadow' || batch === 'iceShade' ? 'sandShadow' : batch
      const size = mesh ? mesh.count * 2 : 128
      const material = materialFor(type)
      // Per-instance attributes belong to this batch, not the shared
      // primitive used by traffic, static scenery and other effects.
      const shape = (primitive[type] || primitive.box).clone()
      const bands = new T.InstancedBufferAttribute(new Float32Array(size * 2), 2)
      shape.setAttribute('instanceBand', bands)
      const now = new T.InstancedMesh(shape, material, size)
      now.count = 0
      now.frustumCulled = false
      if (mesh) {
        now.count = mesh.count
        now.instanceMatrix.array.set(mesh.instanceMatrix.array)
        now.setColorAt(0, color)
        now.instanceColor.array.set(mesh.instanceColor.array)
        bands.array.set(mesh.geometry.attributes.instanceBand.array)
        this.scene.remove(mesh)
        mesh.geometry.dispose()
        mesh.dispose()
      }
      this.scene.add(now)
      mesh = this.types[batch] = now
    }
    if (ry || rx || rz) m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s.set(w, h, d))
    else m.makeScale(w, h, d).setPosition(x, y, z)
    if (this.transform) m.premultiply(this.transform)
    color.setRGB((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)
    mesh.setMatrixAt(mesh.count, m)
    mesh.setColorAt(mesh.count, color)
    mesh.geometry.attributes.instanceBand.setXY(mesh.count, this.band, this.opacity)
    return mesh.count++
  }
  flush() {
    for (const mesh of Object.values(this.types)) {
      mesh.visible = !!mesh.count
      if (!mesh.visible) continue
      for (const [a, k] of [
        [mesh.instanceMatrix, 16],
        [mesh.instanceColor, 3],
        [mesh.geometry.attributes.instanceBand, 2],
      ]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, mesh.count * k)
        a.needsUpdate = true
      }
    }
  }
}
