// The travelling front is applied in the last exposure, so it bends the
// scenery and wake together, even in the fully stretched star field.
export const breakthrough = `
uniform sampler2D turbulence;
uniform float charge, release, pulseAge, tier;
uniform vec2 launch, toe;
uniform vec3 boom;
uniform sampler2D vapourField;
uniform vec4 strideFx; // gust, spread, pressure stage, fixed seed for this stride
uniform float energy;
uniform vec3 kickShape,kickBed,kickRim,kickFleck;
uniform vec2 waterShape;
uniform vec4 slipstream;

float bell(float x){return exp(-x*x);}

// A packet of humid air stretches away from the runner. Sample a warped
// density field at different scales, with a second sample toward the sky
// to shade the interior of each billow. There is no drawn wave boundary.
vec4 condensation(inout vec2 ray, vec2 origin, float age, float power, float seed, float spread, float lift){
  vec2 delta=st-origin;
  vec2 q=delta*vec2(max(.72,aspect),1.);
  float r=length(q);
  float reach=(.056+age*(3.86+7.*age))*mix(.81,1.,smoothstep(.6,1.6,aspect));
  vec2 p=q/(reach*vec2(spread,lift));
  // The top separates from the lower wake as it clears the back.
  p.y-=.13+.76*age;
  vec2 flow=p/max(.12,length(p));
  vec2 drift=vec2(seed,-.68*age+.73*seed);
  vec2 uv=p*.77+drift;
  float lump=texture2D(vapourField,uv).r;
  float roll=texture2D(vapourField,uv.yx+vec2(.32,age*.73)).r;
  vec2 warp=vec2(lump,roll)-.5;
  vec2 curl=uv*1.93+warp*.61+flow*(.08-.58*age);
  float folds=texture2D(vapourField,curl).r;
  float mist=texture2D(vapourField,curl*3.71+folds*.33).r;
  float sun=texture2D(vapourField,curl+vec2(.016,.045)).r;
  float wisps=texture2D(vapourField,flow*1.82+uv*.51+warp*.63).r;
  vec2 air=p+warp*.75;
  float height=air.y+.15*air.x;
  float aperture=smoothstep(.08,.53,length(air*vec2(1.54,1.)));
  float body=bell(air.x*.98)*bell(height*1.24)*aperture;
  float cover=1.22*body+1.37*(lump-.5)+1.19*(folds-.5)+.64*(mist-.5)+.64*(wisps-.5);
  float open=smoothstep(.014,.073,r)*smoothstep(.09,.57,length(p*vec2(1.4,1.)));
  float fade=open*(1.-smoothstep(.77,1.76,length(p)))*(1.-smoothstep(.115,.27,age));
  float density=smoothstep(.2,1.1,cover)*fade;
  float cloud=power*min(1.,.86*density+.27*fade*body);
  float silver=clamp(.54+1.19*(folds-sun)+.31*height+.65*(mist-.5),0.,1.);
  vec3 tint=mix(vec3(.38,.5,.59),vec3(1.04,1.08,1.1),silver);
  float spray=fade*body*smoothstep(.24,.86,wisps)*(.22+.34*mist);
  float pressure=fade*(.56*body+.61*density);
  ray-=delta*power*(.42*pressure+.13*density)+warp*.072*cloud;
  return vec4(tint*cloud+vec3(.82,.94,1.)*spray*power,1.-min(.98,cloud+.16*pressure*power));
}

// Break the air into fast, uneven sheets. Each bearing keeps its speed
// through the shot, while smaller folds shear along the expanding sheet.
vec4 compression(inout vec2 ray, float t, float power, float seed, float dense){
  if(t>=.20) return vec4(0.,0.,0.,1.);
  vec2 delta=st-boom.xy;
  vec2 axis=vec2(max(.72,aspect),1.);
  vec2 q=delta*axis;
  float radius=length(q);
  float reach=(.072+(5.46+.83*dense)*t+4.*t*t)*mix(.78,1.,smoothstep(.65,1.7,aspect));
  vec2 p=q/(reach*vec2(1.16, .89+.2*dense));
  float r=length(p);
  vec2 dir=p/max(.001,r);
  vec2 uv=vec2(seed,.47*seed);
  vec4 wind=texture2D(turbulence,uv+dir*.29);
  vec4 split=texture2D(turbulence,uv+dir*1.43+.021*p);
  vec4 splinter=texture2D(turbulence,uv+dir*3.78+.036*p);
  vec2 folds=uv+.72*p+.26*dir+vec2(-.47,.23)*t;
  float a=texture2D(vapourField,folds).r-.5;
  float b=texture2D(vapourField,folds*2.61+.24*a).r-.5;
  float speed=.63+.53*wind.g+.43*a+.22*b;
  float d=r-speed;
  float shoulder=.61+.39*abs(dir.x);
  float open=smoothstep(.018,.067,radius)*smoothstep(.14,.50,r);
  float weight=power*open*shoulder*(1.-smoothstep(.09,.20,t));
  weight*=1.-.68*smoothstep(.16,.54,-dir.y);
  // A sudden pressure jump followed by suction. Keep the distortion
  // continuous across tears, even when crossing bright facade edges.
  float mass=bell((d+.14)/.39);
  float squeeze=bell((d+.02)/.125);
  float recoil=bell((d+.32)/.145);
  float snap=bell((t-.025)/.026);
  float tear=smoothstep(.31,.75,wind.b+.43*a+.31*b);
  float shift=(.27*mass+.33*squeeze-.32*recoil)*(.63+.57*tear);
  ray-=weight*(delta*shift+(.044*mass/axis)*(wind.rg-.5));
  // Only parts of the moving pressure folds catch the light. Short
  // white shards lead, then longer, thinner threads peel off behind.
  float broken=d+.19*(wind.r-.5)+.075*(split.b-.5);
  float shear=texture2D(vapourField,folds*6.2+.75*b).r-.5;
  float striae=smoothstep(.36,.78,split.b+.4*shear+.48*a+.23*b);
  float flakes=bell((broken+.07+.06*shear)/.18)*striae;
  float edge=bell((broken+.055*shear)/.084)*smoothstep(.34,.8,wind.b+.54*b+.55*shear);
  float jet=bell((r-.35-.88*split.g-.22*a)/.37)*smoothstep(.56,.86,split.r+.25*a);
  float fibre=bell((r-.47-.93*splinter.r)/.24)*smoothstep(.65,.92,splinter.g);
  float lift=mass*max(0.,a+.72*b+.32*(wind.b-.4));
  float shadow=clamp(weight*(.62*recoil+.34*mass+.38*squeeze+.32*jet),0.,.89);
  vec3 white=vec3(.94,.985,1.);
  vec3 light=white*(edge*.67+flakes*.92+jet*(.56+.49*split.a)+fibre*.87+.51*snap*mass)
             +vec3(.59,.78,.93)*(lift*.94+.16*squeeze);
  return vec4(weight*light,1.-shadow);
}

vec4 sonicBoom(inout vec2 ray){
  float t=launch.x;
  vec4 air=compression(ray,t,boom.z,strideFx.w,step(.5,strideFx.z));
  if(strideFx.z>1.5 && t>.084){
    float age=t-.084;
    vec4 wake=compression(ray,age,boom.z*.81*smoothstep(0.,.014,age),strideFx.w+.43,0.);
    air=vec4(wake.rgb+wake.a*air.rgb,wake.a*air.a);
  }
  return air;
}

// Before the surface breaks, a shallower layer rolls away from the shoe.
vec4 shoeGust(inout vec2 ray){
  float spread=strideFx.y;
  return condensation(ray,toe,launch.x,strideFx.x*spread*1.12,strideFx.w,
                      spread,.36*spread);
}

// Loose grit and road dust roll low under the pressure front.
vec4 groundRush(inout vec2 ray, vec2 axis, float t, float power){
  vec2 q=(st-toe)*axis;
  float r=length(q);
  float down=-q.y;
  // The crest gets out ahead of the first stride. Keep a trailing edge
  // behind it so the fan is still visible when the camera rebounds.
  float tip=t*(5.14+3.*t);
  float along=tip-r;
  float envelope=smoothstep(-.08,.03,along)*(1.-smoothstep(.22,.92,along));
  float mask=smoothstep(-.036,.043,down)*(1.-smoothstep(.14,.29,t));
  vec2 uv=vec2(q.x*1.7,down*2.1-t*3.2);
  vec4 swirl=texture2D(turbulence,uv);
  vec4 fine=texture2D(turbulence,uv*3.1+swirl.rg*.12);
  float edge=abs(q.x)-down*(1.52+4.*t)-.023+(swirl.r-.5)*(.09+.45*r);
  float width=.034+.22*r;
  float mist=bell(edge/(width*3.3))*smoothstep(.09,.8,swirl.g);
  float lip=bell(edge/width)*(.37+.94*smoothstep(.14,.78,swirl.b));
  float hit=bell((along-.035)/.105);
  float weight=mask*sqrt(power)*envelope*smoothstep(.0,.072,r);
  ray-=q/axis*weight*(.25*mist+.18*lip+.19*hit);
  vec3 tint=mix(vec3(.87,.71,.56),vec3(.42,.55,.69),energy);
  vec3 hot=mix(tint,vec3(1.),.76);
  // Short, fast filaments separate from the slower dust front.
  vec2 bearing=q/max(r,.001);
  vec4 grain=texture2D(turbulence,bearing*1.53);
  float head=tip*(.55+.65*grain.b);
  float jets=bell((r-head)/(.031+.38*head))*smoothstep(.56,.83,grain.r);
  float light=(.91*mist+lip)*(.42+.58*hit)*(.23+.8*fine.b);
  float glints=jets*(.52+fine.g);
  float flash=bell((t-.024)/.026)*bell(r/.084)*smoothstep(-.022,.018,down);
  vec3 glow=weight*(light*tint+glints*hot)+power*flash*hot;
  // Preserve the paint and fracture edges when the crest crosses a white stripe.
  float peak=max(glow.r,glow.b);
  glow/=1.+.54*max(0.,peak-.77);
  return vec4(glow,1.-min(.78,.72*peak+.2*weight*mist));
}

// Keep the impact visible after the world-space mark has passed the
// camera. A dense low skirt and a faster torn leading edge share the
// launch direction, with separate breakup for grit and powder.
vec4 terrainRush(inout vec2 ray, vec2 axis, float t, float power){
  vec2 q=(st-toe)*axis;
  float x=abs(q.x);
  vec2 p=q/kickShape.xy;
  float r=length(p);
  vec2 dir=p/max(.001,r);
  float grain=kickShape.z;
  float drive=sqrt(power);
  float tip=(.026+t*(6.7-7.*t))*(.77+.29*drive);
  vec2 uv=vec2(p.x-sign(p.x)*t*2.28,p.y-t*.59);
  vec4 roll=texture2D(turbulence,uv*1.61);
  vec4 grit=texture2D(turbulence,uv*7.4+.15*roll.rg);
  vec4 jets=texture2D(turbulence,dir*1.53+.022*roll.rg);
  vec4 dust=texture2D(turbulence,uv*15.4+grit.rg*.31+roll.rg*.16);
  float front=tip*(.68+.56*jets.r+.23*roll.b);
  float tail=front-r;
  float gate=smoothstep(-.055,.063,tail)*(1.-smoothstep(.1,.71+.31*grain,tail));
  float weight=drive*smoothstep(.042,.146,x)*smoothstep(.32,.66,abs(dir.x))
              *(1.-smoothstep(.145,.30+.047*grain,t));
  float width=.042+(.38+.16*grain)*abs(p.x);
  float edge=(p.y+abs(p.x)*(.51-.91*r+.68*t))/width;
  edge+=1.23*(roll.b-.5)+.58*(grit.g-.5);
  float ridge=bell((edge-.15)/(.38+.45*grain));
  float curtain=bell((edge+.49)/(1.+.48*grain));
  float leading=bell((tail-.022)/(.071+.14*grain));
  float clumps=smoothstep(.32,.74,.56*roll.b+.26*grit.b+.27*dust.a);
  float billow=curtain*(.24+.83*clumps)+ridge*.44;
  float mass=weight*gate*min(1.,billow);
  float spray=bell((r-front*1.14)/(.028+.31*front))*smoothstep(.52,.8,jets.g+.21*grit.b);
  spray*=weight*(1.-.58*grain)*(.38+.89*dust.a);
  float glints=weight*bell((edge-.75)/1.46)*gate*smoothstep(.7,.93,dust.b+.23*grit.b);
  vec3 color=mix(kickBed,kickRim,clamp(.12+.35*edge+.62*roll.r+.33*clumps,0.,1.));
  color=mix(color,kickFleck,clamp((.34+.41*leading)*ridge+.21*grit.a,0.,1.));
  float flash=bell((t-.023)/.023)*bell(r/.133)*drive*smoothstep(-.01,.044,x-p.y);
  ray-=q/axis*mass*(.12+.16*leading);
  float sparks=spray*(.47+.66*clumps)+glints+.88*flash+.22*mass*leading;
  return vec4(color*mass+kickFleck*sparks,1.-min(1.,mass+.37*spray+.26*glints));
}

// A pair of breaking sheets explodes from the planted toe. Project the
// foam along fixed bearings so long jets stay coherent as they separate.
vec4 seaRush(inout vec2 ray, vec2 axis, float t, float power){
  vec2 q=(st-toe)*axis/waterShape;
  float x=abs(q.x);
  float r=length(q);
  vec2 dir=q/max(.001,r);
  float drive=sqrt(power);
  float reach=(.025+t*(6.9-8.*t))*(.8+.28*drive);
  float side=smoothstep(.028,.093,x)*smoothstep(.19,.54,abs(dir.x));
  float weight=drive*side*(1.-smoothstep(.155,.32,t));
  vec2 uv=vec2(q.x-sign(q.x)*t*2.6,q.y-t*1.6);
  vec4 swell=texture2D(turbulence,uv*1.93);
  vec4 lace=texture2D(turbulence,uv*6.8+.14*swell.rg);
  vec2 bearing=dir+.025*(swell.rg-.5)+vec2(0.,.09*r);
  vec4 grain=texture2D(turbulence,bearing*1.24);
  vec4 fine=texture2D(turbulence,bearing*3.4);
  float tip=reach*(.66+.54*grain.b+.23*fine.r);
  float tail=tip-r;
  float gate=smoothstep(-.08,.045,tail)*(1.-smoothstep(.13,.79,tail));
  // The rising edge curls outwards, leaving the centre of the wake open.
  float width=.035+.43*x;
  float arc=x*(.32+.62*x-2.7*t);
  float edge=(q.y-arc)/width+.72*(swell.b-.5)+.53*(grain.r-.5);
  float crest=bell((edge-.27)/.41);
  float body=bell((edge+.72)/1.18);
  vec4 bubbles=texture2D(turbulence,uv*19.+lace.rg*.19);
  float foam=smoothstep(.4,.96,.31*lace.a+.5*swell.b+.32*lace.b+.4*bubbles.b);
  float spray=bell((edge-.64)/1.02)*foam;
  float ribs=bell((edge+1.78)/.26)*smoothstep(.13,.63,swell.g);
  float white=clamp(crest*(.52+.89*foam)+spray+.78*ribs,0.,1.);
  float sheet=gate*weight;
  ray-=sheet*body*(q*(.24+.16*crest)+.036*(swell.rg-.5))/axis;
  vec3 water=mix(vec3(.004,.075,.23),vec3(.04,.83,.99),clamp(.46+.42*edge+.68*swell.r,0.,1.));
  vec3 tint=mix(water,vec3(.95,1.,1.),white);
  float alpha=sheet*min(1.,1.08*body+white);
  // Faster spouts punch through the lip and split into flying streaks.
  float jets=bell((r-tip*1.08)/(.031+.27*tip))*smoothstep(.52,.78,grain.r+.19*fine.b);
  jets*=weight*smoothstep(-.7,.32,dir.y)*(.18+.55*fine.a+.72*foam);
  float flash=bell((t-.03)/.031)*bell(r/.146)*drive*smoothstep(.0,.067,x-q.y);
  vec3 light=vec3(.48,.94,1.)*(.36*sheet*white+1.06*flash+jets);
  return vec4(tint*alpha+light,1.-alpha);
}

// Keep surface debris separate from the air displaced by the runner.
vec4 pushOff(inout vec2 ray){
  float t=launch.x, power=launch.y;
  vec2 axis=vec2(max(.72,aspect),1.);
  if(kickShape.x>.1) return terrainRush(ray,axis,t,power);
  if(asphalt>.5) return groundRush(ray,axis,t,power);
  if(seaKick>.5) return seaRush(ray,axis,t,power);
  // Stops away from the surface displace the air without a foot strike.
  vec2 q=(st-center)*axis;
  float drag=power*bell(length(q)/(.12+2.8*t))*(1.-smoothstep(.04,.24,t));
  ray-=(st-center)*.27*drag;
  return vec4(0.,0.,0.,1.);
}

// Perspective makes each strand accelerate from the vanishing point to
// the edge. The phase is accumulated distance, independent of the shutter
// and of the short-lived wave. Keep a clear lane for the next turn.
vec3 passingAir(vec2 delta){
  vec2 p=delta*vec2(max(.72,aspect),1.);
  float r=max(.001,length(p));
  vec2 bearing=p/r;
  vec4 lanes=texture2D(turbulence,bearing*2.73+.05);
  vec4 fibre=texture2D(turbulence,bearing*5.3+.39);
  float cycle=slipstream.x;
  float z=.148/r;
  float sweep=fract(z+cycle+floor(lanes.b*6.)/6.);
  float sparks=fract(z*.75+cycle+floor(fibre.g*5.)/5.);
  float line=bell((sweep-.45)/.114)*smoothstep(.58,.89,lanes.r);
  float spark=bell((sparks-.43)/.058)*smoothstep(.62,.91,fibre.b);
  float near=smoothstep(.13,.55,r)*smoothstep(.12,.55,abs(bearing.x));
  float amount=slipstream.y+slipstream.z*.94;
  vec3 tint=mix(vec3(1.,.60,.19),vec3(.12,.81,1.),energy);
  tint=mix(tint,vec3(.66,.42,1.),slipstream.w);
  return near*amount*(tint*line*1.55+mix(tint,vec3(1.),.68)*spark);
}

// RGB is scattered light, alpha is transmission through the pressure front.
// Displace the sample ray before the shutter integrates the scene.
vec4 crossBarrier(inout vec2 ray){
  // Keep the front in view on tall screens without stretching the runner.
  vec2 axis=vec2(mix(aspect,1.,.64*(1.-smoothstep(.45,1.,aspect))),1.);
  vec2 origin=mix(center,focus,.27);
  vec2 q=(st-origin)*axis;
  float r=length(q);
  vec2 dir=q/max(.0001,r);
  float sides=abs(dir.x);
  float edge=smoothstep(.045,.56,r);
  float hot=step(2.5,tier);
  vec3 tint=tier<1.5 ? vec3(1.,.49,.12) : tier<2.5 ? vec3(.08,.75,1.)
            : tier<3.5 ? vec3(.41,.43,1.) : vec3(.86,.19,.72);
  vec3 pearl=mix(tint,vec3(1.),.69);
  float t=release>0. ? pulseAge : 0.;
  float flash=release*(1.-smoothstep(.035,.22,t));
  // Draw light inward along the shoulders. Keep the centre clear when
  // the runner is rendered into the exposure at relativistic speed.
  float x=abs(q.x), y=abs(q.y);
  float throat=.036+.083*(1.-charge);
  float squeeze=bell((x-throat-.32*y)/.024)*exp(-y*11.);
  vec3 light=tint*charge*(.46*squeeze+.39*exp(-r*11.));
  float transmission=1.-charge*(.23+.49*edge);
  // Converging filaments load the shoulders before the barrier opens.
  vec4 seeds=texture2D(turbulence,dir*1.81+.17*tier);
  float inward=bell((r-(1.-charge)*(.36+.64*seeds.g)-.058)/(.032+.16*r));
  light+=pearl*charge*inward*smoothstep(.51,.85,seeds.b)*sides;
  if(release>0.){
    // The sides roll back first. The noise field travels with the shell
    // so its eddies grow out of the initial rupture rather than flicker.
    float radius=.048+t*(1.16+.24*tier)+t*t*1.4;
    float k=r/radius;
    vec2 uv=dir*(.36+.14*k)+vec2(.29*t,-.19*t)+tier*.29;
    vec4 cloud=texture2D(turbulence,uv);
    vec4 fine=texture2D(turbulence,uv*3.2+cloud.rg*.085);
    float eddy=(cloud.b-.5)*.16+(fine.b-.5)*.064;
    // Vapour peels back along a cone. At the next threshold, the two
    // banks open like a bow wave. Light splits along a near-vertical seam.
    float d=k-.57-.48*sides*sides;
    if(tier<1.5) d=(x+.46*y+.18*q.y)/radius-.88;
    if(tier==3.) d=(x-.53*y)/radius-.82;
    if(tier==4.) d=k-.93-.19*sin(2.*atan(dir.y,dir.x+.00001)+t*6.+k*2.);
    d-=eddy;
    float wings=tier>2.5 ? 1. : smoothstep(.16,.86,sides);
    float crest=bell(d/.068)*wings;
    float mist=bell((d+.11)/.295)*wings;
    float fold=bell((d-.13)/.24)*wings;
    float open=smoothstep(.025,.115,r);
    // The runner punches through the compressed air first. A fast spray
    // of torn filaments outruns the slower, rolling shock front. Wait for
    // the time rift to open before sending the last spray into space.
    float age=max(0.,t-(tier==4. ? .18 : 0.));
    float punch=smoothstep(0.,.035,age)*(1.-smoothstep(.16,.34,age));
    float reach=age*(5.03+.48*tier+2.6*age);
    // A low wedge clears the street at Mach 1. The second bow curls
    // upward, then splits into four diagonal fans at light speed.
    float bank=smoothstep(.38,.80,sides)*(.52+.48*bell((dir.y+.29)/.34));
    if(tier==2.) bank=.36+.64*bell((abs(dir.y)-.49)/.29);
    if(tier==3.) bank=.32+.68*bell((abs(dir.y)-.69)/.26);
    if(tier==4.) bank=.75+.25*sin(4.*atan(dir.y,dir.x+.00001)+r*3.);
    float front=reach*(.55+.61*seeds.g+.34*cloud.b)*(.68+.38*bank);
    float crown=bell((r-front)/(.038+.22*front));
    float jet=bell((r-front*.88)/(.03+.43*front));
    vec4 grain=texture2D(turbulence,dir*2.4+tier*.32);
    vec4 flecks=texture2D(turbulence,uv*8.7+fine.rg*.23);
    float tear=smoothstep(.58,.87,seeds.b+.23*grain.r);
    float attack=punch*open*bank;
    float vapour=crown*smoothstep(.26,.89,.53*cloud.g+.36*fine.b+.29*flecks.b);
    ray-=(st-origin)*attack*(.14*crown+.11*jet);
    transmission*=1.-attack*(.52*jet+.15*edge);
    light+=attack*(mix(tint,pearl,fine.r)*vapour+pearl*jet*tear*(.45+1.5*grain.a));
    // A rippling lip holds the force of the blast between the long rays.
    float lip=bell((r-reach*(.56+.23*bank+.19*eddy))/(.015+.098*reach));
    light+=attack*lip*(.18+.65*flecks.g)*tint;
    ray-=(st-origin)*release*open*(.16*crest+.14*mist+.24*flash);
    transmission*=1.-release*(.47*fold+.28*edge);
    float lace=.17+.83*smoothstep(.21,.86,fine.r+.21*cloud.a);
    vec3 fringe=tier==3. ? vec3(.04,.81,1.) : tier==4. ? vec3(.29,.21,1.) : tint;
    float echo=bell((d+.19+eddy)/.036)*wings;
    light+=release*open*(pearl*crest*lace*.78+fringe*echo*cloud.a*.64+
      mix(tint,fringe,cloud.r)*mist*(.11+.36*cloud.g));

    // Narrow streaks detach at different speeds along fixed bearings.
    // Use the same mip-filtered field for very small screens.
    float needle=smoothstep(.69,1.,grain.g);
    float head=(.12+t*(.83+2.8*grain.b))*(.55+.63*sides);
    // After light speed the fine glints flow back against the outward front.
    if(tier==3.) head=max(0.,1.18-t*(.82+1.62*grain.b));
    float tail=bell((r-head)/(.032+.145*head))*smoothstep(0.,.12,head);
    light+=release*open*(mix(tint,pearl,.42)*needle*tail*.84+tint*grain.a*mist*.15);
    // A short horizontal caustic marks the crossing itself. At light
    // speed a second, vertical image opens into the star field.
    float flare=bell(y/(.002+.014*x))*exp(-x*3.6);
    flare+=hot*.75*bell(x/(.002+.02*y))*exp(-y*4.);
    light+=flash*(pearl*(1.18*flare+.35*exp(-r*14.))+.66*tint*exp(-x*2.-y*24.));
  }
  return vec4(light,transmission);
}
`
