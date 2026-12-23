import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {fixture,stops} from '../docs/audio/horse-coach/scene.js'
import {setup} from './audio-context.js'
import {breakCoach,runFree} from '../src/horse-coach.js'
import {drawCoach,hoof} from '../src/coach-model.js'

function listen(t,reduced=false){
  const {sound:s,plays}=setup(t),scene=fixture(s,reduced)
  const {p,wave,world,start}=scene,events=[],hear=s.onPressureBreak
  s.onPressureBreak=(...args)=>{
    const [kind,d,side,weight,bank,source]=args
    events.push({kind,d,side,weight,bank,source,time:wave.time})
    hear(...args)
  }
  function flush(){for(const v of s.breakVoices)v.flush()}
  function tick(n=1,moved=0,dt=1/60){
    for(let i=0;i<n;i++){
      s.ctx.currentTime+=dt
      wave.update(world,p,dt,moved,reduced,s.onPressureBreak)
      flush()
    }
  }
  function pass(mach,height=0){
    start(mach,-1.28,height)
    tick(1,1)
  }
  const heard=key=>events.filter(e=>e.kind===key)
  const played=key=>plays.filter(v=>s.coach[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
function located(e,p,{x,y,z}){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-5)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-5)
}

test('Coach materials, structure and motion all have distinct clean takes',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.coach).length,15)
  for(const clips of Object.values(s.coach))for(const clip of clips){
    const x=clip.getChannelData(0)
    assert.equal(x[0],0)
    assert.equal(x.at(-1),0)
    assert(x.slice(0,800).some(v=>Math.abs(v)>.03))
    assert(x.every(v=>Math.abs(v)<.66))
    for(const other of seen)assert.notDeepEqual(x,other)
    seen.push(x)
  }
  assert.equal(seen.length,39)
})

test('All eight zones block with the correct material. Passing over the shafts and roof stays silent',t=>{
  const {s,place,cross,plays,played,events,tick,wave}=listen(t)
  const o=place()
  assert(cross(275,1.1,1.2))
  assert(cross(275,-1.5,2.8))
  assert(cross(275,4.7))
  assert(!plays.length)
  for(const [k,u,h] of stops){
    assert(!cross(274.99,u,h))
    assert.equal(played(k).length,1)
    tick(34)
  }
  assert(!o.hit&&!events.length&&!s.cascades.groups.size&&!wave.looseCoaches.size)
  assert.equal(plays.length,8)
})

test('A moving shaft cannot retrigger a contact until the shared obstacle cooldown ends',t=>{
  const {place,cross,plays,tick,world,p}=listen(t)
  place()
  assert(!cross(90,1.1))
  world.moveTraffic(p,.13)
  tick(12)
  assert(!cross(90,-1.92))
  assert.equal(plays.length,1)
  tick(21)
  assert(!cross(90,1.1))
  assert.equal(plays.length,2)
  assert.notEqual(plays[0].buffer,plays[1].buffer)
  place()
  tick(6)
  assert(!cross(90,1.1))
  assert.equal(plays.length,2)
  tick()
  assert(!cross(90,1.1))
  assert.equal(plays.length,3)
})

test('Each direct break keeps the struck material on its main voice and counts the team once',t=>{
  const {place,s,plays,events,cross,flush,tick,played,wave}=listen(t)
  for(const [k,u,h] of stops){
    const o=place(),n=plays.length
    assert(cross(275,u,h))
    assert(o.hit)
    assert(cross(275,u,h))
    assert(!breakCoach(wave,o,1,0,false))
    flush()
    assert.equal(plays.length,n+2)
    assert(s.coach.hit.includes(plays[n].buffer))
    assert(s.coach[k].includes(plays[n+1].buffer))
    assert.equal(plays[n].output,plays[n+1].output)
    assert.equal(events.at(-1).source,o)
    assert.equal(events.at(-1).bank,k)
    assert.equal(s.cascades.groups.get('coach').count,1)
    tick(162)
    assert.equal(wave.looseCoaches.size,0)
  }
  assert.equal(played('hit').length,8)
  assert.equal(played('blast').length,0)
  assert.equal(s.cascades.groups.size,1)
})

test('The moving front uses the wave take at Mach 1.32 and leaves a high pass silent',t=>{
  for(const reduced of [false,true]){
    const {p,place,s,pass,tick,events,played,heard}=listen(t,reduced)
    const o=place()
    pass(1.319)
    pass(1.32,13)
    assert(!events.length&&!o.hit)
    pass(1.32)
    assert(o.hit)
    located(heard('coach')[0],p,{x:o.x,y:1.2,z:o.z})
    pass(1.32)
    tick(168)
    assert.equal(played('blast').length,1)
    assert.equal(played('hit').length,0)
    assert.equal(played('call').length,1)
    assert.equal(played('axle').length,2)
    assert.equal(played('coachWheelDrop').length,2)
    assert.equal(played('coachRimDrop').length,2)
    assert.equal(s.cascades.groups.get('coach').count,1)
    assert.equal(s.cascades.groups.size,1)
  }
})

test('On both sides of a bend, all four contacts follow the drawn loose rim and fade',t=>{
  for(const reduced of [false,true])for(const side of [-1,1]){
    const {place,p,s,wave,start,tick,heard}=listen(t,reduced)
    const o=place(1,69)
    start(.3)
    const dx=side*Math.cos(o.yaw),dz=-side*Math.sin(o.yaw)
    assert(breakCoach(wave,o,dx,dz,reduced,p,s.onPressureBreak))
    assert.equal(o.loss.side,side)
    p.x+=3
    p.yaw=-.88
    tick(170)
    const drops=heard('carDrop')
    assert.equal(drops.length,4)
    for(let i=0;i<4;i++){
      const time=(i+1)*Math.PI/8,e=drops[i]
      assert(e.time>=time&&e.time<time+1/60)
      if(i)assert(e.weight<drops[i-1].weight)
      let at
      drawCoach({opacity:1,put(k,x,y,z){
        if(k==='coachWheel'&&x===0&&y===0)at=new Vector3(x,y,z).applyMatrix4(this.transform)
      }},o,true,time)
      at.y=0
      located(e,p,at)
    }
    for(const [i,e] of heard('coachAxle').entries()){
      const time=(i+1)*Math.PI/10
      assert(e.time>=time&&e.time<time+1/60)
    }
  }
})

test('A fleeing horse accelerates through diagonal plants. Call, hooves and wheel have separate positions',t=>{
  const {place,p,wave,s,start,tick,heard,played}=listen(t)
  const o=place(1,60)
  start(.2)
  breakCoach(wave,o,0,-1,false,p,s.onPressureBreak)
  let beat=Math.floor(o.distance/1.29),count=0
  for(let i=0;i<160;i++){
    p.yaw+=.011
    tick()
    const {d,horse,elapsed}=runFree(o,wave.time)
    const current=Math.floor(d/1.29)
    if(elapsed<2.6&&current>beat){
      beat=current
      count++
      const e=heard('coachHoof').at(-1)
      located(e,p,{...horse,y:.076})
      assert.equal(hoof(d,true,current%2?-1:1).lift,0)
    }
    assert.equal(heard('coachHoof').length,count)
    if(i===9)located(heard('coachCall')[0],p,{...horse,y:1.91})
  }
  const beats=heard('coachHoof')
  assert(count>=9&&played('hoof').length===count)
  assert(beats[1].time-beats[0].time>beats.at(-1).time-beats.at(-2).time)
  assert(beats.at(-1).weight<.35)
  assert(!wave.looseCoaches.size)
})

test('Restart reaches a moving coach only at the front, using the listener after departure',t=>{
  const {s,place,p,wave,world,tick,restart,events,heard,played}=listen(t)
  const o=place()
  restart(109.99)
  tick(19)
  assert(!o.hit&&!events.length)
  restart()
  tick()
  assert(!o.hit)
  p.x+=2
  p.z+=5
  p.yaw=Math.PI/2
  for(let i=0;i<17;i++){
    world.moveTraffic(p,i/60)
    tick()
  }
  assert(o.hit)
  assert.equal(heard('coach').length,1)
  located(heard('coach')[0],p,{x:o.x,y:1.2,z:o.z})
  assert.equal(played('blast').length,1)
  assert.equal(s.cascades.groups.get('coach').count,1)
  assert.equal(wave.looseCoaches.size,1)
  world.refresh(p,2)
  assert(!wave.looseCoaches.size)
  const n=events.length
  tick(140)
  assert.equal(events.length,n)
})

test('Unheard, paused and skipped animation time never creates a late volley of hooves',t=>{
  const {place,p,s,start,tick,wave,events,heard}=listen(t)
  const o=place()
  start(.4)
  breakCoach(wave,o,0,-1,false,p,s.onPressureBreak)
  tick(1,0,0)
  assert.equal(events.length,1)
  p.x+=120
  tick(75)
  assert.equal(events.length,1)
  p.x-=120
  tick(1,0,.7)
  assert.equal(heard('coachHoof').length,1)
  assert.equal(heard('coachCall').length,0)
  assert(heard('carDrop').length<=1)
  tick(65)
  assert(!wave.looseCoaches.size)
})

test('Eight coaches share structural layers, car drops, one horse call and the global mute',t=>{
  const {s,wave,tile,place,p,start,flush,tick,plays,heard,played}=listen(t)
  place(8,10)
  start(.6)
  p.x=0
  for(const o of tile.movers)breakCoach(wave,o,1,0,false,p,s.onPressureBreak)
  flush()
  const g=s.cascades.groups.get('coach')
  assert.equal(g.count,8)
  assert.equal(s.wave.coachHit.cooldown,.11)
  assert.equal(s.wave.coach.cooldown,.18)
  assert.equal(s.carDrops.spacing,.11)
  assert.equal(s.carDrops.recovery,.44)
  assert.equal(s.cascades.voices.length,9)
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(d=>d<=i/60).length)
  }
  assert.equal(played('blast').length,5)
  tick(160)
  assert.equal(heard('coachCall').length,8)
  assert.equal(played('call').length,1)
  assert.equal(heard('carDrop').length,32)
  assert.equal(played('coachWheelDrop').length+played('coachRimDrop').length,4)
  assert.equal(g.count,8)
  assert.equal(s.cascades.groups.size,1)
  s.onPressureBreak('coachHit',0,0)
  s.onPressureBreak('coach',0,0)
  assert.equal(g.count,2)
  s.onPressureBreak('coachHoof',1,2)
  s.onPressureBreak('coachCall',2,1)
  s.onPressureBreak('carDrop',3,2,.8,'coachRimDrop')
  s.toggle()
  const n=plays.length
  flush()
  assert(!s.coachHooves.best&&!s.coachCalls.best&&!s.carDrops.best&&!s.cascades.groups.size)
  assert.equal(plays.length,n)
})
