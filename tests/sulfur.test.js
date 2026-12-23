import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World, generate } from '../src/world.js'
import { createTally } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { breakSulfur, sulfurGeometry, sulfurHit } from '../src/sulfur.js'
import { shoreDistance } from '../src/terrain.js'
import { pace } from '../src/rules.js'

function sample() {
  const p={x:0,y:0,z:0,age:5,yaw:0,v:40,game:75,air:0,peak:0,fall:0,shake:0}
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  world.refresh(p,5)
  const o=world.at(0,0).objects.find(o=>o.type==='sulfur' && o.x>0)
  const silent=new Proxy({},{get:()=>()=>{}})
  const { move }=createMovement(p,world,silent,silent,silent,false)
  const start=(offset=0)=>Object.assign(p,{x:o.x+offset,z:o.z+5,blocked:false})
  const wave=world.pressure
  function pass(mach,moved=1) {
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,5).v})
    wave.update(world,p,1/60,moved,false)
  }
  return {world,p,o,wave,move,start,pass,counts:tally.counts}
}

test('The intact crystal and both cleaved portions have closed, nondegenerate facets',()=>{
  for(const mesh of Object.values(sulfurGeometry)) {
    const {position,normal}=mesh.attributes, edges=new Map()
    const vertex=i=>[position.getX(i),position.getY(i),position.getZ(i)].join()
    for(let i=0;i<position.count;i++) {
      const a=vertex(i), b=vertex(i%3===2?i-2:i+1)
      assert(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.999)
      edges.set(a+'|'+b,(edges.get(a+'|'+b)??0)+1)
    }
    for(const [edge,count] of edges) {
      assert.equal(count,1)
      assert.equal(edges.get(edge.split('|').reverse().join('|')),1)
    }
  }
})

test('Sulfur deposits replace dry rock sites only in the volcanic era and keep landings clear',()=>{
  const sizes=new Set()
  let n=0,near=0
  for(const age of [0,1,2,3,4,6])
    assert(!generate(0,0,age).objects.some(o=>o.type==='sulfur'))
  for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++) {
    const t=generate(i,j,5)
    const sites=t.objects.filter(o=>o.type==='sulfur')
    assert(sites.length<=3)
    for(const o of sites) {
      n++
      sizes.add(o.parts.length)
      assert(shoreDistance(t.grid,o.x,o.z)<=-5)
      assert(Math.max(Math.abs(o.x-t.x),Math.abs(o.z-t.z))<=41)
      const margin=Math.min(...t.vents.map(v=>Math.hypot(o.x-v.x,o.z-v.z)-v.w*.68))
      assert(margin>=4)
      if (margin<=23) near++
      assert(!t.bombs?.some(b=>Math.hypot(o.x-b.endX,o.z-b.endZ)<6))
      assert(!t.giants?.some(g=>Math.hypot(o.x-g.x,o.z-g.z)<g.radius+5))
    }
  }
  assert(n>100 && near>n*.5 && near<n)
  assert.deepEqual(sizes,new Set([4,5,6,7]))
})

test('Clipping the outermost crystal clears its path, leaving a blocking spine and no tally',()=>{
  const {o,p,move,start,world,counts}=sample()
  const before=o.parts.length
  start(-1.75)
  assert.equal(move(0,-1,8,134.99),false)
  assert.equal(o.parts.length,before)
  start(-1.75)
  assert.equal(move(0,-1,8,135),true)
  assert.equal(o.parts.length,before-1)
  assert(!o.hit && world.dirty)
  start(-1.75)
  assert.equal(sulfurHit(o,p,0,-1,8),null)
  start()
  assert.equal(move(0,-1,8,274.99),false)
  assert(!o.hit && p.blocked)
  assert.deepEqual(counts(),{})
  assert.equal(move(0,-1,.5,275),true)
  assert(o.hit && !o.parts.length)
  assert(!breakSulfur(world.pressure,o,1,0,false,true))
  assert.deepEqual(counts(),{sulfur:1})
})

test('A high pass clears the pointed tips and each real crystal produces two matching halves',()=>{
  const {o,p,start,wave,move,counts}=sample()
  start()
  p.y=o.y+o.h+.4
  assert.equal(sulfurHit(o,p,0,-1,9),null)
  p.y=0
  const n=o.parts.length
  assert(move(0,-1,8,275))
  for(const type of ['sulfurRoot','sulfurTip']) {
    const halves=wave.chips.filter(c=>c.type===type)
    assert.equal(halves.length,n)
    assert(halves.every(c=>c.life>0 && c.spin===0))
  }
  assert.deepEqual(counts(),{sulfur:1})
})

test('The weaker wake removes only the windward faces once, the stronger front finishes the deposit',()=>{
  const {o,pass,start,world,p,counts}=sample()
  start(-4)
  const before=o.parts.length,spine=o.parts[0]
  world.draw(p,0)
  const rendered=world.ground.types.sulfur.count
  const shadows=world.ground.types.sulfurShadow.count
  pass(1.099)
  assert.equal(o.parts.length,before)
  pass(1.1)
  assert(o.parts.length<before && o.parts.length>1)
  assert.equal(o.parts[0],spine)
  assert(o.parts.slice(1).every(part=>part[1]>o.x))
  const remaining=o.parts.length
  world.draw(p,0)
  assert.equal(world.ground.types.sulfur.count,rendered-before+remaining)
  pass(1.1)
  assert.equal(o.parts.length,remaining)
  assert(!counts().sulfur)
  pass(1.649)
  assert(!o.hit)
  pass(1.65)
  assert(o.hit && !o.parts.length)
  world.draw(p,0)
  assert.equal(world.ground.types.sulfurShadow.count,shadows-1)
  assert.equal(counts().sulfur,1)
})

test('A relaunch reaches the deposit after a delay and reduced motion limits debris without changing credit',()=>{
  const chips=[]
  for(const reduced of [false,true]) {
    const {o,p,world,wave,counts,start}=sample()
    start(-10)
    Object.assign(p,{game:364,v:pace(364,5).v})
    wave.pushOff(world,p,p,11,1)
    wave.update(world,p,.01,0,reduced)
    assert(!o.hit)
    wave.update(world,p,.23,0,reduced)
    assert(o.hit)
    assert.equal(counts().sulfur,1)
    chips.push(wave.chips.filter(c=>c.type==='sulfur').length)
    world.refresh(p,6)
    assert(!wave.fragments.some(c=>c.life))
  }
  assert(chips[1]<chips[0])
})
