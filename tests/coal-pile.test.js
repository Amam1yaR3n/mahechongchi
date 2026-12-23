import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { directKmh } from '../src/impact-speed.js'
import { pace } from '../src/rules.js'
import { pileContact, pileDistance, strikePile } from '../src/coal-pile.js'
import { bank, crown, left, right, pileParts, pileGeometry, drawCoalPile, drawPileEffects } from '../src/coal-pile-model.js'

function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:1,x:0,y:0,z:0,yaw:Math.PI,v:32,game:48,peak:0,air:0,fall:0,shake:0}
  world.refresh(p,1)
  const o=world.at(0,0).coalPile,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  function cross(kmh,z,y=0,side=1,length=8){
    Object.assign(p,{x:o.x-4*side*o.front,z:o.z+z*o.front,y,air:y,fall:0,blocked:false})
    return move(side*o.front,0,length,kmh)
  }
  const tick=(dt,dist=0)=>wave.update(world,p,dt,dist,reduced)
  p.x=o.x;p.z=o.z-4
  return {o,p,world,wave,cross,tick,counts:tally.counts}
}

test('Roadside heaps leave a free curb and never share the rolling or loading apron of another installation',()=>{
  const faces=new Set()
  let n=0,joint=0
  for(let i=-18;i<=18;i++)for(let j=-18;j<=18;j++){
    const tile=generate(i,j,1),o=tile.coalPile
    if(!o)continue
    assert(tile.kind==='city'&&tile.objects.includes(o))
    assert.equal(destructionKind(o),'coalPile')
    assert.equal(directKmh(o),220)
    assert((tile.z-o.z)*o.front-o.d/2>10.275)
    assert(Math.abs(o.x-tile.x)-o.w/2>23)
    for(const a of tile.objects)if(a!==o){
      assert(Math.abs(a.x-o.x)>(a.w+o.w)/2+.18||Math.abs(a.z-o.z)>(a.d+o.d)/2+.18)
    }
    for(const a of [tile.waterTower,tile.boiler,tile.barrel])if(a)
      assert(a.front!==o.front||(a.x-tile.x)*(o.x-tile.x)<0)
    const p={x:o.x-4*o.front,z:o.z+o.front*1.78,y:0}
    assert.equal(pileContact(o,p,8*o.front,0).group,left)
    n++;faces.add(o.front)
    if(tile.movers.some(m=>m.type==='coalWagon'))joint++
  }
  assert(n>60&&joint>0&&faces.size===2)
  for(const age of [0,2,3,4,5,6])assert(!generate(0,0,age).coalPile)
})

test('The shovel and both grades of angular coal have solid nondegenerate faces inside the placement envelope',()=>{
  for(const g of Object.values(pileGeometry)){
    const {normal,position}=g.attributes
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3)
      assert(new Triangle(...[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))).getArea()>1e-8)
  }
  const o=generate(0,0,1).coalPile
  assert.equal(pileParts.filter(p=>p.type==='coalSpade').length,1)
  assert.equal(pileParts.filter(p=>p.type==='coalBlock'||p.type==='coalShard').length,74)
  for(const p of pileParts){
    assert(p.bottom>=-1e-7&&p.top<=o.h)
    assert(p.bounds[0][0]>=-o.w/2&&p.bounds[0][1]<=o.w/2)
    assert(p.bounds[1][0]>=-o.d/2&&p.bounds[1][1]<=o.d/2)
  }
})

test('A glancing pass clears the contacted shoulder at 55 km/h, preserving the shovel on the opposite side',()=>{
  const {o,cross,counts}=setup()
  assert(!cross(54.99,1.78)&&!o.stripped)
  assert(cross(55,1.78,0,1,3.4))
  assert.equal(o.stripped,left)
  assert(cross(5,1.78,0,1,3.4))
  assert(!cross(5,1.78,0,-1,3.4))
  assert(cross(55,1.78,0,-1,3.4))
  assert.equal(o.stripped,left|right)
  assert(cross(5,1.78)&&!o.hit)
  assert.deepEqual(counts(),{})
})

test('The crown has a separate airborne cutoff. Empty air above a slope stays passable',()=>{
  const {o,cross,counts}=setup()
  assert(cross(5,0,2.4))
  assert(cross(5,-.45,1.64,1,2.14))
  assert(!cross(109.99,-.45,1.64)&&!o.stripped)
  assert(cross(110,-.45,1.64)&&o.stripped===crown)
  assert(cross(5,-.45,1.64)&&!o.hit)
  assert(!cross(219.99,-.45)&&!counts().coalPile)
  assert(cross(220,-.45)&&o.hit)
  assert.deepEqual(counts(),{coalPile:1})
})

test('Crossing an apron and the bank in a single step stops at the intact bank and never double counts',()=>{
  const {o,p,world,cross,counts}=setup()
  assert(!cross(140,0)&&o.stripped===left)
  assert((p.x-o.x)*o.front<-2.39)
  assert(cross(220,0)&&o.stripped===15)
  assert(!strikePile(world,o,bank,1,0,false))
  assert(cross(5,0)&&counts().coalPile===1)
})

test('The wake clears one shoulder, the crest and the base at Mach 1.1, 1.32 and 1.76',()=>{
  const {o,p,tick,counts}=setup()
  function pass(mach,height=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,1).v,y:height,air:height,yaw:Math.PI/2,z:0})
    tick(1/60,1)
  }
  pass(1.099);pass(4,13)
  assert(!o.stripped)
  pass(1.1)
  assert.equal(o.stripped,right)
  p.x+=.35
  pass(1.319)
  assert.equal(o.stripped,right)
  pass(1.32);pass(1.759)
  assert(o.stripped===(right|crown)&&!o.hit&&!counts().coalPile)
  pass(1.76);pass(3)
  assert(o.hit&&counts().coalPile===1)
})

test('The restart pulse measures the remaining heap after the leading stones have gone',()=>{
  const {o,p,world,wave,tick,counts}=setup()
  Object.assign(p,{game:364,v:pace(364,1).v,x:o.x-.6*o.front,z:o.z+3*o.front})
  const first=pileDistance(o,p)
  strikePile(world,o,left,0,1,false)
  const next=pileDistance(o,p)
  assert(next>first+.24)
  wave.pushOff(world,p,p,first+.03,1)
  tick(.25)
  assert(!o.hit)
  wave.pushOff(world,p,p,next+.08,1)
  for(let i=0;i<16;i++)tick(1/60)
  assert(o.hit&&counts().coalPile===1)
})

function frame(o,t){
  const parts=[]
  const b={opacity:1,put(type){
    if(type==='sandShadow'||type==='stone')return
    assert(this.transform.elements.every(Number.isFinite))
    parts.push({type,matrix:this.transform.clone()})
  }}
  drawCoalPile(b,o)
  if(o.bursts)drawPileEffects(b,o,t)
  assert.equal(b.transform,undefined)
  assert.equal(b.opacity,1)
  return parts
}

test('A second impact preserves every moving piece. Each lump lands on a face, including in reduced motion',()=>{
  for(const reduced of [true,false]){
    const {o,world,wave}=setup(reduced)
    const initial=frame(o,0)
    strikePile(world,o,right,1,0,reduced)
    wave.time=.207
    const before=frame(o,wave.time).slice(-15)
    strikePile(world,o,bank,1,0,reduced)
    const after=frame(o,wave.time)
    assert.deepEqual(after.slice(0,15),before)
    assert.equal(after.length,initial.length)
    const flight=o.bursts.flatMap(e=>e.flight)
    assert.equal(new Set(flight.map(a=>a.p)).size,pileParts.length)
    for(const t of [.44,.69,1.06,1.78]){
      for(const [i,{matrix}] of frame(o,t).entries()){
        const part=flight[i].p
        const ys=part.vertices.map(v=>v.clone().applyMatrix4(matrix).y)
        const low=Math.min(...ys)
        assert(low>=-1e-6)
        if(t===1.78&&part.type!=='box'&&part.type!=='coalSpade'){
          assert(low<=o.y+1e-6)
          assert(ys.filter(y=>y-low<1e-6).length>=3)
        }
      }
    }
    assert.deepEqual(frame(o,2.45),[])
  }
})
