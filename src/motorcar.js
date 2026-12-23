import { clamp, mix, random, sweep } from './rules.js'

// Rear axle follows the road. Ramp curvature up and down so the front
// wheels steer into the bend instead of snapping to full lock.
export const axle=1.19, track=.793, tyre=.437
const radius=5.05, ease=2.6, bend=Math.PI*radius+ease
const steps=256, ds=bend/steps
function curvature(s){
  return clamp(Math.min(s,bend-s)/ease)/radius
}

// Integrate one U-turn once. The steering knuckles describe different
// arcs, so each front wheel keeps its own odometer even during a rewind.
const path=[{x:0,z:0,angle:0,left:0,right:0}]
for(let i=0;i<steps;i++){
  const a=path[i],k=curvature((i+.5)*ds)
  const mid=a.angle+k*ds*.5
  const length=side=>ds*Math.hypot(1+side*track*k,2*axle*k)
  path.push({x:a.x-ds*Math.sin(mid),z:a.z+ds*Math.cos(mid),angle:a.angle+k*ds,
    left:a.left+length(-1),right:a.right+length(1)})
}
const end=path[steps],lane=-end.x*.5

export function seedMotor(tile){
  if(tile.age!==1 || tile.kind!=='city')return
  const r=random(tile.i-701,tile.j+341)
  const shared=tile.movers.some(o=>o.type==='coach')||!!tile.giants?.some(o=>o.type==='train')
  const first=!tile.i&&!tile.j
  if(!first && r()>(shared?.29:.68))return
  const straight=shared?18:64
  const o={tile,type:'car',motor:true,shared,straight,half:straight+bend,
    color:0x167568,y:0,h:2.19,hit:false,offset:first?4.5:2*(straight+bend)*r(),
    speed:first?5.8:5.1+1.47*r()}
  driveMotor(o,0)
  tile.movers.push(o)
}

export function driveMotor(o,time){
  if(o.hit||o.parked)return
  const d=o.offset+o.speed*time,turns=Math.floor(d/o.half),s=d-turns*o.half
  const side=turns%2?-1:1,arc=Math.max(0,s-o.straight),k=curvature(arc)
  const i=Math.min(steps-1,Math.floor(arc/ds)),a=path[i],b=path[i+1]
  const at=key=>mix(a[key],b[key],arc/ds-i)
  const angle=at('angle')
  const x=side*(lane+at('x')-axle*Math.sin(angle))
  const z=side*(Math.min(s,o.straight)-o.straight*.5+at('z')+axle*Math.cos(angle))
  // The short circuit ends before the crossing, clear of both rail and
  // coach traffic. On an empty cross street use the full width of the block.
  o.x=o.tile.x+(o.shared?x:z)
  o.z=o.tile.z+(o.shared?z-27:-x)
  o.yaw=(o.shared?0:Math.PI/2)-turns*Math.PI-angle
  o.travel=d
  o.curve=k
  o.arc=turns*Math.PI+angle
  o.left=turns*(o.straight+end.left)+Math.min(s,o.straight)+at('left')
  o.right=turns*(o.straight+end.right)+Math.min(s,o.straight)+at('right')
  motorBounds(o)
}

export function motorWheel(o,front,side){
  const steer=front?-Math.atan2(2*axle*o.curve,1+side*track*o.curve):0
  const distance=front?(side<0?o.left:o.right):o.travel+side*track*o.arc
  return {steer,spin:distance/tyre}
}

export function motorBounds(o){
  const c=Math.abs(Math.cos(o.yaw)),s=Math.abs(Math.sin(o.yaw))
  const w=o.tipped?2.19:1.97
  o.w=w*c+3.96*s
  o.d=w*s+3.96*c
  o.h=o.tipped?1.97:2.19
}

// Keep a skidding car on its street even near the outside of the bend.
// Its new footprint must not intrude into the neighbouring traffic loop.
export function stopMotor(o){
  const {tile,skid}=o
  const x=o.x-tile.x,z=o.z-tile.z
  const reach=o.shared?7.66:45.35
  skid.x=clamp(x+skid.x,-reach,reach)-x
  skid.z=clamp(z+skid.z,o.shared?-45.35:-7.66,o.shared?-11:7.66)-z
  skid.roll=Math.sign(skid.x*Math.cos(o.yaw)-skid.z*Math.sin(o.yaw))||1
}

// Sideways offset, height, longitudinal offset, width, height and length.
// The canopy stops at the windscreen. A high step clears the low bonnet.
const zones=[
  [0,.77,-.55,1.39,.75,2.22],
  [0,1.56,-.604,1.49,1.18,1.94,'canopy'],
  [0,.89,1.105,.92,.802,1.38],
  [0,.875,-1.767,.88,.88,.261,'wheel'],
  [0,.431,1.853,1.59,.151,.22],
]
for(const s of [-1,1]){
  zones.push([s*.739,.421,0,.39,.111,1.65])
  for(const z of [-axle,axle])zones.push([s*track,.524,z,.37,1.048,1.089,'wheel'])
  zones.push([s*.65,1.054,1.666,.31,.317,.32])
}
function volumes(o,p,visit){
  const s=Math.sin(o.yaw),c=Math.cos(o.yaw),x=p.x-o.x,z=p.z-o.z
  for(const [X,Y,Z,w,h,d,material='shell'] of zones){
    const u=o.tipped?o.tipped*(Y-1.095):X
    const y=o.tipped?.985-o.tipped*X:Y
    visit(x*c-z*s-u,x*s+z*c-Z,y,o.tipped?h:w,o.tipped?w:h,d,c,s,material)
  }
}
export function motorHit(o,p,dx,dz){
  if(Math.abs(o.x-p.x)>o.w/2+.3+Math.abs(dx)||Math.abs(o.z-p.z)>o.d/2+.3+Math.abs(dz))return null
  let best=null
  volumes(o,p,(x,z,y,w,h,d,c,s,material)=>{
    if(p.y>=y+h/2||p.y+1.8<=y-h/2)return
    const hit=sweep(x,z,dx*c-dz*s,dx*s+dz*c,{x:0,z:0,w,d})
    if(hit&&(!best||hit.t<best.t)){
      if(Math.abs(s)>Math.abs(c))hit.axis=hit.axis==='x'?'z':'x'
      hit.y=clamp(p.y+.75,y-h/2,y+h/2)
      hit.material=material
      best=hit
    }
  })
  return best
}

export function motorDistance(o,p){
  let nearest=Infinity
  volumes(o,p,(x,z,y,w,h,d)=>{
    nearest=Math.min(nearest,Math.hypot(Math.max(0,Math.abs(x)-w/2),
      Math.max(0,Math.abs(z)-d/2),Math.max(0,p.y-y-h/2,y-h/2-p.y-2)))
  })
  return nearest
}
