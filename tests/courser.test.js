import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Vector3, Triangle } from 'three'
import { World, generate } from '../src/world.js'
import { canter, horseLap, horseFoot, horseLeap, advanceHorse, stride } from '../src/courser.js'
import { drawHorse, horseGeometry } from '../src/courser-model.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { pace } from '../src/rules.js'
import { landAnimalDistance, landAnimalHit } from '../src/animal-contact.js'
import { directKmh, landLiftMach } from '../src/impact-speed.js'

const near=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<tol,`${a} vs ${b}`)
function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={x:0,z:0,y:0,age:2,yaw:0,v:41,game:75,air:0,fall:0,peak:0,shake:0}
  world.refresh(p,2)
  const o=world.at(0,0).horse,wave=world.pressure
  const noop=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,noop,noop,noop,reduced)
  function collide(kmh){
    Object.assign(p,{x:o.x-4,z:o.z,yaw:Math.PI/2,blocked:false})
    return move(1,0,7,kmh)
  }
  function pass(mach,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{x:o.x+3,z:o.z+8,game,y,yaw:0,v:pace(game,2).v,air:y})
    wave.update(world,p,1/60,1,reduced)
  }
  function tick(n){
    for(let i=0;i<n;i++){
      world.moveTraffic(p,wave.time)
      wave.update(world,p,1/120,0,reduced)
    }
  }
  return {p,o,wave,world,collide,pass,tick,counts:tally.counts}
}

function pose(o,near=true){
  const feet=[]
  let head
  const b={put(name,x,y,z,w,h,d,c,yaw=0,pitch=0,roll=0){
    assert([x,y,z,w,h,d,yaw,pitch,roll].every(Number.isFinite))
    if(this.transform)assert(this.transform.elements.every(Number.isFinite))
    if(name==='horseHoof')feet.push(new Vector3(x,y,z).applyMatrix4(this.transform))
    if(name==='horseHead')head=this.transform.clone()
  }}
  drawHorse(b,o,near)
  assert.equal(b.transform,null)
  assert.equal(feet.length,4)
  return {feet,head}
}

test('Single horses appear on both arms of ancient streets, with and without a cart',()=>{
  const arms=new Set(),counts=[0,0]
  for(let i=-15;i<=15;i++)for(let j=-15;j<=15;j++){
    const t=generate(i,j,2),o=t.horse
    assert.equal(t.movers.filter(v=>v.type==='horse').length,o?1:0)
    if(!o)continue
    assert(t.kind==='city'&&!t.giants?.length)
    arms.add(o.arm)
    counts[Number(!!t.oxCart)]++
    assert.equal(destructionKind(o),'horse')
    assert.equal(generate(i,j,2).horse.offset,o.offset)
  }
  assert(arms.size===2&&counts.every(n=>n>10))
  for(const a of [0,1,3,4,5,6])assert(!generate(0,0,a).horse)
})

test('The loop stays on the roadway and clear of the crosswalk, trees and transverse carts',()=>{
  const t=generate(0,0,2),o=t.horse
  for(const arm of [-1,1]){
    o.arm=arm
    for(let i=-100;i<=1000;i++){
      const time=(i*.06-o.offset)/o.speed
      canter(o,time)
      const {x,z,yaw}=o
      assert(Math.abs(x)+o.w/2<7 && arm*z-o.d/2>15 && arm*z+o.d/2<45)
      for(const w of t.movers.filter(v=>v.type==='person'))
        assert(Math.hypot(x-w.x,Math.max(0,Math.abs(z-w.origin)-2))>4)
      canter(o,time+.001)
      near(Math.hypot(x-o.x,z-o.z),o.speed*.001)
      assert(Math.abs(o.yaw-yaw)<.002)
      canter(o,time+horseLap/o.speed)
      near(o.x,x)
      near(o.z,z)
      near(o.yaw,yaw+2*Math.PI)
    }
  }
})

test('The outside hind, diagonal pair and leading fore land on three beats without sliding',()=>{
  const o=generate(0,0,2).horse
  for(const cycle of [0,4,6,9,14,17]){
    for(const [k,beat] of [[1,0],[0,.216],[3,.216],[2,.432]]){
      const feet=[]
      for(let i=0;i<=16;i++){
        canter(o,((cycle+beat+.001+i*.0168)*stride-o.offset)/o.speed)
        const foot=pose(o).feet[k]
        near(foot.y,0)
        feet.push(foot)
        near(foot.distanceTo(feet[0]),0)
      }
    }
    canter(o,((cycle+.828)*stride-o.offset)/o.speed)
    assert(pose(o,false).feet.every(v=>v.y>.025))
  }
})

test('Flat faces, full and distant poses remain finite throughout the turns',()=>{
  for(const [name,g] of Object.entries(horseGeometry)){
    const {position,pelt,normal}=g.attributes
    assert.equal(pelt.count,position.count)
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3){
      const v=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      assert(new Triangle(...v).getArea()>1e-9,name+' '+i)
    }
  }
  const o=generate(0,0,2).horse
  for(let i=0;i<160;i++){
    canter(o,i*.093)
    const a=pose(o),b=pose(o,false)
    assert.deepEqual(a.feet,b.feet)
    assert.deepEqual(a.head,b.head)
  }
})

test('Swept body and saddle contact leave room above the rump and to either side',()=>{
  const {o}=setup()
  const hit=(z,y)=>landAnimalHit(o,{x:o.x-3,y,z:o.z+z},1,0,6)
  assert(hit(0,0)>2&&hit(0,0)<3)
  assert(hit(1.37,1.88)>2)
  assert.equal(hit(-.9,2.23),null)
  assert.equal(hit(0,2.88),null)
  assert.equal(hit(2.35,0),null)
  assert(landAnimalDistance(o,{x:o.x,y:0,z:o.z},4)<1)
})

test('Direct contact startles below 420 and sends the horse over the street only once per tally',()=>{
  const {o,p,collide,counts,tick}=setup()
  assert.equal(directKmh(o),420)
  assert(!collide(419)&&p.blocked&&o.alert&&!o.hit)
  assert(!counts().horse)
  assert(collide(420)&&o.flight.direct&&!o.alert)
  assert.equal(counts().horse,1)
  tick(190)
  assert(!o.flight&&!o.hit)
  assert(collide(421)&&o.flight)
  assert.equal(counts().horse,1)
})

test('A street gust raises the head at Mach 1.1 and clears the ground at Mach 1.54',()=>{
  const apex=[]
  for(const reduced of [false,true]){
    const {o,pass,tick,wave,counts}=setup(reduced)
    assert.equal(landLiftMach(o),1.54)
    pass(2.2,13)
    pass(1.099)
    assert(!o.alert&&!o.hit)
    pass(1.1)
    tick(24)
    const raised=pose(o).head.elements[13]
    assert(o.alert&&raised>pose({...o,alert:null}).head.elements[13])
    pass(1.539)
    assert(!o.hit&&!counts().horse)
    pass(1.54)
    assert(o.flight&&!o.flight.direct&&!o.alert)
    let high=0,landed=false,fold=0
    for(let i=0;i<180;i++){
      tick(1)
      high=Math.max(high,o.y)
      if(!o.flight)continue
      fold=Math.max(fold,o.flight.tuck)
      if(o.flight.landed){
        assert(o.flight.tuck===0&&o.y===0)
        landed=true
      }
    }
    assert(landed&&fold>.98&&!o.flight&&!o.hit&&!wave.animals.has(o))
    assert.deepEqual(counts(),{horse:1})
    apex.push(high)
  }
  assert(apex[0]>apex[1]&&apex[1]>.6)
})

test('A leap started at any beat lands on a forefoot, then returns to the course without a jump',()=>{
  const o=generate(0,0,2).horse
  for(let i=0;i<320;i++){
    const time=i*horseLap/(320*o.speed)
    o.bonus=0
    canter(o,time)
    const f=o.flight=horseLeap(o,{v:i%90+12},i%2?1:-1,0,i%4<2,i%8<4)
    for(let k=0;k<10;k++){
      advanceHorse(o,f.duration/10)
      assert(Math.abs(o.x)<6&&o.z>16&&o.z<44)
    }
    assert(horseFoot(o,true,-1).y<1e-8||horseFoot(o,true,1).y<1e-8)
    assert(advanceHorse(o,.321))
    const {x,z}=o
    o.flight=null
    canter(o,time)
    near(o.x,x)
    near(o.z,z)
  }
})

test('The restart wave reaches the moving horse and the player can pass while it is airborne',()=>{
  const {p,o,wave,world,counts,tick}=setup()
  Object.assign(p,{x:o.x+3,z:o.z,game:364,v:pace(364,2).v})
  wave.pushOff(world,p,p,6,1)
  tick(1)
  assert(!o.hit)
  tick(25)
  assert(o.hit&&o.flight)
  assert.equal(landAnimalHit(o,p,-1,0,6),null)
  assert.deepEqual(counts(),{horse:1})
})
