import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/lava-arch/scene.js'

test('Arch gestures rotate 20 clean takes and never repeat the last take in a bank',t=>{
  const {sound:s,plays}=setup(t)
  const banks=[s.archStops,s.archCrown.clips,s.archPier.clips,s.lavaArch.clips,
    s.wave.archCrown.clips,s.wave.archPier.clips,s.wave.lavaArch.clips,s.contacts.get('archDrop')]
  assert.deepEqual(banks.map(b=>b.length),[2,3,2,3,2,2,3,3])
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
  const keys=['lavaArch','archCrown','archPier','lavaArch','archCrown','archPier','lavaArch','rockDrop']
  for(const [i,key] of keys.entries())for(let n=0;n<6;n++){
    s.ctx.currentTime+=.8
    if(i<4)s.rockHit(i>0,45,5,key)
    else if(i===7){
      s.onPressureBreak(key,6,3,.62,'archDrop')
      s.groundDrops.flush()
    }else{
      s.onPressureBreak(key,6,3)
      s.wave[key].flush()
    }
    assert(banks[i].includes(plays.at(-1).buffer))
    assert.notEqual(plays.at(-1).buffer,plays.at(-2)?.buffer)
  }
})

test('The open span is quiet and knocking, losing the crown and clearing a pier are distinct',t=>{
  const {sound:s,plays}=setup(t)
  const {place,run}=fixture(s)
  const o=place()
  assert(run(220))
  assert(run(220,0,o.h+1))
  assert.equal(plays.length,0)
  assert(!run(549.99,0,6))
  assert(s.archStops.includes(plays[0].buffer))
  s.ctx.currentTime=.21
  assert(!run(989.99,-8))
  assert.equal(plays.length,1)
  assert.equal(s.cascades.groups.size,0)
  assert(run(550,0,6))
  assert(s.archCrown.clips.includes(plays[1].buffer))
  assert.equal(o.parts.length,4)
  assert(run(550,0,6))
  assert.equal(plays.length,2)
  assert(run(990,8))
  assert(s.archPier.clips.includes(plays[2].buffer))
  assert.equal(o.parts.length,2)
  assert(!s.cascades.groups.has('lavaArch'))
})

test('A fresh pier strike sounds once for all seven blocks and the last foot has its own voice',t=>{
  const {sound:s,plays}=setup(t)
  const {place,run}=fixture(s)
  const o=place()
  assert(run(990,-8))
  assert.equal(o.parts.length,2)
  assert.equal(plays.length,1)
  assert(s.lavaArch.clips.includes(plays[0].buffer))
  assert(run(990,-8))
  assert(run(990,8))
  assert(o.hit&&s.archPier.clips.includes(plays[1].buffer))
  assert.equal(s.cascades.groups.get('lavaArch').count,1)
  assert.equal(s.cascades.groups.get('archPier').count,1)
})

test('Only new losses at Mach 3.3 and 6.6 play, with a different sweep for an intact arch',t=>{
  const {sound:s,plays}=setup(t)
  const {place,start,p,world,wave}=fixture(s)
  const o=place()
  for(const m of [3.299,3.3,3.3,6.599,6.6,6.6]){
    start(m,m<6.6?7:-8)
    wave.update(world,p,1/60,1,false,s.onPressureBreak)
    assert.equal(s.wave.archCrown.count,Number(m>=3.3))
    assert.equal(s.wave.archPier.count,Number(m>=6.6))
    assert.equal(o.hit,m>=6.6)
    assert.equal(s.wave.lavaArch.count,0)
  }
  assert(s.wave.archCrown.pan<0&&s.wave.archPier.pan>0)
  for(const voice of [s.wave.archCrown,s.wave.archPier]){
    voice.flush()
    assert(voice.clips.includes(plays.at(-1).buffer))
  }
  const fresh=place()
  wave.update(world,p,1/60,1,false,s.onPressureBreak)
  assert(fresh.hit&&s.wave.lavaArch.count===1)
  assert.equal(s.cascades.groups.get('lavaArch').count,1)
})

test('A remaining foot pans to its own side for both moving and radial waves',t=>{
  const {sound:s}=setup(t)
  for(const u of [-8,8])for(const launch of [false,true]){
    s.stopImpacts()
    const {place,start,p,world,wave,run}=fixture(s)
    const o=place()
    run(990,u)
    start(launch?110:6.6)
    if(launch)wave.pushOff(world,p,p,23,1)
    wave.update(world,p,launch?.24:1/60,launch?0:1,false,s.onPressureBreak)
    assert.equal(s.wave.archPier.count,1)
    assert(o.hit&&s.wave.archPier.pan*u<0)
    assert(s.wave.archPier.peak<.51*.76)
  }
})

test('Relaunch crosses open space silently, then outer and inner fronts select the right bank',t=>{
  const {sound:s}=setup(t)
  const gains=[]
  for(const z of [25,0,15]){
    s.stopImpacts()
    const {place,start,p,world,wave}=fixture(s)
    const o=place()
    start(110,0,z)
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,false,s.onPressureBreak)
    assert(!s.wave.archCrown.count&&!s.wave.lavaArch.count)
    wave.update(world,p,.23,0,false,s.onPressureBreak)
    assert.equal(o.hit,z!==25)
    assert.equal(s.wave.archCrown.count,Number(!o.hit))
    assert.equal(s.wave.lavaArch.count,Number(o.hit))
    if(o.hit)gains.push(s.wave.lavaArch.peak)
  }
  assert(gains[0]>gains[1])
})

test('Arch blocks use shared rock landing limits with their own takes, varied weights and no cascade',t=>{
  const rockDrop=readFileSync(new URL('../src/contacts/rockDrop.pcm',import.meta.url))
  const {sound:s,plays}=setup(t,null,null,null,{},{rockDrop})
  for(const reduced of [false,true]){
    s.stopImpacts()
    plays.length=0
    const {place,run,p,world,wave}=fixture(s,reduced)
    place()
    run(1000,-8)
    const weights=[],times=[]
    for(let i=0;i<110;i++){
      s.ctx.currentTime=i/60
      wave.update(world,p,1/60,0,reduced,(kind,d,pan,w,bank)=>{
        assert.equal(kind,'rockDrop')
        assert.equal(bank,'archDrop')
        assert(d>0&&d<90)
        weights.push(w)
        s.onPressureBreak(kind,d,pan,w,bank)
      })
      const before=plays.length
      s.groundDrops.flush()
      if(plays.length>before){
        times.push(i/60)
        assert(s.contacts.get('archDrop').includes(plays.at(-1).buffer))
      }
    }
    assert.equal(weights.length,7)
    assert(Math.max(...weights)>Math.min(...weights))
    assert(times.length>=2&&times.length<7)
    assert(times.every((v,i)=>!i||v-times[i-1]>=.115))
    assert.equal(s.cascades.groups.size,1)
    assert.equal(s.cascades.groups.get('lavaArch').count,1)
  }
  s.ctx.currentTime+=1
  s.onPressureBreak('rockDrop',4,0)
  s.groundDrops.flush()
  assert(s.contacts.get('rockDrop').includes(plays.at(-1).buffer))
})

test('Each arch stage shares direct and wave density counts with the nine-voice limit',t=>{
  const {sound:s,plays}=setup(t)
  const kinds=['archCrown','archPier','lavaArch']
  assert.equal(s.cascades.voices.length,9)
  for(const key of kinds){
    assert.equal(s[key].cooldown,.09)
    assert.equal(s.wave[key].cooldown,.14)
    s.rockHit(true,64,7,key)
    for(let i=1;i<8;i++)s.onPressureBreak(key,9,i%2?4:-8)
  }
  for(const time of [0,.036,.061,.113,.167,.209]){
    s.ctx.currentTime=time
    for(const v of s.breakVoices)v.flush()
    for(const key of kinds){
      const g=s.cascades.groups.get(key)
      assert.equal(g.count,8)
      assert.equal(g.next,[.06,.112,.166].filter(d=>time>=d).length)
    }
  }
  s.ctx.currentTime=.211
  s.onPressureBreak('lavaArch',4,0)
  assert.equal(s.cascades.groups.get('lavaArch').count,1)
  s.toggle()
  const last=plays.length
  s.rockHit(true,40,8,'lavaArch')
  s.onPressureBreak('archCrown',4,0)
  for(const v of s.breakVoices)v.flush()
  assert(!s.cascades.groups.size&&!s.wave.lavaArch.count)
  assert.equal(plays.length,last)
})
