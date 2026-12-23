import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { directKmh } from '../src/impact-speed.js'
import { shoreDistance } from '../src/terrain.js'
import { pace } from '../src/rules.js'
import { floeGeometry, floeShapes } from '../src/floe-model.js'
import { floeDistance, floeHeight, splitFloe } from '../src/ice-floe.js'

function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:3,x:4.66,z:-860.45,y:0,air:0,fall:0,peak:0,shake:0,v:14,game:16,yaw:0}
  world.refresh(p,3)
  const o=world.at(p.x,p.z).floe,wave=world.pressure
  const noop=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,noop,noop,noop,reduced)
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw)
  const at=(u,v)=>({x:o.x+(c*u+s*v)*o.s,z:o.z+(c*v-s*u)*o.s})
  const start=(u,v,h=0)=>{
    Object.assign(p,at(u,v),{fall:0,peak:0,blocked:false})
    p.y=world.height(p.x,p.z)+h
    p.air=h
  }
  const step=(u,v,kmh)=>{
    const ds=Math.hypot(u,v)
    return move((c*u+s*v)/ds,(c*v-s*u)/ds,ds*o.s,kmh)
  }
  function tick(n,dt=1/60,moved=0){
    for(let i=0;i<n;i++)wave.update(world,p,dt,moved,reduced)
  }
  const pass=(mach,h=0)=>{
    const game=gameAtMach(mach)
    start(-10,7,h)
    Object.assign(p,{game,v:pace(game,3).v,yaw:Math.PI/2-o.yaw})
    tick(1,1/60,1)
  }
  const bodies=()=>wave.bodies.filter(b=>b.o===o)
  return {p,world,o,wave,at,start,step,tick,pass,bodies,counts:tally.counts}
}

test('All floe sections have closed, nondegenerate triangular shells with a submerged keel',()=>{
  assert.equal(Object.keys(floeGeometry).length,3)
  for(const g of Object.values(floeGeometry)){
    const {position,deposit,normal}=g.attributes,edges=new Map()
    assert.equal(position.count,deposit.count)
    assert(normal.array.every(Number.isFinite))
    const heights=[]
    for(let i=0;i<position.count;i+=3){
      const p=[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))
      assert(new Triangle(...p).getArea()>1e-5)
      for(let j=0;j<3;j++){
        heights.push(p[j].y)
        const key=p[j].toArray()+'|'+p[(j+1)%3].toArray()
        assert(!edges.has(key))
        edges.set(key,true)
      }
    }
    for(const key of edges.keys())assert(edges.has(key.split('|').reverse().join('|')))
    assert(Math.min(...heights)<-.4 && Math.max(...heights)>.68)
  }
})

test('Floe sites stay offshore, clear of both the glacier and its hanging ice',()=>{
  let n=0,open=0
  for(let i=-13;i<=13;i++)for(let j=-14;j<=14;j++){
    const t=generate(i,j,3),o=t.floe
    if(!o)continue
    n++
    if(!t.peaks.length)open++
    assert(t.objects.includes(o) && t.kind==='sea' && !t.grid.inland)
    assert.equal(destructionKind(o),'floe')
    for(const {bounds:{min,max}} of t.peaks)
      assert(Math.hypot(Math.max(0,min.x-o.x,o.x-max.x),Math.max(0,min.z-o.z,o.z-max.z))>=10*o.s)
    if(t.icicles)assert(Math.hypot(o.x-t.icicles.x,o.z-t.icicles.z)>10*o.s)
    for(const part of o.parts)for(const v of part.points)assert(shoreDistance(t.grid,v.x,v.z)>0)
  }
  assert(n>20 && open>0)
  for(const age of [0,1,2,4,5,6])assert(!generate(0,-9,age).floe)
  const {o}=setup()
  assert.deepEqual(o.frame,generate(0,-9,3).floe.frame)
  assert.equal(directKmh(o),440)
})

test('The loaded side dips, a stationary rider follows, and the actual transformed faces support the soles',()=>{
  const {o,start,tick,p,world}=setup()
  start(-4,.4)
  const initial=p.y
  tick(20)
  assert(o.dip<-.07 && o.roll>.01 && p.y<initial-.08)
  assert.equal(p.air,0)
  assert.equal(p.y,world.height(p.x,p.z))
  const held=o.frame.clone()
  tick(1,0)
  assert(held.equals(o.frame))
  for(const part of o.parts)for(const face of part.faces){
    const v=face.getMidpoint(new Vector3())
    assert(Math.abs(world.height(v.x,v.z)-v.y)<1e-6)
  }
  start(-14,0)
  tick(110)
  assert(Math.abs(o.dip)<.002 && Math.abs(o.roll)<.002)
  start(4,1)
  tick(20)
  assert(o.roll<-.01)
})

test('Crossing below the threshold preserves the whole sheet. Only stepping off starts the outer drop',()=>{
  const {p,o,world,start,step,tick}=setup()
  start(-9,.94)
  for(let i=0;i<90;i++){
    assert(step(.18,0,164))
    tick(1,.18*o.s/p.v,.18*o.s)
    const support=world.height(p.x,p.z)
    assert(Math.abs(p.y-p.air-support)<1e-5)
    if(i>15 && i<78)assert(support>.2)
  }
  assert(!p.blocked && p.air>0 && o.parts.length===3)
  assert.equal(world.height(p.x,p.z),0)
})

test('A bank survives a hit on the other side until the full fracture threshold',()=>{
  const {o,start,step,counts}=setup()
  start(-3,-8)
  assert(step(0,16,439.99))
  assert.equal(o.parts.length,2)
  assert(!o.hit&&!counts().floe)
})

test('A swept stroke opens only its own path, keeps the other banks and never counts the same floe twice',()=>{
  const {p,o,wave,start,step,bodies,counts,world}=setup()
  const [pond]=o.parts
  start(-3,-8,4)
  assert(step(0,16,700))
  assert.equal(o.parts.length,3)
  start(-3,-8)
  const release=o.frame.clone()
  assert(step(0,16,165))
  assert(!o.hit && o.parts.length===2 && !counts().floe)
  assert(bodies()[0].pose.equals(release))
  assert.equal(world.height(pond.centre.x,pond.centre.z),0)
  start(-3,-8)
  assert(step(0,16,440))
  assert(!o.hit)
  start(3,-8)
  assert(step(0,16,440))
  assert(o.hit && bodies().length===3 && counts().floe===1)
  assert(!splitFloe(wave,o,1,0,false))
  assert(!p.blocked && counts().floe===1)
})

test('The step depresses the released ice before rebound, then it skids, chips and clears on an era change',()=>{
  const {o,p,world,start,step,tick,bodies,wave}=setup()
  start(-3,-8)
  assert(step(0,16,165))
  const [part]=bodies()
  const {base,pivot}=floeShapes[part.name]
  let clear=false,previous=part.origin.y
  for(let i=1;i<100 && !part.landing;i++){
    tick(1,1/120)
    const y=pivot.clone().applyMatrix4(part.pose).y
    if(i===10)assert(y<-.44*o.s)
    if(base.every(v=>v.clone().applyMatrix4(part.pose).y>0))clear=true
    assert(Math.abs(previous-y)<.21*o.s)
    previous=y
  }
  assert(clear && part.landing && wave.impacts.cracks.mesh.visible)
  const m=part.pose.clone()
  tick(3)
  assert(!m.equals(part.pose))
  tick(26)
  assert(!bodies().length)
  assert(wave.blocks.some(b=>b.life>0 && b.type==='floeShard'))
  world.refresh(p,4)
  assert(!wave.fragments.some(a=>a.life>0))
})

test('The passing front frees one bank before a full split. Reduced motion preserves the count',()=>{
  const lift=[]
  for(const reduced of [false,true]){
    const {o,pass,bodies,counts}=setup(reduced)
    pass(1.099)
    pass(1.98,4)
    assert.equal(o.parts.length,3)
    pass(1.1)
    pass(1.979)
    assert.equal(o.parts.length,2)
    assert(!counts().floe)
    lift.push(bodies()[0].vy)
    pass(1.98)
    pass(1.98)
    assert(o.hit && bodies().length===3 && counts().floe===1)
  }
  assert(lift[0]>lift[1])
})

test('A foot pulse reaches the moving melt pond first and immediately removes its support',()=>{
  const {o,p,world,wave,start,tick,counts}=setup()
  start(-3.45,-.08)
  tick(12)
  assert(floeDistance(o.parts[0],p)<1e-5 && floeDistance(o.parts[1],p)>2)
  Object.assign(p,{game:364,v:pace(364,3).v})
  wave.pushOff(world,p,p,1.3,1)
  tick(1)
  assert(p.air>0 && world.height(p.x,p.z)===0 && o.parts.length===2)
  wave.pushOff(world,p,p,14,1)
  tick(16)
  assert(o.hit && counts().floe===1)
})

test('Foot chips start at deck height and fall to the surrounding ice when they clear the rim',()=>{
  const {p,wave,world,start}=setup()
  start(-3.46,-.08)
  const {ice,cracks}=wave.impacts
  p.running=true
  p.v=49
  ice.foot(world,p,{footContact(v){v.set(p.x,p.y,p.z);return true}},true,.31,false)
  const {supportY}=ice.mesh.geometry.attributes
  assert(ice.next>0 && !cracks.next)
  let free=false
  for(let i=0;i<ice.next;i++){
    assert(Math.abs(supportY.getX(i)-p.y)<1e-5)
    if(!supportY.getY(i))free=true
  }
  assert(free)
})
