import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/lava-dome/scene.js'
import {breakDome} from '../src/lava-dome.js'

test('All nine dome gestures start promptly and rotate clean, distinct takes',t=>{
  const {sound:s,plays}=setup(t)
  const banks=[s.domeStops,s.domeLobe.clips,s.domeShell.clips,s.lavaDome.clips,
    s.wave.domeLobe.clips,s.wave.domeShell.clips,s.wave.lavaDome.clips,
    s.contacts.get('domeDrop'),s.contacts.get('domeLidDrop')]
  assert.deepEqual(banks.map(b=>b.length),[2,2,3,3,2,3,3,3,2])
  const seen=[]
  for(const b of banks)for(const clip of b){
    const x=clip.getChannelData(0)
    assert.equal(x[0],0)
    assert.equal(x.at(-1),0)
    assert(x.slice(0,800).some(v=>Math.abs(v)>.03))
    assert(x.every(v=>Math.abs(v)<.74))
    for(const prev of seen)assert.notDeepEqual(x,prev)
    seen.push(x)
  }
  const keys=['lavaDome','domeLobe','domeShell','lavaDome','domeLobe','domeShell','lavaDome','domeDrop','domeLidDrop']
  for(const [i,key] of keys.entries())for(let n=0;n<5;n++){
    s.ctx.currentTime+=.83
    if(i<4)s.rockHit(i>0,43,2,key)
    else if(i>=7){
      s.onPressureBreak('rockDrop',7,-2,.6,key)
      s.groundDrops.flush()
    }else{
      s.onPressureBreak(key,7,-2)
      s.wave[key].flush()
    }
    assert(banks[i].includes(plays.at(-1).buffer))
    assert.notEqual(plays.at(-1).buffer,plays.at(-2)?.buffer)
  }
})

test('Cold toe and hot shell sound separately at 550, with no sound above or after clearance',t=>{
  const {sound:s,plays}=setup(t)
  const {place,run}=fixture(s)
  const o=place()
  assert(run(1100,11,26,2))
  assert(run(1100,0,26,o.h+.2))
  // A long airborne test step can end on the ash. The runner's own
  // landing is allowed, but there must be no knock or fracture.
  assert(plays.every(a=>s.landingVoice.voice?.sources.has(a)))
  assert.equal(o.parts.length,12)
  plays.length=0
  assert(!run(549.99,11))
  assert(s.domeStops.includes(plays[0].buffer))
  s.ctx.currentTime=.208
  assert(!run(549.99,-9))
  assert.equal(plays.length,1)
  assert(!s.cascades.groups.size)
  assert(run(550,11))
  assert(s.domeLobe.clips.includes(plays[1].buffer))
  assert(run(550,11))
  assert.equal(plays.length,2)
  assert(run(550,-9,13))
  assert(s.domeShell.clips.includes(plays[2].buffer))
  assert.equal(o.parts.length,10)
  assert.equal(s.cascades.groups.get('domeShell').count,2)
  assert(!s.cascades.groups.has('lavaDome'))
})

test('The buried core stops at 1099.99, breaks at 1100 and stays audible behind same-step plates',t=>{
  const {sound:s,plays}=setup(t)
  for(const mode of ['blocked','through','cap']){
    s.stopImpacts()
    plays.length=0
    const {place,run,move}=fixture(s)
    const o=place()
    if(mode==='blocked'){
      assert(!run(1099.99))
      assert(s.domeStops.includes(plays.at(-1).buffer))
      assert(!o.hit&&!s.cascades.groups.has('lavaDome'))
      assert(move(0,-1,1,1100))
    }else assert(run(1100,0,26,mode==='cap'?5.3*o.s:0))
    if(mode!=='cap'){
      assert(s.domeLobe.clips.includes(plays[0].buffer))
      assert(s.domeShell.clips.includes(plays[1].buffer))
      assert.equal(s.cascades.groups.get('domeShell').count,2)
    }else assert.equal(plays.length,1)
    assert(o.hit&&s.lavaDome.clips.includes(plays.at(-1).buffer))
    assert.equal(s.cascades.groups.get('lavaDome').count,1)
    assert(!s.cascades.groups.has('rock'))
  }
})

test('Windward plates sound as one release at Mach 2.2, with a single finish at 7.7',t=>{
  const {sound:s,plays}=setup(t)
  const {place,start,p,world,wave}=fixture(s)
  const o=place()
  for(const m of [2.199,2.2,2.2,7.699,7.7,7.7]){
    start(m,m<7.7?-9:10,7)
    wave.update(world,p,1/60,1,false,s.onPressureBreak)
    assert.equal(s.wave.domeShell.count,Number(m>=2.2))
    assert.equal(s.wave.lavaDome.count,Number(m>=7.7))
    assert.equal(o.hit,m>=7.7)
    if(m>=2.2&&m<7.7)assert.equal(o.parts.length,7)
  }
  assert(s.wave.domeShell.pan>0&&s.wave.domeShell.pan<9/20)
  assert.equal(s.wave.lavaDome.pan,-.5)
  for(const key of ['domeShell','lavaDome']){
    s.wave[key].flush()
    assert(s.wave[key].clips.includes(plays.at(-1).buffer))
    assert.equal(s.cascades.groups.get(key).count,1)
  }
})

test('A passing front encountering only a cold remnant selects its lighter release',t=>{
  const {sound:s,plays}=setup(t)
  const {place,start,p,world,wave}=fixture(s)
  const o=place()
  for(const a of o.parts.slice(1)){
    if(a[0]!=='domeLobeC')assert(breakDome(wave,o,0,-1,false,false,a))
  }
  start(2.2,12,7)
  wave.update(world,p,1/60,1,false,s.onPressureBreak)
  assert.equal(o.parts.length,1)
  assert(!o.hit&&!s.wave.domeShell.count&&s.wave.domeLobe.count===1)
  s.wave.domeLobe.flush()
  assert(s.wave.domeLobe.clips.includes(plays[0].buffer))
  assert.equal(s.cascades.groups.get('domeShell').count,1)
})

test('Restart edge peels and the inner wave bursts, panned and attenuated after arrival',t=>{
  const {sound:s}=setup(t)
  const gains=[]
  for(const z of [31,13,20]){
    s.stopImpacts()
    const {place,start,p,world,wave}=fixture(s)
    const o=place()
    start(110,0,z)
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,false,s.onPressureBreak)
    assert(!s.wave.lavaDome.count&&!s.wave.domeShell.count)
    wave.update(world,p,.23,0,false,s.onPressureBreak)
    assert.equal(o.hit,z!==31)
    assert.equal(s.wave.domeShell.count,Number(!o.hit))
    assert.equal(s.wave.lavaDome.count,Number(o.hit))
    if(o.hit)gains.push(s.wave.lavaDome.peak)
  }
  assert(gains[0]>gains[1])
})

test('Eleven plates and one lid share the existing ground voices, with no extra cinder hits',t=>{
  const {sound:s,plays}=setup(t)
  for(const reduced of [false,true]){
    const {place,run,p,world,wave}=fixture(s,reduced)
    s.stopImpacts()
    s.ctx.currentTime=0
    place()
    run(1100)
    const drops=[],times=[]
    for(let i=0;i<110;i++){
      s.ctx.currentTime=i/60
      wave.update(world,p,1/60,0,reduced,(kind,d,pan,w,bank)=>{
        assert.equal(kind,'rockDrop')
        assert(d>0&&d<90)
        drops.push({bank,w})
        s.onPressureBreak(kind,d,pan,w,bank)
      })
      const prior=plays.length
      s.groundDrops.flush()
      if(plays.length>prior)times.push(i/60)
    }
    assert.equal(drops.length,12)
    const lid=drops.at(-1)
    assert.equal(lid.bank,'domeLidDrop')
    assert(drops.slice(0,-1).every(a=>a.bank==='domeDrop'&&a.w<lid.w))
    assert(times.length>=2&&times.length<drops.length)
    assert(times.every((v,i)=>!i||v-times[i-1]>=.115))
    assert(s.contacts.get('domeLidDrop').includes(plays.at(-1).buffer))
    assert.equal(s.cascades.groups.get('domeShell').count,2)
    assert.equal(s.cascades.groups.get('lavaDome').count,1)
  }
})

test('The outer layer and the core have independent 3/5/8 groups and share nine voices',t=>{
  const {sound:s,plays}=setup(t)
  assert.equal(s.cascades.voices.length,9)
  for(const key of ['domeLobe','domeShell','lavaDome']){
    assert.equal(s[key].cooldown,.09)
    assert.equal(s.wave[key].cooldown,.14)
  }
  for(const key of ['domeShell','lavaDome']){
    s.rockHit(true,60,3,key)
    for(let i=1;i<8;i++)s.onPressureBreak(key==='domeShell'&&i%2?'domeLobe':key,6,i%2?5:-6)
  }
  for(const time of [0,.036,.061,.113,.167,.209]){
    s.ctx.currentTime=time
    for(const v of s.breakVoices)v.flush()
    for(const key of ['domeShell','lavaDome']){
      const g=s.cascades.groups.get(key)
      assert.equal(g.count,8)
      assert.equal(g.next,[.06,.112,.166].filter(d=>time>=d).length)
    }
  }
  s.ctx.currentTime=.211
  s.onPressureBreak('domeLobe',4,0)
  assert.equal(s.cascades.groups.get('domeShell').count,1)
  s.toggle()
  const last=plays.length
  s.rockHit(true,52,4,'lavaDome')
  s.onPressureBreak('domeLobe',4,0)
  for(const v of s.breakVoices)v.flush()
  assert(!s.cascades.groups.size&&!s.wave.domeLobe.count)
  assert.equal(plays.length,last)
})
