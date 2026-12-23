import { Matrix4 } from 'three'
import { section } from './animal-facets.js'
import { anchor, oxPose, shaft, shafts, track, wheelRadius } from './ox-cart.js'
import { clamp } from './rules.js'

const sides=[-1,1], ink=0x30202a, hoof=0x39242a, chest=0x853a24, hide=0xb95b2b
const cream=0xffdfa3, red=0xc12527, gold=0xffae34, wood=0x87432a, dark=0x502931, jade=0x196565
const oxHide=section((loft)=>{
  loft([[-1.72,.19,1.41,1],[-1.54,.423,1.64,.79],[-1.19,.46,1.61,.72],
    [-.81,.507,1.57,.65],[-.44,.49,1.72,.67],[-.23,.466,1.804,.69],
    [.02,.397,1.69,.75],[.29,.294,1.57,.91],[.49,.198,1.54,1.12]],
    (i,k)=>i===0?0xd67a35:i===4?0xf6ac5e:i===3||k>=6?chest:hide)
  // Hanging dewlap and the ridge of the shoulders.
  loft([[-.11,.17,1.3,.76],[.13,.128,1.29,.595],[.28,.098,1.34,.778],[.47,.065,1.25,1.01]],
    i=>i>=3?0xdf8d4b:0x9b4223)
})

const oxFace=section((loft,hull)=>{
  loft([[-.241,.164,.128,-.212],[-.074,.288,.267,-.278],[.122,.27,.233,-.32],
    [.255,.193,.08,-.38],[.411,.157,-.161,-.436]],
    i=>i===0?0xe69540:i>2?chest:hide)
  loft([[.266,.155,-.17,-.402],[.39,.211,-.169,-.476],[.51,.168,-.23,-.443]],i=>i<3?cream:0xe6a167)
  loft([[.484,.143,-.268,-.354],[.534,.145,-.266,-.387],[.557,.107,-.285,-.362]],()=>0x644045)
  hull(cream,[[0,.303,.036],[.103,.251,.108],[-.103,.251,.108],[0,.112,.281],[0,.191,.106]])
  for(const s of sides){
    const ear=[[.182,.114,-.084],[.31,.126,-.03],[.529,.123,-.157],
      [.51,.021,-.138],[.39,-.023,-.037],[.23,.015,-.107]]
    hull(chest,ear.map(([x,y,z])=>[s*x,y,z]))
    hull(0xe98656,[[s*.28,.055,-.046],[s*.44,.028,-.075],[s*.493,.095,-.114],[s*.34,.103,-.022]])
    // Six-sided swept horn, tapering from the poll to the upturned tip.
    const rows=[[.15,.172,-.047,.102],[.396,.194,-.077,.092],[.587,.278,-.063,.064],
      [.707,.424,.015,.038],[.746,.571,.116,.004]]
    let last
    for(const [k,[x,y,z,r]] of rows.entries()){
      const tilt=k*.383
      const ring=Array.from({length:6},(_,n)=>{
        const u=r*Math.cos(n*Math.PI/3)
        return [s*(x-Math.sin(tilt)*u),y+Math.cos(tilt)*u,z+r*Math.sin(n*Math.PI/3)]
      })
      if(last)hull(k===4?ink:k===1?0xd79451:0xffebbb,[...ring,...last])
      last=ring
    }
  }
})

// Both the straw bundles and wheel turn about their local X axis.
function lathe(tri,profile,n,color){
  const point=([x,r],i)=>[x,r*Math.cos(i*2*Math.PI/n),r*Math.sin(i*2*Math.PI/n)]
  for(let j=1;j<profile.length;j++)for(let i=0;i<n;i++){
    const a=profile[j-1],b=profile[j],c=color(j,i)
    if(a[1])tri(point(a,i),point(b,i),point(a,i+1),c)
    if(b[1])tri(point(a,i+1),point(b,i),point(b,i+1),c)
  }
}
const oxWheel=section((_,hull,tri)=>{
  const ring=(r,R,w,c)=>lathe(tri,[[-w,r],[w,r],[w,R],[-w,R],[-w,r]],20,()=>c)
  ring(.86,.959,.067,0xbd682c)
  ring(.952,1,.083,ink)
  ring(.895,.922,.071,gold)
  ring(0,.213,.119,jade)
  ring(0,.129,.173,0xe08333)
  ring(0,.069,.206,dark)
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,s=Math.sin(a),c=Math.cos(a),v=[]
    for(const r of [.159,.889])for(const t of sides)for(const x of sides){
      const w=t*(r>.5?.039:.061)
      v.push([x*.043,c*r-s*w,s*r+c*w])
    }
    hull(0x9e5029,v)
  }
})
const riceBundle=section((_,hull,tri)=>{
  lathe(tri,[[.716,0],[.716,.19],[.68,.29],[.58,.352],[0,.371],[-.58,.352],
    [-.68,.29],[-.716,.19],[-.716,0]],12,(j,i)=>j===1||j===8?0xffbf50:
      j===2||j===7?0xffcf5f:[0xf9b23e,0xfaba45,0xffc860][i%3])
  for(const s of sides){
    const x=s*.427
    lathe(tri,[[x+.049,.349],[x+.042,.371],[x-.042,.371],[x-.049,.349]],12,()=>0x87402a)
    lathe(tri,[[x+.009,.37],[x+.009,.374],[x-.009,.374],[x-.009,.37]],12,()=>0xe69944)
    for(const a of [0,Math.PI/2]){
      const v=[]
      for(const x of [.621,.723])for(const y of [-.024,.024])for(const z of [-.301,.301])
        v.push([s*x,y*Math.cos(a)-z*Math.sin(a),z*Math.cos(a)+y*Math.sin(a)])
      hull(0xbb672a,v)
    }
  }
})

export const oxGeometry={oxHide,oxFace,oxWheel,riceBundle}

const root=new Matrix4(),part=new Matrix4(),tilt=new Matrix4()
function rod(b,[x,y,z],[X,Y,Z],w,c,shape='box',d=w){
  const dx=X-x,dy=Y-y,dz=Z-z
  b.put(shape,(X+x)/2,(Y+y)/2,(Z+z)/2,w,Math.hypot(dx,dy,dz)+.008,d,c,
    Math.atan2(dx,dz),Math.atan2(Math.hypot(dx,dz),dy))
}

const stride=1.65
const footPhase=(d,front,s)=>d/stride+(s===1?0:.5)-(front?.245:0)
export function oxFoot(tile,d,front,s){
  // Four beats, hind before fore on each side. Interpolate between fixed
  // ground prints in world space, including the curved ends of the street.
  const u=footPhase(d,front,s),phase=u-Math.floor(u)
  const at=d+(.314-phase)*stride,t=Math.max(0,(phase-.628)/.372),f=t*t*(3-2*t)
  const print=D=>anchor(oxPose(tile,D),s*.267,0,front?-.113:-1.375)
  const [x,,z]=print(at),[X,,Z]=t?print(at+stride):[x,0,z]
  return {x:x+(X-x)*f,z:z+(Z-z)*f,lift:Math.sin(t*Math.PI)**2}
}

function animal(b,tile,a,d,near){
  const phase=d*Math.PI*2/stride, bob=.029*Math.sin(2*phase+.6), sway=.035*Math.sin(phase)
  b.transform=root.makeRotationY(a.yaw).setPosition(a.x,0,a.z)
  b.put('sandShadow',.066,.019,-.52,1.81,1,3.8,0x190f1d)
  b.put('oxHide',sway,bob,0,1,1,1,0xffffff)
  const flick=.217*Math.sin(phase*.59)
  rod(b,[sway,1.47+bob,-1.67],[flick,.59,-1.88],.066,chest,'band')
  rod(b,[flick,.644,-1.88],[1.35*flick,.343,-1.903],.136,ink,'cloth',.169)
  for(const s of sides)for(const front of [false,true]){
    const foot=oxFoot(tile,d,front,s)
    const X=foot.x-a.x,Z=foot.z-a.z,c=Math.cos(a.yaw),sn=Math.sin(a.yaw)
    const x=c*X-sn*Z,z=sn*X+c*Z,lift=foot.lift,y=.081+.158*lift
    const hip=front?-.149:-1.355
    const knee=[s*.27,.476+lift*.141,.47*hip+.53*z+(front?.058+.188*lift:-.158-.083*lift)]
    const elbow=[s*.298+sway,.82+bob,.69*hip+.31*knee[2]+(front?-.06:.151)]
    rod(b,[s*.254+sway,1.31+bob,hip],elbow,front?.379:.432,hide,'cloth',front?.428:.501)
    rod(b,elbow,knee,.219,chest,'cloth',.228)
    rod(b,knee,[x,y,z],.148,0x633028,'band')
    b.put('cloth',x,y-.011,z+.025,.222,.14,.238,hoof)
    if(near){
      rod(b,[x,y,z],[x,.201+y,z+.201*(knee[2]-z)/(knee[1]-y)],.154,0xf0aa61,'band')
      b.put('sandShadow',x,.021,z,.325,1,.37,0x251022)
    }
  }
  part.makeRotationY(.047*Math.sin(phase+.42))
  part.multiply(tilt.makeRotationX(.064*Math.cos(2*phase)))
  b.transform=part.setPosition(sway,1.462+bob,.544).premultiply(root)
  b.put('oxFace',0,0,0,1,1,1,0xffffff)
  if(!near)return
  for(const s of sides){
    b.put('stone',s*.223,.049,.16,.094,.101,.086,ink)
    b.put('stone',s*.252,.067,.183,.028,.028,.03,cream)
    b.put('stone',s*.115,-.289,.539,.058,.051,.042,ink)
    rod(b,[s*.236,.163,-.104],[s*.202,-.259,.36],.035,red)
    rod(b,[s*.191,-.346,.333],[s*.199,-.129,.358],.038,red)
    b.put('band',s*.215,-.211,.344,.063,.024,.063,gold,0,0,Math.PI/2)
  }
  for(const s of sides)rod(b,[s*.199,-.132,.356],[0,-.114,.408],.04,red)
  b.transform=root
  for(const s of sides){
    rod(b,[s*.293,1.58,.156],[s*.371,1.114,.241],.119,red)
    rod(b,[s*.371,1.132,.241],[0,.873,.333],.117,red)
  }
  b.put('cloth',0,.775,.366,.199,.201,.199,gold)
  b.put('band',0,.671,.366,.23,.044,.23,0xed7623)
}

function bed(b,near){
  const box=(...args)=>b.put('box',...args)
  box(0,.91,0,1.64,.165,2.51,wood)
  box(0,.805,1.48,.202,.164,.899,wood)
  box(0,.777,0,2.08,.163,.218,dark)
  for(const s of sides){
    box(s*.57,.811,0,.162,.159,2.56,dark)
    for(const t of sides){
      box(s*.755,1.249,t*1.107,.103,.847,.112,wood)
      box(s*.755,1.589,t*1.107,.121,.081,.131,jade)
    }
    box(s*.765,1.401,0,.079,.098,2.53,0xc27334)
    box(0,1.315,s*1.166,1.57,.124,.081,0xa7532d)
    if(near){
      box(s*.768,1.137,0,.077,.137,2.51,0xb8642f)
      box(0,1.092,s*1.166,1.55,.129,.077,wood)
      box(s*.759,1.229,0,.109,.727,.134,dark)
      for(const t of sides){
        box(s*.756,1.395,t*1.106,.14,.147,.144,jade)
        box(s*.756,1.4,t*1.106,.152,.037,.154,gold)
      }
    }
  }
}

const bundleTime=i=>.84+i*.074
function bundlePose(spill,i,t){
  const top=i>=3,z=top?(i-3.5)*.747:(i-1)*.744,y=top?2.001:1.355
  const u=clamp(t/bundleTime(i)),v=1-(1-u)**2
  const push=spill?v*spill.force:0
  const side=spill?.side??1
  const h=y+(.366-y)*u*u+(top?4.62:3.21)*push*(1-u)
  const x=side*push*(i<3?2.16+i*.21:3.96+(i-3)*.41)
  const at=z*(1+push*1.34)-push*.41
  return {x,h,at,push,side,u}
}

function cartSlide({axle,loss},t){
  const u=1-(1-clamp(t/1.47))**2, kick=u*(loss?.force??0)
  const x=axle.x+kick*(loss?.dx??0),z=axle.z+kick*(loss?.dz??0)
  return {x,z,u,kick}
}
const runDistance=(o,t)=>o.distance+t*o.speed+1.32*(t-(1-Math.exp(-3*t))/3)

// Spilled bundles stay at the old axle even when the cart moves on
// and breaks later. Advance both clocks even outside earshot.
export function updateOxCarts(wave,p,onBreak,landing){
  for(const o of wave.activeOxCarts){
    const {spill,loss}=o,age=wave.time-spill.start
    if(p.age!==2||(loss?wave.time-loss.start>=3:age>=2.42)){
      wave.activeOxCarts.delete(o)
      continue
    }
    const previous=spill.checked??0
    spill.checked=age
    if(loss===spill&&previous<.047&&age>=.047)
      landing(onBreak,p,'oxSlide',{...spill.axle,y:1.55},.75)
    for(let i=0;i<5;i++){
      const at=bundleTime(i)
      if(previous>=at||age<at)continue
      const b=bundlePose(spill,i,at)
      const [x,,z]=anchor(spill.axle,b.x,0,b.at)
      landing(onBreak,p,'groundDrop',{x,y:0,z},i<3?.68:.81,'oxBundleDrop')
    }
    if(!loss){
      if(age>=bundleTime(4))wave.activeOxCarts.delete(o)
      continue
    }
    const t=wave.time-loss.start,last=loss.elapsed??0
    loss.elapsed=t
    // The rim touches the street at each zero of |sin(8t)|.
    // After four contacts the remaining bounce is below two centimetres.
    for(let i=1;i<=4;i++){
      const at=i*Math.PI/8
      if(last>=at||t<at)continue
      const a=cartSlide(o,at)
      const [x,,z]=anchor({...a,yaw:o.yaw},loss.side*(track+a.kick*2.38),0,a.kick*2.65)
      landing(onBreak,p,'carDrop',{x,y:0,z},.97*.73**(i-1)*(.65+.35*loss.force),'oxWheelDrop')
    }
    if(last<1.47&&t>=1.47){
      const a=cartSlide(o,1.47)
      landing(onBreak,p,'carDrop',{x:o.ox.x+a.x-o.axle.x,y:.078,z:o.ox.z+a.z-o.axle.z},.76,'oxShaftDrop')
    }
    if(last<.16&&t>=.16){
      const [x,,z]=anchor(oxPose(o.tile,runDistance(o,.16)),0,0,.86)
      landing(onBreak,p,'oxCall',{x,y:1.38,z},1)
    }
    const d=runDistance(o,t),before=runDistance(o,last)
    for(const s of sides)for(const front of [false,true]){
      if(Math.floor(footPhase(d,front,s))<=Math.floor(footPhase(before,front,s)))continue
      const {x,z}=oxFoot(o.tile,d,front,s)
      landing(onBreak,p,'oxHoof',{x,y:0,z},(front?1:.86)*clamp((3-t)/.82))
    }
  }
}

function bundles(b,o,time,alpha){
  const spill=o.spill, t=spill?Math.max(0,time-spill.start):0
  if(t>=2.42)return
  if(spill){
    b.opacity=alpha*clamp((2.42-t)/.82)
    const a=spill.axle
    b.transform=root.makeRotationY(a.yaw).setPosition(a.x,0,a.z)
  }
  for(let i=0;i<5;i++){
    const {x,h,at,push,side,u}=bundlePose(spill,i,t)
    if(spill)b.put('sandShadow',x,.025,at,1.79,1,1.24,0x331322,push*(i-2)*.46)
    b.put('riceBundle',x,h,at,
      1,1,1,0xffffff,push*(i-2)*.46,i*.124+push*(i-1.5)*1.87,side*u*Math.PI)
  }
  b.opacity=alpha
}

export function drawOxCart(b,o,near,time){
  const {loss,axle,yaw}=o,alpha=b.opacity
  const t=loss?Math.max(0,time-loss.start):0
  if(t>=3)return
  const {x,z,u,kick}=cartSlide(o,t)
  const fade=clamp((3-t)/.82)
  b.opacity=alpha*fade
  b.transform=root.makeRotationY(yaw).setPosition(x,0,z)
  b.put('sandShadow',.08,.021,0,2.95,1,3.63,0x190f1d)
  const side=loss?.side??1
  b.transform=part.makeRotationZ(-side*u*.37).setPosition(0,-.329*u,0).premultiply(root)
  bed(b,near)
  const r=wheelRadius
  for(const s of sides){
    const loose=loss&&s===side,f=loose?kick:0,tip=loose?1.45*u*u:0
    const height=r*(Math.cos(tip)+.098*Math.sin(tip))+(loose?.65*loss.force*Math.exp(-1.94*t)*Math.abs(Math.sin(8*t)):0)
    b.transform=root
    if(loose)b.put('sandShadow',s*(track+f*2.38),.027,f*2.65,.45+1.42*u,1,1.99,0x231222)
    b.transform=part.makeRotationZ(-s*tip).setPosition(s*(track+f*2.38),height,f*2.65).premultiply(root)
    b.put('oxWheel',0,0,0,r,r,r,0xffffff,0,(o.rollDistance-s*track*yaw+f*2.65)/r)
  }
  b.transform=root
  bundles(b,o,time,alpha*fade)
  const d=runDistance(o,t)
  const a=loss?oxPose(o.tile,d):o.ox
  animal(b,o.tile,a,d,near)
  if(!loss){
    b.transform=root
    b.put('box',0,1.784,0,.663,.158,.165,wood)
    for(const s of sides){
      rod(b,[s*.278,1.793,0],[s*.635,1.576,0],.144,wood)
      b.put('box',s*.751,1.583,0,.366,.138,.161,wood)
      b.put('box',s*.81,1.583,0,.128,.211,.21,jade)
      if(near){
        b.put('box',s*.81,1.583,0,.039,.223,.224,gold)
        b.put('box',s*.449,1.453,0,.093,.533,.09,dark)
      }
    }
  }
  const shiftX=x-axle.x,shiftZ=z-axle.z
  b.transform=root.makeRotationY(o.ox.yaw).setPosition(o.ox.x+shiftX,-.329*u,o.ox.z+shiftZ)
  b.put('box',0,.925,-shafts,1.79,.151,.165,wood)
  b.put('band',0,.951,-shafts,.165,.235,.165,jade)
  b.transform=null
  for(const s of sides){
    const [from,to]=shaft(o,s)
    from[0]+=shiftX
    from[2]+=shiftZ
    from[1]-=u*.329
    to[0]+=shiftX
    to[2]+=shiftZ
    to[1]-=1.502*u
    rod(b,from,to,.114,0x914623)
  }
  b.opacity=alpha
}
