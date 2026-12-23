import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally } from '../src/destruction.js'
import { biome, pace } from '../src/rules.js'
import { shoreDistance } from '../src/terrain.js'
import { pumiceGeometry, pumicePose, pumiceContacts, scatterPumice } from '../src/pumice.js'

function sample(reduced=false){
  const p={x:-13,y:0,z:-950,age:5,yaw:0,v:42,game:80,peak:0,fall:0,air:0,shake:0}
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  world.refresh(p,5)
  const o=world.at(p.x,p.z).pumice,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  function cross(u,kmh,y=0){
    Object.assign(p,{x:o.x+(u*c+10*sn)*o.s,z:o.z+(10*c-u*sn)*o.s,y,air:y})
    assert(move(-sn,-c,20*o.s,kmh))
  }
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,5).v})
    wave.update(world,p,1/60,1,reduced)
  }
  return {p,o,wave,world,cross,pass,counts:tally.counts}
}

test('Both pumice profiles have recessed pockets and closed, nondegenerate faces',()=>{
  for(const g of Object.values(pumiceGeometry)){
    const {position,deposit}=g.attributes,edges=new Map()
    assert.equal(position.count,deposit.count)
    assert(deposit.array.some(t=>t<.4))
    for(let i=0;i<position.count;i+=3){
      const points=[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))
      assert(new Triangle(...points).getArea()>.00001)
      for(let k=0;k<3;k++){
        const edge=points[k].toArray()+'|'+points[(k+1)%3].toArray()
        edges.set(edge,(edges.get(edge)??0)+1)
      }
    }
    for(const [edge,n] of edges){
      assert.equal(n,1)
      assert.equal(edges.get(edge.split('|').reverse().join('|')),1)
    }
  }
})

test('Ancient sea clusters stay offshore with an open channel throughout the swell',()=>{
  const rocks=generate(0,-10,5).pumice.rocks
  assert.deepEqual(generate(0,-10,5).pumice.rocks,rocks)
  for(const age of [0,1,2,3,4,6])assert(!generate(0,-10,age).pumice)
  let n=0
  for(let i=-18;i<=18;i++)for(let j=-18;j<=18;j++){
    if(biome(i,j)!=='sea')continue
    const t=generate(i,j,5),o=t.pumice
    if(!o)continue
    n++
    assert(t.objects.includes(o) && o.rocks.length===8)
    assert(!t.smoker || Math.hypot(o.x-t.smoker.x,o.z-t.smoker.z)>=21)
    assert(t.vents.every(v=>Math.hypot(o.x-v.x,o.z-v.z)>=v.w*.68+14))
    assert(!t.bombs?.some(b=>Math.hypot(o.x-b.endX,o.z-b.endZ)<15))
    for(const a of o.rocks)assert(shoreDistance(t.grid,a.x,a.z)>=a.s+8)
    const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
    for(const time of [0,1.4,3.75,6,9.5]){
      const p={x:o.x+sn*11,z:o.z+c*11,y:0,world:time}
      assert(!pumiceContacts(o,p,-sn,-c,22,0,false).length)
    }
  }
  assert(n>20)
})

test('The runner can cross the channel or clear the whole cluster without hitting any stone',()=>{
  const {p,world,o,cross,counts}=sample()
  cross(0,550)
  cross(-1.8,550,o.h+.8)
  assert(o.rocks.length===8 && o.rocks.every(a=>!a.push))
  assert.deepEqual(counts(),{})
  world.draw(p,0)
  assert(world.traffic.types.pumiceSlab.count>=4 && world.traffic.types.pumiceShard.count>=4)
})

test('A slow graze displaces only the touched stone, which drifts back with the swell',()=>{
  const {p,o,cross,counts}=sample()
  const a=o.rocks[1],rest={...a}
  cross(-7.44,109.99)
  assert(a.push && o.rocks.filter(b=>b.push).length===1)
  const b=pumicePose(a,p,.3,false),c=pumicePose(rest,p,.3,false)
  assert(Math.hypot(b.x-c.x,b.z-c.z)>a.s)
  assert.deepEqual(pumicePose(a,p,3,false),pumicePose(rest,p,3,false))
  assert.deepEqual(counts(),{})
})

test('A loose rock skips once before reentry and does not score for the cluster',()=>{
  const {p,o,cross,counts,wave,world}=sample()
  cross(-7.44,110)
  assert(o.rocks.length===7 && !o.hit)
  const blocks=wave.blocks.filter(b=>b.life>0 && pumiceGeometry[b.type])
  assert.equal(blocks.length,1)
  const [block]=blocks
  assert(block.bounce && block.vy>0)
  const speed=Math.hypot(block.vx,block.vz)
  for(let i=0;i<90 && block.bounce;i++)wave.update(world,p,1/60,0,false)
  assert(!block.bounce && block.vy>0 && block.life>0)
  assert(Math.hypot(block.vx,block.vz)<speed)
  for(let i=0;i<60 && block.life>0;i++)wave.update(world,p,1/60,0,false)
  assert(block.life<=0 && wave.chips.some(b=>b.life>0 && b.type==='ventFoam'))
  assert.deepEqual(counts(),{})
})

test('The large slab yields below 220 km/h, then splinters and counts the group only once',()=>{
  const {p,o,cross,counts,wave,world}=sample()
  cross(-1.8,219.99)
  assert(o.rocks[0].push && !o.hit && o.rocks.length===8)
  cross(-1.8,220)
  assert(o.hit && !o.rocks.length)
  assert.equal(wave.blocks.filter(b=>b.life>0 && pumiceGeometry[b.type]).length,12)
  assert(!scatterPumice(wave,world,o,p,0,-1,false,true))
  assert.deepEqual(counts(),{pumice:1})
  world.refresh(p,6)
  assert(!wave.fragments.some(b=>b.life>0) && !wave.splashes.length)
})

test('A passing pressure front sheds only windward stones before dispersing the whole group',()=>{
  const {p,o,pass,counts}=sample()
  p.x=o.x-4
  p.z=o.z+10
  pass(1.099)
  assert.equal(o.rocks.length,8)
  pass(1.1)
  const n=o.rocks.length
  assert(n>1 && n<8 && o.rocks.every(a=>a.main || a.x>o.x))
  pass(1.319)
  assert(o.rocks.length===n && !counts().pumice)
  pass(1.32)
  assert(o.hit && counts().pumice===1)
})

test('A relaunch pulse reaches the rim later and reduced motion preserves credit with less foam',()=>{
  const amounts=[]
  for(const [distance,reduced] of [[27,false],[12,false],[12,true]]){
    const {p,o,wave,world,counts}=sample(reduced)
    Object.assign(p,{x:o.x,z:o.z+distance,game:364,v:pace(364,5).v})
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,reduced)
    assert.equal(o.rocks.length,8)
    wave.update(world,p,.23,0,reduced)
    if(distance===27){
      assert(!o.hit && o.rocks.length<8 && !counts().pumice)
      continue
    }
    assert(o.hit && counts().pumice===1)
    amounts.push(wave.chips.filter(b=>b.life>0 && b.type==='ventFoam').length)
  }
  assert(amounts[1]<amounts[0])
})

test('A single long stride can skim a small rock before hitting the slab without counting twice',()=>{
  const {o,cross,counts,wave}=sample()
  cross(-2.5,219)
  assert(o.rocks.length===7 && o.rocks[0].push && !counts().pumice)
  const second=sample()
  second.cross(-2.5,220)
  assert(second.o.hit && second.counts().pumice===1)
  assert.equal(wave.blocks.filter(b=>b.life>0 && pumiceGeometry[b.type]).length,1)
  assert.equal(second.wave.blocks.filter(b=>b.life>0 && pumiceGeometry[b.type]).length,12)
})
