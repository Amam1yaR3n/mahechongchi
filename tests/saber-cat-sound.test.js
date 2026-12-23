import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {setup} from './audio-context.js'
import {directKmh,landLiftMach} from '../src/impact-speed.js'
import {fixture} from '../docs/audio/saber-cat/scene.js'

const {outputFiles}=buildSync({
  stdin:{contents:"export {contacts} from './src/contacts/sounds.js'; export {animalHits} from './src/wildlife/sounds.js'",resolveDir:process.cwd()},
  bundle:true,format:'esm',write:false,loader:{'.pcm':'binary'},
})
const {contacts,animalHits}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'))

function listen(t){
  const {sound:s,plays}=setup(t,null,null,null,animalHits,contacts)
  const {hit,warning}=s.giantHits.get('saberCat')
  const events=[],emit=s.onPressureBreak
  s.onPressureBreak=(kind,d,side,w,bank,cat)=>{
    events.push({kind,d,side,w,cat})
    emit(kind,d,side,w,bank,cat)
  }
  function flush(){for(const v of s.breakVoices)v.flush()}
  return {s,hit,warning,plays,events,flush}
}

test('Five feline actions use different pairs and the warning never adds a hit',t=>{
  const {s,hit,warning,plays}=listen(t)
  const banks=[s.contacts.get('saberCat'),hit.clips,s.wave.saberCat.clips,s.wave.saberCatLand.clips,warning.clips]
  const seen=[]
  for(const bank of banks){
    assert.equal(bank.length,2)
    for(const clip of bank){
      const x=clip.getChannelData(0)
      assert.equal(x[0],0)
      assert.equal(x.at(-1),0)
      assert(x.subarray(0,800).some(a=>Math.abs(a)>.03))
      assert(x.every(a=>Math.abs(a)<.66))
      for(const other of seen)assert.notDeepEqual(x,other)
      seen.push(x)
    }
  }
  for(const time of [0,.219,.221,.5]){
    s.ctx.currentTime=time
    s.onPressureBreak('saberCatAlert',9,-5)
  }
  assert.equal(plays.length,3)
  assert(plays.every(v=>warning.clips.includes(v.buffer)))
  assert.notEqual(plays[0].buffer,plays[1].buffer)
  assert.equal(s.cascades.groups.size,0)
  s.toggle()
  assert(plays.every(v=>v.stoppedAt!=null))
  s.onPressureBreak('saberCatAlert',1,0)
  assert.equal(plays.length,3)
})

test('A swept miss stays quiet and a blocked flinch plays only the padded contact',t=>{
  const {s,hit,plays,events,flush}=listen(t)
  const {place,cross}=fixture(s)
  const o=place(),limit=directKmh(o)
  assert(cross(o,limit+1,o.h+1))
  assert.equal(plays.length,0)
  assert(!cross(o,limit-1))
  assert(o.alert&&!o.hit)
  assert(s.contacts.get('saberCat').includes(plays[0].buffer))
  s.ctx.currentTime=.539
  assert(!cross(o,limit-1))
  assert.equal(plays.length,1)
  assert(!events.length&&!s.cascades.groups.size)
  s.ctx.currentTime=.55
  assert(!cross(o,limit-1))
  assert.equal(plays.length,2)
  assert.notEqual(plays[0].buffer,plays[1].buffer)
  s.ctx.currentTime=1.3
  assert(cross(o,limit))
  assert(cross(o,limit))
  flush()
  assert.equal(plays.length,3)
  assert(hit.clips.includes(plays.at(-1).buffer))
  assert.deepEqual(events.map(v=>v.kind),['saberCatHit'])
})

test('A warning starts once at 1.1 Mach, then yields only to the same animal',t=>{
  const {s,events,warning,plays,flush}=listen(t)
  for(const mode of ['stop','hit','lift']){
    s.stopImpacts()
    events.length=plays.length=0
    const {world,wave,place,cross,start,p}=fixture(s)
    const o=place()
    function pass(m,air=0){
      start(m,6,16,air)
      wave.update(world,p,1/60,1,false,s.onPressureBreak)
      flush()
    }
    pass(1.099)
    pass(1.1,10)
    assert(!o.alert&&!plays.length)
    pass(1.1)
    assert(o.alert&&!o.flight)
    const growl=plays[0]
    assert(warning.clips.includes(growl.buffer))
    assert.equal(events[0].cat,o)
    assert.equal(events[0].side,-6)
    s.ctx.currentTime+=.31
    pass(landLiftMach(o)-.001)
    assert.equal(events.length,1)
    assert(!s.cascades.groups.size)
    s.onPressureBreak('saberCat',9,-2,1,'saberCat',{...o})
    assert.equal(growl.stoppedAt,undefined)
    if(mode==='lift')pass(landLiftMach(o))
    else cross(o,directKmh(o)-(mode==='stop'?1:0))
    assert(growl.stoppedAt<=s.ctx.currentTime+.036)
    assert.equal(!!o.flight,mode!=='stop')
  }
})

test('A single launch produces one landing at the actual paw contact, even on short arcs',t=>{
  const {s,hit,plays,events,flush}=listen(t)
  for(const reduced of [false,true])for(const direct of [false,true]){
    s.stopImpacts()
    events.length=plays.length=0
    const {world,wave,place,p,start,cross}=fixture(s,reduced)
    const o=place()
    if(direct)assert(cross(o,directKmh(o)))
    else start(landLiftMach(o))
    for(let i=0;i<134;i++){
      s.ctx.currentTime+=1/60
      if(i===8)p.yaw=Math.PI
      const n=events.length
      wave.update(world,p,1/60,!direct&&!i?1:0,reduced,s.onPressureBreak)
      flush()
      if(i===0)assert((direct?hit:s.wave.saberCat).clips.includes(plays[0].buffer))
      if(i>0&&events.length>n){
        assert(o.flight.landed)
        assert.equal(o.y,world.height(o.x,o.z))
        assert(Math.abs(events[1].side-(p.x-o.x))<1e-6)
        assert(Math.abs(events[1].d-Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z))<1e-6)
        assert.equal(plays[0].stoppedAt,undefined)
      }
    }
    assert.deepEqual(events.map(e=>e.kind),[direct?'saberCatHit':'saberCat','saberCatLand'])
    assert.equal(plays.length,2)
    assert(s.wave.saberCatLand.clips.includes(plays[1].buffer))
    assert(!o.flight&&!o.hit)
  }
})

test('The pulse originates at the planted foot but sound follows the current listener',t=>{
  const {s,events,flush}=listen(t)
  for(const dx of [32,12]){
    const {world,wave,place,p,restart}=fixture(s)
    const o=place()
    restart(dx)
    p.x+=2
    p.yaw=Math.PI
    for(let i=0;i<24;i++){
      s.ctx.currentTime+=1/60
      world.moveTraffic(p,wave.time)
      wave.update(world,p,1/60,0,false,s.onPressureBreak)
      flush()
      if(!i)assert(!events.length)
    }
    if(dx===32)assert(!events.length&&!o.flight)
    else{
      assert(o.flight.nx<0)
      assert.equal(events.length,1)
      assert.equal(events[0].kind,'saberCat')
      assert(Math.abs(events[0].side-14)<.1)
    }
  }
})

test('Eight simultaneous launches and landings have independent 3/5/8 layers',t=>{
  const {s,events,plays,hit,flush}=listen(t)
  const {world,wave,p,start,place}=fixture(s)
  place(true)
  start(10,0,9)
  for(let i=0;i<150;i++){
    s.ctx.currentTime=i/60
    wave.update(world,p,1/60,i?0:1,false,s.onPressureBreak)
    flush()
  }
  assert.equal(hit.cooldown,.16)
  assert.equal(s.wave.saberCat.cooldown,.19)
  assert.equal(s.wave.saberCatLand.cooldown,.23)
  assert.equal(s.cascades.voices.length,9)
  for(const k of ['saberCat','saberCatLand']){
    assert.equal(events.filter(v=>v.kind===k).length,8)
    const g=s.cascades.groups.get(k)
    assert.equal(g.count,8)
    assert.equal(g.next,3)
    assert.equal(plays.filter(v=>s.wave[k].clips.includes(v.buffer)).length,5)
  }
  s.stopImpacts()
  s.onPressureBreak('saberCatHit',1,-2)
  s.onPressureBreak('saberCat',20,8)
  s.onPressureBreak('saberCat',13,6)
  assert.equal(s.cascades.groups.get('saberCat').count,3)
  assert.equal(s.cascades.groups.get('saberCat').clips,hit.clips)
  s.ctx.currentTime+=.211
  s.onPressureBreak('saberCat',13,6)
  assert.equal(s.cascades.groups.get('saberCat').count,1)
  s.toggle()
  const n=plays.length
  flush()
  assert.equal(plays.length,n)
  assert.equal(s.cascades.groups.size,0)
})
