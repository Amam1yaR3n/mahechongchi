import * as T from 'three'
import { random, clamp } from './rules.js'

// One horizontally repeating volume shared by all orbital views. Build
// clusters of ascending turrets over a lower, broader condensation layer.
// Bake sunlight from the upper left into the density texture. The two
// remaining channels provide independent turbulence at different scales.
let volume
export function cloudVolume() {
  if (!volume) for (const _ of prepareClouds()) { /* synchronous preview */ }
  return volume
}

export function* prepareClouds() {
  if (volume) return
  const size=128, layers=64, plane=size*size, mask=size-1
  const rng=random(734,21)
  const density=new Float32Array(plane*layers)
  const rgba=new Uint8Array(4*density.length)
  function puff(cx,cy,cz,r,h) {
    const left=Math.floor(cx-r), right=Math.ceil(cx+r)
    const bottom=Math.floor(cy-r), top=Math.ceil(cy+r)
    for(let z=Math.max(1,Math.floor(cz-h));z<=Math.min(layers-2,cz+h);z++){
      const cap=1-((z-cz)/h)**2
      for(let y=bottom;y<=top;y++) {
        const width=cap-((y-cy)/r)**2
        if (width<=0) continue
        const row=z*plane+(y&mask)*size
        for(let x=left;x<=right;x++){
          const i=row+(x&mask)
          const d=width-((x-cx)/r)**2
          if (d>density[i]) density[i]=d
        }
      }
    }
  }
  function bank(x,y,z,r) {
    puff(x,y,z,r,r*.79)
    for(let i=0;i<13;i++) {
      const angle=6.283*rng(), extent=r*(.28+.76*rng())
      const u=x+Math.cos(angle)*extent, v=y+Math.sin(angle)*extent
      const w=z+r*(.65*rng()-.19), k=r*(.32+.42*rng())
      puff(u,v,w,k,k*(.81+.52*rng()))
      for(let j=0;j<9;j++) {
        const a=rng()*6.283, span=k*(.39+.64*rng())
        const b=k*(.23+.31*rng())
        puff(u+Math.cos(a)*span,v+Math.sin(a)*span,w+k*(rng()-.15),b,b*1.1)
      }
    }
  }
  for(let i=0;i<31;i++) bank(size*rng(),size*rng(),5+3*rng(),3+5*rng())
  for(let i=0;i<13;i++) bank(size*rng(),size*rng(),22+10*rng(),8+6*rng())
  // A high anvil and two lower banks along the first approach.
  bank(67,88,48,10)
  bank(88,85,20,8)
  bank(73,91,5,5)
  bank(82,89,5,3)
  bank(83,94,22,6)
  for(let z=layers-1;z>=0;z--) {
    if (z%2===1) yield (layers-z)/layers
    for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
      const i=z*plane+y*size+x
      const d=clamp(density[i]*1.63)*clamp((layers-1-z)*.24)*clamp(z*.55)
      const up=(z+1)*plane+((y+1)&mask)*size
      const a=up+((x-1)&mask), b=up+x
      const sun=z===layers-1 ? 255 :
        .74*rgba[4*a+1]*(1-.42*density[a])+.26*rgba[4*b+1]*(1-.42*density[b])
      density[i]=d
      rgba[4*i]=255*d
      rgba[4*i+1]=sun+.21*(255-sun)*(1-d)
      rgba[4*i+2]=256*rng()
      rgba[4*i+3]=256*rng()
    }
  }
  volume=new T.Data3DTexture(rgba,size,size,layers)
  volume.wrapS=volume.wrapT=volume.wrapR=T.RepeatWrapping
  volume.minFilter=volume.magFilter=T.LinearFilter
  volume.needsUpdate=true
  return volume
}

export const cloudCoordinates = `
uniform highp sampler3D vapor;
vec3 cloudUV(vec3 q){
  float r=length(q);
  vec3 n=q/r;
  vec2 horizontal=n.xy+vec2(.21,-.34)*(n.z-1.);
  return vec3(horizontal/.61+.5,(r-1.028)/.26);
}
`

export const cumulus = cloudCoordinates + `
uniform vec3 trailAxis;
uniform float heating;
// Clip against the curved top and base of the cloud belt. Work in units
// of one planet radius, including when the eye is already inside a cloud.
vec4 cumulus(vec4 base,vec3 origin,float altitude,bool volcanic,bool icy,bool eclipsed){
  float b=-dot(origin,v);
  float miss=dot(origin,origin)-b*b;
  float top=1.288*1.288-miss;
  if(top<=0. || altitude<=.028 || altitude>=1.18 || b<=0.) return base;
  float start=max(0.,b-sqrt(top));
  // Stop at the tangent instead of sampling a second bank on the far side.
  float end=b-sqrt(max(0.,1.028*1.028-miss));
  if(end<=start) return base;
  vec3 body=(meteor-bodies[0].xyz)/bodies[0].w;
  vec3 wake=trailAxis;
  // Short intervals near the eye resolve the turbulent sides of the
  // wake without slicing them into visible rings. Opaque paths stop early.
  float span=min(.58,end-start);
  // Anchor near samples to the eye. The horizon has a steep depth
  // gradient, so spacing all samples from it would ripple the foreground.
  float bias=1.-smoothstep(.0,.07,start);
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  float extent=mix(span,clamp(altitude-.028,.036,.38)*1.45,bias);
  float transmission=1.;
  vec3 light=vec3(0.);
  const int count=40;
  for(int i=0;i<count;i++){
    float s=(float(i)+.5+.095*jitter)/float(count);
    float distance=start+extent*s*(1.-bias*.86+bias*.86*s);
    float stepSize=extent*(1.-bias*.86+2.*bias*.86*s)/float(count);
    if(distance>end) break;
    vec3 q=origin+distance*v;
    // Trace compressed vapor back to its undisturbed position. The
    // pressure front pushes cloud away from the flight line, accelerating
    // the folds that are nearest the meteor.
    vec3 delta=q-body;
    float behind=dot(delta,wake);
    vec3 lateral=delta-wake*behind;
    float gap=length(lateral);
    float radius=.001+.76*max(0.,behind);
    float sweep=smoothstep(.0,.009,behind)*(1.-smoothstep(.045,.12,behind));
    float eject=sweep*(1.-smoothstep(.67,2.2,gap/radius));
    vec3 pos=cloudUV(q-.34*eject*lateral);
    float layer=pos.z;
    vec2 roll=textureLod(vapor,pos*.29,0.).ba-.5;
    vec2 fine=textureLod(vapor,pos*1.43,0.).ba-.5;
    vec2 eddy=textureLod(vapor,pos*6.3,0.).ba-.5;
    vec3 warp=vec3(roll,roll.x-roll.y)*.017+vec3(fine,fine.y)*.007;
    vec4 sampleCloud=textureLod(vapor,pos+warp,0.);
    float rho=smoothstep(.13,.87,sampleCloud.r+.45*fine.x+.34*eddy.y+.44*roll.y);
    // Wind-sheared ash between the convective towers, thickest in the
    // middle of the descent. Use the same displaced position as the wake.
    if(volcanic || eclipsed){
      float deck=smoothstep(.05,.25,layer)*(1.-smoothstep(.52,.86,layer));
      float ash=textureLod(vapor,pos*vec3(.23,.19,.086)+warp*.52,0.).b;
      rho=max(rho,(eclipsed ? .21 : .46)*deck*smoothstep(.25,.84,ash+.37*fine.y+.29*roll.x+.22*eddy.y));
    }
    if(rho>.001 && (volcanic || eclipsed || sampleCloud.r>.001)){
      float edge=gap-radius*(.94+.68*roll.x+.41*fine.y+.26*eddy.x);
      float thickness=.002+.21*radius+stepSize*.72;
      float wall=sweep*exp(-sq(edge/thickness));
      float channel=sweep*(1.-smoothstep(-thickness,thickness,edge));
      float depth=rho*(1.-.985*channel)*(1.+1.22*wall);
      float sun=clamp(sampleCloud.g+.22*fine.x+.11*eddy.x+.2*roll.y,0.,1.);
      vec3 shade=mix(vec3(.027,.051,.112),vec3(.15,.31,.51),layer);
      vec3 lit=vec3(.96,.986,1.)*(.91+.38*layer);
      vec3 color=mix(shade,lit,sun)*(.81+.16*sampleCloud.r+.13*fine.y+.1*eddy.x);
      color+=vec3(.25,.42,.63)*wall*(.46+roll.y+fine.x+eddy.y);
      // Ash is backlit by the molten surface. Break up the orange
      // underlighting with the low, dense lobes of the plume.
      if(volcanic){
        float ember=(1.-smoothstep(.03,.88,layer))*(.54+.46*sampleCloud.r);
        color=mix(vec3(.046,.021,.028),vec3(.56,.34,.24),sun*(.52+.48*sampleCloud.r))*(.82+.38*fine.x);
        color+=vec3(1.,.204,.026)*ember*(.48+.58*roll.x+.23*eddy.y);
        color+=vec3(1.,.39,.08)*wall*(.57+fine.x);
      }
      if(icy){
        float glow=.5+.5*sin(21.*pos.x+14.*pos.y+2.*roll.x);
        vec3 polar=mix(vec3(.23,.23,.62),vec3(.035,.83,.66),glow);
        color=mix(vec3(.023,.064,.17),vec3(.36,.63,.86),sun)*(.81+.37*roll.y);
        color+=polar*(.23+.31*layer+.52*wall)*(.83+.47*fine.x);
        depth*=.74;
      }
      if(eclipsed){
        float silver=pow(sun,3.)*(1.-.61*sampleCloud.r);
        color=vec3(.033,.038,.071)+vec3(.18,.18,.24)*sun;
        color+=vec3(1.,.59,.22)*(.83*silver+.49*wall)*(.8+.48*roll.y);
        depth*=.73;
      }
      // Nearby vapor catches light from the hot air around the head.
      float range=length(delta);
      color+=vec3(1.,.68,.39)*exp(-range*218.);
      float scatter=heating*exp(-range*126.)*(1.+.56*wall);
      color+=scatter*(vec3(2.12,.79,.13)-.38*color);
      float haze=smoothstep(.09,.3,distance)*(1.-smoothstep(.205,.42,altitude));
      color=mix(color,eclipsed ? vec3(.17,.14,.19) : volcanic ? vec3(.67,.19,.048) : vec3(.37,.56,.79),haze*.9);
      float opacity=1.-exp(-depth*stepSize*96.);
      light+=color*opacity*transmission;
      transmission*=1.-opacity;
      if(transmission<.009) break;
    }
  }
  float fade=1.-smoothstep(.32,1.18,altitude);
  fade*=1.-smoothstep(.92,1.026,miss)*smoothstep(.233,.326,altitude);
  fade*=smoothstep(.001,.12,top);
  float horizon=smoothstep(.55,.965,miss)*(1.-smoothstep(.255,.355,altitude))*smoothstep(.028,.071,altitude);
  // At grazing incidence the ray can cross the tangent on screen.
  // Let the sky show through continuously as the forward path vanishes.
  float path=smoothstep(0.,.35,b);
  base=mix(base,eclipsed ? vec4(.26,.19,.18,1.) : volcanic ? vec4(.55,.124,.027,1.) : vec4(.29,.51,.79,1.),horizon*path);
  fade*=smoothstep(.0,.14,b);
  return mix(base,vec4(light,1.-transmission)+base*transmission,fade);
}
`
