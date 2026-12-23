import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally } from '../src/destruction.js'
import { pace } from '../src/rules.js'
import { elevation, faultDistance, GRAVITY } from '../src/terrain.js'
import { fountainGeometry, fountainHit, drawFountain, pulse, breakFountain, bendFountain } from '../src/lava-fountain.js'

function sample(reduced=false){
  const p={x:15.53,y:0,z:-1070,age:6,yaw:0,v:46,game:90,peak:0,fall:0,air:0,shake:0}
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  world.refresh(p,6)
  const o=world.at(p.x,p.z).fountain,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
  function start(u,v=10,y=0){
    Object.assign(p,{x:o.x+(u*c+v*sn)*o.s,z:o.z+(v*c-u*sn)*o.s,y,air:y,blocked:false})
  }
  function cross(u,kmh,y=0){
    start(u,10,y)
    return move(-sn,-c,20*o.s,kmh)
  }
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,6).v})
    wave.update(world,p,1/60,1,reduced)
  }
  return {p,o,wave,world,cross,start,pass,counts:tally.counts}
}

function render(o,time,reduced=false){
  const items=[]
  drawFountain({put(type,x,y,z,w,h,d,color){
    const matrix=this.transform?.clone()
    if(matrix)assert(matrix.determinant()>0 && matrix.elements.every(Number.isFinite))
    assert([x,y,z,w,h,d].every(Number.isFinite) && w>0 && h>0 && d>0)
    items.push({type,x,y,z,w,h,d,color,matrix})
  }},o,time,reduced)
  return items
}

test('All six banks are closed and carry a hotter face towards the molten pool',()=>{
  assert.equal(Object.keys(fountainGeometry).length,6)
  for(const g of Object.values(fountainGeometry)){
    const {position,scoria}=g.attributes,edges=new Map()
    assert.equal(position.count,scoria.count)
    assert(scoria.array.every(Number.isFinite))
    let cold=0,hot=0
    for(let i=0;i<position.count;i+=3){
      const v=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      assert(new Triangle(...v).getArea()>.001)
      for(let j=0;j<3;j++){
        const edge=v[j].toArray()+'|'+v[(j+1)%3].toArray()
        edges.set(edge,(edges.get(edge)??0)+1)
        if(scoria.getX(i+j)>.62)hot++
        if(scoria.getX(i+j)<.1)cold++
      }
    }
    assert(cold && hot)
    for(const [e,n] of edges){
      assert.equal(n,1)
      assert.equal(edges.get(e.split('|').reverse().join('|')),1)
    }
  }
})

test('Fountains sit on primordial fissures with two unobstructed approaches',()=>{
  assert.deepEqual(generate(0,-11,6).fountain.parts,generate(0,-11,6).fountain.parts)
  for(let age=0;age<6;age++)assert(!generate(0,-11,age).fountain)
  let n=0,solo=0
  for(let i=-16;i<=16;i++)for(let j=-16;j<=16;j++){
    const t=generate(i,j,6),o=t.fountain
    if(!o)continue
    n++
    if(!t.columns.length && !t.iron && !t.giants?.length)solo++
    assert(t.objects.includes(o) && faultDistance(o.x,o.z)<=.094)
    assert(!t.columns.some(a=>Math.hypot(a.x-o.x,a.z-o.z)<a.w*.57+9*o.s))
    assert(!t.objects.some(a=>a!==o && Math.hypot(a.x-o.x,a.z-o.z)<.73*a.w+8*o.s))
    assert(!t.giants?.some(a=>Math.hypot(a.x-o.x,a.z-o.z)<a.radius+9*o.s))
    const c=Math.cos(o.yaw),sn=Math.sin(o.yaw)
    for(const side of [-1,1]){
      const x=o.x+sn*side*7,z=o.z+c*side*7
      assert(!fountainHit(o,{x,z,y:o.y},-sn*side,-c*side,14))
    }
    for(const [name,x,y,z,s] of o.parts){
      const pos=fountainGeometry[name].attributes.position
      for(let k=0;k<pos.count;k++){
        const Y=y+s*pos.getY(k)
        if(Y>o.y)continue
        const u=x+s*(c*pos.getX(k)+sn*pos.getZ(k)),v=z+s*(c*pos.getZ(k)-sn*pos.getX(k))
        assert(Y<elevation(t.land,u,v))
      }
    }
  }
  assert(n>45 && solo>0)
})

test('A stationary runner sees a main pulse, delayed crest, smaller pulse and a quiet pool',()=>{
  const {o,p,world,wave}=sample()
  const time=u=>(1-o.phase+u)*o.period
  assert.equal(pulse(o,time(.32)),1)
  assert(pulse(o,time(.7))>.25 && pulse(o,time(.7))<.4)
  assert.deepEqual(render(o,time(.99)).map(a=>a.type),['meltPool'])
  const peak=render(o,time(.44)),low=render(o,time(.44),true)
  const height=items=>Math.max(...items.map(a=>a.y))
  assert(height(peak)>height(render(o,time(.2)))+6)
  assert(height(peak)>height(low) && peak.length>low.length)
  const streams=peak.filter(a=>a.matrix)
  assert(streams.length>12)
  for(let i=0;i<4;i++){
    const a=streams[i].matrix.elements,b=streams[i+1].matrix.elements
    for(let k=0;k<3;k++)assert(Math.abs(a[12+k]+a[4+k]-b[12+k])<1e-6)
    assert.equal(a[10],b[0])
  }
  wave.time=time(.44)
  world.draw(p,0)
  assert(world.traffic.types.meltRun.count>0 && world.traffic.types.meltPool.count>0)
})

test('The two gaps allow a through-run at any speed, and a single sweep bends the flowing lava once',()=>{
  const {o,wave,cross,counts}=sample()
  assert(cross(0,2000,6))
  assert(!o.wind)
  assert(cross(0,45))
  const wind=o.wind
  assert(wind && wave.chips.some(b=>b.type==='meltBead' && b.gravity===GRAVITY))
  assert(cross(0,2000))
  assert.equal(o.wind,wind)
  assert.equal(o.parts.length,6)
  assert.deepEqual(counts(),{})
})

test('The contacted rock detaches at 440 km/h and leaves a real gap at the outer edge',()=>{
  const {o,wave,world,p,cross,counts}=sample()
  assert(!cross(4.65,439.99))
  assert.equal(o.parts.length,6)
  world.draw(p,0)
  const before=world.ground.types.fountainBank4.count
  assert(cross(4.65,440))
  assert(o.parts.length===5 && !o.hit && world.dirty)
  assert.equal(wave.blocks.filter(b=>fountainGeometry[b.type] && b.life>0).length,1)
  assert(cross(4.65,15))
  world.draw(p,0)
  assert.equal(world.ground.types.fountainBank4.count,before-1)
  assert.deepEqual(counts(),{})
})

test('Removing the two banks in separate passes or shattering them at 990 counts exactly once',()=>{
  for(const kmh of [989.99,990]){
    const {o,wave,cross,counts}=sample()
    assert(cross(-2.35,kmh))
    if(kmh<990){
      assert(!o.hit && o.parts.length===3 && !counts().fountain)
      assert(cross(2.35,kmh))
    }
    assert(o.hit && !o.parts.length)
    assert(!breakFountain(wave,o,0,-1,false,true))
    assert.deepEqual(counts(),{fountain:1})
  }
})

test('Airborne parcels preserve their ballistic paths through deflection and shutoff',()=>{
  const {o,wave}=sample()
  const time=wave.time=(1.44-o.phase)*o.period,dt=.003
  const particles=t=>render(o,t).filter(a=>a.type==='meltBead' && a.y>7)
  const before=particles(time-dt),at=particles(time)
  assert(bendFountain(wave,o,1,0,false))
  assert(breakFountain(wave,o,0,-1,false,true))
  const after=particles(time+dt)
  let checked=0
  for(const a of at){
    const b=before.find(b=>b.w===a.w),c=after.find(c=>c.w===a.w)
    if(!b || !c)continue
    assert(Math.abs(b.y+c.y-2*a.y+GRAVITY*dt*dt)<1e-7)
    assert(Math.abs(b.x+c.x-2*a.x)<1e-7 && Math.abs(b.z+c.z-2*a.z)<1e-7)
    checked++
  }
  assert(checked>2)
  assert.equal(render(o,time+1.81).length,0)
})

test('Passing pressure bends, strips the windward bank and collapses the vent at successive thresholds',()=>{
  const {o,p,pass,counts}=sample()
  p.x=o.x-6
  p.z=o.z+12
  pass(1.099)
  assert(!o.wind)
  pass(1.1)
  assert(o.wind && o.parts.length===6)
  pass(2.199)
  assert.equal(o.parts.length,6)
  pass(2.2)
  assert(o.parts.length>0 && o.parts.length<6 && o.parts.every(a=>a[1]>o.x))
  pass(5.499)
  assert(!counts().fountain)
  pass(5.5)
  assert(o.hit && counts().fountain===1)
})

test('Relaunch reaches the pool in stages and reduced motion leaves the same score with fewer particles',()=>{
  const amounts=[]
  for(const [z,reduced] of [[27,false],[25,false],[10,false],[10,true]]){
    const {p,o,wave,world,counts}=sample(reduced)
    Object.assign(p,{x:o.x,z:o.z+z,game:364,v:pace(364,6).v})
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,reduced)
    assert(!o.wind && !o.hit)
    wave.update(world,p,.23,0,reduced)
    if(z===27)assert(o.wind && o.parts.length===6)
    else if(z===25)assert(!o.hit && o.parts.length<6 && !counts().fountain)
    else{
      assert(o.hit && counts().fountain===1)
      amounts.push(wave.chips.filter(b=>b.type==='meltBead' && b.life>0).length)
      for(let i=0;i<90;i++)wave.update(world,p,1/60,0,reduced)
      assert(!wave.blocks.some(b=>fountainGeometry[b.type] && b.life>0))
      world.refresh(p,5)
      assert(!wave.fragments.some(b=>b.life>0))
    }
  }
  assert(amounts[1]<amounts[0])
})
