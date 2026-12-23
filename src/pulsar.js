// The sweep, surface polar caps and outgoing lobes share a magnetic axis.
// Freeze the launch direction at rupture so detached material doesn't
// turn with a star that no longer exists.
export const polarField=`
vec3 magneticPole(float phase,float torque){
  float tilt=.17+.135*torque;
  return normalize(vec3(.34+tilt*sin(phase),1.,.32+tilt*cos(phase)));
}
const vec3 cobalt=vec3(.045,.24,1.);
const vec3 violetJet=vec3(.46,.13,1.);
const vec3 iceJet=vec3(.24,.82,1.38);
float gauss(float x){return exp(-x*x);}
`

export const pulsarView=polarField+`
vec3 polarBeam(vec3 origin,vec3 ray,vec3 axis,float spin,float now,float drive,float pressure,float age,float motion){
  // Closest approach between a view ray and the bipolar outflow.
  float c=dot(ray,axis);
  float inv=1./max(.00001,1.-c*c);
  float depth=(dot(origin,axis)*c-dot(origin,ray))*inv;
  if(depth<=0.)return vec3(0.);
  vec3 point=origin+depth*ray;
  float height=dot(point,axis);
  float x=abs(height);
  if(x<.49 || x>36.)return vec3(0.);
  float d=dot(origin,cross(axis,ray))*sqrt(inv);
  float pinch=smoothstep(.12,.97,pressure);
  float packet=spin*2.75-x*1.53;
  float beat=pow(.5+.5*cos(packet),4.);
  float ripple=sin(3.1*x-5.2*now+.7*sin(1.3*x+spin));
  float radius=(.13+.059*x)*(1.-.73*pinch)*(1.+.24*beat);
  float u=d/radius;
  float knot=noise(vec2(2.6*x-6.8*now,u*.85));
  float haze=gauss(u*.45);
  float filament=gauss((u-.67*ripple)*7.)+.82*gauss((u+.74*ripple)*8.);
  float core=gauss(u*5.7)+.34*gauss(u*2.);
  float reach=1.-smoothstep(8.,26.,x);
  float power=(.69+.8*beat+.51*drive+1.15*pinch)*(.68+.39*knot);
  vec3 beam=iceJet*core+violetJet*(.33*haze+.53*gauss(u)+.54*filament);
  beam+=vec3(1.)*gauss(u*10.)*(.17+drive*.59+pinch*.75);
  // The final pulse travels along the old channel. Shut the source
  // down first: the tip keeps radiating until the cut reaches it.
  float arrival=age-max(0.,x-1.)/27.;
  float quiet=1.-.96*smoothstep(.85,1.,pinch)*motion;
  beam*=power*reach*exp(-.065*x)*quiet*(1.-smoothstep(.0,.12,arrival));
  if(age>0. && motion>0.){
    float front=smoothstep(-.06,.028,arrival);
    float voidEdge=smoothstep(.17,.49,arrival);
    float spread=.15+.23*x;
    float y=d/spread;
    float ragged=field(vec2(x*.93-now*4.5,y*2.));
    float strands=noise(vec2(x*1.78-now*7.,y*21.+ripple));
    float plume=gauss(y*(1.09+.41*ragged))*(.21+ragged*strands*2.);
    float rim=gauss((abs(y)-.73-.41*(ragged-.5))*12.);
    float crest=gauss((arrival-.043)/.077);
    vec3 jet=iceJet*(gauss(y*4.)+rim*.67)+violetJet*(plume+.18*gauss(.48*y));
    jet+=vec3(1.,.93,1.)*(gauss(y*11.)*1.71+crest*plume);
    beam+=jet*(front-voidEdge)*exp(-.058*x)*motion*(.59+.52*crest);
  }
  return beam*smoothstep(.53,1.18,x)*(1.-smoothstep(27.,36.,x));
}
vec3 neutronCrust(vec3 n,vec3 axis,vec3 ray,float now,float alt,float load){
  vec2 map=n.xy+vec2(.32,-.27)*n.z;
  float a=field(map*8.+now*.18);
  float b=field(n.yz*13.+n.x*4.-now*.27);
  float lat=dot(n,axis);
  float cell=field(38.*map+vec2(a,b)*4.);
  float vein=gauss((cell+.24*a-.64)*19.);
  float grainy=noise(map*216.+cell*4.);
  float strand=gauss(sin(lat*28.+a*8.+b*3.-now)*3.);
  float cap=smoothstep(.73,1.,abs(lat));
  float limb=pow(1.-clamp(-dot(ray,n),0.,1.),3.);
  float fine=0.;
  if(alt<1.){
    vec2 p=map*504.+8.*vec2(cell,a);
    float dust=field(p);
    fine=1.-smoothstep(.025,.91,alt);
    cell=mix(cell,.37*dust+.63*field(p*6.+dust*6.),fine);
    vein=mix(vein,gauss((cell+.2*dust-.61)*18.),fine);
  }
  float energy=cell*cell*(.85+.55*grainy)+vein*.34+strand*.11;
  vec3 color=mix(vec3(.008,.015,.084),vec3(.095,.27,.68),energy*1.54);
  color+=iceJet*energy*energy+violetJet*(.21*a+.17*strand);
  color*=1.-.51*fine;
  color+=vec3(.59,.88,1.)*(cap*cap*1.84+limb*.72)*(1.-.71*fine);
  color+=vec3(.25,.62,1.)*vein*load;
  return color;
}
vec3 equator(vec3 origin,vec3 ray,vec3 axis,float now,float charge,float age){
  float slope=dot(ray,axis);
  if(abs(slope)<.008)return vec3(0.);
  float depth=-dot(origin,axis)/slope;
  if(depth<=0.)return vec3(0.);
  vec3 p=origin+depth*ray;
  float r=length(p);
  if(r>23.)return vec3(0.);
  float grainy=field(p.xz*2.7+.19*now);
  float turbulence=field((p.xy+p.z)*14.+grainy*2.-now);
  float drive=max(0.,age);
  float q=r+.23*(grainy-.5)-drive*10.6+charge*.52;
  float band=gauss((q-2.19)/.061)+.57*gauss((q-3.16)/.105)+.32*gauss((q-4.5)/.19);
  float ring=gauss((r-1.-drive*13.7+.26*grainy)/.18)*smoothstep(.0,.1,drive);
  float dust=gauss((q-3.)/1.51);
  vec3 col=mix(violetJet,iceJet,grainy);
  float gain=(.81+.33*charge+1.04*smoothstep(.0,.15,drive))*(1.-smoothstep(.24,1.26,drive));
  return col*gain*smoothstep(.008,.14,abs(slope))*(.14+turbulence)*(.17*dust+band+ring);
}
`

export const approachPulsar=pulsarView+`
void pulsar(){
  vec4 body=bodies[0];
  vec3 origin=(eye-body.xyz)/body.w;
  float phase=1.42*clock+variation*6.28;
  vec3 axis=magneticPole(phase,0.);
  vec3 n;
  float h=sphere(body.xyz,body.w,n);
  float disk=disc(h);
  sky.rgb+=equator(origin,v,axis,clock,0.,-1.);
  sky.rgb+=polarBeam(origin,v,axis,phase,clock,0.,0.,-1.,0.);
  if(disk>0.) over(neutronCrust(n,axis,v,clock,length(origin)-1.,0.),disk);
  if(dot(origin,v)<0.){
    float rim=abs(h);
    sky.rgb+=iceJet*(.93*exp(-rim*39.)+.24*exp(-rim*4.9))+
      cobalt*.29*exp(-rim*1.25);
  }
}`

export const polarMotion=`
float magneticPhase(float age){
  float motion=1.-reduced;
  float spinup=progress*(1.-graze)*motion;
  return variation*6.28+1.42*(lavaTime-max(0.,age)*motion)+3.67*spinup*spinup+1.63*pressure*motion;
}
vec3 launchAxis(float age){
  return magneticPole(magneticPhase(age),progress*(1.-graze)*(1.-reduced)*(1.-pressure));
}
`
export const neutronFragment=pulsarView+polarMotion+`
uniform float waveRadius, frontRadius;
varying vec3 sight;
void main(){
  vec3 origin=local*(-center/radius);
  vec3 ray=local*normalize(sight);
  float age=graze>.5 ? -2. : t-burst;
  float motion=1.-reduced;
  float spinup=progress*(1.-graze)*motion;
  float phase=magneticPhase(age);
  vec3 pole=launchAxis(age);
  float pulse=bell((age-.044)/.055)*motion;
  float rise=smoothstep(.0,.15,age);
  float crush=pressure*(1.-rise)*motion;
  float scale=1.-.22*crush+.14*rise;
  float depth=-dot(origin,ray);
  vec3 plane=origin+ray*depth;
  float r=length(plane);
  float rim=r-scale;
  vec3 color=polarBeam(origin,ray,pole,phase,lavaTime,spinup,pressure,age,motion);
  color+=equator(origin,ray,pole,lavaTime,crush,age);
  float opacity=0.;
  if(depth>0.){
    vec3 radial=plane/max(.00001,r);
    vec2 bearing=radial.xy+vec2(.32,-.27)*radial.z;
    float fade=1.-smoothstep(.04,.43,age);
    float edge=.005+fwidth(r)*.64;
    if(rim<edge && fade>0.){
      vec3 n=normalize(plane-ray*sqrt(max(0.,scale*scale-r*r)));
      vec3 source=local*entry;
      vec3 delta=n-source;
      float d=length(delta);
      float altitude=length(origin)-1.;
      float grainy=field((n.xy+.43*n.z)*29.+lavaTime*.16);
      float pits=field((n.yz+.35*n.x)*84.+grainy*5.);
      float fracture=bell((.71*grainy+.29*pits-.51)*27.);
      float fault=progress*2.3-d+.24*(grainy-.5);
      float hot=smoothstep(-.078,.083,fault)*(1.-graze);
      vec3 crust=neutronCrust(n,pole,ray,lavaTime,altitude,spinup);
      // The strike ripples over the rotating surface before the two caps flare.
      float grit=field((delta.xy+.39*delta.z)*1734.);
      float wave=d/waveRadius+.25*(grit-.5);
      float scar=exp(-d/max(.00006,waveRadius*.43));
      crust*=1.-.87*scar;
      crust+=iceJet*(1.76*bell((wave-1.)/.046)+.52*bell((wave-.81)/.15)+1.6*scar);
      crust*=1.-.9*hot;
      crust+=hot*(iceJet*(.16*pits+.74*fracture)+violetJet*(.48*grainy+bell(fault/.078)));
      float cap=abs(dot(n,pole));
      crust+=iceJet*pow(cap,18.)*spinup*(1.17+.92*cos(phase*2.75));
      crust+=vec3(.81,1.,1.)*bell(length(n-local*outlet)/.21)*smoothstep(.91,1.,progress);
      crust*=1.-.7*crush;
      crust+=vec3(.51,.84,1.)*fracture*crush;
      opacity=(1.-smoothstep(-edge,edge,rim))*min(fade,smoothstep(rise-.44,rise+.04,grainy));
      color=mix(color,crust,opacity);
    }
    if(breakout>=0. && motion>.5){
      vec3 gap=origin-local*outlet;
      float distance=length(cross(gap,ray));
      color+=iceJet*bell((breakout-.031)/.091)*(.75*bell(distance/.36)+2.2*bell(distance/.13));
    }
    color+=(iceJet*(.92*exp(-abs(rim)*39.)+.24*exp(-abs(rim)*4.9))+
      cobalt*.29*exp(-abs(rim)*1.25))*fade;
    color+=vec3(.78,.99,1.4)*pulse*(1.06*exp(-r*1.22)+bell(r/.93));
    if(age>0. && motion>.5){
      float f=field(bearing*14.+age*.3);
      float cloud=field(bearing*77.+f*4.+r*.57);
      float front=r-frontRadius*(1.+.058*(f-.5));
      float shell=bell(front/.052)+.33*bell(front/.29);
      float life=smoothstep(.0,.056,age)*(1.-smoothstep(.19,.74,age));
      color+=mix(iceJet,violetJet,f)*(shell+.43*bell((front+.48)/.48))*(.28+1.13*cloud)*life;
      color+=iceJet*exp(-r*1.34)*(1.-smoothstep(.05,.63,age));
    }
  }
  gl_FragColor=vec4(color,opacity)*visibility;
}`

// Charged material lifts off the crust in loops before release. As the
// field collapses the highest loops open and feed the polar discharge.
export const fluxVertex=`
attribute vec4 seed;
varying vec2 ribbon;
varying float power, tint;
void main(){
  float age=t-burst;
  vec3 axis=launchAxis(age);
  vec3 right=normalize(cross(axis,vec3(0.,0.,1.)));
  vec3 back=cross(axis,right);
  float u=position.x*.5+.5;
  float a=seed.x*6.2831853+.42*lavaTime+.26*u;
  float signY=seed.w<.5 ? -1. : 1.;
  vec3 arm=cos(a)*right+sin(a)*back;
  float fold=sin(u*3.14159);
  float along=.96-1.36*u+.32*fold;
  float altitude=(.54+.61*seed.y+.26*pressure)*fold;
  float d=.16+.64*u+altitude;
  float stretch=max(0.,age-.044*seed.z);
  float drift=stretch*(6.+9.*seed.y);
  float warp=.034*sin(15.*u+seed.x*77.+lavaTime*3.4);
  vec3 p=signY*axis*(along+drift*(1.-.81*u))+arm*(d+warp+drift*.24);
  // Only the part of a loop above the near limb contributes.
  vec3 eye=-local*center/radius;
  vec3 view=normalize(p-eye);
  float gap=length(cross(eye,view));
  float cover=dot(p,view)>0. ? smoothstep(.95,1.04,gap) : 1.;
  vec3 across=normalize(cross(view,arm*(.61+cos(3.14159*u)*2.7)-axis*signY*1.33));
  p+=across*position.y*(.0027+.018*seed.z*seed.z);
  power=smoothstep(.16,.72,progress)*cover*fold*(.18+.37*pressure);
  power*=1.-smoothstep(.02,.33,age);
  power*=1.-.89*smoothstep(.74,1.,pressure)*(1.-smoothstep(.0,.04,age));
  ribbon=vec2(u,position.y);
  tint=seed.y;
  gl_Position=projectPoint(p*local);
}`
export const fluxFragment=`
varying vec2 ribbon;
varying float power, tint;
void main(){
  float grainy=fb(vec2(tint*417.+ribbon.y*.36,ribbon.x*16.-t*6.));
  float w=bell(ribbon.y/.23)+.27*bell(ribbon.y/.69);
  gl_FragColor=vec4(mix(violetJet,iceJet,tint),w*power*grainy*visibility);
}`

// A short injection at each cap, then an expanding hollow core.
// The fastest particles remain collimated. Slower knots peel sideways.
export const polarVertex=`
attribute vec4 seed;
varying vec2 chip;
varying vec4 light;
void main(){
  float age=t-burst;
  bool jet=seed.w<.61;
  bool gas=fract(seed.w*17.)<.17;
  float dt=age-(jet ? .21 : .076)*seed.z;
  if(dt<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec3 axis=launchAxis(age);
  vec3 right=normalize(cross(axis,vec3(0.,0.,1.)));
  vec3 back=cross(axis,right);
  float a=seed.x*6.2831853;
  float side=seed.w<.305 ? -1. : 1.;
  float twist=a+dt*(.5+seed.y);
  vec3 arm=cos(twist)*right+sin(twist)*back;
  float speed=seed.y*seed.y;
  float f=dt/(1.+.78*dt);
  float flare=sin(a*14.+1.7*sin(a*5.));
  vec3 dir,p;
  if(jet){
    float distance=.82+f*(6.8+18.2*speed);
    float outer=(.08+.26*seed.z+.037*flare)*distance;
    p=axis*side*distance+arm*outer;
    dir=normalize(p);
  }else{
    float h=2.*seed.z-1.;
    dir=arm*sqrt(1.-h*h)+axis*h;
    float reach=.64+(1.69+6.2*speed+.57*flare)*f;
    p=dir*reach;
  }
  vec3 at=(center+radius*(p*local))*frame;
  vec3 v=(dir*local)*frame;
  vec2 line=normalize(v.xy*at.z-v.z*at.xy+vec2(.00001));
  float width=gas ? .10+.32*seed.z : .005+.022*seed.z*seed.z;
  float lengthwise=jet ? 1.2+4.85*speed : 1.4+.5*speed;
  float scale=width*radius*(1.+.62*f)*smoothstep(0.,.042,dt);
  chip=position.xy;
  at.xy+=scale*(line*chip.x*lengthwise+vec2(-line.y,line.x)*chip.y);
  float life=(1.-smoothstep(.32,jet ? 1.72 : 2.57,dt))*smoothstep(.14,1.24,-at.z/radius);
  float glitter=bell((dt-.31-1.21*seed.y)/.051);
  vec3 color=mix(violetJet,iceJet,seed.z)*(.33+.98*exp(-dt*2.3));
  color+=vec3(.86,.92,1.)*(.26*glitter+speed*.43);
  light=vec4(color,life*(gas ? .035 : .84));
  gl_Position=projectionMatrix*vec4(at*units,1.);
}`
export const polarFragment=`
varying vec2 chip;
varying vec4 light;
void main(){
  gl_FragColor=vec4(light.rgb,light.a*visibility*exp(-4.16*dot(chip,chip)));
}`
