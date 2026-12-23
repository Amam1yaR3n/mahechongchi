import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/pumice/scene.js'

test('Seven floating stone gestures rotate 20 different takes with clean attacks and tails',t=>{
  const {sound:s,plays}=setup(t)
  const banks=[s.pumicePush,s.pumiceSmall.clips,s.pumice.clips,s.wave.pumiceSmall.clips,
    s.wave.pumice.clips,s.contacts.get('pumiceSkipDrop'),s.contacts.get('pumiceSinkDrop')]
  assert.deepEqual(banks.map(b=>b.length),[2,3,3,3,3,3,3])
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
  const keys=['pumice','pumiceSmall','pumice','pumiceSmall','pumice','pumiceSkipDrop','pumiceSinkDrop']
  for(const [i,key] of keys.entries())for(let n=0;n<6;n++){
    s.ctx.currentTime+=.72
    if(i<3)s.rockHit(i>0,42,2,key)
    else{
      s.onPressureBreak(key,5,-3,.6)
      const voice=i<5?s.wave[key]:s.groundDrops
      voice.flush()
    }
    assert(banks[i].includes(plays.at(-1).buffer))
    assert.notEqual(plays.at(-1).buffer,plays.at(-2)?.buffer)
  }
})

test('The channel and high pass stay quiet. A push can sound only when an actual new displacement starts',t=>{
  const {sound:s,plays}=setup(t)
  const {place,wave,cross}=fixture(s)
  const o=place()
  cross(0,550)
  assert.equal(plays.length,0)
  cross(-1.8,550,o.h+.8)
  // A long airborne step ends with the runner's own water landing.
  assert.equal(plays.length,1)
  assert(s.seaSteps.clips.includes(plays[0].buffer))
  assert(o.rocks.length===8&&o.rocks.every(a=>!a.push))
  plays.length=0
  cross(-7.44,109.99)
  assert(s.pumicePush.includes(plays[0].buffer))
  const a=o.rocks[1],push=a.push
  assert(push&&!o.hit)
  s.ctx.currentTime=.21
  s.rockHit(false,10,2,'pumice')
  assert.equal(plays.length,1)
  // Even after the audio cooldown the moving rock still has a hold time.
  s.ctx.currentTime=.39
  cross(-7.44,109.99)
  assert.equal(plays.length,1)
  assert.equal(a.push,push)
  s.ctx.currentTime=wave.time=push.hold+2
  cross(-7.44,109.99)
  assert.notEqual(a.push,push)
  assert.equal(plays.length,2)
  assert(!s.cascades.groups.size)
  assert.equal(o.rocks.length,8)
})

test('A long step preserves the small launch before the slab yields or breaks at 220',t=>{
  const {sound:s,plays}=setup(t)
  for(const speed of [219.99,220]){
    s.stopImpacts()
    plays.length=0
    const {place,cross}=fixture(s)
    const o=place()
    cross(-2.5,speed)
    assert.equal(plays.length,2)
    assert(s.pumiceSmall.clips.includes(plays[0].buffer))
    assert.equal(s.cascades.groups.get('pumiceSmall').count,1)
    assert.equal(o.hit,speed===220)
    if(o.hit){
      assert(s.pumice.clips.includes(plays[1].buffer))
      assert.equal(s.cascades.groups.get('pumice').count,1)
      cross(-2.5,speed)
      assert.equal(plays.length,2)
    }else{
      assert(o.rocks[0].push&&s.pumicePush.includes(plays[1].buffer))
      assert(!s.cascades.groups.has('pumice'))
    }
    assert(!s.cascades.groups.has('rock'))
  }
})

test('At 110 a single stone skips once and re-enters more quietly, following the physical swell',t=>{
  const {sound:s,plays}=setup(t)
  for(const reduced of [false,true]){
    s.stopImpacts()
    s.ctx.currentTime=0
    plays.length=0
    const {place,cross,wave,world,p}=fixture(s,reduced)
    const o=place()
    cross(-7.44,110)
    assert.equal(o.rocks.length,7)
    assert(s.pumiceSmall.clips.includes(plays[0].buffer))
    const b=wave.blocks.find(a=>a.life>0)
    const contacts=[]
    for(let i=0;i<99;i++){
      s.ctx.currentTime=i/60
      const first=b.bounce
      wave.update(world,p,1/60,0,reduced,(kind,d,pan,w)=>{
        assert.equal(kind,first?'pumiceSkipDrop':'pumiceSinkDrop')
        assert(first?b.vy>0&&b.life>0:b.life===0)
        assert(d>0&&d<90)
        contacts.push({kind,w})
        s.onPressureBreak(kind,d,pan,w)
      })
      s.groundDrops.flush()
    }
    assert.equal(contacts.length,2)
    assert(contacts[1].w<contacts[0].w)
    assert.equal(plays.length,3)
    assert(s.contacts.get('pumiceSkipDrop').includes(plays[1].buffer))
    assert(s.contacts.get('pumiceSinkDrop').includes(plays[2].buffer))
    assert.equal(s.cascades.groups.size,1)
    assert.equal(s.cascades.groups.get('pumiceSmall').count,1)
  }
})

test('A full dispersal reports 12 skips and 12 re-entries within the shared ground budget',t=>{
  const {sound:s,plays}=setup(t)
  for(const far of [false,true]){
    s.stopImpacts()
    s.ctx.currentTime=0
    const {place,cross,p,wave,world}=fixture(s)
    place()
    cross(-1.8,220)
    if(far)p.x+=160
    const times=[],events=[]
    for(let i=0;i<100;i++){
      s.ctx.currentTime=i/60
      wave.update(world,p,1/60,0,false,(k,...args)=>{
        events.push(k)
        s.onPressureBreak(k,...args)
      })
      const before=plays.length
      s.groundDrops.flush()
      if(plays.length>before)times.push(i/60)
    }
    for(const k of ['pumiceSkipDrop','pumiceSinkDrop'])
      assert.equal(events.filter(a=>a===k).length,far?0:12)
    if(far)assert(!times.length)
    else{
      assert(times.length>=2&&times.length<=4)
      assert(times.every((v,i)=>!i||v-times[i-1]>=.115))
      assert(times.every((v,i)=>i<2||v-times[i-2]>=.42))
    }
    assert.equal(s.cascades.groups.size,1)
    assert.equal(s.cascades.groups.get('pumice').count,1)
  }
})

test('Only newly released stones sound on each side at Mach 1.1 and 1.32',t=>{
  const {sound:s,plays}=setup(t)
  const {start,place,p,wave,world}=fixture(s)
  const o=place()
  for(const m of [1.099,1.1,1.1,1.319,1.32,1.32]){
    start(m,m<1.32?-9:9,8)
    wave.update(world,p,1/60,1,false,s.onPressureBreak)
    assert.equal(s.wave.pumiceSmall.count,Number(m>=1.1))
    assert.equal(s.wave.pumice.count,Number(m>=1.32))
    assert.equal(o.hit,m>=1.32)
    if(m>=1.1&&m<1.32)assert.equal(o.rocks.length,5)
  }
  assert(s.wave.pumiceSmall.pan>0&&s.wave.pumiceSmall.pan<9/20)
  assert(s.wave.pumice.pan<0)
  for(const key of ['pumiceSmall','pumice']){
    s.wave[key].flush()
    assert(s.wave[key].clips.includes(plays.at(-1).buffer))
    assert.equal(s.cascades.groups.get(key).count,1)
  }
})

test('A restart tracks the bobbing cluster until arrival, selecting edge or inner sound with distance',t=>{
  const {sound:s}=setup(t)
  const gains=[]
  for(const z of [27,12,21]){
    s.stopImpacts()
    const {place,start,p,world,wave}=fixture(s)
    const o=place()
    start(110,0,z)
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,false,s.onPressureBreak)
    assert(!s.wave.pumice.count&&!s.wave.pumiceSmall.count)
    wave.update(world,p,.23,0,false,s.onPressureBreak)
    assert.equal(o.hit,z!==27)
    assert.equal(s.wave.pumiceSmall.count,Number(!o.hit))
    assert.equal(s.wave.pumice.count,Number(o.hit))
    if(o.hit)gains.push(s.wave.pumice.peak)
  }
  assert(gains[0]>gains[1])
})

test('Small and full releases use the existing 3/5/8 layers, with temporary spray ducking and mute reset',t=>{
  const {sound:s,motion,plays}=setup(t)
  const p={age:5,running:true,v:32}
  const mix=()=>s.update(p,motion,false,'sea',1,{leftHeight:0,rightHeight:0})
  mix()
  assert.equal(s.waterSteps.gain.target.value,1)
  assert.equal(s.cascades.voices.length,9)
  for(const key of ['pumiceSmall','pumice']){
    assert.equal(s[key].cooldown,.09)
    assert.equal(s.wave[key].cooldown,.14)
    s.rockHit(true,31,2,key)
    for(let i=1;i<8;i++)s.onPressureBreak(key,4,i%2?6:-6)
  }
  for(const time of [0,.036,.061,.113,.167,.209]){
    s.ctx.currentTime=time
    mix()
    assert(s.waterSteps.gain.target.value<.5)
    for(const key of ['pumiceSmall','pumice']){
      const g=s.cascades.groups.get(key)
      assert.equal(g.count,8)
      assert.equal(g.next,[.06,.112,.166].filter(d=>time>=d).length)
    }
  }
  s.ctx.currentTime=.211
  s.onPressureBreak('pumiceSmall',8,0)
  assert.equal(s.cascades.groups.get('pumiceSmall').count,1)
  s.rockHit(false,8,1,'pumiceSmall')
  assert(s.floatVoice.voice)
  s.toggle()
  const n=plays.length
  s.rockHit(false,8,1,'pumiceSmall')
  s.onPressureBreak('pumice',8,0)
  mix()
  assert.equal(plays.length,n)
  assert.equal(s.waterSteps.gain.target.value,1)
  assert(!s.cascades.groups.size&&!s.wave.pumiceSmall.count&&!s.floatVoice.voice)
})
