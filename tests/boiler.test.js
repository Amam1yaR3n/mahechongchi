import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { directKmh } from '../src/impact-speed.js'
import { pace } from '../src/rules.js'
import { axis, hoop, stackX, leverX, leverZ, charge, boilerContact, boilerDistance, strikeBoiler, barrelPose } from '../src/boiler.js'
import { boilerGeometry, drawBoiler, drawBoilerEffects } from '../src/boiler-model.js'

const close=(a,b,eps=1e-6)=>assert(Math.abs(a-b)<eps,`${a} vs ${b}`)
function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:1,x:0,y:0,z:0,yaw:0,v:32,game:48,peak:0,air:0,fall:0,shake:0}
  world.refresh(p,1)
  const o=world.at(0,0).boiler,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  function hit(kmh,x=0,y=0){
    Object.assign(p,{x:o.x+x,z:o.z+4,y,air:y,blocked:false})
    return move(0,-1,5,kmh)
  }
  function skim(kmh){
    Object.assign(p,{x:o.x-4,z:o.z+1.872,y:0,air:0,blocked:false})
    return move(1,0,8,kmh)
  }
  p.x=o.x;p.z=o.z+4
  return {o,p,world,wave,hit,skim,counts:tally.counts}
}

test('Boilers face across the industrial street and clear foundations, foot traffic, maples and water towers',()=>{
  const fronts=new Set()
  let n=0,both=0
  for(let i=-17;i<=17;i++)for(let j=-17;j<=17;j++){
    const t=generate(i,j,1),o=t.boiler
    if(!o)continue
    assert(t.kind==='city'&&t.objects.includes(o))
    assert.equal(destructionKind(o),'boiler')
    assert.equal(directKmh(o),770)
    assert((t.z-o.z)*o.front-o.d/2>10.28&&Math.abs(t.x-o.x)-o.w/2>23)
    for(const a of t.objects)if(a!==o){
      assert(Math.abs(a.x-o.x)>(a.w+o.w)/2+.18||Math.abs(a.z-o.z)>(a.d+o.d)/2+.18)
    }
    if(t.waterTower){
      both++
      assert((t.waterTower.x-t.x)*(o.x-t.x)<0)
    }
    const p={x:o.x+leverX*o.front,y:0,z:o.z+4*o.front}
    assert(boilerContact(o,p,0,-6*o.front).lever)
    fronts.add(o.front);n++
  }
  assert(n>50&&both>0&&fronts.size===2)
  for(const age of [0,2,3,4,5,6])assert(!generate(0,0,age).boiler)
})

test('The projecting handwheel can be sheared off in a glancing pass without destroying the barrel',()=>{
  const {o,skim,counts,world}=setup()
  assert(!skim(134.99)&&!o.release)
  assert(skim(135)&&o.release&&!o.hit)
  assert(skim(5))
  assert(!strikeBoiler(world,o,false,1,0,false))
  assert.deepEqual(counts(),{})
  close(charge(o,0),1)
  close(charge(o,1.275),.5)
  close(charge(o,2.55),0)
})

test('A square hit still stops against the shell after venting. Only a 770 km/h impact removes it',()=>{
  const {o,p,hit,counts,world}=setup()
  assert(!hit(135,leverX)&&o.release&&!o.hit)
  assert(p.z-o.z>1.5&&p.z-o.z<1.57)
  assert(!hit(769.99)&&!counts().boiler)
  assert(hit(770)&&o.hit)
  assert(!strikeBoiler(world,o,true,0,-1,false))
  assert(hit(5))
  assert.deepEqual(counts(),{boiler:1})
})

test('Airborne runners clear the spaces around the chimney and the high shoulder of the curved tank',()=>{
  const {hit,o}=setup()
  assert(hit(5,0,3.91))
  assert(hit(5,stackX,4.75))
  assert(!hit(5,stackX,4.43))
  assert(!hit(5,leverX,3.42))
  const p={x:o.x,y:2.85,z:o.z+1}
  assert(!boilerContact(o,p,0,-.14))
  assert(boilerContact(o,{...p,y:axis},0,-1))
  assert(!o.release)
})

test('The pressure at detachment sets the launch height and range. Both bounces join continuously and rolling does not slip',()=>{
  let last=Infinity
  for(const time of [0,1.275,2.55]){
    const {o,world,wave}=setup()
    if(time)strikeBoiler(world,o,false,1,0,false)
    wave.time=time
    strikeBoiler(world,o,true,.6,.8,false)
    const w=o.wreck,pose=t=>barrelPose(w,t)
    close(pose(0).y,axis)
    assert(w.vy<last)
    last=w.vy
    const bounce=(18*w.land-w.vy)*.29/9
    for(const t of [w.land,w.land+bounce,w.land+1.33*bounce]){
      close(pose(t).y,hoop)
      for(const k of ['x','y','z','angle'])close(pose(t-1e-9)[k],pose(t+1e-9)[k])
    }
    assert(pose(w.land+.5*bounce).y>pose(w.land+1.15*bounce).y)
    const a=pose(w.land+.7),b=pose(w.land+1.3)
    close(b.z-a.z,hoop*(b.angle-a.angle))
    assert.deepEqual(pose(2.6),pose(8))
    for(let i=0;i<240;i++)assert(pose(i*.01).y>=hoop-1e-8)
  }
})

test('The Mach 1.65 wake can vent once and the Mach 4.4 wake can eject once, with high flyovers ignored',()=>{
  const {o,p,wave,world,counts}=setup()
  function pass(mach,height=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,1).v,y:height,air:height,yaw:Math.PI/2,z:0})
    wave.update(world,p,1/60,1,false)
  }
  pass(1.649)
  pass(6,18)
  assert(!o.release&&!o.hit)
  pass(1.65)
  assert(o.release&&!o.hit)
  const valve=o.release
  pass(4.399)
  assert(o.release===valve&&!o.hit&&!counts().boiler)
  pass(4.4)
  pass(6)
  assert(o.hit&&counts().boiler===1)
})

test('The outward pulse reaches the valve before the shell and counts one boiler',()=>{
  const {o,p,wave,world,counts}=setup()
  Object.assign(p,{game:364,v:pace(364,1).v,x:o.x+leverX,z:o.z+leverZ+1.3})
  const d=boilerDistance(o,p)
  assert(d>1&&d<1.3)
  wave.pushOff(world,p,p,d-.1,1)
  wave.update(world,p,.25,0,false)
  assert(!o.hit)
  wave.pushOff(world,p,p,d+.1,1)
  for(let i=0;i<16;i++)wave.update(world,p,1/60,0,false)
  assert(o.hit&&counts().boiler===1)
})

function frame(o,t,reduced){
  const parts=[]
  const b={opacity:1,put(k,x,y,z,w,h,d){
    assert([x,y,z,w,h,d,...this.transform.elements].every(Number.isFinite))
    parts.push(k)
  }}
  drawBoiler(b,o,true)
  drawBoilerEffects(b,o,t,reduced)
  assert.equal(b.transform,undefined)
  assert.equal(b.opacity,1)
  return parts
}
test('The open shell has nondegenerate facets. Its separate cover, dial and flue persist through ejection and then expire',()=>{
  for(const g of Object.values(boilerGeometry)){
    const {normal,position}=g.attributes
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3)
      assert(new Triangle(...[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))).getArea()>1e-7)
  }
  const steam=[]
  for(const reduced of [false,true]){
    const {o,hit,wave}=setup(reduced)
    assert(frame(o,0,reduced).includes('stopValve'))
    hit(135)
    steam.push(frame(o,.73,reduced).filter(k=>k==='ventSteam').length)
    assert(!frame(o,2,reduced).includes('stopValve'))
    wave.time=2.7
    hit(770)
    for(const t of [2.71,3.2,3.63,4.34,5.19]){
      const a=frame(o,t,reduced)
      for(const k of ['boilerShell','boilerHatch','boilerGauge','boilerFlue'])
        assert.equal(a.filter(v=>v===k).length,1)
    }
    assert.deepEqual(frame(o,5.5,reduced),[])
  }
  assert(steam[0]>steam[1]&&steam[1]>0)
})
