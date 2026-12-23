import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/lava-plate/scene.js'
import {plateFooting,plateGeometry} from '../src/lava-plate.js'

test('Crust footsteps, fractures and corner contacts all have distinct, clean takes',t=>{
  const {sound:s,plays}=setup(t)
  const banks=[s.plateSteps.clips,s.platePiece.clips,s.lavaPlate.clips,s.wave.platePiece.clips,
    s.wave.lavaPlate.clips,s.contacts.get('plateCornerDrop'),s.contacts.get('plateCentreDrop')]
  assert.deepEqual(banks.map(a=>a.length),[8,3,3,3,3,3,2])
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
  const keys=[null,'platePiece','lavaPlate','platePiece','lavaPlate','plateCornerDrop','plateCentreDrop']
  for(let i=1;i<keys.length;i++)for(let n=0;n<5;n++){
    s.ctx.currentTime+=.83
    const key=keys[i]
    if(i<3)s.rockHit(true,40,2,key)
    else if(i<5){
      s.onPressureBreak(key,8,3)
      s.wave[key].flush()
    }else{
      s.onPressureBreak('rockDrop',8,3,.6,key)
      s.groundDrops.flush()
    }
    assert(banks[i].includes(plays.at(-1).buffer))
    assert.notEqual(plays.at(-2)?.buffer,plays.at(-1).buffer)
  }
})

test('The paired crust footfalls require actual support and return to basalt in the missing faces',t=>{
  const {sound:s,plays}=setup(t)
  const {place,approach,step,run,world,tile,p,motion}=fixture(s)
  const o=place()
  approach(274.99)
  for(let i=0;i<80;i++)assert(step(o.s*.1,274.99))
  assert.equal(o.parts.length,7)
  assert.equal(p.air,0)
  const foot=()=>plateFooting(tile,p,'plain')
  assert.equal(foot(),'lavaPlate')
  assert.equal(s.stepsFor(foot(),6),s.plateSteps)
  const prev=[]
  for(let n=0;n<20;n++){
    const side=n%2
    s.ctx.currentTime+=1/6
    s.update(p,motion,true,foot(),side)
    const clip=plays.at(-1).buffer
    assert.equal(s.plateSteps.clips.indexOf(clip)%2,side)
    assert.notEqual(clip,prev[side])
    prev[side]=clip
  }
  assert.equal(plays.length,20)
  assert(!s.cascades.groups.size)
  p.air=.1
  assert.equal(foot(),'plain')
  s.update(p,motion,true,foot(),0)
  assert.equal(plays.length,20)
  const original=o.parts.slice()
  assert(run(275,4.75))
  for(const part of original){
    const [,x,,z]=part
    Object.assign(p,{x,z,y:world.height(x,z),air:0})
    assert.equal(s.stepsFor(foot(),6),o.parts.includes(part)?s.plateSteps:s.basaltSteps)
  }
})

test('Landing pairs the shoe with one landing layer, suppressing a same-frame footfall',t=>{
  const {sound:s,plays}=setup(t)
  const {place,approach,world,tile,p,settle,motion}=fixture(s)
  place()
  approach(45,0,0,3.5)
  const h=world.height(p.x,p.z)
  p.peak=p.air=p.y-h
  p.fall=15
  settle(h,.3)
  assert.equal(plays.length,2)
  assert(s.landings.includes(plays[0].buffer))
  assert(s.plateSteps.clips.includes(plays[1].buffer))
  s.update(p,motion,true,plateFooting(tile,p,'plain'),0)
  assert.equal(plays.length,2)
})

test('At 275 the edge contributes two contacts. The gap, an overflight and a repeated pass contribute none',t=>{
  const {sound:s,plays}=setup(t)
  const {place,run}=fixture(s)
  const o=place()
  assert(run(274.99,4.75))
  assert(!plays.length&&!s.cascades.groups.size)
  assert(run(275,4.75))
  assert(s.platePiece.clips.includes(plays[0].buffer))
  assert.equal(s.cascades.groups.get('platePiece').count,2)
  assert.equal(o.parts.length,5)
  s.ctx.currentTime=.04
  s.platePiece.flush()
  assert.equal(plays.length,2)
  assert.notEqual(plays[1].buffer,plays[0].buffer)
  assert(run(660,4.75))
  assert(run(660,0,6))
  assert(!o.hit&&!s.cascades.groups.has('lavaPlate'))
  assert(run(660))
  assert(o.hit&&s.lavaPlate.clips.includes(plays.at(-1).buffer))
  const n=plays.length
  assert(run(660))
  assert.equal(plays.length,n)
  assert.equal(s.cascades.groups.get('lavaPlate').count,1)
  assert(!s.cascades.groups.has('rock'))
})

test('Centre run at 659.99 lifts three slabs. At 660 the seven releases are one fracture',t=>{
  const {sound:s}=setup(t)
  for(const kmh of [659.99,660]){
    s.stopImpacts()
    const {place,run,wave}=fixture(s)
    const o=place()
    assert(run(kmh))
    const released=wave.blocks.filter(b=>b.life>0&&plateGeometry[b.type])
    assert.equal(new Set(released.map(b=>b.delay)).size,kmh===660?7:1)
    assert.equal(o.hit,kmh===660)
    const [[key,g]]=s.cascades.groups
    assert.equal(key,o.hit?'lavaPlate':'platePiece')
    assert.equal(g.count,o.hit?1:3)
    assert.equal(released.length,o.hit?7:3)
  }
})

test('The 1.65 and 3.3 Mach cues follow only the released faces on each side',t=>{
  const {sound:s}=setup(t)
  const {place,p,world,wave,start}=fixture(s)
  const o=place()
  for(const mach of [1.649,1.65,1.65,3.299,3.3,3.3]){
    const before=o.parts.slice()
    start(mach,mach<3.3?-6:7)
    wave.update(world,p,1/60,1,false,s.onPressureBreak)
    const released=before.filter(part=>!o.parts.includes(part))
    if(released.length){
      const mean=released.reduce((sum,a)=>sum+a[1],0)/released.length
      const voice=o.hit?s.wave.lavaPlate:s.wave.platePiece
      assert(Math.abs(voice.pan-(mean-p.x)/20)<1e-8)
    }
    assert.equal(s.wave.platePiece.count,Number(mach>=1.65))
    assert.equal(s.wave.lavaPlate.count,Number(mach>=3.3))
    assert.equal(o.hit,mach>=3.3)
  }
  assert.equal(s.cascades.groups.get('platePiece').count,1)
  assert.equal(s.cascades.groups.get('lavaPlate').count,1)
})

test('Restart cues wait for the wave and the footing changes as soon as the support is released',t=>{
  const {sound:s}=setup(t)
  for(const z of [31,26,12,0]){
    s.stopImpacts()
    const {place,start,world,wave,tile,p}=fixture(s)
    place()
    start(110,0,z)
    p.y=world.height(p.x,p.z)
    if(!z)assert.equal(plateFooting(tile,p,'plain'),'lavaPlate')
    wave.pushOff(world,p,p,23,1)
    wave.update(world,p,.01,0,false,s.onPressureBreak)
    if(z)assert(!s.wave.platePiece.count&&!s.wave.lavaPlate.count)
    else{
      assert(p.air>0)
      assert.equal(plateFooting(tile,p,'plain'),'plain')
    }
    wave.update(world,p,.23,0,false,s.onPressureBreak)
    assert.equal(s.wave.platePiece.count,Number(z===26))
    assert.equal(s.wave.lavaPlate.count,Number(z<=12))
  }
})

test('Seven descending corners report their true positions and share existing landing voices',t=>{
  const {sound:s,plays}=setup(t)
  for(const reduced of [false,true]){
    s.stopImpacts()
    s.ctx.currentTime=0
    const {place,run,p,wave,world}=fixture(s,reduced)
    place()
    run(660)
    const hits=[],times=[]
    let offset=0
    for(let i=0;i<90;i++){
      s.ctx.currentTime=i/60
      const flying=wave.blocks.filter(b=>plateGeometry[b.type]&&b.life>0)
      wave.update(world,p,1/60,0,reduced,(kind,d,pan,w,bank)=>{
        assert.equal(kind,'rockDrop')
        assert(d>0&&d<90)
        const b=flying.find(item=>!item.life)
        assert(b&&b.vy<0)
        flying.splice(flying.indexOf(b),1)
        const centre=b.type==='crustSlab0'
        assert.equal(bank,centre?'plateCentreDrop':'plateCornerDrop')
        const side=(b.x-p.x)*Math.cos(p.yaw)+(b.z-p.z)*Math.sin(p.yaw)
        offset=Math.max(offset,Math.abs(side-pan))
        hits.push({centre,w})
        s.onPressureBreak(kind,d,pan,w,bank)
      })
      const prior=plays.length
      s.groundDrops.flush()
      if(plays.length>prior)times.push(i/60)
    }
    assert.equal(hits.length,7)
    assert(offset>.4)
    assert.equal(hits.filter(h=>h.centre).length,1)
    assert(hits.filter(h=>!h.centre).every(h=>h.w<hits.find(a=>a.centre).w))
    assert(times.length>0&&times.length<7)
    assert(times.every((v,i)=>!i||v-times[i-1]>=.115))
    assert.equal(s.cascades.groups.size,1)
    assert.equal(s.cascades.groups.get('lavaPlate').count,1)
  }
})

test('Direct and pressure fractures share 3/5/8 layers per stage, cooldowns, global cap and mute',t=>{
  const {sound:s,plays}=setup(t)
  const keys=['platePiece','lavaPlate']
  assert.equal(s.cascades.voices.length,9)
  for(const key of keys){
    assert.equal(s[key].cooldown,.09)
    assert.equal(s.wave[key].cooldown,.14)
    s.rockHit(true,46,2,key)
    for(let i=1;i<8;i++)s.onPressureBreak(key,6,i%2?4:-6)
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
  s.onPressureBreak('platePiece',4,0)
  assert.equal(s.cascades.groups.get('platePiece').count,1)
  s.toggle()
  const n=plays.length
  s.rockHit(true,46,3,'lavaPlate')
  s.onPressureBreak('platePiece',4,0)
  s.onPressureBreak('rockDrop',4,0,.7,'plateCentreDrop')
  for(const v of s.breakVoices)v.flush()
  assert(!s.cascades.groups.size&&!s.wave.platePiece.count)
  assert.equal(plays.length,n)
})
