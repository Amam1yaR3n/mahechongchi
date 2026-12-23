import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Vector3, Triangle } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally } from '../src/destruction.js'
import { archGeometry, archHit, archDistance } from '../src/lava-arch.js'
import { shoreDistance } from '../src/terrain.js'
import { pace } from '../src/rules.js'

function sample(reduced=false){
  const p={x:-11,z:-170,y:0,age:5,v:51,game:117,air:0,peak:0,fall:0,shake:0}
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  world.refresh(p,5)
  const o=world.at(p.x,p.z).arch,wave=world.pressure
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  function start(u=0,z=9,y=0){
    Object.assign(p,{x:o.x+c*u*o.s+sn*z,z:o.z-sn*u*o.s+c*z,y,yaw:-o.yaw,air:y,blocked:false})
  }
  const run=(kmh,ds=17)=>move(-sn,-c,ds,kmh)
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,5).v})
    wave.update(world,p,1/60,1,reduced)
  }
  return {p,o,wave,world,c,sn,move,start,run,pass,counts:tally.counts}
}

test('Each of the nine fracture pieces is closed and carries a finite molten seam attribute',()=>{
  assert.equal(Object.keys(archGeometry).length,9)
  for(const mesh of Object.values(archGeometry)){
    const {position,vein}=mesh.attributes,edges=new Map()
    assert.equal(position.count,vein.count)
    assert(vein.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3){
      const v=[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))
      assert(new Triangle(...v).getArea()>.001)
      for(let k=0;k<3;k++){
        const edge=v[k].toArray()+'|'+v[(k+1)%3].toArray()
        edges.set(edge,(edges.get(edge)??0)+1)
      }
    }
    for(const [edge,n] of edges){
      assert.equal(n,1)
      assert.equal(edges.get(edge.split('|').reverse().join('|')),1)
    }
  }
})

test('Arch sites are stable, dry and leave both entrances clear across rotated placements',()=>{
  const t=generate(0,-2,5)
  assert.deepEqual(t.arch.parts,generate(0,-2,5).arch.parts)
  for(const age of [0,1,2,3,4,6])assert(!generate(0,-2,age).arch)
  let n=0,turned=0
  for(let i=-16;i<=16;i++)for(let j=-16;j<=16;j++){
    const tile=generate(i,j,5),o=tile.arch
    if(!o)continue
    n++
    if(o.yaw>1)turned++
    const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
    assert(tile.objects.includes(o))
    assert(shoreDistance(tile.grid,o.x,o.z)<=-15*o.s)
    assert(tile.vents.every(v=>Math.hypot(v.x-o.x,v.z-o.z)>=v.w*.68+14*o.s))
    assert(!tile.bombs?.some(b=>Math.hypot(b.endX-o.x,b.endZ-o.z)<15*o.s))
    assert(!tile.giants?.some(g=>Math.hypot(g.x-o.x,g.z-o.z)<g.radius+15*o.s))
    for(const rock of tile.objects){
      if(rock===o)continue
      const u=Math.abs((rock.x-o.x)*c-(rock.z-o.z)*sn)
      const v=Math.abs((rock.x-o.x)*sn+(rock.z-o.z)*c)
      assert(u>=4.6*o.s+.6*rock.w || v>=13*o.s+.6*rock.w)
    }
    for(const dir of [-1,1]){
      const p={x:o.x+dir*sn*9,z:o.z+dir*c*9,y:o.y}
      assert.equal(archHit(o,p,-dir*sn,-dir*c,18),null)
    }
  }
  assert(n>40 && turned>0)
})

test('Open air under, diagonally through and above the span never blocks a run',()=>{
  const {o,start,run,p,counts,move,c,sn}=sample()
  start()
  assert(run(20))
  start(-2,8)
  const a=o.yaw-.21
  assert(move(-Math.sin(a),-Math.cos(a),16,100))
  start(0,8,o.h+1)
  assert.equal(archHit(o,p,-sn,-c,16),null)
  assert.equal(o.parts.length,9)
  assert.deepEqual(counts(),{})
})

test('Breaking the low pier peels the span away from the strike and leaves the other pier solid',()=>{
  const {p,o,start,run,counts,wave,world}=sample()
  start(-8)
  assert(!run(989.99))
  assert(p.blocked && !o.fallen)
  assert(run(990,6))
  assert(o.fallen && !o.hit && world.dirty)
  assert.deepEqual(o.parts.map(a=>a[0]),['archRock7','archRock8'])
  assert.deepEqual(counts(),{lavaArch:1})
  const pieces=wave.blocks.filter(b=>archGeometry[b.type])
  assert.equal(pieces.length,7)
  const foot=pieces.find(b=>b.type==='archRock0'),last=pieces.find(b=>b.type==='archRock6')
  assert.equal(foot.delay,0)
  assert(last.delay>.2)
  const y=foot.y,high=last.y
  wave.update(world,p,1/60,0,false)
  assert(foot.life>0 && foot.y>y)
  assert.equal(last.y,high)
  start(-8)
  assert(run(80))
  start(8)
  assert(!run(700))
  start(8)
  assert(run(990))
  assert(o.hit && !o.parts.length)
  assert.deepEqual(counts(),{lavaArch:1})
})

test('A high strike drops just the span and clears the overhead path',()=>{
  const {o,start,run,counts}=sample()
  start(0,8,6)
  assert(!run(549.99))
  start(0,8,6)
  assert(run(550))
  assert.equal(o.parts.length,4)
  start(0,8,6)
  assert(run(80))
  for(const u of [-8,8]){
    start(u)
    assert(!run(550))
  }
  assert.deepEqual(counts(),{lavaArch:1})
})

test('The moving front first drops the bridge, then sweeps the remaining piers',()=>{
  const {p,o,start,pass,world,counts}=sample()
  start()
  world.draw(p,0)
  const crown=world.ground.types.archRock4.count,feet=world.ground.types.archRock8.count
  pass(3.299)
  assert(!o.fallen)
  pass(3.3)
  assert(o.fallen && !o.hit)
  world.draw(p,0)
  assert.equal(world.ground.types.archRock4.count,crown-1)
  assert.equal(world.ground.types.archRock8.count,feet)
  pass(6.599)
  assert.equal(o.parts.length,4)
  pass(6.6)
  assert(o.hit)
  world.draw(p,0)
  assert.equal(world.ground.types.archRock8.count,feet-1)
  assert.equal(counts().lavaArch,1)
})

test('Relaunch propagates through the empty opening before hitting stone, with weaker damage at its edge',()=>{
  for(const z of [0,25]){
    const {p,o,start,world,wave,counts}=sample()
    start(0,z)
    Object.assign(p,{game:364,v:pace(364,5).v})
    assert(archDistance(o,p)>3)
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,false)
    assert(!o.fallen)
    wave.update(world,p,.23,0,false)
    assert.equal(o.parts.length,z?4:0)
    assert.equal(counts().lavaArch,1)
  }
})

test('Fallen blocks break into lighter debris on landing and leave no fragments after an era change',()=>{
  const amounts=[]
  for(const reduced of [false,true]){
    const {p,o,start,world,wave,run}=sample(reduced)
    start(8)
    assert(run(1200))
    assert.equal(o.parts.length,2)
    let drops=0
    for(let i=0;i<90;i++)wave.update(world,p,1/60,0,reduced,kind=>{if(kind==='rockDrop')drops++})
    assert.equal(drops,7)
    assert(!wave.blocks.some(b=>archGeometry[b.type] && b.life>0))
    amounts.push(wave.chipIndex)
    world.refresh(p,6)
    assert(!wave.fragments.some(b=>b.life))
  }
  assert(amounts[1]<amounts[0])
})
