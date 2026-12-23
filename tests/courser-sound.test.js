import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {animalListener} from './animal-listener.js'
import {drawHorse} from '../src/courser-model.js'
import {canter,horseLeap,advanceHorse,horseStep,stride} from '../src/courser.js'
import {fixture,stops} from '../docs/audio/courser/scene.js'

function listen(t){
  const listener=animalListener(t,'horse',fixture)
  const begin=reduced=>{
    const scene=listener.reset(reduced)
    const {world,p,wave,tick}=scene
    function advance(n=1,moved=0,dt=1/60){
      for(let i=0;i<n;i++){
        world.moveTraffic(p,wave.time)
        tick(moved,dt)
      }
    }
    return {...scene,advance}
  }
  return {...listener,begin}
}

function hooves(o){
  const feet=[]
  drawHorse({put(type,x,y,z){
    if(type==='horseHoof')feet.push(new Vector3(x,y,z).applyMatrix4(this.transform))
  }},o,true)
  return feet
}

function located(e,point,p){
  assert(Math.abs(e.d-point.distanceTo(p))<1e-6)
  assert(Math.abs(e.side-((point.x-p.x)*Math.cos(p.yaw)+(point.z-p.z)*Math.sin(p.yaw)))<1e-6)
}

test('The courser has 16 pairs of distinct sounds with clean onsets and ends',t=>{
  const {s,hit,warning}=listen(t)
  s.onPressureBreak('horseDiagonal',3,1)
  const seen=[]
  for(const bank of [...stops.map(([k])=>s.contacts.get(k)),
    ...['horseHindDrop','horsePairDrop','horseForeDrop'].map(k=>s.contacts.get(k)),
    hit.clips,warning.clips,s.wave.horse.clips,s.wave.horseLand.clips,s.wave.horseLand.peakClips]){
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
  assert.equal(seen.length,32)
})

test('Slow and fast sweeps preserve the first face, including legs, stirrups and bridle',t=>{
  const {s,hit,plays,events,flush,begin}=listen(t)
  for(const fast of [false,true])for(const [key,z,y] of stops){
    const {place,cross}=begin()
    const o=place()
    assert(cross(420,-.9,2.23)&&cross(420,2.35)&&cross(420,0,2.88))
    assert(!plays.length&&!events.length)
    assert.equal(cross(fast?420:419,z,y),fast)
    flush()
    const accent=key!=='horse'
    assert.equal(plays.length,accent?2:1,key)
    assert((fast?hit.clips:s.contacts.get('horse')).includes(plays[0].buffer))
    if(accent)assert(s.contacts.get(key).includes(plays[1].buffer))
    if(fast){
      assert.equal(events.length,1)
      assert.equal(events[0].bank,accent?key:'horseHit')
      assert.equal(s.cascades.groups.get('horse').count,1)
      assert(o.flight.direct&&!o.alert)
    }else assert(o.alert&&!o.flight&&!events.length&&!s.cascades.groups.size)
  }
})

test('A second stop against the same horse waits for 540 ms and changes takes',t=>{
  const {s,plays,begin}=listen(t)
  const {place,cross,advance}=begin()
  place()
  for(const n of [0,18,16]){
    advance(n)
    assert(!cross(419,0))
  }
  const body=plays.filter(p=>s.contacts.get('horse').includes(p.buffer))
  assert.equal(body.length,2)
  assert.notEqual(body[0].buffer,body[1].buffer)
  assert(!s.cascades.groups.size)
})

test('Canter follows the actual three prints through both turns. No idle or airborne hoof loop',t=>{
  const {s,plays,events,begin}=listen(t)
  for(const travel of [15.71,43.83]){
    const {place,p,advance,wave,start}=begin()
    const o=place(1,travel)
    advance(12)
    assert(!events.length)
    start(1.099)
    advance(1,1)
    assert(!events.length)
    start(1.1)
    advance(1,1)
    assert.equal(events[0].kind,'horseAlert')
    assert(o.alert)
    p.yaw=.72
    for(let i=0;i<92;i++){
      const n=events.length
      advance()
      if(events.length===n)continue
      const e=events.at(-1),[a,b,c,d]=hooves(o)
      if(e.kind==='horsePairDrop')assert(Math.abs(a.y)+Math.abs(d.y)<1e-6)
      const point=e.kind==='horsePairDrop'?a.lerp(d,.5):e.kind==='horseForeDrop'?c:b
      assert(Math.abs(point.y)<1e-6)
      located(e,point,p)
    }
    for(const k of ['horseHindDrop','horsePairDrop','horseForeDrop']){
      assert(events.some(e=>e.kind===k))
      assert(plays.some(v=>s.contacts.get(k).includes(v.buffer)))
    }
    assert(!o.alert&&!wave.horseSteps.size&&!s.cascades.groups.size)
    const n=events.length
    advance(80)
    assert.equal(events.length,n)
  }
})

test('At touchdown, the landing sample follows the planted forehoof or the diagonal midpoint',t=>{
  const {begin}=listen(t)
  const {place}=begin()
  const kinds=new Set()
  for(let i=0;i<180;i++){
    const o=place(1,12+i*.234)
    const f=o.flight=horseLeap(o,{v:47},1,0,i%2===0,i%4>1)
    advanceHorse(o,f.duration)
    const point=horseStep(o,0,true),[a,,c,d]=hooves(o)
    const target=point.kind==='horseLand'?c:a.lerp(d,.5)
    kinds.add(point.kind)
    assert(target.distanceTo(point)<1e-6)
  }
  assert.deepEqual(kinds,new Set(['horseLand','horseDiagonal']))
})

test('Only the owner interrupts a warning, with no hoof sounds during flight or duplicate landing',t=>{
  const {s,events,plays,begin}=listen(t)
  for(const reduced of [false,true])for(const direct of [false,true]){
    const {start,cross,place,advance,wave,p}=begin(reduced)
    const o=place()
    start(1.54,3,8,13)
    advance(1,1)
    assert(!events.length)
    start(1.1)
    advance(1,1)
    const call=plays[0]
    s.stopWarning({...o})
    assert.equal(call.stoppedAt,undefined)
    start(1.539)
    advance(10,1)
    assert(!o.flight&&events.filter(e=>e.kind==='horseAlert').length===1)
    if(direct)cross(420)
    else start(1.54)
    advance(1,direct?0:1)
    assert(o.flight&&!o.alert&&!wave.horseSteps.size)
    assert(call.stoppedAt<=s.ctx.currentTime+.036)
    assert.equal(events.at(-1).kind,direct?'horseHit':'horse')
    const count=events.length
    p.yaw=-1.2
    while(o.flight&&!o.flight.landed)advance()
    assert.equal(events.length,count+1)
    const e=events.at(-1)
    assert(['horseLand','horseDiagonal'].includes(e.kind))
    located(e,new Vector3().copy(horseStep(o,0,true)),p)
    advance(90)
    assert(events.slice(count+1).some(v=>v.kind.endsWith('Drop')))
    assert(events.slice(count+1).every(v=>v.kind.endsWith('Drop')))
    assert(!wave.horseSteps.size&&!o.flight)
  }
})

test('The pulse checks speed and moving range, then uses the current listener heading',t=>{
  const {events,begin}=listen(t)
  const {place,p,restart,advance}=begin()
  const o=place()
  restart(109.999)
  advance(18)
  restart(110,16)
  advance(18)
  assert(!events.length)
  restart()
  advance()
  assert(!o.hit&&!events.length)
  p.yaw=1.22
  for(let i=0;i<17&&!events.length;i++)advance()
  assert(o.flight&&events[0].kind==='horse')
  located(events[0],new Vector3().copy(o),p)
  advance(120)
  assert.equal(events.filter(v=>v.kind==='horseLand'||v.kind==='horseDiagonal').length,1)
})

test('Eight horses share launch and landing layers. Diagonal beats stay out of both counts',t=>{
  const {s,hit,events,plays,flush,begin}=listen(t)
  const {place,start,advance}=begin()
  place(8)
  start(10,9,9)
  advance(1,1)
  advance(124)
  assert.equal(hit.cooldown,.16)
  assert.equal(s.wave.horse.cooldown,.19)
  assert.equal(s.wave.horseLand.cooldown,.23)
  assert.equal(s.cascades.voices.length,9)
  for(const key of ['horse','horseLand']){
    assert.equal(events.filter(e=>e.kind===key).length,8)
    assert.equal(s.cascades.groups.get(key).count,8)
    assert.equal(s.cascades.groups.get(key).next,3)
    assert.equal(plays.filter(v=>s.wave[key].clips.includes(v.buffer)).length,5)
  }
  assert.equal(s.cascades.groups.size,2)
  s.stopImpacts()
  s.ctx.currentTime=3
  s.onPressureBreak('horseHit',2,0,1,'horseBridle',{type:'horse'})
  for(let i=1;i<8;i++)s.onPressureBreak('horse',18,i)
  const g=s.cascades.groups.get('horse')
  assert.equal(g.count,8)
  assert.equal(g.clips,hit.clips)
  for(const dt of [0,.04,.061,.113,.167,.209]){
    s.ctx.currentTime=3+dt
    flush()
    assert.equal(g.next,[.06,.112,.166].filter(delay=>delay<=dt).length)
  }
  s.ctx.currentTime=3.211
  s.onPressureBreak('horse',10,1)
  assert.equal(g.count,1)
})

test('Mute, leaving the era and reset discard pending beat and warning sounds',t=>{
  const {s,plays,begin,flush}=listen(t)
  const {place,start,wave,advance,p}=begin()
  place()
  start(1.1)
  advance(1,1)
  s.onPressureBreak('horsePairDrop',4,1)
  s.toggle()
  const n=plays.length
  flush()
  advance(88)
  assert(!s.cascades.groups.size&&!s.horsePairs.best&&!s.groundDrops.best)
  assert.equal(plays.length,n)
  s.toggle()
  place()
  start(1.1)
  advance(1,1)
  assert(wave.horseSteps.size)
  p.age=0
  advance()
  assert(!wave.horseSteps.size)
  p.age=2
  place()
  start(1.1)
  advance(1,1)
  wave.reset(2)
  assert(!wave.horseSteps.size&&!wave.startled.size)
})
