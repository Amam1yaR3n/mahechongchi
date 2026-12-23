import { test } from 'node:test'
import { gameAtMach } from './game-at-mach.js'
import assert from 'node:assert/strict'
import { Scene, Triangle, Vector3 } from 'three'
import { World, generate } from '../src/world.js'
import { createMovement } from '../src/movement.js'
import { createTally, destructionKind } from '../src/destruction.js'
import { pace } from '../src/rules.js'
import { directKmh } from '../src/impact-speed.js'
import { campGeometry } from '../src/camp-model.js'
import { campHit, campDistance, drawCamp, drawFire } from '../src/ice-camp.js'
import { elevation } from '../src/terrain.js'

function setup(reduced=false){
  const tally=createTally(()=>{}),world=new World(new Scene(),tally.record)
  const p={x:-5.86,z:-293.79,y:0,age:3,yaw:0,v:38,game:68,air:0,fall:0,peak:0,shake:0}
  world.refresh(p,3)
  const o=world.at(p.x,p.z).camp,wave=world.pressure
  const noop=new Proxy({},{get:()=>()=>{}})
  const {move}=createMovement(p,world,noop,noop,noop,reduced)
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw)
  const at=(u,v,y=0)=>({x:o.x+(c*u+s*v)*o.s,z:o.z+(c*v-s*u)*o.s,y:o.y+y*o.s})
  function run(u,v,du,dv,kmh){
    const ds=Math.hypot(du,dv)
    Object.assign(p,at(u,v),{blocked:false,air:0})
    return move((c*du+s*dv)/ds,(c*dv-s*du)/ds,ds*o.s,kmh)
  }
  function pass(mach){
    const game=gameAtMach(mach)
    Object.assign(p,{x:o.x-4,y:o.y,z:o.z+17,game,v:pace(game,3).v,yaw:0})
    wave.update(world,p,1/60,1,reduced)
  }
  return {p,o,wave,world,run,at,c,s,pass,counts:tally.counts}
}
const hides=o=>o.parts.filter(a=>a[0]==='campHide')
const fire=(o,time,reduced=false)=>{
  const parts=[]
  drawFire({put(...args){parts.push(args)}},o,time,reduced)
  return parts
}

test('The sewn skins, lashings, paired ribs and hearth have finite facets and distinct pivots',()=>{
  for(const g of Object.values(campGeometry)){
    const {position,pelt}=g.attributes
    assert.equal(position.count,pelt.count)
    for(let i=0;i<position.count;i+=3){
      const vs=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j))
      assert(new Triangle(...vs).getArea()>.0001)
    }
  }
  const {o}=setup()
  assert.equal(hides(o).length,6)
  assert.equal(new Set(hides(o).map(a=>a.slice(1,4).join())).size,6)
  assert.equal(o.parts.filter(a=>a[0]==='campPole').length,4)
  assert(campGeometry.campLoose.attributes.position.count<campGeometry.campHide.attributes.position.count)
})

test('The site respects four metres of walking, actual relocated mammoths, ice overhangs and slopes',()=>{
  let total=0,people=0
  for(let i=-14;i<=14;i++)for(let j=-14;j<=14;j++){
    const t=generate(i,j,3),o=t.camp
    if(!o)continue
    total++
    assert.equal(destructionKind(o),'iceCamp')
    assert(t.objects.includes(o) && t.kind!=='sea')
    const again=generate(i,j,3).camp
    assert.deepEqual(o.parts,again.parts)
    if(t.movers.some(a=>a.type==='person'))people++
    for(const a of t.movers){
      if(a.type==='person'){
        for(const k of [-2,-1,0,1,2]){
          assert(Math.hypot(a.x-o.x,a.origin+k-o.z)>8*o.s)
          assert(Math.hypot(a.x-o.fire.x,a.origin+k-o.fire.z)>2.4*o.s)
        }
      }else{
        assert(Math.hypot(a.x-o.x,a.z-o.z)>=10+7*a.size)
        assert(Math.hypot(a.x-o.fire.x,a.z-o.fire.z)>=5+6*a.size)
      }
    }
    for(const [a,r] of [[o,5.37*o.s],[o.fire,1.7*o.s]]){
      assert.equal(a.y,elevation(t.land,a.x,a.z))
      for(const {bounds:{min,max}} of t.peaks)
        assert(a.x<=min.x-r || a.x>=max.x+r || a.z<=min.z-r || a.z>=max.z+r)
    }
  }
  assert(total>50 && people>total*.8)
  for(const age of [0,1,2,4,5,6])assert(!generate(0,-3,age).camp)
})

test('The two doors pass a runner, but the arched ribs, high ridge and angled poles collide',()=>{
  const {o,at,c,s,run}=setup()
  const strike=(x,y)=>campHit(o,at(x,7,y),-s,-c,15)
  for(const u of [-.9,0,.9])assert.equal(strike(u,0),null)
  assert.equal(strike(-2.4,0).part[0],'campRibL')
  assert.equal(strike(2.4,0).part[0],'campRibR')
  assert.equal(strike(3.5,0).part[0],'campPole')
  assert.equal(strike(0,3).part[0],'campRidge')
  assert.equal(strike(0,5.6),null)
  assert(run(0,7,0,-14,18) && run(0,-7,0,14,18))
  assert(!o.hit && !o.gust)
  assert(campDistance(o,at(0,0))>2.5)
})

test('A torn skin leaves a real passage and no record until the supporting frame collapses',()=>{
  const {o,p,wave,run,counts}=setup()
  assert.equal(directKmh(o),275)
  assert(!run(6,0,-6,0,84) && p.blocked)
  assert.equal(hides(o).length,6)
  assert(run(6,0,-6,0,85))
  assert.equal(hides(o).length,5)
  assert(run(6,0,-6,0,20))
  assert(!run(6,1.9,-6,0,20))
  assert(!run(2.5,7,0,-7,274))
  assert(!o.hit && !counts().iceCamp)
  assert.equal(wave.blocks.filter(a=>a.life>0 && a.type==='campLoose' && a.flutter).length,1)
  assert(run(2.5,7,0,-7,275))
  assert(o.hit && !o.parts.length && counts().iceCamp===1)
  assert(run(2.5,7,0,-7,18))
  const base=[]
  drawCamp({put(k){base.push(k)}},o,true)
  assert.deepEqual(base,['sandShadow','campHearth'])
  assert(!fire(o,wave.time).some(a=>a[0]==='campFlame'))
  assert.equal(fire(o,wave.time+2).length,0)
  assert.equal(counts().iceCamp,1)
})

test('A long transverse step tears both skins but leaves the other bays intact',()=>{
  const {o,run,counts}=setup()
  assert(run(-7,0,14,0,200))
  assert.equal(hides(o).length,4)
  assert(run(-7,0,14,0,10))
  assert(!run(-7,-2,14,0,10))
  assert(!counts().iceCamp)
})

test('Passing the hearth fans the fire. Reduced motion limits bend and sparks',()=>{
  const forces=[]
  for(const reduced of [false,true]){
    const {o,run,counts}=setup(reduced)
    const first=fire(o,.31,reduced)
    assert(first.some(a=>a[0]==='campFlame'))
    assert.notDeepEqual(first,fire(o,.56,reduced))
    assert.equal(first.filter(a=>a[0]==='cinder').length,reduced?2:7)
    assert(run(5.22,5,0,-5,60))
    assert(o.gust && !o.hit && !counts().iceCamp)
    forces.push(o.gust.force)
    const calm={...o,gust:null}
    assert.notDeepEqual(fire(o,.18),fire(calm,.18))
    assert.deepEqual(fire(o,2),fire(calm,2))
  }
  assert(forces[0]>forces[1])
})

test('A passing front fans the fire, peels one windward skin, then breaks the frame',()=>{
  const {o,pass,counts}=setup()
  pass(1.099)
  assert(!o.gust)
  pass(1.1)
  assert(o.gust && hides(o).length===6)
  pass(1.319)
  assert.equal(hides(o).length,6)
  pass(1.32)
  pass(1.32)
  pass(1.979)
  assert.equal(hides(o).length,5)
  assert(!counts().iceCamp)
  pass(1.98)
  assert(o.hit && counts().iceCamp===1)
})

test('A restart reaches the surviving tent panels after crossing the open entrance',()=>{
  const {o,p,at,world,wave,counts}=setup()
  Object.assign(p,at(0,0),{game:364,v:pace(364,3).v})
  wave.pushOff(world,p,p,12,1)
  wave.update(world,p,.02,0,false)
  assert(!o.hit)
  wave.update(world,p,.1,0,false)
  assert(o.hit && counts().iceCamp===1)
  for(let j=0;j<150;j++)wave.update(world,p,1/60,0,false)
  assert(!wave.fragments.some(a=>a.life>0 && a.type.startsWith('camp')))
})
