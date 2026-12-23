import { Matrix4, Euler, Quaternion, Vector3, BoxGeometry } from 'three'
import { section } from './animal-facets.js'
import { clamp, random } from './rules.js'

const sides=[-1,1], wood=0x974526, shade=0x532933, rim=0xe59645, brass=0xffbb44
const pine=0x12626a, jade=0x198779, straw=0xffdc85, ink=0x163d4a
const white=0xffffff
export const trays=[1,2,4], canvas=8, frame=16, everything=31

function plank(hull,color,x,y,z,w,h,d){
  const pts=[]
  for(const a of sides)for(const b of sides)for(const c of sides)
    pts.push([x+a*w/2,y+b*h/2,z+c*d/2])
  hull(color,pts)
}

// The flat panels share their long edges. Their angle changes at each
// seam when the wind peels the canopy away from the crossbars.
const marketSilk=section((_,hull)=>{
  for(let i=-2;i<=2;i++)
    plank(hull,i%2?0x19787a:jade,i*.96,0,0,.96,.046,1)
  for(const s of sides){
    plank(hull,ink,s*2.334,0,0,.136,.058,1)
    plank(hull,straw,s*2.238,0,0,.049,.054,1)
  }
})
const marketHem=section((_,hull)=>{
  for(let i=-2;i<=2;i++){
    const x=i*.96,h=i===0?.67:.469
    const tab=(color,edge,thick)=>{
      const points=[]
      for(const s of sides)for(const t of sides){
        points.push([x+s*.476,-.007,t*thick],[x+s*.476,-h+.114+edge,t*thick],
          [x+s*.347,-h+edge,t*thick])
      }
      hull(color,points)
    }
    tab(straw,0,.026)
    tab(i%2?pine:jade,.047,.03)
    if(i!==0)continue
    for(const [r,z,color] of [[.228,.032,brass],[.177,.038,pine]]){
      const pts=[]
      for(const s of sides)for(const t of sides)
        pts.push([x+s*r,-.329,t*z],[x,-.329+s*r,t*z])
      hull(color,pts)
    }
    // A single golden fruit and leaf on the longer central flap.
    const fruit=[]
    for(const t of sides){
      for(let k=0;k<8;k++)fruit.push([.085*Math.cos(Math.PI*k/4),-.361+.071*Math.sin(Math.PI*k/4),t*.043])
    }
    hull(straw,fruit)
    hull(straw,[[0,-.297,.043],[.017,-.247,.043],[.09,-.223,.041],[.068,-.27,.041],[0,-.283,.018]])
  }
  plank(hull,ink,0,-.024,0,4.812,.074,.082)
})

// Turn a vertical profile into a small faceted solid of revolution.
function revolve(tri,n,rows){
  const at=([y,r],i)=>[r*Math.cos(i*2*Math.PI/n),y,r*Math.sin(i*2*Math.PI/n)]
  for(let j=1;j<rows.length;j++){
    const a=rows[j-1],b=rows[j]
    for(let i=0;i<n;i++){
      const color=typeof b[2]==='function'?b[2](i):b[2]
      if(a[1])tri(at(a,i),at(b,i),at(a,i+1),color)
      if(b[1])tri(at(a,i+1),at(b,i),at(b,i+1),color)
    }
  }
}

const marketLamp=section((_,hull,tri)=>{
  revolve(tri,10,[[-.936,0],[-.936,.062,0xb62129],[-.721,.032,0xe62721],
    [-.68,.067,brass],[-.653,.126,shade],[-.604,.126,brass],[-.545,.218,0xd32026],
    [-.44,.261,0xf63520],[-.284,.261,0xff5421],[-.187,.213,0xfa351c],[-.135,.13,0xcd1820],
    [-.102,.137,brass],[-.076,.129,shade],[-.076,.019,shade],[0,.019,0x722b27],[0,0,brass]])
  for(const s of sides)for(const v of [-.477,-.261]){
    const p=[]
    for(const t of sides)for(const u of sides)
      p.push([t*.032,v+.046*u,s*.249],[t*.034,v+.046*u,s*.231])
    hull(brass,p)
  }
})
const marketPost=section((_,hull,tri)=>{
  revolve(tri,8,[[-.5,0],[-.5,.583,ink],[-.469,.583,ink],[-.456,.522,brass],
    [.405,.49,wood],[.416,.53,rim],[.433,.535,shade],[.446,.536,rim],
    [.468,.492,wood],[.482,.54,ink],[.5,.54,ink],[.5,0,brass]])
})
const marketTray=section((_,hull)=>{
  plank(hull,0x8b4826,0,-.092,0,1.17,.07,1.04)
  for(const s of sides){
    plank(hull,0xc6782f,s*.568,0,0,.064,.221,1.064)
    plank(hull,0xd88734,0,0,s*.502,1.143,.221,.068)
    plank(hull,straw,s*.571,.103,0,.068,.039,1.081)
    plank(hull,straw,0,.103,s*.509,1.133,.039,.071)
    for(const t of sides)plank(hull,0x774126,t*.462,-.005,s*.516,.063,.238,.07)
  }
})
function produce(pear){
  return section((_,hull,tri)=>{
    const glow=pear?0xe4ed62:0xffad21, skin=pear?0xacd33e:0xff6d13
    revolve(tri,8,pear?
      [[-.5,0],[-.481,.25,0x729a27],[-.231,.479,0x92b627],[.018,.441,skin],
        [.256,.278,0xd1de4e],[.434,.195,glow],[.448,0,skin]]:
      [[-.46,0],[-.401,.307,0xde4614],[-.152,.491,0xf5570e],[.186,.491,skin],
        [.387,.341,glow],[.393,0,skin]])
    plank(hull,0x673317,0,.513,0,.064,.195,.07)
    hull(0x386334,[[0,.459,0],[.206,.506,.168],[.441,.656,.068],[.272,.554,-.119],[.136,.573,.012]])
  })
}
const persimmon=produce(false),marketPear=produce(true)
const marketMelon=section((_,hull,tri)=>{
  const rows=[[-.48,0],[-.366,.315],[-.126,.489],[.141,.475],[.409,.287],[.49,0]]
  rows.forEach(r=>r.push(i=>i%2?0x2c7051:0x78af39))
  revolve(tri,10,rows)
  plank(hull,0x455f1f,0,.492,0,.063,.096,.053)
})

export const stallGeometry={marketSilk,marketHem,marketLamp,marketPost,marketTray,persimmon,marketPear,marketMelon}
const vertices={}
for(const [name,g] of Object.entries({box:new BoxGeometry(),...stallGeometry})){
  const pos=g.attributes.position, unique=new Map()
  for(let i=0;i<pos.count;i++){
    const v=new Vector3().fromBufferAttribute(pos,i)
    unique.set(v.toArray().join(','),v)
  }
  vertices[name]=[...unique.values()]
}

export const stallParts=[]
// Keep the material with the same part for the initial sweep and its fall.
export function stallMaterial(p){
  switch(p.type){
    case 'persimmon':return 'stallPersimmon'
    case 'marketPear':return 'stallPear'
    case 'marketMelon':return 'stallMelon'
    case 'marketTray':return 'stallTray'
    case 'marketLamp':return 'stallLamp'
    case 'marketHem':return 'stallHem'
    case 'marketSilk':return 'stallSilk'
    case 'marketPost':return 'stallPost'
    default:return p.color===brass?'stallCap':p.y>2?'stallBrace':'stallCounter'
  }
}
const panels=[]
function add(group,type,x,y,z,w,h,d,color=white,rx=0,rz=0,yaw=0){
  const q=new Quaternion().setFromEuler(new Euler(rx,yaw,rz,'YXZ'))
  const center=new Vector3(x,y,z)
  const size=new Vector3(w,h,d)
  const points=vertices[type].map(v=>v.clone().multiply(size))
  const p={type,x,y,z,w,h,d,color,group,q,points,center,id:stallParts.length}
  const world=points.map(v=>v.clone().applyQuaternion(q).add(center))
  for(const axis of ['x','y','z']){
    const a=world.map(v=>v[axis])
    p[axis+'0']=Math.min(...a)
    p[axis+'1']=Math.max(...a)
  }
  stallParts.push(p)
  return p
}
const box=(...args)=>add(frame,'box',...args)
for(const s of sides){
  // Freestanding rear masts, braced cantilevers and two trestles.
  add(frame,'marketPost',s*2.021,1.738,-.808,.177,3.476,.177)
  box(s*2.021,3.132,.122,.133,.131,2.046,wood,.258)
  box(s*2.021,2.637,-.214,.103,.104,1.526,0xa3592b,-.63)
  add(frame,'marketLamp',s*2.019,2.884,1.039,1.1,1.105,1.1)
  for(const t of sides){
    box(s*1.487,.497,.208+t*.399,.164,.982,.145,wood,-t*.13)
    box(s*1.487,.134,.208+t*.439,.186,.102,.167,ink)
  }
  box(s*1.486,.328,.208,.13,.125,1.118,shade)
  box(0,.85,.208+s*.392,3.53,.16,.097,shade)
  box(0,1.002,.208+s*.326,3.964,.135,.639,s<0?0xaf612f:0xbf7538)
}
box(0,.371,.168,3.154,.104,.104,wood)
box(0,3.359,-.809,4.61,.14,.136,shade)
box(0,2.914,1.012,4.68,.129,.135,shade)
for(const s of sides)box(s*2.297,2.914,1.012,.087,.147,.153,brass)

// The trays project over the front edge. Stagger the fruit by hand so
// each row sits in the hollow between fruits in the previous row.
for(const i of [-1,0,1]){
  const x=i*1.246,group=trays[i+1]
  add(group,'marketTray',x,1.197,.697,1,1,1)
  if(i===1){
    for(const s of sides)for(const t of sides)
      add(group,'marketMelon',x+s*.261,1.356,.694+t*.22,.5,.43,.437,white,.08*s,.107*t)
    add(group,'marketMelon',x,1.676,.694,.467,.423,.44,white,0,-.19)
  }else{
    const type=i?'persimmon':'marketPear',h=i?.292:.371
    for(let a=-1;a<=1;a++)for(let j=-1;j<=1;j++)
      add(group,type,x+a*.34,1.142+h*.49,.692+j*.291,.312,h,.298,white,.12*j,-.094*a,(a+1)*1.57+j)
    for(const s of sides)for(const t of sides)
      add(group,type,x+s*.167,1.142+h*1.21,.692+t*.144,.308,h,.297,white,.15*t,.084*s,s-2*t)
  }
}
const folds=[[-1.236,3.691],[-.813,3.526],[-.245,3.308],[.394,3.111],[1.011,3.023],[1.493,3.047]]
for(let i=1;i<folds.length;i++){
  const [z,y]=folds[i-1],[Z,Y]=folds[i]
  const angle=Math.atan2(y-Y,Z-z)
  const p=add(canvas,'marketSilk',0,(y+Y)/2,(z+Z)/2,1,1,Math.hypot(Z-z,Y-y),white,angle)
  panels.push({p,angle})
}
const hem=add(canvas,'marketHem',0,3.047,1.493,1,1,1)

const root=new Matrix4(),part=new Matrix4()
function put(b,p,pos=p.center,q=p.q){
  b.transform=part.makeRotationFromQuaternion(q).setPosition(pos).premultiply(root)
  b.put(p.type,0,0,0,p.w,p.h,p.d,p.color)
}

export function drawStall(b,o){
  if(o.hit)return
  const parent=b.transform
  b.transform=root.makeRotationY(o.yaw).setPosition(o.x,o.y,o.z)
  b.put('sandShadow',.095,.017,.043,6.113,1,3.637,0x301825)
  for(const s of sides){
    b.put('sandShadow',s*2.021,.009,-.808,.443,1,.424,0x1e1013)
    for(const t of sides)b.put('sandShadow',s*1.487,.009,.208+t*.447,.469,1,.41,0x1e1013)
  }
  for(const p of stallParts)if(!(p.group&o.stripped))put(b,p)
  b.transform=parent
}

const tmp=new Vector3(),point=new Vector3(),hinge=new Vector3()
const across=new Vector3(1,0,0),up=new Vector3(0,1,0)
const spin=new Quaternion(),rot=new Quaternion(),bank=new Quaternion(),turn=new Euler()
const street=z=>-.031*clamp((z-2.13)/.1)
function support(p,q){
  let y=Infinity
  for(const v of p.points)y=Math.min(y,tmp.copy(v).applyQuaternion(q).y)
  return -y
}

// Reconstruct the fabric from the rear seam to the loose front flap.
// Each strip has constant length. The outer edge becomes the pivot for
// the next strip, even when the whole canopy is rolling sideways.
function flutter(b,event,t){
  const force=event.reduced?.49:1,side=event.dx||1
  const u=clamp(t/clothTime), drift=u*(2-u), curl=Math.sin(u*Math.PI)
  const x=(event.dx*2.83+side*.72)*force*drift
  const z=(3.62+Math.max(0,event.dz)*2.31)*drift
  const lift=3.691*(1-u*u)+3.21*force*curl*(1-u)+.034*u*u
  const lean=side*.315*force*curl
  bank.setFromEuler(turn.set(0,side*.57*drift*force,lean,'YXZ'))
  hinge.set(x,lift,z).add(tmp.set(0,0,folds[0][0]).applyQuaternion(bank))
  const fade=1-clamp((u-.59)/.41), wave=force*curl
  for(let i=0;i<panels.length;i++){
    const {angle,p}=panels[i]
    const bend=angle*fade+wave*(.804*Math.sin(t*7.14-i*.976)-.369)
    rot.copy(bank).multiply(spin.setFromAxisAngle(across,bend))
    point.set(0,0,p.d/2).applyQuaternion(rot).add(hinge)
    if(!b&&i===2)return point
    if(b)put(b,p,point,rot)
    hinge.set(0,0,p.d/2).applyQuaternion(rot).add(point)
  }
  rot.copy(bank).multiply(spin.setFromAxisAngle(across,1.14*wave*Math.sin(t*9)-Math.PI*.5*drift))
  put(b,hem,hinge,rot)
}

function release(p,event){
  const r=random(p.id+147,273)
  const timber=p.group===frame,tray=p.type==='marketTray'
  const fruit=!tray&&!timber,kick=event.reduced?.56:1
  const vx=kick*(event.dx*(timber?2.59:3.7)+p.x*.805+(r()-.5)*(fruit?7:4.6))
  const vz=kick*((timber?1.1:2.2)+r()*(fruit?6.2:3.8)+Math.max(-.55,event.dz)*2.37)
  const vy=kick*(fruit?2.6+r()*4.2:1.87+r()*2.56)
  const speed=Math.hypot(vx,vz),axis=new Vector3(vz,0,-vx).normalize()
  const end=new Quaternion().setFromAxisAngle(up,Math.PI*(r()-.5))
  if((!fruit&&p.h>Math.max(p.w,p.d))||p.type==='marketLamp')
    end.multiply(spin.setFromAxisAngle(across,Math.PI/2))
  const level=fruit?p.h*.455:support(p,end)
  const land=(vy+Math.sqrt(vy*vy+36*Math.max(0,p.y-level)))/18
  const bounce=(18*land-vy)*(fruit?.37:.172)/9
  const delay=(event.mask&frame)?.031*(2+p.x*event.dx)+r()*.048:r()*.032
  return {p,vx,vy,vz,speed,axis,end,land,bounce,delay,fruit,
    turns:event.reduced||timber?0:(r()>.5?1:-1)*Math.PI*2}
}

function trajectory(a,time){
  const {p,vx,vy,vz,speed,axis,end,land,bounce,fruit}=a
  const dt=Math.max(0,time-a.delay),u=clamp(dt/land)
  const after=Math.max(0,dt-land),v=clamp(after/bounce)
  // A light rebound then a drag-limited roll. Rotation after first
  // contact is matched to distance travelled, including on the kerb.
  const coast=fruit?.529*(1-Math.exp(-1.77*after)):.12*(1-Math.exp(-5*after))
  const x=p.x+vx*(land*u+coast),z=p.z+vz*(land*u+coast)
  if(fruit){
    rot.setFromAxisAngle(axis,a.turns*u+coast*speed*2/p.w).multiply(p.q)
  }else{
    rot.slerpQuaternions(p.q,end,u)
    rot.premultiply(spin.setFromAxisAngle(axis,a.turns*u+.241*Math.sin(v*Math.PI)))
  }
  const floor=street(z),base=floor+support(p,rot)
  const y=Math.max(base,p.y+(vy-9*dt)*dt+floor*u)+9*bounce*bounce*v*(1-v)
  point.set(x,y,z)
  return floor
}

function fly(b,a,time){
  const floor=trajectory(a,time),{p,fruit}=a,{x,z}=point
  put(b,p,point,rot)
  if(!fruit&&p.type!=='marketTray')return
  b.transform=root
  b.put('sandShadow',x+.041,floor+.012,z,1.59*p.w,1,1.47*p.d,0x2b1720)
}

const clothTime=1.98
function flights(event){
  return event.flight??=stallParts.filter(p=>p.group!==canvas&&(event.mask&p.group)).map(p=>release(p,event))
}

// Each tray, canopy and frame keeps its original release time. Share the
// visual trajectory, including the rolling distance on the second contact.
export function updateStalls(wave,listener,onBreak,landing){
  for(const entry of wave.activeStalls){
    const {o,event,checked}=entry,t=wave.time-event.start
    entry.checked=t
    if(listener.age!==2||t>=2.48){
      wave.activeStalls.delete(entry)
      continue
    }
    if(!onBreak||Math.hypot(listener.x-o.x,listener.z-o.z)>110)continue
    const at=(x,y,z)=>({x:o.x+o.front*x,y:o.y+y,z:o.z+o.front*z})
    const force=event.reduced?.74:1
    let pending=false
    if(event.mask&canvas){
      // The loose hem flexes at 9 radians/s. Follow the two downward
      // swings and the middle panel as it finally comes to rest.
      if(t<clothTime)pending=true
      for(const when of [Math.PI/6,7*Math.PI/18,clothTime]){
        if(checked>=when||t<when)continue
        const {x,y,z}=flutter(null,event,when)
        const down=when===clothTime
        landing(onBreak,listener,down?'stallClothDrop':'stallBillow',at(x,y,z),
          (down?.78:when<1?.71:.52)*force)
      }
    }
    for(const a of flights(event)){
      const {p,delay,land,bounce,fruit}=a,first=delay+land
      if(t<first+bounce)pending=true
      if(t<first||checked>=first+bounce)continue
      const kind=stallMaterial(p)
      const lamp=kind==='stallLamp',tray=kind==='stallTray',post=kind==='stallPost',cap=kind==='stallCap'
      const weight=fruit?(kind==='stallMelon'?.77:.58):post?.94:tray?.77:lamp?.74:
        Math.max(p.w,p.h,p.d)>1.5?.71:.45
      for(let i=0;i<2;i++){
        const when=first+i*bounce
        if(checked>=when||t<when)continue
        const y=trajectory(a,when)
        const bank=fruit?kind+(i?'RollDrop':'Drop'):lamp||cap||tray||post?kind+'Drop':'stallWoodDrop'
        // Both end caps compete for one chime, leaving the other voice
        // for the paper lanterns while the canopy is still airborne.
        const group=cap?(event.caps??={}):undefined
        landing(onBreak,listener,bank,at(point.x,y,point.z),weight*force*(i?(fruit?.69:.42):1),bank,group)
      }
    }
    if(!pending)wave.activeStalls.delete(entry)
  }
}

export function drawStallEffects(b,o,time){
  const parent=b.transform,alpha=b.opacity
  root.makeRotationY(o.yaw).setPosition(o.x,o.y,o.z)
  for(const event of o.bursts){
    const t=time-event.start
    if(t<0||t>=2.48)continue
    b.opacity=alpha*clamp((2.48-t)/.62)
    if(event.mask&canvas)flutter(b,event,t)
    for(const a of flights(event))fly(b,a,t)
  }
  b.transform=parent
  b.opacity=alpha
}
