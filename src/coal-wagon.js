import { clamp, random, sweep } from './rules.js'

export const hinge=1.58, railTop=.126, wheelRadius=.321, gauge=1.192
const stroke=10.86
const returnStart=1.05, returnDuration=.71, firstImpact=.77, rebound=.233
const wagonContacts=[firstImpact,firstImpact+rebound]
const ease=t=>clamp(t)**2*(3-2*clamp(t))

// The short industrial siding lies south of the pedestrian crossing.
// Road traffic in this block never enters it, even during a U-turn.
export function seedWagon(tile){
  if(tile.age!==1||tile.kind!=='city')return
  const first=!tile.i&&!tile.j,r=random(tile.i+1001,tile.j-214)
  const quiet=tile.movers.every(o=>o.type==='person')
  if(!first&&r()>(quiet?.6:.36))return
  const x=tile.x+(first||r()<.5?6.75:-6.75),center=tile.z+31
  const o={tile,type:'coalWagon',x,center,y:0,w:1.96,d:3.994,h:2.71,
    color:0xca5025,hit:false,phase:first?-.59:r()*2*Math.PI,rate:.27+.061*r()}
  driveWagon(o,0)
  tile.movers.push(o)
  // Recessed sleepers and low rail heads can be run across. The
  // buffers lie beyond the wheel stops and stay when the cart comes off.
  const beam=(u,y,v,w,h,d,c)=>tile.props.push(['box',x+u,y,center+v,w,h,d,c])
  for(let i=-13;i<=13;i++)beam(0,.028,i,1.998,.063,.216,i%2?0x704039:0x613938)
  for(const side of [-1,1]){
    beam(side*gauge/2,.082,0,.119,.074,27.5,0x302b37)
    beam(side*gauge/2,railTop-.012,0,.124,.024,27.5,0x938994)
    for(const end of [-1,1]){
      beam(side*gauge/2,.227,end*13.13,.212,.304,.315,0x392f34)
      beam(side*gauge/2,.39,end*13.13,.222,.056,.321,0xeb8c37)
    }
  }
}

export function driveWagon(o,t){
  if(o.hit||o.spill)return
  const phi=o.phase+o.rate*t
  o.travel=stroke*Math.sin(phi)
  o.z=o.center+o.travel
  o.speed=stroke*o.rate*Math.cos(phi)
}

// Nested courses share the same stones while loaded, rolling over the
// lip, and after landing. Small angular variations break up the skyline.
const chunks=[]
const rng=random(791,-113)
for(const [cols,rows,y,width,length] of [[3,6,1.66,1.49,2.49],[3,5,1.962,1.58,2.58],[2,4,2.248,1.21,1.88],[1,2,2.426,.51,1]]){
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    chunks.push({
      x:width*((i+.4+.2*rng())/cols-.5),y:y+.079*(rng()-.5),
      z:length*((j+.41+.18*rng())/rows-.5),
      w:.474+.159*rng(),h:.324+.14*rng(),d:.459+.153*rng(),
      yaw:3*rng(),pitch:.68*rng()-.34,roll:.77*rng()-.385,
      color:[0x272638,0x333346,0x1d2031,0x4a4c61,0x242638][Math.floor(5*rng())],
      seed:rng(),
    })
  }
}
// Bound the circumsphere against the two slanted walls and end plates.
for(const c of chunks){
  const r=.58*Math.max(c.w,c.h,c.d)
  const width=.383+.4*(c.y-.884)-r*Math.hypot(1,.4)
  c.x=clamp(c.x,-width,width)
  c.z=clamp(c.z,r-1.378,1.378-r)
}
export const coalLoad=chunks

export function trayAngle(o,time){
  if(!o.spill)return 0
  const {start,side}=o.spill
  const t=time-start
  if(o.wreck)return o.wreck.tray*(1-ease((time-o.wreck.start)/.44))
  return -side*1.33*ease(t/.58)*(1-ease((t-returnStart)/returnDuration))
}

// A stone stays in the transforming bin up to its release time. Evaluate
// this same path at the lip to get the initial position for free flight.
function carried(o,c,a,time){
  const pose=wagonPose(o,time),elapsed=time-o.spill.start
  const angle=pose.roll+trayAngle(o,time)
  const u=ease((elapsed-a.begin)/(a.delay-a.begin))
  const x=c.x+(a.x-c.x)*u*u,y=c.y+(a.y-c.y)*u-hinge
  return {x:pose.x-o.x+x*Math.cos(angle)-y*Math.sin(angle),
    y:pose.y+hinge+y*Math.cos(angle)+x*Math.sin(angle),
    z:pose.z-o.z+c.z,roll:c.roll+angle}
}

function release(o,c,force){
  const {start,derail,side}=o.spill
  const delay=derail?.078+.126*c.seed+.304*(2.47-c.y)
    :.248+.17*(.63-side*c.x)+.204*(2.44-c.y)
  const a={delay,begin:Math.max(0,delay-(derail?.19:.32)),
    x:derail?c.x:side*.891,y:2.468+.174*c.seed}
  const origin=carried(o,c,a,start+delay)
  const vy=(derail?2.23+2.85*Math.cos(c.yaw*6):.21+1.94*Math.cos(c.yaw*12))*force
  const curb=(o.x-o.tile.x)*side>0
  const vx=side*(derail?(curb?2.38:3.81)+(curb?1.03:2.86)*c.seed:1.48+3.58*c.seed)*force
  const vz=(1.42*c.z+Math.sin(c.yaw*12)*1.39)*force
  const floor=.5*c.h+(curb&&derail?.031:0)
  return flight({...a,origin,vx,vy,vz,floor,spin:(4+c.seed*9)*force})
}

function flight(a){
  a.fall=(a.vy+Math.sqrt(a.vy*a.vy+32*(a.origin.y-a.floor)))/16
  a.bounce=(16*a.fall-a.vy)*.31
  return a
}

export function strikeWagon(wave,o,derail,dx,dz,reduced){
  if(o.hit||(!derail&&o.spill))return false
  const side=Math.abs(dx)>.1?Math.sign(dx):Math.sign(o.tile.x-o.x)
  const start=wave.time,force=reduced?.58:1
  if(derail){
    const tray=trayAngle(o,start)
    o.wreck={start,side,force,travel:dz*2.65*force,tray}
    o.hit=true
    wave.record?.(o)
  }
  if(!o.spill){
    o.spill={start,side,derail}
    o.spill.pieces=coalLoad.map(c=>release(o,c,force))
    o.spill.first=o.spill.pieces.reduce((a,b)=>a.delay<b.delay?a:b)
    o.h=2.116
  } else {
    // Rebase only pieces still inside the bin at the second impact.
    o.spill.pieces.forEach((a,i)=>{
      const time=o.spill.start+a.delay
      if(time<=start)return
      a.origin=carried(o,coalLoad[i],a,time)
      flight(a)
    })
  }
  o.spill.end=o.spill.pieces.reduce((end,a)=>Math.max(end,a.delay+a.fall+a.bounce/8),0)
  wave.looseWagons?.add(o)
  return true
}

const golden=(1+Math.sqrt(5))*.5, radius=.58/Math.hypot(1,golden)
// Support of the same icosahedron rendered by the stone primitive.
// Project its twelve vertices onto world Y without allocating a matrix.
function stoneBase(c,pitch,roll){
  const x=c.w*Math.abs(Math.sin(roll)*Math.cos(pitch))
  const y=c.h*Math.abs(Math.cos(roll)*Math.cos(pitch))
  const z=c.d*Math.abs(Math.sin(pitch))
  return radius*Math.max(x+golden*y,y+golden*z,z+golden*x)
}

// Released coal keeps its own velocity during subsequent impacts.
export function coalPose(o,index,time){
  const c=coalLoad[index],s=o.spill
  if(!s)return c
  const a=s.pieces[index],t=time-s.start-a.delay
  if(t<0)return {...c,...carried(o,c,a,time)}
  const b=Math.max(0,t-a.fall),flight=Math.min(t,a.fall)
  const slide=flight+.16*(1-Math.exp(-4*b))
  const spin=slide*a.spin,pitch=c.pitch+spin*.81,roll=a.origin.roll-s.side*spin
  const x=a.origin.x+slide*a.vx,z=a.origin.z+slide*a.vz
  const ground=Math.abs(o.x+x-o.tile.x)>10?.031:0
  const base=stoneBase(c,pitch,roll)+ground
  const y=b?base+Math.max(0,b*(a.bounce-8*b)):Math.max(base,a.origin.y+flight*(a.vy-8*flight))
  return {...c,x,y,z,yaw:c.yaw+spin*.53,pitch,roll}
}

export function wagonPose(o,time){
  if(!o.wreck)return {x:o.x,y:0,z:o.z,roll:0}
  const w=o.wreck,t=Math.max(0,time-w.start)
  const u=1-(1-clamp(t/1.13))**2
  const roll=1.435*ease(t/firstImpact),bounce=Math.max(0,t-firstImpact)
  const lift=Math.max(0,t*(firstImpact-t)*10,bounce*(rebound-bounce)*9)*w.force
  const support=Math.max(.77*Math.sin(roll)+(hinge-.29)*Math.cos(roll),
    .969*Math.sin(roll)+(hinge-1.99)*Math.cos(roll), (hinge-railTop)*Math.cos(roll)+.668*Math.sin(roll))
  return {x:o.x+w.side*u*3.54*w.force,z:o.z+w.travel*u,roll:-w.side*roll,
    y:lift+support-hinge+railTop*(1-ease(t/.29))}
}

// The first stone at the lip starts one pour. Every stone then competes
// for the shared ground voices at its actual impact and end of bounce.
// Re-read flight times after a second strike, but never replay old crossings.
export function updateLooseWagons(wave,p,onBreak,landing){
  const now=wave.time
  for(const o of wave.looseWagons){
    const s=o.spill,w=o.wreck,last=s.checked??s.start
    if(p.age!==1 || now-(w||s).start>=2.7){
      wave.looseWagons.delete(o)
      continue
    }
    s.checked=now
    const before=last-s.start,after=now-s.start
    const home=returnStart+returnDuration
    if(after>=s.end && (w?now-w.start>=firstImpact+rebound:after>=home))
      wave.looseWagons.delete(o)
    if(!onBreak)continue
    if(before<s.end && after<2.7){
      if(before<s.first.delay && after>=s.first.delay){
        const c=s.first.origin
        landing(onBreak,p,'wagonPour',{x:o.x+c.x,y:c.y,z:o.z+c.z},s.derail?.83:1)
      }
      for(let i=0;i<s.pieces.length;i++){
        const a=s.pieces[i]
        const hit=a.delay+a.fall,settle=hit+a.bounce/8
        if(before>=settle || after<hit)continue
        const second=before>=hit
        if(second && after<settle)continue
        const c=coalPose(o,i,s.start+(second?settle:hit))
        const weight=(second?.37:.73)*(.72+.47*c.w)*clamp(a.bounce/2.25,.68,1.1)
        landing(onBreak,p,second?'coalBounceDrop':'coalDrop',{x:o.x+c.x,y:c.y,z:o.z+c.z},weight)
      }
    }
    if(!w){
      if(before<home && after>=home)
        landing(onBreak,p,'carDrop',{x:o.x,y:hinge,z:o.z},.71,'wagonLatchDrop')
      continue
    }
    for(const t of wagonContacts){
      if(last>=w.start+t || now<w.start+t)continue
      const pose=wagonPose(o,w.start+t)
      const first=t===firstImpact
      landing(onBreak,p,'carDrop',{x:pose.x,y:0,z:pose.z},(first?1.04:.64)*(.5+.5*w.force),
        first?'wagonCrashDrop':'wagonSettleDrop')
    }
  }
}

const frame=[
  [0,.554,0,1.527,.43,3.59],[0,.567,0,.488,.19,3.994],
  [0,.958,-1.536,.38,1.51,.26,'wagonPivot'],[0,.958,1.536,.38,1.51,.26,'wagonPivot'],
]
for(const x of [-gauge/2,gauge/2])for(const z of [-1.037,1.037])
  frame.push([x,railTop+wheelRadius,z,.334,2*wheelRadius,.661])

// Slice the sloping cross section at the runner's feet and head. This
// leaves real clearance under the raised wall of the tipped bin.
export function wagonHit(o,p,dx,dz,time){
  if(o.hit||Math.abs(p.x-o.x)>1.7+Math.abs(dx)||Math.abs(p.z-o.z)>2.31+Math.abs(dz))return null
  let best=null
  function test(x,z,w,d,kind){
    const a=sweep(p.x,p.z,dx,dz,{x:o.x+x,z:o.z+z,w,d})
    if(a&&(!best||a.t<best.t))best={...a,kind,load:kind==='wagonLoad'}
  }
  for(const [x,y,z,w,h,d,kind='wagonBuffer'] of frame)if(p.y<y+h/2&&p.y+1.8>y-h/2)
    test(x,z,w,d,kind)
  const a=trayAngle(o,time),s=Math.sin(a),c=Math.cos(a)
  const corners=[[-.486,.858],[.486,.858],[.972,2.106],[-.972,2.106]].map(([x,y])=>
    [x*c-(y-hinge)*s,hinge+x*s+(y-hinge)*c])
  const xs=[]
  for(let i=0;i<4;i++){
    const [x,y]=corners[i],[X,Y]=corners[(i+1)%4]
    if(y>p.y&&y<p.y+1.8)xs.push(x)
    for(const h of [p.y,p.y+1.8])if((y<h)!==(Y<h))xs.push(x+(X-x)*(h-y)/(Y-y))
  }
  if(xs.length){
    const lo=Math.min(...xs),hi=Math.max(...xs)
    test((lo+hi)/2,0,hi-lo,2.955,o.spill?'wagonHollow':'wagonHopper')
  }
  if(!o.spill&&p.y>=2.106){
    for(const c of coalLoad)if(c.y+c.h*.5>p.y)test(c.x,c.z,c.w,c.d,'wagonLoad')
  }
  return best
}
