import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { coachGeometry, drawCoach, hoof } from '../src/coach-model.js'
import { driveCoach, coachHit, coachDistance, streetPoint, breakCoach, runFree } from '../src/horse-coach.js'
import { directKmh } from '../src/impact-speed.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { pace } from '../src/rules.js'

const coaches=t=>t.movers.filter(o=>o.type==='coach')
const near=(a,b,tolerance=1e-8)=>assert(Math.abs(a-b)<tolerance,`${a} vs ${b}`)
function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:1,x:0,z:0,y:0,air:0,fall:0,peak:0,shake:0,v:20,game:26,yaw:0}
  world.refresh(p,1)
  const [o]=coaches(world.at(0,0)),wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  const start=()=>Object.assign(p,{x:o.pivot.x-1.28,z:o.pivot.z+4,blocked:false})
  start()
  return {o,wave,p,world,start,move,counts:tally.counts}
}

test('Only industrial city streets without a railway admit coaches, once per block',()=>{
  let count=0,rail=0,bare=0
  for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){
    const tile=generate(i,j,1),team=coaches(tile),train=tile.giants?.some(o=>o.type==='train')
    if(train)rail++
    if(!team.length){
      if(!train&&tile.kind==='city')bare++
      continue
    }
    assert(tile.kind==='city'&&!train&&team.length===1)
    assert.equal(destructionKind(team[0]),'coach')
    assert.equal(directKmh(team[0]),275)
    count++
  }
  assert(count>50&&rail>0&&bare>20)
  for(const age of [0,2,3,4,5,6])assert.equal(coaches(generate(0,0,age)).length,0)
})

test('Both bends maintain the street clearance, continuous speed and reversible wheel phase',()=>{
  const {o,p,world}=setup(),tile=o.tile
  const original={...o},circumference=124+10.6*Math.PI
  for(let i=-500;i<2000;i++){
    const d=i*.1
    driveCoach(o,(d-o.offset)/o.speed)
    const pt=streetPoint(tile,d+.001)
    near(Math.hypot(pt.x-o.pivot.x,pt.z-o.pivot.z),.001)
    assert(Math.abs(pt.yaw-o.pivot.yaw)<.0002)
    assert(Math.abs(o.yaw-o.pivot.yaw)<.19)
    assert(Math.abs(o.horse.yaw-o.pivot.yaw)<.49)
    assert(Math.hypot(o.horse.x-o.pivot.x,o.horse.z-o.pivot.z)>2.51)
    for(const a of [o.pivot,o.horse]){
      assert(Math.abs(a.x)<37&&Math.abs(a.z)<5.31)
      for(const walker of tile.movers.filter(w=>w.type==='person'))
        assert(Math.hypot(walker.x-a.x,walker.origin-a.z)>5.9)
    }
  }
  world.moveTraffic(p,circumference/o.speed)
  near(o.x,original.x)
  near(o.z,original.z)
  near(o.yaw,original.yaw-2*Math.PI)
  world.moveTraffic(p,0)
  assert.deepEqual(o.pivot,original.pivot)
  assert.deepEqual(o.horse,original.horse)
})

test('Diagonal trot plants the hooves on asphalt and each spoked wheel rolls at its own radius',()=>{
  for(const [front,side] of [[true,1],[false,-1],[false,1],[true,-1]]){
    const start=front===(side===1)?0:1.29
    const planted=hoof(start,front,side)
    for(let i=0;i<=100;i++){
      const foot=hoof(start+i/100,front,side)
      near(foot.y,.076)
      near(foot.z+i/100,planted.z)
    }
    assert(hoof(start+1.8,front,side).y>.22)
  }
  const {o}=setup()
  function wheels(t){
    driveCoach(o,t)
    const parts=[]
    const b={opacity:1,put(type,x,y,z,r,h,d,c,yaw,pitch){
      if(type==='coachWheel')parts.push({r,pitch})
    }}
    drawCoach(b,o,true,t)
    assert.equal(b.transform,null)
    assert.equal(parts.length,4)
    return parts
  }
  const a=wheels(0),b=wheels(.1)
  for(let i=0;i<4;i++)near((b[i].pitch-a[i].pitch)*a[i].r,.36)
  const c=wheels(12),d=wheels(12.1)
  for(const i of [0,2])assert(d[i+1].pitch-c[i+1].pitch>d[i].pitch-c[i].pitch)
})

test('Wheel rims, bay, muzzle and saloon have only finite, nondegenerate flat faces',()=>{
  for(const g of Object.values(coachGeometry)){
    const {position,normal,pelt}=g.attributes
    assert.equal(position.count,pelt.count)
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3){
      const points=[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))
      assert(new Triangle(...points).getArea()>1e-7)
    }
  }
})

test('An oblique trace, head and cabin stop swept steps, with clearance above the shafts',()=>{
  const {o}=setup()
  const at=(z,y=0)=>({x:o.pivot.x+z,z:o.pivot.z+3,y})
  for(const z of [-2,0,1.1,2.5,3.84])assert(coachHit(o,at(z),0,-6))
  assert(!coachHit(o,at(1.1,1.2),0,-6))
  assert(!coachHit(o,at(-1.5,2.8),0,-6))
  assert(!coachHit(o,at(4.7),0,-6))
  driveCoach(o,12.2)
  assert(coachHit(o,{x:o.horse.x-4,y:0,z:o.horse.z},8,0))
  near(coachDistance(o,{...o.horse,y:1}),0)
})

test('A low-speed block leaves the team moving. The first structural hit releases it and counts once',()=>{
  for(const reduced of [false,true]){
    const {o,p,world,wave,move,counts,start}=setup(reduced)
    assert.equal(move(0,-1,7,274),false)
    assert(!o.hit&&p.blocked&&!counts().coach)
    const x=o.x
    world.moveTraffic(p,.05)
    assert(o.x>x)
    start()
    assert(move(0,-1,7,275))
    assert(o.hit && o.loss.force===(reduced?.42:1))
    assert.equal(counts().coach,1)
    const pivot=o.pivot
    world.moveTraffic(p,.3)
    assert.equal(o.pivot,pivot)
    const loose=runFree(o,wave.time+1)
    assert(loose.horse.x>o.horse.x+o.speed&&loose.fade===1)
    assert(!breakCoach(wave,o,0,-1,reduced))
    start()
    assert(move(0,-1,7,10))
    assert.equal(counts().coach,1)
    const b={opacity:1,put(){assert.fail('expired coach')}}
    drawCoach(b,o,true,wave.time+3)
  }
})

test('A close wake requires Mach 1.32 and loses contact above the roof',()=>{
  const {o,wave,p,world,counts}=setup()
  function tick(mach,y){
    const game=gameAtMach(mach)
    Object.assign(p,{game,y,v:pace(game,1).v,air:y})
    wave.update(world,p,1/60,1,false)
  }
  tick(1.319,0)
  assert(!o.hit)
  tick(1.32,13)
  assert(!o.hit)
  tick(1.32,0)
  assert(o.hit)
  tick(1.32,0)
  assert.equal(counts().coach,1)
})

test('The restart wave follows a moving team without counting horse, driver or wheels separately',()=>{
  const {o,wave,p,world,counts}=setup()
  Object.assign(p,{game:364,v:pace(364,1).v})
  wave.pushOff(world,p,p,7,1)
  for(let i=0;i<18;i++){
    world.moveTraffic(p,wave.time)
    wave.update(world,p,1/60,0,false)
    if(!i)assert(!o.hit)
  }
  assert(o.hit)
  assert.deepEqual(counts(),{coach:1})
})
