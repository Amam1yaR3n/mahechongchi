import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3, Matrix4 } from 'three'
import { World, generate } from '../src/world.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { directKmh } from '../src/impact-speed.js'
import { pace } from '../src/rules.js'
import { gateContact, gateDistance, strikeGate } from '../src/paifang.js'
import { hall, plaque, left, right, whole, gateParts, gateGeometry,
  drawPaifang, drawPaifangEffects } from '../src/paifang-model.js'

function setup(){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:2,x:0,y:0,z:0,yaw:0,v:25,game:36,peak:0,air:0,fall:0,shake:0}
  world.refresh(p,2)
  const o=world.at(0,0).paifang,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,false)
  function run(x,kmh,y=0,side=1){
    Object.assign(p,{x,z:o.z+4*side,y,blocked:false,air:y,fall:0})
    return move(0,-side,8,kmh)
  }
  function pass(mach,x,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,2).v,x,z:o.z+9,y,air:y,yaw:0})
    wave.update(world,p,1/60,1,false)
  }
  return {world,o,p,wave,run,pass,counts:tally.counts}
}
function pose(o,t){
  const parts=[]
  const b={opacity:.73,transform:null,put(type,x,y,z){
    if(type==='sandShadow')return
    assert(this.transform.elements.every(Number.isFinite))
    const m=this.transform.clone().multiply(new Matrix4().makeTranslation(x,y,z))
    parts.push({type,m})
  }}
  drawPaifang(b,o)
  assert.equal(b.transform,null)
  if(o.bursts)drawPaifangEffects(b,o,t)
  assert.equal(b.transform,null)
  assert.equal(b.opacity,.73)
  return parts
}

test('Paifang fit across ancient streets opposite the horse course, away from stalls and cross traffic',()=>{
  const faces=new Set()
  let n=0,horse=0
  for(let i=-13;i<=13;i++)for(let j=-13;j<=13;j++){
    const t=generate(i,j,2),o=t.paifang
    assert.equal(t.objects.filter(a=>a.type==='paifang').length,o?1:0)
    if(!o)continue
    assert.equal(t.kind,'city')
    assert.equal(destructionKind(o),'paifang')
    assert.equal(directKmh(o),660)
    assert(o.w<20&&o.x===t.x&&Math.abs(o.z-t.z)-o.d/2>20)
    for(const a of t.objects)if(a!==o)
      assert(Math.abs(o.x-a.x)>(o.w+a.w)/2||Math.abs(o.z-a.z)>(o.d+a.d)/2)
    if(t.horse){
      assert.equal(t.horse.arm,o.front)
      horse++
    }
    const hit=gateContact(o,{x:o.x-8.24*o.front,z:o.z+4*o.front,y:0},0,-8*o.front)
    assert.equal(hit.group,left)
    faces.add(o.front)
    n++
  }
  assert(n>40&&horse&&faces.size===2)
  for(const age of [0,1,3,4,5,6])assert(!generate(0,0,age).paifang)
})

test('All four plinths, three swept roofs and both inscriptions have finite faces inside the gate bounds',()=>{
  const o=generate(0,0,2).paifang
  for(const [name,g] of Object.entries(gateGeometry)){
    const {position,pelt,normal}=g.attributes
    assert.equal(position.count,pelt.count)
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3)
      assert(new Triangle(...[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))).getArea()>1e-8,name)
  }
  for(const p of gateParts){
    assert(p.x0>=-o.w/2&&p.x1<=o.w/2)
    assert(p.y0>=0&&p.y1<=o.h)
    assert(p.z0>=-o.d/2&&p.z1<=o.d/2)
  }
  assert.equal(gateParts.filter(p=>p.type.endsWith('Roof')).length,3)
  assert.equal(gateParts.filter(p=>p.type==='gateFoot').length,4)
  assert.equal(gateParts.filter(p=>p.group===plaque).length,2)
})

test('All openings allow travel both ways. Raised corners and the different lintel heights follow the mesh',()=>{
  const {o,run}=setup()
  for(const x of [-5.78,0,5.78])for(const side of [-1,1])assert(run(x,5,0,side))
  assert(run(0,5,4.5))
  assert(run(5.78,5,2.68))
  assert(!run(5.78,5,2.81))
  assert(run(9.18,5,4.21))
  assert(!run(9.18,5,4.72))
  assert(run(0,5,10.5))
  assert(!gateContact(o,{x:-3.32,z:o.z,y:0},0,5))
  assert.equal(o.stripped,0)
})

test('At 135 km/h the two tablets detach, and the same step stops at the beam behind them',()=>{
  for(const side of [-1,1]){
    const {o,run,p,counts}=setup()
    assert(!run(0,134.999,5.26,side)&&!o.stripped)
    const first=p.z
    assert(!run(0,135,5.26,side)&&o.stripped===plaque)
    assert((first-p.z)*side>.2)
    assert(!counts().paifang)
    assert(run(0,5))
    assert(!run(0,659.999,5.26,side))
    assert(run(0,660,5.26,side)&&o.hit)
    assert.equal(counts().paifang,1)
  }
})

test('An outer post releases only its wing. The main posts take the surviving structure down once',()=>{
  const {o,run,world,wave,counts}=setup()
  assert(!run(-8.24,359.999))
  assert(run(-8.24,360)&&o.stripped===left)
  assert(run(-8.24,5)&&run(0,5)&&run(5.78,5))
  assert(!run(8.24,5)&&!run(-3.32,659.999))
  assert(!counts().paifang)
  const wing=pose(o,.48).find(a=>a.type==='gateLowRoof'&&a.m.elements[12]<0)
  wave.time=.48
  assert(run(3.32,660)&&o.hit&&o.stripped===whole)
  const now=pose(o,wave.time)
  assert.deepEqual(now.find(a=>a.type==='gateLowRoof'&&a.m.elements[12]<0),wing)
  assert.equal(now.length,gateParts.length)
  assert.deepEqual(o.bursts.map(e=>e.mask),[left,whole&~left])
  assert(!strikeGate(world,o,hall,0,1,false))
  assert(run(8.24,5)&&run(3.32,5))
  assert.equal(counts().paifang,1)
  assert(!pose(o,3.22).length)
})

test('Both tablets peel away from the beam. Reduced motion shortens travel and all pieces stay above the street',()=>{
  const spread=[]
  for(const reduced of [true,false]){
    const {o,world}=setup()
    const original=pose(o,0)
    strikeGate(world,o,hall,0,-1,reduced)
    assert.deepEqual(pose(o,0),original)
    for(const t of [.27,.79,1.26,1.97]){
      const parts=pose(o,t)
      for(const {type,m} of parts){
        const pos=gateGeometry[type].attributes.position
        for(let i=0;i<pos.count;i++)
          assert(new Vector3().fromBufferAttribute(pos,i).applyMatrix4(m).y>=0,type)
      }
      const z=type=>parts.find(a=>a.type===type).m.elements[14]
      assert(z('gateFront')>o.z&&z('gateBack')<o.z)
      if(t===1.97)spread.push(z('gateFront')-z('gateBack'))
    }
  }
  assert(spread[0]<.65*spread[1])
})

test('A passing wake can loosen the tablets, then one side, then the main gate',()=>{
  const {o,pass,counts}=setup()
  pass(1.099,4)
  pass(4,4,19)
  assert.equal(o.stripped,0)
  pass(1.1,4)
  pass(2.199,4)
  assert.equal(o.stripped,plaque)
  pass(2.2,4)
  pass(3.739,-4)
  assert.equal(o.stripped,plaque|right)
  assert(!counts().paifang)
  pass(3.74,4)
  pass(4,4)
  assert(o.hit&&counts().paifang===1)
})

test('A launch pulse inside the middle opening travels to a plinth, and ignores a missing wing',()=>{
  const {o,p,world,wave,counts}=setup()
  Object.assign(p,{x:0,z:o.z,game:364,v:pace(364,2).v})
  const first=gateDistance(o,p)
  assert(first>2.66&&first<2.68)
  const side={x:8.24,z:o.z+1.1,y:0}
  assert(gateDistance(o,side)<.4)
  strikeGate(world,o,right,0,1,false)
  assert(gateDistance(o,side)>4)
  wave.pushOff(world,p,p,first-.02,1)
  wave.update(world,p,.25,0,false)
  assert(!o.hit&&!counts().paifang)
  wave.pushOff(world,p,p,first+.02,1)
  wave.update(world,p,.25,0,false)
  assert(o.hit&&counts().paifang===1)
})
