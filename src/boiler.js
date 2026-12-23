import { clamp, random, sweep } from './rules.js'

export const axis=1.79, hoop=1.126, leverX=.93, leverZ=1.73
export const stackX=-1.565, ventX=-.316, dialY=3.274
export const ease=u=>clamp(u)**2*(3-2*clamp(u))

// Use the loading apron on the transverse street. Leave the longitudinal
// pavements to the walkers, and the opposite block to any water tower.
export function seedBoiler(tile){
  if(tile.age!==1||tile.kind!=='city')return
  const first=!tile.i&&!tile.j,r=random(tile.i+713,tile.j-259)
  if(!first&&r()>(tile.movers.some(o=>o.motor||o.type==='coach'||o.type==='coalWagon')?.25:.48))return
  const front=first||r()<.5?1:-1
  const side=tile.waterTower?Math.sign(tile.x-tile.waterTower.x):r()<.5?-1:1
  const x=tile.x+side*(first?31.2:26.4+r()*12.8)
  const o={tile,type:'boiler',x,y:.031,z:tile.z-front*12.41,front,yaw:front===1?0:Math.PI,
    w:4.84,h:4.645,d:3.82,color:0x355662,phase:r(),hit:false}
  tile.boiler=o
  tile.objects.push(o)
}

// Cross section at the closest height of the runner. The gauge, relief
// valve and funnel leave gaps between them above the cylinder.
function solids(o,y,top,visit){
  if(top>0&&y<.984)visit('boilerBody',0,0,3.93,1.92)
  const dy=Math.max(0,y-axis,axis-top)
  if(dy<hoop)visit('boilerBody',0,0,4.29,2*Math.sqrt(hoop*hoop-dy*dy))
  if(dy<.76)visit('boilerHatch',2.268,0,.29,1.4)
  if(top>2.61){
    if(y<o.h)visit('boilerFlue',stackX,0,.754,.754)
    if(y<3.45)visit('boilerValve',ventX,0,.52,.52)
    if(y<3.68)visit('boilerDial',leverX,.31,.812,.671)
  }
  if(top>1.14&&y<2.79)visit('boilerPipe',leverX,1.082,.32,.331)
  if(!o.release&&top>1.056&&y<1.76)visit('boilerWheel',leverX,1.495,.693,.714)
}

export function boilerContact(o,p,dx,dz){
  if(o.hit||Math.abs(p.x-o.x)>2.73+Math.abs(dx)||Math.abs(p.z-o.z)>2.22+Math.abs(dz))return null
  const x=(p.x-o.x)*o.front,z=(p.z-o.z)*o.front
  let best=null
  solids(o,p.y-o.y,p.y-o.y+1.8,(kind,X,Z,w,d)=>{
    const hit=sweep(x,z,dx*o.front,dz*o.front,{x:X,z:Z,w,d})
    if(hit&&(!best||hit.t<best.t))best={...hit,kind,lever:kind==='boilerWheel'}
  })
  return best
}

export function boilerDistance(o,p){
  const x=(p.x-o.x)*o.front,z=(p.z-o.z)*o.front,y=p.y-o.y
  let dist=Math.hypot(Math.max(0,Math.abs(x)-2.145),Math.max(0,Math.hypot(z,Math.max(0,y-axis,axis-y-1.8))-hoop))
  solids(o,y,y+1.8,(_,X,Z,w,d)=>{
    dist=Math.min(dist,Math.hypot(Math.max(0,Math.abs(x-X)-w/2),Math.max(0,Math.abs(z-Z)-d/2)))
  })
  return Math.min(dist,Math.hypot(x-stackX,z,Math.max(0,y-o.h,2.61-y-1.8)))
}

export const drainTime=2.55, wheelTime=.574, wheelBounce=.28, brickBounce=.39
export const coverTime=.862, flueTime=.929, dialTime=.97

// Use the same seeded paths for rendering and audible landings.
function masonry(force,reduced){
  const r=random(37,41),bricks=[],sparks=[]
  for(let j=0;j<(reduced?9:18);j++){
    const x=(j%6-2.5)*.623,h=.299+.221*Math.floor(j/6)
    const vx=(x*1.95+r()*1.15-.57)*force,vz=(r()*5.38-.74)*force
    const vy=(1.87+r()*4.67)*force
    const land=(vy+Math.sqrt(vy*vy+36*(h-.11)))/18
    bricks.push({x,h,vx,vy,vz,land})
  }
  for(let i=0;i<(reduced?5:17);i++)sparks.push({vy:r()*6+2.56,a:r()*Math.PI})
  return {bricks,sparks}
}

export function charge(o,time){
  return o.release?1-ease((time-o.release.start)/drainTime):1
}

export function strikeBoiler(world,o,breakOff,dx,dz,reduced){
  if(o.hit||!breakOff&&o.release)return false
  const wave=world.pressure,start=wave.time
  if(breakOff){
    // Both saddles shear. Project away from the building and preserve
    // the component of a glancing strike along the street.
    const pressure=charge(o,start)
    const force=(.66+.34*pressure)*(reduced?.62:1)
    const vx=dx*o.front*3.79*force,vz=(5.56+dz*o.front*1.27)*force
    const vy=2.44+force*3.67
    const land=(vy+Math.sqrt(vy*vy+36*(axis-hoop)))/18
    const bounce=(18*land-vy)*.29/9
    o.wreck={start,reduced,pressure,force,vx,vy,vz,land,bounce,...masonry(force,reduced)}
    o.hit=true
    wave.record?.(o)
  }else o.release={start,reduced}
  if(!wave.activeBoilers?.has(o))o.checked=start
  wave.activeBoilers?.add(o)
  world.dirty=true
  return true
}

// Ballistic flight, two progressively smaller bounces and a no-slip
// roll. The last arc joins the decelerating portion at the same speed.
export function barrelPose(wreck,t){
  const {vx,vy,vz,land}=wreck
  const dt=Math.max(0,t-land),u=clamp(dt/1.44)
  const travel=Math.min(t,land)+1.44*(u-.5*u*u)
  let y=axis+t*(vy-9*t)
  if(t>=land){
    const {bounce}=wreck
    const a=dt<bounce?dt:dt-bounce,d=dt<bounce?bounce:bounce*.33
    y=hoop+9*a*Math.max(0,d-a)
  }
  return {x:travel*vx,y,z:travel*vz,angle:vz/hoop*(travel-.64*Math.min(t,land))}
}

// A prior release owns the wheel even when the vessel is subsequently
// torn loose. Only the valve stream is cut off by a second strike.
export function updateBoilers(wave,p,onBreak,landing){
  const now=wave.time
  for(const o of wave.activeBoilers){
    const {wreck:w,release:r,checked:last}=o
    o.checked=now
    const t=w&&now-w.start
    if(p.age!==1||(w?t>=w.land+1.44:now-r.start>=drainTime)){
      wave.activeBoilers.delete(o)
      continue
    }
    if(!onBreak)continue
    const at=(x,y,z)=>({x:o.x+o.front*x,y:o.y+y,z:o.z+o.front*z})
    const wheel=r||w,push=r?(r.reduced?.59:1):w.force
    for(const a of [wheelTime,wheelTime+wheelBounce]){
      if(last<wheel.start+a&&now>=wheel.start+a)
        landing(onBreak,p,'boilerWheelDrop',at(leverX+push*1.41*a,.487,leverZ+push*(2.77*a-.73*a*a)),
          (a===wheelTime?.85:.49)*(.65+.35*push))
    }
    if(!w){
      r.elapsed=now-r.start
      landing(onBreak,p,'boilerSteam',at(ventX,3.434,0),r.reduced?.77:1,undefined,o)
      continue
    }
    const {land,bounce,force}=w
    const crosses=a=>last<w.start+a&&now>=w.start+a
    const barrel=a=>{
      const {x,y,z}=barrelPose(w,a)
      return at(x,y,z)
    }
    if(crosses(land))landing(onBreak,p,'boilerBodyDrop',barrel(land),.71+.37*force)
    if(crosses(land+bounce))landing(onBreak,p,'boilerBodyDrop',barrel(land+bounce),.41+.26*force)
    w.elapsed=t-land-1.33*bounce
    if(w.elapsed>=0)landing(onBreak,p,'boilerRoll',barrel(t),.58+.46*force,undefined,w)
    if(crosses(coverTime))
      landing(onBreak,p,'boilerCover',at(2.166+force*5.92+barrelPose(w,coverTime).x*.39,.112,1.21+force),.64)
    if(crosses(flueTime))landing(onBreak,p,'boilerStack',at(stackX-2.47,.394,-1.15),.56)
    if(crosses(dialTime))landing(onBreak,p,'boilerGauge',at(leverX+1.538,.143,.491-1.631),.52)
    for(const b of w.bricks){
      for(let j=0;j<2;j++){
        if(!crosses(b.land+j*brickBounce))continue
        const d=b.land+j*.5*brickBounce
        landing(onBreak,p,'boilerBrickDrop',at(b.x+b.vx*d,.11,.68+b.vz*d),(j?.42:.87)*(.75+.25*force))
      }
    }
  }
}
