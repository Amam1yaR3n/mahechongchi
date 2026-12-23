import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/crystal-cluster/scene.js'
import {crystalPiece} from '../src/crystal-cluster.js'

const stages=['crystalBlade','crystalFan','crystalCluster']
const drops=['crystalFootDrop','crystalHeartDrop','crystalCrownDrop']

test('Crystal knocks, direct breaks, pressure breaks and three landings have ten independent banks',t=>{
  const {sound:s,plays}=setup(t)
  const banks=[s.crystalStops,...stages.map(k=>s[k].clips),...stages.map(k=>s.wave[k].clips),
    ...drops.map(k=>s.contacts.get(k))]
  assert.deepEqual(banks.map(a=>a.length),[2,3,3,3,3,3,3,3,3,3])
  const seen=[]
  for(const clip of banks.flat()){
    const x=clip.getChannelData(0)
    assert.equal(x[0],0)
    assert.equal(x.at(-1),0)
    assert(x.slice(0,800).some(v=>Math.abs(v)>.03))
    assert(x.every(v=>Math.abs(v)<.69))
    for(const prev of seen)assert.notDeepEqual(x,prev)
    seen.push(x)
  }
  const keys=['crystalBlade',...stages,...stages,...drops]
  for(const [i,key] of keys.entries())for(let n=0;n<5;n++){
    s.ctx.currentTime+=.82
    if(i<4)s.rockHit(i!==0,36,5,key)
    else if(i<7){
      s.onPressureBreak(key,6,-4)
      s.wave[key].flush()
    }else{
      s.onPressureBreak(key,6,-4,.63)
      s.groundDrops.flush()
    }
    assert(banks[i].includes(plays.at(-1).buffer))
    assert.notEqual(plays.at(-2)?.buffer,plays.at(-1).buffer)
  }
})

test('A clear path stays quiet. The edge blocks below 220, then cracks once and opens up',t=>{
  const {sound:s,plays}=setup(t)
  const {place,run}=fixture(s)
  const o=place()
  assert(run(40))
  assert(run(1100,-2,o.h+1))
  assert(!plays.length)
  assert(!run(219.99,-5.5))
  assert(s.crystalStops.includes(plays[0].buffer))
  s.ctx.currentTime=.209
  assert(!run(219.99,-5.5))
  assert.equal(plays.length,1)
  assert(!s.cascades.groups.size)
  assert(run(220,-5.5))
  assert(s.crystalBlade.clips.includes(plays[1].buffer))
  assert.equal(o.parts.length,8)
  assert(run(1100,-5.5))
  assert.equal(plays.length,2)
  assert.equal(s.cascades.groups.get('crystalBlade').count,1)
})

test('440 and 770 separate a burst of blade contacts from a single fan or whole cluster event',t=>{
  const {sound:s,plays}=setup(t)
  for(const [kmh,n,key,left] of [[439.99,4,'crystalBlade',5],[440,1,'crystalFan',4],
    [769.99,1,'crystalFan',4],[770,1,'crystalCluster',0]]){
    s.stopImpacts()
    plays.length=0
    const {place,run}=fixture(s)
    const o=place()
    assert(run(kmh,-2))
    assert.equal(o.parts.length,left)
    assert.equal(s.cascades.groups.size,1)
    assert.equal(s.cascades.groups.get(key).count,n)
    assert(s[key].clips.includes(plays[0].buffer))
    assert(!s.wave.glass.count&&!s.wave.rock.count)
    s.ctx.currentTime+=.04
    s[key].flush()
    assert.equal(plays.length,n>1?2:1)
  }
})

test('The 1.65 and 3.85 Mach sounds follow only the released fans and never replay',t=>{
  const {sound:s,plays}=setup(t)
  const {place,p,world,wave,start}=fixture(s)
  const o=place()
  for(const m of [1.649,1.65,1.65,3.849,3.85,3.85]){
    start(m,m<3.85?-6:7)
    wave.update(world,p,1/60,1,false,s.onPressureBreak)
    assert.equal(o.parts.length,m<1.65?9:m<3.85?4:0)
    assert.equal(s.wave.crystalFan.count,Number(m>=1.65))
    assert.equal(s.wave.crystalCluster.count,Number(m>=3.85))
    assert(!s.wave.crystalBlade.count&&!s.wave.glass.count)
  }
  assert(s.wave.crystalFan.pan>0&&s.wave.crystalFan.pan<6/20)
  assert(s.wave.crystalCluster.pan<0&&s.wave.crystalCluster.pan>-7/20)
  for(const key of ['crystalFan','crystalCluster']){
    assert.equal(s.cascades.groups.get(key).count,1)
    s.wave[key].flush()
    assert(s.wave[key].clips.includes(plays.at(-1).buffer))
  }
})

test('Restart follows each inclined blade at arrival, including a single facet on the perimeter',t=>{
  const {sound:s}=setup(t)
  for(const [offset,n] of [[30,0],[29,1],[25,5],[12,9]]){
    s.stopImpacts()
    const {place,world,wave,start,p}=fixture(s)
    const o=place(),events=[]
    start(110,-offset,0)
    wave.pushOff(world,p,p,23,1)
    for(let i=0;i<15;i++){
      s.ctx.currentTime=i/60
      wave.update(world,p,1/60,0,false,(kind,d,side,w)=>{
        assert.equal(kind,'crystalBlade')
        assert(d>0&&side>0&&side!==offset)
        events.push(i)
        s.onPressureBreak(kind,d,side,w)
      })
      assert.equal(o.parts.length,9-events.length)
    }
    assert.equal(events.length,n)
    assert.equal(s.cascades.groups.get('crystalBlade')?.count??0,n)
    assert(!s.wave.crystalFan.count&&!s.wave.crystalCluster.count)
    if(n)assert(events[0]>0)
    if(n>1)assert(events[0]<events.at(-1))
  }
})

test('A lone blade releases from top to bottom and the three sections land from foot to crown',t=>{
  const {sound:s,plays}=setup(t)
  for(const reduced of [false,true]){
    s.stopImpacts()
    const {place,p,wave,world,run}=fixture(s,reduced)
    place()
    run(220,-5.5)
    const active=wave.fragments.filter(b=>crystalPiece(b.type)&&b.life>0)
    assert.deepEqual(active.slice().sort((a,b)=>b.delay-a.delay).map(b=>b.type+'Drop'),drops)
    const hits=[]
    for(let i=0;i<115;i++){
      s.ctx.currentTime=i/60
      wave.update(world,p,1/60,0,reduced,(kind,d,side,w)=>{
        const piece=active.find(b=>b.type+'Drop'===kind)
        assert(piece&&piece.vy<0&&piece.life===0)
        assert(d>0&&d<90&&w>0&&w<1)
        hits.push(kind)
        s.onPressureBreak(kind,d,side,w)
      })
      const prior=plays.length
      s.groundDrops.flush()
      if(plays.length>prior)assert(s.contacts.get(hits.at(-1)).includes(plays.at(-1).buffer))
    }
    assert.deepEqual(hits,drops)
    assert.equal(s.cascades.groups.size,1)
    assert.equal(s.cascades.groups.get('crystalBlade').count,1)
  }
})

test('Splinters cannot displace any of the 216 falling sections in a dense sweep',t=>{
  const {sound:s,plays}=setup(t)
  for(const reduced of [false,true]){
    s.stopImpacts()
    const {world,p,wave,place,start}=fixture(s,reduced)
    for(const x of [-18,-6,6,18])for(const z of [0,-10])place(x,z)
    start(3.85,0,5)
    const hits=[],times=[]
    for(let i=0;i<130;i++){
      s.ctx.currentTime=i/60
      wave.update(world,p,1/60,i?0:1,reduced,(kind,...args)=>{
        if(kind!=='crystalCluster')hits.push(kind)
        s.onPressureBreak(kind,...args)
      })
      const prior=plays.length
      s.groundDrops.flush()
      if(plays.length>prior)times.push(i/60)
    }
    assert.equal(hits.length,216)
    for(const kind of drops)assert.equal(hits.filter(a=>a===kind).length,72)
    assert(times.length>1&&times.length<10)
    assert(times.every((v,i)=>!i||v-times[i-1]>=.115))
    assert.equal(s.cascades.groups.size,1)
    assert.equal(s.cascades.groups.get('crystalCluster').count,8)
    assert(!wave.fragments.some(b=>b.life>0&&crystalPiece(b.type)))
  }
})

test('Crystal stages use separate 3/5/8 groups, sharing direct and pressure counts, global limit and mute',t=>{
  const {sound:s,plays}=setup(t)
  assert.equal(s.cascades.voices.length,9)
  for(const key of stages){
    assert.equal(s[key].cooldown,.09)
    assert.equal(s.wave[key].cooldown,.14)
    s.rockHit(true,40,5,key)
    for(let i=1;i<8;i++)s.onPressureBreak(key,6,i%2?6:-6)
  }
  for(const time of [0,.036,.061,.113,.167,.209]){
    s.ctx.currentTime=time
    for(const v of s.breakVoices)v.flush()
    for(const key of stages){
      const g=s.cascades.groups.get(key)
      assert.equal(g.count,8)
      assert.equal(g.next,[.06,.112,.166].filter(d=>time>=d).length)
    }
  }
  s.ctx.currentTime=.211
  s.onPressureBreak('crystalBlade',6,-4)
  assert.equal(s.cascades.groups.get('crystalBlade').count,1)
  s.onPressureBreak('crystalHeartDrop',8,3,.64)
  s.toggle()
  const last=plays.length
  s.rockHit(true,39,5,'crystalCluster')
  s.rockHit(false,20,4,'crystalBlade')
  s.onPressureBreak('crystalFan',4,0)
  for(const v of s.breakVoices)v.flush()
  assert(!s.cascades.groups.size&&!s.wave.crystalBlade.count&&!s.groundDrops.best)
  assert.equal(plays.length,last)
})
