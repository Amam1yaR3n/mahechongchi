import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally } from '../src/destruction.js'
import { pace } from '../src/rules.js'
import { GRAVITY, faultDistance } from '../src/terrain.js'
import { bubbleFilm, bubblePool, bubbleDistance, bubbleShape, drawBubble, popBubble } from '../src/magma-bubble.js'

function sample(reduced=false){
  const p={x:29.61,y:0,z:-1151.63,age:6,yaw:0,v:30,game:45,peak:0,fall:0,air:0,shake:0}
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  world.refresh(p,6)
  const o=world.at(p.x,p.z).bubble,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  function phase(t){wave.time=2*o.period-o.phase+t}
  phase(-.43)
  function cross(kmh,x=0,y=0){
    Object.assign(p,{x:o.x+x,y,z:o.z+7,air:y,peak:0,fall:0})
    assert(move(0,-1,14,kmh))
    assert(!p.blocked)
  }
  return {p,o,wave,world,cross,phase,counts:tally.counts}
}

function render(o,time,reduced=false,far=false){
  const items=[]
  drawBubble({put(type,x,y,z,w,h,d,color,yaw,pitch){
    const matrix=this.transform?.clone()
    if(matrix)assert(matrix.determinant()>0 && matrix.elements.every(Number.isFinite))
    assert([x,y,z,w,h,d].every(Number.isFinite) && w>0 && h>0 && d>0)
    items.push({type,x,y,z,w,h,d,color,yaw,pitch,matrix})
  }},o,time,reduced,false,far)
  return items
}

test('The faceted film and pool are closed, with a continuous tear running from the crown to the foot',()=>{
  for(const g of [bubbleFilm,bubblePool]){
    const {position,releaseTime}=g.attributes,edges=new Map(),times=new Map()
    for(let i=0;i<position.count;i+=3){
      const v=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      assert(new Triangle(...v).getArea()>.000001)
      for(let j=0;j<3;j++){
        const point=v[j].toArray().join()
        const edge=point+'|'+v[(j+1)%3].toArray()
        edges.set(edge,(edges.get(edge)??0)+1)
        if(g!==bubbleFilm)continue
        const t=releaseTime.getX(i+j)
        if(times.has(point))assert.equal(t,times.get(point))
        times.set(point,t)
        if(v[j].y===1)assert.equal(t,0)
        if(!v[j].y)assert(t>.8)
      }
    }
    for(const [edge,n] of edges){
      assert.equal(n,1)
      assert.equal(edges.get(edge.split('|').reverse().join('|')),1)
    }
  }
})

test('Bubbles grow only over primordial faults with a clear perimeter and their own timing',()=>{
  const a=generate(0,-12,6).bubble,b=generate(0,-12,6).bubble
  for(const k of ['x','y','z','yaw','s','period','phase'])assert.equal(a[k],b[k])
  for(let age=0;age<6;age++)assert(!generate(0,-12,age).bubble)
  const periods=new Set()
  for(let i=-13;i<=13;i++)for(let j=-13;j<=13;j++){
    const t=generate(i,j,6),o=t.bubble
    if(!o)continue
    periods.add(o.period)
    assert(t.objects.includes(o) && !t.fountain && faultDistance(o.x,o.z)<=.12)
    assert(!t.objects.some(a=>a!==o && Math.hypot(a.x-o.x,a.z-o.z)<.75*a.w+7*o.s))
    assert(!t.columns.some(a=>Math.hypot(a.x-o.x,a.z-o.z)<.59*a.w+6*o.s))
    assert(!t.giants?.some(a=>Math.hypot(a.x-o.x,a.z-o.z)<a.radius+7*o.s))
  }
  assert(periods.size>30)
})

test('An idle bubble opens, empties and reinflates without a destruction credit or invisible obstacle',()=>{
  const {o,wave,p,world,phase,cross,counts}=sample()
  const full=bubbleShape(o,wave.time,false)
  wave.update(world,p,.51,0,false)
  const rim=render(o,wave.time).find(a=>a.type==='bubbleFilm')
  assert(rim.color>0 && rim.matrix.elements[5]<full.h)
  assert(!bubbleShape(o,wave.time,false))
  assert.equal(bubbleDistance(o,p,wave.time,false),Infinity)
  cross(900)
  assert(!o.hit)
  phase(.84)
  assert.deepEqual(render(o,wave.time).map(a=>a.type),['bubblePool'])
  phase(1.6)
  assert(bubbleShape(o,wave.time,false).h<full.h*.33)
  cross(200,2.3)
  assert(!o.hit)
  phase(o.period-.43)
  assert(Math.abs(full.h-bubbleShape(o,wave.time,false).h)<1e-7)
  assert(!counts().magmaBubble)
})

test('A slow skim compresses the silhouette and shifts the same upper facets used for contact',()=>{
  const {o,wave,cross,counts}=sample()
  const point={x:o.x,y:o.y+2.75,z:o.z}
  const t=wave.time
  assert.equal(bubbleDistance(o,point,t,false),0)
  cross(79,1.9)
  assert(!o.hit && o.flex)
  const form=bubbleShape(o,t+.12,false)
  const film=render(o,t+.12).find(a=>a.type==='bubbleFilm')
  assert(form.z<-.9 && form.h<2.6)
  assert.deepEqual(film.matrix.elements.slice(4,7),[form.x,form.h,form.z])
  assert(bubbleDistance(o,point,t+.12,false)>0)
  assert.equal(bubbleDistance(o,{...point,y:1.5,z:o.z-2.6},t+.12,false),0)
  assert(bubbleDistance(o,{...point,y:1.5,z:o.z+2.6},t+.12,false)>0)
  assert(!counts().magmaBubble)
})

test('A stride can burst a live film once, clearing the pool, with no contact above the crown',()=>{
  const {o,wave,cross,counts}=sample()
  cross(80,0,5)
  cross(80,3.7)
  assert(!o.hit)
  cross(80)
  assert(o.hit && o.burst.dz===-1)
  assert(!popBubble(wave,o,1,0,false))
  assert.equal(counts().magmaBubble,1)
  assert(!bubbleShape(o,wave.time,false))
  assert(render(o,wave.time+.1).some(a=>a.type==='bubbleFilm'))
  assert(!render(o,wave.time+.25).some(a=>a.type==='bubbleFilm'))
  assert(!render(o,wave.time+1.3).length)
  assert(!render(o,wave.time+o.period).length)
})

test('Droplets leave the actual torn vertices, follow gravity and carry the direction of impact',()=>{
  const {o,wave,cross}=sample()
  cross(80)
  const film=render(o,wave.time).find(a=>a.type==='bubbleFilm')
  const {position,releaseTime}=bubbleFilm.attributes
  const drops=t=>render(o,wave.time+t).filter(a=>a.type==='meltBead')
  const dt=.001,at=.24
  const before=drops(at-dt),after=drops(at+dt),now=drops(at)
  assert(now.length>20)
  let zSpeed=0
  for(const a of now){
    const b=before.find(b=>b.w===a.w),c=after.find(c=>c.w===a.w)
    assert(b && c)
    assert(Math.abs(b.y+c.y-2*a.y+GRAVITY*dt*dt)<1e-7)
    assert(Math.abs(b.x+c.x-2*a.x)<1e-7 && Math.abs(b.z+c.z-2*a.z)<1e-7)
    zSpeed+=(c.z-b.z)/(2*dt)
    let best=Infinity
    for(let j=0;j<position.count;j++){
      const u=releaseTime.getX(j),age=at-.23*u
      if(age<0)continue
      const v=new Vector3().fromBufferAttribute(position,j)
      v.x*=1+.22*u
      v.z*=1+.22*u
      const y=v.y
      v.y*=1-.83*u
      v.applyMatrix4(film.matrix)
      v.z-=u*o.s*(1-u)*y
      const start=new Vector3(a.x,a.y,a.z)
      for(const k of ['x','y','z'])start[k]-=age*(c[k]-b[k])/(2*dt)
      start.y-=GRAVITY*age*age*.5
      best=Math.min(best,start.distanceTo(v))
    }
    assert(best<1e-5)
  }
  assert(zSpeed/now.length<-6)
  assert(!render(o,wave.time+.24,false,true).some(a=>a.type==='meltBead'))
})

test('A near-ground bow wave pops inflated films from Mach 1.1 and passes above a low film',()=>{
  const {p,o,wave,world,phase,counts}=sample()
  p.x=o.x-4
  p.z=o.z+12
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,6).v})
    wave.update(world,p,1/60,1,false)
  }
  pass(1.099)
  assert(!o.hit)
  phase(1.41)
  p.y=p.air=3
  pass(1.1)
  assert(!o.hit)
  phase(-.48)
  p.y=p.air=0
  pass(1.1)
  assert(o.hit && counts().magmaBubble===1)
})

test('Relaunch reaches a live film in transit and reduced motion uses fewer droplets for the same score',()=>{
  const counts=[]
  for(const reduced of [false,true]){
    const s=sample(reduced),{o,wave,world,p}=s
    Object.assign(p,{x:o.x,z:o.z+15,game:364,v:pace(364,6).v})
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,reduced)
    assert(!o.hit)
    wave.update(world,p,.23,0,reduced)
    assert(o.hit && s.counts().magmaBubble===1)
    counts.push(render(o,wave.time+.23,reduced).filter(a=>a.type==='meltBead').length)
  }
  assert(counts[1]>0 && counts[1]<counts[0])
})
