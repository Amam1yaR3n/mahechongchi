import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setup} from './audio-context.js'
import {gameAtMach} from './game-at-mach.js'
import {fixture} from '../docs/audio/lava-bomb/scene.js'

test('Each lava bomb gesture has independent, clean, non-repeating takes', t=>{
  const {sound:s,plays}=setup(t)
  const all=[...s.bombStops,...s.bombHits.clips,...s.wave.lavaBomb.clips]
  assert.deepEqual(all.map(b=>b.duration),[.2,.2,.52,.52,.52,.58,.58,.58])
  for(const [i,b] of all.entries()){
    const x=b.getChannelData(0)
    assert.equal(x[0],0)
    assert.equal(x.at(-1),0)
    assert(x.slice(0,800).some(v=>Math.abs(v)>.025))
    assert(x.every(v=>Math.abs(v)<.75))
    for(const prev of all.slice(0,i))assert.notDeepEqual(x,prev.getChannelData(0))
  }
  for(const broken of [false,true]){
    for(let i=0;i<6;i++){
      s.ctx.currentTime+=.6
      s.rockHit(broken,36,2,'lavaBomb')
      assert((broken?s.bombHits.clips:s.bombStops).includes(plays.at(-1).buffer))
      assert.notEqual(plays.at(-1).buffer,plays.at(-2)?.buffer)
    }
  }
})

test('Physical contact holds below 360, then breaks the same shell exactly once',t=>{
  const {sound:s,plays}=setup(t)
  const {place,move,wave,p,world}=fixture(s)
  const o=place(70)
  assert(!move(0,-1,5,359.99))
  assert(s.bombStops.includes(plays[0].buffer))
  assert(!s.cascades.groups.size)
  s.ctx.currentTime=.15
  s.rockHit(false,28,o.size,'lavaBomb')
  assert.equal(plays.length,1)
  assert(move(0,-1,.5,360))
  assert(o.hit&&s.bombHits.clips.includes(plays[1].buffer))
  assert.equal(s.cascades.groups.get('lavaBomb').count,1)
  assert(!s.cascades.groups.has('rock'))
  const drops=[]
  for(let i=0;i<130;i++)wave.update(world,p,1/60,0,false,(kind,d,pan,weight)=>drops.push({kind,d,pan,weight}))
  assert.equal(drops.length,3)
  assert(drops.every(a=>['rockDrop','soilDrop','waterDrop'].includes(a.kind)&&a.weight<.4&&a.d>0))
})

test('Continuous front and restart use the venting bank, with real distance and lateral attenuation', t=>{
  const {sound:s,plays}=setup(t)
  const {place,wave,world,p}=fixture(s)
  const gains=[]
  for(const [mach,side,launch] of [[1.649,4,false],[1.65,-4,false],[1.65,8,false],[110,6,true]]){
    s.stopImpacts()
    const o=place(gameAtMach(mach),side,6)
    if(launch)wave.pushOff(world,p,p,24,1)
    wave.update(world,p,launch?.24:1/60,launch?0:1,false,s.onPressureBreak)
    const voice=s.wave.lavaBomb
    if(mach<1.65){
      assert(!o.hit&&!voice.count)
      continue
    }
    assert(o.hit&&voice.count===1)
    assert.equal(voice.pan,side/20)
    gains.push(voice.peak)
    voice.flush()
    assert(voice.clips.includes(plays.at(-1).buffer))
    assert.equal(s.cascades.groups.get('lavaBomb').count,1)
  }
  assert(gains[0]>gains[1])
})

test('A hot shell lands through the two ground voices without adding to the break cascade',t=>{
  const contacts=Object.fromEntries(['rockDrop','soilDrop','waterDrop'].map(k=>[k,
    readFileSync(new URL('../src/contacts/'+k+'.pcm',import.meta.url))]))
  const {sound:s,plays}=setup(t,null,null,null,{},contacts)
  const {place,move,wave,p,world}=fixture(s)
  place(78)
  move(0,-1,5,480)
  for(let i=0;i<120;i++){
    s.ctx.currentTime=i/60
    wave.update(world,p,1/60,0,false,s.onPressureBreak)
    s.groundDrops.flush()
  }
  const drops=plays.filter(a=>[...s.contacts.values()].some(bank=>bank.includes(a.buffer)))
  assert(drops.length>0&&drops.length<=3)
  assert.equal(s.cascades.groups.get('lavaBomb').count,1)
})

test('Direct and passing hits share the 210 ms window, with 3/5/8 layers and a global nine-voice pool',t=>{
  const {sound:s,plays}=setup(t)
  assert.equal(s.bombHits.cooldown,.09)
  assert.equal(s.wave.lavaBomb.cooldown,.14)
  assert.equal(s.cascades.voices.length,9)
  for(const n of [2,3,4,5,7,8,15]){
    s.stopImpacts()
    plays.length=0
    s.ctx.currentTime=0
    s.rockHit(true,52,2,'lavaBomb')
    for(let i=1;i<n;i++)s.onPressureBreak('lavaBomb',5,i%2?6:-8)
    const group=s.cascades.groups.get('lavaBomb')
    assert.equal(group.count,n)
    for(const time of [0,.036,.061,.113,.167,.209]){
      s.ctx.currentTime=time
      for(const v of s.breakVoices)v.flush()
      assert.equal(group.next,[[3,.06],[5,.112],[8,.166]].filter(([limit,delay])=>n>=limit&&time>=delay).length)
    }
    assert.equal(plays.length,(n>2?3:2)+group.next)
    s.ctx.currentTime=.211
    s.onPressureBreak('lavaBomb',0,0)
    assert.equal(group.count,1)
  }
  s.toggle()
  assert(!s.cascades.groups.size&&s.wave.lavaBomb.count===0)
  const last=plays.length
  s.rockHit(true,40,2,'lavaBomb')
  s.onPressureBreak('lavaBomb',0,0)
  for(const v of s.breakVoices)v.flush()
  assert.equal(plays.length,last)
})
