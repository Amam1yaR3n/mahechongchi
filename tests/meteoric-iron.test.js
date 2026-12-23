import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Vector3, Triangle } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally } from '../src/destruction.js'
import { ironGeometry, ironHit, ironDistance, breakIron, fallIron } from '../src/meteoric-iron.js'
import { pace } from '../src/rules.js'
import { elevation } from '../src/terrain.js'

function sample(reduced=false){
  const p={x:0,y:0,z:-291,age:6,yaw:0,v:48,game:101,peak:0,fall:0,air:0,shake:0}
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  world.refresh(p,6)
  const o=world.at(p.x,p.z).iron,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  function start(x=0,z=12,y=0){
    Object.assign(p,{x:o.x+x,z:o.z+z,y,air:y,blocked:false})
  }
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,6).v})
    wave.update(world,p,1/60,1,reduced)
  }
  return {p,o,wave,world,start,move,pass,counts:tally.counts}
}

test('Every iron fragment is closed and its nickel bands use the coordinates of the unbroken mass',()=>{
  const o=generate(0,-3,6).iron,c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  const seams=new Map()
  for(const [name,x,y,z,s] of o.parts){
    const {position,grain}=ironGeometry[name].attributes,edges=new Map()
    const centre=new Vector3((x-o.x)*c-(z-o.z)*sn,y-o.y,(x-o.x)*sn+(z-o.z)*c).divideScalar(s)
    assert.equal(position.count,grain.count)
    let volume=0
    for(let i=0;i<position.count;i+=3){
      const v=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      assert(new Triangle(...v).getArea()>.00001)
      for(let j=0;j<3;j++){
        const edge=v[j].toArray()+'|'+v[(j+1)%3].toArray()
        edges.set(edge,(edges.get(edge)??0)+1)
        const original=new Vector3().fromBufferAttribute(grain,i+j)
        assert(v[j].clone().add(centre).distanceTo(original)<.000001)
        if(grain.getW(i+j)===1){
          const key=original.toArray().join(',')
          if(!seams.has(key))seams.set(key,new Set())
          seams.get(key).add(name)
        }
      }
      volume+=v[0].dot(v[1].cross(v[2]))/6
    }
    assert(volume>20)
    for(const [edge,n] of edges){
      assert.equal(n,1)
      assert.equal(edges.get(edge.split('|').reverse().join('|')),1)
    }
  }
  assert([...seams.values()].filter(set=>set.size>1).length>20)
})

test('Primordial iron stays buried, clear of columns, rocks, falling meteors and the starting lane',()=>{
  assert.deepEqual(generate(0,-3,6).iron.parts,generate(0,-3,6).iron.parts)
  for(let age=0;age<6;age++)assert(!generate(0,-3,age).iron)
  let n=0,alone=0
  for(let i=-15;i<=15;i++)for(let j=-15;j<=15;j++){
    const t=generate(i,j,6),o=t.iron
    if(!o)continue
    n++
    if(!t.columns.length && !t.giants?.length)alone++
    assert(t.objects.includes(o) && t.kind!=='desert' && Math.hypot(o.x,o.z-33)>=14*o.s)
    assert(!t.columns.some(a=>Math.hypot(a.x-o.x,a.z-o.z)<.56*a.w+9*o.s))
    assert(!t.giants?.some(a=>Math.hypot(a.x-o.x,a.z-o.z)<a.radius+10*o.s))
    assert(!t.objects.some(a=>a!==o && Math.hypot(a.x-o.x,a.z-o.z)<.75*a.w+7*o.s))
    const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
    for(const [name,x,y,z,s] of o.parts){
      const p=ironGeometry[name].attributes.position
      for(let k=0;k<p.count;k++)if(y+s*p.getY(k)<o.y-s*1.28){
        const X=x+s*(c*p.getX(k)+sn*p.getZ(k)),Z=z+s*(c*p.getZ(k)-sn*p.getX(k))
        assert(y+s*p.getY(k)<elevation(t.land,X,Z))
      }
    }
  }
  assert(n>70 && alone>0)
})

test('The swept silhouette follows the lean of the metal even far above its buried foot',()=>{
  const {o,p,start}=sample()
  start(5)
  assert.equal(ironHit(o,p,0,-1,24),null)
  start(5,12,7)
  assert.equal(ironHit(o,p,0,-1,24).part[0],'ironCrown')
  start(-5,12,7)
  assert.equal(ironHit(o,p,0,-1,24),null)
  start(4,12,o.h+.2)
  assert.equal(ironHit(o,p,0,-1,24),null)
})

test('A graze peels only the touched lip at 880 km/h and the new gap stays open',()=>{
  const {o,p,start,move,wave,world,counts}=sample()
  start(-5)
  assert(!move(0,-1,24,879.99))
  assert(o.parts.length===5 && wave.impacts.sparks.mesh.visible)
  start(-5)
  world.draw(p,0)
  const before=world.ground.types.ironLip.count
  assert(move(0,-1,24,880))
  assert(!o.hit && o.parts.length===4 && world.dirty)
  assert(!o.parts.some(a=>a[0]==='ironLip'))
  start(-5)
  assert.equal(ironHit(o,p,0,-1,24),null)
  assert(move(0,-1,24,30))
  world.draw(p,0)
  assert.equal(world.ground.types.ironLip.count,before-1)
  assert.deepEqual(counts(),{})
})

test('The exposed core blocks below 1540 km/h and breaking it accounts for the mass only once',()=>{
  const {o,p,start,move,wave,counts}=sample()
  start()
  assert(!move(0,-1,24,1539.99))
  assert(!o.hit && !o.parts.some(a=>a[0]==='ironFlake'))
  assert(!ironHit(o,p,0,-1,1).loose)
  assert.deepEqual(counts(),{})
  assert(move(0,-1,1,1540))
  assert(o.hit && o.parts.length===0 && !breakIron(wave,o,0,-1,false,true))
  assert.deepEqual(counts(),{iron:1})
  const flying=wave.blocks.filter(b=>ironGeometry[b.type] && b.life>0)
  assert.equal(new Set(flying.map(b=>b.type)).size,5)
  assert(flying.find(b=>b.type==='ironHeel').delay>flying.find(b=>b.type==='ironPoint').delay)
})

test('The air front strips the near side at Mach 3.3 before freeing the rest at Mach 11',()=>{
  const {o,start,pass,counts}=sample()
  start(-5,12)
  pass(3.299)
  assert.equal(o.parts.length,5)
  pass(3.3)
  const left=o.parts.length
  assert(left<5 && left>=3 && !o.hit)
  assert(!o.parts.some(a=>a[0]==='ironLip'))
  pass(10.999)
  assert.equal(o.parts.length,left)
  assert(!counts().iron)
  pass(11)
  assert(o.hit && counts().iron===1)
})

test('Relaunch only releases plates in range, while a close one releases the core',()=>{
  for(const [x,z,left] of [[-10,26,4],[0,27,3],[0,28,5],[0,12,0]]){
    const {o,p,wave,world,start,counts}=sample()
    start(x,z)
    Object.assign(p,{game:364,v:pace(364,6).v})
    assert(ironDistance(o,p)>2)
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,false)
    assert.equal(o.parts.length,5)
    wave.update(world,p,.23,0,false)
    assert.equal(o.parts.length,left)
    if(left){
      assert(!o.hit && !counts().iron)
      if(left===4){
        assert(!o.parts.some(a=>a[0]==='ironLip'))
        assert(o.parts.some(a=>a[0]==='ironFlake'))
      }
    }else assert(o.hit && counts().iron===1)
  }
})

test('The rotating pieces strike the terrain, shed chips and clear on transition even in reduced motion',()=>{
  const amounts=[]
  for(const reduced of [false,true]){
    const {o,p,start,move,wave,world,counts}=sample(reduced)
    start(3.5)
    assert(move(0,-1,24,1540))
    assert(o.hit && counts().iron===1)
    assert.equal(wave.impacts.sparks.mesh.visible,!reduced)
    const blocks=wave.blocks.filter(b=>ironGeometry[b.type] && b.life>0)
    let first=0,second=0
    for(let j=0;j<114;j++){
      const count=blocks.filter(b=>b.life>0 && !b.bounce).length
      wave.update(world,p,1/60,0,reduced,kind=>{if(kind==='basaltDrop')second++})
      first=Math.max(first,count)
    }
    assert(first>0 && second>5 && blocks.every(b=>b.life<=0))
    amounts.push(wave.chips.filter(b=>b.type==='stone').length)
    world.refresh(p,5)
    assert(!wave.fragments.some(b=>b.life>0))
  }
  assert(amounts[0]>amounts[1])
})

test('On a slope the uphill edge makes contact even when the lowest corner still clears the ground',()=>{
  const {o,wave}=sample()
  breakIron(wave,o,0,-1,false,true)
  const b=wave.blocks.find(b=>b.type==='ironCrown')
  const {position}=ironGeometry[b.type].attributes
  const slope={height:(x,z)=>.85*(x-b.x)+.4*(z-b.z)}
  let first=-Infinity,low=Infinity,below
  for(let i=0;i<position.count;i++){
    const v=new Vector3().fromBufferAttribute(position,i).multiplyScalar(b.w)
    const contact=slope.height(b.x+v.x,b.z+v.z)-v.y
    if(v.y<low){low=v.y;below=contact}
    first=Math.max(first,contact)
  }
  assert(first>below+.1)
  Object.assign(b,{y:first+.02,yaw:0,spin:0,vy:-12})
  assert(!fallIron(wave,slope,b,false))
  b.y=first-.02
  const hit=fallIron(wave,slope,b,false)
  assert(hit && Math.abs(b.y-first)<.00001 && b.vy>0)
  assert.equal(hit.y,slope.height(hit.x,hit.z))
})
