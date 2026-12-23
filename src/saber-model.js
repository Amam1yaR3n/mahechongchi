import { Euler, Matrix4, Vector3 } from 'three'
import { section } from './animal-facets.js'
import { clamp, mix } from './rules.js'
import { elevation } from './terrain.js'
import { smooth } from './motion.js'

// Keep the patches of each coat on the facets as the head turns. All
// fixed details of a section share one draw and one contact surface.
const coat=0xda8432,honey=0xf2a84a,rust=0xad5422,cream=0xffdda0
const white=0xffebc9,ink=0x25181c,umber=0x613021,ivory=0xfff6de
const saddle=section(loft=>{
  // A deep chest and high shoulder break to a tucked waist and round croup.
  loft([[-1.56,.36,.68,-.16],[-1.12,.64,.88,-.61],[-.68,.7,.82,-.68],
    [-.17,.64,.64,-.55],[.34,.53,.52,-.35],[.88,.61,.57,-.48],[1.25,.51,.46,-.4],
    [1.48,.25,.25,-.18]],(i,k,tip)=>{
    if(i===4 || k<2 && i>=3)return cream
    if(i===3)return honey
    if((k===2 || k===4 || k===6) && (i===0 || i===1 && (tip || k===4)))return umber
    return i===0 ? rust : coat
  })
})
const skull=section((loft,hull)=>{
  loft([[-.68,.28,.105,-.24],[-.48,.47,.31,-.39],[-.17,.59,.51,-.5],
    [.18,.62,.51,-.54],[.53,.45,.32,-.36]],(i,k,tip)=>
    i>=3 ? cream : i===0 && k>1 && tip ? rust : i===1 ? honey : coat)
  hull(coat,[[-.334,.255,-.545],[.334,.255,-.545],[-.257,.017,-.647],[.257,.017,-.647],
    [0,.171,-.642],[0,.34,-.471],[0,.15,-.34]])
  for(const s of [-1,1]){
    const patch=(color,pts)=>hull(color,pts.map(([x,y,z])=>[s*x,y,z]))
    // Rounded black ears with a smaller warm inner plane.
    patch(umber,[[.24,.34,.02],[.35,.65,.08],[.54,.69,.12],[.64,.56,.14],
      [.57,.25,.23],[.36,.32,.31],[.39,.45,-.04]])
    patch(0xcf7751,[[.35,.42,-.04],[.4,.59,.02],[.53,.604,.052],[.558,.47,.04],[.44,.47,-.053]])
    patch(cream,[[.28,.02,-.55],[.52,.073,-.3],[.66,-.14,-.09],[.57,-.47,.04],
      [.455,-.55,-.19],[.23,-.31,-.62],[.51,-.2,-.46]])
    patch(umber,[[.47,.12,-.41],[.6,.18,-.18],[.56,.07,-.24],[.5,.025,-.39]])
    // Sloping brows, recessed eyes and tapered tear marks.
    patch(ink,[[.13,.14,-.655],[.365,.22,-.56],[.433,.175,-.494],[.309,.063,-.615],
      [.215,.06,-.638],[.29,.155,-.655],[.25,.13,-.456],[.34,.17,-.418]])
    patch(0xffb827,[[.18,.135,-.653],[.343,.175,-.621],[.267,.084,-.65],[.265,.135,-.678]])
    patch(ink,[[.24,.143,-.677],[.284,.156,-.674],[.267,.088,-.662],[.263,.13,-.686]])
    patch(white,[[.136,.168,-.653],[.37,.265,-.526],[.41,.236,-.511],[.26,.18,-.617],[.23,.18,-.5]])
    patch(umber,[[.155,.101,-.655],[.236,.072,-.653],[.37,-.083,-.652],[.282,-.046,-.688],[.297,.047,-.56]])
    patch(white,[[.015,-.065,-.8],[.18,-.047,-.735],[.373,-.145,-.697],[.351,-.262,-.732],
      [.206,-.321,-.766],[.008,-.268,-.811],[.12,-.195,-.827],[.19,-.18,-.51]])
    patch(0x8d411d,[[.067,.359,-.436],[.159,.452,-.295],[.27,.391,-.287],[.105,.273,-.507],[.147,.273,-.37]])
  }
  hull(ink,[[-.173,-.04,-.79],[.173,-.04,-.79],[.12,.016,-.744],[-.12,.016,-.744],
    [0,-.162,-.84],[0,-.043,-.86],[0,-.1,-.709]])
  hull(ink,[[-.3,-.233,-.662],[.3,-.233,-.662],[0,-.254,-.796],
    [-.27,-.345,-.609],[.27,-.345,-.609],[0,-.399,-.735],[0,-.26,-.39]])
})
const jaw=section(loft=>{
  loft([[-.45,.15,.039,-.069],[-.32,.255,.094,-.135],[.08,.34,.124,-.14],[.31,.29,.14,-.07]],
    i=>i<2 ? ink : white)
})
// Both blades are flattened sideways. Their cutting edges arc back
// towards the lower jaw and end below the chin.
const fangs=section((loft,hull)=>{
  for(const s of [-1,1]){
    const ring=(x,y,z,w,d)=>[[s*x+w,y,z],[s*x,y,z-d],[s*x-w,y,z],[s*x,y,z+d]]
    const base=ring(.276,-.174,-.676,.084,.095)
    const mid=ring(.31,-.59,-.719,.06,.082)
    const tip=ring(.325,-.865,-.642,.031,.049)
    hull(ivory,[...base,...mid])
    hull(ivory,[...mid,...tip,[s*.329,-.988,-.563]])
  }
})
const paw=section(loft=>{
  loft([[-.286,.119,.123,.01],[-.202,.218,.188,-.002],[.053,.197,.247,0],[.168,.13,.148,0]],
    (i,k)=>i>3?umber:k<=1?cream:honey)
})
export const saberGeometry={saberBody:saddle,saberHead:skull,saberFangs:fangs,saberJaw:jaw,saberPaw:paw}

const root=new Matrix4(),head=new Matrix4(),angles=new Euler(),scale=new Vector3()
function segment(b,x,y,z,X,Y,Z,w,color,round=false){
  const dx=X-x,dy=Y-y,dz=Z-z,span=Math.hypot(dx,dz),len=Math.hypot(span,dy)
  if(round)b.put('haunch',(X+x)/2,(Y+y)/2,(Z+z)/2,w,w,len+w*.66,color,
    Math.atan2(dx,dz),-Math.atan2(dy,span))
  else b.put('limb',(X+x)/2,(Y+y)/2,(Z+z)/2,w,len+w*.24,w,color,
    Math.atan2(dx,dz),Math.atan2(span,dy))
}

function legs(b,o,cy,tuck,near){
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  for(const side of [-1,1])for(const end of [-1,1]){
    // Same-side hind paw follows the forepaw. The stance interval moves
    // backwards by exactly the distance travelled, then the paw swings free.
    const front=end<0,x=side*(front?.467:.405),z=front?-.91:.95
    const u=(o.stride+(side<0?.5:0)+(front?0:.22))%1
    const swing=clamp((u-.62)/.38)
    const reach=u<.62 ? u-.31 : .31-.62*smooth(0,1,swing)
    const lift=Math.sin(Math.PI*swing)*o.walk
    const Z=z+2.08*reach*(1-tuck)+end*.42*tuck
    const floor=elevation(o.tile.land,o.x+(c*x+sn*Z)*o.size,o.z+(c*Z-sn*x)*o.size)
    const Y=clamp((floor-o.y)/o.size,-.49,.49)*(o.flight && !o.flight.landed?0:1)+.243*lift+tuck*(front?.64:.49)
    const hip=cy+(front?.217:.069),knee=mix(z,Z,.42)+(front?.27:-.37)
    const mid=mix(hip,Y,.48)+.08*lift
    const wrist=mix(knee,Z,.75)+(front?-.055:.235)
    const ankle=Y+(front?.294:.393)
    segment(b,x,hip,z,x,mid,knee,front?.601:.607,coat,true)
    if(near){
      segment(b,x,mid+.115,knee,x,ankle,wrist,front?.39:.304,front?honey:coat)
      b.put('haunch',x,ankle,wrist,.307,.285,.294,honey)
      segment(b,x,ankle,wrist,x,Y+.11,Z,.287,honey)
    }else segment(b,x,mid+.06,knee,x,Y+.09,Z,.32,honey)
    b.put('saberPaw',x,Y,Z,front?1.08:.91,1,1,0xffffff)
  }
}

export function drawSaber(b,o,near){
  const {size,yaw,flight:f}=o,t=o.phase,tuck=f?.tuck??0
  const alert=o.alert?.amount??0,watch=Math.max(alert,o.watch)
  const stride=o.stride*Math.PI*2
  const cy=1.311+.036*Math.cos(2*stride)*o.walk+.016*Math.sin(t*2.8)-.19*alert-.32*(f?.dip??0)
  if(near)b.put('sandShadow',o.x,(f?.ground??o.y)+.044,o.z,2.14*size,.01,4.42*size,0x413854,yaw)
  root.makeRotationFromEuler(angles.set(f?.pitch||0,yaw,f?.roll||0,'YXZ'))
  const m=root.elements,h=cy*size
  root.setPosition(o.x-m[4]*h,o.y+(1-m[5])*h,o.z-m[6]*h)
  b.transform=root.scale(scale.setScalar(size))
  b.put('saberBody',0,cy,0,1,1,1,0xffffff)
  legs(b,o,cy,tuck,near)
  const sway=.29*Math.sin(t*2.29)+.2*Math.sin(stride)*o.walk
  segment(b,0,cy+.16,1.29,sway,cy-.21,1.84,.232,rust)
  segment(b,sway,cy-.21,1.84,sway*1.47,cy-.18+.17*Math.sin(3*t)+.3*watch,2.15,.177,umber,true)
  const turn=o.look+.085*Math.sin(1.7*t)-.42*alert*(o.alert?.side??0)
  const chin=cy+.396+.178*watch+.045*Math.sin(2*stride+.95)*o.walk
  const x=-.45*Math.sin(turn),z=-1.32-.46*Math.cos(turn)
  segment(b,0,cy+.22,-1,x,chin,z,1.15,coat,true)
  head.makeRotationFromEuler(angles.set(-.053+.034*Math.sin(2.1*t)+.128*alert,turn,-.063*turn,'YXZ'))
  head.scale(scale.setScalar(.929)).setPosition(x,chin,z).premultiply(root)
  b.transform=head
  b.put('saberHead',0,0,0,1,1,1,0xffffff)
  b.put('saberFangs',0,0,0,1,1,1,0xffffff)
  b.put('saberJaw',0,-.369-.073*alert,-.302,1,1,1,0xffffff,0,-.037-.419*alert)
  b.transform=null
}
