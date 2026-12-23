// The last bearings of the outgoing landscape travel through the throat
// with us. Both shots use the same spiral and clock across the cut.
export const timeRift = `
uniform sampler2D afterglow;
uniform vec2 rift;

vec2 rotateRift(vec2 p,float a){
  float c=cos(a),s=sin(a);
  return vec2(c*p.x-s*p.y,s*p.x+c*p.y);
}

vec4 foldTime(inout vec2 radial){
  float t=rift.x, power=rift.y;
  vec2 axis=vec2(aspect,1.)/min(1.,aspect);
  vec2 origin=mix(t<0. ? focus : center,vec2(.5,.515),power);
  vec2 p=(st-origin)*axis;
  float r=max(.0001,length(p));
  vec2 dir=p/r;
  float pixel=axis.y/float(textureSize(image,0).y);

  float depth=log(.034+r);
  // Fade the departing rays instead of unwinding them in reverse.
  float winding=t<0. ? power : 1.;
  float twist=winding*(.84*depth-1.46*t-.27-.52*exp(-r*6.));
  vec2 bearing=rotateRift(dir,twist);
  // Let the gaps between the spiralling strands open first. The front
  // travels along the same bearings as the light, with no hard perimeter.
  vec4 dust=texture2D(turbulence,.41*bearing+vec2(.32,-.13));
  float drift=.42*bearing.x*bearing.y+.14*bearing.y+.24*(dust.b-.5);
  float reach=r*exp(-3.15*t+drift)/.214;
  float inside=smoothstep(.01,.32,t)*(1.-smoothstep(.24,1.22,reach));
  float focusLight=bell((depth-3.15*t+drift+1.4)/.8);
  if(t<0.){
    radial+=(bearing*r*(1.-power*(.12+.32*focusLight))-p)/axis;
  }else{
    // Refract only the scenery around the runner, never the silhouette.
    float bend=power*(1.-inside)*smoothstep(.22,.55,r/axis.y);
    // Limit the shift to available image on each side so a turning roof
    // cannot smear into a stripe at the top or bottom of the screen.
    vec2 shift=(rotateRift(p,-.44*bend)*(1.-.13*bend)-p)/axis;
    vec2 margin=mix(st,1.-st,step(vec2(0.),shift));
    radial+=shift*margin/(margin+abs(shift));
  }

  // Sample the same curved bearings in the real streaks and fine fibres.
  float angle=atan(bearing.y,bearing.x+.000001)/6.2831853;
  float lod=max(0.,log2(480.*pixel/r));
  vec2 at=vec2(angle,clamp(r*1.4-.8*t,0.,1.));
  vec3 beam=textureLod(afterglow,at,lod).rgb;
  vec3 haze=textureLod(afterglow,at,lod+4.).rgb;
  vec4 silk=texture2D(turbulence,1.4*bearing+.03*dust.rg);
  float phase=depth*1.38-4.4*t;
  float tail=bell((fract(phase+dust.b*2.)-.5)/.2);
  float strands=smoothstep(.57,.92,dust.g)*(.24+1.12*tail);
  float sparks=smoothstep(.67,.98,silk.r)*bell((fract(phase+silk.b)-.5)/.16);
  vec3 blue=vec3(.19,.72,1.),lilac=vec3(.67,.42,1.);
  vec3 sky=mix(blue,lilac,smoothstep(-.8,.8,bearing.y+.48*bearing.x));
  vec3 tint=mix(sky,min(vec3(1.),haze*1.65),.55);
  vec3 light=beam*mix(1.14,.52,power)+vec3(.012,.022,.068)*power;
  light+=power*tint*smoothstep(.018,.14,r)*(strands+.88*sparks+.12*silk.a);

  // Only brighten existing streaks and their fine edges as they pass.
  vec3 highlights=max(beam-haze,vec3(0.));
  vec3 pearl=mix(tint,vec3(1.,.86,.68),.4+.24*bearing.y);
  light+=power*focusLight*(.79*highlights+pearl*(.42*strands+.23*silk.a+.35*sparks));

  float glow=bell(t/.145);
  float flare=bell(p.y/(.004+.014*abs(p.x)))*exp(-abs(p.x)*3.);
  vec3 sun=vec3(1.,.91,.72);
  light+=sun*(.18+.62*glow)*(.77*flare+exp(-r*10.));
  light=mix(light,vec3(1.,1.,.89),bell(r/(.018+.035*glow)));
  float opacity=power*(1.-inside);
  return vec4(light*opacity,1.-opacity);
}
`
