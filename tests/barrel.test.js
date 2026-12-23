import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { createMovement } from '../src/movement.js'
import { directKmh } from '../src/impact-speed.js'
import { pace } from '../src/rules.js'
import { barrelContact, barrelPose, strikeBarrel, rollBarrel, tipTime, rollTime, rim, arc } from '../src/barrel.js'
import { barrelGeometry, drawBarrel } from '../src/barrel-model.js'

const close=(a,b,eps=1e-6)=>assert(Math.abs(a-b)<eps,`${a} vs ${b}`)
function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={age:1,x:0,y:0,z:0,yaw:Math.PI,v:32,game:48,peak:0,air:0,fall:0,shake:0}
  world.refresh(p,1)
  const o=world.at(0,0).barrel,wave=world.pressure
  const silent=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,silent,silent,silent,reduced)
  function hit(kmh,x=o.x,y=0){
    Object.assign(p,{x,z:o.z-3,y,air:y,blocked:false})
    return move(0,1,3.62,kmh)
  }
  const tick=(dt,dist=0)=>wave.update(world,p,dt,dist,reduced)
  p.x=o.x;p.z=o.z-3
  return {o,p,world,wave,hit,tick,counts:tally.counts}
}

function frame(o,time){
  const parts=[]
  const b={opacity:1,put(k){
    if(!barrelGeometry[k])return
    const matrix=this.transform.clone()
    assert(matrix.elements.every(Number.isFinite))
    parts.push({k,matrix})
  }}
  drawBarrel(b,o,time)
  assert.equal(b.transform,undefined)
  assert.equal(b.opacity,1)
  return parts
}
function bottom({k,matrix}){
  const v=barrelGeometry[k].attributes.position,p=new Vector3()
  let y=Infinity
  for(let i=0;i<v.count;i++)y=Math.min(y,p.fromBufferAttribute(v,i).applyMatrix4(matrix).y)
  return y
}

test('Casks have their own factory frontage and stay on the pavement even after a full roll',()=>{
  let n=0,shared=0
  const fronts=new Set()
  for(let i=-16;i<=16;i++)for(let j=-16;j<=16;j++){
    const t=generate(i,j,1),o=t.barrel
    if(!o)continue
    assert(t.kind==='city'&&t.objects.includes(o))
    assert.equal(destructionKind(o),'barrel')
    assert.equal(directKmh(o),165)
    fronts.add(o.front);n++
    if(t.waterTower&&t.boiler)shared++
    for(const dx of [-1,1])for(const dz of [-1,1]){
      const b={...o}
      strikeBarrel({pressure:{time:0}},b,false,dx,dz,false)
      for(const h of [.23,.49,.68,1.3,2.1]){
        rollBarrel(b,h)
        assert((t.z-b.z)*o.front-b.d/2>10.275&&Math.abs(b.x-t.x)>23.5)
        for(const a of t.objects)if(a!==o){
          assert(Math.abs(a.x-b.x)>(a.w+b.w)/2+.18||Math.abs(a.z-b.z)>(a.d+b.d)/2+.18)
        }
      }
    }
  }
  assert(n>60&&shared>0&&fronts.size===2)
  for(const age of [0,2,3,4,5,6])assert(!generate(0,0,age).barrel)
})

test('Standing casks have a tapered shoulder, circular footprint and clear overhead space',()=>{
  const {o,hit}=setup()
  assert(hit(5,o.x+.87,1.522))
  assert(!hit(5,o.x+.87))
  assert(hit(5,o.x,1.58))
  const h=barrelContact(o,{x:o.x+.71,y:0,z:o.z-3},0,9)
  close(Math.hypot(.71,3-h.t*9),rim+.3)
})

test('A 70 km/h impact tips the cask and the resting barrel can be broken at its new location',()=>{
  const {o,tick,hit,counts,world}=setup()
  const x=o.x
  assert(!hit(69.999)&&!o.tumble)
  assert(!hit(70,x+.14)&&o.tumble&&!o.hit)
  tick(2.1)
  assert(o.resting&&o.x<x-2.5)
  assert(hit(5,x))
  assert(hit(5,o.x,1.31))
  assert(!hit(164.99)&&!o.hit&&!counts().barrel)
  assert(hit(165)&&o.hit)
  assert(!strikeBarrel(world,o,true,0,1,false))
  assert(hit(5)&&counts().barrel===1)
})

test('The lower edge stays grounded through the tip, then each flat rolls exactly one chord',()=>{
  for(const front of [-1,1])for(const end of [-1,1]){
    const o=generate(0,0,1).barrel
    o.front=front;o.yaw=front===1?0:Math.PI
    strikeBarrel({pressure:{time:0}},o,false,front,end,false)
    const low=t=>Math.min(...frame(o,t).map(bottom))-o.y
    for(let i=0;i<=48;i++)close(low(i/24),0,.001)
    const step=2*rim*Math.sin(arc/2),start=barrelPose(o,tipTime)
    for(let i=0;i<=o.tumble.steps;i++){
      const v=1-Math.sqrt(1-i/o.tumble.steps)
      const pose=barrelPose(o,tipTime+rollTime*v)
      close(pose.x-start.x,front*i*step)
      close(Math.abs(pose.spin),i*arc)
      close(pose.z,start.z)
    }
  }
})

test('Fourteen coopered staves, four hollow hoops and two plank heads all have valid facets',()=>{
  for(const g of Object.values(barrelGeometry)){
    const {normal,position}=g.attributes
    assert(normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i+=3)
      assert(new Triangle(...[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k))).getArea()>1e-8)
  }
  const a=frame(generate(0,0,1).barrel,0)
  for(const [k,n] of Object.entries({caskStave:14,caskBand:2,caskRim:2,caskHead:2,cargoArrow:2}))
    assert.equal(a.filter(p=>p.k===k).length,n)
})

test('Splitting upright, mid-tip or mid-roll starts each piece where it was and settles it on its own lowest vertex',()=>{
  for(const reduced of [false,true])for(const t of [0,.316,.883,2.1]){
    const {o,tick,world}=setup(reduced)
    if(t)strikeBarrel(world,o,false,-1,1,reduced)
    tick(t)
    const before=frame(o,t)
    strikeBarrel(world,o,true,-1,0,reduced)
    const at=frame(o,t)
    assert.equal(at.length,before.length)
    for(let i=0;i<at.length;i++){
      assert.equal(at[i].k,before[i].k)
      at[i].matrix.elements.forEach((v,j)=>close(v,before[i].matrix.elements[j],j===13 ? .001 : 1e-6))
    }
    for(const dt of [.1,.36,.53,.87,1.25,1.79]){
      for(const piece of frame(o,t+dt)){
        const y=bottom(piece)
        assert(y>=-1e-6)
        if(dt===1.79&&piece.k.startsWith('cask'))assert(y<=o.y+.001)
      }
    }
    assert.deepEqual(frame(o,t+2.38),[])
  }
})

test('A Mach 1.1 wake starts one roll, a Mach 1.32 wake breaks the barrel and a high flyover has no effect',()=>{
  const {o,p,tick,counts}=setup()
  function pass(mach,height=0){
    const game=gameAtMach(mach)
    Object.assign(p,{game,v:pace(game,1).v,y:height,air:height,yaw:Math.PI/2,z:0})
    tick(1/60,1)
  }
  pass(1.099)
  pass(3,18)
  assert(!o.tumble&&!o.hit)
  pass(1.1)
  const tumble=o.tumble
  pass(1.319)
  assert(tumble&&tumble===o.tumble&&!o.hit&&!counts().barrel)
  pass(1.32)
  pass(3)
  assert(o.hit&&counts().barrel===1)
})

test('The restart pulse follows a rolling cask instead of targeting its spawn position',()=>{
  const {o,p,wave,world,counts,tick}=setup()
  strikeBarrel(world,o,false,-1,1,false)
  tick(.97)
  Object.assign(p,{game:364,v:pace(364,1).v,x:o.x-.91,z:o.z})
  wave.pushOff(world,p,p,.265,1)
  tick(1/60)
  assert(!o.hit)
  for(let i=0;i<16;i++)tick(1/60)
  assert(o.hit&&counts().barrel===1)
})
