import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/lava-fountain/scene.js'

test('Nine fountain gestures rotate distinct contacts with clean starts and tails',t=>{
  const {sound:s,plays}=setup(t)
  const banks=[s.fountainStops,s.fountainPool,s.fountainRim.clips,s.fountain.clips,
    s.wave.fountainFlow.clips,s.wave.fountainRim.clips,s.wave.fountain.clips,
    s.contacts.get('fountainBankDrop'),s.contacts.get('fountainBeadDrop')]
  assert.deepEqual(banks.map(a=>a.length),[2,3,3,3,3,3,3,3,2])
  const seen=[]
  for(const clip of banks.flat()){
    const x=clip.getChannelData(0)
    assert.equal(x[0],0)
    assert.equal(x.at(-1),0)
    assert(x.slice(0,800).some(a=>Math.abs(a)>.03))
    assert(x.every(a=>Math.abs(a)<.69))
    for(const prev of seen)assert.notDeepEqual(x,prev)
    seen.push(x)
  }
  const keys=['fountain',null,'fountainRim','fountain','fountainFlow','fountainRim','fountain','fountainBankDrop','fountainBeadDrop']
  for(const [i,key] of keys.entries())for(let n=0;n<5;n++){
    s.ctx.currentTime+=.85
    if(i===1)s.crossFountain(.6)
    else if(i<4)s.rockHit(i>0,48,2,key)
    else if(i<7){
      s.onPressureBreak(key,6,-1)
      s.wave[key].flush()
    }else{
      s.onPressureBreak(i===7?'rockDrop':key,6,-1,.7,key)
      s.groundDrops.flush()
    }
    assert(banks[i].includes(plays.at(-1).buffer))
    assert.notEqual(plays.at(-1).buffer,plays.at(-2)?.buffer)
  }
})

test('Only a new pool disturbance plays, following the 820 ms gate and the eruption envelope',t=>{
  const {sound:s,plays}=setup(t)
  const {place,run,wave}=fixture(s)
  const o=place()
  assert(run(2000,0,6))
  assert(!o.wind&&plays.every(a=>s.landingVoice.voice?.sources.has(a)))
  plays.length=0
  wave.time=(.89-o.phase)*o.period
  assert(run(45))
  assert(s.fountainPool.includes(plays[0].buffer))
  const quiet=plays[0].output.gain.value
  s.ctx.currentTime+=.819
  wave.time+=.819
  assert(run(2000))
  assert.equal(plays.length,1)
  wave.time=(1.32-o.phase)*o.period
  s.ctx.currentTime=2
  assert(run(2000))
  assert.equal(plays.length,2)
  assert(plays[1].output.gain.value>quiet)
  assert(!s.cascades.groups.size)
})

test('A glancing hit blocks once below 440, sheds one lip at 440, then clears silently',t=>{
  const {sound:s,plays}=setup(t)
  const {place,run}=fixture(s)
  const o=place()
  assert(!run(439.99,4.65))
  assert(s.fountainStops.includes(plays[0].buffer))
  s.ctx.currentTime=.209
  assert(!run(439.99,4.65))
  assert.equal(plays.length,1)
  assert(!s.cascades.groups.size)
  assert(run(440,4.65))
  assert(s.fountainRim.clips.includes(plays[1].buffer))
  assert.equal(o.parts.length,5)
  assert(run(15,4.65))
  assert.equal(plays.length,2)
  assert.equal(s.cascades.groups.get('fountainRim').count,1)
  assert(!s.cascades.groups.has('fountain'))
})

test('A 990 km/h impact and losing the last lip both sound the shutdown exactly once',t=>{
  const {sound:s,plays}=setup(t)
  for(const kmh of [989.99,990]){
    s.stopImpacts()
    plays.length=0
    const {place,run}=fixture(s)
    const o=place()
    assert(run(kmh,-2.35))
    if(kmh<990){
      assert.equal(o.parts.length,3)
      assert.equal(s.cascades.groups.get('fountainRim').count,3)
      assert(!s.cascades.groups.has('fountain'))
      assert(run(kmh,2.35))
      assert.equal(s.cascades.groups.get('fountainRim').count,5)
    }else assert(!s.cascades.groups.has('fountainRim'))
    assert(o.hit&&run(990,0))
    assert.equal(plays.filter(a=>s.fountain.clips.includes(a.buffer)).length,1)
    assert.equal(s.cascades.groups.get('fountain').count,1)
    assert(!s.cascades.groups.has('rock')&&!s.poolVoice.voice)
  }
})

test('At Mach 1.1, 2.2 and 5.5, only actual new flow, bank loss and shutdown make sound',t=>{
  const {sound:s}=setup(t)
  const {place,start,p,world,wave}=fixture(s)
  const o=place(),before=o.parts.slice()
  for(const mach of [1.099,1.1,1.1,2.199,2.2,2.2,5.499,5.5,5.5]){
    start(mach,mach<5.5?-6:7)
    wave.update(world,p,1/60,1,false,s.onPressureBreak)
    assert.equal(s.wave.fountainFlow.count,Number(mach>=1.1))
    assert.equal(s.wave.fountainRim.count,Number(mach>=2.2))
    assert.equal(s.wave.fountain.count,Number(mach>=5.5))
    assert(!s.cascades.groups.has('fountainFlow'))
    assert.equal(o.hit,mach>=5.5)
    if(mach>=2.2&&mach<5.5){
      const lost=before.filter(a=>!o.parts.includes(a))
      const x=lost.reduce((sum,a)=>sum+a[1],0)/lost.length
      assert(Math.abs(s.wave.fountainRim.pan-(x-p.x)/20)<1e-8)
    }
  }
  assert.equal(s.wave.fountainFlow.pan,.3)
  assert.equal(s.wave.fountain.pan,-.35)
  assert.equal(s.cascades.groups.size,2)
})

test('Restart pulse has three audible zones only after it reaches the fissure',t=>{
  const {sound:s}=setup(t)
  const kinds=['fountainFlow','fountainRim','fountain']
  for(const [z,key] of [[29,null],[27,kinds[0]],[25,kinds[1]],[10,kinds[2]]]){
    s.stopImpacts()
    const {place,start,p,world,wave}=fixture(s)
    place()
    start(110,0,z)
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,false,s.onPressureBreak)
    assert(kinds.every(k=>!s.wave[k].count))
    wave.update(world,p,.23,0,false,s.onPressureBreak)
    for(const k of kinds)assert.equal(s.wave[k].count,Number(k===key))
  }
})

test('Each surge tracks one real bead, ground hits stay bounded and pooled particles forget their source',t=>{
  const {sound:s,plays}=setup(t)
  for(const reduced of [false,true])for(const kmh of [110,990]){
    s.stopImpacts()
    s.ctx.currentTime=0
    const {place,run,p,world,wave}=fixture(s,reduced)
    place()
    run(kmh,kmh===110?0:-2.35)
    const beads=wave.chips.filter(b=>b.type==='meltBead'&&b.life>0)
    assert.equal(beads.length,reduced?7:22)
    const tagged=beads.filter(b=>b.fountainDrop)
    assert.equal(tagged.length,1)
    const bead=tagged[0]
    assert.equal(bead.w,Math.max(...beads.map(b=>b.w)))
    const hits=[],times=[]
    for(let i=0;i<96;i++){
      s.ctx.currentTime=i/60
      wave.update(world,p,1/60,0,reduced,(kind,d,pan,w,bank)=>{
        if(kind==='fountainBeadDrop'){
          assert(bead.vy<0&&bead.y<bead.floor)
          assert.equal(d,Math.hypot(bead.x-p.x,bead.floor-p.y,bead.z-p.z))
          assert(w<.51)
        }else{
          assert.equal(kind,'rockDrop')
          assert.equal(bank,'fountainBankDrop')
          assert(w>.51)
        }
        hits.push(kind)
        s.onPressureBreak(kind,d,pan,w,bank)
      })
      const prior=plays.length
      s.groundDrops.flush()
      if(plays.length>prior)times.push(i/60)
    }
    assert.equal(hits.filter(k=>k==='fountainBeadDrop').length,1)
    assert.equal(hits.length,kmh===110?1:7)
    assert(times.length>0&&times.length<=2)
    assert(times.every((time,i)=>!i||time-times[i-1]>=.115))
    if(kmh===110)assert(s.contacts.get('fountainBeadDrop').includes(plays.at(-1).buffer))
    assert.equal(s.cascades.groups.size,Number(kmh===990))
    wave.chipIndex=wave.chips.indexOf(bead)
    const other=wave.chip(0,1,0,0,0,0,1,1,1,0,()=>.5,0,'meltBead')
    assert.equal(other,bead)
    assert(!other.fountainDrop)
  }
})

test('Banks and shutoffs combine with their own wave hits at 3/5/8 and stop immediately on mute',t=>{
  const {sound:s,plays}=setup(t)
  assert.equal(s.cascades.voices.length,9)
  const keys=['fountainRim','fountain']
  for(const key of keys){
    assert.equal(s[key].cooldown,.09)
    assert.equal(s.wave[key].cooldown,.14)
    s.rockHit(true,60,2,key)
    for(let i=1;i<8;i++)s.onPressureBreak(key,7,i%2?4:-5)
  }
  for(const time of [0,.036,.061,.113,.167,.209]){
    s.ctx.currentTime=time
    for(const v of s.breakVoices)v.flush()
    for(const key of keys){
      const g=s.cascades.groups.get(key)
      assert.equal(g.count,8)
      assert.equal(g.next,[.06,.112,.166].filter(d=>time>=d).length)
    }
  }
  s.ctx.currentTime=.211
  s.onPressureBreak('fountainRim',4,0)
  assert.equal(s.cascades.groups.get('fountainRim').count,1)
  s.crossFountain(1)
  s.onPressureBreak('fountainFlow',4,0)
  assert(s.poolVoice.voice&&s.wave.fountainFlow.count)
  s.toggle()
  const last=plays.length
  s.rockHit(true,52,4,'fountain')
  s.crossFountain(1)
  s.onPressureBreak('fountainFlow',4,0)
  for(const v of s.breakVoices)v.flush()
  assert(!s.cascades.groups.size&&!s.poolVoice.voice&&!s.wave.fountainFlow.count)
  assert.equal(plays.length,last)
})
