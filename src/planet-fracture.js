import * as T from 'three'
import { random } from './rules.js'
import { smooth } from './motion.js'
import { geography, fieldNoise } from './planet-entry.js'
import { neutronFragment, polarField, polarMotion, fluxVertex, fluxFragment, polarVertex, polarFragment } from './pulsar.js'
import { stellarSurface, pairUniforms, pairFragment, streamVertex, streamFragment, ejectaVertex, ejectaFragment } from './binary-star.js'
import { ringSurface, ringFrame, beltVertex, beltFragment, debrisVertex, debrisFragment } from './ring-planet.js'
import { eclipseSurface, solarRadius } from './eclipse-planet.js'
import { iceSurface, iceContact, polarCurtains } from './ice-planet.js'
import { magmaSurface, fountainVertex, fountainFragment } from './magma-planet.js'

const V = T.Vector3
// Intersect Voronoi half-spaces on each seed's tangent plane, then lift
// the result back to the unit sphere. Both halves of a fault share the
// same displaced samples, even though they will rotate independently.
export function crustGeometry() {
  const rng = random(888,13)
  const seeds = Array.from({length:106},(_,i)=>{
    const y=1-2*(i+.5)/106, r=Math.sqrt(1-y*y), a=i*2.399963
    return new V(r*Math.cos(a)+.24*(rng()-.5),y+.25*(rng()-.5),r*Math.sin(a)+.24*(rng()-.5)).normalize()
  })
  for (let i=0;i<41;i++) {
    const axis=seeds[Math.floor(rng()*106)]
    seeds.push(axis.clone().add(new V(rng()-.5,rng()-.5,rng()-.5).multiplyScalar(.29)).normalize())
  }
  const position=[], plate=[], layer=[], index=[], vents=[], springs=[]
  const ripple = v => Math.sin(31*v.x+27*v.z)*Math.cos(39*v.y-12*v.z)+.38*Math.sin(86*v.y+66*v.z+47*v.x)
  for (const seed of seeds) {
    const x = new V(0,1,0).cross(seed).normalize(), y = new V().crossVectors(seed,x)
    let polygon = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>seed.clone().addScaledVector(x,u).addScaledVector(y,v))
    for (const other of seeds) {
      if (seed===other) continue
      const plane = seed.clone().sub(other), next=[]
      let a = polygon.at(-1), da = a.dot(plane)
      for (const b of polygon) {
        const db = b.dot(plane)
        if ((da>0)!==(db>0)) next.push(a.clone().lerp(b,da/(da-db)))
        if (db>0) next.push(b)
        a=b
        da=db
      }
      polygon=next
    }
    const ring = []
    for (const v of polygon) v.normalize()
    for (let i=0;i<polygon.length;i++) {
      const a=polygon[i], b=polygon[(i+1)%polygon.length]
      const count = Math.ceil(a.distanceTo(b)*32)
      const axis = a.clone().cross(b).normalize().multiplyScalar(a.x>b.x ? 1 : -1)
      for (let j=0;j<count;j++) {
        const t=j/count
        const v=a.clone().lerp(b,t).normalize()
        ring.push(v.addScaledVector(axis,.026*ripple(v)*Math.sin(Math.PI*t)).normalize())
      }
    }
    const id=rng(), base=.65+.17*rng()
    vents.push(seed.x,seed.y,seed.z,id)
    if (id>.71) {
      const lip=ring[Math.floor(id*ring.length)]
      springs.push(lip.x,lip.y,lip.z,(id-.71)/.29)
    }
    function vertex(v,edge,rock) {
      position.push(v.x,v.y,v.z)
      plate.push(seed.x,seed.y,seed.z,id)
      layer.push(edge,rock)
      return position.length/3-1
    }
    const n=ring.length, center=vertex(seed,1,0)
    for (let row=1;row<=9;row++) {
      const start = position.length/3
      for (let i=0;i<n;i++) {
        const t = Math.min(1,row/6), h = Math.max(0,(row-6)/3)
        const v=seed.clone().lerp(ring[i],t).normalize()
        const radius = 1-h*(1-base)+.017*Math.sin(3.14159*h)*ripple(v)
        const k=vertex(v.multiplyScalar(radius),1-t,h)
        const next=start+(i+1)%n
        if (row===1) index.push(center,k,next)
        else index.push(k-n,k,next,k-n,next,next-n)
      }
    }
    const bottom=vertex(seed.clone().multiplyScalar(base),1,1)
    for(let i=0;i<n;i++) index.push(bottom,bottom-n+(i+1)%n,bottom-n+i)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('plate',new T.Float32BufferAttribute(plate,4))
  g.setAttribute('layer',new T.Float32BufferAttribute(layer,2))
  g.userData.vents=vents
  g.userData.springs=springs
  g.setIndex(index)
  return g
}

const common = `
uniform float t, burst, graze, strength, reduced, radius, visibility;
uniform float progress, pressure, breakout;
uniform bool fromSurface, volcanic, icy, eclipse, ringed;
uniform float ringSide;
uniform float variation, lavaTime;
uniform vec3 center, entry, outlet, flight;
uniform mat3 frame, local;
uniform sampler2D grain;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float bell(float x){return exp(-x*x);}
float noise(vec2 x){return texture2D(grain,x/256.).r;}
float fb(vec2 p){
  float a=.53, f=0.;
  for(int i=0;i<5;i++){
    f+=a*noise(p);
    a*=.51;
    p=mat2(1.72,1.14,-1.14,1.72)*p;
  }
  return f;
}
vec3 spin(vec3 v,vec3 axis,float a){
  return v*cos(a)+cross(axis,v)*sin(a)+axis*dot(axis,v)*(1.-cos(a));
}
float scar(vec3 n){
  vec3 delta=n-entry;
  return length(delta-flight*clamp(dot(delta,flight),0.,length(outlet-entry)));
}
vec3 fire(float h){
  if(icy) return vec3(.024,.36,1.21)*sat(h*2.2)+vec3(.19,.79,.38)*sat(h)+vec3(1.21,.34,.29)*smoothstep(.48,1.48,h);
  return vec3(1.58,.22,.018)*sat(h*2.3)+vec3(.65,.75,.18)*sq(sat(h))+
    vec3(.36,.41,.85)*smoothstep(.93,1.58,h);
}
`
// Continue intersecting the same terrain as the dive. Distances below are
// measured on the sphere from the actual contact, including oblique hits.
const groundVertex=`
uniform mat3 frame;
varying vec3 sight;
void main(){
  vec2 lens=vec2(projectionMatrix[0].x,projectionMatrix[1].y);
  sight=frame*vec3(position.xy/lens,-1.);
  gl_Position=vec4(position.xy,0.,1.);
}`
const groundFragment=common+`
uniform float elapsed, waveRadius, cover;
varying vec3 sight;
vec3 v;
${geography}
${magmaSurface}
${iceSurface}
${iceContact}
${ringSurface}
${eclipseSurface}
void main(){
  vec3 ray=normalize(sight);
  vec3 origin=-center/radius;
  float b=-dot(origin,ray);
  float k=b*b+1.-dot(origin,origin);
  if(b<0. || k<=0.) discard;
  vec3 n=origin+ray*(b-sqrt(k));
  v=local*ray;
  vec3 east=normalize(cross(entry,abs(entry.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));
  vec3 delta=n-entry;
  vec2 xy=vec2(dot(delta,east),dot(delta,cross(entry,east)));
  float d=length(delta);
  // Only the dust front travels. Faults and the hot crater stay in
  // surface coordinates, independent of both the wave and the camera.
  float w=d/waveRadius;
  vec2 p=xy/waveRadius;
  vec2 dir=xy/max(.000001,d);
  vec2 bed=xy*1220.;
  float grit=fb(bed*5.2);
  float fault=fb(bed+grit*.64);
  float swell=fb(p*5.7+elapsed*.62);
  float cloud=fb(p*22.+vec2(3.9*swell,1.7*swell)-elapsed*1.7);
  float flakes=fb(p*86.+cloud*3.);
  float rough=.44*cloud+.34*swell+.22*flakes;
  float edge=w-1.+.19*(rough-.51)+.056*(fault-.47);
  vec3 displaced=normalize(n+delta*.053*bell((edge-.024)/.066));
  float altitude=length(origin)-1.;
  float front=bell(edge/.011)+.26*bell(edge/.036);
  float bank=bell((edge+.118+.41*(rough-.52))/.149);
  if(icy){
    vec3 sheet=frozenShelf(local*displaced,altitude,-v);
    gl_FragColor=vec4(fractureIce(xy,sheet,waveRadius,elapsed,rough,bank,front),cover);
    return;
  }
  vec3 ground=ringed ? gasBelts(local*displaced,-v,ringSide,altitude) : eclipse ? nightside(local*displaced,altitude,-v) : volcanic ? lavaMap(local*displaced,altitude,lavaTime,0.,0.) : terrain(local*displaced,altitude);
  float dust=bank*smoothstep(.21,.68,rough+.22*(flakes-.48));
  float wake=1.-smoothstep(.79,.995,w);
  float a=atan(dir.y,dir.x+.000001);
  float core=min(.00084,waveRadius*(.115+.07*exp(-elapsed*5.)));
  float cavity=d/core+1.36*(rough-.52)+.42*(grit-.47);
  float heat=1.-smoothstep(.12,1.45,cavity);
  // Anchor the branches to the underlying rock as the blast passes.
  float fissure=abs(sin(a*5.+8.*fb(dir*1.8+xy*72.)+6.4*fault+1.5*grit));
  float seams=abs(fault+.38*grit-.71+.042*sin(5.*a));
  float cracks=(bell(fissure/.156)+.18*bell(fissure/.45))*smoothstep(.38,.62,grit)*wake;
  cracks+=bell(seams/.02)*smoothstep(.3,.6,fault)*wake;
  float rays=fb(dir*42.+vec2(1.64*w,0.));
  float spall=pow(sat(1.51*rays+.31*flakes-.4),9.)*bell((w-.56)/.28);
  float flash=exp(-elapsed*13.);
  vec3 rock=ground*(1.-.79*wake)+vec3(.058,.021,.015)*wake*grit;
  rock*=1.-.73*bell((edge-.064)/.05);
  rock+=vec3(.96,.35,.09)*ground*bell((edge-.12)/.17);
  float shade=smoothstep(.25,.74,cloud+.81*(flakes-.48)+.88*edge);
  vec3 plume=mix(vec3(.09,.043,.045),vec3(1.02,.78,.54),shade);
  rock=mix(rock,plume,dust);
  vec3 glow=fire(heat*(.81+rough)+.52*bell((cavity-1.)/.22)+cracks*.78);
  float debris=smoothstep(.41,.72,swell+.37*(cloud-.5))*wake;
  glow+=fire(debris*(.16+cloud*.54)*bell(w/.45));
  glow*=1.-.69*dust;
  glow+=fire(.84*spall)*(.12+grit)*exp(-3.*elapsed);
  glow+=vec3(1.,.26,.043)*(.4*bell(w/.43)+.24*bank*rough);
  glow+=vec3(1.,.79,.44)*front*(.35+rough);
  glow+=vec3(1.,.52,.21)*(.19*bell(edge/.115)+.97*bell((edge+.26)/.042)*dust);
  glow+=vec3(1.,.76,.4)*flash*(2.1*bell(d/.0012)+.27*bell(d/.004)+.88*bell(xy.y/.000046)*bell(d/.003));
  glow*=1.-.46*smoothstep(.64,1.28,elapsed)*smoothstep(.2,.97,w);
  if(volcanic){
    // A jagged crown of liquid thrown up by the impact collapses back
    // into the crater. Dark rafts sweep the bright surface behind it.
    float finger=fb(dir*14.+vec2(.8*w,0.));
    float splash=bell((w-.85-.64*(finger-.46)-.19*(flakes-.5))/.112);
    float drops=smoothstep(.49,.81,flakes+.25*(grit-.46));
    float foam=bell((edge+.085+.18*(cloud-.5))/.09);
    float rafts=smoothstep(.4,.65,grit+.41*(fault-.5)+.31*(rough-.5));
    rock*=1.-.78*bank;
    glow*=vec3(1.,.74,.51)*(1.-.61*rafts*wake);
    glow+=fire(.96*splash*drops+.68*foam*(1.-rafts)+heat*.61);
    glow+=vec3(1.,.18,.021)*spall*bell((w-.73)/.36);
  }
  gl_FragColor=vec4(rock+glow,cover);
}`

const project = `
uniform float units;
vec4 projectPoint(vec3 p){
  return projectionMatrix*vec4(((center+radius*p)*frame)*units,1.);
}
`
// A moving plate and its vent share a launch point, pressure delay and
// initial velocity. Heavy blocks break free after the first splinters.
const displacement = `
vec3 displace(vec4 block, out float split, out vec3 axis, out float lift){
  vec3 seed=block.xyz;
  float id=block.w;
  float arrival=.04+.84*acos(clamp(dot(seed,entry),-1.,1.))/3.14159;
  float nearHit=exp(-sq(length(seed-entry)*2.9));
  float nearExit=exp(-sq(length(seed-outlet)*2.12));
  lift=smoothstep(arrival,arrival+.1,progress*progress);
  float age=max(0.,t-burst);
  float tear=dot(flight,seed);
  float delay=.022+.067*(1.-id)+.018*abs(tear);
  split=max(0.,age-mix(delay,id*.037,reduced));
  float travel=split/(1.+.56*split);
  axis=normalize(cross(seed,vec3(.43+id,-.71,.3-id)));
  float ejection=(.68+2.85*id*id+.85*nearExit)*travel;
  // First the crust heaves as one. Then a short radial impulse opens
  // gaps between slabs. Keep the final resting field close to the route.
  float crush=smoothstep(-.147,-.029,t-burst)*(1.-smoothstep(0.,.06,age));
  float heave=.092*smoothstep(.0,.083,age)-.041*crush;
  float drive=split/(1.+3.85*split);
  float kick=heave+drive*(1.58+1.69*id+.41*nearHit);
  // Local blisters rise as the pressure front overtakes each slab.
  if(volcanic) heave+=lift*(.018+.055*id)*(.46+pressure)*(1.-smoothstep(0.,.19,age));
  float dist=lift*(.002+.013*id+.035*nearHit)-.066*pressure+ejection+kick*(1.-reduced);
  // Keep the massive fragments behind the leading wave in the belt.
  if(ringed) dist*=.46+.28*smoothstep(.33,1.32,age);
  return seed*dist+flight*(.18*travel*strength)+
    normalize(seed-flight*tear)*nearExit*(.35*smoothstep(.0,.24,split)+.64*travel)+
    axis*travel*.92*(id-.43);
}
`
const shellVertex = common+project+displacement+`
attribute vec4 plate;
attribute vec2 layer;
varying vec3 world, source;
varying vec2 crust, iceUV;

void main(){
  float split,lift;
  vec3 axis;
  vec3 motion=displace(plate,split,axis,lift);
  float travel=split/(1.+.56*split);
  float id=plate.w;
  vec3 pivot=plate.xyz*.85;
  float breakage=1.-graze;
  vec3 v=position-pivot;
  float opening=.099*(1.-reduced)*smoothstep(.0,.19,t-burst);
  v*=1.-breakage*(.007*lift+.094*pressure+.1*smoothstep(.0,.47,split)+opening);
  // Thin floes snap free along the same edges as the luminous cracks.
  if(eclipse){
    // Peel away the interior before the final impulse. Gaps must be
    // open through the thickness of the crust to pass the starlight.
    v+=plate.xyz*(.16*layer.y*smoothstep(.26,1.,progress)*breakage);
    v*=1.-breakage*(.012*lift+.026*pressure);
  }
  if(icy) v+=plate.xyz*(.56*layer.y*(1.-.65*length(position))*smoothstep(.0,.19,split));
  float angle=.035*lift*(id-.35)+travel*(id*8.2-3.95);
  world=pivot+spin(v,axis,angle*breakage)+motion*breakage;
  source=position;
  crust=layer;
  // Project the veins onto each plate's own tangent plane. Even at the
  // poles a rift keeps its width and terminates at the free edge.
  vec3 u=normalize(cross(plate.xyz,abs(plate.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));
  iceUV=vec2(dot(position,u),dot(position,cross(plate.xyz,u)))+vec2(plate.w,plate.z)*19.;
  gl_Position=projectPoint(world);
}`
const shellFragment = common+fieldNoise+magmaSurface+iceSurface+ringSurface+eclipseSurface+`
varying vec3 world,source;
varying vec2 crust, iceUV;

void main(){
  vec3 n=normalize(source);
  vec3 p=local*n;
  vec3 eye=normalize(-center-world*radius);
  vec3 face=normalize(cross(dFdx(world),dFdy(world)));
  float side=smoothstep(.0001,.025,crust.y);
  vec3 normal=normalize(mix(n,face,max(side,smoothstep(burst,burst+.28,t))));
  vec2 q=vec2(p.x+.29*p.z,p.z-.33*p.y)*22.;
  float warp=fb(q*.38), cloud=fb(q+3.*warp);
  float detail=fb(q*7.+vec2(6.*cloud,4.*warp));
  float stone=fb(q*22.+crust.y*10.);
  vec2 veinUV=vec2(dot(p,vec3(.7,.1,-.71)),dot(p,vec3(.31,.79,.46)));
  float ridges=abs(fb(veinUV*18.+warp*2.)-.51);
  vec2 rockUV=vec2(dot(p,vec3(.56,.92,-.71)),dot(p,vec3(.78,-.72,.29)));
  float strata=fb(rockUV*21.+vec2(stone*.6,12.*crust.y));
  float mineral=fb(rockUV*128.+vec2(strata*2.,37.*crust.y));
  float pits=fb(rockUV*320.+vec2(32.*crust.y,33.*stone));
  float rough=.17+.83*mineral+.28*pits;
  float cooled=smoothstep(burst,burst+.48,t);
  float channel=scar(n);
  float hole=.083*smoothstep(.95,1.,progress)+.062*smoothstep(burst,burst+.14,t);
  float breach=fromSurface ? .009+.042*smoothstep(.06,.24,t)*rough : .13*smoothstep(.02,.22,t);
  if(graze<.5 && (channel<hole || length(n-entry)<breach) && !eclipse) discard;
  float sun=dot(local*normal,normalize(vec3(-.12,-.12,-1.)));
  float day=smoothstep(-.56,.0,sun);
  float white=smoothstep(.38,.68,cloud*.66+detail*.34);
  vec3 rock=mix(vec3(.004,.01,.024),vec3(.095,.29,.52),day);
  rock=mix(rock,vec3(.42,.59,.74)*(.054+day),white)*rough;
  float rim=pow(1.-sat(dot(eye,normal)),3.);
  rock+=vec3(.32,.68,1.)*rim*(.25+.6*day)*(1.-side)*(1.-smoothstep(.14,.75,t));
  vec3 basalt=mix(vec3(.022,.018,.024),vec3(.24,.155,.105),smoothstep(.23,.78,strata));
  basalt+=vec3(.05,.076,.118)*rough;
  rock=mix(rock,basalt*rough*(.24+.74*sat(sun)+.38*rim),.68*smoothstep(.03,.46,t));
  float d=acos(clamp(dot(entry,n),-1.,1.));
  // Propagate along the sphere from the real entry, with faster
  // paths through weak rock. Fine branches trail the first faults.
  float arrival=.035+.83*d/3.14159+.16*(warp-.5)+.083*(strata-.5);
  float front=progress*progress-arrival;
  float heat=smoothstep(-.026,.056,front)*exp(-max(0.,t-burst)*.93);
  float shock=t-.031-d*.138;
  float trail=scar(n);
  // After the surface shot keep the scar small. Release the wider
  // incandescence along the faults instead of replaying the impact.
  float scarWidth=fromSurface ? .013 : .25;
  float hot=bell(d/scarWidth)*exp(-t*4.9)+bell(length(n-outlet)/.23)*smoothstep(.88,1.,progress);
  float delta=crust.x+.063*(stone-.5);
  float width=.011+.017*heat+.039*pressure;
  float breaks=bell(max(0.,delta)/width)+.24*bell(delta/.17);
  float veins=bell(ridges/(.006+.011*pressure))*smoothstep(.12,.72,detail);
  float branches=bell((strata+.15*stone-.58)/(.009+.009*pressure));
  float spread=smoothstep(.04,.21,front+.13*pressure);
  float release=smoothstep(.71,1.,progress);
  float fuel=(breaks+spread*((.38+.43*pressure)*veins+.28*branches))*(1.-graze);
  float pockets=smoothstep(.37,.77,strata*.52+mineral*.48);
  float incandescent=(.21+.73*crust.y)*(.14+1.6*pockets)*rough;
  float light=sat(-dot(face,normalize(world)));
  vec3 wall=basalt*rough*(.28+.39*light)+fire(incandescent*heat)*(.23+.84*light);
  if(volcanic){
    // The impact floods existing channels first. A second, hotter surge
    // reaches their banks at full pressure, before the core is exposed.
    float flooding=(.39*spread+.61*pressure)*heat*(1.-graze);
    float chill=smoothstep(.08,1.62,t-burst)*(1.-graze);
    vec3 lava=lavaMap(p,.1+.9*smoothstep(.0,.65,t),lavaTime,flooding,rim);
    rock=mix(lava,basalt*rough*.48,chill);
    rock*=1.-.76*smoothstep(.04,.21,t-burst)*(1.-graze);
    wall+=fire(heat*(.08+.84*mineral)*rough)*(.22+.63*light);
    fuel*=.63+.36*pressure;
  }
  if(icy){
    vec3 shelf=frozenShelf(p,.17+.85*smoothstep(.0,.65,t),local*eye);
    float stripe=.5+.5*sin(24.*crust.y+8.*strata+4.7*mineral);
    vec3 inner=mix(vec3(.011,.039,.155),vec3(.079,.76,.91),.18+.55*light+.24*stripe);
    wall=inner*(.25+.79*mineral)*(.42+.43*light)+vec3(.4,.88,1.)*rim*.44;
    rock=shelf*(1.-.56*heat)+vec3(.12,.46,.58)*rim*.42;
  }
  if(ringed){
    rock=gasBelts(p,local*eye,ringSide,.16+.59*smoothstep(0.,.67,t));
    rock*=1.-.51*heat;
    wall*=vec3(1.,.86,.7);
  }
  rock=mix(rock,wall,side);
  float spill=bell(d/.42)*.12*(fromSurface ? smoothstep(.08,.32,t) : 1.)+bell(length(n-outlet)/.48)*.24*release;
  float load=pressure*(1.-reduced);
  rock*=1.-.46*load*(1.-cooled);
  float surge=.78+1.34*load+.53*bell(front/.064)+.35*progress;
  vec3 glow=fire((fuel*surge+hot*.34+spill)*heat*rough)*(.64+.36*detail)*heat*(1.-.88*side);
  glow+=vec3(1.,.31,.025)*load*heat*(.42*bell(delta/.31)+.28*veins);
  glow+=fire((.38*hot+.026*bell(trail/.18))*rough)*(1.-.85*side);
  float wave=bell(shock/.006)+.19*bell(shock/.029);
  if(!fromSurface) glow+=vec3(1.,.73,.34)*wave*(1.-smoothstep(.16,.51,t))*(1.-graze);
  glow*=1.-.62*cooled;
  if(graze<.5 && t>=burst){
    float age=t-burst;
    float lift=smoothstep(.0,.138,age)*(1.-reduced);
    float vent=bell((age-.056)/.071)*(1.-reduced);
    // The inside catches the flash, the unlit backs of the flying plates
    // become silhouettes against it. Hot fracture rims linger as they spin.
    rock*=1.-.59*lift*(1.-side)*(1.-.51*cooled);
    if(volcanic) glow+=fire(breaks*rough*.79)*lift*exp(-1.84*age);
    glow*=1.-.81*lift;
    glow+=fire(surge*breaks*rough)*vent*(1.-side)*.68;
    float reflected=side*(.16+.84*light)+.32*rim;
    float strataHeat=smoothstep(.23,.74,.62*mineral+.38*stone);
    glow+=fire((.26+.85*light+.58*pockets)*rough)*reflected*(.26+.91*strataHeat)*
      (vent+lift*exp(-1.84*age))*(.68+.72*stone);
  }
  if(icy){
    // Frost-white lips border a dark cleft. Fine fractures race across
    // the old ice; the wider boundaries are those of the actual pieces.
    float branch=iceCells(iceUV*8.+vec2(.17*stone,.21*strata));
    float minor=iceCells(iceUV*22.+.18*mineral);
    float splinter=bell(branch/.037)*smoothstep(.14,.56,stone)+.49*bell(minor/.042)*smoothstep(.38,.72,pits);
    float fault=max(0.,crust.x+.032*(stone-.5));
    float opened=.009+.025*pressure;
    float bright=bell((fault-opened)/(.016+.017*pressure));
    float fade=1.-smoothstep(.02,.6,t-burst);
    float lead=smoothstep(-.04,.027,front+.064);
    float run=lead*(1.-graze)*(1.-side);
    float dark=max(bell(fault/opened),.76*bell(branch/.014)*spread);
    rock*=1.-.93*dark*run;
    vec3 cold=vec3(.064,.81,1.)*(.42*bell(fault/.21)+.23*splinter*spread);
    cold+=vec3(.79,1.04,1.19)*(bright+.67*splinter*spread)*(.55+.69*rough);
    cold+=vec3(.07,.68,.51)*bell(fault/.13)*bell(front/.064);
    glow=cold*run*(.56+.63*load)*(.15+.85*fade);
    glow+=vec3(.11,.66,1.)*side*heat*(.22+mineral)*(.31+.81*light);
    glow+=fire((hot*.47+spill)*rough)*(1.-side);
    if(!fromSurface) glow+=vec3(.36,.89,1.)*wave*(1.-smoothstep(.16,.51,t))*(1.-graze);
    float glint=pow(sat(dot(reflect(-eye,face),normalize(vec3(.62,.53,.57)))),19.);
    glow+=vec3(.68,1.,1.19)*glint*smoothstep(.0,.19,t-burst)*(1.-graze);
  }
  if(eclipse && graze<.5){
    float age=max(0.,t-burst);
    float open=smoothstep(.08,.42,front+.24*load);
    float brittle=smoothstep(.04,.36,front)*(.54+.46*rough);
    float gap=(.007+.016*open+.024*load)*heat;
    float joint=crust.x+.042*(stone-.5)+.021*(pits-.5);
    // The shock hollows out the far wall, leaving the near plates to
    // mask the stellar disc. The narrow channels grow along real edges.
    float back=smoothstep(-.16,.26,dot(p,normalize(solarCenter)));
    if(crust.y>1.-1.07*smoothstep(.37,.92,progress)*back) discard;
    if(heat>.01 && joint<gap*(1.-smoothstep(.1,.32,age))) discard;
    vec3 toSun=solarCenter-local*world;
    vec3 ray=local*(-eye);
    float along=dot(ray,toSun);
    float alignment=length(toSun-along*ray)/${solarRadius};
    float through=1.-smoothstep(.97,1.19,alignment);
    float lit=sat(dot(local*normal,normalize(toSun)));
    float edge=bell((joint-gap)/(.021+.018*pressure));
    float crack=bell((strata+.13*stone-.56)/.014)*spread;
    float bevel=bell((joint-gap)/.13);
    float broken=smoothstep(.02,.19,age);
    float reflected=pow(1.-sat(dot(normal,eye)),4.);
    vec3 glint=vec3(1.,.66,.31)*reflected*(.13+.55*lit);
    vec3 shadow=nightside(p,.17+.86*smoothstep(.0,.65,t),local*eye);
    vec3 shard=vec3(.011,.008,.017)+basalt*(.045+.47*lit)*rough;
    rock=mix(shadow,shard,max(side,broken));
    rock*=1.-.65*load;
    float beam=(.055+.945*through)*heat*(1.-broken);
    float leak=(edge*(.28+.92*load)+.23*bevel+crack*.16)*brittle;
    glow=vec3(1.,.57,.21)*leak*beam*(1.-side);
    glow+=vec3(.97,.86,.59)*edge*beam*.32*open;
    glow+=glint*(.23+.77*broken)+vec3(1.,.58,.21)*side*lit*(.083+.37*light);
    glow+=vec3(1.,.69,.34)*broken*lit*rough*(.24+.7*edge)*exp(-1.36*age);
    glow+=vec3(1.,.85,.48)*pow(rim,2.)*.55*through*(1.-broken)*(1.-side);
  }
  if(breakout>=0.){
    float edge=length(n-outlet)+.043*(stone-.5)-.065-.82*breakout;
    glow+=fire(bell(edge/.032)*rough)*(1.-smoothstep(.035,.22,breakout));
  }
  if(graze>.5){
    // A shallow hit ploughs an arc along the sphere. Projecting onto the
    // chord instead would leave two separate punctures at its ends.
    vec3 forward=normalize(flight-entry*dot(flight,entry));
    float angle=clamp(atan(dot(n,forward),dot(n,entry)),-.15,
      mix(.02,max(.92,acos(clamp(dot(outlet,entry),-1.,1.))+.2),smoothstep(0.,.38,t)));
    vec3 track=entry*cos(angle)+forward*sin(angle);
    float edge=length(n-track)+.055*(mineral-.5)+.021*sin(31.*angle);
    float pulse=exp(-max(0.,t-.38)*.85);
    rock*=1.-.96*bell(edge/.097);
    glow=fire(pulse*(1.26*bell(edge/.015)+.14*bell(edge/.072))*rough)+
      (icy ? vec3(.25,.83,1.) : vec3(.48,.16,.038))*bell((edge-.05)/.017)*(.42+pulse);
  }
  gl_FragColor=vec4(rock+glow,visibility);
}`
const coreVertex = common+project+`
varying vec3 surface;
void main(){
  surface=position;
  float age=max(0.,t-burst);
  float surge=smoothstep(.0,.105,age);
  float f=textureLod(grain,(position.xy+position.z*vec2(.33,.76))*.021,0.).r;
  float r=.74-.14*pressure+surge*(.14+.17*f);
  r*=1.-.67*smoothstep(.19,.91,age);
  if(icy) r*=1.+surge*(.71*f-.54);
  gl_Position=projectPoint(position*r);
}`
const coreFragment=common+`
varying vec3 surface;
void main(){
  float age=max(0.,t-burst);
  vec3 v=normalize(surface);
  vec2 uv=(v.xy+v.z*vec2(.24,.73))*7.7;
  float strata=fb(uv+.13*t);
  float plume=fb(uv*3.+strata*6.-t*.72);
  float furnace=fb(uv*12.+plume*7.);
  float k=plume*.72+furnace*.45+.27*strata;
  float life=1.-smoothstep(.08,.93,age);
  float erosion=icy ? smoothstep(.12,.69,age) : smoothstep(.23,.94,age);
  if(k<erosion*1.27)discard;
  float pulse=bell((t-burst-.10)/.136);
  float heart=sat(dot(v,normalize(-center)));
  vec3 color=fire((.12+.88*k*k+pulse*.67)*life)*(.57+.61*furnace);
  color+=fire((.58+.78*heart)*k)*smoothstep(0.,.04,age)*life*life*(1.-reduced);
  gl_FragColor=vec4(color,visibility);
}`

// A tapered, turbulent stream bridges the luminous core and each slab.
// Advance the head along the displaced normal, then let the root detach.
// The rocky faces occlude these streams, even when the camera orbits.
const ventVertex=common+project+displacement+`
attribute vec4 plate;
varying vec2 uvJet;
varying float heat,phase;
void main(){
  float age=max(0.,t-burst);
  float split,lift;
  vec3 axis;
  vec3 tip=plate.xyz*.86+displace(plate,split,axis,lift);
  float id=plate.w;
  float u=position.x*.5+.5;
  vec3 dir=normalize(tip);
  vec3 across=normalize(cross(dir,normalize(-center))+.001*axis);
  float spread=smoothstep(.0,.19,split);
  float base=.28+.12*id+smoothstep(.19,.96,age)*(.92+id*.52);
  float end=length(tip)+spread*(.08+.37*id);
  float reach=mix(min(base,end),end,u);
  float billow=textureLod(grain,vec2(u*4.8-age*5.,id*415.)/256.,0.).r;
  float width=(.13+.19*id)*(.95-.4*u)*(.67+.86*spread)*(.55+.95*billow);
  float bend=spread*sin(u*3.14159)*(.26*id-.107+.16*(billow-.5));
  vec3 p=dir*reach+across*(width*position.y+bend);
  phase=id*133.+dot(plate.xyz,vec3(7.,11.,17.));
  uvJet=vec2(u,position.y);
  heat=smoothstep(.0,.061,age)*(1.-smoothstep(.09+.15*id,.52+.66*id,age));
  if(ringed) heat*=.55*(1.-smoothstep(.19,.46,age));
  heat*=(.69+.31*id)*smoothstep(.0,.26,end-base)*smoothstep(.05,.45,length(center/radius+p));
  gl_Position=projectPoint(p);
}`
const ventFragment=common+`
varying vec2 uvJet;
varying float heat,phase;
void main(){
  float age=t-burst;
  float u=uvJet.x;
  float flow=age*7.-1.7*age*age;
  vec2 q=vec2(u*(4.+4.*age)-flow,uvJet.y*1.93)+phase;
  float fold=fb(q);
  float w=fb(q*vec2(2.4,2.9)+fold*3.+vec2(-age,.53*age));
  float f=fb(q*vec2(8.,10.)+w*4.);
  float cut=abs(uvJet.y+.69*(fold-.5)+.22*(w-.5));
  float column=1.-smoothstep(.0,.49+.61*w,cut);
  float tongue=smoothstep(.23,.81,.56*w+.33*f+.47*fold-.24*u);
  float cap=(1.-smoothstep(.48+.38*w,1.,u))*smoothstep(.0,.26,u);
  float flame=column*tongue*cap;
  vec3 col=fire((.21+flame*1.22+.41*f)*heat)*(.51+.62*w);
  gl_FragColor=vec4(col,visibility*heat*flame*(icy ? .72 : 1.04));
}`
function ventGeometry(vents){
  const mesh=new T.PlaneGeometry(2,2,10,1)
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',mesh.attributes.position)
  g.setIndex(mesh.index)
  g.setAttribute('plate',new T.InstancedBufferAttribute(Float32Array.from(vents),4))
  g.instanceCount=vents.length/4
  return g
}
// A spray off the entry crater, a forward cone at the exit and a slower
// expanding mantle. Every particle keeps its original launch coordinates.
const eject = `
attribute vec4 seed;
// Reuse the outlet jet for a short spray before the mantle erupts.
// The sides of the plume fan out, leaving the flight line visible.
bool spall(){return breakout>=0. && seed.w>=.28 && seed.w<.48;}
vec3 launch(out float age,out float scale,out float heat){
  float a=6.283185*fract(37.19*seed.x);
  bool jet=seed.w<.48;
  bool start=seed.w<.28;
  float z=fract(seed.z*31.67)*2.-1.;
  vec3 dir=start ? entry : jet ? outlet : vec3(vec2(sin(a),cos(a))*sqrt(1.-z*z),z);
  vec3 u=normalize(cross(dir,abs(dir.z)<.9?vec3(0.,0.,1.):vec3(1.,0.,0.)));
  vec3 tangent=u*cos(a)+cross(u,dir)*sin(a);
  if(spall()){
    age=breakout-.034*seed.z;
    float d=max(age,0.);
    float fade=1.-smoothstep(.105,.29,d);
    heat=exp(-3.9*d)*fade;
    scale=(.002+.013*seed.z*seed.z)*fade;
    float fan=.58+2.92*seed.y*seed.y;
    vec3 push=flight*(.22+1.38*seed.z)+outlet*.32+tangent*fan;
    return outlet+tangent*(.026+.049*seed.z)+push*d/(1.+1.87*d);
  }
  float delay=start ? .12*seed.z : burst+seed.z*.081;
  age=t-delay;
  float speed=.54+seed.y*seed.y*3.4;
  float spread=jet ? .08+1.03*seed.z : .21;
  vec3 impulse=dir*speed+tangent*speed*spread;
  if(!start) impulse=impulse*(jet ? 1.23 : 2.83)+flight*(jet ? 2.6*strength : .45);
  vec3 origin=dir*(jet?1.:.54)+tangent*spread*.12;
  if(start && fromSurface){
    origin=entry+tangent*spread*.009;
    age=t-.045-.23*seed.z;
    impulse*=.55;
  }
  if(graze>.5){
    origin=normalize(mix(entry,outlet,seed.z));
    impulse=.41*impulse+1.52*flight;
    age=start ? t-.31*seed.z : -1.;
  }
  float d=max(0.,age);
  heat=exp(-d*(.96+.81*seed.x));
  scale=.0025+.024*pow(seed.z,4.);
  if(start && fromSurface) scale*=.55;
  return origin+impulse*d/(1.+.13*d);
}`
const rubbleVertex=common+project+eject+`
varying vec3 point,facet;
varying float hot;
void main(){
  float age,scale;
  vec3 c=launch(age,scale,hot);
  vec3 v=position*vec3(.62+seed.x,1.48,.61);
  if(icy) v*=vec3(.48+.34*seed.y,1.36+.83*seed.z,.45);
  facet=position;
  v=spin(v,normalize(seed.xyz-.5),seed.w*7.+age*3.);
  // Keep even the largest ejecta smaller than the near field. The
  // camera can pass right through the plume when returning to chase.
  float gap=length(center/radius+c);
  float extent=scale*(1.+2.9*step(.48,seed.w)*seed.x);
  point=c+v*min(extent,.16*gap)*smoothstep(.035,.15,gap);
  gl_Position=age<0. ? vec4(2.,2.,2.,1.) : projectPoint(point);
}`
const rubbleFragment=common+`
varying vec3 point,facet;
varying float hot;
void main(){
  vec3 n=normalize(cross(dFdx(point),dFdy(point)));
  float lit=max(0.,-dot(n,normalize(point)));
  float crag=noise(facet.xy*7.+facet.z*13.);
  float edge=pow(1.-sat(dot(n,normalize(-center-point*radius))),2.);
  vec3 color=vec3(.15,.18,.23)*(.32+max(0.,n.y))*crag;
  color+=fire(hot*(lit*.83+.32*edge+smoothstep(.79,.95,crag)*.48));
  if(icy){
    float reflection=pow(sat(dot(n,normalize(vec3(.36,.47,.88)))),14.);
    color=mix(vec3(.026,.19,.46),vec3(.61,.97,1.),lit*.62+.43*edge)*(.44+.64*crag);
    color+=vec3(.45,.77,1.)*(reflection+.47*hot*edge);
  }
  if(eclipse) color=vec3(.014,.009,.019)+vec3(1.,.61,.29)*(.51*lit*crag+.38*edge)*(.48+hot);
  if(volcanic) color+=fire(hot*hot*(.31+crag)*(.53+edge))*.81;
  gl_FragColor=vec4(color,visibility);
}`
const cloudsVertex=common+project+eject+`
varying vec2 tex;
varying vec3 dust;
varying float alpha, haze, sparkle;
void main(){
  float age,scale,heat;
  vec3 c=launch(age,scale,heat);
  haze=step(.83,seed.x);
  float size=mix(.003+.011*seed.y,.08+.36*min(2.,max(age,0.)),haze);
  sparkle=0.;
  if(icy && haze<.5 && seed.w>.48){
    // Each drifting ice grain catches the core light once as it tumbles.
    sparkle=bell((age-.18-1.32*seed.y)/.061)*smoothstep(.17,.86,seed.z);
    size*=1.+4.6*sparkle;
  }
  if(spall()) size*=.71;
  if(seed.w>=.48){
    // Slow, lit billows in the wake of the fastest incandescent fragments.
    size*=mix(1.68,2.72,haze);
    if(haze>.5)c*=.82;
  }
  if(fromSurface && seed.w<.28) size*=mix(.38,1.,smoothstep(.05,.4,age));
  vec3 rel=(center+radius*c)*frame;
  float spinAngle=seed.w*31.+age*.46;
  float s=sin(spinAngle), cs=cos(spinAngle);
  tex=position.xy;
  vec2 quad=mat2(cs,s,-s,cs)*tex;
  rel.xy+=size*quad*radius;
  alpha=(1.-.78*graze)*(1.-smoothstep(.72,4.6,age))*smoothstep(0.,.09,age)*mix(1.,.27,haze);
  alpha*=smoothstep(.0,.42,-rel.z/radius);
  if(spall()) alpha*=heat;
  if(seed.w>=.48 && haze>.5)alpha*=1.65*(1.-smoothstep(.36,1.41,age));
  dust=mix(vec3(.18,.084,.044),vec3(1.5,.53,.086)+vec3(.14,.55,.65)*seed.z,heat);
  if(icy){
    dust=mix(vec3(.063,.104,.24),mix(vec3(.21,.64,1.),vec3(.14,.97,.74),seed.z),heat);
    alpha*=mix(1.16,.69,haze);
    dust+=vec3(.41,.73,.92)*sparkle;
  }
  if(ringed && seed.w>=.48) alpha*=haze>.5 ? .14 : .55;
  if(eclipse){
    dust=vec3(1.,.78,.42)*(.23+heat);
    alpha*=haze>.5 ? .19 : .74;
  }
  gl_Position=age<0.?vec4(2.,2.,2.,1.):projectionMatrix*vec4(rel*units,1.);
}`
const cloudsFragment=common+`
varying vec2 tex;
varying vec3 dust;
varying float alpha,haze,sparkle;
void main(){
  float d=dot(tex,tex);
  float falloff=exp(-4.6*d)*(1.-smoothstep(.62,1.,d));
  if(haze>.5){
    float rough=fb(tex*5.4);
    falloff*=smoothstep(.34,.81,rough*.64+.36*fb(tex*14.+rough*4.));
  }
  if(sparkle>0.) falloff+=sparkle*(bell(tex.x/.054)+bell(tex.y/.043))*bell(sqrt(d)/.46);
  gl_FragColor=vec4(dust,alpha*falloff*visibility);
}`
// Light scattering in front of the fractured rock. Perspective-sized
// billboards only for the optical bloom. All solid matter writes depth.
const haloVertex=common+project+`
varying vec2 uvLight;
varying vec3 emission;
uniform int lamp;
void main(){
  bool strike=lamp==0;
  vec3 origin=strike ? entry : lamp==1 ? outlet : vec3(0.);
  vec3 p=(center+radius*origin)*frame;
  float size=strike ? min(.68,abs(p.z)*1.08/radius) : lamp==1 ? 1.47 : 2.9;
  float rel=strike ? t : t-burst;
  float pulse=strike ? exp(-t*13.) : smoothstep(.0,.036,rel)*bell((rel-.04)/.107);
  float flare=strike ? .36*exp(-t*3.8) : .47*bell((rel-.26)/.51);
  float intensity=lamp==2 ? 2.26 : .74;
  emission=vec3(1.,.48,.13)*flare+vec3(1.,.81,.52)*pulse*intensity;
  if(lamp==2){
    float flash=smoothstep(0.,.018,rel)*bell((rel-.036)/.042);
    emission=vec3(1.,.79,.44)*flash*.82+vec3(1.,.34,.043)*.35*bell((rel-.28)/.42);
  }
  if(lamp==1) emission*=1.-.72*smoothstep(-.22,-.03,rel);
  if(lamp==1 && breakout>=0.){
    emission+=vec3(1.,.72,.42)*1.04*bell((breakout-.023)/.046)
             +vec3(1.,.29,.045)*.42*bell((breakout-.065)/.087);
  }
  if(graze>.5) emission*=strike ? .47 : .0;
  if(icy) emission=vec3(emission.b*.64,emission.r*.85,emission.r);
  if(eclipse){
    emission=vec3(1.,.85,.58)*emission.r*(lamp==1 ? .82 : .26);
  }
  uvLight=position.xy;
  p.xy+=uvLight*size*radius;
  gl_Position=projectionMatrix*vec4(p*units,1.);
}`
const haloFragment=common+`
varying vec2 uvLight;
varying vec3 emission;
void main(){
  vec2 q=uvLight;
  float d=length(q);
  float shape=3.*bell(d/.074)+1.15*bell(d/.18)+.43*bell(d/.38)+.20*bell(d/.66);
  shape+=.62*bell(q.y/.007)*bell(q.x/.72)+.28*bell(q.y/.029)*bell(q.x/.46);
  gl_FragColor=vec4(emission,shape*visibility*(1.-smoothstep(.8,1.,d))*(1.-.84*reduced));
}`

function instances(mesh,count,seed) {
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',mesh.attributes.position)
  if(mesh.index) g.setIndex(mesh.index)
  const rng=random(seed,71)
  g.instanceCount=count
  g.setAttribute('seed',new T.InstancedBufferAttribute(Float32Array.from({length:count*4},()=>rng()),4))
  return g
}
// The first front follows a great circle lifting just off the crust.
// The second is an expanding cone of superheated ejecta at the outlet.
const surgeVertex=common+project+`
uniform int front;
varying vec3 sheet;
varying float energy;
void main(){
  bool first=front==0;
  float age=first ? t-.018 : t-burst;
  float pulse=first ? sat(age/.57) : sat(age/.89);
  vec3 axis=first ? entry : normalize(outlet+flight);
  vec3 u=normalize(cross(axis,abs(axis.y)<.88 ? vec3(0.,1.,0.) : vec3(1.,0.,0.)));
  vec3 tangent=cos(position.x)*u+sin(position.x)*cross(axis,u);
  float a=pulse*3.15-position.y*.18;
  vec3 p=(axis*cos(a)+tangent*sin(a))*(1.028+.055*sin(3.14159*position.y));
  if(!first){
    p=outlet+axis*(.055+.76*pulse-position.y*.18)+
      tangent*(.085+4.1*pulse*(1.-.23*pulse)-position.y*.49);
  }
  sheet=vec3(cos(position.x),sin(position.x),position.y);
  energy=smoothstep(.0,.054,pulse)*(1.-smoothstep(.19,1.,pulse))*(first?1.:.58);
  gl_Position=projectPoint(p);
}`
const surgeFragment=common+`
varying vec3 sheet;
varying float energy;
void main(){
  float w=fb(sheet.xy*19.+vec2(t,3.*sheet.z));
  float line=sheet.z-.126-.22*(w-.5);
  float ridge=bell(line/.047)+.31*bell(line/.17);
  float cloud=bell((line-.26)/.31)*smoothstep(.31,.78,w);
  vec3 flash=vec3(.92,.89,.7)*ridge+vec3(1.,.44,.09)*cloud;
  if(icy) flash=vec3(.38,.91,1.)*ridge+vec3(.096,.78,.72)*cloud;
  gl_FragColor=vec4(flash,energy*visibility*(.53+.78*w));
}`
function wavefront(){
  const g=new T.PlaneGeometry(2*Math.PI,1,256,5)
  return g.translate(0,.5,0)
}

// Narrow molten filaments carry the eye from the entry crater outwards.
const sparkVertex=common+project+eject+`
varying vec2 strip;
varying float alpha, globule;
void main(){
  float age,size,heat;
  vec3 c=launch(age,size,heat);
  vec3 start=seed.w<.28?entry:seed.w<.48?outlet:vec3(0.);
  vec3 tangent=normalize(c-start);
  vec3 right=normalize(cross(tangent,center+c*radius));
  float tail=min(length(c-start),.14+.48*seed.z);
  if(spall()) tail*=.48;
  if(seed.w>=.48) tail=min(age*6.,.16+1.05*seed.z);
  if(fromSurface && seed.w<.28) tail*=.34;
  strip=position.xy;
  float width=.00098+.0031*seed.z;
  // Slow, molten ejecta draw out into threads. Keep their glowing heads
  // attached to the same ballistic sample as the faster, fine grit.
  globule=volcanic && seed.w>.48 && seed.y<.42 ? seed.x+.01 : 0.;
  if(globule>0.){
    tail*=.45+.41*seed.x;
    width*=3.4+7.6*seed.z;
  }
  vec3 point=c-tangent*tail*(.5-.5*strip.x)+right*strip.y*width;
  alpha=(1.-.71*graze)*(1.-smoothstep(.0,.71,age))*heat;
  if(spall()) alpha*=1.85;
  if(seed.w>=.48) alpha*=2.9;
  if(ringed && seed.w>=.48) alpha*=.38;
  if(globule>0.) alpha=heat*(1.-smoothstep(.36,1.2,age))*smoothstep(.0,.09,age)
    *smoothstep(.12,.57,length(c+center/radius));
  gl_Position=age<.003?vec4(2.,2.,2.,1.):projectPoint(point);
}`
const sparkFragment=common+`
varying vec2 strip;
varying float alpha, globule;
void main(){
  float l=1.-abs(strip.y);
  vec3 filament=mix(vec3(1.,.16,.015),vec3(1.,.92,.54),smoothstep(.36,.92,strip.x));
  if(icy) filament=mix(vec3(.16,.43,1.),vec3(.67,1.,.98),smoothstep(.36,.92,strip.x));
  float glow=l*smoothstep(-1.,.93,strip.x);
  if(globule>0.){
    float x=strip.x;
    float mass=noise(vec2(x*11.,globule*187.));
    float bead=bell((x-.74)/.17)*bell(strip.y/.54);
    float thread=bell(strip.y/(.07+.21*mass))*smoothstep(-1.,.56,x)*(1.-smoothstep(.62,.96,x));
    glow=bead+thread*mass+.25*l*l*bell((x-.51)/.61);
    filament=fire(.34*alpha+.56*bead)*vec3(1.,.64,.32);
  }
  gl_FragColor=vec4(filament,visibility*alpha*glow);
}`

// A pulse through the entire mantle, separate from the directional
// outflow at the exit. Its rim, near folds and occlusion all follow the
// evolving sphere in the same coordinates as the rock plates.
const blastVertex=common+project+`
uniform float frontRadius;
varying vec3 direction, shellPoint;
void main(){
  direction=position;
  vec3 n=normalize(position);
  vec2 uv=(n.xy+n.z*vec2(.72,-.43))*10.;
  float rough=textureLod(grain,uv/256.,0.).r-.5;
  float reach=frontRadius+(frontRadius-.91)*(.082*rough+.031*dot(n,flight));
  shellPoint=n*(ringed ? frontRadius : reach);
  gl_Position=projectPoint(shellPoint);
}`
const blastFragment=common+`
varying vec3 direction, shellPoint;
// Interpolate adjacent noise slices so the ripples stay isotropic
// around the limb as the lens swings across the sphere.
float vapor(vec3 p){
  vec2 offset=vec2(47.,91.);
  vec2 uv=p.xy+offset*floor(p.z);
  return mix(textureLod(grain,uv/256.,0.).r,textureLod(grain,(uv+offset)/256.,0.).r,
    smoothstep(0.,1.,fract(p.z)));
}
void main(){
  float age=t-burst;
  vec3 dir=normalize(direction);
  vec3 view=normalize(-center/radius-shellPoint);
  float mu=abs(dot(view,dir));
  float swirl=vapor(dir*9.+age);
  float plume=vapor(dir*38.+swirl*3.-age*1.5);
  float grit=vapor(dir*126.+plume*3.);
  float cloud=.36*swirl+.37*plume+.27*grit;
  float lip=mu+.58*(cloud-.5);
  float rim=bell(lip/.071)+.29*bell(lip/.25);
  float wall=bell((lip-.22)/.23)*smoothstep(.36,.8,cloud);
  float debris=smoothstep(.59,.85,cloud)*bell((lip-.44)/.19);
  vec3 flash=vec3(1.,.76,.42)*rim*(.19+1.47*plume);
  if(icy) flash=vec3(.19,1.,.86)*rim*(.17+1.22*plume);
  flash+=fire(1.07*wall+debris)*(.17+.5*grit);
  float life=smoothstep(.042,.084,age)*(1.-smoothstep(.133,.54,age));
  if(ringed){
    life=smoothstep(.014,.081,age)*(1.-smoothstep(.29,.72,age));
    flash=vec3(1.,.84,.59)*(.81*rim+.49*wall)*(.33+plume);
  }
  if(eclipse) flash=vec3(1.,.81,.51)*(rim*(.38+1.07*plume)+.68*wall);
  gl_FragColor=vec4(flash,life*visibility);
}`

let shapes
export function fractureView(hit,rig,grain,depthScale) {
  shapes ??= {
    bridges:instances(new T.PlaneGeometry(2,2,44,1),486,933),
    plasma:instances(new T.PlaneGeometry(2,2),15700,681),
    belt:new T.RingGeometry(.96,2.68,192,1),
    spray:instances(new T.PlaneGeometry(2,2),32300,211),
    shell:crustGeometry(),core:new T.IcosahedronGeometry(1,14),
    rubble:instances(new T.IcosahedronGeometry(1,0),982,809),
    plume:instances(new T.PlaneGeometry(2,2),2500,162),
    halo:new T.PlaneGeometry(2,2),wave:wavefront(),
    sparks:instances(new T.PlaneGeometry(2,2),1160,287),
    blast:new T.IcosahedronGeometry(1,34),
  }
  if (!shapes.vents) {
    shapes.vents=ventGeometry(shapes.shell.userData.vents)
    const springs=shapes.shell.userData.springs
    const fans=instances(new T.PlaneGeometry(2,2,15,1),springs.length/4*11,541)
    fans.setAttribute('source',new T.InstancedBufferAttribute(Float32Array.from(springs),4,false,11))
    shapes.fountains=fans
  }
  const group=new T.Group()
  const u={
    ringed:{value:false},ringSide:{value:1},eclipse:{value:false},icy:{value:false},sinceExit:{value:0},volcanic:{value:false},variation:{value:0},lavaTime:{value:0},
    fromSurface:{value:false},t:{value:0},burst:{value:1},graze:{value:0},strength:{value:1},reduced:{value:0},
    progress:{value:0},pressure:{value:0},breakout:{value:-1},frontRadius:{value:0},
    entry:{value:hit.entry},outlet:{value:hit.exit},flight:{value:hit.axis},local:{value:hit.local},
    center:{value:new V()},radius:{value:1},frame:{value:rig.frame},units:{value:depthScale},
    grain:{value:grain},visibility:{value:1},
  }
  function draw(shape,vertexShader,fragmentShader,order,options={}) {
    const mesh=new T.Mesh(shape,new T.ShaderMaterial({
      uniforms:u,transparent:true,vertexShader,fragmentShader,side:T.DoubleSide,forceSinglePass:true,...options,
    }))
    mesh.frustumCulled=false
    mesh.renderOrder=order
    group.add(mesh)
    return mesh
  }
  const shell=draw(shapes.shell,shellVertex,shellFragment,5)
  const core=draw(shapes.core,coreVertex,coreFragment,6)
  const rubble=draw(shapes.rubble,rubbleVertex,rubbleFragment,7)
  const add={blending:T.AdditiveBlending,depthWrite:false}
  const vents=draw(shapes.vents,ventVertex,ventFragment,8,add)
  const fountains=draw(shapes.fountains,common+project+fountainVertex,common+fountainFragment,8,add)
  const clouds=draw(shapes.plume,cloudsVertex,cloudsFragment,8,add)
  const jets=draw(shapes.sparks,sparkVertex,sparkFragment,8,add)
  const blast=draw(shapes.blast,blastVertex,blastFragment,8,{...add,side:T.FrontSide})
  const waves=[0,1].map(front=>draw(shapes.wave,surgeVertex,surgeFragment,8,{
    ...add,uniforms:{...u,front:{value:front}},
  }))
  const lights=[0,1,2].map(lamp=>draw(shapes.halo,haloVertex,haloFragment,9,{
    ...add,depthTest:false,uniforms:{...u,lamp:{value:lamp}},
  }))
  const curtains=polarCurtains(grain,depthScale)
  group.add(curtains)
  const beltCode=common+fieldNoise+ringSurface+ringFrame
  const belt=draw(shapes.belt,beltCode+project+beltVertex,beltCode+beltFragment,7,{depthWrite:false})
  const spray=draw(shapes.spray,beltCode+project+debrisVertex,common+debrisFragment,8,{depthWrite:false})
  belt.name='ringBelt'
  spray.name='ringDebris'
  const closeup={elapsed:{value:0},waveRadius:{value:0},cover:{value:1}}
  const pair={...u,...closeup,companion:{value:hit.pair.offset},cold:{value:false},
    arrival:{value:0},reply:{value:0},speed:{value:0},ratio:{value:1}}
  const stars=draw(shapes.halo,groundVertex,common+fieldNoise+stellarSurface+pairUniforms+pairFragment,5,{
    uniforms:pair,depthTest:false,depthWrite:false,premultipliedAlpha:true,
  })
  stars.name='binaryStars'
  const pairCode=common+fieldNoise+stellarSurface+pairUniforms+project
  const streams=draw(shapes.bridges,pairCode+streamVertex,common+streamFragment,7,{...add,uniforms:pair})
  const plasma=draw(shapes.plasma,pairCode+ejectaVertex,common+ejectaFragment,8,{...add,uniforms:pair})
  const neutron=draw(shapes.halo,groundVertex,common+fieldNoise+neutronFragment,5,{
    uniforms:{...u,...closeup},depthTest:false,depthWrite:false,premultipliedAlpha:true,
  })
  neutron.name='pulsar'
  const field=common+project+polarField+polarMotion
  const loops=draw(shapes.bridges,field+fluxVertex,common+polarField+fluxFragment,7,add)
  const lobes=draw(shapes.plasma,field+polarVertex,common+polarFragment,8,add)
  loops.name='magneticLoops'
  lobes.name='polarJets'
  const ground=draw(shapes.halo,groundVertex,groundFragment,10,{
    uniforms:{...u,...closeup},depthTest:false,depthWrite:false,
  })
  group.visible=false
  group.update=()=>{
    const distance=u.center.value.subVectors(hit.center,rig.eye).length()
    group.visible=hit.time>=0 && distance<23
    if(!group.visible) return
    const age=hit.time-hit.delay
    const surface=hit.delay && !rig.reduced ? 1-smooth(-.05,.16,age) : 0
    ground.visible=surface>0
    closeup.elapsed.value=hit.time
    // In planetary radii. Let the wave coast as it loses energy.
    closeup.waveRadius.value=.00012+.0109*hit.time/Math.sqrt(1+.45*hit.time**2)
    closeup.cover.value=surface
    shell.visible=surface<1
    u.ringed.value=hit.type==='ringPlanet'
    u.ringSide.value=hit.ringSide
    belt.visible=u.ringed.value && shell.visible && (hit.graze || hit.time<hit.burst+.58)
    spray.visible=u.ringed.value && !hit.graze && !rig.reduced && hit.time>hit.burst+.09 && hit.time<hit.burst+2.2
    u.eclipse.value=hit.type==='eclipsePlanet'
    u.icy.value=hit.type==='icePlanet'
    u.volcanic.value=hit.type==='magmaPlanet'
    u.variation.value=hit.variation
    u.lavaTime.value=rig.reduced ? 0 : hit.clock+Math.min(hit.time,90)
    u.fromSurface.value=!!hit.delay
    u.t.value=Math.max(0,Math.min(90,age))
    // Before emergence there is no scheduled burst. Keep the shader's
    // time finite even if the player has stopped in reduced motion.
    u.burst.value=u.t.value+Math.min(1,hit.burst-hit.time)
    u.frontRadius.value=hit.frontRadius
    u.progress.value=hit.progress
    const sinceExit=hit.time-hit.exitTime
    u.sinceExit.value=Math.max(0,sinceExit)
    u.breakout.value=!rig.reduced && !hit.graze && sinceExit>=0 && sinceExit<.33 ? sinceExit : -1
    u.pressure.value=hit.exited && !hit.graze ? smooth(hit.exitTime,hit.burst,hit.time) : 0
    u.reduced.value=+rig.reduced
    u.strength.value=hit.incidence
    u.graze.value=+hit.graze
    u.radius.value=hit.radius
    u.visibility.value=Math.min(1,(23-distance)/5)
    curtains.fracture(hit,rig,u.visibility.value*(1-surface),u.pressure.value)
    core.visible=shell.visible && !u.eclipse.value && !hit.graze && hit.time<hit.burst+1.1
    rubble.visible=shell.visible && !rig.reduced
    vents.visible=rubble.visible && !u.eclipse.value && !hit.graze && hit.time>=hit.burst && hit.time<hit.burst+1.21
    fountains.visible=rubble.visible && u.volcanic.value && !hit.graze && hit.progress>.2 && hit.time<hit.burst+1.2
    clouds.visible=rubble.visible && hit.time<hit.burst+5
    jets.visible=rubble.visible && hit.time<hit.burst+1.2
    blast.visible=rubble.visible && !hit.graze && hit.time>=hit.burst && hit.time<hit.burst+(u.ringed.value ? .72 : .58)
    waves[0].visible=rubble.visible && !hit.delay && !hit.graze && age<.61
    waves[1].visible=!u.ringed.value && !rig.reduced && !hit.graze && hit.time>hit.burst && hit.time<hit.burst+.89
    for (const light of lights) light.visible=shell.visible && hit.time<hit.burst+2.6
    if (hit.delay) lights[0].visible=false
    loops.visible=lobes.visible=false
    neutron.visible=hit.pulsar && (hit.graze || hit.time<hit.burst+1.78)
    streams.visible=plasma.visible=false
    stars.visible=hit.binary && (hit.graze || hit.time<hit.burst+hit.pair.reply+1.4)
    if(hit.pulsar){
      for(const mesh of group.children) if(mesh!==neutron) mesh.visible=false
      if(!rig.reduced && !hit.graze){
        loops.visible=hit.progress>.16 && hit.time<hit.burst+.33
        lobes.visible=hit.time>=hit.burst && hit.time<hit.burst+2.65
      }
    }
    if(hit.binary){
      for(const mesh of group.children) if(mesh!==stars) mesh.visible=false
      if(!rig.reduced && !hit.graze){
        streams.visible=hit.progress>.14 && hit.time<hit.burst+hit.pair.reply+.7
        plasma.visible=hit.time>hit.burst && hit.time<hit.burst+hit.pair.reply+2.5
      }
      for(const key of ['cold','ratio','speed','arrival','reply']) pair[key].value=hit.pair[key]
    }
  }
  return group
}
