import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3, Matrix4 } from 'three'
import { World, generate } from '../src/world.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { directKmh } from '../src/impact-speed.js'
import { pace } from '../src/rules.js'
import { stallContact, stallDistance, strikeStall } from '../src/market-stall.js'
import { canvas, frame, trays, everything, stallParts, stallGeometry, drawStall, drawStallEffects } from '../src/market-model.js'

function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:2,x:0,y:0,z:0,yaw:0,v:25,game:36,peak:0,air:0,fall:0,shake:0}
  world.refresh(p,2)
  const o=world.at(0,0).stall,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  function cross(kmh,z,y=0,length=8){
    Object.assign(p,{x:o.x-4,z:o.z+z,y,blocked:false,air:y,fall:0})
    return move(1,0,length,kmh)
  }
  function approach(kmh,x=0,length=4){
    Object.assign(p,{x:o.x+x,z:o.z+4,y:0,air:0,blocked:false})
    return move(0,-1,length,kmh)
  }
  function pass(mach,y=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,2).v,x:o.x+1.3,z:0,y,air:y,yaw:0})
    wave.update(world,p,1/60,1,reduced)
  }
  return {world,o,p,wave,cross,approach,pass,counts:tally.counts}
}
function pose(o,t){
  const parts=[]
  const b={opacity:.73,transform:null,put(type,x,y,z,w,h,d){
    if(type==='sandShadow')return
    assert(this.transform.elements.every(Number.isFinite))
    const m=this.transform.clone().multiply(new Matrix4().makeTranslation(x,y,z))
    parts.push({type,m,w,h,d})
  }}
  drawStall(b,o)
  assert.equal(b.transform,null)
  if(o.bursts)drawStallEffects(b,o,t)
  assert.equal(b.transform,null)
  assert.equal(b.opacity,.73)
  return parts
}

test('One stall fits between the two houses and the curb on either side of an ancient street',()=>{
  const faces=new Set()
  let n=0,cart=0,horse=0
  for(let i=-13;i<=13;i++)for(let j=-13;j<=13;j++){
    const tile=generate(i,j,2),o=tile.stall
    assert.equal(tile.objects.filter(a=>a.type==='stall').length,o?1:0)
    if(!o)continue
    assert.equal(tile.kind,'city')
    assert.equal(destructionKind(o),'stall')
    assert.equal(directKmh(o),180)
    assert((tile.z-o.z)*o.front-o.d/2>10.3)
    assert(Math.abs(o.x-tile.x)-o.w/2>28)
    for(const a of tile.objects)if(a!==o){
      assert(Math.abs(o.x-a.x)>(o.w+a.w)/2+.35||Math.abs(o.z-a.z)>(o.d+a.d)/2+.35)
    }
    const hit=stallContact(o,{x:o.x-1.24*o.front,z:o.z+4*o.front,y:0},0,-5*o.front)
    assert.equal(hit.group,trays[0])
    faces.add(o.front)
    n++
    if(tile.oxCart)cart++
    if(tile.horse)horse++
  }
  assert(n>50&&cart&&horse&&faces.size===2)
  for(const age of [0,1,3,4,5,6])assert(!generate(0,0,age).stall)
})

test('The bamboo trays, striped fabric, lanterns and fruit have finite faces inside the stall bounds',()=>{
  const o=generate(0,0,2).stall
  for(const [name,g] of Object.entries(stallGeometry)){
    const {position,pelt,normal}=g.attributes
    assert.equal(position.count,pelt.count)
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3)
      assert(new Triangle(...[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))).getArea()>1e-8,name)
  }
  for(const p of stallParts){
    assert(p.x0>=-o.w/2&&p.x1<=o.w/2)
    assert(p.y0>=0&&p.y1<=o.h)
    assert(p.z0>=-o.d/2&&p.z1<=o.d/2)
  }
  assert.equal(stallParts.filter(p=>p.type==='marketLamp').length,2)
  assert.equal(stallParts.filter(p=>p.type==='marketTray').length,3)
})

test('Only the touched tray spills at 55 km/h, leaving a solid counter and intact neighbours',()=>{
  for(const [i,x] of [-1.24,0,1.24].entries()){
    const {o,approach,p,counts}=setup()
    assert(!approach(54.999,x)&&!o.stripped)
    const start=p.z
    assert(!approach(55,x)&&o.stripped===trays[i])
    assert(p.z<start-.32)
    assert(!o.hit&&!counts().stall)
    const left=pose(o,3)
    assert.equal(left.filter(a=>a.type==='marketTray').length,2)
    assert(!left.some(a=>a.type===['persimmon','marketPear','marketMelon'][i]))
    assert(left.some(a=>a.type==='marketSilk'))
  }
})

test('A fast graze sweeps three trays in order. A ground pass under the projecting hem stays clear',()=>{
  const {o,cross,counts}=setup()
  assert(cross(5,1.713))
  assert(cross(95,1.365))
  assert.deepEqual(o.bursts.map(a=>a.mask),trays)
  assert(cross(5,1.365)&&!o.hit)
  assert(!cross(84.999,1.713,1.17))
  assert(cross(85,1.713,1.17)&&o.stripped===15)
  assert(cross(5,1.713,1.17))
  assert.deepEqual(counts(),{})
})

test('The longer central emblem can catch a jump below the neighbouring tabs',()=>{
  const {o,cross}=setup()
  const query=x=>stallContact(o,{x:o.x+x,y:.7,z:o.z+3},0,-1.42)
  assert.equal(query(0)?.group,canvas)
  assert(!query(1.4))
  const old=o.h
  assert(cross(85,1.73,1.4))
  assert(o.stripped===canvas&&o.h<old)
  assert(!cross(85,0,1.4))
  assert(cross(5,0,3.8))
})

test('Frame collapse starts only the remaining parts, keeps earlier motion and records once',()=>{
  const {world,o,cross,counts,wave}=setup()
  assert(cross(90,1.31,0,2.78))
  assert.equal(o.stripped,trays[0])
  assert(cross(85,1.716,1.18))
  assert(!cross(179.999,0))
  const before=pose(o,.291).filter(p=>p.type==='persimmon')
  wave.time=.291
  assert(cross(180,0)&&o.hit)
  assert.equal(o.stripped,everything)
  assert.deepEqual(o.bursts.map(b=>b.mask),[1,8,22])
  const after=pose(o,.291)
  assert.deepEqual(after.filter(p=>p.type==='persimmon'),before)
  assert.equal(after.length,stallParts.length)
  assert(!strikeStall(world,o,frame,1,0,false))
  assert(cross(5,0)&&counts().stall===1)
  assert(!pose(o,2.8).length)
})

test('The folded canopy stays connected, and reduced motion decreases the travel of rolling fruit',()=>{
  const spread=[]
  for(const reduced of [true,false]){
    const {world,o}=setup(reduced)
    const initial=pose(o,0)
    strikeStall(world,o,frame,1,0,reduced)
    const released=pose(o,0)
    for(const type of ['marketSilk','marketHem','marketLamp','marketTray','marketPear','marketPost']){
      const a=initial.filter(p=>p.type===type),b=released.filter(p=>p.type===type)
      assert.equal(a.length,b.length)
      for(const [i,p] of a.entries())for(const [j,v] of p.m.elements.entries())
        assert(Math.abs(v-b[i].m.elements[j])<1e-6)
    }
    for(let n=0;n<42;n++){
      const parts=pose(o,n/20)
      const fabric=parts.filter(p=>p.type==='marketSilk')
      assert.equal(fabric.length,5)
      for(const [i,a] of fabric.entries()){
        const end=new Vector3(0,0,a.d/2).applyMatrix4(a.m)
        const next=fabric[i+1]??parts.find(p=>p.type==='marketHem')
        const start=new Vector3(0,0,i===4?0:-next.d/2).applyMatrix4(next.m)
        assert(end.distanceTo(start)<1e-6)
      }
    }
    const pos=pose(o,1.84).filter(p=>p.type==='marketPear')
    spread.push(Math.max(...pos.map(a=>a.m.elements[14]-o.z)))
  }
  assert(spread[0]<spread[1]*.8)
})

test('A wake strips one tray, the canopy and the frame at three distinct pressure thresholds',()=>{
  const {o,pass,counts}=setup()
  pass(1.099)
  pass(3,12)
  assert.equal(o.stripped,0)
  pass(1.1)
  pass(1.319)
  assert.equal(o.stripped,trays[2])
  pass(1.32)
  pass(1.649)
  assert.equal(o.stripped,trays[2]|canvas)
  assert(!o.hit&&!counts().stall)
  pass(1.65)
  pass(4)
  assert(o.hit&&counts().stall===1)
})

test('The starting pulse measures only the stall parts still present',()=>{
  const {o,wave,p,world,counts}=setup()
  Object.assign(p,{x:o.x,z:o.z+1.7,game:364,v:pace(364,2).v})
  const street={x:o.x,z:o.z+3.5,y:0},hem=stallDistance(o,street)
  const first=stallDistance(o,p)
  strikeStall(world,o,trays[1],0,1,false)
  const next=stallDistance(o,p)
  assert(next>first+.14)
  assert.equal(stallDistance(o,street),hem) // Higher at long range, the projecting cloth is closer.
  wave.pushOff(world,p,p,first+.01,1)
  wave.update(world,p,.25,0,false)
  assert(!o.hit&&!counts().stall)
  wave.pushOff(world,p,p,next+.05,1)
  wave.update(world,p,.25,0,false)
  assert(o.hit&&counts().stall===1)
})
