import { Matrix4, TorusGeometry, Vector3 } from 'three'
import { section } from './animal-facets.js'
import { clamp, random } from './rules.js'
import { jet, flight, seams, impact, capDuration, pipeTime, drain, legEnd, staveRadius, turnEnd,
  breakY, deck, feet, pipeX, pipeZ, radiusAt, rim, smoothStep } from './water-tower.js'

const ink=0x23273a,iron=0x393e50,steel=0x53586b,brick=0xc24b28
const cream=0xffe8ad,copper=0xc56735,brass=0xf3a441
const step=Math.PI/6,R=2.14,face=R*Math.cos(step/2),sides=[-1,1]

// The twelve tank sections separate at the same seams used by the
// intact barrel. Each carries its own hoop segments and rolled edge.
const tankStave=section((_,hull)=>{
  function strip(y,Y,r,t,c){
    const v=[]
    for(const s of sides)for(const a of [r-t,r])for(const h of [y,Y])
      v.push([s*a*Math.sin(step/2),h-2,a*Math.cos(step/2)-face])
    hull(c,v)
  }
  strip(0,4,R,.147,0x288e93)
  strip(.114,.365,R+.016,.026,0x176473)
  strip(3.386,3.649,R+.014,.025,cream)
  for(const y of [.065,.805,2.925,3.957])strip(y-.067,y+.067,R+.074,.131,ink)
  for(const y of [.176,3.836])strip(y-.025,y+.025,R+.027,.06,brass)
})

const tankCap=section((_,hull,tri)=>{
  const rings=[[0,.035],[rim,.035],[rim,.167],[rim-.09,.202],[.322,1.45],[.322,1.62],[.22,1.74],[0,1.74]]
  const vertex=([r,h],a)=>[r*Math.sin(a),h,r*Math.cos(a)]
  for(let i=0;i<12;i++){
    const a=(i-.5)*step,b=a+step
    for(let k=1;k<rings.length;k++){
      const p=rings[k-1],q=rings[k]
      const color=k<=2?ink:k===3?0xe87933:k===4?(i%2?0xd34d28:brick):k===6?brass:iron
      if(p[0])tri(vertex(p,a),vertex(p,b),vertex(q,a),color)
      if(q[0])tri(vertex(p,b),vertex(q,b),vertex(q,a),color)
    }
  }
})

// A raised, faceted enamel drop on the street-facing panel.
const tankDrop=section((_,hull)=>{
  const v=[]
  for(const z of [0,.063]){
    v.push([0,.806,z],[0,-.548,z])
    for(const s of sides)v.push([s*.302,-.44,z],[s*.456,-.198,z],[s*.437,.126,z])
  }
  hull(cream,v)
})
const stopValve=new TorusGeometry(.282,.043,6,10).toNonIndexed()
stopValve.computeVertexNormals()
export const tankGeometry={tankStave,tankDrop,tankCap,stopValve}

const frame=new Matrix4(),base=new Matrix4(),piece=new Matrix4()
const joint=new Vector3()
function beam(b,a,d,w,c,h=w,kind='box'){
  const x=d[0]-a[0],y=d[1]-a[1],z=d[2]-a[2]
  b.put(kind,(d[0]+a[0])*.5,(d[1]+a[1])*.5,(d[2]+a[2])*.5,w,Math.hypot(x,y,z)+.009,h,c,
    Math.atan2(x,z),Math.atan2(Math.hypot(x,z),y))
}
function box(b,...args){b.put('box',...args)}
function pipe(b,x,y,z,d,h,c){b.put('band',x,y,z,d,h,d,c)}
function seat(o){return frame.makeRotationY(o.yaw).setPosition(o.x,o.y,o.z)}
function onLeg(i,h){
  const [x,z]=feet[i],r=radiusAt(h)
  return [x*r,h,z*r]
}

function posts(b,o,near){
  for(let i=0;i<4;i++){
    if(o.broken&(1<<i))continue
    const [x,z]=feet[i]
    beam(b,onLeg(i,.432),onLeg(i,deck),.244,iron)
    box(b,x*1.61,.245,z*1.61,.698,.49,.698,0x99877b)
    box(b,x*1.61,.532,z*1.61,.537,.104,.537,ink)
    if(near)box(b,x*1.548,.97,z*1.548,.39,.342,.39,brass,Math.PI/4)
    for(const j of [i^1,i^2]){
      if(j<i||o.broken&(1<<j))continue
      beam(b,onLeg(i,2.779),onLeg(j,2.779),.16,ink)
      beam(b,onLeg(i,2.865),onLeg(j,6.748),.113,steel)
      beam(b,onLeg(j,2.865),onLeg(i,6.748),.113,steel)
      if(near)beam(b,onLeg(i,4.687),onLeg(j,4.687),.094,iron)
    }
  }
}

function lowerPipe(b,near){
  pipe(b,pipeX,breakY/2,pipeZ,.333,breakY,copper)
  pipe(b,pipeX,.201,pipeZ,.563,.396,iron)
  for(const h of [.442,1.023,1.776,2.095])pipe(b,pipeX,h,pipeZ,.462,.111,brass)
  pipe(b,pipeX,1.389,pipeZ,.468,.462,0x883622)
  b.put('band',pipeX,1.404,pipeZ+.3,.189,.467,.189,steel,0,Math.PI/2)
  if(near){
    b.put('stopValve',pipeX,1.404,pipeZ+.548,1,1,1,0xf04223)
    for(const s of sides)box(b,pipeX,1.404,pipeZ+.548,.051,.54,.048,brick,0,0,s*.785)
    b.put('band',pipeX,1.404,pipeZ+.568,.145,.119,.145,brass,0,Math.PI/2)
  }
}

function slab(b,near){
  box(b,0,-.193,0,3.93,.296,3.93,ink)
  box(b,0,-.044,0,4.55,.105,4.55,steel)
  for(const s of sides){
    box(b,s*1.222,-.429,0,.245,.255,3.862,iron)
    box(b,0,-.429,s*1.222,3.862,.255,.245,iron)
    if(!near)continue
    for(const x of [-1.71,0,1.71]){
      box(b,x,.439,s*2.247,.069,.874,.069,iron)
      box(b,s*2.247,.439,x,.069,.874,.069,iron)
    }
    box(b,0,.856,s*2.247,4.57,.066,.073,brass)
    box(b,s*2.247,.856,0,.073,.066,4.57,brass)
  }
}
function panel(b,i,near){
  b.put('tankStave',0,0,0,1,1,1,i%2?0xf0f4fb:0xffffff)
  if(i===0||i===6)b.put('tankDrop',0,-.155,.014,1,1,1,0xffffff)
  if(near)for(const y of [-1.195,.925])
    b.put('band',.46,y,.083,.088,.046,.088,0xaeb4ae,0,Math.PI/2)
}
function fullTank(b,near,drop=0){
  slab(b,near)
  for(let i=0;i<12;i++){
    const a=i*step
    piece.makeRotationY(a).setPosition(face*Math.sin(a),2,face*Math.cos(a))
    b.transform=piece.premultiply(base)
    panel(b,i,near)
  }
  b.transform=base
  b.put('tankCap',0,4,0,1,1,1,0xffffff)
  if(near){
    // Access ladder descends beside the right upright, above head height.
    const length=4.896-4.02*smoothStep(drop)
    for(const x of [1.53,1.977])box(b,x,.88-length/2,1.884,.061,length,.062,steel)
    for(let i=0;i<12&&.239+i*.409<length;i++)box(b,1.754,.641-i*.409,1.884,.491,.053,.076,0xe6963c)
  }
}

export function drawWaterTower(b,o,near){
  if(o.hit)return
  const parent=b.transform
  b.transform=seat(o)
  b.put('sandShadow',.57,.046,.117,6.88,1,5.21,0x190f24)
  posts(b,o,near)
  pipe(b,pipeX,(deck+breakY)*.5,pipeZ,.333,deck-breakY,copper)
  for(const h of [breakY+.059,3.894,5.939,6.538])pipe(b,pipeX,h,pipeZ,.456,.131,iron)
  if(!o.leak)lowerPipe(b,near)
  b.transform=base.makeTranslation(0,deck,0).premultiply(frame)
  fullTank(b,near)
  b.transform=parent
}

const water=0x45bfe6,foam=0xc0f6ff
function pool(b,x,z,w,d){
  if(w<.01)return
  b.put('band',x,.022,z,w,.017,d,0x298fc4,.27)
  b.put('band',x+.046,.031,z,w*.86,.014,d*.89,water,.21)
  for(let i=0;i<5;i++){
    const a=i*2.4
    b.put('band',x+w*.424*Math.sin(a),.039,z+d*.432*Math.cos(a),w*.22,.009,d*.081,foam,a)
  }
}

function leak(b,t,reduced){
  const n=reduced?6:12
  const first=Math.max(0,t-drain),last=Math.min(flight,t)
  for(let i=0;first<last&&i<n;i++){
    const s=first+(last-first)*i/n
    const w=(.28+.031*Math.sin(33*(t-s)))*(1-.54*clamp((t-s)/drain)**2)
    const a=jet(s,t),d=jet(first+(last-first)*(i+1)/n,t)
    beam(b,a,d,w,water,w,'band')
    a[0]+=w*.42;d[0]+=w*.42
    beam(b,a,d,w*.36,foam,w*.34,'band')
  }
  if(t<.82){
    const u=clamp(t/pipeTime)
    piece.makeRotationX(-1.52*u*u).setPosition(0,pipeZ*Math.sin(-1.52*u*u)+.2*u*u,pipeZ*(1-Math.cos(1.52*u*u)))
    b.transform=piece.premultiply(frame)
    b.opacity=1-smoothStep((t-.59)/.23)
    lowerPipe(b,true)
    b.opacity=1
    b.transform=frame
  }
  if(t<flight)return
  const [x,,z]=jet(flight,t)
  const size=smoothStep((t-flight)/.71)*(1-smoothStep((t-4.6)/.74))
  pool(b,x,3.32,2.77*size,3.22*size)
  for(let i=0;i<(reduced?6:20);i++){
    const u=(t-flight+i*.183)%.47
    if(u>t-flight||t-u>drain+flight)continue
    const a=2.4*i+Math.floor((t-flight+i*.183)/.47),w=.056+.035*(i%3)
    b.put('stone',x+2.39*u*Math.cos(a),.06+u*(.47-u)*(7+i%8),z+u*(.94+2.18*Math.sin(a)),
      w,w*1.45,w,i%3?foam:water,a,6*u)
  }
}

function brokenPost(b,leg,t){
  const [x,z]=feet[leg.part]
  b.opacity=1-smoothStep((t-.83)/.35)
  const end=legEnd(leg,t)
  beam(b,[x*1.61,.307,z*1.61],end,.244,iron)
  box(b,x*1.61,.245,z*1.61,.698,.49,.698,0x99877b)
  b.opacity=1
}

const rot=new Matrix4()
function collapse(b,fall,t){
  const {forward,drift,water:fill,reduced,missing}=fall
  const u=clamp(t/impact),s=Math.max(0,t-impact),tilt=.492*u*u
  const x=drift*u*u,z=forward*u*u
  // The leading underside of the deck lands first, then the deck settles.
  const angle=tilt*(1-smoothStep(s/.46))
  const y=deck*(1-u*u)+u*u*(.55*Math.cos(angle)+1.96*Math.sin(angle))
  base.makeRotationX(angle).setPosition(x,y,z)
  b.opacity=1-smoothStep((s-1.38)/.55)
  for(let i=0;i<4;i++){
    if(missing&(1<<i))continue
    const [sx,sz]=feet[i]
    const knee=[sx*(radiusAt(3.48)+u*2.18)+x*.5,.17+3.31*(1-u**2),sz*radiusAt(3.48)+z*.5]
    const corner=joint.set(...onLeg(i,deck)).setY(-.26).applyMatrix4(base).toArray()
    beam(b,onLeg(i,.24),knee,.244,iron)
    beam(b,knee,corner,.244,iron)
    box(b,sx*1.61,.245,sz*1.61,.698,.49,.698,0x99877b)
  }
  if(!s){
    for(let i=0;i<4;i++){
      const j=i^(i===0||i===3?1:2)
      if(missing&((1<<i)|(1<<j)))continue
      for(const [k,m] of [[i,j],[j,i]]){
        const [sx,sz]=feet[k]
        const start=[sx*(radiusAt(2.865)+u*1.77)+x*.42,.23+2.635*(1-u*u),sz*radiusAt(2.865)+z*.42]
        const end=joint.set(...onLeg(m,6.748)).setY(-.412).applyMatrix4(base).toArray()
        beam(b,start,end,.113,steel)
      }
    }
  }
  const end=joint.set(pipeX,-.32,pipeZ).applyMatrix4(base).toArray()
  beam(b,[pipeX,.15,pipeZ],end,.323,copper,.323,'band')
  b.transform=base.premultiply(frame)
  if(!s)fullTank(b,true,u)
  else{
    slab(b,false)
    // As the hoops open, a shrinking head of water spills over the
    // leading edge of the deck. A drained tower has a shallower surge.
    if(s<.79){
      const f=smoothStep(s/.79),h=3.62*fill*(1-f)
      b.put('band',0,h*.5,.73*f,3.43+1.67*f,h,3.43+3.77*f,water)
      b.put('band',0,h,1.1*f,3.41+1.73*f,.097*(1-f),3.41+3.4*f,0x5accde)
    }
    // Release at the bottom hoop. Tilt each stave out from its own
    // seam, then let the centre drop onto the street and rebound once.
    for(const [i,seam] of seams.entries()){
      const {a,lag,duration,yaw,hop}=seam
      const v=clamp((s-lag)/duration)
      const turn=smoothStep(v/turnEnd)*Math.PI*.5
      const r=staveRadius(seam,reduced,v,turn)
      const bounce=v>turnEnd?Math.sin(Math.PI*(v-turnEnd)/(1-turnEnd))*hop:0
      const h=2*Math.cos(turn)-.388*smoothStep(v/turnEnd)+bounce
      piece.makeRotationY(a+yaw*smoothStep(v)).multiply(rot.makeRotationX(turn))
      // Leave space for the two-metre half length against the factory wall.
      piece.setPosition(r*Math.sin(a),h,Math.max(-z-.24,r*Math.cos(a))).premultiply(base)
      b.transform=piece
      panel(b,i,false)
    }
    const v=clamp(s/capDuration),a=.492-.76*smoothStep(v)
    const lift=v*(1-v)*(reduced?2.84:8.32)
    const h=4*Math.cos(.492)+.55*Math.cos(.492)+1.96*Math.sin(.492)
    piece.makeRotationX(a).setPosition(x-v*3.37,h*(1-v)+rim*Math.abs(Math.sin(a))*v+lift,
      z+4*Math.sin(.492)+3.14*v)
    b.transform=piece.premultiply(frame)
    b.put('tankCap',0,0,0,1,1,1,0xffffff)
  }
  b.transform=frame
  b.put('sandShadow',x,.014,z,6.14+u*2,1,5.61+u*3,0x190f24)
  if(!s)return
  const spread=Math.sqrt(fill)*(reduced?.76:1)
  const size=Math.sqrt(spread)*(1-(1-clamp(s/1.04))**3)
  pool(b,x,z+1.95,size*13.81,size*10.24)
  if(s<.87){
    const u=s/.87
    for(let j=0;j<9;j++){
      const a=(j-4)*.433
      const r=1.19+spread*5.42*u
      const h=spread*4*u*(1-u)*(1.43+.57*(j%3))
      const w=(1-u)*(1.33+1.97*u)
      b.put('stone',x+r*Math.sin(a),h*.39,z+1.51+r*Math.cos(a),w,h+.052,w,water,a,.59)
      b.put('stone',x+(r+.28)*Math.sin(a),h*.79,z+1.51+(r+.28)*Math.cos(a),w*.6,.46*(1-u),w*.53,foam,a,.47)
    }
  }
  const r=random(957,369)
  for(let i=0;i<(reduced?18:65);i++){
    const a=(r()-.5)*4.67,age=s-.182*r()
    const v=spread*(2.87+5.3*r()),vy=spread*(4.3+7.42*r())
    const w=.21+.41*r()
    const h=.22+age*(vy-9.8*age)
    if(age<0||h<0)continue
    const d=1.18+age*v
    const X=x+Math.sin(a)*d,Z=z+1.477+Math.cos(a)*d
    b.put('stone',X,h,Z,w,w*1.6,w,i%3?water:foam,a,age*3)
    if(i%2===1&&age<.53)beam(b,[x+Math.sin(a)*1.18,.17,z+1.477+Math.cos(a)*1.18],[X,h,Z],
      w*(1-age/.53)*2.35,water,w,'band')
  }
}

export function drawTowerEffects(b,o,time){
  const falling=o.fall&&time-o.fall.start<impact+1.93
  const pipeBurst=!o.hit&&o.leak&&time-o.leak.start<5.34
  const leg=o.leg&&time-o.leg.start<1.18
  if(!falling&&!pipeBurst&&!leg)return
  const parent=b.transform,opacity=b.opacity
  b.transform=seat(o)
  if(leg)brokenPost(b,o.leg,time-o.leg.start)
  if(pipeBurst)leak(b,time-o.leak.start,o.leak.reduced)
  if(falling)collapse(b,o.fall,time-o.fall.start)
  b.transform=parent
  b.opacity=opacity
}
