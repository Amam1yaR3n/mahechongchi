import { BoxGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { section } from './animal-facets.js'
import { clamp, random } from './rules.js'

export const left=1,right=2,crown=4,bank=8
const iron=0x353444,edge=0x9895a0,brass=0xe39a54,sides=[-1,1]

// Planar fracture faces, one lighter cleavage near the top and a broken
// edge. Each lump keeps these exact facets after it leaves the heap.
function anthracite(lower,upper){
  return section((_,hull,tri)=>{
    const n=lower.length
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      const a=lower[i],b=lower[j],c=upper[i],d=upper[j]
      tri(a,b,c,0x232539)
      tri(c,b,d,i%3===2?0x414459:0x313348)
      tri(c,d,[.081,.51,-.067],i===1?0x676b80:i%2?0x35384d:0x45485e)
      tri(b,a,[0,-.48,0],0x16182a)
    }
  })
}
const coalBlock=anthracite(
  [[-.49,-.235,.283],[.144,-.425,.49],[.488,-.27,.101],[.345,-.291,-.381],[-.206,-.44,-.464],[-.503,-.34,-.08]],
  [[-.39,.253,.248],[.155,.316,.417],[.373,.35,.151],[.394,.161,-.319],[-.13,.286,-.445],[-.409,.418,-.143]])
const coalShard=anthracite(
  [[-.46,-.375,.21],[.216,-.26,.419],[.523,-.307,-.214],[.101,-.408,-.497],[-.41,-.272,-.259]],
  [[-.465,.06,.234],[-.024,.452,.326],[.409,.14,-.159],[.167,.354,-.416],[-.201,.28,-.33]])

// The blade is a folded steel scoop. The open D grip reads against the
// brickwork even from far down the street.
const coalSpade=section((_,hull)=>{
  const bar=(a,b,w,d,c)=>{
    const x=b[0]-a[0],y=b[1]-a[1],r=w/(2*Math.hypot(x,y))
    const v=[]
    for(const p of [a,b])for(const s of sides)for(const z of sides)
      v.push([p[0]-s*y*r,p[1]+s*x*r,p[2]+z*d*.5])
    hull(c,v)
  }
  const blade=[[-.288,-1.09,.112],[.288,-1.09,.112],[.248,-.632,-.031],[.162,-.551,-.056],[-.162,-.551,-.056],[-.248,-.632,-.031]]
  hull(0x616177,blade.flatMap(([x,y,z])=>[[x,y,z],[x,y,z-.045]]))
  bar([-.291,-1.069,.113],[.291,-1.069,.113],.053,.061,edge)
  for(const s of sides){
    const v=[[.285,-1.06,.105],[.245,-.627,-.037],[.254,-.682,.071],[.278,-.958,.186]]
    hull(0x454659,v.flatMap(([x,y,z])=>[[s*x,y,z],[s*(x-.029),y,z]]))
    bar([0,.748,0],[s*.179,.927,0],.065,.068,0xe35a24)
    bar([s*.179,.918,0],[s*.179,1.072,0],.066,.069,0xff7828)
  }
  bar([-.204,1.057,0],[.204,1.057,0],.097,.087,0xff932b)
  bar([0,-.55,0],[0,.778,0],.081,.082,0xe89849)
  bar([0,-.748,.025],[0,-.352,0],.117,.124,iron)
  bar([0,-.389,0],[0,-.321,0],.112,.114,edge)
  bar([0,.625,0],[0,.767,0],.109,.112,0xc64820)
})
export const pileGeometry={coalBlock,coalShard,coalSpade}

const rawBox=new BoxGeometry().attributes.position
const points={}
for(const type of ['box',...Object.keys(pileGeometry)]){
  const p=type==='box'?rawBox:pileGeometry[type].attributes.position
  const seen=new Set()
  points[type]=[]
  for(let i=0;i<p.count;i++){
    const v=new Vector3().fromBufferAttribute(p,i),key=v.toArray().join(',')
    if(!seen.has(key)){seen.add(key);points[type].push(v)}
  }
}
const rng=random(415,99)
export const pileParts=[]
const tmp=new Vector3()
function add(group,type,x,y,z,w,h,d,color,yaw=0,pitch=0,roll=0){
  const q=new Quaternion().setFromEuler(new Euler(pitch,yaw,roll,'YXZ'))
  const vertices=points[type].map(v=>new Vector3(v.x*w,v.y*h,v.z*d))
  const kind=type==='coalSpade'?'pileSpade':
    type==='box'?(color===iron||color===edge||color===brass?'pileCap':'pileBoard'):
    group===bank?'pileCore':group===crown?'pileCrest':'pileLoose'
  const p={group,type,x,y,z,w,h,d,color,q,vertices,kind,seed:rng()}
  const cloud=vertices.map(v=>v.clone().applyQuaternion(q))
  const low=Math.min(...cloud.map(v=>v.y))
  if(y===null||y+low<0)p.y=-low
  for(const v of cloud)v.add(p)
  p.top=Math.max(...cloud.map(v=>v.y))
  p.bottom=p.y+low
  p.bounds=axes.map(([a,b,rise])=>{
    const projection=cloud.map(v=>a*v.x+b*v.z+rise*v.y)
    return [Math.min(...projection),Math.max(...projection)]
  })
  pileParts.push(p)
  return p
}
const k=Math.SQRT1_2
export const axes=[[1,0,0],[0,1,0],[k,k,0],[k,-k,0],[1,0,.68],[1,0,-.68],[0,1,.68],[0,1,-.68]]
const palette=[0x757781,0xc9c6cb,0x797b90,0xa8a6af,0x9091ac,0x585965,0x9999a3]
function lump(group,x,y,z,w,h,d){
  const type=rng()<.53?'coalBlock':'coalShard'
  const tint=palette[Math.floor(rng()*palette.length)]
  add(group,type,x,y,z,w,h,d,tint,6*rng(),rng()*.8-.4,rng()*1.1-.55)
}

// Tuck the bottom course behind three low sleepers. The opening faces
// the roadway, with a long left slope and a short shoulder by the spade.
for(const s of sides){
  for(const j of [0,1]){
    add(bank,'box',s*2.121,.16+j*.286,-.368,.139,.264,2.22,j?0x9c522e:0x814026)
    add(bank,'box',s*1.064,.16+j*.286,-1.463,2.16,.264,.136,j?0x904b2c:0x683727)
  }
  for(const z of [.656,-1.369]){
    add(bank,'box',s*2.184,.392,z,.214,.784,.222,0x5e3324)
    add(bank,'box',s*2.184,.705,z,.231,.147,.241,iron)
    add(bank,'box',s*2.184,.793,z,.197,.025,.195,brass)
    if(z>0)for(const y of [.233,.481])add(bank,'box',s*2.184,y,z+.12,.076,.076,.034,edge,0,0,Math.PI/4)
  }
}
for(const [n,x,z,y,step,height] of [
  [6,-1.66,-.956,null,.654,.744],[6,-1.61,-.294,null,.648,.91],[6,-1.63,.321,null,.64,.69],
  [5,-1.38,-.803,.719,.669,.79],[5,-1.414,-.111,.713,.663,.748],
  [4,-1.226,.376,.621,.73,.534],[4,-.943,-.571,1.078,.636,.63]
]){
  for(let i=0;i<n;i++)lump(bank,x+i*step+.101*(rng()-.5),y===null?null:y+.12*(rng()-.5),
    z+.189*(rng()-.5),step*(1.15+.24*rng()),height*(.88+.27*rng()),.854+.153*rng())
}
for(const [x,y,z,w,h,d] of [
  [-.793,1.311,-.465,.894,.682,.91],[-.128,1.359,-.849,.764,.741,.713],
  [.529,1.348,-.552,.741,.676,.783],[-.067,1.213,.021,.885,.661,.926],
  [.383,1.185,.186,.734,.462,.73],[-.625,1.129,.067,.619,.52,.783],
  [-.309,1.639,-.41,.755,.649,.786],[.174,1.553,-.52,.61,.546,.637],
  [-.668,1.569,-.873,.554,.391,.515]
])lump(crown,x,y,z,w,h,d)

for(const [x,z,w,h] of [
  [-1.886,.926,.623,.451],[-1.384,.805,.742,.567],[-.831,.838,.591,.654],[-.266,.866,.766,.632],
  [.28,.819,.725,.632],[.838,.863,.652,.671],[1.363,.81,.677,.449],[1.89,.921,.539,.37],
  [-1.42,1.291,.438,.355],[-.904,1.326,.592,.388],[-.381,1.41,.447,.28],[.246,1.341,.578,.34],
  [.629,1.326,.421,.36],[1.695,1.197,.457,.267],[-2.313,1.157,.334,.288],[2.31,1.042,.375,.23],
  [-2.639,1.302,.243,.145],[-1.876,1.656,.222,.175],[-.588,1.773,.274,.157],
  [.685,1.722,.19,.119],[1.953,1.619,.285,.178],[2.609,.644,.325,.263],
  [-2.602,.683,.442,.272],[-2.47,.34,.337,.224],[2.474,1.35,.198,.145]
])lump(x<0?left:right,x,null,z,w,h,w*.92)
lump(left,-1.052,.606,.764,.692,.497,.614)
lump(left,-.502,.604,.75,.635,.581,.538)
lump(right,.136,.523,.798,.729,.504,.476)
lump(right,.823,.552,.681,.682,.569,.473)
add(right,'coalSpade',1.375,1.075,1.409,1,1,1,0xffffff,-.24,.147,-.306)

const frame=new Matrix4(),piece=new Matrix4()
function put(b,p,position,q){
  b.transform=piece.makeRotationFromQuaternion(q).setPosition(position.x,position.y,position.z).premultiply(frame)
  b.put(p.type,0,0,0,p.w,p.h,p.d,p.color)
}

export function drawCoalPile(b,o){
  if(o.hit)return
  const parent=b.transform
  b.transform=frame.makeRotationY(o.yaw).setPosition(o.x,o.y,o.z)
  b.put('sandShadow',.12,.014,.016,6.67,1,4.55,0x190f1d)
  for(const p of pileParts){
    if(o.stripped&p.group)continue
    if(p.bottom<.012&&p.type!=='box'){
      const w=p.type==='coalSpade' ? .68 : p.w
      b.transform=frame
      b.put('sandShadow',p.x,.009,p.z,w*1.75,1,w*1.66,0x160f1c)
    }
    put(b,p,p,p.q)
  }
  b.transform=parent
}

const vertical=new Vector3(0,1,0),across=new Vector3(1,0,0),down=new Vector3(0,-1,0)
const turn=new Quaternion(),rot=new Quaternion(),point=new Vector3()

// Use the lowest transformed corner, including the spade's lip and
// handle. Wide boards fall onto a face instead of resting on an edge.
function support(p,q){
  let lo=Infinity
  for(const v of p.vertices)lo=Math.min(lo,tmp.copy(v).applyQuaternion(q).y)
  return -lo
}

// Choose an actual supporting face of each irregular piece, so it
// settles on three corners instead of balancing on an arbitrary point.
function restingFace(p,q){
  const coords=pileGeometry[p.type].attributes.position
  let score=-Infinity,normal
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(let i=0;i<coords.count;i+=3){
    for(const [j,v] of [a,b,c].entries())
      v.fromBufferAttribute(coords,i+j).multiply(tmp.set(p.w,p.h,p.d))
    const n=b.sub(a).cross(c.sub(a))
    const area=n.length()
    n.normalize()
    if(p.vertices.some(v=>v.dot(n)>a.dot(n)+1e-6))continue
    n.applyQuaternion(q)
    const s=area*(1.13-n.y)
    if(s>score){score=s;normal=n.clone()}
  }
  if(normal)q.premultiply(turn.setFromUnitVectors(normal,down))
}

function impulse(p,b){
  const core=!!(b.mask&bank),slope=b.mask===crown
  const shovel=p.type==='coalSpade',wood=p.type==='box'
  const r=random(Math.floor(p.seed*18391),239)
  const force=b.reduced ? .56 : 1
  const side=Math.sign(p.x)||1
  const delay=core ? .019*(2.5+p.x*b.dx)+.051*r():.038*r()
  // The narrow mouth funnels loose pieces down the front, with the
  // crest rolling over the lower course. The timbers break outwards.
  const push=core?3.31:slope?1.66:1.75
  const vx=force*(push*b.dx+(wood?side*2.14:p.x*1.035)+(r()-.5)*(core?6.83:3.8))
  const vz=force*Math.max(.24,(core?3.32:slope?4.35:2.58)+Math.max(-.49,b.dz)*1.74+(r()-.44)*(core?7.81:3.36))
  const vy=force*(core?2.35+5*r():slope?2.49+1.8*r():1.54+3.18*r())
  const spin=shovel||b.reduced?0:(r()<.5?1:-1)*Math.PI*2
  const finish=new Quaternion().setFromAxisAngle(vertical,6*r())
  if(shovel||wood&&p.h>p.d)finish.multiply(turn.setFromAxisAngle(across,-Math.PI/2))
  else if(!wood){
    finish.multiply(turn.setFromEuler(new Euler(3*r(),0,2*r())))
    restingFace(p,finish)
  }
  const land=(vy+Math.sqrt(vy*vy+36*Math.max(0,p.y-support(p,finish))))/18
  const bounce=(18*land-vy)*(wood||shovel ? .21 : .32)/9
  return {p,delay,vx,vy,vz,finish,land,spin,bounce}
}

function trajectory(a,t){
  const {p,delay,vx,vy,vz,finish,land,spin,bounce}=a
  const dt=Math.max(0,t-delay),u=clamp(dt/land),v=clamp((dt-land)/bounce)
  const skid=Math.min(dt,land)+.78*bounce*v*(1-v*.5)
  rot.slerpQuaternions(p.q,finish,u)
  rot.multiply(turn.setFromAxisAngle(across,spin*u+.42*Math.sin(v*Math.PI)))
  const x=p.x+vx*skid,z=p.z+vz*skid
  // The street surface is just below the sidewalk. Interpolate over
  // the narrow kerb to keep contact continuous during a rebound.
  const ground=-.031*clamp((z-2.42)/.10)
  const floor=ground+support(p,rot)
  const y=Math.max(floor,p.y+dt*(vy-9*dt))+9*bounce*bounce*v*(1-v)
  point.set(x,y,z)
  return ground
}

function flights(event){
  return event.flight??=pileParts.filter(p=>p.group&event.mask).map(p=>impulse(p,event))
}

// Both contacts use the exact drawing trajectory, including the change
// of height at the kerb. Each burst keeps its own clock across later hits.
export function updatePiles(wave,listener,onBreak,landing){
  for(const entry of wave.activePiles){
    const {o,event}=entry,t=wave.time-event.start,last=entry.checked
    entry.checked=t
    if(listener.age!==1||t>=2.18){
      wave.activePiles.delete(entry)
      continue
    }
    if(!onBreak||Math.hypot(listener.x-o.x,listener.z-o.z)>110)continue
    const at=(x,y,z)=>({x:o.x+x*o.front,y:o.y+y,z:o.z+z*o.front})
    let pending=false
    for(const a of flights(event)){
      const {p,delay,land,bounce}=a,first=delay+land
      if(t<first+bounce)pending=true
      const spade=p.type==='coalSpade'
      if(spade&&last<delay&&t>=delay)
        landing(onBreak,listener,'pileRake',at(p.x,p.y,p.z),event.reduced?.6:.78)
      if(t<first||last>=first+bounce)continue
      for(let j=0;j<2;j++){
        const when=first+j*bounce
        if(last>=when||t<when)continue
        const ground=trajectory(a,when)
        const kind=spade?(j?'pileSpadeSettleDrop':'pileSpadeDrop'):
          p.kind==='pileBoard'?'pileBoardDrop':p.kind==='pileCap'?'pileCapDrop':
          j?'pileSkipDrop':p.w<.45?'pileSmallDrop':event.reduced?'pileChunkDrop':'pileChipDrop'
        const level=spade?.95:p.kind==='pileBoard'?.86:p.kind==='pileCap'?.53:.48+.5*p.w
        landing(onBreak,listener,kind,at(point.x,ground,point.z),level*(j?.46:1)*(event.reduced?.8:1))
      }
    }
    if(!pending)wave.activePiles.delete(entry)
  }
}

export function drawPileEffects(b,o,time){
  const parent=b.transform,opacity=b.opacity
  frame.makeRotationY(o.yaw).setPosition(o.x,o.y,o.z)
  for(const event of o.bursts){
    const t=time-event.start
    if(t<0||t>=2.18)continue
    b.opacity=1-clamp((t-1.59)/.59)
    for(const a of flights(event)){
      const p=a.p,ground=trajectory(a,t)
      put(b,p,point,rot)
      if(p.type==='box'||point.y>1.46)continue
      b.transform=frame
      const w=(p.type==='coalSpade' ? .85 : p.w)*(1.61-.51*point.y)
      b.put('sandShadow',point.x+.046,ground+.009,point.z,w,1,w*.93,0x1d1421)
      // Fine chips kick up once where a heavy lump first strikes the road.
      const age=t-a.delay-a.land
      if(event.reduced||p.w<.45||age<0||age>.43)continue
      for(const s of sides){
        const y=.03+age*(2.1+1.71*p.seed-9*age)
        if(y<=0)continue
        const size=(.047+.069*p.seed)*(1-age/.43)
        b.put('stone',point.x+s*(p.w*.31+age*1.84),ground+y,point.z+age*(p.seed*3-.77),
          size,size*.76,size*.93,0x252537,age*12,s)
      }
    }
  }
  b.transform=parent
  b.opacity=opacity
}
