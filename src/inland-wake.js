import { freshTint } from './ocean.js'

// Same cross sections as the offshore breakers. The front now propagates
// outwards from the shoe, with a steep leading edge and a trailing roller.
export const surgeVertex = `
attribute vec3 shape;
attribute vec2 across;
attribute vec4 surge;
uniform float time, travel, height, power, boost, drive;
uniform sampler2D waves;
varying vec3 pos;
varying vec4 front;
varying vec4 foam;
void main(){
  float side=shape.z, back=-shape.y, radius=surge.x;
  float spray=max(0.,shape.x-3.);
  float u=shape.x>2.5 ? 1. : shape.x;
  float phase=shape.y+travel*1.22+side*13.;
  // The carrying wave changes slowly. Each side cuts a different path
  // through the wave field, with smaller chop running down the lip.
  vec2 drift=vec2(.045,.019*side)*(shape.y+.46*travel)+vec2(.31*side,.09*u-.054*time);
  vec3 swell=textureLod(waves,drift,3.).rgb-.5;
  vec2 uv=vec2(phase*.079+side*.23,.27*u-.16*time+side*.031*phase);
  vec3 noise=textureLod(waves,uv+.055*swell.rg,2.).rgb-.5;
  float build=smoothstep(.1,1.52,radius);
  float energy=position.y*height*power;
  float force=.87+.36*swell.b+.23*noise.b;
  // Let the faster crests build farther out, leaving a low trough
  // between them for the runner, scarf and light trails.
  float fan=max(drive,boost)*smoothstep(.45,2.6,back);
  float h=energy*(.12+.88*build)*force;
  h*=mix(1.,.36+.64*smoothstep(.5,3.,back),drive);
  float crest=radius*(1.+.068*swell.g+.046*noise.g);
  float width=min(crest*(.97-.14*fan),1.6+.42*radius);
  float outer=max(0.,u-1.);
  float x=crest+width*(u-1.)*(u>1. ? .82 : 1.);
  float inner=smoothstep(0.,.94,u);
  float secondary=smoothstep(0.,.3,u)*(1.-smoothstep(.32,.72,u));
  float curl=inner*inner+.21*secondary*(1.+1.3*noise.r+.6*swell.g);
  // The inside roller is close to the camera on tight turns. Reserve
  // the extra lift for the outside lip, even on a narrow screen.
  curl*=mix(1.,.58+.42*smoothstep(.37,.91,u),min(fan,1.));
  // Let spray carry the peaks above eye level instead of a solid face.
  float lip=h-.59*max(0.,h-2.1);
  lip*=1.+.13*drive*smoothstep(2.,4.3,back);
  lip*=1.+.19*drive*noise.r;
  float y=lip*curl*(1.-smoothstep(.0,.86,outer));
  // Tilt the crown outwards as it rolls over, then tear off a fine sheet.
  x+=h*(.23*smoothstep(.63,1.,u)+.11*noise.r)*(1.-smoothstep(0.,.85,outer));
  if(shape.x>2.5){
    // Stretch the broken sheet out and up, well clear of the shoe.
    float plume=drive*smoothstep(.65,2.4,back);
    x+=h*spray*(.78+.38*noise.g+.92*plume);
    y=.93*lip+spray*h*(.68+.41*noise.r+plume*(.78+.54*noise.b-.46*spray));
  }
  pos=vec3(position.x,y-.018,position.z)+vec3(across.x,0.,across.y)*x;
  // Foam blown off the lip travels slower than the water under it.
  front=vec4(shape.x>2.5 ? phase-travel : phase,shape.x,surge.y,surge.w);
  // A step aerates water beside one shoe without rocking either bank.
  float kick=max(0.,side*surge.z)*(1.-smoothstep(.7,3.2,back));
  foam=vec4(force,energy,back,kick);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
}`

export const surgeFragment = `
uniform sampler2D waves;
uniform float time, age, blueHour, boost, drive;
uniform vec3 sun, high, low, hero;
varying vec3 pos;
varying vec4 front;
varying vec4 foam;
${freshTint}
void main(){
  float u=front.y, flow=front.z, energy=foam.y;
  if(energy<.008) discard;
  vec2 drift=vec2(.126*front.x,.56*(u>2.5 ? 1. : u)-.32*time);
  vec4 roll=texture2D(waves,drift);
  vec4 eddy=texture2D(waves,drift*vec2(2.2,1.7)+.13*roll.rg+vec2(.06*time,.1*front.x));
  vec4 fleck=texture2D(waves,drift*vec2(6.5,4.)+.16*eddy.rg);
  float surge=.50*roll.b+.32*eddy.b+.18*fleck.b+.22*(foam.x-.83);
  float strength=smoothstep(.01,.29,energy)*smoothstep(.01,.76,foam.z);
  if(u>2.5){
    float rise=u-3.;
    vec2 q=vec2(front.x*.91,rise*(.62+.49*drive)-time*1.5);
    vec4 spray=texture2D(waves,q+.08*roll.rg);
    vec4 drops=texture2D(waves,q*vec2(5.8,4.2)+spray.rg*.056);
    float mist=smoothstep(.2,.62,surge-.61*rise+.55*(spray.b-.5));
    float spot=smoothstep(.48,.82,.67*drops.b+.33*spray.b+.32*drops.a);
    float cover=mist*.46+spot*smoothstep(.20,.61,surge-.36*rise);
    // Narrow jets shear off the crest. Break them into separated
    // flecks towards the tip so the skyline stays visible through them.
    vec2 stream=vec2(front.x*1.72+rise*.36,rise*.49-time*.48);
    vec4 jets=texture2D(waves,stream+.038*spray.rg);
    float jet=.47*jets.b+.21*spray.b+.22*drops.b+.10*drops.a;
    float shards=smoothstep(.40,.66,jet-.36*rise);
    cover=mix(cover,shards+.17*mist+.35*spot*(1.-rise),drive);
    float fade=smoothstep(.0,mix(.15,.055,drive),rise)*(1.-smoothstep(.49,1.,rise));
    gl_FragColor=vec4(.84,.98,1.,strength*fade*min(1.,cover));
    return;
  }
  vec3 point=pos+vec3(hero.x,0.,hero.z);
  vec3 eye=normalize(cameraPosition-point);
  vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
  normal=normalize(normal+vec3((eddy.rg-.5)*.44+(fleck.rg-.5)*.29,0.).xzy);
  vec3 ray=reflect(-eye,normal);
  float facing=clamp(dot(eye,normal),0.,1.);
  float fresnel=pow(1.-facing,4.);
  vec3 sky=mix(low,high,smoothstep(.035,.54,abs(ray.y)));
  sky=mix(sky,vec3(.22,.43,.68),blueHour);
  float deep=smoothstep(.1,mix(37.,16.,flow),front.w);
  vec3 water=freshTint(flow,deep);
  float rim=1.-abs(u-1.);
  float film=smoothstep(.24,.99,rim);
  float light=clamp(.42*normal.y+.4*roll.b+.5*eddy.b,.2,1.);
  water*=.57+.48*light;
  water+=vec3(.036,.28,.20)*film*(.33+light);
  water=mix(water,sky,(.12+.55*fresnel)*(1.-.38*flow));
  water+=vec3(1.,.92,.72)*pow(max(0.,dot(ray,sun)),200.);
  float lace=.45*eddy.a+.36*fleck.a+.19*roll.a;
  float peak=smoothstep(.81,1.22,rim+.95*(surge-.51)+.42*(lace-.39));
  float bubbles=smoothstep(.53,.87,.63*surge+.54*lace+.1*fleck.b);
  float white=peak*(.42+.54*surge+.22*lace)+.74*bubbles*smoothstep(.05,.29,u);
  // Two broken foam lines run along the inner roller and the lip.
  float ridge=abs(u-.39+.09*(eddy.g-.5)+.12*(roll.r-.5));
  float streak=(1.-smoothstep(.02,.14,ridge))+.65*smoothstep(.6,.97,rim);
  white+=max(drive,boost)*streak*smoothstep(.24,.74,.54*lace+.62*surge);
  // Draw long strands of entrained air down the face of the wake.
  vec2 slip=vec2(.036*front.x,u*1.1-.24*time)+.046*roll.rg;
  vec4 veins=texture2D(waves,slip);
  float stream=smoothstep(.48,.84,veins.b+.42*veins.a+.17*fleck.g);
  white+=drive*(.53*stream*film+.27*smoothstep(.82,1.,rim+.13*eddy.g));
  water+=drive*vec3(.02,.14,.20)*film*(.42+veins.b);
  white+=foam.w*(1.-smoothstep(.38,.82,u))*(.24+.48*lace);
  vec3 col=mix(water,vec3(.88,.985,1.),clamp(white,0.,1.));
  float alpha=strength*smoothstep(-.01,.17,pos.y+.098*(eddy.b-.5));
  gl_FragColor=vec4(col,alpha*(1.-smoothstep(1.18,1.89,u)));
}`
