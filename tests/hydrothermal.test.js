import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World, generate } from '../src/world.js'
import { createTally } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { breakSmoker, drawSpouts, hydroGeometry, smokerHit } from '../src/hydrothermal.js'
import { shoreDistance } from '../src/terrain.js'
import { biome, pace } from '../src/rules.js'

function sample() {
  const p={x:8,y:0,z:-1030,age:5,yaw:0,v:40,game:75,air:0,peak:0,fall:0,shake:0}
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  world.refresh(p,5)
  const o=world.at(p.x,p.z).smoker,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,false)
  function start(pipe=o.pipes[0],y=0,offset=0){
    Object.assign(p,{x:pipe.x+offset,y,z:pipe.z+6,air:y,blocked:false})
  }
  function pass(mach) {
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,5).v})
    wave.update(world,p,1/60,1,false)
  }
  return {world,p,o,wave,move,start,pass,counts:tally.counts}
}
function jets(o,t,reduced=false){
  const parts=[]
  drawSpouts({put:(...v)=>parts.push(v)},o,t,reduced)
  return parts
}

test('The hollow mineral shells have closed rims and finite, outward-facing facets',()=>{
  for(const mesh of [hydroGeometry.smokerBase,hydroGeometry.smokerLip]){
    const {position,normal,deposit}=mesh.attributes,edges=new Map()
    assert.equal(position.count,deposit.count)
    const vertex=i=>[position.getX(i),position.getY(i),position.getZ(i)].join()
    for(let i=0;i<position.count;i++){
      const a=vertex(i),b=vertex(i%3===2?i-2:i+1)
      assert(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.999)
      edges.set(a+'|'+b,(edges.get(a+'|'+b)??0)+1)
    }
    for(const [edge,count] of edges){
      assert.equal(count,1)
      assert.equal(edges.get(edge.split('|').reverse().join('|')),1)
    }
    assert(normal.getZ(0)>0)
  }
})

test('Only ancient seas host chimneys, clear of shore, cones and bomb landings',()=>{
  const site=generate(0,-11,5).smoker
  assert.deepEqual(generate(0,-11,5).smoker.pipes,site.pipes)
  for(const age of [0,1,2,3,4,6])assert(!generate(0,-11,age).smoker)
  let empty=0,alone=0,shared=0
  for(let i=-18;i<=18;i++)for(let j=-18;j<=18;j++){
    const t=generate(i,j,5),o=t.smoker
    if(!o){
      if(biome(i,j)==='sea' && !t.vents.length)empty++
      continue
    }
    assert.equal(t.kind,'sea')
    assert(t.objects.includes(o))
    assert(shoreDistance(t.grid,o.x,o.z)>=16)
    assert(t.vents.every(v=>Math.hypot(v.x-o.x,v.z-o.z)>=v.w*.68+13))
    assert(!t.bombs?.some(b=>Math.hypot(b.endX-o.x,b.endZ-o.z)<12))
    if(t.vents.length)shared++
    else alone++
  }
  assert(empty>0 && alone>0 && shared>0)
})

test('Independent pulses freeze at a paused clock and soften with reduced motion',()=>{
  const o=generate(0,-11,5).smoker,pipe=o.pipes[0]
  const t=(1.465-pipe.phase)*pipe.period
  const full=jets(o,t),soft=jets(o,t,true)
  assert.deepEqual(full,jets(o,t))
  assert(full.length>soft.length)
  assert(full[0][5]>2*soft[0][5])
  assert(full[0][5]>6*jets(o,t+pipe.period/2)[0][5])
  assert.equal(full.filter(p=>p[0]==='brine').length,2)
  assert(full.every(p=>p.slice(1).every(Number.isFinite)))
})

test('Side impact clears only its own path and the remaining foot scores once',()=>{
  const {o,p,move,start,wave,world,counts}=sample()
  const [main,side]=o.pipes
  start(side,0,-.45)
  assert(!move(0,-1,9,659.99))
  assert.equal(o.parts.length,4)
  start(side,0,-.45)
  assert(move(0,-1,9,660))
  assert.deepEqual(o.parts,main.pieces)
  assert(!side.pieces.length && !o.hit && world.dirty)
  assert.equal(jets(o,1).filter(p=>p[0]==='brine').length,1)
  start(side,0,-.45)
  assert.equal(smokerHit(o,p,0,-1,9),null)
  assert.deepEqual(counts(),{})
  start()
  assert(move(0,-1,9,660))
  assert(o.hit && !o.parts.length)
  assert(!breakSmoker(wave,world,o,true,0,-1,false))
  assert.equal(wave.blocks.filter(c=>c.type==='smokerBase').length,2)
  assert.deepEqual(counts(),{smoker:1})
  assert.deepEqual(jets(o,1),[])
})

test('A high pass through spray is clear and a clipped crown exposes a shorter working spout',()=>{
  const {o,move,start,counts}=sample(),main=o.pipes[0]
  start(main,o.h+.1)
  assert(move(0,-1,9,100))
  const y=5.15*main.s
  start(main,y)
  assert(!move(0,-1,9,329.99))
  const before=jets(o,1)[0]
  start(main,y)
  assert(move(0,-1,9,330))
  const after=jets(o,1)[0]
  assert(after[2]<before[2] && after[5]<before[5])
  assert.equal(o.parts.length,3)
  start(main,y)
  assert(move(0,-1,9,100))
  start()
  assert(!move(0,-1,9,550))
  assert.deepEqual(counts(),{})
})

test('Running pressure sheds the two crowns once and later uproots the site',()=>{
  const {o,world,p,start,pass,counts}=sample()
  start()
  world.draw(p,0)
  const before=world.ground.types.smokerLip.count
  pass(1.649)
  assert.equal(o.parts.length,4)
  pass(1.65)
  assert.deepEqual(o.parts.map(part=>part[0]),['smokerBase','smokerBase'])
  world.draw(p,0)
  assert.equal(world.ground.types.smokerLip.count,before-2)
  pass(3.299)
  assert(!o.hit && !counts().smoker)
  pass(3.3)
  assert(o.hit && !o.parts.length)
  assert.equal(counts().smoker,1)
})

test('The outer edge of a relaunch removes only the crowns and leaves the shorter pipes',()=>{
  const {o,p,world,wave,counts}=sample()
  Object.assign(p,{game:364,v:pace(364,5).v,x:o.x,z:o.z+24})
  const h=o.h
  wave.pushOff(world,p,p,23,1)
  wave.update(world,p,.24,0,false)
  assert(o.h<h && o.pipes.every(pipe=>pipe.pieces.length===1))
  assert(!o.hit && !counts().smoker)
})

test('Relaunch damage arrives with the wave and cleans up on leaving the era',()=>{
  const chips=[]
  for(const reduced of [false,true]){
    const {o,p,world,wave,counts,start}=sample()
    start(o.pipes[0],0,-10)
    Object.assign(p,{game:364,v:pace(364,5).v})
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,reduced)
    assert(!o.hit)
    wave.update(world,p,.23,0,reduced)
    assert(o.hit)
    assert.equal(counts().smoker,1)
    chips.push(wave.chips.filter(c=>c.life).length)
    world.refresh(p,6)
    assert(!wave.fragments.some(c=>c.life))
  }
  assert(chips[1]<chips[0])
})
