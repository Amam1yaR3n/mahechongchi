import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture,stops} from '../docs/audio/ox-cart/scene.js'
import {setup} from './audio-context.js'

import {anchor,strikeOx,oxPose,track} from '../src/ox-cart.js'
import {oxFoot} from '../src/ox-cart-model.js'

function listen(t,reduced=false){
  const {sound:s,plays}=setup(t),scene=fixture(s,reduced)
  const {p,wave,world}=scene,events=[],hear=s.onPressureBreak
  s.onPressureBreak=(...args)=>{
    const [kind,d,side,weight,bank,source]=args
    events.push({kind,d,side,weight,bank,source,time:wave.time})
    hear(...args)
  }
  function flush(){for(const v of s.breakVoices)v.flush()}
  function tick(n=1,moved=0,dt=1/60){
    for(let i=0;i<n;i++){
      s.ctx.currentTime+=dt
      world.moveTraffic(p,wave.time)
      wave.update(world,p,dt,moved,reduced,s.onPressureBreak)
      flush()
    }
  }
  function pass(mach,height=0,u=0){
    scene.start(mach,u,height)
    tick(1,1)
  }
  const heard=key=>events.filter(e=>e.kind===key)
  const played=key=>plays.filter(v=>s.ox[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
function located(e,p,x,y,z){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-6)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
}

test('Ox cart contacts, displacements and landings have clean, distinct recordings',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.ox).length,17)
  for(const clips of Object.values(s.ox)){
    assert(clips.length>=2)
    for(const clip of clips){
      const x=clip.getChannelData(0)
      assert.equal(x[0],0)
      assert.equal(x.at(-1),0)
      assert(x.subarray(0,800).some(v=>Math.abs(v)>.03))
      assert(x.every(v=>Math.abs(v)<.66))
      for(const other of seen)assert.notDeepEqual(x,other)
      seen.push(x)
    }
  }
  assert.equal(seen.length,47)
})

test('The first of eight materials blocks once, then varies after the contact delay',t=>{
  const {s,place,cross,tick,played,plays,events}=listen(t)
  const o=place()
  assert(cross(330,0,2.5)&&cross(330,2.2,1.85))
  assert(!plays.length)
  for(const [key,u,h] of stops){
    assert(!cross(164,u,h))
    tick(18)
    assert(!cross(164,u,h))
    assert.equal(played(key).length,1)
    tick(18)
    assert(!cross(164,u,h))
    assert.equal(played(key).length,2)
    assert.notEqual(played(key)[0].buffer,played(key)[1].buffer)
    tick(36)
  }
  assert(!o.spill&&!o.hit&&!events.length&&!s.cascades.groups.size)
})

for(const reduced of [false,true])test('Bundles stay at the moving cart’s first spill, reduced='+reduced,t=>{
  const {s,place,cross,played,tick,p,heard,wave}=listen(t,reduced)
  const o=place()
  assert(cross(165,0,1.86))
  assert.equal(played('oxLoad').length,1)
  assert.equal(played('scatter').length,1)
  assert(!o.hit&&o.spill)
  tick(33)
  assert(!cross(329))
  assert.equal(played('oxWheel').length,1)
  assert.equal(played('scatter').length,1)
  assert(cross(330,3.86))
  assert.equal(played('hit').length,1)
  assert.equal(played('oxYoke').length,1)
  assert(o.loss.axle.x>o.spill.axle.x)
  tick(190)
  assert.equal(heard('groundDrop').length,5)
  assert.equal(played('oxBundleDrop').length,2)
  for(const [i,e] of heard('groundDrop').entries()){
    const at=.84+i*.074,f=reduced?.46:1
    assert(e.time>=at&&e.time<at+1/60)
    const side=i<3?2.16+i*.21:3.96+(i-3)*.41
    const z=i<3?(i-1)*.744:(i-3.5)*.747
    located(e,p,...anchor(o.spill.axle,f*side,0,z*(1+1.34*f)-f*.41))
  }
  assert(!heard('oxSlide').length&&!wave.activeOxCarts.size)
  assert.deepEqual([...s.cascades.groups.keys()],['timberHit'])
  assert.equal(s.cascades.groups.get('timberHit').count,1)
})

test('Spilling against the wheel stops once. An immediate full strike includes one slide',t=>{
  const {s,place,cross,played,tick,p,heard,wave}=listen(t)
  place()
  assert(!cross(165))
  assert.equal(played('oxWheel').length,1)
  tick(77)
  assert(!wave.activeOxCarts.size&&!heard('oxCall').length)
  const o=place()
  assert(cross(330,2.32,0,-1))
  assert.equal(played('oxShaft').length,1)
  assert.equal(played('hit').length,1)
  tick(190)
  assert.equal(heard('oxSlide').length,1)
  assert.equal(played('scatter').length,2)
  assert.equal(heard('groundDrop').length,10)
  const wheels=heard('carDrop').filter(e=>e.bank==='oxWheelDrop')
  assert.equal(wheels.length,4)
  for(const [i,e] of wheels.entries()){
    const at=(i+1)*Math.PI/8,f=1-(1-Math.min(1,at/1.47))**2
    assert(e.time-o.loss.start>=at&&e.time-o.loss.start<at+1/60)
    located(e,p,...anchor({...o.axle,z:o.axle.z+f},-track-f*2.38,0,f*2.65))
  }
  assert.equal(played('oxShaftDrop').length,1)
  assert.equal(s.timberHits.cooldown,.11)
  assert.equal(s.timberHits.main.recovery,.45)
  assert(!s.cascades.groups.has('glass'))
})

test('Only the freed animal calls and plants four distinct feet through a bend',t=>{
  const {place,tick,p,heard,wave,played}=listen(t)
  const o=place(1,65)
  Object.assign(p,{x:o.ox.x,z:o.ox.z,yaw:.72})
  strikeOx(wave,o,true,1,0,false)
  tick(370,0,1/120)
  const distance=t=>o.distance+t*o.speed+1.32*(t-(1-Math.exp(-3*t))/3)
  assert.equal(played('call').length,1)
  const e=heard('oxCall')[0]
  located(e,p,...anchor(oxPose(o.tile,distance(.16)),0,1.38,.86))
  assert(heard('oxHoof').length>=17)
  const feet=new Set()
  for(const e of heard('oxHoof')){
    const d=distance(e.time)
    let found=false
    for(const front of [false,true])for(const side of [-1,1]){
      const phase=d/1.65+(side===1?0:.5)-(front?.245:0)
      if(phase-Math.floor(phase)>.016)continue
      const f=oxFoot(o.tile,d,front,side)
      located(e,p,f.x,0,f.z)
      feet.add(front+' '+side)
      found=true
    }
    assert(found)
  }
  assert.equal(feet.size,4)
  assert(played('hoof').length>7&&played('hoof').length<heard('oxHoof').length)
  assert(!wave.activeOxCarts.size)
})

test('Pressure keeps the two timber thresholds and never replays an empty load',t=>{
  const {s,place,pass,tick,heard,played}=listen(t)
  const o=place()
  pass(1.099)
  pass(1.1,13)
  assert(!o.spill)
  pass(1.1)
  pass(1.649)
  tick(80)
  assert(o.spill&&!o.hit)
  assert.equal(heard('oxGust').length,1)
  assert.equal(played('gust').length,1)
  pass(1.65)
  tick(195)
  assert(o.hit)
  assert.equal(played('blast').length,1)
  assert.equal(heard('groundDrop').length,5)
  assert(!heard('oxSlide').length)
  assert.deepEqual([...s.cascades.groups.keys()],['timber'])
})

test('Eight restarting teams share the wood cascade and one distant call',t=>{
  const {s,place,start,p,world,tile,wave,tick,heard,played}=listen(t)
  place(8,10)
  start(110)
  p.x=0
  wave.pushOff(world,p,p,36,1)
  for(let i=0;i<20&&!heard('oxCart').length;i++)tick()
  const g=s.cascades.groups.get('timber')
  assert.equal(s.wave.timber.cooldown,.18)
  assert.equal(s.cascades.voices.length,9)
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(d=>d<=i/60).length)
  }
  tick(210)
  assert(tile.movers.every(a=>a.hit))
  assert.equal(g.count,8)
  assert.equal(heard('oxCall').length,8)
  assert.equal(played('call').length,1)
  assert.equal(heard('groundDrop').length,40)
  assert(played('oxBundleDrop').length>0&&played('oxBundleDrop').length<=3)
  assert(played('oxWheelDrop').length<=6)
  assert(!wave.activeOxCarts.size)
})

test('Far, muted, reset and previous-era ox carts leave no delayed calls or impacts',t=>{
  const {s,place,p,cross,tick,plays,played,wave}=listen(t)
  place()
  assert(cross(330))
  p.x+=160
  tick(195)
  assert(!played('call').length&&!played('oxBundleDrop').length)
  place()
  assert(cross(330))
  tick(2)
  s.toggle()
  const n=plays.length
  tick(195)
  assert(!s.oxHooves.best&&!s.oxCalls.best&&!s.cascades.groups.size)
  assert.equal(plays.length,n)
  s.toggle()
  place()
  assert(cross(330))
  p.age=0
  tick()
  assert(!wave.activeOxCarts.size)
  p.age=2
  place()
  assert(cross(330))
  wave.reset(2)
  tick(195)
  assert(!wave.activeOxCarts.size&&!played('call').length)
})
