import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Vector3, Triangle } from 'three'
import { generate, World } from '../src/world.js'
import { pace } from '../src/rules.js'
import { createMovement } from '../src/movement.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { directKmh } from '../src/impact-speed.js'
import { half } from '../src/horse-coach.js'
import { driveOxCart, anchor, drawLength, shafts, shaft, oxContact, oxDistance, strikeOx, track, wheelRadius } from '../src/ox-cart.js'
import { drawOxCart, oxFoot, oxGeometry } from '../src/ox-cart-model.js'

const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<tol,`${a} vs ${b}`)
function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:2,x:0,z:0,y:0,air:0,fall:0,peak:0,shake:0,v:20,game:26,yaw:0}
  world.refresh(p,2)
  const o=world.at(0,0).oxCart,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  const start=(height=0)=>Object.assign(p,{x:o.axle.x,z:o.axle.z+4,y:height,blocked:false})
  start()
  return {o,wave,p,world,start,move,counts:tally.counts}
}

test('Ancient carts occupy ordinary streets without a central bronze bell or statue',()=>{
  let n=0,bare=0
  for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++){
    const t=generate(i,j,2)
    const carts=t.movers.filter(o=>o.type==='oxCart')
    if(!t.oxCart){
      assert.equal(carts.length,0)
      if(t.kind==='city'&&!t.giants?.length)bare++
      continue
    }
    assert(t.kind==='city'&&!t.giants?.length)
    assert(carts.length===1&&carts[0]===t.oxCart)
    assert.equal(destructionKind(t.oxCart),'oxCart')
    assert.equal(directKmh(t.oxCart),330)
    n++
  }
  assert(n>50&&bare>25)
  for(const age of [0,1,3,4,5,6])assert(!generate(0,0,age).oxCart)
})

test('Both shafts stay clear of the rump and the bed through both bends and rewinds',()=>{
  const o=generate(0,0,2).oxCart,initial={...o}
  for(let i=-40;i<=1600;i++){
    driveOxCart(o,(i*half/800-o.offset)/o.speed)
    const [x,,z]=anchor(o.axle,0,0,drawLength)
    near(x,o.joint.x)
    near(z,o.joint.z)
    near(Math.hypot(x-o.ox.x,z-o.ox.z),shafts)
    for(const s of [-1,1]){
      const [[a,y,b],[A,Y,B]]=shaft(o,s)
      near(Math.hypot(a-A,b-B),shafts)
      near(Math.hypot(a-x,b-z),.81)
      assert(Y>y)
      assert((a-o.axle.x)*Math.sin(o.yaw)+(b-o.axle.z)*Math.cos(o.yaw)>1.34)
      for(const f of [0,.25,.5,.75,1]){
        const X=a+f*(A-a),Z=b+f*(B-b)
        near(((X-o.ox.x)*Math.cos(o.ox.yaw)-(Z-o.ox.z)*Math.sin(o.ox.yaw))*s,.81)
        assert(Math.abs(X)<41&&Math.abs(Z)<7)
      }
    }
  }
  driveOxCart(o,2*half/o.speed)
  near(o.x,initial.x)
  near(o.z,initial.z)
  near(o.yaw,initial.yaw-2*Math.PI)
  driveOxCart(o,0)
  assert.deepEqual(o.axle,initial.axle)
})

test('Four separate beats plant hooves in world space even on a bend',()=>{
  const tile=generate(0,0,2),steps=new Set()
  for(const front of [true,false])for(const s of [-1,1]){
    const at=(42+(s===1?0:.5)+(front?.245:0))*1.65
    steps.add(at)
    const a=oxFoot(tile,at+.01,front,s)
    for(let i=1;i<100;i++){
      const f=oxFoot(tile,at+i/100,front,s)
      near(f.x,a.x)
      near(f.z,a.z)
      near(f.lift,0)
    }
    assert(oxFoot(tile,at+1.34,front,s).lift>.99)
  }
  assert.equal(steps.size,4)
})

test('The wheel phase follows the two different ground paths through the corner',()=>{
  const o=generate(0,0,2).oxCart
  function wheels(d){
    driveOxCart(o,(d-o.offset)/o.speed)
    const parts=[]
    const b={opacity:1,put(name,x,y,z,w,h,l,color,yaw,pitch){
      if(name==='oxWheel')parts.push({pitch,center:new Vector3(x,y,z).applyMatrix4(this.transform)})
    }}
    drawOxCart(b,o,true,0)
    assert.equal(parts.length,2)
    assert.equal(b.transform,null)
    near(parts[0].center.distanceTo(parts[1].center),track*2)
    return parts
  }
  for(const d of [40,63,69,76,84,90]){
    const a=wheels(d),b=wheels(d+.025)
    const path=b.map((p,i)=>(p.pitch-a[i].pitch)*wheelRadius)
    for(const i of [0,1])near(path[i],a[i].center.distanceTo(b[i].center),.00001)
    if(d===40)near(path[0],path[1])
    if(d===76)assert(path[0]<path[1])
  }
})

test('Horns, hide, wheel and bindings have finite flat faces',()=>{
  for(const [name,g] of Object.entries(oxGeometry)){
    const {position,normal,pelt}=g.attributes
    assert.equal(pelt.count,position.count)
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3){
      const v=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      assert(new Triangle(...v).getArea()>1e-8,name+' '+i)
    }
  }
})

test('Swept hits distinguish the load, bed, shoulders and a clear jump',()=>{
  const {o,wave}=setup()
  const cross=(z,y=0)=>oxContact(o,{x:o.axle.x+z,z:o.axle.z+4,y},0,-8)
  assert(cross(0,1.81)?.load)
  assert(!cross(0,2.5))
  assert(cross(4.3)&&cross(2.04)&&cross(1.49))
  assert(!cross(2.04,1.9))
  near(oxDistance(o,{...o.ox,y:1}),0)
  strikeOx(wave,o,false,0,1,false)
  assert(!cross(0,1.81)&&cross(0,1.18))
  driveOxCart(o,28)
  assert(oxContact(o,{x:o.axle.x-4,z:o.axle.z,y:1},8,0))
})

test('The first spill stays in place as the ox continues, then a broken axle counts only once',()=>{
  for(const reduced of [true,false]){
    const {o,wave,world,p,move,start,counts}=setup(reduced)
    assert(!move(0,-1,7,164))
    assert(p.blocked&&!o.spill)
    start()
    assert(!move(0,-1,7,165))
    assert(o.spill&&!o.hit&&!counts().oxCart)
    const spill=o.spill
    world.moveTraffic(p,.5)
    assert(o.axle.x>spill.axle.x)
    wave.time=.5
    start()
    assert(!move(0,-1,7,329))
    start()
    assert(move(0,-1,7,330))
    assert(o.hit&&o.spill===spill&&o.loss.force===(reduced?.46:1))
    assert(!strikeOx(wave,o,true,1,0,false))
    assert.deepEqual(counts(),{oxCart:1})
    const parts=[]
    const b={opacity:.6,put(name){parts.push(name)}}
    drawOxCart(b,o,true,.78)
    assert.equal(parts.filter(n=>n==='riceBundle').length,5)
    assert.equal(b.opacity,.6)
    assert.equal(b.transform,null)
    parts.length=0
    drawOxCart(b,o,true,3.6)
    assert.equal(parts.length,0)
  }
  const {o,start,move}=setup()
  start(1.86)
  assert(move(0,-1,7,165)&&o.spill&&!o.hit)
})

test('Nearby waves spill at Mach 1.1 and separate at Mach 1.65, with height clearance',()=>{
  const {p,o,wave,world,counts}=setup()
  function tick(mach,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,y,v:pace(game,2).v,air:y})
    wave.update(world,p,1/60,1,false)
  }
  tick(1.099)
  assert(!o.spill)
  tick(1.1,13)
  assert(!o.spill)
  tick(1.1)
  assert(o.spill&&!o.hit)
  tick(1.649)
  assert(!o.hit)
  tick(1.65)
  assert(o.hit&&counts().oxCart===1)
})

test('The restart wave tracks the moving team as one vehicle',()=>{
  const {o,wave,p,world,counts}=setup()
  Object.assign(p,{game:364,v:pace(364,2).v})
  wave.pushOff(world,p,p,7,1)
  for(let i=0;i<18;i++){
    world.moveTraffic(p,wave.time)
    wave.update(world,p,1/60,0,false)
    if(!i)assert(!o.hit)
  }
  assert(o.hit)
  assert.deepEqual(counts(),{oxCart:1})
})
