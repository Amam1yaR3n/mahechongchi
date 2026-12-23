import { random, sweep } from './rules.js'
import { directSpeed } from './impact-speed.js'
import { stallParts, stallMaterial, trays, frame, canvas, everything } from './market-model.js'

const height=mask=>Math.max(...stallParts.map(p=>mask&p.group?0:p.y1))
const fullHeight=height(0),bareHeight=height(canvas)
export function seedStall(tile){
  if(tile.age!==2||tile.kind!=='city')return
  const first=!tile.i&&!tile.j,r=random(tile.i-7463,tile.j+3317)
  const quiet=!tile.oxCart&&!tile.horse&&!tile.giants?.length
  const chance=quiet ? .76 : tile.oxCart&&tile.horse ? .28 : .43
  if(!first&&r()>chance)return
  // The gap between the two houses faces the road. Keep the apron
  // clear of the maple at x=20 and the overhang clear of both doorways.
  const side=first||r()<.5?1:-1,front=first||r()<.5?1:-1
  const o={type:'stall',tile,x:tile.x+side*(31.2+(first?0:(r()-.5)*.42)),y:.031,
    z:tile.z-front*12.18,front,yaw:front===1?0:Math.PI,
    w:4.84,h:fullHeight,d:3.14,color:0x19787a,hit:false,stripped:0}
  tile.stall=o
  tile.objects.push(o)
}

// Work in the stall's frame. The two top rails, individual sloping
// panels and each tray keep their own height and depth.
const zones=stallParts.flatMap(p=>{
  const box={group:p.group,kind:stallMaterial(p),x:(p.x0+p.x1)/2,z:(p.z0+p.z1)/2,
    w:p.x1-p.x0,d:p.z1-p.z0,bottom:p.y0,top:p.y1}
  // The fruit emblem hangs lower than the four adjacent tabs.
  if(p.type==='marketHem')return [{...box,w:.952},{...box,bottom:p.y-.469}]
  return [box]
})
export function stallContact(o,p,dx,dz){
  const y=p.y-o.y
  if(o.hit||y>=o.h||Math.abs(p.x-o.x)>2.75+Math.abs(dx)||Math.abs(p.z-o.z)>1.88+Math.abs(dz))return null
  const x=(p.x-o.x)*o.front,z=(p.z-o.z)*o.front
  let best=null
  for(const a of zones){
    if(o.stripped&a.group||y>=a.top||y+1.8<=a.bottom)continue
    const hit=sweep(x,z,dx*o.front,dz*o.front,a)
    if(hit&&hit.t>0&&(!best||hit.t<best.t))best={...hit,group:a.group,kind:a.kind}
  }
  return best
}
export function stallDistance(o,p){
  let result=Infinity
  const x=(p.x-o.x)*o.front,z=(p.z-o.z)*o.front,y=p.y-o.y
  for(const a of zones){
    if(o.stripped&a.group)continue
    result=Math.min(result,Math.hypot(Math.max(0,Math.abs(x-a.x)-a.w*.5),
      Math.max(0,Math.abs(z-a.z)-a.d*.5),Math.max(0,y-a.top,a.bottom-y-1.8)))
  }
  return result
}

export const stallSpeed=group=>group===frame?directSpeed.stall:
  group===canvas?directSpeed.stallCloth:directSpeed.stallTray

export function strikeStall(world,o,group,dx,dz,reduced){
  if(o.hit||o.stripped&group)return false
  const mask=group===frame?everything&~o.stripped:group
  const wave=world.pressure
  o.bursts??=[]
  const event={mask,start:wave.time,dx:dx*o.front,dz:dz*o.front,reduced}
  o.bursts.push(event)
  wave.activeStalls?.add({o,event,checked:-Infinity})
  o.stripped|=mask
  if(group===frame){
    o.hit=true
    wave.record?.(o)
  }else if(group===canvas)o.h=bareHeight
  world.dirty=true
  return true
}

export function soundStall(o,onBreak,distance,side,hit){
  const {mask}=o.bursts.at(-1)
  const kind=mask&frame?(hit?'stallBreak':'stall'):
    mask===canvas?(hit?'stallTug':'stallPeel'):(hit?'stallRake':'stallGust')
  const weight=mask&frame ? .81+(mask&canvas ? .1 : 0)+.04*trays.filter(bit=>mask&bit).length : 1
  onBreak?.(kind,distance,side,weight,hit?.kind,o)
}

export function blowStall(world,o,p,level,nx,nz,reduced){
  if(!level)return false
  if(level>=3)return strikeStall(world,o,frame,nx,nz,reduced)
  if(level>=2)return strikeStall(world,o,canvas,nx,nz,reduced)
  // The same wake must not strip another tray on each successive tick.
  if(o.stripped&7)return false
  const relative=(p.x-o.x)*o.front
  return strikeStall(world,o,trays[relative<-.623?0:relative>.623?2:1],nx,nz,reduced)
}
