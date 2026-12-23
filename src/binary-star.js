import { Vector3 } from 'three'
import { smooth } from './motion.js'

// Positions in the impact view are measured in radii of the struck star.
// Keep the actual separation at contact even when the orbital slot is reused.
export class BinaryImpact {
  offset=new Vector3()
  back=new Vector3()
  other=new Vector3()
  capture(star){
    const companion=star.system.stars[star.cold ? 0 : 1]
    this.cold=star.cold
    this.other.copy(companion.attractor)
    this.otherRadius=companion.bodies[0].w
    this.align(star.attractor,star.bodies[0].w)
  }
  align(center,radius){
    this.offset.subVectors(this.other,center).divideScalar(radius)
    this.ratio=this.otherRadius/radius
    this.speed=2.9/radius
    this.arrival=(this.offset.length()-1-this.ratio)/this.speed
    this.reply=this.arrival+.69+.26*this.otherRadius
  }
  // Shift attention along the pair, keeping the meteor in the returning shot.
  frame(hit,eye,aim,portrait,rise,kick,age){
    const release=smooth(this.reply+.36,this.reply+1.85,age)
    const show=rise*(1-release)
    const track=smooth(.03,this.arrival+.49,age)
    const recoil=smooth(this.reply,this.reply+.24,age)
    const d=this.offset.length()
    const fill=.81+.94*portrait
    const distance=(d+1+this.ratio)*fill*(.86+.14*kick-(.33-.16*portrait)*track+(.41-.14*portrait)*recoil)
    const focus=(.44+.32*track-.16*recoil)+(this.ratio-1)/d*.46
    aim.multiplyScalar(1-.92*show).addScaledVector(this.offset,focus*show)
    // Remove the component towards the companion so neither star eclipses the other.
    const back=this.back.copy(hit.axis).negate()
    back.addScaledVector(this.offset,-back.dot(this.offset)/(d*d))
      .addScaledVector(hit.up,.21-.42*track).normalize()
    back.multiplyScalar(distance).add(aim)
    eye.lerp(back,show)
  }
}

// The same granulation resolves into turbulent cells during the dive.
export const stellarSurface=`
vec3 baseLight(bool blue){return blue ? vec3(.067,.36,1.) : vec3(1.,.156,.018);}
vec3 peakLight(bool blue){return blue ? vec3(.74,1.,1.24) : vec3(1.23,.96,.46);}
vec3 stellarSkin(vec3 n,float limb,float altitude,float clock,bool blue){
  vec2 drift=vec2(.23,-.17)*clock;
  vec3 w=n*n;
  float flow=dot(w,vec3(field(n.yz*7.+drift),field(n.zx*7.+drift),field(n.xy*7.+drift)));
  vec3 q=n*44.+flow*5.-drift.xyx;
  float cell=dot(w,vec3(noise(q.yz),noise(q.zx),noise(q.xy)));
  vec2 map=n.xy+n.z*vec2(.43,-.24);
  float fleck=noise(170.*map+flow*5.);
  float heat=.79*flow+.57*cell+.23*fleck-.26;
  if(altitude<.8){
    vec2 uv=map*860.+cell*8.+drift;
    float whirl=field(uv*.27+flow*4.);
    float deep=field(uv+whirl*9.);
    float grainy=field(uv*5.+deep*5.);
    heat=mix(heat,.37*heat+1.1*deep+.57*grainy+.5*whirl-.91,1.-smoothstep(.01,.8,altitude));
  }
  return mix(baseLight(blue)*.44,peakLight(blue),smoothstep(.07,.93,heat))*
    (.27+.79*sqrt(clamp(limb,0.,1.))+.26*heat)*mix(.51,1.,smoothstep(.02,1.,altitude));
}
`

export const pairUniforms=`
uniform vec3 companion;
uniform float ratio, arrival, reply, speed, waveRadius;
uniform bool cold;
vec3 companionCenter(float age){
  float shift=1.-exp(-2.2*max(0.,age-arrival));
  return companion+normalize(companion)*shift*ratio*.92*(1.-reduced);
}
`

// Intersect the two photospheres independently. Compression is a real
// deformation along the line of centres, also used for the surface normals.
export const pairFragment=`
varying vec3 sight;
vec4 sky;
vec3 eye, ray;
void photosphere(bool second,float age){
  bool blue=second ? !cold : cold;
  float elapsedHit=age-arrival;
  float life=second ? age-reply : age;
  float size=second ? ratio : 1.;
  vec3 at=second ? companionCenter(age) : vec3(0.);
  vec3 axis=normalize(companion);
  float impact=smoothstep(0.,.17,elapsedHit)*(1.-smoothstep(.21,.7,elapsedHit));
  float charge=second ? smoothstep(.09,reply-arrival,elapsedHit) : pressure;
  float crush=second ? impact*(1.-reduced) : 0.;
  float collapse=charge*(1.-smoothstep(0.,.067,life));
  float scale=1.-.17*collapse+.16*smoothstep(0.,.065,life);
  vec3 origin=(eye-at)/(size*scale);
  vec3 v=ray;
  float flatten=crush*.96;
  origin+=axis*dot(origin,axis)*flatten;
  v=normalize(v+axis*dot(v,axis)*flatten);
  float depth=-dot(origin,v);
  if(depth<=0.)return;
  vec3 proj=origin+depth*v;
  float r=length(proj);
  float h=r-1.;
  vec3 rim=proj/max(.0001,r);
  vec3 tint=baseLight(blue), peak=peakLight(blue);
  float fade=1.-smoothstep(.05,.87,life);
  vec2 uv=vec2(dot(rim,frame[0]),dot(rim,frame[1]));
  float phase=lavaTime*.54;
  float pulse=bell((life-.058)/.096)*(1.-reduced);
  if(r<2.9 && fade>0.){
    float eddy=fb(uv*12.+phase);
    float plume=fb(uv*72.+eddy*5.+h*3.-phase*2.);
    float curl=fb(uv*167.+plume*3.+phase);
    float fire=exp(-max(0.,h)*(12.-7.*eddy))*(.2+.74*plume*curl);
    float edge=exp(-abs(h)*52.);
    vec3 corona=tint*(.23*exp(-max(0.,h)*2.7)+fire+edge*.81);
    float reach=smoothstep(0.,.45,life);
    float disk=1.-smoothstep(-.005,.005,h);
    if(disk>0.){
      vec3 n=normalize(proj-v*sqrt(max(0.,1.-r*r)));
      float alt=length(origin)-1.;
      vec3 surface=stellarSkin(local*n,-dot(n,v),alt,lavaTime,blue);
      float noiseA=fb((n.xy+.44*n.z)*19.+phase);
      float streak=fb((n.yz+.56*n.x)*61.+noiseA*4.+phase);
      float fissure=bell((noiseA+.13*streak-.57)/.053);
      float energy=.52*noiseA+.48*streak;
      if(!second){
        float d=length(n-entry);
        float delta=d-waveRadius;
        float micro=fb((n.xy-entry.xy)*1205.+phase);
        float swell=bell((delta+.23*waveRadius*(micro-.5))/(waveRadius*.078));
        float scar=exp(-d/max(.00012,waveRadius*.46));
        surface*=1.-.8*scar;
        surface+=peak*(swell+.86*scar)*1.7;
        float line=progress*2.21-d+.27*(noiseA-.5);
        float affected=smoothstep(-.09,.12,line)*(1.-graze);
        surface*=1.-.69*affected;
        surface+=affected*(tint*(.48*energy)+peak*(.86*fissure+1.8*bell(line/.068)));
        surface+=peak*bell(length(n-outlet)/.22)*smoothstep(.86,1.,progress)*1.87;
      }else{
        // The facing hemisphere catches the incoming colour; the
        // compression ridge then wraps around to the far pole.
        float travel=acos(clamp(-dot(n,axis),-1.,1.))/3.14159;
        float delta=elapsedHit-.52*travel+.062*(noiseA-.5);
        float swept=smoothstep(0.,.061,delta);
        surface*=1.-.82*swept;
        surface+=peakLight(cold)*bell(delta/.048)*1.64;
        surface+=swept*(baseLight(cold)*(.37+.66*energy)+peak*.94*fissure);
      }
      surface*=1.-.62*collapse;
      surface+=charge*(peak*fissure*2.09+tint*energy)*(.42+energy);
      surface+=pulse*peak*1.73;
      float burning=1.-smoothstep(.06,.49,life);
      float fragments=smoothstep(reach-.12,reach+.05,energy);
      sky=mix(sky,vec4(surface,1.),disk*min(burning,fragments));
    }
    sky.rgb+=corona*(.41+charge*.69+crush*.92)*smoothstep(-.57,.2,h)*fade;
    sky.rgb+=tint*exp(-abs(h)*5.)*(.22+.72*plume)*charge*fade;
  }

  if(life>=0. && life<1.29 && reduced<.5 && graze<.5){
    float shock=1.+life*speed/size;
    float density=fb(uv*31.+phase*1.2);
    float offset=length(cross(eye-at,ray))/size-shock*(1.+.047*(density-.5));
    float ridge=bell(offset/.027)+.37*bell(offset/.14);
    float steam=bell((offset+.21)/.24)*smoothstep(.34,.81,density);
    float nearLens=smoothstep(0.,.29,depth/length(origin));
    sky.rgb+=(peak*ridge+tint*steam)*(.48+density)*smoothstep(.0,.07,life)*
      (1.-smoothstep(.52,1.22,life))*nearLens;
  }
  float core=1.-smoothstep(.04,.95,life);
  if(life>0.){
    float split=fb(uv*29.+.67*phase);
    float stream=fb(uv*128.+split*3.+r*.61);
    float jets=smoothstep(.37,.84,split*.64+stream*.46);
    float f=life/(1.+.76*life);
    float outer=1.+f*(1.+4.7*jets);
    float curtain=bell((r-outer)/(.27+.31*life))*(.31+1.84*jets);
    sky.rgb+=(tint*curtain*.52+peak*exp(-r*1.28)*jets)*core*(1.-reduced);
    sky.rgb+=peak*core*exp(-r*r/(.42+life));
  }
  sky.rgb+=peak*pulse*(exp(-r*r*.34)+1.2*exp(-r*r*.71));
  sky.rgb+=tint*bell(dot(proj,frame[1])/.054)*pulse*exp(-r*.41);
}
void main(){
  eye=-center/radius;
  ray=normalize(sight);
  sky=vec4(0.);
  float age=graze>.5 ? -10. : t-burst;
  photosphere(false,age);
  photosphere(true,age);
  gl_FragColor=sky*visibility;
}`

// Loops of plasma connect the facing hemispheres. The impulse follows
// the line of centres, splitting around the companion into a trailing fan.
export const streamVertex=`
attribute vec4 seed;
varying vec2 strip;
varying vec3 tone;
varying float alpha, phase;
void main(){
  float age=t-burst;
  float u=position.x*.5+.5;
  vec3 axis=normalize(companion);
  vec3 y=normalize(cross(axis,abs(axis.z)<.92?vec3(0.,0.,1.):vec3(0.,1.,0.)));
  vec3 z=cross(axis,y);
  float a=seed.x*6.2831853;
  float wind=age-arrival;
  bool tail=seed.w>.42;
  float span=length(companion);
  float size=min(1.,ratio);
  float offset=age*speed-u*(span-ratio-1.);
  float hot=bell(offset/.38)+.32*bell(offset/.87);
  float k=sin(3.14159*u);
  float angle=a+1.71*u+t*(.41+.73*seed.z);
  vec3 tangent=y*sin(angle)+z*cos(angle);
  float arc=(.05+.51*seed.z)*(.32+.84*k)+.076*sin(11.*u+age*3.+a);
  vec3 p=axis*mix(.86,span-.81*ratio,u)+size*(tangent*arc-y*k*(.33+.44*seed.x));
  p+=size*hot*.24*tangent;
  vec3 first=baseLight(cold), second=baseLight(!cold);
  tone=mix(first,second,smoothstep(.15,.95,u))+peakLight(cold)*hot;
  float lift=smoothstep(.14,.87,progress)*(.32+.68*pressure);
  alpha=(.22*lift+hot*.44)*(1.-smoothstep(.04,.31,wind))*sin(3.14159*u);
  if(tail){
    // The wave wraps through both limbs, then strips material downwind.
    float roll=wind-.08*seed.z;
    float front=roll*(1.54+.55*seed.y);
    float twist=a+.48*u+1.16*sin(u*4.+a)*u+t*.31;
    vec3 dir=cos(twist)*y+sin(twist)*z;
    float rise=smoothstep(0.,.48,u);
    float distance=ratio*(.93+.19*seed.x)*sin(1.67*rise)+
      max(0.,u-.38)*(.69+1.32*seed.z)*sqrt(ratio);
    float along=ratio*(-.91+rise)+max(0.,u-.38)*(2.1+4.5*seed.y);
    p=companionCenter(age)+axis*along+distance*dir;
    p+=y*sin(u*13.+a-t*4.)*.097*rise;
    tone=mix(peakLight(cold),second,smoothstep(.01,.61,roll+seed.y*.19));
    float clear=smoothstep(.0,.29,front-u);
    alpha=.63*clear*(1.-smoothstep(.12,.96,wind-u*.58))*(1.-smoothstep(.68,1.,u));
    alpha*=smoothstep(.0,.13,wind);
  }
  vec3 side=normalize(cross(axis,center/radius+p));
  float width=(.004+.078*seed.z*seed.z)*size*(tail ? 2.41 : 1.24);
  p+=side*width*position.y;
  phase=seed.y*733.;
  strip=vec2(u,position.y);
  gl_Position=projectPoint(p);
}`
export const streamFragment=`
varying vec2 strip;
varying vec3 tone;
varying float alpha, phase;
void main(){
  float f=fb(vec2(strip.x*18.-t*8.,phase+.65*strip.y));
  float thread=bell(strip.y/.22)+.39*bell(strip.y/.63);
  gl_FragColor=vec4(tone,alpha*thread*(.08+1.57*f*f)*visibility);
}`

// Both expanding clouds inherit a bias along the binary axis. The
// second outburst pushes the first cloud back towards its source.
export const ejectaVertex=`
attribute vec4 seed;
varying vec2 tex;
varying vec4 emission;
void main(){
  bool second=seed.w>.51;
  float age=t-burst;
  float life=age-(second?reply:0.)-.13*seed.z;
  if(life<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  float size=second ? ratio : 1.;
  float a=seed.x*6.2831853;
  float h=2.*seed.y-1.;
  vec3 dir=vec3(cos(a)*sqrt(1.-h*h),h,sin(a)*sqrt(1.-h*h));
  float plume=sin(19.*dir.x+6.*sin(dir.z*5.))*cos(14.*dir.y+dir.x*7.);
  float v=(.24+.61*seed.z*seed.z+.23*plume)*speed;
  float travel=life/(1.+.59*life);
  vec3 p=(second?companionCenter(age):vec3(0.))+dir*(.61*size+travel*v);
  float backwash=0.;
  if(!second){
    vec3 delta=p-companionCenter(reply);
    float passage=age-reply-(length(delta)-ratio)/speed;
    backwash=smoothstep(0.,.09,passage)*(1.-smoothstep(.12,.54,passage));
    p+=normalize(delta)*clamp(passage,0.,.91)*speed*.53;
  }
  vec3 pos=(center+radius*p)*frame;
  bool dust=fract(seed.w*31.)<.21;
  float width=dust ? (.09+.53*seed.z)*sqrt(size) : (.003+.018*seed.x)*size;
  vec2 slope=(dir*frame).xy;
  vec2 line=normalize(slope+vec2(.00001));
  pos.xy+=radius*width*(line*position.x*(dust ? 1.32 : 2.6)+vec2(-line.y,line.x)*position.y);
  float fade=smoothstep(0.,.095,life)*(1.-smoothstep(.17,2.35,life))*smoothstep(.26,1.15,-pos.z/radius);
  bool blue=second ? !cold : cold;
  vec3 tint=mix(baseLight(blue),peakLight(blue),.62*exp(-life*2.)+.21*seed.z);
  tint=mix(tint,peakLight(!cold),backwash*.83);
  fade+=backwash*.81*smoothstep(.26,1.15,-pos.z/radius);
  float strength=dust ? .028 : .83;
  emission=vec4(tint,fade*strength);
  tex=position.xy;
  gl_Position=projectionMatrix*vec4(pos*units,1.);
}`
export const ejectaFragment=`
varying vec2 tex;
varying vec4 emission;
void main(){
  gl_FragColor=vec4(emission.rgb,visibility*emission.a*exp(-4.5*dot(tex,tex)));
}`
