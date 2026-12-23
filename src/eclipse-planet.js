// Use one light in planet-local coordinates for the eclipse, the torn
// shell and the post-process. A ray through a gap sees the same stellar
// granules as a ray passing around the limb.
export const starPosition=[-4.35,.68,-9.8]
export const solarDepth=Math.hypot(...starPosition)
export const solarRadius=3.68
export const eclipseSurface=`
const vec3 solarCenter=vec3(${starPosition.join(',')});
vec3 nightside(vec3 n,float alt,vec3 view){
  vec2 p=vec2(n.x+.38*n.z,n.y-.52*n.z)*6.+variation*175.;
  vec2 fold=vec2(field(p),field(n.zy*7.+variation*68.));
  vec2 q=p+fold*1.73;
  float rock=field(q*3.);
  float dust=field(q*24.+rock*2.);
  float light=dot(n,normalize(solarCenter-n));
  float sun=sqrt(max(0.,light));
  float rim=1.-clamp(dot(n,view),0.,1.);
  vec3 soil=mix(vec3(.052,.041,.063),vec3(.49,.32,.21),rock)*(.4+.65*dust);
  float close=1.-smoothstep(.03,.74,alt);
  if(close>0.){
    vec2 ridge=(p-variation*175.)*47.+fold*3.;
    float plain=field(ridge*1.22+rock);
    float ledge=field(ridge*7.+plain*3.);
    float relief=ledge-field(ridge*7.+plain*3.+vec2(.05,.14));
    float micro=field(ridge*43.+ledge*2.);
    float cliff=abs(plain-.51+.12*(ledge-.5));
    vec3 ground=mix(vec3(.041,.036,.08),vec3(.37,.26,.18),plain);
    ground*=clamp(.61+relief*3.8+.62*(micro-.47),.11,1.4);
    ground+=vec3(.49,.31,.16)*exp(-cliff*48.)*micro;
    soil=mix(soil,ground,close);
  }
  vec3 night=vec3(.006,.007,.016)+soil*vec3(.075,.098,.17);
  night+=vec3(.87,.46,.16)*pow(rim,5.)*(.13+.79*smoothstep(-.6,.1,light));
  return night+soil*(sun+.64*close);
}
`
export const starlight=`
const float starRadius=${solarRadius};
vec4 photosphere(vec3 star,vec3 ray,float time){
  float along=dot(star,ray);
  if(along<=0.) return vec4(0.);
  vec3 at=(along*ray-star)/starRadius;
  float r=length(at);
  if(r>3.6)return vec4(0.);
  vec3 radial=at/max(.00001,r);
  vec2 u=radial.xy+radial.z*vec2(.14,.78);
  float f=field(u*4.3+time*.044);
  float fil=noise(u*38.+f*2.);
  float thread=noise(u*153.+fil*.65);
  float dist=max(0.,r-1.);
  float wind=(.49+.81*f+.36*fil+.23*thread);
  float rays=exp(-dist*4.82/wind)*(.12+.52*fil*fil+.43*thread)*(.39+.87*f);
  float aureole=exp(-dist*13.)*.53+exp(-dist*3.4)*.34;
  float fringe=exp(-abs(r-1.)*81.);
  vec3 glow=vec3(1.,.44,.12)*aureole+vec3(1.,.72,.43)*rays;
  glow+=vec3(1.,.89,.63)*fringe;
  float disc=1.-smoothstep(.997,1.003,r);
  if(disc>0.){
    vec3 n=at-ray*sqrt(max(0.,1.-r*r));
    vec2 p=(n.xy+n.z*vec2(.28,.35))*11.;
    float swirl=field(p+.09*time);
    float grainy=field(p*7.+swirl*5.-.13*time);
    float granules=field(p*24.+grainy*5.);
    float edge=pow(min(1.,r),3.);
    float heat=clamp(.38+.36*swirl+.42*grainy+.25*granules-.43*edge,0.,1.);
    vec3 plasma=mix(vec3(1.,.32,.046),vec3(1.24,1.,.76),heat);
    plasma+=vec3(.47,.31,.19)*smoothstep(.62,.87,grainy)*granules;
    glow=mix(glow,plasma+fringe*.48,disc);
  }
  float limb=sqrt(max(0.,dot(star,star)-starRadius*starRadius));
  return vec4(glow,disc)*smoothstep(0.,max(.03,.7*limb),along);
}
`

// The same view that draws the broken shell supplies the light mask.
// Integrate only rays that lead back to the stellar disc, so a closing
// gap or a passing slab immediately cuts off the corresponding shaft.
export const sunbeams=`
uniform sampler2D image,depthMap;
uniform vec2 star;
uniform float aspect,extent,power;
varying vec2 st;
float exposed(vec3 c){
  return smoothstep(.61,.99,c.r)*smoothstep(.35,.87,c.g);
}
void main(){
  vec3 scene=texture2D(image,st).rgb;
  gl_FragDepth=texture2D(depthMap,st).r;
  vec2 axis=star-st;
  float d=length(axis*vec2(aspect,1.))/extent;
  float scatter=0.;
  if(d<3.4){
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    float start=max(0.,1.-1.18/max(.001,d));
    for(int i=0;i<36;i++){
      float f=(float(i)+jitter)/36.;
      float s=mix(start,.91,f*f);
      vec2 p=st+axis*s;
      vec3 c=texture2D(image,p).rgb;
      float limb=1.-smoothstep(.93,1.18,d*(1.-s));
      scatter+=exposed(c)*limb*(1.-.68*f);
    }
    scatter*=exp(-1.74*start)*(1.-smoothstep(1.31,3.4,d))/36.;
    // Soft diffraction at the edges of a newly uncovered sliver.
    vec2 dx=vec2(1./aspect,0.)*extent*.049;
    vec2 dy=vec2(0.,1.)*extent*.049;
    float halo=0.;
    for(int i=0;i<8;i++){
      float a=(float(i)+jitter)*.785398;
      vec2 u=cos(a)*dx+sin(a)*dy;
      halo+=exposed(texture2D(image,st+u).rgb)+.59*exposed(texture2D(image,st+u*2.6).rgb);
    }
    float energy=power*(scatter+.026*halo);
    scene+=vec3(1.,.61,.21)*energy*(1.-.98*exposed(scene));
  }
  gl_FragColor=vec4(scene,1.);
}
`
