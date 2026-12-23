import { brushCycads, partRafts, shedFronds } from '../src/primeval.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { directKmh } from '../src/impact-speed.js'
import { pace } from '../src/rules.js'
import { drawDamage } from '../src/pressure.js'
import { contact } from '../src/contact.js'

function plot(species, soft = species==='raft', variety) {
  const world = new World(new Scene()), z = species==='raft' ? -14688 : 0
  world.refresh({x:0,z},4)
  const tile = world.at(0,z), wave = world.pressure
  const o = tile.vegetation.find(a=>a.species===species && !!a.soft===soft && (!variety || a.variety===variety)
    && Math.abs(a.x)<40 && Math.abs(a.z-z)<40)
  assert.ok(o,species)
  world.tiles = new Map([['0,'+tile.j,tile]])
  tile.vegetation = [o]
  tile.movers = []
  tile.flock = []
  tile.swimmers = []
  const p = {age:4,x:o.x-5,z:o.z+6,y:o.y||0,air:0,yaw:0}
  const events = []
  function pass(game,reduced=false) {
    Object.assign(p,{game,v:pace(game,4).v})
    wave.update(world,p,1/60,p.v/60,reduced,kind=>events.push(kind))
  }
  return {world,wave,tile,o,p,pass,events}
}

function remains(o) {
  const parts = []
  drawDamage({put:type=>parts.push(type)},o,false)
  return parts
}

test('Dinosaur forests layer emergent conifers, tree ferns and cycads above passable growth',()=>{
  const world = new World(new Scene())
  for (const z of [0,-576]) {
    world.refresh({x:0,z},4)
    const {objects,vegetation} = world.at(0,z)
    const tree = kind=>objects.find(o=>o.species===kind)
    const giant = tree('araucaria'), fern = tree('fern'), shrub = tree('cycad')
    assert.ok(giant.h>18 && giant.h>fern.h && fern.h>shrub.h)
    assert.ok(giant.parts.filter(a=>a[0]==='whorl').length>=5)
    assert.ok(fern.parts.some(a=>a[0]==='fiddlehead'))
    assert.ok(shrub.parts.some(a=>a[0]==='cycad'))
    assert.ok(vegetation.some(o=>o.soft))
    assert.ok(objects.every(o=>!o.soft))
  }
  world.refresh({x:0,z:0},0)
  assert.ok(!world.at(0,0).vegetation)
})

test('Giant fans retain their crown size at distance and shed leaves from the same stem',()=>{
  const world=new World(new Scene())
  const p={x:0,z:33,y:0,yaw:0,age:4}
  world.refresh(p,4)
  const tile=world.at(0,0)
  const fern=tile.objects.find(o=>o.species==='fern' && o.h>15)
  const cycad=tile.objects.find(o=>o.species==='cycad' && o.h>7)
  assert.ok(fern.parts.some(a=>a[0]==='fiddlehead' && a[5]>5))
  assert.ok(cycad.parts.some(a=>a[0]==='bracts'))
  assert.ok(tile.growth.some(o=>o.soft && o.parts.some(a=>a[0]==='fiddlehead')))
  world.draw(p,0)
  const wave=world.pressure
  for (const [plant,leaf,radius] of [[fern,'frond',10],[cycad,'quill',7]]) {
    const [,x,y,z,w]=plant.distant
    assert.equal(plant.distant[0],'fanTop')
    assert.ok(w>=radius && plant.w<w/2)
    const stem=plant.parts[0]
    assert.ok(Math.abs(y-stem[2]-stem[5]/2)<1e-6)
    const blades=plant.parts.filter(a=>a[0]===leaf)
    assert.ok(blades.length>=6 && blades.every(a=>a[1]===x && a[2]===y && a[3]===z))
    const start=wave.blockIndex
    shedFronds(wave,plant,1,0,0,-1,80,null,false)
    assert.equal(wave.blockIndex,start+3)
    assert.ok(wave.blocks.slice(start,start+3).every(a=>a.type===leaf && a.flutter))
    assert.ok(plant.parts.includes(stem))
    assert.equal(plant.parts.filter(a=>a[0]===leaf).length,blades.length-3)
  }
  assert.ok(world.ground.types.fanTop.count>0)
})

test('Sonic wind strips fronds once from the leaning crown before breaking the trunk',()=>{
  const {o,wave,world,pass,events} = plot('fern')
  const initial = o.parts.length
  pass(124)
  assert.ok(!o.pruned)
  world.treeWind.active.set(o,{x:.15,z:0})
  pass(125)
  assert.equal(o.parts.length,initial-3)
  assert.equal(wave.blockIndex,3)
  assert.ok(wave.blocks.slice(0,3).every(a=>a.type==='frond' && a.x>o.x && a.flutter))
  pass(130)
  assert.ok(!o.hit)
  assert.equal(wave.blockIndex,3)
  pass(210)
  pass(260)
  assert.equal(wave.blockIndex,3)
  assert.deepEqual(events,['tree'])
  assert.ok(remains(o).includes('bole'))
})

test('Short cycads give way first and giant conifers pivot more slowly at the stump',()=>{
  const shrub = plot('cycad',false,'cycad'), fern = plot('fern'), giant = plot('araucaria')
  for (const plant of [shrub,fern,giant]) plant.pass(185)
  assert.ok(shrub.o.hit && !giant.o.hit)
  fern.pass(210)
  giant.pass(210)
  assert.ok(fern.o.hit && !giant.o.hit)
  giant.pass(260)
  assert.ok(giant.o.hit)
  const body = giant.wave.bodies[0]
  assert.ok(body.spin<fern.wave.bodies[0].spin && body.pivotHeight<2)
  assert.ok(giant.wave.blocks[0].type==='whorl' && !giant.wave.blocks[0].flutter)
})

test('Mature bennettites resist both contact and gusts that uproot shorter cycads',()=>{
  const small=plot('cycad',false,'cycad'), tall=plot('cycad',false,'bennettite')
  assert.equal(directKmh(small.o),100)
  assert.equal(directKmh(tall.o),180)
  for(const plant of [small,tall]) plant.pass(180)
  assert(small.o.hit && tall.o.pruned && !tall.o.hit)
  tall.pass(210)
  assert(tall.o.hit)
})

test('Passable cycads sound once on uprooting, never on leaf loss or as a ground impact',()=>{
  for (const reduced of [false,true]) {
    const {o,tile,pass,wave,events} = plot('cycad',true)
    assert.ok(!tile.objects.includes(o))
    pass(125,reduced)
    assert.ok(o.pruned && !o.hit)
    assert.deepEqual(events,[])
    pass(210,reduced)
    pass(260,reduced)
    assert.ok(o.hit)
    assert.deepEqual(events,['shrub'])
    assert.equal(wave.impacts.mesh.geometry.instanceCount,0)
  }
})

test('Floating leaves lift off inland water without collision, timber or roots',()=>{
  const {o,tile,pass,wave,events} = plot('raft')
  assert.ok(!tile.objects.includes(o))
  pass(125)
  assert.equal(wave.blockIndex,4)
  assert.ok(wave.blocks.slice(0,4).every(a=>a.type==='bladeLeaf' && a.vy>0))
  pass(210)
  assert.ok(o.hit)
  assert.equal(wave.bodyIndex,0)
  assert.deepEqual(remains(o),[])
  assert.deepEqual(events,[])
})

test('Blocked and high passes spare the canopy, a direct strike uses the same break and pauses cleanly',()=>{
  const {world,o,p,wave,pass} = plot('fern')
  p.blocked = true
  pass(260)
  p.blocked = false
  p.air = o.h+5
  pass(260)
  assert.ok(!o.pruned && !o.hit)
  p.air = 0
  contact(world,o,p,0,-1,'z',.4,true,false)
  assert.ok(o.hit && o.pruned)
  const life = wave.blocks[0].life
  wave.update(world,p,0,0,false)
  assert.equal(wave.blocks[0].life,life)
  assert.equal(wave.bodies[0].age,0)
  world.refresh(p,5)
  assert.ok(wave.bodies.every(a=>!a.o) && wave.fragments.every(a=>!a.life))
})

test('Reduced motion keeps the same break with less foliage and lower launch speeds',()=>{
  const full = plot('fern'), reduced = plot('fern')
  full.pass(210)
  reduced.pass(210,true)
  assert.ok(full.o.hit && reduced.o.hit)
  assert.equal(reduced.wave.blockIndex,1)
  assert.ok(reduced.wave.chipIndex<full.wave.chipIndex)
  assert.ok(reduced.wave.bodies[0].spin<full.wave.bodies[0].spin)
})

test('Brushing a short cycad strips fronds before a direct root strike, without replaying them',()=>{
  const {o,world,tile,p,wave}=plot('cycad',true)
  Object.assign(p,{x:o.x-o.w*.5-.4,z:o.z+.3,v:20})
  assert.equal(brushCycads(world,tile,p,0,-1,.6,false),0)
  assert(o.pruned&&!o.hit)
  const n=wave.blockIndex
  assert.equal(n,3)
  p.x=o.x
  assert.equal(brushCycads(world,tile,p,0,-1,.6,false),1)
  assert.equal(brushCycads(world,tile,p,0,-1,.6,false),0)
  assert(o.hit && wave.bodies.some(b=>b.o===o))
  assert.equal(n,wave.blockIndex)
})

test('Running through floating leaves parts the remaining blades and leaves a single splash',()=>{
 const {world,o,p,tile,wave,pass}=plot('raft')
 pass(125)
 const n=o.parts.length
 tile.growth=[o]
 const splashes=wave.splashes.length
 Object.assign(p,{x:o.x,z:o.z+.5,air:2,y:2})
 partRafts(world,tile,p,0,-1,.75,false)
 assert(!o.hit)
 p.air=p.y=0
 for(let i=0;i<2;i++)partRafts(world,tile,p,0,-1,.75,false)
 assert(o.hit && wave.blockIndex===4+n)
 assert.equal(wave.splashes.length,splashes+1)
 assert(wave.blocks.slice(4,4+n).every(b=>b.type==='bladeLeaf' && b.flutter))
})
