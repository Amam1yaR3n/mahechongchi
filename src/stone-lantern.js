import { random } from './rules.js'
import { directSpeed } from './impact-speed.js'
import { fixtureContact } from './fixture-contact.js'
import { lanternGeometry, lanternParts, lid, chamber, base, all } from './lantern-model.js'

const height=mask=>Math.max(...lanternParts.map(a=>a.group&mask?0:a.y1))
const width=2*Math.max(...lanternParts.map(a=>a.x1))
const depth=2*Math.max(...lanternParts.map(a=>a.z1))
const full=height(0)
export function seedLantern(tile){
  if(tile.age!==2||tile.kind!=='city')return
  const first=!tile.i&&!tile.j,r=random(tile.i-3421,tile.j+7903)
  const quiet=!tile.giants?.length&&!tile.horse&&!tile.oxCart&&!tile.paifang&&!tile.stall
  if(!first&&r()>(quiet ? .86 : tile.paifang ? .21 : .37))return
  // Choose the curb of a pagoda's own quarter, away from both
  // pedestrian paths. No part of the roof projects into either lane.
  const towers=tile.objects.filter(o=>o.type==='tower'&&o.landmark)
  const site=towers[Math.floor(r()*towers.length)]
  const sx=first?-1:Math.sign(site.x-tile.x),sz=first?-1:Math.sign(site.z-tile.z)
  const o={type:'stoneLantern',tile,x:tile.x+sx*11.28,y:.031,z:tile.z+sz*11.32,
    w:width,d:depth,h:full,front:1,yaw:0,color:0xaaa192,lit:true,hit:false,stripped:0}
  tile.stoneLantern=o
  tile.objects.push(o)
}

export function lanternContact(o,p,dx,dz){
  // A rewind may place the runner in the middle of the column.
  if(Math.hypot(p.x-o.x,p.z-o.z)<.46)return null
  return fixtureContact(o,p,dx,dz,lanternParts,lanternGeometry)
}
export const lanternDistance=(o,p)=>fixtureContact(o,p,0,0,lanternParts,lanternGeometry,true)
export const lanternSpeed=group=>group===lid?directSpeed.lanternLid:
  group===chamber?directSpeed.lanternChamber:directSpeed.stoneLantern

// Each stone course supports everything above it. Once the chamber
// falls, a runner can step past the stem but still strike its base.
export function strikeLantern(world,o,group,dx,dz,reduced){
  const mask=(group===base?all:group===chamber?chamber|lid:group)&~o.stripped
  // Group zero is the initial gust. It leaves every course in place.
  const snuff=o.lit&&(group===0||!!(mask&chamber))
  if(o.hit||(!mask&&!snuff))return false
  const wave=world.pressure
  if(snuff)o.lit=false
  o.bursts??=[]
  const event={mask,start:wave.time,dx,dz,reduced,snuff}
  o.bursts.push(event)
  if(mask)wave.activeLanterns?.add({o,event,checked:-Infinity})
  o.stripped|=mask
  if(mask&base){
    o.hit=true
    wave.record?.(o)
  }else if(mask)o.h=height(o.stripped)
  world.dirty=true
  return true
}

// The old move loop counted one fracture per step, even if the runner
// cleared the lid, cage and pedestal together. Keep the deepest contact.
export function soundLantern(o,onBreak,distance,side,first,hit){
  if(!onBreak||!o.bursts||first===o.bursts.length)return
  let mask=0
  for(let i=first;i<o.bursts.length;i++){
    const event=o.bursts[i]
    if(event.snuff)onBreak(hit?'lanternSnuff':'lanternPuff',distance,side,event.reduced ? .74 : 1)
    mask|=event.mask
  }
  if(!mask)return
  const kind=mask&base?(hit?'lanternBreak':'stoneLantern'):
    mask&chamber?'lanternShear':hit?'lanternLift':'lanternGust'
  const weight=mask&base ? .8+(mask&lid ? .08 : 0)+(mask&chamber ? .12 : 0) : 1
  onBreak(kind,distance,side,weight,hit?.kind,o)
}

export function blowLantern(world,o,level,dx,dz,reduced){
  if(level<1)return false
  if(level>=3)return strikeLantern(world,o,base,dx,dz,reduced)
  if(o.lit)strikeLantern(world,o,0,dx,dz,reduced)
  return level>=2&&strikeLantern(world,o,lid,dx,dz,reduced)
}
