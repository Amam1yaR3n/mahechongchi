import { Euler, Matrix4, Vector3 } from 'three'
import { section } from './animal-facets.js'
import { clamp, mix } from './rules.js'
import { elevation } from './terrain.js'
import { smooth } from './motion.js'
import { forage, rhinoHoof } from './woolly-rhino.js'

const umber=0x593336,coal=0x382530,russet=0x975037,copper=0xb96c44
const flax=0xe79d60,black=0x201923,bark=0x714034,hoof=0x393039
const coat=section((loft,hull)=>{
  // Sharp shoulder peak, broad barrel and a low, rounded rump. A dark
  // saddle separates the winter mane from the lighter flank.
  loft([[-2.15,.62,.67,-.62],[-1.68,1.03,1.22,-.95],[-1.19,1.2,1.58,-1.09],
    [-.57,1.26,1.47,-1.16],[-.14,1.26,1.21,-1.14],[.54,1.22,1.06,-1.09],
    [1.37,1.13,1.12,-.91],[1.94,.92,.89,-.73],[2.22,.56,.5,-.39]],
    (i,k,tip)=>{
      if(i>=4)return coal
      if(k===4 || k===5 && i===0 && !tip)return i===0?bark:coal
      if(i===3)return k===3?umber:bark
      if(i===0)return k<=3?flax:copper
      return i===1 && k!==1?copper:russet
    })
  // Broad overlapping locks stay attached at the lower contour.
  for(const s of [-1,1]){
    for(const [z,w,top,bottom,len,color] of [
      [-1.64,.91,.27,-1.16,.43,bark],[-1.24,1.12,.45,-1.29,.46,russet],
      [-.74,1.19,.22,-1.12,.43,bark],[-.34,1.23,.04,-1.33,.29,coal],
      [.15,1.19,-.14,-1.21,.4,umber],[.63,1.14,-.06,-1.26,.46,bark],
      [1.17,1.07,.1,-1.14,.49,russet],[1.62,.99,.15,-1,.38,bark],
      [1.91,.76,.23,-.89,.29,umber]]){
      hull(color,[[s*(w-.23),top+.12,z],[s*(w+.052),top-.195,z],[s*(w-.06),-.44,z-len],
        [s*(w-.088),-.49,z+len],[s*(w-.39),-.75,z],[s*(w-.17),bottom,z+.18]])
    }
  }
  for(const [z,h,l] of [[-1.88,1.23,.43],[-1.54,1.57,.43],[-1.14,1.72,.42],[-.77,1.63,.34]]){
    hull(copper,[[-.34,h-.46,z],[.34,h-.46,z],[0,h-.61,z-l],[0,h-.46,z+l],[0,h,z+.15]])
  }
})

const face=section((loft,hull)=>{
  loft([[-2.17,.42,-.09,-.75],[-1.77,.57,.15,-.89],[-1.27,.51,.27,-.72],
    [-.77,.68,.65,-.81],[-.29,.8,.76,-.88],[.23,.72,.69,-.71],[.56,.57,.52,-.49]],
    (i,k)=>k<=1?coal:i>=3?umber:i===0?copper:k>=4?russet:bark)
  // Muzzle, lower lip and the ridge below the two horn sockets.
  loft([[-2.34,.31,-.32,-.63],[-2.21,.48,-.15,-.79],[-1.84,.526,-.12,-.81]],
    (i,k)=>i>=3?black:k===1?0x49303a:coal)
  loft([[-2.26,.36,-.728,-.805],[-1.93,.493,-.682,-.932],[-1.33,.427,-.54,-.81]],
    i=>i<2?black:umber)
  for(const s of [-1,1]){
    const patch=(color,v)=>hull(color,v.map(([x,y,z])=>[s*x,y,z]))
    patch(black,[[.31,-.332,-2.284],[.417,-.266,-2.214],[.484,-.372,-2.146],
      [.414,-.49,-2.233],[.328,-.446,-2.277],[.32,-.33,-2.147]])
    patch(bark,[[.43,.29,-1.28],[.614,.12,-.95],[.758,.21,-.62],
      [.839,-.22,-.249],[.645,-.84,-.37],[.591,-.53,-.92]])
    patch(umber,[[.407,.217,-1.17],[.716,.375,-.691],[.773,.205,-.586],
      [.687,.156,-.965],[.59,.095,-1.087],[.41,.12,-.79]])
    patch(black,[[.541,.13,-1.131],[.682,.202,-.962],[.697,.091,-.891],
      [.612,.013,-1.041],[.632,.123,-1.07],[.494,.098,-.958]])
    patch(0xffbe6a,[[.606,.125,-1.087],[.664,.151,-1.027],[.642,.085,-1.056],[.631,.122,-1.08]])
    patch(copper,[[.493,.246,-1.101],[.684,.379,-.916],[.743,.326,-.702],
      [.615,.236,-1.057],[.43,.24,-.872]])
    // Furred cheek and chin point backward as the head dips.
    patch(umber,[[.47,-.23,-1.02],[.71,-.2,-.783],[.746,-.36,-.47],
      [.524,-1.12,-.454],[.398,-.64,-.719]])
    patch(bark,[[.55,-.294,-.67],[.804,-.04,-.403],[.821,-.24,-.104],
      [.718,-.958,.066],[.561,-.6,-.12]])
    patch(umber,[[.257,.41,-.28],[.543,.41,-.53],[.837,.99,-.18],
      [.73,1.126,.026],[.498,1.083,.082],[.392,.588,.179]])
    patch(coal,[[.433,.651,-.405],[.719,.945,-.281],[.66,1.024,-.182],
      [.541,.947,-.181],[.506,.646,-.24]])
  }
  hull(umber,[[-.338,-.58,-1.522],[.338,-.58,-1.522],[0,-1.153,-1.023],
    [0,-.6,-.724],[0,-.866,-1.457]])
})

// A wide fore-and-aft base narrows to a laterally flattened, recurved
// blade. Connect consecutive rings so the concave edge remains visible.
const horns=section((loft,hull,tri)=>{
  function horn(rows,tip){
    const n=8
    const rings=rows.map(([y,z,w,d])=>Array.from({length:n},(_,i)=>{
      const a=2*Math.PI*i/n
      return [w*Math.cos(a),y,z+d*Math.sin(a)]
    }))
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      tri(rings[0][i],rings[0][j],[0,rows[0][0],rows[0][1]],bark)
      for(let k=1;k<rings.length;k++){
        const a=rings[k-1],b=rings[k],color=rows[k][4]
        tri(a[i],b[i],a[j],color)
        tri(a[j],b[i],b[j],color)
      }
      const end=rings.at(-1)
      tri(end[i],tip,end[j],0xffefc7)
    }
  }
  horn([[-.277,-1.756,.32,.423],[.191,-1.925,.348,.471,0x674239],
    [.312,-1.998,.307,.438,0xa17654],[.832,-2.284,.207,.322,0xd0a467],
    [1.384,-2.422,.108,.171,0xebcd91],[1.777,-2.416,.046,.077,0xffe6ac]],
    [0,2.099,-2.31])
  horn([[.074,-1.116,.237,.283],[.526,-1.184,.229,.267,0x77503f],
    [.747,-1.21,.158,.199,0xc69d68],[1.008,-1.173,.068,.091,0xe7c488]],
    [0,1.206,-1.082])
})
const foot=section((loft,hull)=>{
  loft([[-.392,.246,.205,.009],[-.197,.373,.335,0],[.14,.348,.392,0],[.32,.268,.278,.012]],
    i=>i>2?coal:umber)
  for(const s of [-1,0,1]){
    const x=s*.198,z=s?-.36:-.427
    hull(hoof,[[x-.102,.01,z],[x+.102,.01,z],[x-.086,.156,z+.015],
      [x+.09,.156,z+.015],[x,.221,z+.078],[x,.041,z+.18]])
  }
})
export const rhinoGeometry={rhinoCoat:coat,rhinoFace:face,rhinoHorns:horns,rhinoFoot:foot}

const root=new Matrix4(),head=new Matrix4(),angles=new Euler(),scale=new Vector3()
const contact=new Vector3(),lip=[]
for(let i=0;i<face.attributes.position.count;i++){
  contact.fromBufferAttribute(face.attributes.position,i)
  if(contact.z< -1.85 && contact.y<-.7 && !lip.some(v=>v.equals(contact)))lip.push(contact.clone())
}
function leg(b,x,y,z,Y,Z,w,color){
  const dy=y-Y,dz=z-Z
  b.put('limb',x,(y+Y)*.5,(z+Z)*.5,w,Math.hypot(dy,dz)+w*.18,w,color,0,Math.atan2(-dz,-dy))
}
const hoofPose={}
function hooves(b,o,cy,tuck,roll,near){
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw)
  for(const side of [-1,1])for(const end of [-1,1]){
    const front=end<0
    const {x,z,Z,lift,stomp}=rhinoHoof(o,side,end,tuck,hoofPose)
    const floor=elevation(o.tile.land,o.x+(x*c+Z*s)*o.size,o.z+(Z*c-x*s)*o.size)
    // Undo the shoulder roll about the chest at each planted hoof,
    // so neither the contact point nor the sole rolls across the snow.
    const ground=clamp((floor-o.y)/o.size,-.37,.37)
    const height=(o.flight && !o.flight.landed?0:ground)+.208*lift+.361*stomp+.47*tuck
    const X=x*Math.cos(roll)+(height-cy)*Math.sin(roll)
    const Y=cy+(height-cy)*Math.cos(roll)-x*Math.sin(roll)
    if(near && !o.flight && lift<.65)
      b.put('sandShadow',X,.039+Y-height+ground,Z,1.19,.01,1.26,0x453c4c,0,0,-roll)
    const joint=mix(z,Z,.5)+(front?.144:.24)+.158*lift
    const ankle=mix(cy,Y,.57)
    if(near){
      // The shaggy upper limb bulges at the shoulder and narrows
      // into the forearm. Its rounded ends tuck under the coat.
      const length=Math.hypot(cy-ankle,z-joint)
      b.put('haunch',x,(cy+ankle)/2,(z+joint)/2,front?.989:.914,front?1.061:.994,length+.79,
        front?0x844531:bark,0,Math.atan2(cy-ankle,joint-z))
      leg(b,x,ankle+.154,joint,Y+.165,Z,.63,umber)
    }else leg(b,x,cy,z,Y+.16,Z,.751,bark)
    b.put('rhinoFoot',X,Y,Z,1,1,1,0xffffff,0,0,-roll)
  }
}

// Powder leaves the shovel stroke, then falls back to the local snow.
// Use world space after release so clods never follow the rising head.
function powder(b,o){
  const t=o.phase%8-1.73
  if(t<0 || t>.68 || o.flight || o.alert)return
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw)
  for(let i=0;i<12;i++){
    const u=t-.014*i
    if(u<0)continue
    const X=.23+i*.078+u*(2.54+1.11*Math.sin(i*3.8))
    const Z=-3.97+.22*Math.cos(i*3.1)-u*(.67+1.2*Math.cos(i*1.68))
    const Y=.079+u*(2.56+1.85*Math.sin(i*4.63)-10*u)
    if(Y<0)continue
    const x=o.x+(X*c+Z*s)*o.size,z=o.z+(Z*c-X*s)*o.size
    const r=(.129+.086*Math.cos(i*3.25))*o.size*smooth(0,.055,Y)
    b.put('stone',x,elevation(o.tile.land,x,z)+Y*o.size,z,r,r*.86,r*1.24,0xe9f9ff,i+u*9)
  }
}

export function drawRhino(b,o,near){
  const {size,yaw,phase:t,flight:f}=o,alert=o.alert?.amount??0,tuck=f?.tuck??0
  const {down,turn}=forage(t)
  const feeding=(1-alert)*(f ? 1-smooth(0,.18,f.age)+smooth(.18,.5,f.settle) : 1)
  const graze=down*feeding
  const beat=o.stride*2*Math.PI,roll=.022*o.walk*Math.sin(beat)
  const cy=2.117+.043*o.walk*Math.sin(2*beat)+.019*Math.sin(2.5*t)-.087*alert-.52*(f?.dip??0)
  if(near){
    b.put('sandShadow',o.x,(f?.ground??o.y)+.051,o.z,3.72*size,.01,6.86*size,0x383243,yaw)
    powder(b,o)
  }
  root.makeRotationFromEuler(angles.set(f?.pitch||0,yaw,(f?.roll||0)+roll,'YXZ'))
  const m=root.elements,h=cy*size
  root.setPosition(o.x-m[4]*h,o.y+(1-m[5])*h,o.z-m[6]*h)
  b.transform=root.scale(scale.setScalar(size))
  b.put('rhinoCoat',0,cy,0,1,1,1,0xffffff)
  hooves(b,o,cy,tuck,roll,near)
  const flick=.18*Math.sin(t*3.3)+.26*alert
  b.put('limb',flick*.42,cy-.19,2.22,.166,1.055,.166,umber,0,-.32,flick)
  b.put('haunch',flick*.91,cy-.726,2.407,.253,.483,.28,coal,0,-.31,flick)
  const a=turn*feeding+.048*o.walk*Math.sin(beat)-.21*alert*(o.alert?.side??0)
  const pitch=-.129-.48*graze+.373*alert+.193*tuck+.036*o.walk*Math.cos(beat*2-.14)
  const neck=cy-.098-.029*graze
  head.makeRotationFromEuler(angles.set(pitch,a,.144*a,'YXZ'))
  head.setPosition(0,neck,-1.79).premultiply(root)
  // Follow the highest contact along the lower lip during the sweep.
  // The same transform is used by the horn sweep and by the renderer.
  if(graze>0){
    let gap=Infinity
    for(const point of lip){
      contact.copy(point).applyMatrix4(head)
      gap=Math.min(gap,contact.y-elevation(o.tile.land,contact.x,contact.z))
    }
    head.elements[13]+=smooth(.72,1,graze)*(.024*size-gap)
  }
  b.transform=head
  b.put('rhinoFace',0,0,0,1,1,1,0xffffff)
  b.put('rhinoHorns',0,0,0,1,1,1,0xffffff)
  b.transform=null
}
