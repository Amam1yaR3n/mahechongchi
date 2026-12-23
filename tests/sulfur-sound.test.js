import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './audio-context.js'
import {gameAtMach} from './game-at-mach.js'
import {fixture} from '../docs/audio/sulfur/scene.js'

test('Six sulfur gestures use clean distinct takes and alternate on repeated hits',t=>{
  const {sound:s,plays}=setup(t)
  const banks=[s.sulfurStops,s.sulfurSide.clips,s.sulfur.clips,
    s.wave.sulfurSide.clips,s.wave.sulfur.clips,s.contacts.get('sulfurDrop')]
  assert.deepEqual(banks.map(a=>a.length),[2,3,3,2,3,2])
  const seen=[]
  for(const bank of banks)for(const clip of bank){
    const x=clip.getChannelData(0)
    assert.equal(x[0],0)
    assert.equal(x.at(-1),0)
    assert(x.slice(0,800).some(v=>Math.abs(v)>.03))
    assert(x.every(v=>Math.abs(v)<.66))
    for(const prev of seen)assert.notDeepEqual(prev,x)
    seen.push(x)
  }
  for(const [i,key] of ['sulfur','sulfurSide','sulfur','sulfurSide','sulfur','sulfurDrop'].entries()){
    for(let n=0;n<5;n++){
      s.ctx.currentTime+=.6
      if(i<3)s.rockHit(i>0,45,3,key)
      else{
        s.onPressureBreak(key,7,5,.4)
        ;(i===5?s.groundDrops:s.wave[key]).flush()
      }
      assert(banks[i].includes(plays.at(-1).buffer))
      assert.notEqual(plays.at(-1).buffer,plays.at(-2)?.buffer)
    }
  }
})

test('Only solid contact sounds, with distinct side and spine hits on the same step',t=>{
  const {sound:s,plays}=setup(t)
  const {start,place,move,p}=fixture(s)
  const o=place()
  start(60)
  p.y=o.y+o.h+.4
  move(0,-1,8,275)
  assert.equal(plays.length,0)
  start(30,-1.75)
  assert(!move(0,-1,8,134.99))
  assert(s.sulfurStops.includes(plays[0].buffer))
  s.ctx.currentTime=.21
  s.rockHit(false,25,2,'sulfur')
  assert.equal(plays.length,1)
  assert.equal(s.cascades.groups.size,0)
  start(40,-1.75)
  assert(move(0,-1,8,135))
  assert(!o.hit&&s.sulfurSide.clips.includes(plays[1].buffer))
  s.ctx.currentTime=.8
  start(60)
  assert(move(0,-1,8,275))
  assert(o.hit&&s.sulfurSide.clips.includes(plays[2].buffer))
  assert(s.sulfur.clips.includes(plays[3].buffer))
  assert.equal(plays.length,4)
  assert.equal(s.cascades.groups.get('sulfurSide').count,1)
  assert.equal(s.cascades.groups.get('sulfur').count,1)
})

test('A wake sounds only on new windward loss or full failure, panned to the deposit',t=>{
  const {sound:s,plays}=setup(t)
  const {start,place,p,wave,world}=fixture(s)
  const o=place()
  for(const m of [1.099,1.1,1.1,1.649,1.65,1.65]){
    start(gameAtMach(m),m>=1.65?-6:5)
    wave.update(world,p,1/60,1,false,s.onPressureBreak)
    assert.equal(s.wave.sulfurSide.count,Number(m>=1.1))
    assert.equal(s.wave.sulfur.count,Number(m>=1.65))
    assert.equal(o.hit,m>=1.65)
  }
  assert.equal(s.wave.sulfurSide.pan,-.25)
  assert.equal(s.wave.sulfur.pan,.3)
  for(const bank of [s.wave.sulfurSide,s.wave.sulfur]){
    bank.flush()
    assert(bank.clips.includes(plays.at(-1).buffer))
  }
})

test('Restart edge peels, inner front bursts, and distance attenuates the same gesture',t=>{
  const {sound:s}=setup(t)
  const {start,place,p,wave,world,tile}=fixture(s)
  const levels=[]
  for(const x of [-21,-8,-15]){
    tile.objects.length=0
    s.stopImpacts()
    const o=place()
    start(gameAtMach(110),x)
    wave.pushOff(world,p,p,18,1)
    wave.update(world,p,.24,0,false,s.onPressureBreak)
    assert.equal(o.hit,x!==-21)
    assert.equal(s.wave.sulfurSide.count,Number(!o.hit))
    assert.equal(s.wave.sulfur.count,Number(o.hit))
    if(o.hit)levels.push(s.wave.sulfur.peak)
  }
  assert(levels[0]>levels[1])
})

test('Only root and tip landings enter the shared ground voices, never the cascade',t=>{
  const {sound:s,plays}=setup(t)
  const {place,start,move,p,wave,world}=fixture(s)
  const count=place().parts.length
  start(60)
  move(0,-1,8,275)
  const hits=[]
  for(let i=0;i<130;i++){
    s.ctx.currentTime=i/60
    wave.update(world,p,1/60,0,false,(kind,distance,pan,weight)=>{
      hits.push({kind,distance,weight})
      s.onPressureBreak(kind,distance,pan,weight)
    })
    s.groundDrops.flush()
  }
  assert.equal(hits.length,count*2)
  assert(hits.every(a=>['sulfurDrop','waterDrop'].includes(a.kind)&&a.distance<90&&a.weight<=.48))
  const drops=plays.filter(a=>s.contacts.get('sulfurDrop').includes(a.buffer))
  assert(drops.length>0&&drops.length<hits.length)
  assert.equal(s.cascades.groups.size,2)
  assert.equal(s.cascades.groups.get('sulfur').count,1)
})

test('Side and spine each share direct and wake counts, 3/5/8 layers and global voice limits',t=>{
  const {sound:s}=setup(t)
  assert.equal(s.cascades.voices.length,9)
  for(const key of ['sulfurSide','sulfur']){
    assert.equal(s[key].cooldown,.09)
    assert.equal(s.wave[key].cooldown,.14)
    s.rockHit(true,52,2,key)
    for(let i=1;i<8;i++)s.onPressureBreak(key,5,i%2?6:-8)
  }
  for(const time of [0,.036,.061,.113,.167,.209]){
    s.ctx.currentTime=time
    for(const voice of s.breakVoices)voice.flush()
    for(const key of ['sulfurSide','sulfur']){
      const group=s.cascades.groups.get(key)
      assert.equal(group.count,8)
      assert.equal(group.next,[.06,.112,.166].filter(delay=>time>=delay).length)
    }
  }
  s.ctx.currentTime=.211
  s.onPressureBreak('sulfur',5,0)
  assert.equal(s.cascades.groups.get('sulfur').count,1)
  s.toggle()
  assert(!s.cascades.groups.size&&!s.wave.sulfur.count)
})
