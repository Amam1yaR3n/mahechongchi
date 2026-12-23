import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { pace } from '../src/rules.js'
import { elevation } from '../src/terrain.js'
import { directKmh, landLiftMach } from '../src/impact-speed.js'
import { landAnimalDistance, landAnimalHit } from '../src/animal-contact.js'
import { drawBear, bearGeometry } from '../src/bear-model.js'
import { bearReach, bearBounds, lumber } from '../src/cave-bear.js'

const find=t=>t.movers.find(o=>o.type==='caveBear')
function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={x:-68.4,z:73.17,y:0,age:3,yaw:0,v:50,game:111,air:0,fall:0,peak:0,shake:0}
  world.refresh(p,3)
  const o=find(world.at(p.x,p.z)),wave=world.pressure
  const noop=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,noop,noop,noop,reduced)
  function collide(kmh){
    Object.assign(p,{x:o.x,z:o.z-9,y:o.y,yaw:Math.PI,blocked:false,air:0})
    return move(0,1,15,kmh)
  }
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{x:o.x-5,y:o.y,z:o.z+16,game,v:pace(game,3).v,yaw:0})
    wave.update(world,p,1/60,1,reduced)
  }
  function tick(n){
    for(let i=0;i<n;i++){
      world.moveTraffic(p,wave.time)
      wave.update(world,p,1/120,0,reduced)
    }
  }
  return {p,o,wave,world,move,collide,pass,tick,counts:tally.counts}
}

function pose(o){
  const feet=[]
  let head,jaw
  const b={put(k,x,y,z,w,h,d,tint,yaw,rx){
    if(k==='bearPaw')feet.push(new Vector3(x,y,z).applyMatrix4(this.transform))
    if(k==='bearFace')head=this.transform.clone()
    if(k==='bearJaw'){
      assert(this.transform.equals(head))
      jaw=rx
    }
  }}
  drawBear(b,o,true)
  assert.equal(b.transform,null)
  assert.equal(feet.length,4)
  return {feet,head,jaw}
}

test('The hump, muzzle, lower jaw, ears and five-clawed paw have closed shells',()=>{
  for(const [name,g] of Object.entries(bearGeometry)){
    const {position,pelt}=g.attributes,edges=new Set()
    let volume=0
    assert.equal(position.count,pelt.count)
    for(let i=0;i<position.count;i+=3){
      const vs=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      assert(new Triangle(...vs).getArea()>.0001)
      for(let j=0;j<3;j++)edges.add(vs[j].toArray()+'|'+vs[(j+1)%3].toArray())
      volume+=vs[0].dot(vs[1].cross(vs[2]))/6
    }
    assert.equal(edges.size,position.count,name)
    for(const e of edges)assert(edges.has(e.split('|').reverse().join('|')))
    assert(volume>0)
  }
  const pos=bearGeometry.bearPaw.attributes.position,tips=new Set()
  for(let i=0;i<pos.count;i++)if(pos.getZ(i)<-.6)tips.add(pos.getX(i))
  assert.equal(tips.size,5)
})

test('Only ice age clearings have bears, with space for head turns and neighbouring herds',()=>{
  let total=0,solo=0,forest=0
  for(let i=-13;i<=13;i++)for(let j=-13;j<=13;j++){
    const t=generate(i,j,3),o=find(t)
    if(!o)continue
    total++
    if(!t.movers.some(a=>a!==o && a.type!=='person'))solo++
    if(t.kind==='forest')forest++
    assert.equal(destructionKind(o),'caveBear')
    assert(!['sea','desert'].includes(t.kind))
    const r=bearReach*o.size
    assert(t.objects.every(a=>Math.hypot(a.x-o.x,a.z-o.z)>=r+.65*a.w))
    assert(t.movers.every(a=>a===o || Math.hypot(a.x-o.x,a.z-o.z)>=(a.size?7*a.size+10:12)))
    for(const {bounds:{min,max}} of t.peaks)
      assert(o.x<=min.x-r || o.x>=max.x+r || o.z<=min.z-r || o.z>=max.z+r)
    const again=find(generate(i,j,3))
    assert.deepEqual([again.x,again.z,again.yaw,again.phase],[o.x,o.z,o.yaw,o.phase])
  }
  assert(total>30 && solo>5 && forest>5)
  for(const age of [0,1,2,4,5,6])assert(!find(generate(-1,1,age)))
})

test('Rear paws anchor the full stand on a hillside, front paws land before travel resumes',()=>{
  const o=find(generate(-5,-2,3)),{x,z}=o
  Object.assign(o,{phase:0,clock:0,walk:0,rear:0})
  const first=pose(o)
  let highest=0
  for(let i=1;i<=138;i++){
    lumber(o,i/30)
    assert(o.x===x && o.z===z)
    const {feet,head}=pose(o)
    const height=(head.elements[13]-o.y)/o.size
    highest=Math.max(highest,height)
    for(const j of [0,2])assert(feet[j].distanceTo(first.feet[j])<1e-6)
    for(const j of [1,3]){
      const v=feet[j],gap=(v.y-elevation(o.tile.land,v.x,v.z))/o.size
      assert(gap>=-.005)
      if(o.rear>.95)assert(gap>2)
      if(!o.rear)assert(Math.abs(gap)<.001)
    }
  }
  assert(highest>4.76 && !o.rear)
  lumber(o,4.7)
  assert(o.walk>0 && (o.x!==x || o.z!==z))
})

test('During a full stride the planted paw stays down, with the opposite paw swinging forward',()=>{
  const o=find(generate(-1,1,3))
  Object.assign(o,{path:0,phase:7,stride:.2,clock:0,walk:1})
  const before=pose(o).feet
  lumber(o,.06)
  const after=pose(o).feet
  assert(before[2].distanceTo(after[2])<1e-6)
  assert(after[0].y>before[0].y && after[0].distanceTo(before[0])>.1)
})

test('Rising clears a low crossing and moves the head into the same line higher up',()=>{
  const {p,o,move}=setup()
  Object.assign(o,{size:1,yaw:0,phase:0,walk:0,rear:0})
  bearBounds(o)
  const cross=y=>landAnimalHit(o,{x:o.x-4,y,z:o.z-1.48},1,0,8)
  const foot={x:o.x,y:0,z:o.z-12}
  assert(cross(0)>2 && cross(0)<2.7)
  assert.equal(cross(4.6),null)
  const low=landAnimalDistance(o,foot,15)
  o.rear=1
  bearBounds(o)
  assert.equal(cross(0),null)
  assert(cross(4.6)>2.9 && cross(4.6)<3.8)
  assert(landAnimalDistance(o,foot,15)>low+2)
  Object.assign(p,{x:o.x-4,y:0,z:o.z-1.48,yaw:Math.PI/2})
  assert(move(1,0,8,200) && !o.hit && !o.alert)
})

test('A warning is free, a direct launch counts once and returns the same bear to walking',()=>{
  const {o,collide,counts,tick,p}=setup()
  const limit=directKmh(o)
  assert.equal(limit,Math.round(660*Math.sqrt(o.size)))
  assert(!collide(limit-1) && p.blocked && o.alert && !o.flight)
  assert(!counts().caveBear)
  assert(collide(limit) && o.flight.direct && !o.alert)
  tick(176)
  assert(!o.flight && !o.hit && o.walk>0)
  assert(collide(limit))
  assert.equal(counts().caveBear,1)
})

test('The wake opens the jaw before lift, reduced motion dampens both warning and flight',()=>{
  const results=[]
  for(const reduced of [false,true]){
    const {o,pass,tick,counts}=setup(reduced)
    assert.equal(landLiftMach(o),1.76*Math.sqrt(o.size))
    pass(1.099)
    assert(!o.alert)
    pass(1.1)
    tick(43)
    const {jaw}=pose(o)
    assert(o.alert && jaw<0 && o.rear>.14)
    pass(landLiftMach(o)-.001)
    assert(!o.flight && !counts().caveBear)
    pass(landLiftMach(o))
    assert(o.flight && !o.flight.direct && !o.alert)
    let peak=0,landed=false
    for(let i=0;i<165;i++){
      tick(1)
      peak=Math.max(peak,o.y-elevation(o.tile.land,o.x,o.z))
      if(o.flight?.landed){
        landed=true
        assert(!o.rear && !o.flight.tuck)
      }
    }
    assert(landed && !o.hit && !o.flight && counts().caveBear===1)
    results.push({jaw,peak})
  }
  assert(results[0].jaw<results[1].jaw)
  assert(results[0].peak>results[1].peak && results[1].peak>0)
})

test('The restart pulse launches the standing pose once and brings the bear back onto four paws',()=>{
  const {o,p,wave,world,tick}=setup()
  Object.assign(o,{phase:2,rear:1})
  Object.assign(p,{x:o.x,z:o.z-12,game:364,v:pace(364,3).v})
  wave.pushOff(world,p,p,23,1)
  wave.update(world,p,.07,0,false)
  assert(!o.hit)
  wave.update(world,p,.17,0,false)
  assert(o.flight && o.flight.nz>0 && o.flight.rear===1)
  for(const tile of world.tiles.values())tile.movers=tile.movers.filter(a=>a===o || a.type!=='caveBear')
  world.draw(p,wave.time)
  const types=world.traffic.types
  assert.equal(types.bearCoat.count,1)
  assert.equal(types.bearPaw.count,4)
  assert.equal(types.bearEar.count,2)
  assert.equal(types.bearFace.count,1)
  assert.equal(types.bearJaw.count,1)
  tick(225)
  assert(!o.flight && !o.hit && !o.rear)
})
