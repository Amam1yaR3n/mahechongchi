import { Matrix4, TorusGeometry } from 'three'
import { section } from './animal-facets.js'
import { axle, track, tyre, motorWheel } from './motorcar.js'

const ink=0x202131,iron=0x303448,brass=0xffbc54,bronze=0xc97b32
const ivory=0xffe5ab,canvas=0xe4b776,leather=0x813728,deep=0x134344
const sides=[-1,1]

// Radial section about the local X axle. The angled shoulder and pale
// sidewall are part of the tyre, leaving daylight between the wooden spokes.
const motorWheelMesh=section((_,hull,tri)=>{
  const pt=(a,r,x)=>[x,r*Math.cos(a),r*Math.sin(a)]
  function strip(profile,n){
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n
      for(let j=1;j<profile.length;j++){
        const [r,x]=profile[j-1],[R,X,color]=profile[j]
        if(r)tri(pt(a,r,x),pt(a,R,X),pt(b,r,x),color)
        if(R)tri(pt(b,r,x),pt(a,R,X),pt(b,R,X),color)
      }
    }
  }
  strip([[.65,-.139],[.65,.139,iron],[.72,.139,bronze],[.75,.178,ink],[.865,.178,ivory],
    [.934,.162,ink],[1,.101,iron],[1,-.101,ink],[.934,-.162,iron],[.865,-.178,ink],
    [.75,-.178,ivory],[.72,-.139,ink],[.65,-.139,bronze]],18)
  strip([[0,.298],[.112,.298,brass],[.149,.237,bronze],[.19,.195,iron],[.19,-.195,iron],
    [.149,-.237,iron],[.112,-.298,bronze],[0,-.298,brass]],10)
  for(let i=0;i<8;i++){
    const points=[]
    for(const r of [.149,.66])for(const s of sides)for(const f of sides)
      points.push(pt(i*Math.PI/4+s*.042/r,r,f*.055))
    hull(0xe29342,points)
  }
})

// A single sweep from the rear wing down onto the running board and
// back over the front wheel. Each crease has its own flat normal.
const wings=section((_,hull)=>{
  const curve=[[-1.81,.586],[-1.691,.833],[-1.454,.975],[-1.145,1.017],
    [-.856,.944],[-.672,.736],[-.549,.462],[.552,.462],[.685,.753],
    [.858,.957],[1.13,1.034],[1.415,1.014],[1.674,.901],[1.851,.69]]
  for(const s of sides){
    for(let i=1;i<curve.length;i++){
      const v=[]
      for(const [z,y] of [curve[i-1],curve[i]])for(const x of [.543,.985]){
        v.push([s*x,y,z],[s*x,y-.063,z])
      }
      hull(i===7?iron:ink,v)
    }
    hull(bronze,[[s*.965,.402,-.566],[s*.965,.402,.56],[s*.965,.44,-.566],
      [s*.965,.44,.56],[s*.998,.405,-.561],[s*.998,.405,.55],[s*.998,.44,-.56],[s*.998,.44,.55]])
  }
})

function profile(hull,color,rows){
  const v=[]
  for(const [z,w,bottom,top,lip] of rows)for(const s of sides)
    v.push([s*w,bottom,z],[s*w,top-lip,z],[s*(w-lip),top,z])
  hull(color,v)
}
const coachwork=section((_,hull)=>{
  profile(hull,0x166154,[[-1.669,.474,.703,1.051,.104],[-1.511,.681,.532,1.184,.089],
    [-.84,.699,.541,1.143,.071],[.457,.638,.591,1.13,.076]])
  profile(hull,0x218473,[[.19,.621,.673,1.272,.13],[.54,.494,.642,1.303,.106],
    [1.692,.438,.636,1.234,.098]])
  profile(hull,brass,[[1.689,.451,.575,1.253,.097],[1.788,.451,.575,1.253,.097]])
  profile(hull,ink,[[1.77,.392,.62,1.181,.072],[1.801,.392,.62,1.181,.072]])
  profile(hull,leather,[[-1.389,.609,1.02,1.412,.097],[-1.17,.612,1.021,1.412,.096]])
  profile(hull,leather,[[-.696,.593,.936,1.36,.087],[-.539,.603,.936,1.336,.087]])
})
const hood=section((_,hull)=>{
  profile(hull,canvas,[[-1.636,.721,1.907,2.032,.054],[-1.443,.776,1.947,2.154,.129],
    [-.393,.781,1.986,2.194,.12],[.401,.789,1.976,2.126,.095],[.502,.761,1.972,2.059,.04]])
  profile(hull,0xb68354,[[-1.565,.689,1.119,2.012,.064],[-1.234,.692,1.152,2.062,.095]])
})

export const motorGeometry={motorWheelMesh,wings,coachwork,hood}
export const steeringRim=new TorusGeometry(.184,.019,5,12).toNonIndexed()
steeringRim.computeVertexNormals()

const root=new Matrix4(),body=new Matrix4()
const white=0xffffff
export function drawMotor(b,o,near,flight=0){
  const parent=b.transform
  root.makeRotationY(o.yaw).setPosition(o.x,o.y,o.z)
  if(o.tipped)root.multiply(body.makeRotationZ(-o.tipped*Math.PI/2).setPosition(-o.tipped*1.095,.985,0))
  if(parent)root.premultiply(parent)
  b.transform=root
  function box(...a){b.put('box',...a)}
  function disc(x,y,z,w,h,c,rx=0,rz=0){b.put('band',x,y,z,w,h,w,c,0,rx,rz)}
  if(!o.hit&&!o.tipped)b.put('sandShadow',.08,.024,0,3.02,1,5.66,0x120f24)
  const coast=o.parked?0:o.speed*(1-Math.exp(-3*flight))/(3*tyre)
  for(const front of [false,true]){
    const z=front?axle:-axle
    box(0,tyre,z,1.59,.101,.103,iron)
    for(const side of sides){
      const {steer,spin}=motorWheel(o,front,side)
      b.put('motorWheelMesh',side*track,tyre,z,tyre,tyre,tyre,white,steer,spin+coast)
    }
  }
  const moving=!o.parked&&!o.hit
  body.makeRotationZ(moving?.088*o.curve:0)
  body.setPosition(0,moving?.009*Math.sin(o.travel*2.88):0,0)
  b.transform=body.premultiply(root)
  box(0,.543,-.022,1.19,.155,3.418,ink)
  for(const name of ['wings','coachwork','hood'])b.put(name,0,0,0,1,1,1,white)
  b.put('motorWheelMesh',0,.872,-1.777,tyre,tyre,tyre,white,Math.PI/2)
  box(0,.41,1.88,1.649,.107,.106,iron)
  box(0,.406,-1.769,1.62,.112,.088,iron)
  box(0,1.141,-1.535,1.262,.062,.207,deep)
  box(0,1.618,-1.581,.971,.323,.054,leather,-.016)
  box(0,1.618,-1.613,.861,.222,.035,0x274357)
  box(0,1.412,.36,1.197,.236,.046,0x304957,-.099)
  box(0,1.539,.342,1.21,.035,.056,brass)
  for(const s of sides){
    box(s*.612,1.602,.319,.052,.827,.063,brass,-.104)
    box(s*.668,1.547,-.6,.049,.933,.05,ink,.161)
    box(s*.764,1.977,-.562,.072,.078,2.052,leather)
    box(s*.693,1.082,-.509,.028,.048,1.939,brass)
    disc(s*.642,1.077,1.64,.307,.229,bronze,Math.PI/2)
    disc(s*.642,1.077,1.759,.322,.061,brass,Math.PI/2)
    b.put('headlamp',s*.642,1.077,1.804,.25,.049,.25,0xffedaa,0,Math.PI/2)
    if(!near)continue
    box(s*.61,.909,1.609,.064,.354,.071,iron,0,0,-s*.328)
    box(s*.373,.43,1.704,.077,.103,.361,ink)
    box(s*.413,.408,-1.614,.078,.108,.343,ink)
    box(s*.599,.825,-1.676,.159,.188,.136,brass)
    b.put('glow',s*.599,.836,-1.75,.123,.125,.042,0xff3923)
    for(const z of [-1.203,-.553,.176])box(s*.686,.806,z,.029,.462,.029,deep)
    for(const z of [-1.084,-.427])box(s*.72,.988,z,.056,.043,.164,ivory)
    for(let i=0;i<5;i++)
      box(s*(.575-i*.0112),1.006,.586+i*.092,.03,.227,.038,deep,.123)
    box(s*.479,.93,1.383,.035,.547,.051,leather)
    box(s*.497,.862,1.383,.039,.078,.077,brass)
    box(s*.622,1.269,.42,.151,.174,.139,bronze)
    b.put('glow',s*.624,1.292,.434,.162,.089,.147,0xffda81)
    box(s*.703,1.57,-1.337,.044,1.007,.051,leather,.289)
  }
  // Leather motoring cap and goggles behind an open two-piece screen.
  const x=.303
  b.put('cloth',x,1.231,-.292,.417,.494,.314,0x4b3640,Math.PI-.156)
  disc(x,1.617,-.231,.294,.29,0xe19b68)
  disc(x,1.746,-.246,.339,.146,leather)
  if(near){
    // Frame rails and the propeller shaft remain visible after a roll.
    for(const s of sides){
      box(s*.438,.401,0,.091,.142,2.977,iron)
      for(const z of [-axle,axle])box(s*.632,.38,z,.086,.054,.697,0x694132)
    }
    disc(0,.35,-.319,.107,1.799,0x665044,Math.PI/2)
    b.put('stone',0,.375,-axle,.358,.326,.318,iron)
    box(0,.369,.922,.534,.262,.751,0x3c3b42)
    box(0,.241,.891,.391,.064,.547,iron)
    box(x,1.762,-.101,.287,.044,.177,leather,-.067)
    disc(x,1.657,-.227,.302,.058,ink)
    disc(x,1.479,-.247,.36,.091,0xd34422)
    for(const s of sides){
      disc(x+s*.081,1.66,-.082,.105,.05,brass,Math.PI/2)
      disc(x+s*.081,1.66,-.054,.074,.037,ink,Math.PI/2)
      b.put('band',x+s*.186,1.315,-.136,.126,.414,.128,0x4b3640,0,-1.185)
      disc(x+s*.174,1.259,.062,.113,.109,leather)
    }
    b.put('steeringRim',x,1.26,.075,1,1,1,ink,0,.841)
    box(x,1.26,.075,.336,.031,.031,iron,0,0,-o.curve*2.7)
    disc(x,1.161,.18,.052,.323,iron,-.817)
    box(0,1.033,1.814,.096,.097,.037,brass,0,0,Math.PI/4)
    for(let j=-4;j<=4;j++)box(j*.076,.883,1.805,.02,.504,.017,0x78614a)
    disc(0,1.281,1.724,.119,.085,bronze)
    disc(0,1.343,1.724,.162,.061,brass)
    box(0,.412,1.946,.424,.147,.042,ivory)
    box(0,.414,-1.832,.375,.13,.042,ivory)
  }
  b.transform=parent
}
