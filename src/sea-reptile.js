import { BufferGeometry, Float32BufferAttribute } from 'three'
import { clamp, random } from './rules.js'
import { shoreDistance, surfaceKind } from './terrain.js'
import { smooth } from './motion.js'

// A curling sheet of water. Neighbouring sheets have different heights,
// widths, opening times and outward speeds. The last row is the foam lip.
function waterSheet() {
  const points=[]
  function point(i,j) {
    const u=i/8, v=j/4, crest=1+.12*Math.sin(9*i)+.09*Math.cos(2.3*i)
    return [(u-.5)*(1.18-.4*v), v*crest, .29*v+.67*v*v+.19*Math.sin(7*i)*v]
  }
  for (let i=0;i<8;i++) for (let j=0;j<4;j++) {
    const a=point(i,j), b=point(i+1,j), c=point(i,j+1), d=point(i+1,j+1)
    points.push(...a,...c,...b,...b,...c,...d)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.computeVertexNormals()
  return g
}
export const reptileGeometry={waterSheet:waterSheet()}

// Lake swimmers are non-solid. Leave rivers and shallow channels clear.
export function populateLake(tile) {
  if (!tile.grid?.inland) return
  const r=random(tile.i+174,tile.j-716)
  for (let i=0;i<6;i++) {
    const x=tile.x+36*r()-18,z=tile.z+40*r()-20
    if (shoreDistance(tile.grid,x,z)<22 || surfaceKind(tile,x,z)!=='lake') continue
    tile.swimmers=[{type:'beast',lake:true,tile,x,y:0,z,offset:r()*15,color:0x246063,h:6}]
    return
  }
}

export function waterMotion(f,mach) {
  f.mode=mach<1 && !f.direct ? 'dive' : mach<3 ? 'surge' : mach<10 || f.reduced ? 'breach' : 'throw'
  const scale=f.reduced ? .52 : 1
  if (f.mode==='throw') return
  const dive=f.mode==='dive', surge=f.mode==='surge'
  f.vy=(dive ? 6 : surge ? 5 : 11+Math.min(10,mach)*.24)*scale
  const drag=Math.min(dive ? .28 : .63,(f.reduced ? 10 : 22)/Math.hypot(f.vx,f.vz))
  f.vx*=drag
  f.vz*=drag
  f.spin*=.54
}

export function swimPose(o,f) {
  const t=f.age, u=clamp(t/f.duration), arch=Math.sin(Math.PI*u)
  if (f.mode==='throw') {
    // The head breaks the surface first. The tail stays in the water
    // until the full length of the trunk has cleared it.
    const turn=f.rate*(t-.13*smooth(0,.26,t))
    f.pitch=(f.flip ? turn : f.pitch)+.67*Math.sin(Math.PI*clamp(t/.43))
    if (!f.flip) f.roll=turn
    f.drag=1-smooth(.09,.45,t)
  } else {
    const scale=f.reduced ? .53 : 1
    f.tuck=arch*scale
    f.roll=f.side*arch*(f.mode==='surge' ? .85 : .44)*scale
    f.pitch=arch*scale*(f.mode==='breach' ? 1.04-1.42*u : f.mode==='dive' ? -.65 : .23)
    f.drag=arch*.84
    if (f.mode==='dive') f.dip=smooth(0,.37,u)*7.8
  }
}

export function submerge(f,t) {
  const deep=f.mode==='throw' || f.mode==='dive'
  const duration=deep ? 1.72 : f.mode==='breach' ? 1.23 : .87
  const depth=deep ? 7.8 : f.mode==='breach' ? 4.7 : 1.4
  const sink=f.mode==='dive' ? 1 : smooth(0,.24,t)
  f.dip=depth*sink*(1-smooth(.34,1,t/duration))-.49*Math.sin(t/duration*Math.PI*3)*smooth(.5,.85,t/duration)
  return duration
}

function droplet(wave,r,x,y,z,vx,vy,vz,d) {
  const drop=wave.chip(x,y,z,vx,vy,vz,d,d*(1.25+r()),d,r()<.5 ? 0x8ce8ff : 0xeaffff,r,0,'stone')
  drop.bounce=false
  drop.life=Math.min(1.8,.5+Math.max(0,vy)*.067)
}

// Shed water from the tail and flippers along the actual rotating torso.
export function shedWater(wave,o,f,dt) {
  if (f.reduced || f.mode==='dive' || f.age>1.45) return
  f.drops=(f.drops||0)+dt*(f.age<.43 ? 56 : 16)
  while (f.drops>=1) {
    f.drops--
    const r=f.spray, s=Math.sin(o.yaw), c=Math.cos(o.yaw)
    const tail=r()<.48, x=tail ? 0 : (r()<.5 ? -4 : 4)*o.size, z=(tail ? 8 : 4*r()-2)*o.size
    const X=x*Math.cos(f.roll), Y=x*Math.sin(f.roll)
    const Z=z*Math.cos(f.pitch)+Y*Math.sin(f.pitch)
    const y=o.y+Y*Math.cos(f.pitch)-z*Math.sin(f.pitch)
    droplet(wave,r,o.x+X*c+Z*s,Math.max(.2,y),o.z-X*s+Z*c,
      .36*f.vx+5*r()-2.5,2+r()*4,.36*f.vz+5*r()-2.5,.14+r()*.3)
  }
}

export function entryStyle(f) {
  if (Math.sin(f.pitch)<-.56) return 'head'
  if (Math.abs(Math.sin(f.roll)*Math.cos(f.pitch))>.55) return 'side'
  return 'belly'
}

export function splash(wave,world,o,f,landing) {
  const r=f.spray, style=landing ? entryStyle(f) : 'wake'
  const strength=(f.mode==='throw' ? 1 : f.mode==='breach' ? .76 : f.mode==='surge' ? .44 : .26)*
    (landing ? 1 : .66)*(f.reduced ? .4 : 1)*Math.sqrt(o.size)
  const offset=style==='head' ? -6*Math.cos(f.pitch)*o.size : 0
  const x=o.x+Math.sin(o.yaw)*offset, z=o.z+Math.cos(o.yaw)*offset
  const angle=o.yaw+(style==='side' ? Math.sign(Math.sin(f.roll))*Math.PI/2 : 0)
  return impactSplash(wave,world,x,z,angle,style,strength,f.reduced,r)
}

export function impactSplash(wave,world,x,z,angle,style,strength,reduced,r) {
  const reach=Math.max(1,shoreDistance(world.at(x,z)?.grid,x,z)-.7)
  const sheets=[]
  const count=reduced ? 5 : 19
  for (let i=0;i<count;i++) {
    const a=2*Math.PI*(i+r()*.35)/count
    const lobe=style==='head' ? 1 : style==='side' ? .12+.88*Math.max(0,Math.cos(a)) :
      .21+.79*Math.abs(Math.sin(a))
    const height=(style==='head' ? 15 : style==='side' ? 12 : 7.8)*strength*lobe*(.57+r()*.7)
    const width=(style==='head' ? 6.3 : 12)*strength*(.57+.45*r())*(.48+.52*lobe)
    sheets.push({a:a+angle,height,width,delay:r()*.11,
      drift:.73+.32*lobe+r()*.19, foam:.4+.9*r(), life:.57+.52*r()})
  }
  if (wave.splashes.length>=18) wave.splashes.shift()
  const burst={x,z,reach,sheets,style,strength,time:wave.time}
  wave.splashes.push(burst)
  for (let i=0;i<(reduced ? 5 : 12+55*strength);i++) {
    const jet=sheets[i%count], s=Math.sin(jet.a), c=Math.cos(jet.a)
    const kick=jet.width*(.8+r()*1.2)
    droplet(wave,r,x+s*1.9,.23,z+c*1.9,s*kick,Math.sqrt(68*jet.height)*(.66+r()*.62),c*kick,
      (.22+.56*r())*Math.sqrt(strength))
  }
  return burst
}

// A steep dive or a wing-like flipper can touch the surface well before
// the centre of mass. Emit only one main impact for the entire body.
export function touchWater(wave,world,o,f) {
  if (f.entered || f.vy>=0 || f.mode!=='throw') return
  const downward=Math.max(0,-7*Math.sin(f.pitch)-3*Math.cos(f.pitch)*Math.cos(f.roll),
    5*Math.abs(Math.sin(f.roll)*Math.cos(f.pitch)))
  if (o.y>downward*o.size) return
  f.entered=true
  return splash(wave,world,o,f,true)
}

export function drawSplashes(batch,wave) {
  for (const burst of wave.splashes) {
    const {x,z,reach,strength,sheets}=burst
    const t=wave.time-burst.time
    for (const {a,height,width,delay,drift,foam,life} of sheets) {
      const age=t-delay
      if (age<0) continue
      const s=Math.sin(a), c=Math.cos(a)
      const u=clamp(age/life)
      const h=height*4*u*(1-u)
      const radius=Math.min(reach,.85+age*width*.82)
      if (h>.06 && radius<reach) {
        batch.put('waterSheet',x+radius*s,.025,z+radius*c,(radius+1.26)*10.5/sheets.length,h,
          Math.min(reach-radius,width*(.24+age*.62)),0x51bde2,a)
      }
      const r=(1+Math.sqrt(age)*12)*strength*drift
      const fade=(1-smooth(.44,1.92+delay*4,age))*strength
      if (fade<.02 || r>=reach) continue
      batch.put('stone',x+s*r,.08,z+c*r,7.9*r/sheets.length,.36*fade,1.41*fade*foam,0xc7f9ff,a)
      if (foam>.64) {
        const inner=r*(.32+.33*life)
        batch.put('stone',x+s*inner,.11,z+c*inner,3.5*fade*foam,.52*fade,1.5*fade,0xa1e5fb,a+.5)
      }
    }
  }
}
