import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World, generate } from '../src/world.js'
import { createTally } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { bombCrust, bombHit, drawBomb, splitBomb } from '../src/lava-bomb.js'
import { pace } from '../src/rules.js'

function setup(j=-1) {
  const tally=createTally(()=>{})
  const world=new World(new Scene(),tally.record)
  const p={x:0,y:0,z:j*96,age:5,v:32,game:50,air:0,fall:0,peak:0,shake:0,yaw:0}
  world.refresh(p,5)
  const tile=world.at(p.x,p.z), o=tile.bombs[0], wave=world.pressure
  const step=(dt,moved=0,reduced=false)=>wave.update(world,p,dt,moved,reduced)
  function land(reduced=false) {
    step(.01,1,reduced)
    step(o.duration,0,reduced)
  }
  return {p,world,tile,o,wave,step,land,counts:tally.counts}
}

test('Each lava bomb wedge closes around its luminous interior',()=>{
  const {position,normal,heat}=bombCrust.attributes
  assert.equal(position.count,heat.count)
  assert(heat.array.some(h=>h===0) && heat.array.some(h=>h===1))
  const edges=new Map()
  const vertex=i=>[position.getX(i),position.getY(i),position.getZ(i)].join()
  for(let i=0;i<position.count;i++){
    assert(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99)
    const edge=[vertex(i),vertex(i%3===2?i-2:i+1)].sort().join('|')
    edges.set(edge,(edges.get(edge)??0)+1)
  }
  assert([...edges.values()].every(n=>n===2))
})

test('Only intact smoking vents in era five can erupt, with well-separated landing sites',()=>{
  for(const age of [0,1,2,3,4,6]) assert.equal(generate(0,-1,age).bombs,undefined)
  for(let i=-9;i<=9;i++) for(let j=-9;j<=9;j++){
    const t=generate(i,j,5)
    for(const o of t.bombs??[]){
      assert(o.vent.smoke.length)
      assert(Math.max(Math.abs(o.endX-t.x),Math.abs(o.endZ-t.z))<=41)
      assert(t.bombs.every(b=>b===o||Math.hypot(b.endX-o.endX,b.endZ-o.endZ)>=6))
      assert(t.vents.every(v=>Math.hypot(v.x-o.endX,v.z-o.endZ)>=v.w*.68+4))
    }
  }
  const {o,step}=setup()
  step(.1)
  assert.equal(o.u,undefined)
  o.vent.lost=1
  step(.1,2)
  assert.equal(o.u,undefined)
  drawBomb({put:()=>assert.fail('dormant bomb rendered')},o)
})

test('Ballistic ascent, overhead clearance, pause, touchdown and reduced spin',()=>{
  const full=setup(),low=setup()
  for(const [reduced,{o,step,world,p}] of [[false,full],[true,low]]){
    step(.25,1,reduced)
    assert(o.y>o.top && o.pitch<0)
    const u=o.u
    step(0,2,reduced)
    assert.equal(o.u,u)
    const point={x:o.x,z:o.z+5,y:0}
    assert.equal(bombHit(o,point,0,-1,10),null)
    point.y=o.y-.83
    assert(bombHit(o,point,0,-1,10)>0)
    world.draw(p,.25,0,0,reduced)
    assert(world.traffic.types.bombCrust.count>=3)
    step(o.duration,0,reduced)
    assert.equal(o.u,1)
    assert.equal(o.x,o.endX)
    assert(o.shadow && !o.hit)
    assert(Math.abs(o.y-world.height(o.x,o.z)-o.size*.34)<1e-6)
  }
  assert.equal(low.o.z,full.o.z)
  assert(low.o.roll<full.o.roll)
})

test('A landed spindle blocks below 360 km/h, separates once into the three original shells at 360',()=>{
  const {p,world,wave,o,land,counts}=setup()
  land()
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,false)
  Object.assign(p,{x:o.x,z:o.z+4})
  assert.equal(move(0,-1,5,359.99),false)
  assert(!o.hit && p.blocked)
  assert.equal(move(0,-1,.5,360),true)
  assert(o.hit)
  const pieces=wave.blocks.filter(b=>b.type==='bombCrust')
  assert.equal(pieces.length,3)
  assert.equal(new Set(pieces.map(b=>b.roll)).size,3)
  assert.equal(splitBomb(wave,world,o,1,0,false),false)
  assert.deepEqual(counts(),{lavaBomb:1})
  world.refresh(p,6)
  assert(!world.at(p.x,p.z).bombs && wave.fragments.every(c=>!c.life))
})

test('Near passes, high passes and a radial relaunch use the current pose',()=>{
  for(const launch of [true,false]){
    const {p,o,world,wave,land,step,counts}=setup()
    land()
    Object.assign(p,{x:o.x+3,z:o.z+5,y:17,game:launch?364:gameAtMach(1.65)})
    p.v=pace(p.game,5).v
    step(.01,1)
    assert(!o.hit)
    p.y=0
    if(launch)wave.pushOff(world,p,p,24,1)
    else {
      p.game=gameAtMach(1.649)
      p.v=pace(p.game,5).v
      step(.01,1)
      assert(!o.hit)
      p.game=gameAtMach(1.65)
      p.v=pace(p.game,5).v
    }
    step(.24,launch?0:1)
    assert(o.hit)
    assert.equal(counts().lavaBomb,1)
  }
})

test('Splashdown clears the target without awarding a destruction',()=>{
  const {wave,o,land,p,counts,step}=setup(-9)
  land()
  assert(o.hit && !o.shadow)
  assert(wave.splashes.some(s=>s.x===o.x && s.z===o.z))
  assert.equal(bombHit(o,{...p,x:o.x,z:o.z+3},0,-1,5),null)
  const n=wave.splashes.length
  step(.1,0)
  assert.equal(wave.splashes.length,n)
  assert.deepEqual(counts(),{})
})
