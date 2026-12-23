import { Euler, Matrix4, Vector3 } from 'three'
import { section } from './animal-facets.js'
import { horseFoot, stride } from './courser.js'
import { mix } from './rules.js'

const grey=0xdedcd5, light=0xfff8e6, cool=0xb8b8bb, dusk=0x858698
const mane=0x2c2938, black=0x191927, leather=0x542633, red=0xb71829
const gold=0xffb433, jade=0x127779, sides=[-1,1]

// A high wither and croup, with a hollow along the saddle line.
const horseBody=section((loft)=>{
  loft([[-1.062,.133,1.57,1.184],[-.897,.336,1.773,.926],[-.639,.393,1.797,.915],
    [-.382,.343,1.703,.943],[.085,.408,1.708,.858],[.512,.382,1.837,.901],
    [.766,.322,1.736,.978],[.927,.167,1.53,1.12]],
    (i,k)=>i===0?light:i===4?dusk:i===3||k===1?cool:grey)
})

const horseNeck=section((loft,hull)=>{
  loft([[-.306,.149,.259,-.108],[-.023,.304,.507,-.357],[.221,.283,.741,-.294],
    [.435,.213,.927,.043],[.58,.17,.934,.331],[.702,.135,.797,.551]],
    (i,k)=>i===0?light:i>=3?cool:k<3?grey:0xf5eee3)
  // Three swept planes along the crest leave a notched silhouette.
  for(const points of [
    [[.71,.883],[.54,1.033],[.21,.958],[.422,.682]],
    [[.452,.947],[.289,.928],[-.003,.71],[.077,.538],[.398,.69]],
    [[.211,.799],[-.047,.699],[-.331,.356],[.011,.311]],
  ]){
    const v=[]
    for(const s of sides)for(const [z,y] of points)v.push([s*(y>.88?.062:.096),y,z])
    hull(mane,v)
  }
  for(const s of sides){
    hull(0x444053,[[s*.102,.862,.31],[s*.052,.95,.379],[s*.143,.656,.233],
      [s*.149,.672,.04],[s*.105,.789,.15]])
  }
})

const horseHead=section((loft,hull)=>{
  loft([[-.211,.124,.141,-.129],[-.034,.207,.251,-.236],[.141,.214,.213,-.291],
    [.279,.159,.087,-.309],[.477,.138,-.115,-.394],[.54,.093,-.207,-.379]],
    (i,k)=>i===0?light:i>2?cool:k>3?grey:0xf9f4e9)
  loft([[.39,.121,-.091,-.386],[.502,.154,-.166,-.437],[.59,.118,-.231,-.394]],
    (i,k)=>i>=3?0x504556:k===1?dusk:0x786e79)
  hull(mane,[[0,.278,-.085],[-.138,.227,.027],[.091,.234,.108],
    [-.068,.108,.279],[.052,.214,.214],[-.047,.269,.096]])
  for(const s of sides){
    hull(black,[[s*.171,.094,.181],[s*.213,.081,.126],[s*.207,-.006,.16],
      [s*.157,.031,.238],[s*.213,.058,.191]])
    hull(black,[[s*.134,-.222,.51],[s*.153,-.288,.523],[s*.105,-.28,.599],
      [s*.104,-.227,.578],[s*.116,-.262,.529]])
  }
})

const horseEar=section((_,hull)=>{
  hull(cool,[[0,0,-.055],[.071,.096,.013],[-.071,.096,.013],[0,.087,-.082],
    [0,.027,.057],[0,.263,-.035]])
  hull(0x8c5b5c,[[0,.046,.056],[.045,.094,.037],[-.045,.094,.037],[0,.209,-.009]])
})

const horseSaddle=section((loft,hull)=>{
  // The blanket folds down on either side of the ribs. Each border
  // follows that fold, clear of the swinging brass stirrup.
  loft([[-.514,.252,1.786,1.563],[-.366,.36,1.822,1.37],[.281,.368,1.826,1.408],
    [.374,.272,1.809,1.568]],()=>red)
  loft([[-.454,.224,1.94,1.703],[-.341,.301,1.941,1.669],[-.171,.28,1.84,1.664],
    [.152,.266,1.845,1.678],[.225,.304,1.986,1.699],[.292,.218,1.98,1.726]],i=>i===0?0x7e3b2c:leather)
  for(const s of sides){
    function panel(color,x,y,z,w,h,d){
      const v=[]
      for(const X of [x-w,x])for(const Y of [y,y+h])for(const Z of [z,z+d])v.push([s*X,Y,Z])
      hull(color,v)
    }
    panel(red,.407,1.142,-.483,.121,.441,.805)
    const fold=[]
    for(const z of [-.482,.321])for(const [x,y] of [[.405,1.56],[.29,1.762],[.221,1.792],[.283,1.449]])fold.push([s*x,y,z])
    hull(red,fold)
    panel(gold,.417,1.156,-.474,.042,.042,.786)
    panel(gold,.415,1.19,-.474,.041,.366,.041)
    panel(leather,.433,1.491,-.345,.112,.122,.582)
    panel(gold,.437,1.523,-.332,.012,.027,.555)
    panel(gold,.419,1.196,.275,.049,.37,.043)
    panel(0x832126,.414,1.204,-.415,.033,.043,.737)
    for(const [x,r,c] of [[.421,.114,gold],[.429,.079,jade]]){
      const v=[]
      for(const a of [x-.019,x])for(const k of [0,1,2,3])
        v.push([s*a,1.361+Math.sin(k*Math.PI/2)*r,-.269+Math.cos(k*Math.PI/2)*r])
      hull(c,v)
    }
  }
})

const horseHoof=section((_,hull)=>{
  const v=[]
  for(const s of sides)v.push([s*.092,0,.088],[s*.058,0,.152],[s*.083,0,-.069],
    [s*.063,.132,.059],[s*.052,.115,-.057])
  hull(black,v)
})
const horseTail=section((loft,hull)=>{
  loft([[-.968,.026,-.525,-.569],[-.721,.119,-.347,-.611],[-.53,.146,-.195,-.526],
    [-.218,.085,.031,-.229],[.042,.076,.039,-.132]],i=>i<=1?mane:black)
  hull(0x474358,[[.086,-.079,-.196],[.108,-.243,-.609],[.047,-.281,-.88],
    [-.102,-.279,-.672],[-.071,-.121,-.262],[0,-.38,-.573]])
})

export const horseGeometry={horseBody,horseNeck,horseHead,horseEar,horseSaddle,horseHoof,horseTail}

const root=new Matrix4(),body=new Matrix4(),neck=new Matrix4(),head=new Matrix4()
const rot=new Euler(),joint=new Vector3(),ring=new Vector3()
// Legs, reins and stirrups use the same primitives. Identify them by
// their animated parent while the sweep is visiting the actual face.
export function horseAccent(type,parent){
  if(type==='horseTail'||type==='horseHoof'||type==='horseSaddle')return type
  if(type==='horseHead'||type==='horseEar')return 'horseMuzzle'
  if(type==='haunch')return 'horseLeg'
  if(type==='limb'||type==='stone'){
    if(parent===head)return 'horseBridle'
    return parent===body?'horseStirrup':'horseLeg'
  }
  return null
}

function rod(b,x,y,z,X,Y,Z,w,c){
  const dx=X-x,dy=Y-y,dz=Z-z
  b.put('limb',(x+X)*.5,(y+Y)*.5,(z+Z)*.5,w,Math.hypot(dx,dy,dz)+.22*w,w,c,
    Math.atan2(dx,dz),Math.atan2(Math.hypot(dx,dz),dy))
}

function legs(b,o,near){
  const tuck=o.flight?.tuck??0
  for(const side of sides)for(const front of [true,false]){
    const f=horseFoot(o,front,side)
    const {x,y,z}=joint.set(side*.211,1.403,front?.63:-.684).applyMatrix4(body)
    const fold=tuck*(side>0?1:.86)
    const X=mix(f.x,x,fold),Y=mix(f.y,front?.754:.487,fold)
    const Z=mix(f.z,front?.433:-1.319,fold)
    const lift=mix(f.lift,1,fold)
    // Upper arm slopes back, thigh forward. The knee and hock bend in
    // opposite directions as the toe clears the ground.
    const ey=y-(front?.411:.438)+.061*lift
    const ez=z+(front?-.108:.206)+.36*(Z-z)
    const ky=Y+.095, dz=Z-ez,dy=ey-ky
    const span=Math.hypot(dz,dy)
    const bend=(front?1:-1)*Math.sqrt(Math.max(.008,.491**2-.25*span*span))*(.52+.46*lift)
    const kz=(ez+Z)*.5+bend*dy/span, K=(ey+ky)*.5+bend*dz/span
    b.put('haunch',x,(y+ey)*.5,(z+ez)*.5,front?.291:.354,front?.384:.471,
      Math.hypot(y-ey,z-ez)+.367,grey,0,Math.atan2(y-ey,ez-z))
    rod(b,x,ey+.127,ez,x,K,kz,front?.181:.204,cool)
    const k=near?.34:0
    rod(b,x,K,kz,mix(X,x,k),mix(ky,K,k),mix(Z,kz,k),.116,0x48414e)
    if(near){
      b.put('stone',x,K,kz,.194,.198,.19,cool)
      rod(b,X,ky,Z,mix(X,x,.365),mix(ky,K,.365),mix(Z,kz,.365),.126,light)
    }
    const curl=mix(.57*f.lift*Math.sin((f.u+.18)*Math.PI*1.41),front?.87:.518,fold)
    b.put('horseHoof',X,Y,Z,1,1,1,0xffffff,0,curl)
  }
}

export function drawHorse(b,o,near){
  const {x,z,y,yaw,flight:f}=o
  const beat=o.travel*Math.PI*2/stride
  const alert=o.alert?.amount??0, tuck=f?.tuck??0
  const bob=.072*Math.cos(beat+.91)*(1-tuck)-(f?.dip??0)
  const pitch=.057*Math.sin(beat-1.2)*(1-tuck)
  const lean=(o.bank??0)+.019*Math.cos(beat)
  b.put('sandShadow',x+.05,.023,z,1.57+y*.21,1,3.92+y*.16,0x26192b,yaw)
  root.makeRotationFromEuler(rot.set(f?.pitch??0,yaw,f?.roll??0,'YXZ'))
  const m=root.elements
  root.setPosition(x-m[4]*1.32,y+(1-m[5])*1.32,z-m[6]*1.32)
  b.transform=root
  body.makeRotationFromEuler(rot.set(pitch,0,-lean,'YXZ'))
  const v=body.elements
  body.setPosition(-v[4]*1.13,bob+(1-v[5])*1.13,-v[6]*1.13)
  legs(b,o,near)
  b.transform=body.premultiply(root)
  b.put('horseBody',0,0,0,1,1,1,0xffffff)
  b.put('horseSaddle',0,0,0,1,1,1,0xffffff)
  b.put('horseTail',0,1.605,-.972,1.06,1.4,1,0xffffff,.259*Math.sin(.52*beat),.17*Math.sin(beat+.8)+.29*alert+.193*tuck)
  const nod=.086*Math.sin(beat+.94)-.284*alert-.12*tuck
  const turn=.06*Math.cos(.5*beat)+o.bank*.77-.23*alert*(o.alert?.side??0)
  b.transform=neck.makeRotationFromEuler(rot.set(nod,turn,0,'YXZ')).setPosition(0,1.36,.514).premultiply(body)
  b.put('horseNeck',0,0,0,1,1,1,0xffffff)
  b.transform=head.makeRotationX(.065*Math.sin(beat+.13)-.152*alert).setPosition(0,.746,.626).premultiply(neck)
  b.put('horseHead',0,0,0,1,1,1,0xffffff)
  for(const s of sides){
    b.put('horseEar',s*.119,.166,-.039,1,1,1,0xffffff,s*(.357+.26*Math.sin(beat*.24)),
      .114-.17*alert,-s*.237)
    if(!near)continue
    b.put('stone',s*.209,.062,.181,.026,.026,.026,light)
    rod(b,s*.177,.182,-.081,s*.226,-.052,.112,.043,red)
    rod(b,s*.226,-.052,.112,s*.165,-.237,.376,.043,red)
    rod(b,s*.129,-.377,.363,s*.165,-.237,.376,.043,red)
    rod(b,s*.129,-.377,.363,0,-.39,.351,.043,red)
    rod(b,s*.165,-.237,.376,s*.122,-.077,.387,.043,red)
    rod(b,s*.122,-.077,.387,0,-.008,.378,.046,red)
    b.put('stone',s*.165,-.237,.376,.066,.091,.085,gold)
  }
  if(near)for(const s of sides){
    b.transform=body
    const swing=.078*Math.sin(beat+.537)
    rod(b,s*.399,1.58,.054,s*.451,1.041,.035+swing,.061,leather)
    for(const t of sides){
      rod(b,s*.451,1.061,.035+swing,s*.472,.889,.035+swing+t*.081,.032,gold)
    }
    rod(b,s*.472,.889,swing-.046,s*.472,.889,swing+.116,.046,gold)
    // Two slack reins, each anchored in the animated bit and saddle.
    joint.set(s*.452,1.425+.029*Math.sin(beat),.713).applyMatrix4(body)
    ring.set(s*.165,-.237,.376).applyMatrix4(head)
    b.transform=null
    rod(b,joint.x,joint.y,joint.z,ring.x,ring.y,ring.z,.028,leather)
    ring.set(s*.246,1.904,.241).applyMatrix4(body)
    rod(b,joint.x,joint.y,joint.z,ring.x,ring.y,ring.z,.028,leather)
  }
  b.transform=null
}
