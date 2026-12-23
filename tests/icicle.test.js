import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Euler, Scene, Triangle, Vector3 } from 'three'
import { generate, World } from '../src/world.js'
import { icicleGeometry, icicleHit, icicleDistance } from '../src/icicle.js'
import { breakPeak, peakHit } from '../src/glacier.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { pace } from '../src/rules.js'
import { directKmh } from '../src/impact-speed.js'
import { elevation, shoreDistance } from '../src/terrain.js'

function local(o,u,v,h=0){
  const s=Math.sin(o.yaw),c=Math.cos(o.yaw)
  return {x:o.x+(c*u+s*v)*o.s,y:o.y+h*o.s,z:o.z+(c*v-s*u)*o.s}
}
function site(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:3,x:-4.22,z:-1070.28,y:0,game:42,v:28,yaw:0,air:0,fall:0,peak:0,shake:0}
  world.refresh(p,3)
  const tile=world.at(p.x,p.z),o=tile.icicles,wave=world.pressure
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw),peak=tile.peaks.find(a=>a.icicles===o)
  const noop=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,noop,noop,noop,reduced)
  function cross(u,v,du,dv,kmh){
    Object.assign(p,local(o,u,v),{blocked:false,air:0})
    const ds=Math.hypot(du,dv)
    return move((du*c+dv*s)/ds,(dv*c-du*s)/ds,ds*o.s,kmh)
  }
  function pass(mach,h=0){
    const game=gameAtMach(mach)
    Object.assign(p,local(o,-9,4,h),{game,yaw:Math.PI/2-o.yaw,v:pace(game,3).v})
    wave.update(world,p,1/60,1,reduced)
  }
  return {world,wave,o,p,peak,c,s,cross,pass,counts:tally.counts}
}
const bodies=wave=>wave.blocks.filter(a=>a.life>0 && icicleGeometry[a.type])

test('The snow lip and fluted roots have finite facets and the exact drawn pose is preserved at release',()=>{
  for(const g of Object.values(icicleGeometry)){
    const {position,normal,deposit}=g.attributes
    assert.equal(position.count,deposit.count)
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3)
      assert(new Triangle().setFromAttributeAndIndices(position,i,i+1,i+2).getArea()>.0001)
  }
  const {world,o,p,wave,cross}=site()
  const blade=o.parts[3]
  world.draw(p,0)
  assert(world.ground.types.icicle.count>=17)
  assert(cross(2.27,4,0,-5,110))
  const [b]=bodies(wave)
  assert.deepEqual([b.type,b.x,b.y,b.z,b.w,b.h,b.d,b.color,b.yaw],blade)
  assert.equal(b.spin,0)
  world.draw(p,0)
  assert.equal(world.traffic.types.icicle.count,1)
  world.refresh(p,4)
  assert(!bodies(wave).length)
  assert(!world.at(p.x,p.z).icicles)
})

test('Every sampled row is anchored to a real cliff, leaves a lane and stays above ground and off river channels',()=>{
  let n=0,sea=0
  for(let i=-12;i<=12;i++)for(let j=-14;j<=14;j++){
    const t=generate(i,j,3),o=t.icicles
    if(!o)continue
    n++
    assert.equal(destructionKind(o),'icicle')
    if(t.kind==='sea')sea++
    else assert(shoreDistance(t.grid,o.x,o.z)<0)
    const peak=t.peaks.find(a=>a.icicles===o),c=Math.cos(o.yaw),s=Math.sin(o.yaw)
    const p=local(o,-4.8,-1.45),span=9.6*o.s
    assert.equal(icicleHit(o,p,c,-s,span),null)
    for(const a of t.peaks)assert.equal(peakHit(a,p,c*span,-s*span),null)
    const d=o.parts[0][6]
    const anchor=peakHit(peak,local(o,0,0,5.43),-s*d,-c*d,0)
    assert(anchor>0 && anchor<1)
    for(const a of o.parts.slice(1))
      assert(a[2]-.74*a[5]>elevation(t.land,a[1],a[3]))
  }
  assert(n>40 && sea>5)
})

test('The lane works both ways, tips block low speeds and a single tooth leaves a real opening',()=>{
  const {o,cross,p,counts}=site()
  assert.equal(directKmh(o),110)
  assert(cross(-6,-1.45,12,0,60))
  assert(cross(6,-1.45,-12,0,60))
  assert(cross(0,4,0,-5,60))
  assert(!cross(2.27,4,0,-5,109) && p.blocked)
  assert.equal(o.parts.length,18)
  assert(cross(2.27,4,0,-5,110))
  assert.equal(o.parts.length,17)
  assert(cross(2.27,4,0,-5,60))
  assert(!cross(-1.97,4,0,-5,60))
  assert.deepEqual(counts(),{})
})

test('A transverse sprint carries the two tips forward and shatters them on the frozen sea before the rest',()=>{
  const {o,wave,world,p,cross,c,s}=site()
  assert(cross(-6,0,12,0,190))
  assert.equal(o.parts.length,16)
  const initial=bodies(wave)
  assert.equal(initial.length,2)
  const before=wave.chipIndex
  for(let i=0;i<6;i++)wave.update(world,p,1/60,0,false)
  const tips=[]
  wave.draw({put(type,x,y,z,w,h,d,color,yaw,pitch,roll){
    if(type==='icicle'){
      const tip=new Vector3(0,-h*.74,0).applyEuler(new Euler(pitch,yaw,roll,'YXZ'))
      tips.push(tip.x*c-tip.z*s)
    }
  }})
  assert(tips.length===2 && tips.every(t=>t>.3))
  for(let i=0;i<30;i++)wave.update(world,p,1/60,0,false)
  assert(!bodies(wave).length)
  assert(wave.chipIndex>before && wave.impacts.cracks.mesh.visible)
  assert(!o.hit)
})

test('Only the upper ledge stops a high pass and its own direct threshold releases the row once',()=>{
  const {o,p,wave,world,s,c,counts}=site()
  const noop=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,noop,noop,noop,false)
  const probe=kmh=>{
    Object.assign(p,local(o,0,4,5.12),{air:5.12*o.s,blocked:false})
    return move(-s,-c,4*o.s,kmh)
  }
  assert(!probe(439))
  assert(!o.hit)
  assert(probe(440))
  assert(o.hit && !o.parts.length)
  assert.equal(bodies(wave).length,18)
  assert(probe(440))
  assert.equal(counts().icicle,1)
})

test('A grazing wave removes only the two long teeth until the lip itself breaks',()=>{
  const {o,pass,counts}=site()
  pass(1.099)
  pass(1.65,14)
  assert.equal(o.parts.length,18)
  pass(1.1)
  pass(1.1)
  assert.equal(o.parts.length,16)
  pass(1.649)
  assert(!o.hit && !counts().icicle)
  pass(1.65)
  pass(1.65)
  assert(o.hit && counts().icicle===1)
})

test('A lost cap cannot leave floating ice. Reduced motion changes the impulse, not the damage',()=>{
  const speeds=[]
  for(const reduced of [false,true]){
    const {o,world,wave,p,peak,counts}=site(reduced)
    for(const stage of [1,2,3]){
      breakPeak(wave,world,peak,stage,p,0,-1,1,reduced)
      assert.equal(o.hit,stage>=2)
    }
    assert.deepEqual(counts(),{icicle:1,iceberg:1})
    const parts=bodies(wave)
    assert.equal(parts.length,18)
    speeds.push(Math.abs(parts[0].vx))
    for(let i=0;i<100;i++)wave.update(world,p,1/60,0,reduced)
    assert.equal(bodies(wave).length,0)
  }
  assert(speeds[0]>speeds[1])
})

test('A planted restart can reach a low tip separately from the higher lip',()=>{
  const {o,wave,world,p,counts}=site()
  const target=o.parts[3]
  Object.assign(p,local(o,2.27,-.17),{game:364,v:pace(364,3).v})
  assert(icicleDistance(target,p)<1 && icicleDistance(o.parts[0],p)>4)
  wave.pushOff(world,p,p,1.3,1)
  wave.update(world,p,.24,0,false)
  assert(!o.parts.includes(target) && !o.hit && !counts().icicle)
  wave.pushOff(world,p,p,12,1)
  wave.update(world,p,.24,0,false)
  assert(o.hit && counts().icicle===1)
})
