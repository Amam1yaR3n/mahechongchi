import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { pace } from '../src/rules.js'
import { elevation } from '../src/terrain.js'
import { directKmh, landLiftMach } from '../src/impact-speed.js'
import { landAnimalDistance, landAnimalHit } from '../src/animal-contact.js'
import { drawDeer, deerGeometry } from '../src/deer-model.js'
import { stagReach, trot } from '../src/giant-deer.js'

const find=t=>t.movers.find(o=>o.type==='giantDeer')
function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={x:-109.69,z:-211.66,y:0,age:3,yaw:0,v:50,game:111,air:0,fall:0,peak:0,shake:0}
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
  const feet=[]
  let head,rack
  const b={put(k,x,y,z){
    if(k==='deerHead')head=this.transform.clone()
    if(k==='deerRack')rack=this.transform.clone()
    if(k==='deerHoof')feet.push(new Vector3(x,y,z).applyMatrix4(this.transform))
  }}
  drawDeer(b,o,true)
  assert.equal(b.transform,null)
  assert.deepEqual(head.elements,rack.elements)
  assert.equal(feet.length,4)
  return {feet,rack}
}

test('The palms, tines, facial markings and cloven hooves are closed triangle shells',()=>{
  for(const [name,g] of Object.entries(deerGeometry)){
    const {position,pelt}=g.attributes,edges=new Set()
    let volume=0
    assert.equal(position.count,pelt.count)
    for(let i=0;i<position.count;i+=3){
      const vs=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      assert(new Triangle(...vs).getArea()>.0001)
      for(let j=0;j<3;j++)edges.add(vs[j].toArray()+'|'+vs[(j+1)%3].toArray())
      volume+=vs[0].dot(vs[1].cross(vs[2]))/6
    }
    assert.equal(edges.size,position.count,name)
    for(const e of edges)assert(edges.has(e.split('|').reverse().join('|')))
    assert(volume>0)
  }
})

test('The antlers have room to turn at spawn and along the first six metres',()=>{
  let total=0,alone=0
  // Include the camp approach at (13,13) and ice ledge at (-14,13).
  for(let i=-14;i<=14;i++)for(let j=-14;j<=14;j++){
    const t=generate(i,j,3),o=find(t)
    if(!o)continue
    total++
    if(!t.movers.some(a=>a!==o && a.type!=='person'))alone++
    assert.equal(destructionKind(o),'giantDeer')
    assert(!['sea','desert'].includes(t.kind))
    const r=stagReach*o.size
    for(const step of [0,3,6]){
      const x=o.x-step*o.size*Math.sin(o.yaw),z=o.z-step*o.size*Math.cos(o.yaw)
      assert(t.objects.every(a=>Math.hypot(a.x-x,a.z-z)>=r+.65*a.w))
      for(const {bounds:{min,max}} of t.peaks)
        assert(x<=min.x-r || x>=max.x+r || z<=min.z-r || z>=max.z+r)
    }
    assert(t.movers.every(a=>a===o || Math.hypot(a.x-o.x,a.z-o.z)>=(a.size?7*a.size+10:10)))
    const again=find(generate(i,j,3))
    assert.deepEqual([again.x,again.z,again.yaw,again.size],[o.x,o.z,o.yaw,o.size])
  }
  assert(total>35 && alone>total*.25)
  for(const age of [0,1,2,4,5,6])assert(!find(generate(-1,-2,age)))
})

test('A diagonal pair stays planted while the other folds, then all four settle to watch the runner',()=>{
  const o=find(generate(-1,-2,3))
  Object.assign(o,{clock:0,phase:1,path:0,stride:.1,walk:1})
  const {feet}=pose(o)
  trot(o,.05)
  const next=pose(o).feet
  for(const i of [1,2])assert(feet[i].distanceTo(next[i])<1e-6)
  for(const i of [0,3])assert(next[i].y>feet[i].y && next[i].distanceTo(feet[i])>.05)
  const p={x:o.x-4,z:o.z-2}
  for(let t=.1;t<1.2;t+=.05)trot(o,t,p)
  assert(o.look>.55 && o.watch>.99 && o.walk<.001)
  assert(pose(o).feet.every(v=>Math.abs(v.y-elevation(o.tile.land,v.x,v.z))<.001))
})

test('A runner fits under the palms, between the beams and through a high fork',()=>{
  const o=find(generate(-1,-2,3))
  Object.assign(o,{size:1,yaw:0,phase:0,walk:0,stride:.05})
  const hit=(x,y)=>landAnimalHit(o,{x:o.x+x,y,z:o.z-8},0,1,14)
  for(const sign of [-1,1]){
    assert.equal(hit(sign*2.3,0),null)
    assert(hit(sign*2.3,3.8)>3)
    assert(hit(sign*1.85,5.7)>3)
    assert.equal(hit(sign*2.3,5.7),null)
    assert(hit(sign*2.85,5.7)>3)
  }
  assert.equal(hit(0,4.6),null)
  assert(hit(0,0)>3)
  const {rack}=pose(o)
  o.look=.66
  assert(!rack.equals(pose(o).rack))
  assert.equal(hit(2.3,0),null)
})

test('Only a collision above the scaled threshold counts, once per individual',()=>{
  const {o,collide,counts,tick,p}=setup()
  const limit=directKmh(o)
  assert.equal(limit,Math.round(550*Math.sqrt(o.size)))
  assert(!collide(limit-1) && p.blocked && o.alert && !o.flight)
  assert(!counts().giantDeer)
  assert(collide(limit) && o.flight.direct && !o.alert)
  assert.equal(counts().giantDeer,1)
  tick(210)
  assert(!o.flight && !o.hit)
  assert(collide(limit))
  assert.equal(counts().giantDeer,1)
})

test('A flinch lifts both forehooves, then the gust tucks and releases the legs before landing',()=>{
  const apex=[]
  for(const reduced of [false,true]){
    const {o,pass,tick,counts}=setup(reduced)
    assert.equal(landLiftMach(o),1.65*Math.sqrt(o.size))
    pass(1.099)
    assert(!o.alert)
    pass(1.1)
    tick(20)
    assert(o.alert && !o.flight)
    const {feet}=pose(o)
    for(const i of [0,2])assert(feet[i].y>o.y+.1)
    pass(landLiftMach(o)-.001)
    assert(!o.flight && !counts().giantDeer)
    pass(landLiftMach(o))
    assert(o.flight && !o.flight.direct && !o.alert)
    let max=0,fold=0,landed=false
    for(let i=0;i<210;i++){
      tick(1)
      max=Math.max(max,o.y-elevation(o.tile.land,o.x,o.z))
      if(!o.flight)continue
      fold=Math.max(fold,o.flight.tuck)
      if(o.flight.landed){
        assert(o.flight.tuck<.04)
        landed=true
      }
    }
    assert(landed && fold>.5)
    assert(!o.hit && !o.flight && counts().giantDeer===1)
    apex.push(max)
  }
  assert(apex[0]>apex[1] && apex[1]>0)
})

test('A ground pulse travels to the nearest surface and the rack follows the airborne head',()=>{
  const {o,p,wave,world}=setup()
  Object.assign(p,{x:o.x+15,z:o.z,game:364,v:pace(364,3).v})
  const range=landAnimalDistance(o,p,23)
  assert(range>11 && range<15)
  wave.pushOff(world,p,p,23,1)
  wave.update(world,p,.08,0,false)
  assert(!o.hit)
  wave.update(world,p,.16,0,false)
  assert(o.flight && o.flight.nx<0)
  for(const tile of world.tiles.values())tile.movers=tile.movers.filter(a=>a===o || a.type!=='giantDeer')
  world.draw(p,wave.time)
  const types=world.traffic.types
  assert.equal(types.deerBody.count,1)
  assert.equal(types.deerHoof.count,4)
  assert.equal(types.deerRack.count,1)
  assert.deepEqual(types.deerHead.instanceMatrix.array.slice(0,16),types.deerRack.instanceMatrix.array.slice(0,16))
})
