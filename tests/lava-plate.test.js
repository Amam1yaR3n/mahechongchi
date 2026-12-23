import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Vector3, Triangle } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally } from '../src/destruction.js'
import { pace } from '../src/rules.js'
import { GRAVITY } from '../src/terrain.js'
import { plateGeometry, plateHeight, plateDistance, breakPlate, drawSlab } from '../src/lava-plate.js'

function sample(reduced=false){
  const p={x:24.37,y:0,z:-971.96,age:6,yaw:0,v:40,game:74,peak:0,fall:0,air:0,shake:0}
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  world.refresh(p,6)
  const o=world.at(p.x,p.z).plate,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  function start(u,v,y=0){
    Object.assign(p,{x:o.x+(u*c+v*sn)*o.s,z:o.z+(v*c-u*sn)*o.s,y,air:y,peak:0,fall:0})
  }
  const step=(ds,kmh)=>move(-sn,-c,ds*o.s,kmh)
  const pieces=()=>wave.blocks.filter(b=>b.life>0 && plateGeometry[b.type])
  return {p,o,wave,world,start,step,pieces,counts:tally.counts}
}

test('Seven closed crust slabs have a cold upper face and a glowing lower lip',()=>{
  assert.equal(Object.keys(plateGeometry).length,7)
  for(const g of Object.values(plateGeometry)){
    const {position,normal,firing}=g.attributes,edges=new Map()
    assert.equal(position.count,firing.count)
    assert(firing.array.every(Number.isFinite))
    let top=0,hot=0
    for(let i=0;i<position.count;i+=3){
      const v=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      assert(new Triangle(...v).getArea()>.0001)
      if(normal.getY(i)>.98 && firing.getX(i)===0)top++
      if(firing.getX(i)>.7 && position.getY(i)<0)hot++
      for(let j=0;j<3;j++){
        const edge=v[j].toArray()+'|'+v[(j+1)%3].toArray()
        edges.set(edge,(edges.get(edge)??0)+1)
      }
    }
    assert(top>=5 && hot)
    for(const [edge,n] of edges){
      assert.equal(n,1)
      assert.equal(edges.get(edge.split('|').reverse().join('|')),1)
    }
  }
})

test('Crust fits open primordial ground and supports each rotated face at its rendered height',()=>{
  assert.deepEqual(generate(0,-10,6).plate.parts,generate(0,-10,6).plate.parts)
  for(let age=0;age<6;age++)assert(!generate(0,-10,age).plate)
  let n=0
  for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++){
    const t=generate(i,j,6),o=t.plate
    if(!o)continue
    n++
    assert(!t.fountain && t.objects.includes(o))
    assert(!t.columns.some(a=>Math.hypot(a.x-o.x,a.z-o.z)<.6*a.w+10*o.s))
    assert(!t.objects.some(a=>a!==o && Math.hypot(a.x-o.x,a.z-o.z)<.75*a.w+9*o.s))
    for(const [name,x,y,z,s] of o.parts){
      const {position,normal}=plateGeometry[name].attributes
      for(let k=0;k<position.count;k+=3){
        if(normal.getY(k)<.98 || Math.hypot(position.getX(k),position.getZ(k))>1e-5)continue
        assert(Math.abs(plateHeight(o,x,z,o.y)-y-s*position.getY(k))<1e-6)
      }
    }
  }
  assert(n>25)
})

test('Running over the seam stays supported, dropping off the outer edge follows gravity',()=>{
  const {world,o,p,start,step}=sample()
  start(0,7)
  for(let i=0;i<70;i++){
    assert(step(.1,274))
    const support=world.height(p.x,p.z)
    assert(Math.abs(p.y-p.air-support)<1e-6)
    if(i>=34)assert(support>.35)
  }
  assert(p.y>.75 && !p.air && o.parts.length===7)
  for(let i=0;i<56;i++)assert(step(.1,274))
  assert(p.y>0 && p.air>0 && p.fall>0)
  assert.equal(world.height(p.x,p.z),0)
})

test('A swept edge strike releases only two slabs, leaving the other five walkable',()=>{
  const {o,wave,world,p,start,step,counts,pieces}=sample()
  const original=o.parts.slice()
  start(4.75,8)
  assert(step(16,275))
  assert.equal(o.parts.length,5)
  assert.equal(pieces().length,2)
  assert(!o.hit && !counts().lavaPlate)
  for(const part of original){
    const [,x,,z]=part
    assert.equal(world.height(x,z)>o.y,o.parts.includes(part))
    assert.equal(plateDistance(o,{x,z,y:o.y})>0,!o.parts.includes(part))
  }
  start(4.75,8)
  assert(step(16,660))
  assert(!o.hit)
  start(0,8,6)
  assert(step(16,660))
  assert(!o.hit)
  start(0,8)
  assert(step(16,660))
  assert(o.hit && counts().lavaPlate===1 && !o.parts.length)
  assert(!breakPlate(wave,o,0,-1,false,true))
  assert.equal(counts().lavaPlate,1)
  assert(!p.blocked)
})

test('Even at 659.99 km/h the slabs outside the path stay in place',()=>{
  const {o,start,step,counts}=sample()
  start(4.75,8)
  assert(step(16,659.99))
  assert.equal(o.parts.length,5)
  assert(!o.hit&&!counts().lavaPlate)
})

test('A full strike separates the original pieces in sequence and corners hit before their centres',()=>{
  const amounts=[]
  for(const reduced of [false,true]){
    const {o,wave,world,p,start,step,pieces,counts}=sample(reduced)
    start(0,8)
    assert(step(16,660))
    assert(o.hit && counts().lavaPlate===1)
    const slabs=pieces()
    assert.equal(slabs.length,7)
    assert.equal(new Set(slabs.map(b=>b.delay)).size,7)
    amounts.push(wave.chips.filter(b=>b.life>0 && b.type==='meltBead').length)
    for(const b of slabs){
      assert.equal(b.gravity,GRAVITY)
      drawSlab({put(type){
        assert.equal(b.type,type)
        assert(Math.abs(this.transform.determinant()-1)<1e-6)
        assert.deepEqual(this.transform.elements.slice(12,15),[b.x,b.y,b.z])
      }},b)
    }
    for(let i=0;i<12;i++)wave.update(world,p,1/120,0,reduced)
    assert(slabs.some(b=>b.spin>0 && b.y>.5))
    for(let i=0;i<120;i++)wave.update(world,p,1/120,0,reduced)
    assert(!pieces().length)
    assert(slabs.some(b=>b.y>o.y+.5))
  }
  assert(amounts[1]<amounts[0])
})

test('Passing pressure strips the windward side at Mach 1.65 and clears the rest at 3.3',()=>{
  const {o,p,wave,world,counts}=sample()
  p.x=o.x-6
  p.z=o.z+12
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,6).v})
    wave.update(world,p,1/60,1,false)
  }
  pass(1.649)
  assert.equal(o.parts.length,7)
  pass(1.65)
  assert(o.parts.length && o.parts.length<7 && o.parts.every(a=>a[1]>o.x))
  pass(3.299)
  assert(!counts().lavaPlate)
  pass(3.3)
  assert(o.hit && counts().lavaPlate===1)
})

test('Pushing off a plate removes support even if the runner is still over it',()=>{
  const {p,o,wave,world,counts}=sample()
  Object.assign(p,{x:o.x,z:o.z,y:world.height(o.x,o.z),game:364,v:pace(364,6).v})
  assert(p.y>.75)
  wave.pushOff(world,p,p,23,1)
  wave.update(world,p,.01,0,false)
  assert(o.hit && counts().lavaPlate===1)
  assert.equal(p.air,p.y)
  assert.equal(world.height(p.x,p.z),0)
  world.refresh(p,5)
  assert(!wave.fragments.some(b=>plateGeometry[b.type] && b.life>0))
})
