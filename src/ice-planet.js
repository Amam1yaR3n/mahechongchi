import * as T from 'three'

// Surface coordinates are shared by the fly-in, frozen contact patch and
// the detached faces. Deep leads under the snow stay fixed through the cut.
const poles=`
const vec3 magnetic=vec3(.32,.91,.265);
`
export const iceSurface = poles+`
const vec3 iceSun=vec3(.78,-.46,.42);
float iceCells(vec2 p){
  vec2 tile=floor(p), uv=fract(p);
  vec2 best=vec2(9.);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 cell=vec2(float(i),float(j));
    // A lattice key must never pick a coarser mip across a cell edge.
    vec2 key=tile+cell+.5;
    vec2 jitter=vec2(textureLod(grain,key/256.,0.).r,textureLod(grain,(key+81.)/256.,0.).r);
    vec2 q=cell+.14+.72*jitter-uv;
    float d=dot(q,q);
    best=vec2(min(best.x,d),min(best.y,max(best.x,d)));
  }
  return sqrt(best.y)-sqrt(best.x);
}
vec3 frozenShelf(vec3 n,float height,vec3 view){
  float lat=dot(n,magnetic);
  vec2 p=vec2(n.x+.27*n.z,n.y-.51*n.z)*6.+variation*47.;
  vec2 warp=vec2(field(n.zy*6.+variation*31.),field(n.xz*6.+variation*61.));
  vec2 q=p+1.37*warp;
  float ridge=field(16.*q);
  float crust=field(2.8*q);
  float pack=field(q*.77)+.21*(ridge-.5)+.12*abs(lat);
  float snow=smoothstep(.41,.66,pack);
  float seam=abs(crust-.493+.044*(ridge-.5));
  float sun=clamp(.32+.71*dot(n,iceSun),0.,1.);
  float rim=pow(1.-clamp(dot(n,view),0.,1.),3.);
  vec3 blue=mix(vec3(.004,.019,.077),vec3(.015,.29,.47),crust);
  vec3 sheet=mix(blue,vec3(.65,.84,.97)*(.41+.88*ridge),snow);
  sheet*=vec3(.1,.22,.42)+sun*.81;
  sheet+=vec3(.036,.29,.36)*exp(-seam*58.)*(1.-.7*snow);
  float detail=1.-smoothstep(.1,.75,height);
  if(detail>0.){
    vec2 uv=(p-variation*47.)*37.+warp*3.;
    float floes=field(uv*1.8+crust);
    float rime=field(uv*8.+floes*2.);
    float edge=iceCells(uv*.85+.27*vec2(rime,floes));
    float slope=rime-field(uv*8.+floes*2.+vec2(.11,.083));
    vec3 frost=mix(vec3(.012,.08,.22),vec3(.43,.78,.93),smoothstep(.29,.73,floes+.27*rime-.16));
    frost*=clamp(.59+slope*2.31,.17,1.31);
    frost+=vec3(.063,.51,.64)*exp(-edge*14.);
    frost*=1.-.85*exp(-edge*99.);
    if(height<.1){
      vec2 closeUV=uv*56.+rime*1.6;
      float snowdrift=field(closeUV);
      float glint=noise(closeUV*5.);
      float fine=1.-smoothstep(.012,.1,height);
      frost*=1.+fine*(snowdrift-.52);
      frost+=vec3(.51,.77,1.)*fine*smoothstep(.87,1.,glint)*smoothstep(.45,.75,snowdrift);
    }
    sheet=mix(sheet,.73*frost+.49*sheet,detail);
  }
  float polar=exp(-abs(abs(lat)-.67)*12.);
  return sheet+vec3(.024,.29,.24)*polar*(.25+.72*ridge)+vec3(.18,.67,.98)*rim;
}
`

// Polar light is a pair of nested sheets on each hemisphere. Their roots
// follow magnetic latitude, the tops curl and shear along the oval.
let drapes
export function polarCurtains(grain,units){
  if(!drapes){
    const plane=new T.PlaneGeometry(1,1,384,14)
    drapes=new T.InstancedBufferGeometry()
    drapes.setAttribute('position',plane.attributes.position)
    drapes.setIndex(plane.index)
    drapes.setAttribute('oval',new T.InstancedBufferAttribute(new Float32Array([1,0,1,1,-1,0,-1,1]),2))
    drapes.instanceCount=4
  }
  const u={
    grain:{value:grain},eye:{value:new T.Vector3()},orientation:{value:new T.Matrix3()},
    impact:{value:new T.Vector3()},contraction:{value:0},physical:{value:false},zoom:{value:1},clock:{value:0},visibility:{value:1},charge:{value:0},release:{value:0},
  }
  const mesh=new T.Mesh(drapes,new T.ShaderMaterial({
    uniforms:u,vertexShader,fragmentShader,blending:T.AdditiveBlending,
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  }))
  mesh.frustumCulled=mesh.visible=false
  mesh.approach=system=>{
    const body=system.bodies[0]
    u.eye.value.subVectors(system.eye,body).multiplyScalar(1/body.w)
    u.orientation.value.copy(system.frame)
    u.zoom.value=Math.min(units*body.w,12/Math.max(1,u.eye.value.length()))
    u.clock.value=system.clock
    u.visibility.value=system.opacity
    mesh.renderOrder=system.mesh.renderOrder+.0001
  }
  mesh.fracture=(hit,rig,visibility,pressure)=>{
    mesh.visible=hit.type==='icePlanet' && (hit.graze || hit.time<hit.burst+1.86)
    if(!mesh.visible) return
    u.eye.value.subVectors(rig.eye,hit.center).applyMatrix3(hit.local).multiplyScalar(1/hit.radius)
    u.orientation.value.multiplyMatrices(hit.local,rig.frame)
    u.physical.value=true
    u.zoom.value=units*hit.radius
    u.clock.value=rig.reduced ? 0 : hit.clock+hit.time
    u.visibility.value=visibility
    u.charge.value=rig.reduced || hit.graze ? 0 : hit.progress
    u.release.value=hit.graze ? 0 : Math.max(0,hit.time-hit.burst)
    u.impact.value.copy(hit.entry).applyMatrix3(hit.local)
    u.contraction.value=rig.reduced ? 0 : pressure
    if(rig.reduced) u.visibility.value*=1-Math.min(1,u.release.value/.56)
    mesh.renderOrder=8
  }
  return mesh
}

const vertexShader=poles+`
uniform float clock,zoom,charge,release,contraction;
uniform vec3 impact;
uniform vec3 eye;
uniform mat3 orientation;
attribute vec2 oval;
varying vec3 location;
varying vec4 silk;
varying float pulse;
void main(){
  float layer=oval.y, pole=oval.x;
  float h=position.y+.5;
  float a=position.x*6.2831853;
  float shift=clock*.13+layer*2.8+pole;
  float roll=sin(5.*a+shift)+.48*sin(12.*a-1.3*shift)+.23*sin(26.*a+shift);
  float wave=sin(3.*a+2.*shift+.53*roll);
  float tearing=release/(1.+.63*release);
  float angle=a+.057*sin(8.*a+shift)+.093*h*roll+pole*tearing*(.56+.46*h);
  angle+=h*h*(.11*wave+.14*pole)+.06*sin(3.*a+shift+h*4.);
  float latitude=.72+.171*layer+.112*roll+.068*wave-.06*charge;
  latitude+=h*(.14+.080*wave)+.24*tearing*roll;
  vec3 axis=normalize(magnetic);
  vec3 east=normalize(cross(axis,vec3(0.,0.,1.)));
  vec3 n=axis*(pole*sin(latitude))+(east*cos(angle)+cross(axis,east)*sin(angle))*cos(latitude);
  float height=(.31+.073*roll+.091*wave)*(1.-layer*.31)*(1.+.58*charge);
  // The same pressure front that opens the plates runs up the field
  // lines, beginning on the side of the actual impact.
  float arrival=.04+.84*acos(clamp(dot(n,impact),-1.,1.))/3.14159;
  float phase=(charge*charge-arrival-.108*h)/.096;
  pulse=exp(-phase*phase)*smoothstep(.0,.26,charge);
  height*=1.+.29*pulse;
  float pull=contraction*(1.-smoothstep(.0,.19,release));
  float r=1.021-.093*pull+h*height+tearing*(1.82+.86*h+.39*wave+.21*roll);
  location=n*r;
  silk=vec4(a,h,layer,pole);
  gl_Position=projectionMatrix*vec4(((location-eye)*orientation)*zoom,1.);
}
`
const fragmentShader=`
uniform sampler2D grain;
uniform float clock,charge,release,visibility;
uniform bool physical;
uniform vec3 eye;
varying vec3 location;
varying vec4 silk;
varying float pulse;
float dust(vec2 uv){return texture2D(grain,uv/256.).r;}
void main(){
  vec3 line=location-eye;
  float gap=length(line);
  float k=clamp(-dot(eye,line)/max(.000001,dot(line,line)),0.,1.);
  float miss=length(eye+k*line);
  // The fly-in sphere is analytic. During breakup the physical fragments
  // write their own depth, revealing the curtain on the opposite side.
  float mask=physical ? 1. : smoothstep(.996,1.006,miss);
  if(mask<=.001)discard;
  float a=silk.x,h=silk.y,layer=silk.z;
  float drift=clock*.17+2.1*layer+silk.w*1.73;
  vec2 arc=vec2(cos(a+.18*drift),sin(a+.18*drift));
  float fold=dust(arc*8.+drift);
  float band=dust(arc*28.+fold*2.);
  float thread=dust(arc*129.+vec2(.32*h,.48*drift));
  float comb=dust(arc*318.+h*.38);
  float ray=.22+.34*band+.52*thread*thread+.54*comb*comb*band;
  float root=h-.087-.067*fold-.038*band;
  float hem=exp(-abs(root)*27.);
  float veil=smoothstep(-.125,.038,root)*(1.-smoothstep(.24+.21*band,.86+.14*thread,h));
  vec3 green=vec3(.044,1.,.42), blue=vec3(.046,.72,.83), violet=vec3(.55,.143,1.);
  vec3 tint=mix(green,blue,smoothstep(.16,.58,h+.14*fold));
  tint=mix(tint,violet,smoothstep(.31,.83,h+.21*layer+.14*fold));
  float pieces=smoothstep(.01,.54,release);
  float tear=dust(arc*16.+vec2(3.9*h+fold,2.*release));
  float split=smoothstep(.12+.63*pieces,.55+.44*pieces,fold+.42*band+.12*comb+.49*pieces*(tear-.5));
  float life=1.-smoothstep(.24,1.86,release);
  float brightness=(.31+.68*fold)*(1.-.5*layer)*(.98+.23*charge+1.52*pieces);
  vec3 light=tint*(veil*ray+.25*hem)+green*.43*hem*band;
  light+=vec3(.13,.81,.48)*pulse*(.47*hem+veil*ray);
  float fade=smoothstep(.0,.076,h)*smoothstep(.067,.42,gap)*smoothstep(1.07,1.34,length(eye)+release);
  gl_FragColor=vec4(light,brightness*split*fade*visibility*mask*life);
}
`

// Local tangent coordinates, expressed in planet radii. Long tension
// fractures outrun the powder front and branch into stationary hairlines.
// The front controls visibility only, never the scale of the network.
export const iceContact=`
vec3 fractureIce(vec2 xy,vec3 ice,float waveRadius,float elapsed,float rough,float bank,float lip){
  vec2 q=xy*175.;
  float r=length(q);
  vec2 dir=q/max(.00001,r);
  float chip=fb(q*23.), fold=fb(q*6.5);
  float waviness=.12*(fold-.5)+.049*(chip-.5);
  float a=atan(q.y,q.x+.000001)*2.387324;
  float spoke=floor(a+.5);
  float id=noise(vec2(mod(spoke,15.)+5.5,23.5));
  float branch=noise(vec2(mod(spoke,15.)+5.5,44.5));
  float s=(fract(a+.5)-.5+.76*(id-.5))*r*.42+waviness+.052*sin(9.*id+r*6.);
  float fork=r-.17-.56*branch;
  float split=abs(s-fork*(.19+.29*id)*sign(id-.5)+.045*(chip-.5));
  float fissure=min(abs(s),split+.42*max(0.,-fork));
  float reach=waveRadius*175.;
  float advance=reach*(.76+2.37*id)-r;
  float pulse=smoothstep(-.04,.045,advance);
  float lead=iceCells(q*2.76+.21*vec2(chip,fold));
  float hair=iceCells(q*8.1+.17*vec2(fold,chip));
  float spray=bell((r-reach+.17*(rough-.5))/.144);
  float web=smoothstep(.0,.43,advance)*smoothstep(.0,.25,reach);
  float primary=bell(fissure/(.011+.014*id))*pulse;
  float crack=bell(fissure/.005)*pulse;
  float lines=web*(bell(lead/.036)+.37*bell(hair/.027)*smoothstep(.32,.64,fold));
  float wake=1.-smoothstep(.69,1.04,r/max(.001,reach));
  vec3 color=ice*(1.-.63*wake);
  color+=vec3(.025,.29,.46)*(primary+lines+.45*bell(fissure/.068)*pulse);
  color*=1.-.94*max(crack,web*bell(lead/.012));
  color+=vec3(.69,1.,1.21)*(bell((fissure-.009)/.004)*pulse+.38*lines);
  color+=vec3(.25,.93,1.)*bell(advance/.08)*bell(fissure/.026);
  color+=vec3(.31,.69,1.)*(bank*rough+.48*spray*chip)+vec3(.67,.98,1.)*lip*(.29+.68*chip);
  float center=bell((r+.12*(fold-.5))/(.03+.12*smoothstep(.0,.26,elapsed)));
  color=mix(color,vec3(.009,.047,.156),center);
  color+=vec3(.31,.92,1.)*bell((r-.13+.15*(fold-.5)+.07*(chip-.5))/.024)*wake;
  color+=vec3(.85,1.,1.3)*exp(-elapsed*9.)*(2.*bell(r/.21)+.38*bell(r/.67));
  color+=vec3(1.,.51,.14)*exp(-elapsed*5.7)*bell(r/.078);
  return color;
}
`
