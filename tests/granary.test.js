import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Matrix4, Vector3, Triangle } from 'three'
import { World, generate } from '../src/world.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { directKmh } from '../src/impact-speed.js'
import { pace } from '../src/rules.js'
import { storeContact, storeDistance, strikeStore } from '../src/granary.js'
import { hatch, thatch, frame, whole, storeGeometry, storeParts,
  drawGranary, drawGranaryEffects } from '../src/granary-model.js'

function setup(){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:2,x:0,y:0,z:0,yaw:0,v:25,game:36,peak:0,air:0,fall:0,shake:0}
  world.refresh(p,2)
  const o=world.at(0,0).granary,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,false)
  function run(kmh,x=0,y=0,reverse=1){
    Object.assign(p,{x:o.x+x,z:o.z+8*reverse,y,blocked:false,air:y,fall:0})
    return move(0,-reverse,14,kmh)
  }
  function pass(mach,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,2).v,x:o.x+8,z:o.z+14,y,air:y,yaw:0})
    wave.update(world,p,1/60,1,false)
  }
  return {world,o,p,wave,run,move,pass,counts:tally.counts}
}
function pose(o,t){
  const parts=[]
  const b={opacity:.71,transform:null,put(type,x,y,z,w,h,d,color){
    if(type==='sandShadow')return
    assert(this.transform.elements.every(Number.isFinite))
    const m=this.transform.clone().multiply(new Matrix4().makeTranslation(x,y,z))
    parts.push({type,m,w,h,d,color})
  }}
  drawGranary(b,o)
  assert.equal(b.transform,null)
  if(o.bursts)drawGranaryEffects(b,o,t)
  assert.equal(b.transform,null)
  assert.equal(b.opacity,.71)
  return parts
}

test('Every store uses one non-temple corner lot and faces the street without touching neighbouring objects',()=>{
  let n=0
  const seen=new Set()
  for(let i=-20;i<=20;i++)for(let j=-20;j<=20;j++){
    const t=generate(i,j,2),o=t.granary
    assert.equal(t.objects.filter(a=>a.type==='granary').length,o?1:0)
    if(!o)continue
    assert.equal(t.kind,'city')
    assert.equal(destructionKind(o),'granary')
    assert.equal(directKmh(o),550)
    assert.equal(t.objects.filter(a=>a.type==='tower').length,15)
    assert(t.objects.some(a=>a.type==='tower'&&a.landmark))
    assert(Math.abs(o.x-t.x)-o.w/2>16&&(t.z-o.z)*o.front-o.d/2>16)
    for(const a of t.objects)if(a!==o)
      assert(Math.abs(a.x-o.x)>(a.w+o.w)/2||Math.abs(a.z-o.z)>(a.d+o.d)/2)
    const hit=storeContact(o,{x:o.x,y:0,z:o.z+9*o.front},0,-18*o.front)
    assert.equal(hit.group,hatch)
    seen.add([Math.sign(o.x-t.x),o.front].join())
    n++
  }
  assert(n>100&&seen.size===4)
  for(const age of [0,1,3,4,5,6])assert(!generate(0,0,age).granary)
})

test('The packed bin and roof have the same surfaces as the detached courses with no degenerate faces',()=>{
  const {o}=setup()
  for(const [name,g] of Object.entries(storeGeometry)){
    const {position,pelt,normal}=g.attributes
    assert.equal(position.count,pelt.count)
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3){
      const face=new Triangle(...[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k)))
      assert(face.getArea()>1e-8,name)
    }
  }
  for(const [key,mask] of [['storeBody',frame],['storeRoof',thatch]]){
    const packed=storeGeometry[key].attributes.position
    let index=0
    for(const p of storeParts.filter(a=>a.group===mask)){
      const pos=storeGeometry[p.type].attributes.position
      for(let i=0;i<pos.count;i++){
        const v=new Vector3().fromBufferAttribute(pos,i).add(new Vector3(p.x,p.y,p.z))
        assert(Math.abs(v.x)<o.w/2+.0001&&Math.abs(v.z)<o.d/2+.0001)
        assert(v.y>=-.0001&&v.y<=o.h+.0001)
        assert(v.distanceTo(new Vector3().fromBufferAttribute(packed,index++))<.00001)
      }
    }
    assert.equal(index,packed.count)
  }
  assert.equal(storeParts.filter(p=>p.type==='storePost').length,8)
  assert.equal(pose(o,0).length,3)
})

test('Running under the deck clears the eight legs. The locked front slide stops a runner from either side',()=>{
  const {o,p,run,move,counts}=setup()
  for(const dir of [-1,1]){
    Object.assign(p,{x:o.x-6*dir,z:o.z,y:0,blocked:false})
    assert(move(dir,0,12,5))
    assert(!run(134.999,0,0,dir)&&!o.stripped)
  }
  assert(run(135)&&o.stripped===hatch&&!o.hit)
  assert(run(5,0,0,-1)&&run(5))
  assert(!run(5,1.81))
  assert(!run(5,0,1))
  assert(!counts().granary)
})

test('A grazing hit sheds the tied roof without bringing down the walls or unlocking the slide',()=>{
  const {o,p,move,run,counts}=setup()
  const skim=kmh=>{
    Object.assign(p,{x:o.x-7,z:o.z+5.31,y:6.2,air:6.2,blocked:false})
    return move(1,0,14,kmh)
  }
  const old=o.h
  assert(!skim(219.999)&&!o.stripped)
  assert(skim(220)&&o.stripped===thatch)
  assert(o.h<old-3&&!o.hit&&skim(5))
  assert(!run(134))
  assert(run(5,0,7.55))
  assert(!counts().granary)
  const left=pose(o,3).map(p=>p.type)
  assert.deepEqual(left,['storeBody','storeGate'])
})

test('Spilling grain and a flying door keep moving when the supports fail. The lot counts only once',()=>{
  const {o,world,wave,run,counts}=setup()
  assert(run(135))
  const before=pose(o,.841)
  assert(before.filter(p=>p.type==='stone').length>40)
  assert(before.some(p=>p.type==='spiltMillet'))
  wave.time=.841
  assert(!run(549.999,1.81)&&!o.hit)
  assert(run(550,1.81)&&o.hit)
  const after=pose(o,.841)
  for(const type of ['storeGate','stone','spiltMillet'])
    assert.deepEqual(after.filter(p=>p.type===type),before.filter(p=>p.type===type))
  assert.deepEqual(o.bursts.map(e=>e.mask),[hatch,thatch|frame])
  assert.equal(o.stripped,whole)
  assert(!strikeStore(world,o,frame,1,0,false))
  assert(run(5,1.81)&&counts().granary===1)
  assert(!pose(o,4).length)
})

test('Reduced motion limits door travel and the grain spill. Rigid pieces finish above the ground',()=>{
  const spread=[]
  for(const reduced of [true,false]){
    const {o,world}=setup()
    strikeStore(world,o,hatch,0,-1,reduced)
    const spill=pose(o,1.94)
    spread.push([spill.find(p=>p.type==='storeGate').m.elements[12]-o.x,
      spill.filter(p=>p.type==='stone').length])
    strikeStore(world,o,frame,1,0,reduced)
    for(const time of [.31,.62,.94,1.62,2.16]){
      for(const {type,m} of pose(o,time)){
        if(type==='stone'||type==='spiltMillet')continue
        const pos=storeGeometry[type].attributes.position
        for(let i=0;i<pos.count;i++)
          assert(new Vector3().fromBufferAttribute(pos,i).applyMatrix4(m).y>=o.y-.0001,type)
      }
    }
  }
  assert(spread[0][0]<spread[1][0]*.7&&spread[0][1]<spread[1][1])
})

test('Pressure blows the hatch off, then breaks the thatch ties, then topples the building',()=>{
  const {o,pass,counts}=setup()
  pass(1.099)
  pass(4,22)
  assert.equal(o.stripped,0)
  pass(1.1)
  pass(1.649)
  assert.equal(o.stripped,hatch)
  pass(1.65)
  pass(3.299)
  assert.equal(o.stripped,hatch|thatch)
  assert(!counts().granary)
  pass(3.3)
  pass(4)
  assert(o.hit&&counts().granary===1)
})

test('A starting pulse travels through the open space between the legs before reaching timber',()=>{
  const {o,wave,p,world,counts}=setup()
  Object.assign(p,{x:o.x,z:o.z,game:364,v:pace(364,2).v})
  const near=storeDistance(o,p)
  assert(near>2.65&&near<2.71)
  wave.pushOff(world,p,p,near-.01,1)
  wave.update(world,p,.25,0,false)
  assert(!o.hit&&!counts().granary)
  wave.pushOff(world,p,p,near+.01,1)
  wave.update(world,p,.25,0,false)
  assert(o.hit&&counts().granary===1)
})

test('Rewinding a demolished factory lot does not resurrect a whole store or award another hit',()=>{
  const world=new World(new Scene()),p={x:0,y:0,z:0,age:1}
  world.refresh(p,1)
  const {x,z}=generate(0,0,2).granary
  const factory=world.at(x,z).objects.find(a=>a.type==='tower'&&a.x===x&&a.z===z)
  factory.hit=true
  p.age=2
  world.refresh(p,2)
  const o=world.at(x,z).granary
  assert(o.hit&&!pose(o,0).length)
  assert(!strikeStore(world,o,frame,1,0,false))
})
