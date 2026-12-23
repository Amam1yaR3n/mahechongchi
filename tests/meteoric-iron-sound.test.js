import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/meteoric-iron/scene.js'

test('Iron knocks, fractures, wind and landings rotate eight sets of distinct, clean takes',t=>{
  const {sound:s,plays}=setup(t)
  const banks=[s.ironStops,s.ironScale.clips,s.iron.clips,s.wave.ironScale.clips,s.wave.iron.clips,
    s.contacts.get('ironPlateDrop'),s.contacts.get('ironHeavyDrop'),s.contacts.get('ironSettleDrop')]
  assert.deepEqual(banks.map(b=>b.length),[2,3,3,3,3,3,3,2])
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
  const keys=['iron','ironScale','iron','ironScale','iron','ironPlateDrop','ironHeavyDrop','ironSettleDrop']
  for(const [i,key] of keys.entries())for(let n=0;n<5;n++){
    s.ctx.currentTime+=.82
    if(i<3)s.rockHit(i>0,44,2,key)
    else if(i>=5){
      s.onPressureBreak('basaltDrop',7,-2,.6,key)
      s.groundDrops.flush()
    }else{
      s.onPressureBreak(key,7,-2)
      s.wave[key].flush()
    }
    assert(banks[i].includes(plays.at(-1).buffer))
    assert.notEqual(plays.at(-1).buffer,plays.at(-2)?.buffer)
  }
})

test('The lip blocks below 880 and shears once at 880, leaving an acoustically clear gap',t=>{
  const {sound:s,plays}=setup(t)
  const {place,run}=fixture(s)
  const o=place()
  assert(run(1540,4,24,o.h+.2))
  assert(plays.every(a=>s.landingVoice.voice?.sources.has(a)))
  plays.length=0
  assert(!run(879.99,-5))
  assert(s.ironStops.includes(plays[0].buffer))
  s.ctx.currentTime=.208
  assert(!run(879.99,-5))
  assert.equal(plays.length,1)
  assert(!s.cascades.groups.size)
  assert(run(880,-5))
  assert(s.ironScale.clips.includes(plays[1].buffer))
  assert.equal(o.parts.length,4)
  assert(run(100,-5))
  assert.equal(plays.length,2)
  assert.equal(s.cascades.groups.get('ironScale').count,1)
  assert(!s.cascades.groups.has('iron'))
})

test('Flake survives in the mix with a blocked heel or breaking core, crown can break alone',t=>{
  const {sound:s,plays}=setup(t)
  for(const mode of ['blocked','through','crown']){
    s.stopImpacts()
    plays.length=0
    const {place,run,move}=fixture(s)
    const o=place()
    if(mode==='blocked'){
      assert(!run(1539.99))
      assert(s.ironStops.includes(plays.at(-1).buffer))
      assert(!o.hit&&!s.cascades.groups.has('iron'))
      assert(move(0,-1,1,1540))
    }else assert(mode==='crown'?run(1540,5,24,7):run(1540))
    if(mode!=='crown'){
      assert(s.ironScale.clips.includes(plays[0].buffer))
      assert.equal(s.cascades.groups.get('ironScale').count,1)
    }else assert(!s.cascades.groups.has('ironScale'))
    assert(o.hit&&s.iron.clips.some(clip=>plays.some(a=>a.buffer===clip)))
    assert.equal(s.cascades.groups.get('iron').count,1)
    assert(!s.cascades.groups.has('rock'))
  }
})

test('Mach 3.3 sounds between the two released plates, Mach 11 at the core, repeated passes stay quiet',t=>{
  const {sound:s,plays}=setup(t)
  const {place,start,p,world,wave}=fixture(s)
  const o=place(),centre=(o.parts[0][1]+o.parts[1][1])/2
  for(const m of [3.299,3.3,3.3,10.999,11,11]){
    start(m,m<11?-5:6)
    wave.update(world,p,1/60,1,false,s.onPressureBreak)
    assert.equal(s.wave.ironScale.count,Number(m>=3.3))
    assert.equal(s.wave.iron.count,Number(m>=11))
    assert.equal(o.hit,m>=11)
    if(m>=3.3&&m<11){
      assert.equal(o.parts.length,3)
      assert.equal(s.wave.ironScale.pan,(centre-p.x)/20)
    }
  }
  assert.equal(s.wave.iron.pan,-.3)
  for(const key of ['ironScale','iron']){
    s.wave[key].flush()
    assert(s.wave[key].clips.includes(plays.at(-1).buffer))
    assert.equal(s.cascades.groups.get(key).count,1)
  }
})

test('Restart only sounds after arrival and only for reachable plates or the whole mass',t=>{
  const {sound:s}=setup(t)
  for(const [x,z,plates,cores] of [[-10,26,1,0],[0,27,2,0],[0,28,0,0],[0,12,0,1]]){
    s.stopImpacts()
    const {place,start,p,world,wave}=fixture(s)
    const o=place()
    start(110,x,z)
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,false,s.onPressureBreak)
    assert(!s.wave.iron.count&&!s.wave.ironScale.count)
    wave.update(world,p,.23,0,false,s.onPressureBreak)
    assert.equal(o.hit,!!cores)
    assert.equal(s.wave.ironScale.count,plates)
    assert.equal(s.wave.iron.count,cores)
  }
})

test('Two plates and three heavy pieces land once each and settle only after actual rebounds',t=>{
  const {sound:s,plays}=setup(t)
  for(const reduced of [false,true]){
    const {place,run,p,world,wave}=fixture(s,reduced)
    s.stopImpacts()
    s.ctx.currentTime=0
    place()
    run(1540,-3)
    const drops=[],times=[]
    for(let i=0;i<125;i++){
      s.ctx.currentTime=i/60
      wave.update(world,p,1/60,0,reduced,(kind,d,pan,w,bank)=>{
        assert.equal(kind,'basaltDrop')
        assert(d>0&&d<90)
        drops.push({bank,w})
        s.onPressureBreak(kind,d,pan,w,bank)
      })
      const prior=plays.length
      s.groundDrops.flush()
      if(plays.length>prior)times.push(i/60)
    }
    const hits=bank=>drops.filter(d=>d.bank===bank)
    assert.equal(hits('ironPlateDrop').length,2)
    assert.equal(hits('ironHeavyDrop').length,3)
    assert.equal(hits('ironSettleDrop').length,reduced?1:3)
    assert.equal(drops.length,reduced?6:8)
    assert(times.length>=2&&times.length<drops.length)
    assert(times.every((v,i)=>!i||v-times[i-1]>=.115))
    assert(s.contacts.get('ironSettleDrop').includes(plays.at(-1).buffer))
    assert.equal(s.cascades.groups.get('ironScale').count,2)
    assert.equal(s.cascades.groups.get('iron').count,1)
  }
})

test('Iron layers reuse the 3/5/8 cascade, combined voice limit, cooldowns and mute',t=>{
  const {sound:s,plays}=setup(t)
  assert.equal(s.cascades.voices.length,9)
  for(const key of ['ironScale','iron']){
    assert.equal(s[key].cooldown,.09)
    assert.equal(s.wave[key].cooldown,.14)
    s.rockHit(true,60,3,key)
    for(let i=1;i<8;i++)s.onPressureBreak(key,6,i%2?5:-6)
  }
  for(const time of [0,.036,.061,.113,.167,.209]){
    s.ctx.currentTime=time
    for(const v of s.breakVoices)v.flush()
    for(const key of ['ironScale','iron']){
      const g=s.cascades.groups.get(key)
      assert.equal(g.count,8)
      assert.equal(g.next,[.06,.112,.166].filter(d=>time>=d).length)
    }
  }
  s.ctx.currentTime=.211
  s.onPressureBreak('ironScale',4,0)
  assert.equal(s.cascades.groups.get('ironScale').count,1)
  s.toggle()
  const last=plays.length
  s.rockHit(true,52,4,'iron')
  s.onPressureBreak('ironScale',4,0)
  for(const v of s.breakVoices)v.flush()
  assert(!s.cascades.groups.size&&!s.wave.ironScale.count)
  assert.equal(plays.length,last)
})
