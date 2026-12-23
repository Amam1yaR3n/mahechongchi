import { clamp, random, sweep } from './rules.js'

export const deck=7.16, tankTop=11.18, rim=2.34
export const feet=[[-1,-1],[1,-1],[-1,1],[1,1]]
export const pipeX=-.76,pipeZ=.91,breakY=2.26
export const smoothStep=t=>clamp(t)**2*(3-2*clamp(t))
export const radiusAt=y=>1.61-.066*clamp(y,0,deck)

// The renderer and the sound timeline use the same release and impact times.
export const pipeTime=.535,legTime=.73,drain=4.1,capDuration=.948,turnEnd=.762
// Sample the stream by emission time so the last slug continues on
// its parabola after the pipe runs dry.
export function jet(t,age){
  const head=1-.72*clamp((age-t)/drain)**2
  return [pipeX+.59*t,breakY+1.74*t-9*t*t,pipeZ+5.16*head*t]
}
export const flight=(1.74+Math.sqrt(1.74**2+36*breakY))/18
export const seams=Array.from({length:12},(_,i)=>{
  const a=i*(Math.PI/6),r=random(i+183,57)
  return {a,lag:.105*(1-Math.cos(a))+.071*r(),duration:.47+.27*r(),
    slide:.39+2.04*r(),yaw:(r()-.5)*.97,hop:.081+.216*r()}
})
export const impact=.982

export function legEnd(leg,t){
  const [x,z]=feet[leg.part],u=clamp(t/legTime),a=u*u*1.552
  return [x*(1.61+Math.sin(a)*5.62),.26+6.81*Math.cos(a),z*(1.61-.47*Math.cos(a))+3.84*Math.sin(a)]
}
export function staveRadius(seam,reduced,v,turn){
  return 2.14*Math.cos(Math.PI/12)+2*Math.sin(turn)+(reduced?.39:1)*seam.slide*v*(2-v)
}

// Street-facing edge of a factory yard. The widest eave clears the
// factory plinth, and even the front foundation stays behind the kerb.
export function seedWaterTower(tile){
  if(tile.age!==1||tile.kind!=='city')return
  const first=!tile.i&&!tile.j,r=random(tile.i-467,tile.j+998)
  if(!first&&r()>.325)return
  const front=first||r()<.5?1:-1
  const x=tile.x+(first?31.2:(r()<.5?1:-1)*(27.3+10*r()))
  const z=tile.z-front*12.02
  const o={tile,type:'waterTower',x,z,y:.031,w:4.68,d:4.68,h:13.03,color:0x218c95,
    front,yaw:front===1?0:Math.PI,hit:false,broken:0}
  tile.waterTower=o
  tile.objects.push(o)
}

// Slice each raked leg over the runner's actual vertical interval. The
// bearings, pipe and deck leave a continuous through path at ground level.
function zones(o,low,high,visit){
  for(let k=0;k<4;k++){
    if(o.broken&(1<<k))continue
    const [x,z]=feet[k]
    if(low<.49&&high>0)visit(k,x*1.61,z*1.61,.698,.698)
    if(high>.45&&low<deck){
      const a=radiusAt(Math.max(.44,low)),b=radiusAt(high)
      visit(k,x*(a+b)/2,z*(a+b)/2,.281+a-b,.281+a-b)
    }
  }
  if(high>(o.leak?breakY:0)&&low<deck)
    visit(o.leak||low>=breakY?'tank':'pipe',pipeX,pipeZ,.399,(!o.leak&&low<1.87)?.67:.399,'tankPipe')
  if(high>2.69&&low<deck){
    for(let k=0;k<4;k++){
      const j=k^(k===0||k===3?1:2)
      if(o.broken&((1<<k)|(1<<j)))continue
      const [a,b]=feet[k],[c,d]=feet[j]
      const r=radiusAt(clamp(low,2.69,deck))
      visit(a===c?k:j,(a+c)*r/2,(b+d)*r/2,Math.abs(a-c)*r+.167,Math.abs(b-d)*r+.167)
    }
  }
  if(high>deck-.55&&low<deck+.12)visit('tank',0,0,3.93,3.93)
}

function ringAt(y){
  if(y<tankTop-.08)return 2.15
  if(y<12.57)return rim-(rim-.321)*clamp((y-tankTop-.11)/1.28)
  return .349
}

export function towerContact(o,p,dx,dz){
  const low=p.y-o.y,high=low+1.8
  if(o.hit||low>=o.h||Math.abs(o.x-p.x)>2.66+Math.abs(dx)||Math.abs(o.z-p.z)>2.66+Math.abs(dz))return null
  const x=(p.x-o.x)*o.front,z=(p.z-o.z)*o.front
  let best=null
  zones(o,low,high,(part,X,Z,w,d,kind=part==='tank'?'tankShell':'tankLeg')=>{
    const hit=sweep(x,z,dx*o.front,dz*o.front,{x:X,z:Z,w,d})
    if(hit&&(!best||hit.t<best.t))best={...hit,part,kind}
  })
  // The round tank and the conical roof are swept disks, not square
  // corners that would block a grazing pass.
  if(high>deck){
    const u=p.x-o.x,v=p.z-o.z,r=ringAt(low)+.3
    const speed=dx*dx+dz*dz,dot=u*dx+v*dz
    const det=dot*dot-speed*(u*u+v*v-r*r)
    if(speed&&dot<0&&det>=0){
      const t=Math.max(0,(-dot-Math.sqrt(det))/speed)
      if(t<=1&&(!best||t<best.t))
        best={t,part:'tank',kind:low>=tankTop-.08?'tankRoof':'tankShell',axis:Math.abs(u+dx*t)>Math.abs(v+dz*t)?'x':'z'}
    }
  }
  return best
}

export function towerDistance(o,p){
  const low=p.y-o.y,high=low+2
  const x=(p.x-o.x)*o.front,z=(p.z-o.z)*o.front
  let d=Math.hypot(Math.max(0,Math.hypot(x,z)-ringAt(low)),Math.max(0,low-o.h,deck-high))
  zones(o,low,high,(part,X,Z,w,h)=>{
    d=Math.min(d,Math.hypot(Math.max(0,Math.abs(x-X)-w/2),Math.max(0,Math.abs(z-Z)-h/2)))
  })
  return d
}

export function nearestLeg(o,p){
  let k=0,d=Infinity
  feet.forEach(([x,z],i)=>{
    const gap=Math.hypot(o.x+o.front*x*1.61-p.x,o.z+o.front*z*1.61-p.z)
    if(gap<d){d=gap;k=i}
  })
  return k
}

// A second broken support brings down the full structure. Repeated
// pressure samples of the same wave may only take out one leg.
export function damageWaterTower(world,o,part,dx,dz,reduced){
  if(o.hit||typeof part==='number'&&(o.broken&(1<<part)))return false
  const wave=world.pressure,start=wave.time
  if(part==='pipe'){
    if(o.leak)return false
    o.leak={start,reduced}
  }else if(part!=='tank'&&!o.broken){
    o.broken=1<<part
    o.leg={part,start,reduced}
  }else{
    const water=o.leak?1-.67*clamp((start-o.leak.start)/drain):1
    o.fall={start,water,reduced,drift:clamp(dx*o.front,-1,1)*1.89,
      forward:3.95+dz*o.front*.83,missing:o.broken}
    o.hit=true
    wave.record?.(o)
  }
  if(!wave.activeTanks?.has(o))o.checked=start
  wave.activeTanks?.add(o)
  world.dirty=true
  return true
}

// Local coordinates follow the same street-facing rotation as seat().
// A detached leg keeps moving if another support fails. The jet, however,
// vanishes with the upright tank, even midway through its discharge.
export function updateWaterTowers(wave,p,onBreak,landing){
  const now=wave.time
  for(const o of wave.activeTanks){
    const {leak,leg,fall}=o,last=o.checked
    o.checked=now
    if(p.age!==1){
      wave.activeTanks.delete(o)
      continue
    }
    const post=leg&&now-leg.start
    const age=leak&&now-leak.start
    const t=fall&&now-fall.start
    if(fall?t>=impact+capDuration:!(leg&&post<legTime || leak&&age<drain+flight))
      wave.activeTanks.delete(o)
    if(!onBreak)continue
    const at=(x,y,z)=>({x:o.x+x*o.front,y:o.y+y,z:o.z+z*o.front})
    if(leg && post<1.18 && last<leg.start+legTime && post>=legTime)
      landing(onBreak,p,'tankLegDrop',at(...legEnd(leg,legTime)),leg.reduced?.72:.91)
    if(leak && !fall && age<drain+flight){
      leak.elapsed=age
      const point=jet(Math.min(age,flight),age)
      landing(onBreak,p,'tankFlow',at(...point),leak.reduced?.78:1,undefined,o)
      if(last<leak.start+pipeTime && age>=pipeTime && age<.82)
        landing(onBreak,p,'tankPipeDrop',at(pipeX,.2,pipeZ-breakY*.76),.95)
    }
    if(!fall || t<impact || t>=impact+1.93)continue
    const {drift:x,forward:z,reduced,water}=fall
    const s=t-impact,before=last-fall.start-impact
    if(before<0){
      landing(onBreak,p,'tankDeckDrop',at(x,0,z+1.96*Math.cos(.492)-.55*Math.sin(.492)),reduced?.91:1.05)
      landing(onBreak,p,'tankSurge',at(x,.22,z+1.51),Math.sqrt(water)*(reduced?.76:1))
    }
    // A panel goes flat at turnEnd and rebounds once. Both contacts
    // compete for the normal debris voices, independently of the cap.
    for(const seam of seams){
      const first=seam.lag+turnEnd*seam.duration,end=seam.lag+seam.duration
      if(before>=end || s<first)continue
      const bounce=before>=first
      if(bounce && s<end)continue
      const r=staveRadius(seam,reduced,bounce?1:turnEnd,Math.PI/2)
      const a=seam.a
      const angle=.492*(1-smoothStep((bounce?end:first)/.46))
      const point=at(x+r*Math.sin(a),.162,z-.388*Math.sin(angle)+Math.max(-z-.24,r*Math.cos(a))*Math.cos(angle))
      landing(onBreak,p,'tankStaveDrop',point,(bounce?.31:.77)*(reduced?.77:1))
    }
    if(before<capDuration && s>=capDuration)
      landing(onBreak,p,'tankCapDrop',at(x-3.37,0,z+4*Math.sin(.492)+3.14-rim*Math.cos(.492-.76)),.92)
  }
}
