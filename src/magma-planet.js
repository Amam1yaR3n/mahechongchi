// One map in the planet's local frame, from the distant globe through
// contact to the original surface of each tumbling slab. Only the molten
// skin advects. The banks of the rivers stay put as the camera pulls out.
export const magmaSurface = `
vec3 lavaMap(vec3 n,float altitude,float clockTime,float load,float rim){
  vec2 p=vec2(n.x+.38*n.z,n.y-.31*n.z)*4.+variation*211.;
  // Warp from the other two planes so the rivers do not stretch into
  // parallel lines when the orbit reveals the flank of the planet.
  vec2 flow=vec2(field(n.zy*4.+variation*83.),field(n.xz*4.+variation*71.+31.));
  vec2 q=p+flow*1.26;
  float bed=field(q*1.34);
  float crust=field(q*12.);
  float heat=clamp(.18+1.53*(flow.y-.24)+.39*(noise(p*152.)-.5),0.,1.);
  float edge=abs(bed-.50+.061*(crust-.5));
  float pool=smoothstep(.65-.058*load,.78-.074*load,bed+.09*(crust-.5));
  float widening=.009+.012*heat+.023*load;
  float river=exp(-edge/widening);
  float light=sqrt(max(0.,dot(n,normalize(vec3(-.82,.48,-.33)))));
  vec3 basalt=mix(vec3(.021,.013,.022),vec3(.26,.179,.143),crust)*(.29+.74*light);
  float depth=1.-smoothstep(.08,.88,altitude);
  float skin=crust;
  float seams=0.;
  if(depth>0.){
    vec2 uv=(p-vec2(variation*211.))*39.+flow*4.;
    float wrinkles=field(uv*3.1+crust*3.);
    float ridge=field(uv*12.+wrinkles*2.);
    float slope=ridge-field(uv*12.+wrinkles*2.+vec2(.11,-.14));
    basalt*=mix(1.,(.29+1.38*wrinkles)*clamp(.81+5.*slope,.16,2.1),depth);
    // Smaller distributaries keep the last kilometre of descent legible.
    float vein=abs(wrinkles-.52+.16*(ridge-.5));
    seams=depth*depth*exp(-vein/(.012+.03*load))*smoothstep(.32,.64,crust+.18*heat);
    vec2 current=(flow-.5)*clockTime*.57;
    float fold=field(uv*2.8+current+wrinkles*2.);
    float raft=field(uv*17.+fold*5.+current*2.);
    skin=mix(crust,fold+.54*(raft-.5),depth);
    if(altitude<.1){
      vec2 micro=uv*44.+ridge*3.;
      float grainy=field(micro);
      float near=1.-smoothstep(.012,.1,altitude);
      basalt*=1.+near*clamp(5.*(grainy-field(micro+vec2(.16,-.12))),-.69,1.1);
      seams+=near*.32*exp(-abs(grainy-.5)*67.)*smoothstep(.44,.73,ridge);
      skin+=near*.42*(grainy-.5);
    }
  }
  float molten=river*(.58+.76*heat)+pool+.72*seams;
  float foam=smoothstep(.28,.69,skin+.24*load);
  float temp=molten*(.23+1.36*foam+.54*load);
  vec3 fire=vec3(1.,.115,.009)*min(1.,temp*2.)+vec3(.54,.58,.083)*smoothstep(.59,1.69,temp);
  fire+=vec3(.44,.36,.52)*smoothstep(1.68,2.5,temp);
  return basalt+fire+vec3(1.,.115,.012)*(.34*heat*exp(-edge*14.)+.62*rim+.12*pool);
}
`

// Several strands share one vent on an actual plate boundary. Before
// breakup they fall back onto the surface. The blast lifts the whole fan
// and the molten columns separate into cooling beads.
export const fountainVertex = `
attribute vec4 seed, source;
uniform float sinceExit;
varying vec2 uvStream;
varying float energy, salt, torn;
void main(){
  vec3 n=source.xyz;
  float id=source.w;
  float arrival=sqrt(.04+.84*acos(clamp(dot(n,entry),-1.,1.))/3.14159);
  float age=(progress-arrival)*1.52+sinceExit-.19*seed.w;
  gl_Position=vec4(2.,2.,2.,1.);
  if(age<=0.) return;
  float release=max(0.,t-burst);
  float thrust=release/(1.+.56*release);
  float u=.5+.5*position.x;
  float end=min(1.,age/(.26+.21*seed.x));
  float f=mix(smoothstep(.09,.93,release),1.,u)*end;
  vec3 east=normalize(cross(n,abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));
  float a=6.283185*id+2.45*(seed.x-.5);
  vec3 along=east*cos(a)+cross(n,east)*sin(a);
  float pulse=.77+.23*sin(11.*age+id*35.);
  float power=(.046+.19*id*id)*(.47+.86*seed.y)*(1.+.26*pressure)*pulse;
  float speed=1.84+4.32*id+.96*seed.w;
  float lift=power*4.*f*(1.-f);
  float span=(.073+.24*seed.z)*f;
  float rise=1.-.078*pressure+lift+thrust*(speed+1.61*f);
  float spread=span+thrust*f*(.48+1.53*seed.y);
  vec3 p=n*rise+along*spread;
  vec3 tangent=n*(4.*power*(1.-2.*f)+1.61*thrust)+along*(.11+.35*seed.z+thrust*(.48+1.53*seed.y));
  vec3 lateral=normalize(cross(tangent,-center/radius-p)+.0001*east);
  salt=seed.w*252.;
  float wave=textureLod(grain,vec2(f*6.-age*4.,salt)/256.,0.).r;
  float width=(.01+.053*seed.z*seed.z)*(1.-.52*f)*(1.+2.1*thrust);
  p+=lateral*width*(position.y+1.22*(wave-.5));
  float gap=length(center/radius+p);
  energy=smoothstep(.0,.09,age)*(1.-smoothstep(.19+.34*seed.x,1.2,release))*smoothstep(.14,.55,gap);
  energy*=(.19+.31*seed.x+.14*pressure)*pulse;
  energy*=1.-.63*smoothstep(.46,.92,age)*(1.-pressure);
  uvStream=vec2(f,position.y);
  torn=smoothstep(.0,.52,release);
  gl_Position=projectPoint(p);
}
`
export const fountainFragment = `
varying vec2 uvStream;
varying float energy, salt, torn;
void main(){
  float u=uvStream.x;
  vec2 q=vec2(u*16.-t*9.,salt);
  float mass=noise(q)+.42*noise(q*3.1)+.4*(noise(q*7.+uvStream.y*2.)-.5);
  float cut=abs(uvStream.y+.46*(noise(q*1.6)-.5));
  float profile=bell(cut/(.11+.33*mass))+.24*bell(cut/.68);
  float droplets=smoothstep(.22+.41*u+.28*torn,.67+.34*u+.29*torn,mass);
  float flame=profile*droplets*energy;
  vec3 lava=vec3(1.,.061,.006)+vec3(.39,.56,.14)*smoothstep(.11,.52,flame);
  gl_FragColor=vec4(lava,1.69*flame*visibility*(1.-smoothstep(.9,1.,u)));
}
`
