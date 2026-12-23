import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally } from '../src/destruction.js'
import { breakDome, domeDistance, domeGeometry, domeHit } from '../src/lava-dome.js'
import { shoreDistance } from '../src/terrain.js'
import { pace } from '../src/rules.js'

function sample(reduced=false){
  const p={x:0,y:0,z:-296,age:5,yaw:0,v:42,game:80,peak:0,fall:0,air:0,shake:0}
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  world.refresh(p,5)
  const o=world.at(p.x,p.z).dome,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  function start(x=0,z=13,y=0){
    Object.assign(p,{x:o.x+x,z:o.z+z,y,air:y,blocked:false})
  }
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,5).v})
    wave.update(world,p,1/60,1,reduced)
  }
  return {p,o,wave,world,start,move,pass,counts:tally.counts}
}

test('Every detached slab, the plug and the ejected cap have closed, nondegenerate facets',()=>{
  for(const [name,g] of Object.entries(domeGeometry)){
    if(name==='domeIntact')continue
    const {position,magma}=g.attributes,edges=new Map()
    assert.equal(position.count,magma.count)
    assert(magma.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3){
      const points=[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))
      assert(new Triangle(...points).getArea()>.00001,name)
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

test('The intact mesh and independent pieces share the same vertices, seams and outward normals',()=>{
  const o=generate(0,-3,5).dome,full=domeGeometry.domeIntact.attributes
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  let offset=0
  for(const [type,x,y,z,s] of o.parts){
    const part=domeGeometry[type].attributes
    const origin=new Vector3((x-o.x)*c-(z-o.z)*sn,y-o.y,(x-o.x)*sn+(z-o.z)*c).divideScalar(s)
    for(let j=0;j<part.position.count;j++,offset++){
      const v=new Vector3().fromBufferAttribute(part.position,j).add(origin)
      assert(v.distanceTo(new Vector3().fromBufferAttribute(full.position,offset))<.00001)
      for(const name of ['normal','magma'])for(let k=0;k<part[name].itemSize;k++)
        assert.equal(part[name].getComponent(j,k),full[name].getComponent(offset,k))
    }
  }
  assert.equal(offset,full.position.count)
})

test('Ancient ash fields gain low domes without obstructing arches, cones, bomb landings or shoreline',()=>{
  const site=generate(0,-3,5).dome
  assert.deepEqual(generate(0,-3,5).dome.parts,site.parts)
  for(const age of [0,1,2,3,4,6])assert(!generate(0,-3,age).dome)
  let n=0,alone=0
  const check=tile=>{
    const o=tile.dome
    if(!o)return
    n++
    if(!tile.vents.length)alone++
    assert(tile.objects.includes(o) && !tile.arch && tile.kind!=='sea')
    assert(tile.vents.every(v=>Math.hypot(v.x-o.x,v.z-o.z)>=.68*v.w+11*o.s+5))
    assert(!tile.bombs?.some(b=>Math.hypot(b.endX-o.x,b.endZ-o.z)<11*o.s+4))
    assert(!tile.giants?.some(g=>Math.hypot(g.x-o.x,g.z-o.z)<g.radius+11*o.s+4))
    const c=Math.cos(o.yaw),sn=Math.sin(o.yaw),v=domeGeometry.domeIntact.attributes.position
    for(let i=0;i<v.count;i++){
      const x=o.x+o.s*(c*v.getX(i)+sn*v.getZ(i)),z=o.z+o.s*(c*v.getZ(i)-sn*v.getX(i))
      assert(shoreDistance(tile.grid,x,z)<0)
    }
  }
  check(generate(-37,35,5))
  for(let i=-16;i<=16;i++)for(let j=-16;j<=16;j++)check(generate(i,j,5))
  assert(n>40 && alone>0 && alone<n)
})

test('A graze removes just the struck plates and opens a passage without awarding a destruction',()=>{
  const {p,o,start,move,world,counts}=sample()
  start(-9)
  assert(!move(0,-1,26,549.99))
  assert.equal(o.parts.length,12)
  start(-9)
  world.draw(p,0)
  const before=world.ground.types.domeIntact.count
  assert(move(0,-1,26,550))
  assert(o.parts.length===10 && world.dirty && !o.hit)
  start(-9)
  assert.equal(domeHit(o,p,0,-1,26),null)
  assert(move(0,-1,26,30))
  world.draw(p,0)
  assert.equal(world.ground.types.domeIntact.count,before-1)
  assert(world.ground.types.domeCore.count>0)
  assert.deepEqual(counts(),{})
})

test('After the outer crust gives way the core still blocks the runner until 1100 km/h',()=>{
  const {o,start,move,wave,counts}=sample()
  start()
  assert(!move(0,-1,25,1099.99))
  assert(!o.hit && o.parts.length<12 && o.parts[0][0]==='domeCore')
  assert.deepEqual(counts(),{})
  assert(move(0,-1,1,1100))
  assert(!o.parts.length && o.hit)
  assert(!breakDome(wave,o,0,-1,false,true))
  assert.deepEqual(counts(),{lavaDome:1})
  assert.equal(wave.blocks.filter(b=>b.type==='domeLid').length,1)
  assert(!wave.blocks.some(b=>b.type==='domeCore'))
  assert(wave.chips.some(b=>b.type==='cinder'))
})

test('A high pass clears the cooled toe and grazing the upper cap strikes the core directly',()=>{
  const {o,p,start}=sample()
  start(11)
  assert.equal(domeHit(o,p,0,-1,26).part[0],'domeLobeC')
  start(11,13,2)
  assert.equal(domeHit(o,p,0,-1,26),null)
  start(0,13,5.3*o.s)
  assert.equal(domeHit(o,p,0,-1,26).part[0],'domeCore')
  start(0,13,o.h+.1)
  assert.equal(domeHit(o,p,0,-1,26),null)
})

test('The first pressure front only strips the windward side and the stronger wave finishes the core',()=>{
  const {o,start,pass,counts}=sample()
  start(-4,7)
  pass(2.199)
  assert.equal(o.parts.length,12)
  pass(2.2)
  const size=o.parts.length
  assert(size>1 && size<12)
  assert(o.parts.slice(1).every(a=>a[1]-o.x>=-.36*Math.hypot(a[1]-o.x,a[3]-o.z)))
  pass(7.699)
  assert.equal(o.parts.length,size)
  assert(!counts().lavaDome)
  pass(7.7)
  assert(o.hit)
  assert.equal(counts().lavaDome,1)
})

test('A relaunch reaches the edge after a delay, and reduced motion limits spatter while preserving credit',()=>{
  const amounts=[]
  for(const [distance,reduced] of [[31,false],[13,false],[13,true]]){
    const {o,p,world,wave,counts,start}=sample(reduced)
    start(0,distance)
    Object.assign(p,{game:364,v:pace(364,5).v})
    assert(domeDistance(o,p)>2)
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,reduced)
    assert.equal(o.parts.length,12)
    wave.update(world,p,.23,0,reduced)
    if(distance===31){
      assert(!o.hit && o.parts.length<12 && !counts().lavaDome)
      continue
    }
    assert(o.hit && counts().lavaDome===1)
    amounts.push(wave.chips.filter(c=>c.type==='cinder').length)
    for(let i=0;i<90;i++)wave.update(world,p,1/60,0,reduced)
    assert(!wave.blocks.some(b=>domeGeometry[b.type] && b.life>0))
    world.refresh(p,6)
    assert(!wave.fragments.some(b=>b.life))
  }
  assert(amounts[1]<amounts[0])
})
