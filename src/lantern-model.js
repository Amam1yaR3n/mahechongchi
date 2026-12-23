import { Matrix4, Quaternion, Vector3 } from 'three'
import { section } from './animal-facets.js'
import { clamp, random } from './rules.js'

export const lid=1, chamber=2, base=4, all=7
const granite=0xa49f91,stone=0xd5c9ae,edge=0xf6e1b6,shadow=0x706f74,ash=0x898991
const teal=0x25515a,blue=0x374352,slate=0x476979,coal=0x232536
const brass=0xc28339,gold=0xffc25f,wood=0x743620
const sixth=Math.PI/3
const point=(i,r,y)=>[Math.sin(i*sixth)*r,y,Math.cos(i*sixth)*r]
const corners=[0,1,2,3,4,5]
export const lanternGeometry={},lanternParts=[]

// Build from separate courses of stone so every piece keeps its
// bevels and shaded underside when the lamp comes apart.
function piece(type,group,y,paint){
  const g=section((loft,hull,tri)=>{
    function turn(profile){
      const rings=profile.map(([h,r])=>corners.map(i=>point(i+.5,r,h)))
      for(let k=1;k<rings.length;k++){
        const a=rings[k-1],b=rings[k]
        for(const i of corners){
          const j=(i+1)%6,color=profile[k][2]
          tri(a[i],a[j],b[i],color)
          tri(a[j],b[j],b[i],color)
        }
      }
      for(const k of [0,rings.length-1])for(const i of corners){
        const j=(i+1)%6
        tri([0,profile[k][0],0],rings[k][k?i:j],rings[k][k?j:i],profile[k][2])
      }
    }
    paint(turn,hull,tri)
  })
  g.computeBoundingBox()
  const {min,max}=g.boundingBox
  const center=(min.y+max.y)*.5
  lanternParts.push({type,group,x:0,y:y+center,z:0,solid:group===base,
    x0:min.x,x1:max.x,y0:y+min.y,y1:y+max.y,z0:min.z,z1:max.z,id:lanternParts.length})
  g.translate(0,-center,0)
  lanternGeometry[type]=g
}

piece('lanternStep',base,0,turn=>turn([
  [0,.452,shadow],[.116,.452,ash],[.184,.365,stone],[.205,.365,granite],[.25,.291,shadow]
]))
piece('lanternStem',base,.25,turn=>turn([
  [0,.289,granite],[.067,.296,stone],[.132,.215,granite],[.157,.205,shadow],
  [.439,.186,stone],[.457,.214,ash],[.495,.214,stone],[.55,.257,granite],[.58,.257,shadow],[.611,.306,edge]
]))
piece('lanternLotus',chamber,.861,(turn,hull)=>{
  turn([[0,.304,shadow],[.118,.391,ash],[.143,.552,stone],[.211,.552,granite],
    [.248,.475,edge],[.258,.364,shadow]])
  for(const i of corners){
    const petal=[point(i,.284,.004),point(i-.41,.414,.114),point(i+.41,.414,.114),
      point(i,.458,.148),point(i,.408,.068),point(i,.352,.117)]
    hull(stone,petal)
  }
})
// Slender bronze rails surround the six inset, diamond-patterned lights.
piece('lanternFrame',chamber,1.119,(turn,hull)=>{
  turn([[0,.391,blue],[.044,.391,brass],[.069,.373,wood]])
  turn([[.475,.373,wood],[.505,.398,brass],[.544,.398,blue]])
  for(const i of corners){
    const a=i*sixth,c=Math.cos(a),s=Math.sin(a)
    const pos=(x,y,z)=>[x*c+z*s,y,z*c-x*s]
    hull(blue,[.059,.479].flatMap(y=>[-.078,.078].flatMap(u=>
      [.303,.389].map(r=>point(i+.5+u,r,y)))))
    for(const side of [-1,1]){
      for(const sign of [-1,1]){
        const y=.272+sign*.134
        const pts=[]
        for(const z of [.27,.297])pts.push(pos(0,y,z),pos(0,y+sign*.034,z),
          pos(side*.133,.272,z),pos(side*.102,.272,z))
        hull(wood,pts)
      }
      const x=side*.129
      hull(brass,[.063,.485].flatMap(y=>[x-.014,x+.014].flatMap(u=>
        [.269,.299].map(z=>pos(u,y,z)))))
    }
  }
})
piece('lanternPane',chamber,1.18,turn=>turn([[0,.32,0xffffff],[.421,.32,0xffffff]]))

// Midpoints of the six eaves sit below the lifted corners. Keeping
// adjacent courses on the same grid closes both sides of the soffit.
piece('lanternCrown',lid,1.663,(turn,hull,tri)=>{
  const layers=[[0,.403,0,0,blue],[.014,.748,.15,.104,teal],
    [.066,.748,.15,.104,gold],[.119,.729,.202,.137,blue],
    [.181,.515,.126,.059,slate],[.392,.226,.036,.008,teal]]
  const rows=layers.map(([y,r,extra,h])=>Array.from({length:24},(_,i)=>{
    const corner=i%4===2,mid=i%4===0
    return point(i/4,r+extra*(corner?1:mid?0:.225),y+h*(corner?1:mid?0:.182))
  }))
  for(let k=1;k<rows.length;k++)for(let i=0;i<24;i++){
    const j=(i+1)%24,a=rows[k-1],b=rows[k],tint=layers[k][4]
    tri(a[i],a[j],b[i],tint)
    tri(a[j],b[j],b[i],tint)
  }
  for(const k of [0,rows.length-1])for(let i=0;i<24;i++){
    const j=(i+1)%24
    tri([0,layers[k][0],0],rows[k][k?i:j],rows[k][k?j:i],blue)
  }
  turn([[.389,.246,teal],[.447,.227,blue],[.473,.177,gold]])
})
piece('lanternBud',lid,2.136,turn=>turn([
  [0,.152,blue],[.062,.126,brass],[.121,.162,gold],[.193,.138,brass],
  [.288,.055,gold],[.386,.009,edge]
]))

const root=new Matrix4()
export function drawLantern(b,o){
  if(o.hit)return
  const prev=b.transform
  b.transform=root.makeTranslation(o.x,o.y,o.z)
  b.put('sandShadow',.023,.008,.058,1.87,1,1.66,0x301925)
  for(const p of lanternParts){
    if(o.stripped&p.group)continue
    const dark=p.type==='lanternPane'&&!o.lit
    b.put(p.type,0,p.y,0,1,1,1,dark?coal:0xffffff)
  }
  b.transform=prev
}

const local=new Matrix4(),up=new Vector3(0,1,0),position=new Vector3()
const rot=new Quaternion(),tilt=new Quaternion(),vertex=new Vector3()
const panes=lanternParts.find(a=>a.type==='lanternPane')
function support(p,q){
  const data=lanternGeometry[p.type].attributes.position
  let height=0
  for(let i=0;i<data.count;i++)
    height=Math.max(height,-vertex.fromBufferAttribute(data,i).applyQuaternion(q).y)
  return height
}

// The roof slides off the lamp, the finial breaks free, and the
// windowpanes stay fixed to the cage as it rolls onto a flat side.
function release(p,event){
  const {dx,dz,reduced}=event,r=random(214,p.id+427)
  const bud=p.type==='lanternBud',cap=p.type==='lanternCrown',frame=p.type==='lanternFrame'
  const tall=frame||p.type==='lanternStem'
  const force=reduced?.56:1
  const speed=(bud?5.24:cap?4.22:frame?3.34:p.type==='lanternStep'?.86:2.36)*force
  const side=(bud?-1.35:cap?.57:frame?-1.32:tall?-1.62:p.type==='lanternStep'?.76:.47)*force
  const vx=dx*speed-dz*side,vz=dz*speed+dx*side
  const vy=(bud?4.07:cap?4.14:frame?2.92:tall?1.58:1.61+r()*.65)*force
  const axis=new Vector3(vz,0,-vx).normalize()
  const spin=(bud?2:tall?.5:cap?1:0)*Math.PI
  const yaw=(r()-.5)*2.1*force
  rot.setFromAxisAngle(up,yaw).multiply(tilt.setFromAxisAngle(axis,spin))
  const drop=Math.max(0,p.y-support(p,rot))
  const land=(vy+Math.sqrt(vy*vy+36*drop))/18
  const bounce=(18*land-vy)*(bud?.337:.19)/9
  return {p,land,bounce,axis,spin,yaw,vx,vy,vz,force}
}
function floorAt(o,x,z){
  const edge=Math.min(Math.abs(o.x-o.tile.x+x),Math.abs(o.z-o.tile.z+z))
  return edge<9.925?-o.y:edge<10.275?.028:0
}
function trajectory(o,a,t){
  const {p,land,bounce,axis,spin,yaw,vx,vy,vz,force}=a
  const u=clamp(t/land),after=Math.max(0,t-land),v=clamp(after/bounce)
  const drift=land*u+.132*(1-Math.exp(-6*after))
  const x=vx*drift,z=vz*drift,ground=floorAt(o,x,z)
  const roll=Math.sin(u*Math.PI)*(spin?.084:.52)*force
  rot.setFromAxisAngle(up,yaw*u).multiply(tilt.setFromAxisAngle(axis,
    spin*(p.type==='lanternCrown'?u**1.52:u)+roll+.214*Math.sin(v*Math.PI)*force))
  const floor=support(p,rot)
  const y=ground+Math.max(floor,p.y+(vy-9*t)*t)+9*bounce*bounce*v*(1-v)
  position.set(x,y,z)
  return floor
}
function tumble(b,o,a,t){
  const {p}=a,floor=trajectory(o,a,t),{x,y,z}=position
  b.transform=local.makeRotationFromQuaternion(rot).setPosition(position).premultiply(root)
  b.put(p.type,0,0,0,1,1,1,0xffffff)
  if(p.type==='lanternFrame')b.put(panes.type,0,panes.y-p.y,0,1,1,1,coal)
  b.transform=root
  const size=3.07*p.x1
  if(y-floor<.85)b.put('sandShadow',x,floorAt(o,x,z)+.009,z,size,1,size,0x211724)
}

function sparks(b,event,t){
  const r=random(94,734),power=event.reduced?.49:1
  b.transform=root
  for(let i=0;i<(event.reduced?4:11);i++){
    const span=.41+r()*.47,u=clamp(t/span)
    const d=.25+(1.52+r()*2.94)*t*power,side=(r()-.5)*1.96*t*power
    const y=1.414+(1.2+r()*2.29-5.8*t)*t
    const size=(.043+r()*.045)*(1-u*u)
    if(y<=0||u>=1)continue
    b.put('cinder',event.dx*d+event.dz*side,y,event.dz*d-event.dx*side,
      size,size*1.69,size,0xffad39,t+i,t*5,i+t)
  }
}

function pieces(event){
  return event.pieces??=lanternParts.filter(p=>p!==panes&&(p.group&event.mask)).map(p=>release(p,event))
}

const weights={lanternStep:.76,lanternStem:.73,lanternLotus:.71,lanternFrame:.79,
  lanternCrown:.86,lanternBud:.73}

// Pan the first landing and rebound from the same tumble as the mesh.
// The windows stay inside the frame. Sparks never add stone impacts.
export function updateLanterns(wave,listener,onBreak,landing){
  for(const entry of wave.activeLanterns){
    const {o,event,checked}=entry,t=wave.time-event.start
    entry.checked=t
    if(listener.age!==2||t>=2.14){
      wave.activeLanterns.delete(entry)
      continue
    }
    if(!onBreak||Math.hypot(listener.x-o.x,listener.z-o.z)>100)continue
    let pending=false
    for(const a of pieces(event)){
      const {p,land,bounce}=a
      if(t<land+bounce)pending=true
      if(t<land||checked>=land+bounce)continue
      const weight=weights[p.type]*(event.reduced ? .74 : 1)
      for(let i=0;i<2;i++){
        const when=land+i*bounce
        if(checked>=when||t<when)continue
        trajectory(o,a,when)
        const point={x:o.x+position.x,y:o.y+position.y,z:o.z+position.z}
        const kind=i&&p.type==='lanternFrame'?'lanternSettleDrop':p.type+'Drop'
        landing(onBreak,listener,kind,point,weight*(i ? .41 : 1))
      }
    }
    if(!pending)wave.activeLanterns.delete(entry)
  }
}

export function drawLanternEffects(b,o,time){
  const prev=b.transform,alpha=b.opacity
  root.makeTranslation(o.x,o.y,o.z)
  for(const event of o.bursts){
    const t=time-event.start
    if(t<0||t>=2.14)continue
    b.opacity=alpha*clamp((2.14-t)/.58)
    if(event.snuff&&t<.88)sparks(b,event,t)
    for(const a of pieces(event))tumble(b,o,a,t)
  }
  b.transform=prev
  b.opacity=alpha
}
