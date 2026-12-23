import { fixtureContact } from './fixture-contact.js'
import { random } from './rules.js'
import { directSpeed } from './impact-speed.js'
import { gateGeometry, gateParts, hall, left, right, plaque, whole } from './paifang-model.js'

const width=2*Math.max(...gateParts.map(p=>p.x1)),depth=2*Math.max(...gateParts.map(p=>p.z1))
const height=Math.max(...gateParts.map(p=>p.y1))
export function seedPaifang(tile){
  if(tile.age!==2||tile.kind!=='city')return
  const first=!tile.i&&!tile.j,r=random(tile.i+4357,tile.j-7427)
  const quiet=!tile.oxCart&&!tile.horse&&!tile.giants?.length&&!tile.stall
  // Frame a quieter approach, away from busy market crossings.
  const chance=quiet ? .65 : tile.giants?.length ? .09 : tile.stall ? .13 : .36
  if(!first&&r()>chance)return
  const front=tile.horse?.arm??(r()<.5?1:-1)
  const o={type:'paifang',tile,x:tile.x,y:.003,z:tile.z-front*23.5,
    front,yaw:front===1?0:Math.PI,w:width,h:height,d:depth,
    color:0xc13b23,hit:false,stripped:0}
  tile.paifang=o
  tile.objects.push(o)
}

export function gateContact(o,p,dx,dz){
  const hit=fixtureContact(o,p,dx,dz,gateParts,gateGeometry)
  if(hit?.group===plaque)hit.kind='gateTablet'
  return hit
}
export const gateDistance=(o,p)=>fixtureContact(o,p,0,0,gateParts,gateGeometry,true)
export const gateSpeed=group=>group===hall?directSpeed.paifang:
  group===plaque?directSpeed.gatePlaque:directSpeed.gateWing

export function strikeGate(world,o,group,dx,dz,reduced){
  const mask=(group&hall?whole:group)&~o.stripped
  if(o.hit||!mask)return false
  const wave=world.pressure
  o.bursts??=[]
  const event={mask,start:wave.time,dx:dx*o.front,dz:dz*o.front,reduced}
  o.bursts.push(event)
  wave.activeGates?.add({o,event,checked:-Infinity})
  o.stripped|=mask
  if(mask&hall){
    o.hit=true
    wave.record?.(o)
  }
  world.dirty=true
  return true
}

export function soundGate(o,onBreak,distance,side,hit,cos=0){
  const {mask}=o.bursts.at(-1)
  const main=mask&hall,tablets=mask&plaque
  const kind=main?(hit?'gateBreak':'paifang'):mask===plaque?
    (hit?'gateUnhook':'gatePeel'):(hit?'gateWing':'gateGust')
  // A single wake may take the tablets with a wing. Include the fitting
  // in that impact rather than counting a second structural failure.
  const accent=hit?.kind??(tablets&&mask!==plaque?'gateTablet':undefined)
  if(!main&&mask!==plaque)side+=cos*o.front*(mask&left?-5.78:5.78)
  const weight=main ? .82+(mask&left ? .09 : 0)+(mask&right ? .09 : 0) : 1
  onBreak?.(kind,distance,side,weight,accent,o)
}

export function blowGate(world,o,p,level,nx,nz,reduced){
  if(!level)return false
  if(level>=3)return strikeGate(world,o,hall,nx,nz,reduced)
  let mask=plaque
  if(level>=2&&!(o.stripped&(left|right)))mask|=(p.x-o.x)*o.front<0?left:right
  return strikeGate(world,o,mask,nx,nz,reduced)
}
