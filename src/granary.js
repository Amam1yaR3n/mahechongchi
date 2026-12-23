import { random } from './rules.js'
import { directSpeed } from './impact-speed.js'
import { fixtureContact } from './fixture-contact.js'
import { storeParts, storeGeometry, storeMaterial, frame, hatch, thatch, whole } from './granary-model.js'

const width=2*Math.max(...storeParts.map(a=>a.x1)),depth=2*Math.max(...storeParts.map(a=>a.z1))
const height=Math.max(...storeParts.map(a=>a.y1))
export function seedGranary(tile){
  if(tile.age!==2||tile.kind!=='city')return
  const first=!tile.i&&!tile.j,r=random(tile.i+5387,tile.j-4161)
  const quiet=!tile.giants?.length&&!tile.horse&&!tile.oxCart&&!tile.stall&&!tile.paifang&&!tile.stoneLantern
  if(!first&&!quiet&&r()>.32)return
  // Reuse a corner house lot. The other fifteen buildings, temple
  // sites, trees and foot traffic keep their original seeded positions.
  const sites=tile.objects.filter(o=>o.type==='tower'&&!o.landmark&&
    Math.abs(o.x-tile.x)<25&&Math.abs(o.z-tile.z)<25)
  if(!sites.length)return
  const house=sites[first?0:Math.floor(r()*sites.length)]
  const front=house.z<tile.z?1:-1
  const o={type:'granary',tile,x:house.x,y:.031,z:house.z,front,yaw:front===1?0:Math.PI,
    w:width,d:depth,h:height,color:0xdd932b,hit:false,stripped:0}
  tile.objects[tile.objects.indexOf(house)]=o
  tile.granary=o
}

const uncovered=Math.max(...storeParts.map(p=>p.group===frame?p.y1:0))
export function storeContact(o,p,dx,dz){
  const hit=fixtureContact(o,p,dx,dz,storeParts,storeGeometry)
  if(hit)hit.kind=storeMaterial(hit.kind)
  return hit
}
export const storeDistance=(o,p)=>fixtureContact(o,p,0,0,storeParts,storeGeometry,true)
export const storeSpeed=group=>group===hatch?directSpeed.grainGate:
  group===thatch?directSpeed.strawRoof:directSpeed.granary

export function strikeStore(world,o,group,dx,dz,reduced){
  const mask=(group&frame?whole:group)&~o.stripped
  if(o.hit||!mask)return false
  const wave=world.pressure
  o.bursts??=[]
  const event={mask,start:wave.time,dx:dx*o.front,dz:dz*o.front,reduced}
  o.bursts.push(event)
  wave.activeStores?.add({o,event,checked:-Infinity})
  o.stripped|=mask
  if(mask&frame){
    o.hit=true
    wave.record?.(o)
  }else if(mask&thatch)o.h=uncovered
  world.dirty=true
  return true
}

export function soundStore(o,onBreak,distance,side,hit){
  const {mask}=o.bursts.at(-1)
  const kind=mask&frame?(hit?'storeBreak':'granary'):
    mask&thatch?(hit?'storeStrip':'storeBillow'):(hit?'storePull':'storeUnlatch')
  // The second wake can lift the roof and unlock the slide in one event.
  const accent=hit?.kind??(mask&hatch&&mask!==hatch?'storeGate':undefined)
  const weight=mask&frame ? .78+(mask&thatch ? .14 : 0)+(mask&hatch ? .08 : 0) : 1
  onBreak?.(kind,distance,side,weight,accent,o)
}

export function blowStore(world,o,level,dx,dz,reduced){
  if(level<1)return false
  const group=level>=3?frame:level>=2?hatch|thatch:hatch
  return strikeStore(world,o,group,dx,dz,reduced)
}
