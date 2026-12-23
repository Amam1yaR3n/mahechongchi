import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { directKmh } from '../src/impact-speed.js'
import { pace } from '../src/rules.js'
import { damageWaterTower, towerContact, towerDistance, pipeX, pipeZ, rim } from '../src/water-tower.js'
import { drawTowerEffects, drawWaterTower, tankGeometry } from '../src/tower-model.js'

function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:1,x:0,y:0,z:0,yaw:0,v:32,game:48,peak:0,air:0,fall:0,shake:0}
  world.refresh(p,1)
  const o=world.at(0,0).waterTower,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  function hit(x,kmh,height=0,length=4.55){
    Object.assign(p,{x:o.x+x,z:o.z+4.5,y:height,air:height,blocked:false})
    return move(0,-1,length,kmh)
  }
  p.x=o.x;p.z=o.z+4.5
  return {o,p,world,wave,hit,counts:tally.counts}
}

test('Industrial water towers leave the traffic lanes, crossing and factory plinth clear on both frontages',()=>{
  let n=0
  const front=new Set()
  for(let i=-16;i<=16;i++)for(let j=-16;j<=16;j++){
    const t=generate(i,j,1),o=t.waterTower
    if(!o)continue
    assert.equal(t.kind,'city')
    assert.equal(destructionKind(o),'waterTower')
    assert.equal(directKmh(o),880)
    assert(t.objects.includes(o))
    assert((t.z-o.z)*o.front-rim>9.5&&Math.abs(t.x-o.x)-rim>24)
    for(const a of t.objects)if(a!==o){
      assert(Math.abs(a.z-o.z)>a.d/2+rim+.18||Math.abs(a.x-o.x)>a.w/2+rim+.18)
    }
    const p={x:o.x+pipeX*o.front,y:0,z:o.z+5*o.front}
    assert.equal(towerContact(o,p,0,-6*o.front).part,'pipe')
    front.add(o.front);n++
  }
  assert(n>60&&front.size===2)
  for(const age of [0,2,3,4,5,6])assert(!generate(0,0,age).waterTower)
})

test('The open centre, space above the roof and round shoulder are passable',()=>{
  const {o,hit}=setup()
  assert(hit(0,5,0,6.89))
  assert(hit(0,5,13.3))
  assert(hit(2.53,5,9))
  assert(!hit(2.32,879,9))
  assert(!o.hit&&!o.broken&&!o.leak)
  assert(hit(0,880,9)&&o.hit&&o.fall.water===1)
})

test('The low valve breaks at 110 and leaves the passage below the hanging pipe open',()=>{
  const {o,world,hit,wave,counts}=setup()
  assert(!hit(pipeX,109.999)&&!o.leak)
  assert(hit(pipeX,110)&&o.leak&&!o.hit&&!o.broken)
  assert(hit(pipeX,5))
  assert.deepEqual(counts(),{})
  assert(!damageWaterTower(world,o,'pipe',0,1,false))
  wave.time=5
  assert(hit(1.61,880)&&o.hit&&Math.abs(o.fall.water-.33)<1e-6)
  assert.deepEqual(counts(),{waterTower:1})
})

test('One support folds at 440, another distinct support brings the tank down once',()=>{
  const {o,hit,world,counts}=setup()
  assert(!hit(1.61,439.999)&&!o.broken)
  assert(hit(1.61,440)&&o.broken===8&&!o.hit)
  assert(!damageWaterTower(world,o,3,1,0,false))
  assert(hit(1.61,12)&&!o.hit&&!counts().waterTower)
  assert(hit(-1.61,440)&&o.hit&&o.fall.missing===8)
  assert(!damageWaterTower(world,o,'tank',0,1,false))
  assert(hit(-1.61,5)&&counts().waterTower===1)
  const run=setup()
  assert(run.hit(1.61,440,0,6.87)&&run.o.hit)
})

test('The Mach 1.1, 2.75 and 5.5 responses survive repeated pressure samples and ignore a high flyover',()=>{
  const {o,p,world,wave,counts}=setup()
  function pass(mach,height=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,1).v,y:height,air:height,yaw:Math.PI/2,z:0})
    wave.update(world,p,1/60,1,false)
  }
  pass(1.099)
  pass(6,26)
  assert(!o.leak&&!o.broken&&!o.hit)
  pass(1.1)
  pass(2.749)
  assert(o.leak&&!o.broken)
  pass(2.75)
  pass(5.499)
  assert(o.broken&&!o.hit&&!counts().waterTower)
  pass(5.5)
  pass(6)
  assert(o.hit&&counts().waterTower===1)
})

test('Restart pulse reaches real material instead of the empty centre of the tower',()=>{
  const {o,p,world,wave,counts}=setup()
  Object.assign(p,{game:364,v:pace(364,1).v,z:o.z})
  assert(towerDistance(o,p)>.5)
  assert.equal(towerDistance(o,{x:o.x+pipeX,z:o.z+pipeZ,y:0}),0)
  wave.pushOff(world,p,p,.48,1)
  wave.update(world,p,.25,0,false)
  assert(!o.hit)
  wave.pushOff(world,p,p,2.5,1)
  for(let i=0;i<16;i++)wave.update(world,p,1/60,0,false)
  assert(o.hit&&counts().waterTower===1)
})

function frame(o,t){
  const parts=[]
  const b={opacity:1,put(name,x,y,z,w,h,d){
    assert([x,y,z,w,h,d,...this.transform.elements].every(Number.isFinite))
    parts.push(name)
  }}
  drawWaterTower(b,o,true)
  drawTowerEffects(b,o,t)
  assert.equal(b.transform,undefined)
  assert.equal(b.opacity,1)
  return parts
}
test('Twelve faceted staves remain identifiable through the fall, then expire with the spray',()=>{
  for(const g of Object.values(tankGeometry)){
    const {normal,position}=g.attributes
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3)
      assert(new Triangle(...[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))).getArea()>1e-7)
  }
  const sprays=[]
  for(const reduced of [false,true]){
    const {o,hit,wave}=setup(reduced)
    assert(frame(o,0).includes('stopValve'))
    hit(pipeX,110)
    assert(frame(o,.96).includes('stone')&&!frame(o,.96).includes('stopValve'))
    assert(!frame(o,5.7).includes('stone'))
    wave.time=6
    hit(1.61,880)
    for(const t of [6,6.73,6.983,7.37,8.26]){
      const a=frame(o,t)
      assert.equal(a.filter(k=>k==='tankStave').length,12)
      assert.equal(a.filter(k=>k==='tankCap').length,1)
    }
    sprays.push(frame(o,7.27).filter(k=>k==='stone').length)
    assert.deepEqual(frame(o,9),[])
  }
  assert(sprays[0]>sprays[1]&&sprays[1]>0)
})
