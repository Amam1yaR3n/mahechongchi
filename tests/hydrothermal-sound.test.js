import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/hydrothermal/scene.js'
import {jetEntry} from '../src/hydrothermal.js'

test('Eight vent gestures start promptly and have different, clean takes',t=>{
  const {sound:s,plays}=setup(t)
  const banks=[s.smokerStops,s.smokerJets,s.smokerLip.clips,s.smokerSide.clips,
    s.smoker.clips,s.wave.smokerLip.clips,s.wave.smoker.clips,s.contacts.get('smokerDrop')]
  assert.deepEqual(banks.map(b=>b.length),[2,2,3,2,3,2,3,2])
  const seen=[]
  for(const b of banks)for(const clip of b){
    const x=clip.getChannelData(0)
    assert.equal(x[0],0)
    assert.equal(x.at(-1),0)
    assert(x.slice(0,800).some(v=>Math.abs(v)>.03))
    assert(x.every(v=>Math.abs(v)<.66))
    for(const prev of seen)assert.notDeepEqual(x,prev)
    seen.push(x)
  }
  const keys=['smoker',null,'smokerLip','smokerSide','smoker','smokerLip','smoker','smokerDrop']
  for(const [i,key] of keys.entries())for(let n=0;n<6;n++){
    s.ctx.currentTime+=.8
    if(i===1)s.crossJet(.7)
    else if(i<5)s.rockHit(i>0,45,3,key)
    else{
      s.onPressureBreak(key,7,5,.53)
      const voice=i===7?s.groundDrops:s.wave[key]
      voice.flush()
    }
    assert(banks[i].includes(plays.at(-1).buffer))
    assert.notEqual(plays.at(-1).buffer,plays.at(-2)?.buffer)
  }
})

test('A jet sounds once on entry at its live height, with no collision or cascade',t=>{
  const {sound:s,plays}=setup(t)
  const {place,wave,start,move,p}=fixture(s)
  const o=place(),main=o.pipes[0],high=o.h+3.1
  start(.2,main,high)
  wave.time=(1.465-main.phase)*main.period
  assert(jetEntry(o,p,0,-1,9,wave.time,false)>.99)
  assert.equal(jetEntry(o,p,0,-1,9,wave.time,true),null)
  assert.equal(jetEntry(o,p,0,-1,9,wave.time+main.period/2,false),null)
  assert(move(0,-1,6,100))
  assert(s.smokerJets.includes(plays[0].buffer))
  s.ctx.currentTime=.4
  assert(move(0,-1,.12,100))
  start(.2,main,high,1.4)
  assert(move(0,-1,9,100))
  assert.equal(plays.length,1)
  assert.equal(o.parts.length,4)
  assert.equal(s.cascades.groups.size,0)
  start(.3,main,5.15*main.s)
  assert(move(0,-1,9,330))
  start(.2,main,high)
  assert.equal(jetEntry(o,p,0,-1,9,wave.time,false),null)
  start(.2,main,o.h+.12)
  assert(jetEntry(o,p,0,-1,9,wave.time,false)>.99)
  s.toggle()
  assert(!s.jetVoice.voice)
  s.crossJet(1)
  assert.equal(plays.length,2)
})

test('330 removes a crown, 660 detaches a side or topples the site, and stops have one cooldown',t=>{
  const {sound:s,plays}=setup(t)
  const {place,start,move}=fixture(s)
  const o=place(),[main,side]=o.pipes
  start(.25,main,5.15*main.s)
  assert(!move(0,-1,9,329.99))
  assert(s.smokerStops.includes(plays.at(-1).buffer))
  s.ctx.currentTime=.17
  start(.5,side,0,-.45)
  assert(!move(0,-1,9,659.99))
  assert.equal(plays.length,1)
  assert(!s.cascades.groups.size)
  start(.3,main,5.15*main.s)
  assert(move(0,-1,9,330))
  assert(s.smokerLip.clips.includes(plays.at(-1).buffer))
  start(.55,side,0,-.45)
  assert(move(0,-1,9,660))
  assert(!o.hit&&s.smokerSide.clips.includes(plays.at(-1).buffer))
  start(.55)
  assert(move(0,-1,9,660))
  assert(o.hit&&s.smoker.clips.includes(plays.at(-1).buffer))
  assert.deepEqual([...s.cascades.groups.keys()],['smokerLip','smokerSide','smoker'])
  assert.equal(plays.length,4)
})

test('A wake peels both crowns as one event and cannot repeat until the bases come out',t=>{
  const {sound:s,plays}=setup(t)
  const {place,start,p,wave,world}=fixture(s)
  const o=place()
  for(const m of [1.649,1.65,1.65,3.299,3.3,3.3]){
    start(m,undefined,0,m<3.3?5:-6)
    wave.update(world,p,1/60,1,false,s.onPressureBreak)
    assert.equal(s.wave.smokerLip.count,Number(m>=1.65))
    assert.equal(s.wave.smoker.count,Number(m>=3.3))
    assert.equal(o.hit,m>=3.3)
  }
  assert.equal(s.wave.smokerLip.pan,-.25)
  assert.equal(s.wave.smoker.pan,.3)
  for(const bank of [s.wave.smokerLip,s.wave.smoker]){
    bank.flush()
    assert(bank.clips.includes(plays.at(-1).buffer))
  }
})

test('Relaunch waits for arrival, with distance attenuation and a surviving outer rim',t=>{
  const {sound:s}=setup(t)
  const {place,start,p,wave,world,tile}=fixture(s)
  const gains=[]
  for(const z of [24,9,15]){
    tile.objects.length=0
    s.stopImpacts()
    const o=place()
    start(110,undefined,0,0,z)
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,false,s.onPressureBreak)
    assert(!s.wave.smokerLip.count&&!s.wave.smoker.count)
    wave.update(world,p,.23,0,false,s.onPressureBreak)
    assert.equal(o.hit,z!==24)
    assert.equal(s.wave.smokerLip.count,Number(!o.hit))
    assert.equal(s.wave.smoker.count,Number(o.hit))
    if(o.hit)gains.push(s.wave.smoker.peak)
  }
  assert(gains[0]>gains[1])
})

test('Each detached part sounds on sea crossing, never on sinking or small debris',t=>{
  const {sound:s,plays}=setup(t)
  for(const [dt,reduced,far] of [[1/60,false,false],[.13,true,false],[.18,false,true]]){
    s.stopImpacts()
    plays.length=0
    const {place,start,move,wave,world,p}=fixture(s,reduced)
    place()
    start(.6)
    assert(move(0,-1,9,660))
    if(far)p.x+=140
    const entries=[]
    for(let i=1;i*dt<2;i++){
      s.ctx.currentTime=i*dt
      wave.update(world,p,dt,0,reduced,(kind,d,pan,w)=>{
        assert.equal(kind,'smokerDrop')
        assert(d<90&&w>0&&w<=.95)
        entries.push(i*dt)
        s.onPressureBreak(kind,d,pan,w)
      })
      s.groundDrops.flush()
    }
    assert.equal(entries.length,far?0:4)
    const drops=plays.filter(a=>s.contacts.get('smokerDrop').includes(a.buffer))
    if(!far){
      assert(entries[0]>.25&&entries.at(-1)<1.13)
      assert(drops.length>0&&drops.length<4)
    }else assert.equal(drops.length,0)
    assert.equal(s.cascades.groups.size,1)
    assert.equal(s.cascades.groups.get('smoker').count,1)
  }
})

test('Spray ducks only on playback, while 3/5/8 density layers share the existing nine voices',t=>{
  const {sound:s,motion}=setup(t)
  const p={age:5,running:true,v:75}
  const mix=()=>s.update(p,motion,false,'sea',1,{leftHeight:0,rightHeight:0})
  mix()
  assert.equal(s.waterSteps.gain.target.value,1)
  assert.equal(s.cascades.voices.length,9)
  for(const kind of ['smokerLip','smoker']){
    assert.equal(s[kind].cooldown,.09)
    assert.equal(s.wave[kind].cooldown,.14)
    s.rockHit(true,52,2,kind)
    for(let i=1;i<8;i++)s.onPressureBreak(kind,5,i%2?6:-8)
  }
  for(const time of [0,.036,.061,.113,.167,.209]){
    s.ctx.currentTime=time
    mix()
    assert(s.waterSteps.gain.target.value<.5)
    for(const kind of ['smokerLip','smoker']){
      const group=s.cascades.groups.get(kind)
      assert.equal(group.count,8)
      assert.equal(group.next,[.06,.112,.166].filter(delay=>time>=delay).length)
    }
  }
  s.ctx.currentTime=.211
  s.onPressureBreak('smoker',5,0)
  assert.equal(s.cascades.groups.get('smoker').count,1)
  s.stopImpacts()
  mix()
  assert.equal(s.waterSteps.gain.target.value,1)
  assert(!s.cascades.groups.size&&!s.wave.smoker.count)
})
