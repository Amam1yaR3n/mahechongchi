import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { drawMotor, motorGeometry } from '../src/motor-model.js'
import { axle, track, tyre, driveMotor, motorWheel, motorHit, motorDistance } from '../src/motorcar.js'
import { directKmh, skidDuration } from '../src/impact-speed.js'
import { createMovement } from '../src/movement.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { pace } from '../src/rules.js'

const near=(x,y,eps=1e-8)=>assert(Math.abs(x-y)<eps,`${x} vs ${y}`)
function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:1,x:0,z:0,y:0,air:0,fall:0,peak:0,shake:0,v:32,game:48,yaw:0}
  world.refresh(p,1)
  const wave=world.pressure,o=world.at(0,0).movers.find(a=>a.motor)
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  function hit(kmh){
    Object.assign(p,{x:o.x+.24,z:o.z+5,y:0,air:0,blocked:false})
    return move(0,-1,6,kmh)
  }
  function tick(dt,moved=0){
    wave.update(world,p,dt,moved,reduced)
    world.moveTraffic(p,wave.time)
  }
  return {p,world,wave,o,hit,tick,counts:tally.counts}
}

test('Touring cars are unique to industrial streets and have their own stable count',()=>{
  let empty=0,rail=0,coach=0
  for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){
    const tile=generate(i,j,1),cars=tile.movers.filter(o=>o.motor)
    if(!cars.length)continue
    assert(tile.kind==='city'&&cars.length===1)
    const [o]=cars
    assert.equal(destructionKind(o),'motorcar')
    assert.equal(directKmh(o),110)
    if(tile.giants?.some(a=>a.type==='train')){
      assert(o.shared)
      rail++
    }else if(tile.movers.some(a=>a.type==='coach')){
      assert(o.shared)
      coach++
    }else{
      assert(!o.shared)
      empty++
    }
  }
  assert(empty>30&&rail>0&&coach>10)
  for(const age of [0,2,3,4,5,6])assert(!generate(0,0,age).movers.some(o=>o.motor))
  assert.equal(destructionKind({type:'car'}),'car')
  assert.equal(destructionKind({type:'car',taxi:false}),'sedan')
  assert.equal(destructionKind({type:'car',taxi:true}),'taxi')
})

test('Both circuits keep the entire turning footprint inside the road and clear of cross traffic',()=>{
  const {o}=setup()
  for(const shared of [true,false]){
    const straight=shared?18:64
    const a={...o,shared,straight,half:o.half+straight-o.straight}
    for(let i=-100;i<=1600;i++){
      driveMotor(a,(i*2*a.half/1600-a.offset)/a.speed)
      const x=Math.abs(a.x)+a.w/2
      const z=Math.abs(a.z)+a.d/2
      if(shared){
        assert(x<8&&z<46&&a.z+a.d/2< -9.3)
      }else{
        assert(x<46&&z<8)
      }
    }
  }
})

test('Steering ramps continuously and each wheel rolls by the length of its own arc',()=>{
  const {o}=setup()
  function sample(d,front,side){
    driveMotor(o,(d-o.offset)/o.speed)
    const x=side*track,z=front?axle:-axle,c=Math.cos(o.yaw),s=Math.sin(o.yaw)
    return {x:o.x+x*c+z*s,z:o.z-x*s+z*c,...motorWheel(o,front,side)}
  }
  for(const side of [-1,1])for(const front of [true,false]){
    let prev=sample(0,front,side)
    for(let i=1;i<=1200;i++){
      const next=sample(i*.075,front,side)
      near(tyre*(next.spin-prev.spin),Math.hypot(next.x-prev.x,next.z-prev.z),.00023)
      assert(Math.abs(next.steer-prev.steer)<.018)
      prev=next
    }
    const zero=sample(0,front,side),loop=sample(2*o.half,front,side)
    near(loop.x,zero.x)
    near(loop.z,zero.z)
    assert(loop.spin>zero.spin)
    assert.deepEqual(sample(0,front,side),zero)
  }
  driveMotor(o,3.56)
  assert(motorWheel(o,true,-1).steer<motorWheel(o,true,1).steer)
  assert(o.left<o.right)
})

test('Whitewalls, bonnet, cloth top and swept wings have finite, nondegenerate triangles',()=>{
  for(const g of Object.values(motorGeometry)){
    const {position,pelt,normal}=g.attributes
    assert.equal(position.count,pelt.count)
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3){
      const triangle=new Triangle(...[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j)))
      assert(triangle.getArea()>1e-7)
    }
  }
})

test('Swept contact follows the roof and low bonnet even on a bend',()=>{
  const {o}=setup()
  for(const t of [0,3.56,7.5]){
    driveMotor(o,t)
    const c=Math.cos(o.yaw),s=Math.sin(o.yaw)
    const cross=(z,y)=>motorHit(o,{x:o.x-3*c+z*s,z:o.z+3*s+z*c,y},6*c,-6*s)
    assert(cross(1.28,.6))
    assert(!cross(1.28,1.49))
    assert(cross(-.67,1.49))
    assert(!cross(-.67,2.3))
    assert(!cross(2.4,0))
    near(motorDistance(o,{x:o.x,z:o.z,y:1}),0)
  }
})

test('Nudge, slide and tip preserve the object for a second impact. Only a launch counts',()=>{
  for(const speed of [54,55,109,110,164,165,274,275,549,550]){
    const {o,wave,counts,hit,tick}=setup()
    assert.equal(hit(speed),speed>=110)
    if(speed<110){
      assert.equal(o.recoil.distance>0,speed>=55)
      assert(!o.hit&&!counts().motorcar)
      continue
    }
    if(speed<275){
      assert.equal(o.skid.tip,speed>=165)
      assert(!counts().motorcar)
      tick(skidDuration+.01)
      assert(o.parked&&!o.hit&&!o.skid)
      assert.equal(!!o.tipped,speed>=165)
      assert(!hit(100))
      assert(hit(275))
    }
    assert(o.hit&&wave.bodies.some(b=>b.o===o))
    wave.record(o)
    assert.equal(counts().motorcar,1)
  }
  const {hit,o}=setup(true)
  assert(hit(240)&&!o.skid.tip)
})

test('The last skid pose and parked pose coincide, including the tilted car on a turn',()=>{
  const {world,o,p,wave}=setup()
  driveMotor(o,3.56)
  o.hit=true
  o.skid={start:0,roll:-1,tip:true,x:1,z:-2}
  wave.time=skidDuration
  function frame(){
    let m
    const b={put(name){if(name==='coachwork')m=this.transform.clone()}}
    wave.skid(b,o)
    drawMotor(b,o,true)
    return m
  }
  const final=frame()
  world.moveTraffic(p,1)
  assert(o.parked&&o.tipped)
  const parked=frame()
  final.elements.forEach((v,i)=>near(v,parked.elements[i]))
  near(new Vector3(-.985,.44,0).applyMatrix4(parked).y,0)
})

test('The lighter car has its own heavy throw at 550 km/h',()=>{
  function lift(kmh){
    const {hit,o,wave}=setup()
    assert(hit(kmh))
    return wave.bodies.find(b=>b.o===o)
  }
  const before=lift(549.999),heavy=lift(550)
  assert(heavy.vy>before.vy*1.1)
  assert(heavy.spin>before.spin)
})

test('Only the fabric-top car starts swaying just above Mach .33, before launch at 1.1',()=>{
  const {p,o,tick}=setup()
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{x:o.x+3,z:o.z+6,game,v:pace(game,1).v})
    tick(1/60,1)
  }
  pass(.329)
  assert(!o.roll&&!o.hit)
  pass(.331)
  assert(Math.abs(o.roll)>0&&!o.hit)
  pass(1.099)
  assert(!o.hit)
  pass(1.1)
  assert(o.hit)
})

test('Passing pressure and the restart pulse launch the same model once',()=>{
  for(const restart of [false,true]){
    const {o,p,world,wave,counts,tick}=setup()
    Object.assign(p,{x:o.x,z:o.z+6,game:124,v:pace(124,1).v})
    tick(1/60,1)
    assert(!o.hit)
    const game=restart?364:126
    Object.assign(p,{game,v:pace(game,1).v})
    if(restart)wave.pushOff(world,p,p,9,1)
    for(let i=0;i<17;i++)tick(1/60,restart?0:1)
    assert(o.hit&&wave.bodies.some(b=>b.o===o))
    assert.equal(counts().motorcar,1)
  }
})
