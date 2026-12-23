import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Euler, IcosahedronGeometry, Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { directKmh } from '../src/impact-speed.js'
import { pace } from '../src/rules.js'
import { driveWagon, strikeWagon, wagonHit, wagonPose, trayAngle, coalLoad, coalPose, gauge, railTop, wheelRadius } from '../src/coal-wagon.js'
import { wagonGeometry, drawWagon } from '../src/wagon-model.js'

const wagons=t=>t.movers.filter(o=>o.type==='coalWagon')
const near=(a,b,eps=1e-7)=>assert(Math.abs(a-b)<eps,`${a} vs ${b}`)
const stone=new IcosahedronGeometry(.58,0).attributes.position
function vertices(c){
  const rot=new Euler(c.pitch,c.yaw,c.roll,'YXZ')
  return Array.from({length:stone.count},(_,i)=>new Vector3().fromBufferAttribute(stone,i)
    .multiply(new Vector3(c.w,c.h,c.d)).applyEuler(rot).add(c))
}
function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:1,x:0,y:0,z:0,yaw:0,v:32,game:48,peak:0,air:0,fall:0,shake:0}
  world.refresh(p,1)
  const [o]=wagons(world.at(0,0)),wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  const start=(y=0)=>Object.assign(p,{x:o.x,z:o.z+4.5,y,air:y,blocked:false})
  const hit=(kmh,h=0)=>{
    start(h)
    return move(0,-1,6,kmh)
  }
  const tick=(dt,moved=0)=>{
    wave.update(world,p,dt,moved,reduced)
    world.moveTraffic(p,wave.time)
  }
  start()
  return {o,p,world,wave,hit,tick,counts:tally.counts}
}

test('Industrial sidings stay on asphalt beyond the crossing and the opposing traffic',()=>{
  let n=0,withVehicles=0
  for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){
    const t=generate(i,j,1),cars=wagons(t)
    if(!cars.length)continue
    assert(t.kind==='city'&&cars.length===1)
    const [o]=cars
    assert.equal(destructionKind(o),'coalWagon')
    assert.equal(directKmh(o),660)
    if(t.movers.some(a=>a.motor||a.type==='coach'))withVehicles++
    for(let k=0;k<36;k++){
      driveWagon(o,(k*Math.PI/18-o.phase)/o.rate)
      assert(o.z-o.d/2>t.z+17.86 && o.z+o.d/2<t.z+44.14)
      assert(Math.abs(o.x-t.x)+o.w/2<8)
    }
    const rails=t.props.filter(a=>a[0]==='box'&&a[6]===27.5&&a[5]===.024)
    assert.equal(rails.length,2)
    for(const a of rails){
      near(Math.abs(a[1]-o.x),gauge/2)
      near(a[2]+a[5]/2,railTop)
      near(a[3],o.center)
    }
    n++
  }
  assert(n>40&&withVehicles>20&&withVehicles<n)
  for(const age of [0,2,3,4,5,6])assert(!wagons(generate(0,0,age)).length)
})

test('Both axles ride the actual rail heads, slowing and reversing without resetting the spokes',()=>{
  const {o,world,p}=setup()
  function frame(t){
    world.moveTraffic(p,t)
    const wheels=[],spokes=[]
    const b={opacity:1,put(name,x,y,z,w,h,d,c,yaw,pitch){
      if(name==='railWheel'&&w===.156){
        near(Math.abs(x),gauge/2)
        near(y-h/2,railTop)
        wheels.push(x)
      }
      if(name==='box'&&w===.027)spokes.push(pitch)
    }}
    drawWagon(b,o,true,t)
    assert.equal(wheels.length,4)
    assert.equal(spokes.length,12)
    return {z:o.z,spin:spokes[0]}
  }
  const turn=(Math.PI/2-o.phase)/o.rate
  const initial=frame(0),before=frame(turn-.23),peak=frame(turn)
  near(o.speed,0)
  near((peak.spin-before.spin)*wheelRadius,peak.z-before.z)
  const after=frame(turn+.23)
  near(before.spin,after.spin)
  assert(o.speed<0)
  assert.deepEqual(frame(0),initial)
})

test('The hollow bin, brake and wheels have real facets, with every loaded coal stone inside the sloping walls',()=>{
  for(const g of Object.values(wagonGeometry)){
    const {position,normal}=g.attributes
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3)
      assert(new Triangle(...[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))).getArea()>1e-7)
  }
  assert(coalLoad.length>30)
  for(const c of coalLoad)for(const v of vertices(c)){
    assert(Math.abs(v.z)<=1.378)
    assert(Math.abs(v.x)<=.383+.4*(v.y-.884))
  }
})

test('A loaded wagon tips at 220 km/h but still blocks the runner until a 660 km/h derailment',()=>{
  const {o,wave,hit,tick,counts}=setup()
  assert(!hit(219.99)&&!o.spill)
  assert(!hit(220)&&o.spill&&!o.hit)
  const z=o.z,load=o.spill
  tick(.68)
  near(Math.abs(trayAngle(o,wave.time)),1.33)
  near(o.z,z)
  tick(1.25)
  near(trayAngle(o,wave.time),0)
  assert(!hit(659.99)&&o.spill===load&&!counts().coalWagon)
  assert(hit(660)&&o.hit)
  assert.equal(counts().coalWagon,1)
  assert(!strikeWagon(wave,o,true,1,0,false))
  assert(hit(9)&&counts().coalWagon===1)
})

test('A high pass can sweep off just the coal and then clear the empty bin',()=>{
  const {o,wave,hit}=setup()
  assert(hit(220,2.241)&&o.spill&&!o.hit)
  assert(!wagonHit(o,{x:o.x,y:2.241,z:o.z+4},0,-8,wave.time))
  assert(wagonHit(o,{x:o.x,y:2.241,z:o.z+4},0,-8,wave.time+.69))
  assert(!wagonHit(o,{x:o.x,y:2.241,z:o.z+4},0,-8,wave.time+2))
})

test('All pieces cross the lip continuously, bounce and settle on their lowest transformed vertex',()=>{
  for(const derail of [false,true]){
    const {wave,o}=setup()
    strikeWagon(wave,o,derail,-1,0,false)
    for(const [i,a] of o.spill.pieces.entries()){
      const left=coalPose(o,i,a.delay-1e-8),right=coalPose(o,i,a.delay+1e-8)
      for(const k of ['x','y','z','roll'])near(left[k],right[k],1e-5)
      const bounce=coalPose(o,i,a.delay+a.fall+a.bounce/16)
      const rest=coalPose(o,i,2.55)
      assert(Math.min(...vertices(bounce).map(v=>v.y))>0)
      near(Math.min(...vertices(rest).map(v=>v.y)),0)
    }
  }
})

test('A follow-up strike during unloading preserves released pieces and moves the wagon off the siding',()=>{
  for(const reduced of [true,false]){
    const {o,wave}=setup(reduced)
    strikeWagon(wave,o,false,-1,0,reduced)
    wave.time=.465
    const slot=o.spill.pieces.findIndex(a=>a.delay<.45)
    assert(slot>=0)
    const path=coalPose(o,slot,1.2),tilt=trayAngle(o,wave.time)
    strikeWagon(wave,o,true,-1,0,reduced)
    near(tilt,trayAngle(o,wave.time))
    assert.deepEqual(coalPose(o,slot,1.2),path)
    const pose=wagonPose(o,wave.time+1.3)
    assert(pose.x<o.x-2&&pose.roll>1.4)
    assert.equal(o.wreck.force,reduced?.58:1)
    const b={opacity:1,put(){assert.fail('expired cart')}}
    drawWagon(b,o,true,wave.time+3)
  }
})

test('A nearby wake unloads at Mach 1.65, derails at 3.3, and ignores a high flyover',()=>{
  const {o,p,tick,counts}=setup()
  function pass(mach,air=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,1).v,y:air,air})
    tick(1/60,1)
  }
  pass(1.649)
  assert(!o.spill)
  pass(3.3,18)
  assert(!o.spill)
  pass(1.65)
  pass(3.299)
  assert(o.spill&&!o.hit&&!counts().coalWagon)
  pass(3.3)
  pass(3.3)
  assert(o.hit&&counts().coalWagon===1)
})

test('The restart pulse tracks the moving wagon and counts it once, including its load',()=>{
  const {o,p,world,wave,tick,counts}=setup()
  Object.assign(p,{game:364,v:pace(364,1).v})
  // Reach the buffer without including the adjacent pavement maple.
  wave.pushOff(world,p,p,3.5,1)
  tick(1/60)
  assert(!o.hit)
  for(let i=0;i<16;i++)tick(1/60)
  assert(o.hit&&o.spill)
  assert.deepEqual(counts(),{coalWagon:1})
})
