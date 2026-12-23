import { directSpeed } from './impact-speed.js'
import { random } from './rules.js'
import { axes, bank, crown, left, right, pileParts } from './coal-pile-model.js'

export function seedCoalPile(tile){
  if(tile.age!==1||tile.kind!=='city')return
  const first=!tile.i&&!tile.j,r=random(tile.i+132,tile.j-748)
  const wagon=tile.movers.some(o=>o.type==='coalWagon')
  const occupied=[tile.boiler,tile.barrel,tile.waterTower].filter(Boolean)
  const empty=!occupied.length&&!tile.movers.some(o=>o.motor||o.type==='coach'||o.type==='coalWagon')
  // Keep some busy yards, especially along the wagon tracks.
  let chance=occupied.length ? .235 : .38
  if(occupied.length>=2)chance=.09
  else if(empty)chance=.69
  else if(wagon)chance=.48
  if(!first&&r()>chance)return
  // Reserve an unoccupied loading apron and keep the full rolling
  // length of a neighbouring wooden barrel clear.
  const slots=[[-1,-1],[1,-1],[-1,1],[1,1]].filter(([s,f])=>
    !occupied.some(o=>o.front===f&&(o.x-tile.x)*s>0))
  const [side,front]=slots[first?0:Math.floor(r()*slots.length)]
  const x=tile.x+side*(first?31.2:26.65+12.35*r())
  const o={tile,type:'coalPile',x,y:.031,z:tile.z-front*12.47,front,yaw:front===1?0:Math.PI,
    w:5.66,d:3.86,h:2.26,color:0x28283a,hit:false,stripped:0}
  tile.coalPile=o
  tile.objects.push(o)
}

// Intersect the complete movement segment with the projected faces
// of each lump. Inclined planes narrow the silhouette at height. The
// boards and shovel have separate bounds, as do the two loose slopes.
export function pileContact(o,p,dx,dz){
  const low=p.y-o.y
  if(o.hit||low>=o.h||Math.abs(o.x-p.x)>3.15+Math.abs(dx)||Math.abs(o.z-p.z)>2.24+Math.abs(dz))return null
  const x=(p.x-o.x)*o.front,z=(p.z-o.z)*o.front
  let best=null
  outer:for(const part of pileParts){
    if(o.stripped&part.group||low>=part.top||low+1.8<=part.bottom)continue
    let entry=-Infinity,exit=1,axis
    for(let i=0;i<axes.length;i++){
      const [a,b,rise]=axes[i],d=(a*dx+b*dz)*o.front,v=a*x+b*z
      const min=part.bounds[i][0]-.3-v-rise*(rise>0?low+1.8:low)
      const max=part.bounds[i][1]+.3-v-rise*(rise>0?low:low+1.8)
      if(!d){
        if(min>0||max<0)continue outer
        continue
      }
      const t=(d>0?min:max)/d
      if(t>entry){entry=t;axis=Math.abs(a)>Math.abs(b)?'x':'z'}
      exit=Math.min(exit,(d>0?max:min)/d)
      if(entry>exit)continue outer
    }
    if(entry>0&&(!best||entry<best.t))best={t:entry,axis,group:part.group,kind:part.kind}
  }
  return best
}

export function pileDistance(o,p){
  const x=(p.x-o.x)*o.front,z=(p.z-o.z)*o.front,y=p.y-o.y
  let nearest=Infinity
  for(const part of pileParts){
    if(o.stripped&part.group)continue
    const [[l,r],[near,far]]=part.bounds
    nearest=Math.min(nearest,Math.hypot(Math.max(0,l-x,x-r),Math.max(0,near-z,z-far),
      Math.max(0,y-part.top,part.bottom-y-1.8)))
  }
  return nearest
}

export const pileSpeed=group=>group===bank?directSpeed.coalPile:
  group===crown?directSpeed.coalCrown:directSpeed.coalEdge

export function strikePile(world,o,group,dx,dz,reduced){
  if(o.hit||o.stripped&group)return false
  const wave=world.pressure
  const mask=group===bank?(left|right|crown|bank)&~o.stripped:group
  o.bursts??=[]
  const event={mask,start:wave.time,dx:dx*o.front,dz:dz*o.front,reduced}
  o.bursts.push(event)
  wave.activePiles?.add({o,event,checked:-Infinity})
  o.stripped|=mask
  if(group===bank){
    o.hit=true
    wave.record?.(o)
  }else{
    o.h=Math.max(...pileParts.map(part=>o.stripped&part.group?0:part.top))
  }
  world.dirty=true
  return true
}

// A Mach 1.1 wake strips at most one shoulder. Running into the
// remaining spill can still clear it separately.
export function blowPile(world,o,p,level,nx,nz,reduced){
  if(!level)return false
  if(level>=3)return strikePile(world,o,bank,nx,nz,reduced)
  if(level>=2)return strikePile(world,o,crown,nx,nz,reduced)
  if(o.stripped&(left|right))return false
  return strikePile(world,o,(p.x-o.x)*o.front<0?left:right,nx,nz,reduced)
}

// Only a direct hit has an initial contact material. A stripped bank
// retains its timbers, but has less loose coal left to set in motion.
export function soundPile(o,onBreak,distance,side,hit){
  const {mask}=o.bursts.at(-1)
  const kind=mask&bank?(hit?'pileBreak':'coalPile'):
    mask===crown?(hit?'pileSlide':'pileShear'):(hit?'pileScatter':'pileStrip')
  const layers=Number(!!(mask&left))+Number(!!(mask&right))+Number(!!(mask&crown))
  const weight=mask&bank ? .76+.08*layers : 1
  onBreak?.(kind,distance,side,weight,hit?.kind,o)
}
