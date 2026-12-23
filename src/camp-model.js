import { Vector3 } from 'three'
import { section } from './animal-facets.js'

const umber=0x552d27,bark=0x754029,cut=0xd59a5f,cord=0xd19754
const hide=0xb65730,ochre=0xd18343,ink=0x792d23,bone=0xffdf9a
const snow=0xe6f5ff,blue=0xb2d5ea
// A succession of polygonal rings, including the cut ends. Use a
// common radial frame through the bends of a tusk or a forked pole.
function timber(tri,rows,color,end=cut,n=7){
  const axis=new Vector3(...rows.at(-1)).sub(new Vector3(...rows[0])).normalize()
  const a=new Vector3().crossVectors(axis,Math.abs(axis.z)<.92?new Vector3(0,0,1):new Vector3(0,1,0)).normalize()
  const b=new Vector3().crossVectors(axis,a)
  const rings=rows.map(([x,y,z,r])=>Array.from({length:n},(_,i)=>{
    const t=2*Math.PI*(i+.12)/n
    return new Vector3(x,y,z).addScaledVector(a,r*Math.cos(t)).addScaledVector(b,r*Math.sin(t)).toArray()
  }))
  for(let i=0;i<n;i++){
    const j=(i+1)%n
    for(let k=1;k<rings.length;k++){
      const A=rings[k-1],B=rings[k]
      const tint=typeof color==='function'?color(k,i):color
      tri(A[i],A[j],B[j],tint)
      tri(A[i],B[j],B[i],tint)
    }
    tri(rows[0].slice(0,3),rings[0][j],rings[0][i],end)
    tri(rows.at(-1).slice(0,3),rings.at(-1)[i],rings.at(-1)[j],end)
  }
}

// A hide is a separate, two-sided skin with a thick hem. Paint and
// raised stitches travel with it when the runner tears it off the ridge.
const panel=covered=>section((loft,hull,tri)=>{
  const rows=[[-.15,3.32],[.32,3.13],[1.04,2.55],[1.91,1.88],[3.04,1.19],[4.06,.46],[4.49,.057]]
  const cloth=[umber,ink,hide,ochre,0xc2733e,0xe09c56,hide]
  const point=(k,z,inside)=>[rows[k][1]-(inside?.094:0)+.049*(1-Math.abs(z)),
    rows[k][0]+(k===0?0:.067*(Math.abs(z)-1)),z]
  const quad=(a,b,c,d,tint)=>{tri(a,b,c,tint);tri(c,d,a,tint)}
  for(let k=1;k<rows.length;k++){
    for(const z of [-1,0]){
      const a=point(k-1,z),b=point(k,z),c=point(k,z+1),d=point(k-1,z+1)
      const A=point(k-1,z,true),B=point(k,z,true),C=point(k,z+1,true),D=point(k-1,z+1,true)
      quad(a,b,c,d,cloth[k])
      quad(A,D,C,B,k===1?umber:0x924828)
      if(z===-1)quad(a,A,B,b,umber)
      else quad(d,c,C,D,umber)
      if(k===1)quad(a,d,D,A,umber)
      if(k===rows.length-1)quad(b,B,C,c,ochre)
    }
  }
  // Red mineral pigment and a pale stepped border. Keep the marks
  // on the actual sloping facets rather than a vertical decal.
  const surface=(k,u,z,depth=.014)=>{
    const [y,x]=rows[k],[Y,X]=rows[k+1]
    return [x+(X-x)*u+.049*(1-Math.abs(z))+depth,y+(Y-y)*u+.067*(Math.abs(z)-1),z]
  }
  for(const z of [-1,0]){
    const at=(u,t,d)=>surface(2,u,z+t,d)
    quad(at(.13,0),at(.79,0),at(.79,1),at(.13,1),ink)
    tri(at(.19,.04,.026),at(.71,.5,.026),at(.19,.96,.026),bone)
    tri(at(.19,.23,.036),at(.49,.5,.036),at(.19,.77,.036),ink)
    quad(at(.84,0),at(.91,0),at(.91,1),at(.84,1),bone)
    const seam=(k,u)=>surface(k,u,z===0?.98:-.98,.023)
    for(const k of [3,4,5])timber(tri,[[...seam(k,0),.035],[...seam(k,1),.034]],umber,umber,5)
  }
  for(const k of [3,4])for(const u of [.16,.52,.88]){
    const a=surface(k,u,.856,.048),b=surface(k,u+.08,.996,.048)
    timber(tri,[[...a,.027],[...b,.026]],bone,cord,5)
  }
  if(!covered)return
  hull(snow,[[-.017,4.41,-1],[.145,4.499,-1],[.152,4.581,.45],[.091,4.484,.997],
    [.224,4.409,.996],[.37,4.246,.64],[.503,4.099,.192],[.273,4.33,-.46],[.324,4.284,-.811],[.035,4.376,.33]])
  hull(blue,[[.462,4.107,.068],[.216,4.323,-.437],[.375,4.218,-.202],
    [.572,3.982,.125],[.447,4.118,.327]])
})
const pole=section((loft,hull,tri)=>{
  const leg=(y,r)=>[3.141-y*.721,y,0,r]
  timber(tri,[leg(-.24,.189),leg(1.25,.153),leg(4.31,.137),leg(5.39,.094)],
    (k,i)=>i%3===1?umber:bark)
  for(const h of [.33,.48,4.01,4.15,4.31,4.74])
    timber(tri,[leg(h,.196),leg(h+.103,.198)],cord,umber)
  timber(tri,[[2.895,-.147,.031,.104],[3.295,.69,.026,.088]],bark)
})
const ridge=section((loft,hull,tri)=>{
  timber(tri,[[0,4.487,-3.668,.133],[0,4.45,0,.174],[0,4.52,3.689,.151]],bark)
  for(const s of [-1,1])for(const z of [2.88,3.03,3.18])
    timber(tri,[[0,4.47,s*z,.193],[0,4.47,s*(z+.127),.201]],cord,umber)
})
// The paired ribs lean in over the door, leaving a low, wide passage.
function rib(s){
  return section((loft,hull,tri)=>{
    timber(tri,[[s*2.69,-.15,0,.213],[s*2.599,.82,.09,.208],[s*2.271,1.701,.125,.173],
      [s*1.809,2.471,.146,.142],[s*1.194,3.104,.137,.109],[s*.49,3.493,-.182,.038]],
      k=>k===1?0xdcac70:k===2?0xf2cb8a:0xffeab8,bone,8)
    for(const y of [3.382,3.461]){
      const x=s*(.684-1.65*(y-3.382))
      timber(tri,[[x,y,-.155,.134],[x-s*.09,y+.05,-.186,.124]],cord,umber)
    }
    for(const y of [.51,.653])timber(tri,[[s*2.633,y,.08,.235],[s*2.623,y+.099,.08,.232]],umber,bark)
  })
}
const hearth=section((loft,hull,tri)=>{
  const ring=(r,y,a)=>[r*Math.sin(a),y,r*Math.cos(a)]
  hull(0x523a38,[...Array.from({length:11},(_,i)=>ring(1.19,.071,Math.PI*2*i/11)),[0,-.21,0]])
  for(let i=0;i<11;i++){
    const a=i*2*Math.PI/11,h=.27+.077*Math.cos(i*4.27)
    const base=[[.81,-.23],[.86,.23],[1.18,.281],[1.25,-.104],[1.16,-.267]]
    hull([0x6c6264,0x968476,0x554955,0x807573][i%4],[
      ...base.map(([r,t])=>ring(r,-.079,a+t)),
      ring(1.09,h,a-.147),ring(.91,h*.73,a+.049),ring(1.163,.17,a+.174)])
  }
  for(const [a,b] of [[[-.61,.157,-.396],[.673,.154,.379]],[[-.639,.17,.471],[.453,.351,-.652]],
    [[-.78,.248,-.084],[.679,.39,-.264]]]){
    timber(tri,[[...a,.139],[...b,.119]],(k,i)=>i%2?umber:0x382326,cut)
  }
})
const flame=section((loft,hull)=>{
  hull(0xffffff,[[-.419,0,-.143],[.259,.026,-.295],[.333,.07,.219],[-.221,.032,.31],
    [-.363,.394,.048],[.209,.517,.077],[.276,1,-.113]])
})
export const campGeometry={campHide:panel(true),campLoose:panel(false),campPole:pole,campRidge:ridge,
  campRibL:rib(-1),campRibR:rib(1),campHearth:hearth,campFlame:flame}

// Centre each piece on its own pivot so detached hides can flutter.
export const campOrigins={}
for(const [type,shape] of Object.entries(campGeometry)){
  if(type==='campFlame'||type==='campHearth')continue
  shape.computeBoundingBox()
  const v=campOrigins[type]=type==='campLoose'?campOrigins.campHide:shape.boundingBox.getCenter(new Vector3())
  shape.translate(-v.x,-v.y,-v.z)
}
