import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {animalListener} from './animal-listener.js'
import {directKmh,landLiftMach} from '../src/impact-speed.js'
import {drawBear} from '../src/bear-model.js'
import {fixture} from '../docs/audio/cave-bear/scene.js'

const listen=t=>animalListener(t,'caveBear',fixture)

function front(o){
  const points=[]
  drawBear({put(type,x,y,z){
    if(type==='bearPaw')points.push(new Vector3(x,y,z).applyMatrix4(this.transform))
  }},o,true)
  return [points[1],points[3]]
}

function frame(scene,moved=0,dt=1/60){
  const {world,wave,p,tick}=scene
  world.moveTraffic(p,wave.time)
  tick(moved,dt)
}

test('All nine cave bear pairs have independent takes, prompt attacks and clean endpoints',t=>{
  const {s,hit,warning}=listen(t)
  s.onPressureBreak('caveBearSlide',3,0)
  const land=s.wave.caveBearLand,seen=[]
  for(const bank of [s.contacts.get('caveBear'),s.contacts.get('bearMuzzle'),s.contacts.get('bearPaw'),
    s.contacts.get('bearPawDrop'),warning.clips,hit.clips,s.wave.caveBear.clips,land.clips,land.peakClips]){
    assert.equal(bank.length,2)
    for(const clip of bank){
      const a=clip.getChannelData(0)
      assert.equal(a[0],0)
      assert.equal(a.at(-1),0)
      assert(a.slice(0,800).some(v=>Math.abs(v)>.03))
      assert(a.every(v=>Math.abs(v)<.66))
      for(const other of seen)assert.notDeepEqual(a,other)
      seen.push(a)
    }
  }
})

test('Both speeds clear the open space under a raised bear and use the first paw or muzzle actually struck',t=>{
  const {s,hit,plays,events,flush,reset}=listen(t)
  for(const fast of [false,true]){
    for(const [rear,z,y,accent] of [[0,0,1.7],[0,-2,0,'bearPaw'],[0,-3,0,'bearMuzzle'],
      [1,-1,2.6,'bearPaw'],[1,-1.2,4.6,'bearMuzzle'],[1,.5,3.6]]){
      const {place,cross}=reset()
      const o=place(1,rear),kmh=directKmh(o)-(fast?0:1)
      assert(cross(o,kmh,-1.48,rear?0:4.6))
      flush()
      assert(!o.hit&&!o.alert&&!events.length&&!plays.length)
      assert.equal(cross(o,kmh,z,y),fast)
      flush()
      assert.equal(plays.length,accent?2:1)
      assert((fast?hit.clips:s.contacts.get('caveBear')).includes(plays[0].buffer))
      if(accent){
        assert(s.contacts.get(accent).includes(plays[1].buffer))
        assert.equal(plays[1].playbackRate.value,plays[0].playbackRate.value)
      }
      if(fast){
        assert.equal(events.length,1)
        assert.equal(events[0].bank,accent??'caveBearHit')
        assert.equal(s.cascades.groups.get('caveBear').count,1)
        assert.equal(o.flight.rear,rear)
      }else assert(o.alert&&!o.flight&&!events.length&&!s.cascades.groups.size)
    }
  }
})

test('A warning or a stop returns weight to the planted front paw once, including reduced motion',t=>{
  const {s,warning,plays,events,reset}=listen(t)
  for(const reduced of [false,true])for(const direct of [false,true]){
    const scene=reset(reduced),{place,start,cross,p}=scene
    const o=place()
    if(direct){
      assert(!cross(o,directKmh(o)-1))
      assert(s.contacts.get('caveBear').includes(plays[0].buffer))
    }else{
      start(1.099)
      frame(scene,1)
      assert(!o.alert&&!events.length)
      start(1.1)
      frame(scene,1)
      assert(warning.clips.includes(plays[0].buffer))
      assert.equal(events[0].kind,'caveBearAlert')
      start(landLiftMach(o)-.001)
    }
    for(let i=0;i<22;i++)frame(scene,direct?0:1)
    assert(o.rear>.04&&front(o).every(pt=>pt.y>o.y+.001))
    assert.equal(plays.length,1)
    p.yaw=.713
    for(let i=0;i<65&&plays.length<2;i++)frame(scene)
    const e=events.at(-1)
    assert.equal(e?.kind,'bearPawDrop')
    const feet=front(o).filter(f=>f.y-o.y<.005)
    assert(feet.length)
    const point=feet.length===2?feet[0].lerp(feet[1],.5):feet[0]
    assert(Math.abs(e.d-point.distanceTo(p))<.005)
    assert(Math.abs(e.side-((point.x-p.x)*Math.cos(p.yaw)+(point.z-p.z)*Math.sin(p.yaw)))<.005)
    assert(s.contacts.get('bearPawDrop').includes(plays[1].buffer))
    for(let i=0;i<55;i++)frame(scene)
    assert(!o.alert&&!s.cascades.groups.size)
    assert.equal(plays.length,2)
    assert.equal(events.length,direct?1:2)
  }
})

test('A bear already upright can snarl without faking a second paw lift, and ordinary standing stays quiet',t=>{
  const {events,plays,reset}=listen(t)
  for(const alarm of [false,true]){
    const scene=reset(),o=scene.place(1,1)
    scene.start(1.1)
    for(let i=0;i<225;i++)frame(scene,alarm&&!i?1:0)
    assert(!o.rear&&!o.alert&&o.walk)
    assert.deepEqual(events.map(e=>e.kind),alarm?['caveBearAlert']:[])
    assert.equal(plays.length,alarm?1:0)
  }
})

test('Launch from a partial stand interrupts only this bear and cancels a pending step',t=>{
  const {s,plays,events,reset}=listen(t)
  for(const direct of [false,true]){
    const scene=reset(),{place,start,cross}=scene
    const o=place()
    start(1.1)
    frame(scene,1)
    const warning=plays[0]
    s.onPressureBreak('caveBear',6,2,1,'caveBear',{...o})
    for(let i=0;i<18;i++)frame(scene)
    assert(o.alert.raised&&!o.alert.planted)
    assert.equal(warning.stoppedAt,undefined)
    if(direct)cross(o,directKmh(o),0,1)
    else start(landLiftMach(o))
    frame(scene,direct?0:1)
    assert(o.flight?.rear>0&&!o.alert)
    assert(warning.stoppedAt<=s.ctx.currentTime+.036)
    for(let i=0;i<105;i++)frame(scene)
    assert.equal(events.length,4)
    assert(!events.some(e=>e.kind==='bearPawDrop'))
  }
})

test('A short landing and a snow slide follow actual travel, with a fresh bearing and no retrigger',t=>{
  const {s,plays,events,reset}=listen(t)
  for(const reduced of [false,true]){
    const scene=reset(reduced),{place,start,p}=scene
    const o=place(1,1)
    start(landLiftMach(o))
    frame(scene,1)
    assert.equal(o.flight.rear,1)
    p.yaw=Math.PI
    for(let i=0;i<85&&!o.flight.landed;i++)frame(scene)
    assert(o.flight.landed&&!o.rear&&!o.flight.tuck)
    const {x,z}=o
    assert.equal(events[1].kind,reduced?'caveBearLand':'caveBearSlide')
    assert(Math.abs(events[1].side-(p.x-o.x))<1e-6)
    assert.equal(s.wave.caveBearLand.clips.includes(plays[1].buffer),reduced)
    assert(!plays[0].stoppedAt)
    for(let i=0;i<25;i++)frame(scene)
    assert.equal(Math.hypot(o.x-x,o.z-z)<.4,reduced)
    for(let i=0;i<65;i++)frame(scene)
    assert.equal(events.length,2)
    assert.equal(s.cascades.groups.get('caveBearLand').count,1)
  }
})

test('Restart propagates to the standing bear once and follows the listener through the turn',t=>{
  const {events,reset}=listen(t)
  const scene=reset(),{place,restart,p}=scene
  const o=place(1,1)
  restart(35)
  for(let i=0;i<16;i++)frame(scene)
  assert(!events.length)
  restart()
  frame(scene)
  assert(!o.flight&&!events.length)
  p.yaw=Math.PI
  p.x+=2
  for(let i=0;i<12;i++)frame(scene)
  assert.equal(events.length,1)
  assert.equal(events[0].kind,'caveBear')
  assert.equal(events[0].side,17)
  assert(o.flight.nx<0&&o.flight.rear===1)
  for(let i=0;i<110;i++)frame(scene)
  assert.equal(events.length,2)
  assert.equal(events[1].kind,'caveBearSlide')
  assert(events[1].side>17)
})

test('Eight bears use bounded layers for takeoff and sliding. Stops, warnings and paws never multiply the count',t=>{
  const {s,hit,events,plays,reset,flush}=listen(t)
  const scene=reset()
  scene.place(8)
  scene.start(10,0,11)
  for(let i=0;i<130;i++)frame(scene,i?0:1)
  assert.equal(events.filter(e=>e.kind==='caveBear').length,8)
  assert.equal(events.filter(e=>e.kind==='caveBearSlide').length,8)
  assert.equal(plays.length,10)
  assert.equal(hit.cooldown,.16)
  assert.equal(s.wave.caveBear.cooldown,.19)
  assert.equal(s.wave.caveBearLand.cooldown,.23)
  assert.equal(s.cascades.voices.length,9)
  for(const key of ['caveBear','caveBearLand']){
    assert.equal(s.cascades.groups.get(key).count,8)
    assert.equal(s.cascades.groups.get(key).next,3)
  }
  s.stopImpacts()
  s.ctx.currentTime=3
  s.onPressureBreak('caveBearHit',2,0,1,'bearPaw',{type:'caveBear'})
  for(let i=1;i<8;i++)s.onPressureBreak('caveBear',18,i)
  const g=s.cascades.groups.get('caveBear')
  assert.equal(g.count,8)
  assert.equal(g.clips,hit.clips)
  for(const dt of [0,.04,.061,.113,.167,.209]){
    s.ctx.currentTime=3+dt
    flush()
    assert.equal(g.next,[.06,.112,.166].filter(delay=>delay<=dt).length)
  }
  s.ctx.currentTime=3.211
  s.onPressureBreak('caveBear',10,1)
  assert.equal(g.count,1)
  s.onPressureBreak('caveBearAlert',3,2)
  s.onPressureBreak('bearPawDrop',4,1)
  s.toggle()
  const n=plays.length
  flush()
  assert(!s.cascades.groups.size&&!s.groundDrops.best)
  assert.equal(plays.length,n)
})
