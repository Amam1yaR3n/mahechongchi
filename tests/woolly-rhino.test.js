import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { pace } from '../src/rules.js'
import { elevation, shoreDistance } from '../src/terrain.js'
import { directKmh, landLiftMach } from '../src/impact-speed.js'
import { landAnimalHit } from '../src/animal-contact.js'
import { drawRhino, rhinoGeometry } from '../src/rhino-model.js'
import { amble, forage, rhinoBounds } from '../src/woolly-rhino.js'

const find=t=>t.movers.find(o=>o.type==='woollyRhino')
function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={x:-71.27,z:-101.49,y:0,age:3,yaw:0,v:50,game:111,air:0,fall:0,peak:0,shake:0}
  world.refresh(p,3)
  const o=find(world.at(p.x,p.z)),wave=world.pressure
  const noop=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,noop,noop,noop,reduced)
  function collide(kmh){
    Object.assign(p,{x:o.x,z:o.z-9,y:o.y,yaw:Math.PI,blocked:false,air:0})
    return move(0,1,15,kmh)
  }
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{x:o.x-5,y:o.y,z:o.z+16,game,v:pace(game,3).v,yaw:0})
    wave.update(world,p,1/60,1,reduced)
  }
  function tick(n){
    for(let i=0;i<n;i++){
      world.moveTraffic(p,wave.time)
      wave.update(world,p,1/120,0,reduced)
    }
  }
  return {p,o,wave,world,collide,pass,tick,counts:tally.counts}
}
function pose(o){
  const feet=[],snow=[]
  let face,horns
  const b={put(k,x,y,z){
    if(k==='rhinoFace')face=this.transform.clone()
    if(k==='rhinoHorns')horns=this.transform.clone()
    if(k==='rhinoFoot')feet.push(new Vector3(x,y,z).applyMatrix4(this.transform))
    if(k==='stone')snow.push(new Vector3(x,y,z))
  }}
  drawRhino(b,o,true)
  assert.equal(b.transform,null)
  assert.deepEqual(face.elements,horns.elements)
  return {feet,face,horns,snow}
}

test('The coat, skull, three-toed foot and two swept horns have closed, outward-facing shells',()=>{
  for(const g of Object.values(rhinoGeometry)){
    const {position,pelt}=g.attributes,edges=new Set()
    let volume=0
    assert.equal(position.count,pelt.count)
    for(let i=0;i<position.count;i+=3){
      const vs=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      assert(new Triangle(...vs).getArea()>.0001)
      for(let j=0;j<3;j++)edges.add(vs[j].toArray()+'|'+vs[(j+1)%3].toArray())
      volume+=vs[0].dot(vs[1].cross(vs[2]))/6
    }
    assert.equal(edges.size,position.count)
    for(const e of edges)assert(edges.has(e.split('|').reverse().join('|')))
    assert(volume>0)
  }
  const {position}=rhinoGeometry.rhinoHorns.attributes
  const vs=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i))
  const tip=vs.reduce((a,b)=>a.y>b.y?a:b)
  assert(tip.y>2 && vs.some(v=>v.z<tip.z-.2 && v.y>1.3))
  assert(vs.some(v=>v.z> -1.1 && v.y>1.17))
})

test('Each clearing keeps the horn stroke away from ice fronts, trees and earlier wildlife',()=>{
  let total=0,alone=0
  for(let i=-13;i<=13;i++)for(let j=-13;j<=13;j++){
    const t=generate(i,j,3),o=find(t)
    if(!o)continue
    total++
    if(!t.movers.some(a=>a!==o && a.type!=='person'))alone++
    assert.equal(destructionKind(o),'woollyRhino')
    const r=5*o.size
    assert(shoreDistance(t.grid,o.x,o.z)<=-r)
    assert(t.objects.every(a=>Math.hypot(a.x-o.x,a.z-o.z)>=r+.65*a.w))
    assert(t.movers.every(a=>a===o || Math.hypot(a.x-o.x,a.z-o.z)>=(a.size?7*a.size+9:10)))
    for(const {bounds:{min,max}} of t.peaks)
      assert(o.x<=min.x-r || o.x>=max.x+r || o.z<=min.z-r || o.z>=max.z+r)
    const again=find(generate(i,j,3))
    assert.deepEqual([again.x,again.z,again.yaw,again.size],[o.x,o.z,o.yaw,o.size])
  }
  assert(total>40 && alone>total*.5)
  for(const age of [0,1,2,4,5,6])assert(!find(generate(0,-1,age)))
})

test('The lip tracks the slope throughout the sweep, loose snow separates and the hooves stay down',()=>{
  const o=find(generate(-8,-1,3))
  const {position}=rhinoGeometry.rhinoFace.attributes
  const gap=v=>v.y-elevation(o.tile.land,v.x,v.z)
  let thrown=0
  for(let t=1.12;t<2.11;t+=.03){
    o.phase=t
    o.walk=forage(t).walk
    const {feet,face,snow}=pose(o)
    assert.equal(feet.length,4)
    assert(feet.every(v=>Math.abs(gap(v))<1e-6))
    let lowest=Infinity
    for(let i=0;i<position.count;i++){
      const v=new Vector3().fromBufferAttribute(position,i).applyMatrix4(face)
      lowest=Math.min(lowest,gap(v)/o.size)
    }
    assert(lowest>0 && lowest<.03)
    assert(snow.every(v=>gap(v)>0))
    thrown=Math.max(thrown,snow.length)
  }
  // Individual clods fall at different times while the sweep continues.
  assert(thrown>=8 && thrown<=12)
  o.phase=2.5
  assert.equal(pose(o).snow.length,0)
})

test('Weight transfers between hooves and travel stops before the muzzle dips',()=>{
  const {o}=setup()
  Object.assign(o,{path:0,phase:4,clock:0,stride:.1,walk:1})
  const first=pose(o)
  amble(o,.05)
  const next=pose(o)
  assert(next.feet.some((v,i)=>v.y>.03 && v.distanceTo(first.feet[i])>.05))
  assert(next.feet.some((v,i)=>v.distanceTo(first.feet[i])<1e-6))
  o.phase=1.5
  const {x,z}=o
  amble(o,.1)
  assert.equal(o.walk,0)
  assert(o.x===x && o.z===z)
})

test('The front horn reaches farther when lowered and leaves empty space beside its tip',()=>{
  const {o}=setup()
  Object.assign(o,{size:1,phase:4,yaw:0,walk:0})
  rhinoBounds(o)
  const hit=(x,y)=>landAnimalHit(o,{x:o.x+x,y,z:o.z-7},0,1,12)
  assert(hit(0,0)>2.6 && hit(0,0)<2.7)
  assert(hit(0,3.2)<2.3 && hit(.39,3.2)>4.8)
  assert.equal(hit(1.6,0),null)
  assert.equal(hit(0,5),null)
  o.phase=1.6
  assert(hit(0,0)<2)
  assert(hit(0,3.2)>4.8)
})

test('The scaled speed threshold separates a warning from a short toss and recovery',()=>{
  const {o,collide,counts,tick,p}=setup()
  const limit=directKmh(o)
  assert.equal(limit,Math.round(990*Math.sqrt(o.size)))
  assert(!collide(limit-1) && p.blocked && o.alert && !o.flight)
  assert(!counts().woollyRhino)
  assert(collide(limit) && o.flight.direct && !o.alert)
  assert.equal(counts().woollyRhino,1)
  tick(140)
  assert(!o.flight && !o.hit)
  assert(collide(limit))
  assert.equal(counts().woollyRhino,1)
})

test('The wake raises the horn and stamps one foot before lift, with a smaller reduced-motion arc',()=>{
  const apex=[]
  for(const reduced of [false,true]){
    const {o,pass,tick,counts}=setup(reduced)
    assert.equal(landLiftMach(o),2.09*Math.sqrt(o.size))
    pass(1.099)
    assert(!o.alert)
    pass(1.1)
    tick(20)
    assert(o.alert && !o.flight)
    const {feet,horns}=pose(o)
    assert(feet.some(v=>v.y>o.y+.085))
    assert(new Vector3(0,2.099,-2.31).applyMatrix4(horns).y>o.y+3.6*o.size)
    pass(landLiftMach(o)-.001)
    assert(!o.flight && !counts().woollyRhino)
    pass(landLiftMach(o))
    assert(o.flight && !o.flight.direct && !o.alert)
    let max=0
    for(let i=0;i<140;i++){
      tick(1)
      max=Math.max(max,o.y-elevation(o.tile.land,o.x,o.z))
    }
    assert(!o.hit && !o.flight && counts().woollyRhino===1)
    apex.push(max)
  }
  assert(apex[0]>apex[1] && apex[1]>0)
})

test('A restart pulse lifts the rhino once and renders both horns on the airborne head',()=>{
  const {o,p,wave,world}=setup()
  Object.assign(p,{x:o.x+15,z:o.z,game:364,v:pace(364,3).v})
  wave.pushOff(world,p,p,23,1)
  wave.update(world,p,.01,0,false)
  assert(!o.hit)
  wave.update(world,p,.23,0,false)
  assert(o.flight && o.flight.nx<0)
  // Keep the neighbouring pastures out of this draw.
  for(const tile of world.tiles.values())tile.movers=tile.movers.filter(a=>a===o || a.type!=='woollyRhino')
  world.draw(p,wave.time)
  const types=world.traffic.types
  assert.equal(types.rhinoCoat.count,1)
  assert.equal(types.rhinoFoot.count,4)
  assert.equal(types.rhinoHorns.count,1)
  assert.deepEqual(types.rhinoFace.instanceMatrix.array.slice(0,16),types.rhinoHorns.instanceMatrix.array.slice(0,16))
})
