// Share the orbital plane, narrow gaps and cloud belts from first sight
// through the last undisturbed annulus of the passing wave.
export const ringSurface=`
vec3 pole(float side){return normalize(vec3(.034*side,1.,.024));}
vec3 ringSun(float side){return normalize(vec3(-.85*side,.39,-.41));}
float bands(float r){
  float grainy=.58*noise(vec2(r*235.,19.))+.42*noise(vec2(r*82.,4.));
  float b=smoothstep(1.23,1.42,r)*(1.-smoothstep(2.30,2.35,r));
  b*=.32+.62*smoothstep(1.41,1.46,r)-.28*smoothstep(1.84,1.93,r);
  b*=1.-.94*smoothstep(1.8,1.82,r)*(1.-smoothstep(1.9,1.92,r));
  b*=1.-.83*exp(-sq((r-2.22)/.011));
  return b*(.27+.73*grainy);
}
vec3 gasBelts(vec3 n,vec3 view,float side,float altitude){
  vec3 axis=pole(side), sun=ringSun(side);
  float lat=dot(n,axis);
  float w=field(n.xy*14.+n.z*3.);
  float y=lat+.024*w;
  float stripe=noise(vec2(1.,y*47.))*.27+noise(vec2(5.,y*13.))*.41+noise(vec2(2.,y*5.))*.32;
  vec3 albedo=mix(vec3(.44,.27,.19),vec3(1.,.90,.74),smoothstep(.16,.87,stripe));
  float s=dot(sun,n);
  float plane=-lat/dot(axis,sun);
  float obscured=bands(length(n+sun*plane))*step(0.,plane);
  float lit=smoothstep(-.18,.36,s)*sqrt(max(0.,.085+s))*(1.-.93*obscured);
  float rim=pow(1.-clamp(dot(view,n),0.,1.),3.);
  vec3 color=albedo*(.026+.94*lit)+vec3(1.,.72,.43)*rim*(.04+.63*smoothstep(-.15,.58,s));
  if(altitude<.6){
    vec2 q=vec2(n.x+.31*n.z,lat-.18*n.z);
    vec2 uv=q*vec2(42.,137.)+w*1.6;
    float curl=field(uv);
    float mist=field(uv*9.+curl*5.);
    float tufts=field(q*4900.+mist*6.);
    vec3 layer=mix(vec3(.17,.068,.024),vec3(1.,.87,.66),smoothstep(.18,.84,curl*.5+mist*.33+.17*stripe));
    color=mix(color,layer*(.48+.91*tufts),1.-smoothstep(.025,.6,altitude));
  }
  return color;
}
`

// All positions start on the same tilted plane as the approach shader.
// A single wave clock drives the illuminated contact, clearing and lift.
export const transitSpeed=3.18
export const ringFrame=`
vec3 orbit(vec2 q){
  vec3 axis=pole(ringSide);
  vec3 x=normalize(cross(axis,vec3(0.,0.,1.)));
  return x*q.x+cross(x,axis)*q.y;
}
float sinceWave(float r){
  return t-burst-(r-.91)/${transitSpeed};
}
`
export const beltVertex=`
varying vec2 discUV;
void main(){
  discUV=position.xy;
  gl_Position=projectPoint(orbit(discUV)*local);
}`
export const beltFragment=`
varying vec2 discUV;
void main(){
  float r=length(discUV);
  float age=sinceWave(r);
  float density=bands(r);
  vec3 p=orbit(discUV), sun=ringSun(ringSide);
  float shade=length(p-sun*max(0.,dot(-p,sun)));
  float lit=mix(.12+.88*smoothstep(.94,1.03,shade),1.,smoothstep(.32,1.,progress));
  vec3 color=vec3(.96,.83,.67)*(.25+.73*density)*lit;
  float alpha=density;
  if(graze<.5){
    float grains=noise(discUV*560.);
    float detail=fb(discUV*52.);
    float prestress=pressure*(1.-reduced);
    float spill=prestress*exp(-2.*(r-1.24));
    color+=vec3(1.,.54,.19)*(.41*spill+.17*progress);
    float lag=age+.055*(detail-.5)+.036*(grains-.5);
    float crest=bell(lag/.021)+.32*bell(lag/.063);
    float wake=1.-smoothstep(.006,.088,lag);
    float beam=bell((age+.011)/.005)+.31*bell(age/.027);
    float energy=(1.-reduced)*smoothstep(0.,.07,t-burst)*(1.-smoothstep(2.34,2.66,r));
    color+=energy*(vec3(1.,.69,.28)*crest*(1.+1.4*grains)+vec3(1.,.9,.64)*beam);
    alpha=alpha*wake+energy*(.37*beam+.35*crest*density);
  }
  gl_FragColor=vec4(color,visibility*min(1.,alpha));
}`

// Lift a mixture of powder, glints and tumbling ice off the original
// annuli. Neighbours share the impulse of a folding crest, then shear
// apart according to mass while retaining tangential orbital velocity.
export const debrisVertex=`
attribute vec4 seed;
varying vec2 chip;
varying vec4 tint;
varying float powder;
void main(){
  float a=seed.x*6.2831853;
  vec2 dir=vec2(cos(a),sin(a));
  float r=1.24+1.106*seed.y;
  float age=sinceWave(r);
  float mass=seed.z*seed.z;
  float density=bands(r);
  if(age<0. || density<.044) {gl_Position=vec4(2.,2.,2.,1.);return;}
  float phase=a*19.+5.*sin(a*7.+variation*42.)+r*4.;
  float fold=sin(phase)+.55*sin(a*43.+r*12.);
  float impulse=1.+.21*fold+.16*cos(a*5.-r*7.);
  // The first impulse buckles the ring. Loose particles accelerate
  // through the advancing ridge after the denser material has lifted.
  float travel=age/(1.+.82*age);
  float drive=travel*(.33+.67*smoothstep(.015,.42,age));
  float push=(3.38+2.7*mass)*(.36+.64*impulse);
  float reach=r+push*drive;
  float rise=travel*((seed.w-.5)*(1.41+1.21*mass)+.83*fold);
  float fan=.078*sin(phase*3.)*smoothstep(.0,.13,age);
  vec2 q=dir*reach+vec2(-dir.y,dir.x)*travel*(.81/sqrt(r)+.26*fold+.38*(seed.w-.5));
  vec3 ray=orbit(q)+pole(ringSide)*(rise+fan);
  vec3 at=(center+radius*(ray*local))*frame;
  float sparkle=pow(seed.w,16.);
  powder=step(.82,seed.z);
  float scale=mix(.003+.016*mass+.018*sparkle,.042+.117*seed.w,powder);
  scale*=smoothstep(0.,.028,age)*radius;
  float roll=phase+seed.w*23.+age*(4.+12.*seed.z);
  chip=position.xy;
  vec2 facet=chip*vec2(1.,.26+.56*abs(sin(roll*.74)));
  vec2 shape=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*facet;
  if(powder>.5){
    vec3 outflow=(orbit(dir)*local)*frame;
    vec2 line=normalize(outflow.xy*at.z-outflow.z*at.xy);
    shape=chip.x*line*1.52+chip.y*vec2(-line.y,line.x)*.48;
  }
  at.xy+=scale*shape;
  float glow=exp(-age*3.7);
  vec3 color=mix(vec3(.24,.24,.28),vec3(1.,.86,.69),seed.w);
  color+=glow*vec3(.85,.52,.25)+vec3(.71,.88,1.)*sparkle*sq(sin(roll));
  float alpha=density*(1.-smoothstep(.23,1.72,age))*smoothstep(.2,1.1,-at.z/radius);
  tint=vec4(color,alpha*mix(1.98,.28,powder));
  gl_Position=projectionMatrix*vec4(at*units,1.);
}`
export const debrisFragment=`
varying vec2 chip;
varying vec4 tint;
varying float powder;
void main(){
  float d=dot(chip,chip);
  float a=mix(1.-smoothstep(.32,1.,d),exp(-4.6*d),powder);
  gl_FragColor=vec4(tint.rgb,tint.a*a*visibility);
}`
