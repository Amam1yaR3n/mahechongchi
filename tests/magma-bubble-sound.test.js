import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/magma-bubble/scene.js'
import {drawBubble} from '../src/magma-bubble.js'

test('Five bubble gestures rotate distinct clean takes, including both sides of a flex',t=>{
  const {sound:s,plays}=setup(t)
  const banks=[s.bubbleDips,s.bubbleReturns,s.magmaBubble.clips,s.wave.magmaBubble.clips,s.contacts.get('bubbleDrop')]
  assert.deepEqual(banks.map(a=>a.length),[3,3,4,4,3])
  const seen=[]
  for(const clip of banks.flat()){
    const x=clip.getChannelData(0)
    assert.equal(x[0],0)
    assert.equal(x.at(-1),0)
    assert(x.slice(0,800).some(v=>Math.abs(v)>.03))
    assert(x.every(v=>Math.abs(v)<.67))
    for(const prev of seen)assert.notDeepEqual(x,prev)
    seen.push(x)
  }
  for(let i=0;i<banks.length;i++)for(let n=0;n<6;n++){
    s.ctx.currentTime+=.83
    if(i===0||i===2)s.bubbleHit(i===2,.9)
    else if(i===1)s.onPressureBreak('bubbleReturn',5,-2,.9)
    else if(i===3){
      s.onPressureBreak('magmaBubble',5,-2,.9)
      s.wave.magmaBubble.flush()
    }else{
      s.onPressureBreak('bubbleDrop',5,-2,.45)
      s.groundDrops.flush()
    }
    assert(banks[i].includes(plays.at(-1).buffer))
    assert.notEqual(plays.at(-2)?.buffer,plays.at(-1).buffer)
  }
})

test('An idle eruption, a pool, a missed film and a high pass give no contact sounds',t=>{
  const {sound:s,plays}=setup(t)
  const {place,p,run,start,world,wave}=fixture(s)
  const o=place(-.05)
  const tick=(dt,moved=0)=>wave.update(world,p,dt,moved,false,s.onPressureBreak)
  tick(.09)
  assert(run(80))
  tick(.51)
  assert(run(79))
  start(1.1,-4)
  tick(1/60,1)
  assert(!o.flex&&!o.hit&&!s.wave.magmaBubble.count)
  tick(1)
  assert(run(800,2.3))
  assert(run(800,0,6))
  start(1.1,-4,12,3)
  tick(1/60,1)
  assert(!o.hit&&!wave.bubbleContacts.size&&!s.cascades.groups.size)
  assert(!plays.some(a=>s.bubbleDips.includes(a.buffer)||s.magmaBubble.clips.includes(a.buffer)))
})

test('79.99 km/h depresses a live film once and it rebounds on the first neutral crossing',t=>{
  const {sound:s,plays}=setup(t)
  const {place,run,p,wave,world}=fixture(s)
  const o=place(2.61)
  assert(run(79.99,1))
  assert(o.flex&&!o.hit&&s.bubbleDips.includes(plays[0].buffer))
  const tick=dt=>{
    s.ctx.currentTime+=dt
    wave.update(world,p,dt,0,false,s.onPressureBreak)
  }
  tick(Math.PI/11-.001)
  assert(run(79.99,1))
  assert.equal(plays.length,1)
  tick(.002)
  assert.equal(plays.length,2)
  assert(s.bubbleReturns.includes(plays[1].buffer))
  assert(!wave.bubbleContacts.size&&!s.cascades.groups.size)
  tick(.8-wave.time)
  assert(run(79.99))
  assert.equal(plays.length,2)
  tick(.001)
  assert(run(79.99))
  assert.equal(plays.length,3)
  assert(s.bubbleDips.includes(plays[2].buffer))
})

test('Direct rupture, a bow wave on the rebound frame, and natural deflation all cancel the return',t=>{
  const {sound:s,plays}=setup(t)
  for(const mode of ['direct','wave','idle']){
    s.stopImpacts()
    plays.length=0
    const {world,p,wave,start,place,run}=fixture(s)
    const o=place(mode==='idle'?-.13:-.66)
    assert(run(60))
    wave.update(world,p,.12,0,false,s.onPressureBreak)
    if(mode==='direct')assert(run(80))
    if(mode==='wave')start(1.1,-4)
    wave.update(world,p,.17,mode==='wave'?1:0,false,s.onPressureBreak)
    assert.equal(o.hit,mode!=='idle')
    assert.equal(s.wave.magmaBubble.count,Number(mode==='wave'))
    assert(!plays.some(a=>s.bubbleReturns.includes(a.buffer)))
    assert.equal(wave.bubbleContacts.size,Number(o.hit))
  }
})

test('An 80 km/h rupture follows live film size and never replays on the torn membrane',t=>{
  const {sound:s,plays}=setup(t)
  const levels=[],rates=[]
  for(const age of [1.56,-.43]){
    s.stopImpacts()
    plays.length=0
    const {place,run}=fixture(s)
    const o=place(age)
    assert(run(80)&&o.hit)
    assert(run(880))
    assert.equal(plays.length,1)
    assert(s.magmaBubble.clips.includes(plays[0].buffer))
    rates.push(plays[0].playbackRate.value)
    levels.push(plays[0].output.gain.value)
    assert.equal(s.cascades.groups.get('magmaBubble').count,1)
    assert(!s.cascades.groups.has('gravel'))
  }
  assert(levels[0]<levels[1]&&rates[0]>rates[1])
})

test('Bow waves use the size and position of the moving film at Mach 1.1',t=>{
  const {sound:s,plays}=setup(t)
  const {place,start,run,world,wave,p}=fixture(s)
  const o=place(-.56)
  assert(run(75,1))
  start(1.099,-6)
  wave.update(world,p,.06,1,false,s.onPressureBreak)
  assert(!o.hit&&!s.wave.magmaBubble.count)
  start(1.1,-6)
  p.yaw=.2
  wave.update(world,p,.06,1,false,s.onPressureBreak)
  assert(o.hit&&o.burst.form.z<-.9)
  const {x,z}=o.burst.form
  const side=(o.x+x-p.x)*Math.cos(p.yaw)+(o.z+z-p.z)*Math.sin(p.yaw)
  assert(Math.abs(s.wave.magmaBubble.pan-side/20)<1e-8)
  wave.update(world,p,1/60,1,false,s.onPressureBreak)
  assert.equal(s.wave.magmaBubble.count,1)
  s.wave.magmaBubble.flush()
  assert(s.wave.magmaBubble.clips.includes(plays.at(-1).buffer))
  assert.equal(s.cascades.groups.size,1)
})

test('Restart listens at arrival, including films that appear or rupture during wave travel',t=>{
  const {sound:s}=setup(t)
  for(const [age,z,hit] of [[-.48,15,true],[-.03,15,false],[.84,15,true],[.47,15,false],[-.48,29,false]]){
    s.stopImpacts()
    const {place,p,start,world,wave}=fixture(s)
    const o=place(age)
    start(110,0,z)
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,false,s.onPressureBreak)
    assert(!s.wave.magmaBubble.count)
    for(let i=0;i<23;i++)wave.update(world,p,.01,0,false,s.onPressureBreak)
    assert.equal(o.hit,hit)
    assert.equal(s.wave.magmaBubble.count,Number(hit))
  }
})

test('Only the widest visible droplet contributes a landing, on the frame when it hits terrain',t=>{
  const {sound:s,plays}=setup(t)
  for(const reduced of [false,true])for(const age of [1.56,-.48]){
    s.stopImpacts()
    const {wave,world,place,p,run}=fixture(s,reduced)
    const o=place(age)
    run(80)
    let previous,contacts=0
    for(let i=0;i<65;i++){
      const events=[]
      s.ctx.currentTime=i/60
      wave.update(world,p,1/60,0,reduced,(...args)=>events.push(args))
      let visible
      drawBubble({put(type,x,y,z,w){
        if(type==='meltBead'&&Math.abs(w-.33*o.s)<1e-7)visible={x,y,z}
      }},o,wave.time,reduced)
      assert.equal(events.length,Number(!!previous&&!visible))
      for(const [kind,d,pan,weight] of events){
        assert.equal(kind,'bubbleDrop')
        assert(Math.abs(pan-(previous.x-p.x))<.3)
        assert(d>0&&d<10&&weight>0&&weight<.52)
        contacts++
        s.onPressureBreak(kind,d,pan,weight)
        s.groundDrops.flush()
        assert(s.contacts.get('bubbleDrop').includes(plays.at(-1).buffer))
      }
      previous=visible
    }
    assert.equal(contacts,1)
    assert.equal(wave.bubbleContacts.size,0)
    assert.equal(s.cascades.groups.size,1)
    assert.equal(s.cascades.groups.get('magmaBubble').count,1)
  }
})

test('Out-of-range or cleared droplets and interrupted flexes never leave stale effects',t=>{
  const {sound:s}=setup(t)
  for(const kmh of [79,80]){
    const {world,wave,place,run,p}=fixture(s)
    place()
    run(kmh)
    assert.equal(wave.bubbleContacts.size,1)
    p.x+=105
    for(let i=0;i<60;i++)wave.update(world,p,1/60,0,false,()=>assert.fail('Distant follow-up'))
    assert(!wave.bubbleContacts.size)
    place()
    run(kmh)
    assert(wave.bubbleContacts.size)
    world.refresh(p,5)
    assert(!wave.bubbleContacts.size)
  }
})

test('Ruptures share the normal 3/5/8 cascade, ground voices and mute, with flexes excluded',t=>{
  const {sound:s,plays}=setup(t)
  assert.equal(s.cascades.voices.length,9)
  assert.equal(s.magmaBubble.cooldown,.09)
  assert.equal(s.wave.magmaBubble.cooldown,.14)
  s.bubbleHit(false,1)
  s.onPressureBreak('bubbleReturn',6,-4,.85)
  assert(!s.cascades.groups.size)
  s.bubbleHit(true,1)
  for(let i=1;i<8;i++)s.onPressureBreak('magmaBubble',6,i%2?6:-6,1)
  for(const time of [0,.036,.061,.113,.167,.209]){
    s.ctx.currentTime=time
    for(const v of s.breakVoices)v.flush()
    const g=s.cascades.groups.get('magmaBubble')
    assert.equal(g.count,8)
    assert.equal(g.next,[.06,.112,.166].filter(d=>time>=d).length)
  }
  s.ctx.currentTime=.211
  s.onPressureBreak('magmaBubble',6,-4,.8)
  assert.equal(s.cascades.groups.get('magmaBubble').count,1)
  const prior=plays.length
  for(let i=0;i<8;i++)s.onPressureBreak('bubbleDrop',8,i-4,.45)
  s.groundDrops.flush()
  s.ctx.currentTime+=.11
  s.onPressureBreak('bubbleDrop',6,-2,.4)
  s.groundDrops.flush()
  assert.equal(plays.length,prior+1)
  s.toggle()
  const last=plays.length
  s.bubbleHit(false,1)
  s.bubbleHit(true,1)
  s.onPressureBreak('magmaBubble',4,0,1)
  s.onPressureBreak('bubbleReturn',4,0,1)
  for(const v of s.breakVoices)v.flush()
  assert(!s.dipVoice.voice&&!s.reboundVoice.voice)
  assert(!s.cascades.groups.size&&!s.wave.magmaBubble.count)
  assert.equal(plays.length,last)
})
