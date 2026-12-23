import { random, sweep } from './rules.js'
import { streetPoint, half, straight, radius } from './horse-coach.js'

export const drawLength=1.83, shafts=2.03, track=.97, wheelRadius=.78
const count=4096, step=half/count
const lag=new Float64Array(count+1), roll=new Float64Array(count+1)
// A towed axle can only roll along its own heading. Integrate its lag
// behind the pivot once per half-lap, so rewinds also reproduce wheel spin.
for(let pass=0;pass<2;pass++){
  lag[0]=lag[count]
  for(let i=0;i<count;i++){
    const bend=Math.min(step,Math.max(0,(i+1)*step-straight))/radius
    const mid=lag[i]+(bend-step*Math.sin(lag[i])/drawLength)*.5
    lag[i+1]=lag[i]+bend-step*Math.sin(mid)/drawLength
    roll[i+1]=roll[i]+step*Math.cos(mid)
  }
}

export function oxPose(tile,d){
  const joint=streetPoint(tile,d)
  // Align the fixed pair of shafts with a chord from their rear crossbar
  // to the yoke. The cart pivots at the crossbar, behind the animal.
  const yaw=streetPoint(tile,d+shafts/2).yaw
  return {x:joint.x+shafts*Math.sin(yaw),z:joint.z+shafts*Math.cos(yaw),yaw}
}

export function driveOxCart(o,t){
  if(o.hit)return
  const d=o.offset+t*o.speed, laps=Math.floor(d/half)
  const index=(d-laps*half)/step, i=Math.min(count-1,Math.floor(index))
  const sample=a=>a[i]+(a[i+1]-a[i])*(index-i)
  const a=streetPoint(o.tile,d)
  const yaw=a.yaw+sample(lag),s=Math.sin(yaw),c=Math.cos(yaw)
  const axle={x:a.x-drawLength*s,z:a.z-drawLength*c,yaw}
  const ox=oxPose(o.tile,d)
  Object.assign(o,{axle,joint:a,yaw,ox,distance:d,rollDistance:laps*roll[count]+sample(roll),
    x:(axle.x+ox.x)/2,z:(axle.z+ox.z)/2,
    w:2.5+3.7*Math.abs(s)+2.3*Math.abs(Math.sin(ox.yaw)),
    d:2.5+3.7*Math.abs(c)+2.3*Math.abs(Math.cos(ox.yaw))})
}

export function seedOxCart(tile){
  if(tile.age!==2||tile.kind!=='city'||tile.giants?.length)return
  const r=random(tile.i-419,tile.j+127), first=!tile.i&&!tile.j
  if(!first&&r()>.62)return
  const o={type:'oxCart',tile,color:0xb05a2e,hit:false,y:0,h:2.49,
    offset:first?28:r()*2*half,speed:first?1.48:1.25+r()*.42}
  driveOxCart(o,0)
  tile.oxCart=o
  tile.movers.push(o)
}

export function anchor(a,x,y,z){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
  return [a.x+c*x+s*z,y,a.z-s*x+c*z]
}

export function shaft(o,side){
  return [anchor(o.ox,side*.81,.925,-shafts),anchor(o.ox,side*.81,1.58,0)]
}

function parts(o,p,visit){
  function box(a,z,w,d,base,top,kind){
    const x=p.x-a.x,v=p.z-a.z,c=Math.cos(a.yaw),s=Math.sin(a.yaw)
    visit(x*c-v*s,x*s+v*c-z,w,d,base,top,c,s,kind)
  }
  box(o.axle,0,1.63,2.47,.77,1.61,'oxBed')
  box(o.axle,0,2.09,1.54,0,1.55,'oxWheel')
  if(!o.spill)box(o.axle,0,1.45,2.14,1.04,2.46,'oxLoad')
  box(o.ox,-.7,.93,2.13,0,1.77,'oxHide')
  box(o.ox,.59,.59,.98,.93,1.89,'oxHead')
  box(o.ox,.4,1.49,.43,1.59,2.06,'oxHorn')
  box(o.ox,0,1.88,.18,1.48,1.83,'oxYoke')
  box(o.axle,1.54,.21,.66,.74,.92,'oxShaft')
  box(o.ox,-shafts,1.79,.16,.854,1.0,'oxShaft')
  for(const side of [-1,1]){
    const [x,,z]=anchor(o.ox,side*.81,0,-shafts/2)
    box({x,z,yaw:o.ox.yaw},0,.123,shafts,.86,1.64,'oxShaft')
  }
}

export function oxContact(o,p,dx,dz){
  if(o.hit)return null
  let best=null
  parts(o,p,(x,z,w,d,bottom,top,c,s,kind)=>{
    if(p.y>=top||p.y+1.8<=bottom)return
    const hit=sweep(x,z,dx*c-dz*s,dx*s+dz*c,{x:0,z:0,w,d})
    if(hit&&(!best||hit.t<best.t)){
      if(Math.abs(s)>Math.abs(c))hit.axis=hit.axis==='x'?'z':'x'
      best={...hit,kind,load:kind==='oxLoad'}
    }
  })
  return best
}

export function oxDistance(o,p){
  let min=Infinity
  parts(o,p,(x,z,w,d,bottom,top)=>{
    min=Math.min(min,Math.hypot(Math.max(0,Math.abs(x)-w/2),
      Math.max(0,Math.abs(z)-d/2),Math.max(0,p.y-top,bottom-p.y)))
  })
  return min
}

export function strikeOx(wave,o,breakAxle,dx,dz,reduced){
  if(o.hit||(!breakAxle&&o.spill))return false
  const side=Math.sign(dx*Math.cos(o.yaw)-dz*Math.sin(o.yaw))||1
  const impact={start:wave.time,axle:o.axle,side,dx,dz,force:reduced?.46:1}
  wave.activeOxCarts?.add(o)
  o.spill??=impact
  o.h=2.06
  if(breakAxle){
    o.loss=impact
    o.hit=true
    wave.record?.(o)
  }
  return true
}
