import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally } from '../src/destruction.js'
import { pace, biome } from '../src/rules.js'
import { elevation, terrainFaces, GRAVITY } from '../src/terrain.js'
import { rimGeometry, rimDistance, rimHit, breakRim } from '../src/crater-rim.js'

function sample(reduced=false){
  const p={x:90,y:0,z:12,age:6,yaw:0,v:40,game:68,peak:0,fall:0,air:0,shake:0}
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  world.refresh(p,6)
  const o=world.at(p.x,p.z).crater,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  function cross(kmh,y=0){
    Object.assign(p,{x:o.x-17*c*o.s,z:o.z+17*sn*o.s,y,air:y,peak:0,fall:0,blocked:false})
    return move(c,-sn,16*o.s,kmh)
  }
  const pieces=()=>wave.fragments.filter(b=>b.life>0 && rimGeometry[b.type])
  return {o,wave,world,p,move,cross,pieces,counts:tally.counts}
}

test('The nine closed wedges have distinct silhouettes and outward winding',()=>{
  const shapes=Object.values(rimGeometry)
  assert.equal(shapes.length,9)
  for(const g of shapes){
    const {position,strata}=g.attributes,edges=new Set()
    assert.equal(position.count,strata.count)
    for(let i=0;i<position.count;i+=3){
      const v=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      const face=new Triangle(...v)
      assert(face.getArea()>.0001 && face.getNormal(new Vector3()).dot(v[0])>0)
      for(let j=0;j<3;j++)edges.add(v[j].toArray()+'|'+v[(j+1)%3].toArray())
    }
    assert.equal(edges.size,position.count)
    for(const key of edges)assert(edges.has(key.split('|').reverse().join('|')))
  }
})

test('Only the primordial grid is dented, including sites on future ocean tiles',()=>{
  let total=0,sea=0
  for(let i=-15;i<=15;i++)for(let j=-15;j<=15;j++){
    const t=generate(i,j,6),o=t.crater
    if(!o)continue
    total++
    assert(!t.props.some(a=>a[0]==='lava'))
    assert.equal(t.grid,t.land)
    assert.equal(t.land.heights.filter(h=>h<0).length,9)
    assert.equal(elevation(t.originalLand,o.x,o.z),0)
    assert(t.objects.every(v=>v===o || Math.hypot(v.x-o.x,v.z-o.z)>18))
    assert(t.columns.every(v=>Math.hypot(v.x-o.x,v.z-o.z)>18))
    assert(!t.giants?.some(v=>Math.hypot(v.x-o.x,v.z-o.z)<v.radius+19))
    const old=generate(i,j,5,t)
    assert.equal(old.land,t.originalLand)
    if(biome(i,j)==='sea'){
      sea++
      assert(old.grid.heights.every(h=>h===0))
    }
    const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
    for(const sign of [-1,1]){
      const p={x:o.x+18*sn*sign,y:-.2,z:o.z+18*c*sign}
      assert(!rimHit(o,p,-sn*sign,-c*sign,36))
    }
  }
  assert(total>30 && sea>0)
})

test('A runner follows the visible slopes through both notches without striking rock',()=>{
  const {o,p,move,world}=sample()
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  let bottom=0
  terrainFaces(o.tile.grid,(...vs)=>{
    for(const v of vs)bottom=Math.min(bottom,v.y)
  })
  assert.equal(bottom,world.height(o.x,o.z))
  assert(bottom< -2.5)
  Object.assign(p,{x:o.x+16*sn,z:o.z+16*c,v:4})
  for(let i=0;i<128;i++){
    assert(move(-sn,-c,.25,20))
    assert(Math.abs(p.y-world.height(p.x,p.z))<1e-5)
    if(i===63)assert(Math.abs(p.y-bottom)<1e-5)
  }
  assert.equal(o.parts.length,9)
})

test('Swept contact stops on the outer slope, then leaves an open breach at 660 km/h',()=>{
  const {o,p,cross,pieces,counts}=sample()
  assert(cross(1500,o.h+1))
  assert(!cross(659) && p.blocked)
  assert.equal(o.parts.length,9)
  assert(cross(660))
  assert.equal(pieces().length,1)
  assert(cross(25))
  assert(!o.hit && o.parts.length===8 && !counts().craterRim)
})

test('A single gap cannot trigger the entire rim just below 1200 km/h',()=>{
  const {o,cross,counts}=sample()
  assert(cross(1199.99))
  assert.equal(o.parts.length,8)
  assert(!o.hit&&!counts().craterRim)
})

test('Full rupture propagates both ways, falls into real terrain and preserves the bowl',()=>{
  const totals=[]
  for(const reduced of [false,true]){
    const {o,p,wave,world,cross,pieces,counts}=sample(reduced)
    const before=world.height(o.x,o.z),first=o.parts[2]
    assert(cross(1200))
    assert(o.hit && !o.parts.length && counts().craterRim===1)
    assert(!breakRim(wave,o,1,0,reduced,true,first))
    assert.equal(pieces().length,9)
    assert.equal(pieces().filter(b=>b.delay===0).length,1)
    assert(pieces().every(b=>b.spin===0 && b.gravity===GRAVITY))
    wave.update(world,p,.02,0,reduced)
    assert(pieces().some(b=>b.spin) && pieces().some(b=>b.delay && !b.spin))
    world.draw(p,wave.time)
    for(const b of pieces())assert(world.traffic.types[b.type].count)
    let most=0
    for(let i=0;i<105;i++){
      wave.update(world,p,1/60,0,reduced)
      most=Math.max(most,wave.chips.filter(b=>b.life>0 && b.type==='stone').length)
    }
    assert(!pieces().length && most>0)
    assert.equal(world.height(o.x,o.z),before)
    assert.equal(counts().craterRim,1)
    totals.push(most)
  }
  assert(totals[1]<totals[0])
})

test('Passing waves shear the near side at Mach 3.3 and dislodge both banks at 8.8',()=>{
  const {o,wave,world,p,counts}=sample()
  Object.assign(p,{x:o.x-6,z:o.z+16})
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,6).v})
    wave.update(world,p,1/60,1,false)
  }
  pass(3.299)
  assert.equal(o.parts.length,9)
  pass(3.3)
  assert(o.parts.length>0 && o.parts.length<9 && o.parts.every(a=>a[1]>o.x))
  pass(8.799)
  assert(!counts().craterRim)
  pass(8.8)
  assert(o.hit && counts().craterRim===1)
})

test('A launch only releases facets reached by the pulse, even from inside the crater',()=>{
  for(const radius of [5,7,12]){
    const {o,p,wave,world,counts}=sample()
    Object.assign(p,{y:world.height(p.x,p.z),game:364,v:pace(364,6).v})
    const outside=o.parts.filter(part=>rimDistance(o,p,part)>radius)
    if(radius===7)assert(outside.length>0 && outside.length<9)
    wave.pushOff(world,p,p,radius,1)
    wave.update(world,p,.24,0,false)
    assert.deepEqual(o.parts,outside)
    assert.equal(counts().craterRim??0,radius===12?1:0)
  }
})
