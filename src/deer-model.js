import { Euler, Matrix4, Vector3 } from 'three'
import { section } from './animal-facets.js'
import { elevation } from './terrain.js'
import { clamp, mix } from './rules.js'
import { smooth } from './motion.js'
import { deerBrace, deerStep } from './giant-deer.js'

const coat=0xad6035,sun=0xce8543,dusk=0x7b4031,mane=0x522f2b
const cream=0xffe5af,white=0xfff1d5,ink=0x231822,hoof=0x30232a
const body=section((loft,hull)=>{
  loft([[-1.51,.31,.39,-.39],[-1.18,.624,.765,-.727],[-.7,.685,.811,-.78],
    [-.23,.65,.644,-.642],[.52,.59,.546,-.468],[1.13,.638,.618,-.552],
    [1.58,.493,.463,-.413],[1.769,.265,.253,-.23]],
    (i,k,half)=>{
      if(k>6 && i!==0)return cream
      if(i===4)return k<2?mane:cream
      if(i===3)return k<2?dusk:k>3 && half?cream:0xe6a962
      if(i===0)return k<4?dusk:coat
      return k<2?dusk:i===1?sun:coat
    })
  for(const s of [-1,1]){
    hull(cream,[[s*.31,.26,1.71],[s*.536,.067,1.495],[s*.504,-.199,1.48],
      [s*.218,-.381,1.675],[0,-.14,1.76]])
  }
})

// The dark ruff and pale throat pivot together at the brisket. The
// upper end of the neck sits behind the jaw, below the ear bases.
const neck=section((loft,hull)=>{
  hull(mane,[[0,.41,.54],[-.538,.033,.164],[.538,.033,.164],
    [-.46,-.28,-.201],[.46,-.28,-.201],[0,-.51,-.681],[0,.33,-.91],
    [-.28,.56,-.759],[.28,.56,-.759],[-.299,1.35,-.469],[.299,1.35,-.469],
    [-.277,1.301,-.901],[.277,1.301,-.901],[0,1.05,-1.053]])
  for(const s of [-1,1]){
    const patch=(color,vs)=>hull(color,vs.map(([x,y,z])=>[s*x,y,z]))
    patch(dusk,[[.41,.056,.197],[.531,.08,-.25],[.351,.76,-.78],
      [.33,1.3,-.743],[.261,1.46,-.456],[.241,.71,-.044],[.158,.245,-.39]])
    patch(0xe3ad6e,[[.053,.94,-1.054],[.265,.913,-.961],[.326,1.309,-.917],
      [.14,1.339,-1.132],[0,1.25,-1.195],[.013,.72,-.956]])
    patch(mane,[[.42,.094,-.49],[.237,.588,-.816],[.167,.186,-.783],
      [.024,-.518,-.67],[.289,-.397,-.466],[.057,.25,-.483]])
  }
  hull(cream,[[0,1.257,-1.211],[-.163,1.1,-1.103],[.163,1.1,-1.103],
    [0,.506,-.905],[0,1.142,-.81]])
})

const head=section((loft,hull)=>{
  loft([[-.998,.223,-.143,-.428],[-.75,.227,-.004,-.456],
    [-.382,.352,.307,-.387],[-.047,.411,.435,-.404],[.247,.354,.378,-.285],
    [.396,.218,.214,-.176]],(i,k)=>i>=3?cream:i===0?sun:k===1?dusk:coat)
  loft([[-1.099,.148,-.18,-.315],[-.973,.223,-.107,-.377],[-.876,.228,-.113,-.28]],()=>ink)
  loft([[-1.02,.151,-.362,-.432],[-.86,.222,-.34,-.486],[-.533,.27,-.238,-.431]],i=>i<=1?mane:white)
  for(const s of [-1,1]){
    const patch=(color,vs)=>hull(color,vs.map(([x,y,z])=>[s*x,y,z]))
    patch(cream,[[.233,-.146,-.687],[.31,-.063,-.531],[.404,.044,-.206],
      [.387,-.121,-.09],[.309,-.218,-.358],[.232,-.221,-.562]])
    patch(ink,[[.267,.033,-.566],[.347,.163,-.419],[.406,.135,-.245],
      [.39,.043,-.247],[.361,-.003,-.373],[.342,.064,-.482],[.25,.067,-.348]])
    patch(white,[[.327,.107,-.481],[.352,.128,-.45],[.363,.097,-.448],[.344,.086,-.472]])
    patch(0xf2c38b,[[.239,.114,-.519],[.308,.239,-.414],[.378,.202,-.235],
      [.343,.17,-.403],[.263,.153,-.371]])
  }
})
const ear=section((loft,hull)=>{
  hull(dusk,[[0,0,0],[.091,.281,-.09],[-.091,.281,-.09],[0,.314,.099],
    [.151,.417,-.046],[-.151,.417,-.046],[0,.711,-.037]])
  hull(cream,[[0,.152,-.087],[.103,.397,-.084],[-.103,.397,-.084],
    [0,.599,-.058],[0,.41,-.026]])
})

const rootBrown=0x77422b,beam=0xa06538,bronze=0xbc854a,bone=0xe7b374,tip=0xffe7b3
const rack=section((loft,hull,tri)=>{
  for(const s of [-1,1]){
    const mirror=([x,y,z])=>[s*x,y,z]
    const facet=(a,b,c,color,part)=>s>0?tri(a,b,c,color,part):tri(c,b,a,color,part)
    const patch=(color,vs)=>hull(color,vs.map(mirror))
    // Pedicle, curved main beam and the forward fork above the eye.
    patch(rootBrown,[[.107,.257,-.15],[.345,.255,-.118],[.28,.267,.151],
      [.162,.278,.118],[.356,.716,.043],[.536,.626,-.038],[.439,.574,.203]])
    patch(beam,[[.266,.543,.054],[.399,.54,-.103],[.448,.52,.183],
      [.547,.783,.022],[1.143,.808,.046],[1.082,.994,.236],[.994,.742,.267]])
    patch(bronze,[[.324,.591,-.061],[.492,.65,.069],[.5,.772,-.012],
      [.704,.807,-.443],[.801,.927,-.48],[.676,.961,-.355]])
    patch(tip,[[.668,.829,-.41],[.78,.907,-.471],[.684,.954,-.364],[.804,1.19,-.658]])
    patch(bone,[[.691,.677,.049],[.887,.779,.114],[.836,.85,.19],[.822,1.419,.033]])

    // A scalloped palm is cupped in depth. Each tine grows out of a
    // specific rim edge, keeping the slots open on both sides.
    const rim=[
      [.898,.792,.064],[1.114,1.012,.102],[1.414,1.266,.257],[1.631,1.377,.369],
      [2.015,1.521,.522],[2.238,1.525,.675],[2.554,1.51,.778],[2.745,1.427,.783],
      [2.81,1.235,.665],[2.667,1.101,.504],[2.502,.942,.392],[2.271,.85,.316],
      [1.994,.762,.229],[1.626,.721,.167],[1.267,.714,.122],
    ]
    const tines={
      1:[1.083,1.918,.349],3:[1.841,2.423,1.014],5:[2.859,2.373,1.349],
      7:[3.71,1.739,1.216],9:[3.64,.99,.486],11:[2.658,.479,-.103],
    }
    const front=rim.map(([x,y,z])=>mirror([x,y,z-.061]))
    const back=rim.map(([x,y,z])=>mirror([x,y,z+.061]))
    const ridge=mirror([1.976,1.091,.149]),rear=mirror([1.976,1.091,.547])
    for(let i=0;i<rim.length;i++){
      const j=(i+1)%rim.length
      const A=front[i],B=front[j],C=back[j],D=back[i]
      facet(ridge,A,B,i<2||i>=12?beam:i<7?bone:bronze)
      facet(rear,C,D,i<2||i>=12?beam:bronze)
      const point=tines[i]
      if(!point){
        facet(B,A,D,bone)
        facet(B,D,C,bone)
        continue
      }
      const end=mirror(point),base=[B,A,D,C]
      const mid=base.map(v=>v.map((n,k)=>mix(n,end[k],.56)+(k===1?-.079:k===2?.043:0)))
      for(let a=0;a<4;a++){
        const b=(a+1)%4
        facet(base[a],base[b],mid[a],bone,'deerTine')
        facet(mid[a],base[b],mid[b],bone,'deerTine')
        facet(mid[a],mid[b],end,tip,'deerTine')
      }
    }
  }
})
const foot=section((loft,hull)=>{
  for(const s of [-1,1])hull(hoof,[[s*.009,.003,-.227],[s*.105,.003,-.158],[s*.128,.015,.071],
    [s*.032,.019,.128],[s*.046,.195,.022],[s*.104,.132,-.071],[s*.022,.126,-.193]])
})
export const deerGeometry={deerBody:body,deerNeck:neck,deerHead:head,deerEar:ear,deerRack:rack,deerHoof:foot}

const root=new Matrix4(),throat=new Matrix4(),skull=new Matrix4()
const angles=new Euler(),scale=new Vector3()
function legSegment(b,x,y,z,Y,Z,w,color,upper=false){
  const h=Math.hypot(y-Y,z-Z)
  if(upper)b.put('haunch',x,(y+Y)/2,(z+Z)/2,w*.87,w,h+.65*w,color,0,Math.atan2(y-Y,Z-z))
  else b.put('limb',x,(y+Y)/2,(z+Z)/2,w,h+.2*w,w,color,0,Math.atan2(Z-z,Y-y))
}

const stridePose={}
function legs(b,o,cy,near,brace){
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw)
  const f=o.flight,tuck=f?.tuck??0
  const u=f?clamp(f.age/f.duration):0
  for(const side of [-1,1])for(const end of [-1,1]){
    const front=end<0
    const {x,z,step,lift}=deerStep(o,side,end,stridePose)
    const fold=front?brace:0
    const reach=front?mix(.66,-.93,smooth(.35,.85,u)):mix(1.31,-.12,smooth(.52,.96,u))
    const Z=z+step*3.04*(1-tuck)+reach*tuck+.25*fold
    const floor=elevation(o.tile.land,o.x+(c*x+s*Z)*o.size,o.z+(c*Z-s*x)*o.size)
    const ground=f && !f.landed?0:clamp((floor-o.y)/o.size,-.4,.4)
    const Y=ground+.347*lift+.73*fold+tuck*(front?1.07:.473)
    const knee=mix(z,Z,.23)+(front?.204:-.383)
    const joint=mix(cy,Y,.406)+.118*lift
    const ankle=mix(knee,Z,.62)+(front?-.187:.313)+(front?-.31:0)*(lift+fold+tuck)
    const height=mix(joint,Y,.472)+.147*lift+.12*fold
    if(near && !f && Y-ground<.15)
      b.put('sandShadow',x,ground+.027,Z,.57,.01,.72,0x524557)
    legSegment(b,x,cy,z,joint,knee,front?.452:.57,front?coat:0xba713e,true)
    if(near){
      legSegment(b,x,joint+.132,knee,height,ankle,.239,coat)
      legSegment(b,x,height+.053,ankle,Y+.125,Z,.154,mane)
      b.put('deerHoof',x,Y,Z,1,1,1,0xffffff)
    }else legSegment(b,x,joint,knee,Y+.049,Z,.198,dusk)
  }
}

export function drawDeer(b,o,near){
  const {phase:t,size,yaw,flight:f,watch}=o
  const alert=o.alert?.amount??0,beat=2*Math.PI*o.stride,tuck=f?.tuck??0
  const brace=deerBrace(o)
  const bob=.051*o.walk*Math.cos(2*beat)+.016*Math.sin(t*2.4)
  const cy=2.094+bob+.163*brace-.414*(f?.dip??0)
  if(near)b.put('sandShadow',o.x,(f?.ground??o.y)+.049,o.z,2.43*size,.01,4.81*size,0x43394b,yaw)
  root.makeRotationFromEuler(angles.set(f?.pitch||0,yaw,f?.roll||0,'YXZ'))
  const m=root.elements,h=cy*size
  root.setPosition(o.x-m[4]*h,o.y+(1-m[5])*h,o.z-m[6]*h)
  b.transform=root.scale(scale.setScalar(size))
  b.put('deerBody',0,cy,0,1,1,1,0xffffff,0,.13*brace)
  legs(b,o,cy,near,brace)
  const flick=.13*Math.sin(4*t)+.39*alert
  b.put('haunch',flick*.16,cy+.084+alert*.142,1.807,.248,.263,.541,white,flick,.61-.94*alert)
  // The ears, skull and rack use a common local frame. Lift the neck
  // before banking the palms, with a slight counter-pitch in flight.
  const gaze=o.look+.176*Math.sin(t*1.73)*(1-watch)-.375*(o.alert?.side??0)*alert
  const raise=.087*watch+.189*alert-.109*tuck
  throat.makeRotationFromEuler(angles.set(-.149+.045*Math.sin(t*2)+raise,.345*gaze,0,'YXZ'))
  throat.setPosition(0,cy+.105+.165*brace,-1.083).premultiply(root)
  b.transform=throat
  b.put('deerNeck',0,0,0,1,1,1,0xffffff)
  skull.makeRotationFromEuler(angles.set(.139+.043*Math.sin(2*beat)*o.walk-.52*raise-.44*(f?.pitch||0),
    gaze*.655,-.079*gaze-.24*(f?.roll||0),'YXZ'))
  skull.setPosition(0,1.42,-.773).premultiply(throat)
  b.transform=skull
  b.put('deerHead',0,0,0,1,1,1,0xffffff)
  b.put('deerRack',0,0,0,1,1,1,0xffffff)
  for(const side of [-1,1]){
    const tip=1.311-.295*watch+.21*alert+.148*Math.sin(t*3.71+side)
    b.put('deerEar',side*.249,.18,.131,1,1,1,0xffffff,side*(.097+.17*watch),.22,-side*tip)
  }
  b.transform=null
}
