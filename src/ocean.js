import * as T from 'three'
import { clamp, random } from './rules.js'

// One seamless wave field for all tiles. Integer wave vectors close exactly
// on the texture boundary. Pack surface slopes, height and foam cell edges
// together so mip filtering also quiets the glitter near the horizon.
let field
export function waveTexture() {
  if (field) return field
  const size = 256, mask = size - 1
  const pixels = new Uint8Array(size * size * 4)
  const rng = random(709, 34)
  const sine = Float32Array.from({ length: size }, (_, k) => Math.sin(k * 2 * Math.PI / size))
  const waves = Array.from({ length: 64 }, (_, k) => {
    const angle = (rng() - .5) * 1.95
    const length = 3 * 12 ** (k / 64)
    return { u: Math.round(length * Math.sin(angle)), v: Math.round(length * Math.cos(angle)),
      phase: Math.floor(rng() * size), weight: 1 / length }
  })
  const centers = Float32Array.from({ length: 16 * 16 * 2 }, rng)
  const byte = value => Math.round(255 * clamp(value))
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let height = 0, dx = 0, dz = 0
      for (const { u, v, phase, weight } of waves) {
        const index = u*x + v*y + phase
        const slope = sine[(index + size/4) & mask] * weight
        height += sine[index & mask] * weight
        dx += u * slope
        dz += v * slope
      }
      let first = 10, second = 10
      for (let j = (y >> 4) - 1; j <= (y >> 4) + 1; j++)
        for (let i = (x >> 4) - 1; i <= (x >> 4) + 1; i++) {
          const k = 2 * ((i & 15) + 16 * (j & 15))
          const d = (i + centers[k] - x/16) ** 2 + (j + centers[k+1] - y/16) ** 2
          second = Math.min(second, Math.max(first, d))
          first = Math.min(first, d)
        }
      const p = 4 * (y * size + x)
      pixels[p] = byte(.5 + .043 * dx)
      pixels[p + 1] = byte(.5 + .043 * dz)
      pixels[p + 2] = byte(.5 + .20 * height)
      pixels[p + 3] = byte(1 - 3.2 * (Math.sqrt(second) - Math.sqrt(first)))
    }
  field = new T.DataTexture(pixels, size, size)
  field.wrapS = field.wrapT = T.RepeatWrapping
  field.magFilter = T.LinearFilter
  field.minFilter = T.LinearMipmapLinearFilter
  field.generateMipmaps = true
  field.needsUpdate = true
  return field
}

export const swellShader = `
uniform float clock;
uniform vec3 hero;
float swell(vec2 p, float shore) {
  vec2 offset=p-hero.xz;
  float weight=smoothstep(1.,19.,shore)*smoothstep(38.,156.,dot(offset,offset));
  return weight*(.21*sin(dot(p,vec2(.094,.158))-.94*clock)
                +.13*sin(dot(p,vec2(-.17,.137))-1.13*clock)
                +.09*sin(dot(p,vec2(.063,-.261))-1.34*clock));
}`

// Both the undisturbed surface and the displaced water use the same palette.
export const freshTint = `
vec3 freshTint(float flow, float deep){
  vec3 shallow=mix(vec3(.17,.79,.70),vec3(.26,.83,.61),flow);
  vec3 water=mix(shallow,mix(vec3(.025,.33,.56),vec3(.02,.47,.44),flow),deep);
  return water;
}`

export const oceanShader = `
uniform sampler2D waves;
uniform vec3 high, low, sun, travel;
uniform float clock;
${freshTint}

float sandGrain(vec2 p){
  vec3 grain=fract(floor(p.xyx*37.)*vec3(.1031,.103,.0973));
  grain+=dot(grain,grain.yzx+33.33);
  return fract((grain.x+grain.y)*grain.z)-.5;
}

float footWake(vec4 chop, vec4 ripple){
  // Two short, broken fans of white water peel away behind the feet.
  vec2 behind=hero.xz-world.xz;
  if(dot(behind,behind)<36. && hero.y<1.6){
    float speed=length(travel.xz);
    vec2 dir=travel.xz/max(.001,speed);
    float back=dot(behind,dir);
    float side=abs(dot(behind,vec2(-dir.y,dir.x)));
    float line=abs(side-.15-.33*back+.25*(chop.b-.5));
    float wake=(1.-smoothstep(.04,.27+.05*max(0.,back),line))
              *smoothstep(-.23,.18,back)*(1.-smoothstep(.3,5.,back));
    wake*=smoothstep(.025,.22,speed)*(1.-smoothstep(.94,1.6,hero.y));
    return wake*(.36+.53*ripple.a+.48*ripple.b);
  }
  return 0.;
}

// The lateral coordinate follows each meander. Advection runs toward -Z,
// then slows and spreads into short wind ripples in the mouth of the lake.
vec3 inlandWater(vec3 ground, out float glow){
  vec2 p=world.xz;
  float flow=stream.x;
  vec2 bedUV=p/53.;
  vec4 bed=texture2D(waves,bedUV);
  float edge=shore+1.55*(bed.g-.5)+.21*sin(1.7*clock+bed.b*5.);
  vec3 gravel=mix(vec3(.48,.41,.29),vec3(.82,.76,.54),bed.b);
  float speck=sandGrain(p*.16)*(1.-smoothstep(6.,26.,distance(world,cameraPosition)));
  gravel*=1.+.27*speck-.27*smoothstep(-3.5,.4,edge);
  vec3 bank=mix(ground,gravel,smoothstep(-11.,-2.,edge));
  glow=0.;
  if(edge< -1.) return bank;

  vec2 current=vec2(stream.y+2.5*bed.g+.65*sin(.23*p.y+.11*p.x),
                    p.y+clock*4.+4.*bed.r+1.3*sin(stream.y*.73));
  vec4 streak=texture2D(waves,current/vec2(6.,29.));
  vec4 chop=texture2D(waves,p/12.+clock*vec2(-.021,.052));
  vec4 fine=texture2D(waves,p/3.8+clock*vec2(.035,-.08)+.04*chop.rg);
  vec2 slope=(chop.rg-.5)*.21+(fine.rg-.5)*.1+flow*(streak.rg-.5)*.42;
  vec3 normal=normalize(vec3(-slope.x,1.,-slope.y));
  vec3 view=normalize(cameraPosition-world);
  vec3 ray=reflect(-view,normal);
  float fresnel=pow(1.-clamp(dot(view,normal),0.,1.),4.);
  float deep=smoothstep(.1,mix(37.,16.,flow),edge+3.*(bed.b-.5));
  vec3 water=freshTint(flow,deep);
  water*=.85+.26*bed.g+.31*(chop.b-.5);
  water=mix(gravel,water,smoothstep(-.3,4.,edge));
  vec3 sky=mix(low,high,smoothstep(.035,.54,abs(ray.y)));
  sky=mix(sky,vec3(.22,.43,.68),blueHour);
  water=mix(water,sky,(.15+.68*fresnel)*(1.-.38*flow));
  vec3 delta=ray-sun;
  float glint=exp(-dot(delta,delta)*530.);
  water+=vec3(1.,.85,.54)*glint;
  float white=smoothstep(.66,.91,streak.b+.23*(fine.a-.4)+.25*(chop.b-.48));
  float foam=flow*(.5*white+.25*streak.a*smoothstep(.58,.82,streak.b));
  foam+=.31*(1.-smoothstep(.1,.88,abs(edge)))*fine.a;
  glow=clamp(.65*glint+.31*foam,0.,.8)*smoothstep(0.,2.,edge);
  return mix(bank,mix(water,vec3(.91,1.,.98),min(1.,foam)),smoothstep(-.65,.55,edge));
}

// Wind ripples travel obliquely across slower swells. The texture stores
// derivatives in its own axes, so rotate them back before reflecting the sky.
vec3 ocean(vec3 ground, out float glow){
  vec2 p=world.xz;
  float t=clock;
  mat2 crosswind=mat2(.8,.6,-.6,.8);
  vec4 longWave=texture2D(waves,p/33.+vec2(.017,-.058)*t);
  vec4 chop=texture2D(waves,crosswind*p/10.+vec2(-.033,-.102)*t);
  vec4 ripple=texture2D(waves,p*crosswind/2.31+vec2(.061,-.18)*t+.032*longWave.rg);
  vec2 slope=(longWave.rg-.5)*.56 + (chop.rg-.5)*crosswind*.44
            +crosswind*(ripple.rg-.5)*.32;
  float crest=longWave.b*.62+chop.b*.38;
  vec4 bed=texture2D(waves,p/86.);
  float edge=shore+(bed.b-.5)*3.3;
  float wash=edge+1.26*sin(1.47*t+bed.b*3.)+.38*sin(2.26*t+bed.r*5.)
            +.77*(chop.b-.5)+.31*(ripple.b-.5);
  float deep=smoothstep(1.,35.,edge+4.*(bed.r-.5));
  vec3 view=normalize(cameraPosition-world);
  vec3 normal=normalize(vec3(-slope.x,.52+.48*(1.-deep),-slope.y));
  vec3 ray=reflect(-view,normal);
  float facing=clamp(dot(normal,view),0.,1.);
  float fresnel=.075+.79*pow(1.-facing,4.);
  vec3 sky=mix(low,high,smoothstep(.01,.60,abs(ray.y)));
  vec3 light=mix(vec3(1.,.82,.48),vec3(.61,.86,1.),blueHour);
  sky=mix(sky,vec3(.49,.69,.91)-vec3(.39,.51,.59)*smoothstep(0.,.8,abs(ray.y)),blueHour);
  vec3 delta=ray-sun;
  float r2=dot(delta,delta);
  float glitter=exp(-r2*225.)+.24*exp(-r2*26.);
  float glint=glitter*(.22+1.45*fresnel);
  vec3 sand=mix(vec3(.94,.79,.58),vec3(1.,.87,.67),bed.b);
  vec3 shallows=vec3(.13,.79,.73);
  vec3 offshore=vec3(.018,.295,.48)+blueHour*vec3(.025,.09,.115);
  vec3 water=mix(shallows,offshore,deep);
  water*=.82+.28*bed.b+.62*(crest-.45)+.58*dot(slope,sun.xz);
  water+=vec3(.09,.31,.29)*smoothstep(.57,.88,crest)*(1.+blueHour*.63);
  // Light through the thin sheet of water reveals the submerged sand.
  water=mix(sand*.89,water,smoothstep(-.5,7.5,wash+1.4*(bed.g-.5)));
  water=mix(water,sky,.83*fresnel)+light*glint;
  float foam=smoothstep(.71-.14*warp,.93-.1*warp,crest+.22*(ripple.b-.5))
            *(.34+.88*ripple.a+.28*warp)*deep;
  if(shore<19.){
    vec4 bubbles=texture2D(waves,p/5.6+.059*slope+vec2(.015,-.021)*t);
    float lace=.46*bubbles.a+.32*ripple.b+.22*chop.a;
    float swash=1.-smoothstep(.02,1.08,abs(wash-.32)-1.38*(lace-.4));
    float front=edge*1.09+2.34*t+2.7*bed.b+2.6*crest+.64*ripple.b;
    float breaker=smoothstep(.52,1.,sin(front)+.9*(lace-.42))
                 *smoothstep(.4,3.,wash)*(1.-smoothstep(4.,14.,edge));
    float froth=smoothstep(.45,.76,lace+.17*crest)*smoothstep(-.48,.24,wash)
                *(1.-smoothstep(.5,6.2,wash));
    foam=max(foam,clamp(swash*(.68+.56*lace)+breaker*(.26+1.07*lace)*smoothstep(.23,.54,crest)+froth,0.,1.));
    float wet=smoothstep(-7.,-1.3,edge+bed.g*1.4);
    vec3 beach=mix(ground,sand,smoothstep(-25.,-9.,edge));
    float detail=1.-smoothstep(5.,22.,length(world-cameraPosition));
    beach*=.93+.14*bed.g+.13*sandGrain(p)*detail*smoothstep(-25.,-9.,edge);
    beach=mix(beach,beach*vec3(.64,.61,.57)+sky*.22+light*glint*.22,wet);
    water=mix(beach,water,smoothstep(-.59,.63,wash));
  }
  foam=max(foam,footWake(chop,ripple)*smoothstep(-.3,1.,wash));
  foam=min(foam,1.);
  glow=clamp(.65*glint+(.29+.26*warp)*foam,0.,.84)*smoothstep(-1.,0.,wash);
  return mix(water,vec3(.94,1.,1.),foam);
}`
