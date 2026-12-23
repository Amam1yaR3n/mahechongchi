import { Euler, Matrix4, Vector3 } from 'three'
import { bearStep } from './cave-bear.js'
import { section } from './animal-facets.js'
import { elevation } from './terrain.js'
import { clamp, mix } from './rules.js'
import { smooth } from './motion.js'

const bronze=0x956044,russet=0x794931,fur=0x60392c,earth=0x482b28,dark=0x352329
const buff=0xcb905b,cream=0xf4c48b,black=0x211a24,ivory=0xffe3a9
const coat=section((loft,hull)=>{
  // Hip at the origin. A steep shoulder hump breaks the back line.
  loft([[-3.276,.535,.936,-.119],[-2.836,.874,1.391,-.618],
    [-2.352,1.091,1.729,-.813],[-1.935,1.172,1.663,-.938],
    [-1.13,1.074,1.254,-.958],[-.407,1.069,1.141,-.822],
    [.081,1.059,1.215,-.737],[.625,.813,.965,-.576],[.917,.471,.634,-.216]],
    (i,k,half)=>i===0?(k<=4?bronze:russet):i===1?(k<4?russet:fur):
      i===2?(k===5 && half?fur:earth):i===3?0x432827:0x382428)
  for(const s of [-1,1]){
    const patch=(color,vs)=>hull(color,vs.map(([x,y,z])=>[s*x,y,z]))
    // Overlapping wedges of longer guard hair around the shoulders.
    patch(russet,[[.426,1.37,-2.54],[.742,1.113,-2.89],[.951,.716,-2.835],
      [1.173,.391,-2.4],[1.206,.149,-1.751],[1.15,.912,-1.934],[.766,1.235,-1.651]])
    patch(fur,[[.79,.603,-2.76],[.843,.267,-2.966],[.987,-.454,-2.516],
      [1.154,.01,-2.361],[1.166,-.167,-1.991],[1.089,.396,-2.349]])
    patch(earth,[[.347,.223,-3.156],[.663,.358,-3.09],[.95,.088,-2.72],
      [.818,-.737,-2.35],[.476,-.771,-2.639],[.268,-.469,-2.963]])
    patch(0xb0764b,[[-.016,-.753,-2.78],[.593,-.466,-2.867],[.698,-.516,-2.63],
      [.441,-.764,-2.51],[0,-.965,-2.189],[.232,-.571,-2.415]])
  }
})
const face=section((loft,hull)=>{
  // Broad brow with a marked step down to a lighter, deep muzzle.
  loft([[-.774,.431,.262,-.346],[-.528,.646,.583,-.558],
    [-.163,.815,.856,-.721],[.245,.862,.831,-.674],[.614,.622,.579,-.41]],
    (i,k)=>i===0?bronze:i===1?russet:i===2?(k<3?earth:fur):dark)
  loft([[-1.29,.316,.041,-.255],[-1.058,.434,.184,-.332],
    [-.739,.485,.235,-.367],[-.413,.506,.314,-.392]],
    (i,k)=>i===0?buff:i===1?0xbd7d4f:i===2?0xde9e66:i===3?cream:black)
  loft([[-1.391,.181,.048,-.084],[-1.303,.335,.172,-.163],
    [-1.093,.314,.148,-.077]],i=>i===0?0x382934:black)
  for(const s of [-1,1]){
    const patch=(color,vs)=>hull(color,vs.map(([x,y,z])=>[s*x,y,z]))
    patch(earth,[[.46,.232,-.665],[.644,.361,-.506],[.782,.015,-.292],
      [.741,-.419,-.264],[.642,-.712,-.097],[.491,-.484,-.612],[.384,.016,-.615]])
    patch(black,[[.316,.236,-.751],[.461,.303,-.723],[.608,.291,-.624],
      [.646,.145,-.541],[.496,.097,-.711],[.373,.127,-.741],[.382,.158,-.563]])
    patch(0x100f17,[[.387,.204,-.753],[.458,.258,-.751],[.562,.218,-.701],
      [.526,.163,-.724],[.447,.131,-.756],[.431,.19,-.778],[.461,.19,-.717]])
    patch(0xd68b47,[[.412,.165,-.77],[.493,.163,-.752],[.526,.191,-.743],
      [.452,.137,-.762],[.456,.16,-.736]])
    patch(0xffefcf,[[.407,.213,-.782],[.443,.241,-.779],[.461,.203,-.778],
      [.429,.189,-.785],[.431,.196,-.741]])
    patch(0xad734c,[[.215,.433,-.613],[.344,.263,-.782],[.579,.322,-.659],
      [.686,.425,-.443],[.546,.502,-.497],[.284,.292,-.649]])
    patch(dark,[[.098,-.022,-1.395],[.192,.037,-1.381],[.275,-.001,-1.352],
      [.178,-.066,-1.399],[.196,-.009,-1.325]])
    patch(ivory,[[.269,-.241,-1.091],[.364,-.267,-1.021],[.282,-.251,-.912],[.337,-.499,-.947]])
    patch(fur,[[.708,.39,-.204],[.803,.473,.153],[.903,.035,.221],
      [.941,-.451,.517],[.779,-.35,.013],[.496,-.104,-.201]])
  }
})
const ear=section((loft)=>{
  loft([[-.173,.173,.315,-.054],[-.084,.256,.406,-.169],
    [.091,.253,.384,-.198],[.168,.151,.306,-.084]],(i,k)=>k===0?dark:k===1?russet:fur)
  loft([[-.191,.107,.253,.021],[-.169,.149,.303,-.013],[-.113,.159,.287,.028]],()=>0x331f23)
})
const jaw=section((loft,hull)=>{
  loft([[-.838,.234,-.058,-.194],[-.684,.358,-.021,-.284],
    [-.271,.443,.019,-.351],[.153,.524,.072,-.267]],(i,k)=>i<=1?black:k<=2?buff:earth)
  loft([[-.687,.191,-.032,-.086],[-.468,.277,.036,-.057],
    [-.04,.294,.049,-.107]],()=>0x9f4844)
  for(const s of [-1,1])hull(ivory,[[s*.173,-.093,-.765],[s*.261,-.107,-.704],
    [s*.193,-.069,-.607],[s*.219,.093,-.738]])
})
const paw=section((loft,hull)=>{
  loft([[-.538,.231,.204,.041],[-.381,.389,.295,.009],
    [-.102,.431,.427,.005],[.286,.32,.411,.007],[.415,.179,.272,.058]],
    i=>i<2?earth:i===2?dark:black)
  for(let i=-2;i<=2;i++){
    const x=i*.142,z=-.492+i*i*.024
    hull(0x402829,[[x-.084,.051,z],[x+.078,.049,z],[x,.066,z-.084],
      [x-.101,.183,z+.084],[x+.091,.171,z+.069],[x,.253,z+.009],[x,.308,z+.196]])
    hull(0xd4aa78,[[x-.047,.133,z-.037],[x+.046,.131,z-.042],
      [x,.209,z-.023],[x+.014*i,.024,z-.216]])
  }
})
export const bearGeometry={bearCoat:coat,bearFace:face,bearEar:ear,bearJaw:jaw,bearPaw:paw}

const root=new Matrix4(),spine=new Matrix4(),head=new Matrix4(),turn=new Matrix4()
const rot=new Euler(),scale=new Vector3()
function segment(b,x,y,z,Y,Z,w,h,color){
  b.put('haunch',x,(y+Y)*.5,(z+Z)*.5,w,h,Math.hypot(Y-y,Z-z)+.68*h,
    color,0,Math.atan2(y-Y,Z-z))
}
const pawPose={}
function legs(b,o,near,hip,tilt,sway){
  const {yaw,size,rear,flight:f}=o
  const c=Math.cos(yaw),s=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt)
  const fold=f?.tuck??0
  for(const side of [-1,1])for(const front of [false,true]){
    const {x,lift,z:planted}=bearStep(o,side,front,pawPose)
    const z=front?1.06+.34*st-2.19*ct:1.06
    const y=front?hip+.34*ct+2.19*st:hip
    // Feet stay in the world frame as the shoulders rise. Once free of
    // the snow, bring the wrists forward and let the claws hang down.
    const hang=front?smooth(0,.77,rear):0
    const pawZ=mix(planted,z-1.28+.092*side,hang)+fold*(front?.57:-.26)
    const floor=elevation(o.tile.land,o.x+size*(x*c+pawZ*s),o.z+size*(pawZ*c-x*s))
    const ground=f && !f.landed?0:clamp((floor-o.y)/size,-.38,.38)
    const pawY=mix(ground+.248*lift,y-1.21+side*.086*sway,hang)+fold*.694
    const jointY=mix(y,pawY,front?.53:.43)+.136*lift+.156*hang
    const jointZ=mix(z,pawZ,.54)+(front?.295:-.306)-.19*hang
    const curl=hang*(-1.01+.106*side*sway)-.24*lift-.49*fold
    const wristY=pawY+.259*Math.cos(curl)-.114*Math.sin(curl)
    const wristZ=pawZ+.259*Math.sin(curl)+.114*Math.cos(curl)
    if(near && !f && pawY-ground<.15)b.put('sandShadow',x,ground+.024,pawZ,1.22,.01,1.48,0x382534)
    segment(b,x,y+.121,z,jointY-.07,jointZ,front?.989:1.048,front?1.161:1.213,front?fur:earth)
    segment(b,x,jointY+.15,jointZ,wristY,wristZ,.719,.797,earth)
    b.put('bearPaw',x,pawY,pawZ,1,1,1,0xffffff,-side*(.092+.19*hang),curl,-side*.13*hang)
  }
}

export function drawBear(b,o,near){
  const {size,yaw,phase:t,rear,flight:f}=o
  const alert=o.alert?.amount??0
  const sway=Math.sin(t*2.68)
  const roll=.048*Math.sin(2*Math.PI*o.stride)*o.walk
  const dip=.155*Math.sin(rear*Math.PI)
  const hip=1.685+.177*rear-dip+.048*Math.cos(4*Math.PI*o.stride)*o.walk-.36*(f?.dip??0)
  const tilt=1.282*rear+.016*Math.sin(t*2.7)
  if(near)b.put('sandShadow',o.x+Math.sin(yaw)*size*rear,(f?.ground??o.y)+.046,
    o.z+Math.cos(yaw)*size*rear,3.74*size,.01,(6.33-2.82*rear)*size,0x3a3144,yaw)
  root.makeRotationFromEuler(rot.set(f?.pitch??0,yaw,f?.roll??0,'YXZ'))
  const m=root.elements,h=hip*size
  root.setPosition(o.x-m[4]*h,o.y+(1-m[5])*h,o.z-m[6]*h)
  b.transform=root.scale(scale.setScalar(size))
  legs(b,o,near,hip,tilt,sway)
  spine.makeRotationFromEuler(rot.set(tilt,0,roll,'YXZ')).setPosition(0,hip,1.06).premultiply(root)
  b.transform=spine
  b.put('bearCoat',0,0,0,1,1,1,0xffffff)
  // Counter-rotate at the atlas so the nose can keep sampling the air
  // while the back changes from nearly horizontal to almost upright.
  const pitch=-.126+.068*Math.sin(t*3.6)+rear*(.129+.098*Math.sin(t*6.3))+.193*alert
  const gaze=o.watch+.088*sway+.241*rear*Math.sin(2.52*t)-.19*(o.alert?.side??0)*alert
  head.makeRotationFromEuler(rot.set(pitch-tilt,0,0))
    .multiply(turn.makeRotationY(gaze))
    .setPosition(0,.56-.61*rear,-3.117-.089*rear).premultiply(spine)
  b.transform=head
  b.put('bearFace',0,0,0,1,1,1,0xffffff)
  const open=-.088+.057*rear+.739*alert+.142*(f?.tuck??0)
  b.put('bearJaw',0,-.294,-.422,1,1,1,0xffffff,0,-open)
  for(const side of [-1,1])
    b.put('bearEar',side*.553,.606,.076,1,1,1,0xffffff,side*.2,.18+.63*alert,-side*.46)
  b.transform=null
}
