import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/crater-rim/scene.js'
import {rimDistance,rimGeometry} from '../src/crater-rim.js'

test('The nine rim banks have separate takes, quiet edges and no immediate repeats',t=>{
  const {sound:s,plays}=setup(t)
  const keys=['stop','rimBlock','craterRim','rimBlock','rimShear','craterRim','rimSplit','rimBlockDrop','rimWallDrop']
  const seen=new Set()
  for(const [i,k] of keys.entries()){
    let clips
    for(let j=0;j<6;j++){
      const before=plays.length
      s.ctx.currentTime+=.9
      if(i<=2){
        s.rockHit(i>0,40,5,i?k:'rimBlock')
        clips=i?s[k].clips:s.rimStops
      }else if(i<=6){
        s.onPressureBreak(k,12,-6,.85)
        const voice=s.wave[k==='rimShear'?'rimBlock':k]
        clips=voice.peakClips
        voice.flush()
      }else{
        s.onPressureBreak('rockDrop',13,4,.8,k)
        clips=s.contacts.get(k)
        s.groundDrops.flush()
      }
      assert.equal(plays.length,before+1)
      assert(clips.includes(plays.at(-1).buffer))
      assert.notEqual(plays.at(-1).buffer,plays.at(-2)?.buffer)
    }
    assert.equal(clips.length,i?3:2)
    for(const clip of clips){
      const x=clip.getChannelData(0)
      assert.equal(x[0],0)
      assert.equal(x.at(-1),0)
      assert(x.slice(0,1600).some(a=>Math.abs(a)>.03))
      assert(x.every(a=>Math.abs(a)<.69))
      for(const other of seen)assert.notDeepEqual(x,other)
      seen.add(x)
    }
  }
  assert.equal(seen.size,26)
})

test('Notches and empty breaches stay quiet. A blocked contact does not count as destruction',t=>{
  const {sound:s,plays}=setup(t)
  const {place,gap,cross}=fixture(s)
  const o=place()
  assert(gap())
  assert(cross(1500,o.h+1))
  assert.equal(plays.length,0)
  assert(!cross(659.99))
  assert(s.rimStops.includes(plays[0].buffer))
  s.ctx.currentTime=.219
  assert(!cross(659.99))
  assert.equal(plays.length,1)
  assert.equal(s.cascades.groups.size,0)
  assert(cross(660))
  assert.equal(o.parts.length,8)
  assert(s.rimBlock.clips.includes(plays[1].buffer))
  assert(cross(1200))
  assert.equal(plays.length,2)
  assert.equal(s.cascades.groups.get('rimBlock').count,1)
  s.ctx.currentTime=1
  const last=place()
  last.parts=[last.parts[2]]
  assert(cross(1199.99)&&last.hit)
  assert(s.rimBlock.clips.includes(plays.at(-1).buffer))
  assert(!s.cascades.groups.has('craterRim'))
})

test('The crack travels in both directions at actual release times. Only the first hit counts',t=>{
  const {sound:s,plays}=setup(t)
  for(const reduced of [false,true]){
    s.stopImpacts()
    const {wave,p,world,place,cross}=fixture(s,reduced)
    const o=place()
    assert(cross(1200)&&o.hit)
    assert(s.craterRim.clips.includes(plays.at(-1).buffer))
    const cracks=[],drops=[],times=[]
    const blocks=wave.fragments.filter(b=>rimGeometry[b.type]&&b.life)
    const expected=blocks.filter(b=>b.delay).map(b=>[Math.ceil(b.delay*60),b.x,b.y,b.z])
    assert.equal(expected.length,8)
    for(let i=1;i<=110;i++){
      s.ctx.currentTime=i/60
      wave.update(world,p,1/60,0,reduced,(kind,d,pan,w,bank)=>{
        if(kind==='rimSplit'){
          const j=expected.findIndex(([frame,x,y,z])=>frame===i&&
            Math.abs(Math.hypot(x-p.x,y-p.y,z-p.z)-d)<1e-5&&
            Math.abs((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)-pan)<1e-5)
          assert(j>=0)
          expected.splice(j,1)
          cracks.push(pan)
        }else{
          assert.equal(kind,'rockDrop')
          assert(d>0&&d<90&&w>0&&w<1.1)
          drops.push(bank)
          assert.equal(blocks.filter(b=>!b.life).length,drops.length)
        }
        s.onPressureBreak(kind,d,pan,w,bank)
      })
      s.wave.rimSplit.flush()
      const n=plays.length
      s.groundDrops.flush()
      if(plays.length>n)times.push(i/60)
    }
    assert.equal(expected.length,0)
    assert(cracks[0]*cracks[1]<0)
    assert.equal(drops.filter(k=>k==='rimBlockDrop').length,7)
    assert.equal(drops.filter(k=>k==='rimWallDrop').length,2)
    assert(times.length>=2&&times.length<9)
    assert(times.every((v,i)=>!i||v-times[i-1]>=.115))
    assert.equal(s.cascades.groups.size,1)
    assert.equal(s.cascades.groups.get('craterRim').count,1)
  }
})

test('An upwind bank counts once at Mach 3.3, the remaining rim once at 8.8',t=>{
  const {sound:s}=setup(t)
  const {world,wave,p,place,start}=fixture(s)
  const o=place(),events=[]
  function pass(m){
    start(m)
    wave.update(world,p,1/60,1,false,(k,...args)=>{
      events.push(k)
      s.onPressureBreak(k,...args)
    })
  }
  pass(3.299)
  assert.equal(events.length,0)
  pass(3.3)
  assert.equal(o.parts.length,4)
  assert.notEqual(s.wave.rimBlock.peakClips,s.wave.rimBlock.clips)
  assert.equal(s.cascades.groups.get('rimBlock').count,1)
  pass(3.3)
  pass(8.799)
  pass(8.8)
  assert(o.hit)
  pass(8.8)
  assert.deepEqual(events,['rimShear','craterRim'])
  assert.equal(s.cascades.groups.get('craterRim').count,1)
  assert.equal(s.wave.craterRim.count,1)
  assert.equal(s.wave.rock.count,0)
})

test('Radial hits sound at reached wedges relative to the moving listener, including the last one',t=>{
  const {sound:s}=setup(t)
  for(const [dx,n] of [[-37,0],[-35,1],[-33,3],[0,9]]){
    s.stopImpacts()
    const {place,wave,p,world,restart}=fixture(s)
    const o=place()
    restart(23,dx)
    const pending=o.parts.filter(part=>rimDistance(o,p,part)<=23)
    assert.equal(pending.length,n)
    for(let i=0;i<24;i++){
      p.x+=.15
      s.ctx.currentTime=i/60
      wave.update(world,p,1/60,0,false,(k,d,side,w)=>{
        if(k==='rockDrop')return
        assert.equal(k,'rimBlock')
        const j=pending.findIndex(([,x,y,z])=>Math.abs(x-p.x-side)<1e-6&&
          Math.abs(d-Math.hypot(side,y-p.y,z-p.z))<1e-6)
        assert(i>0&&j>=0)
        pending.splice(j,1)
        s.onPressureBreak(k,d,side,w)
      })
      s.wave.rimBlock.flush()
      s.cascades.flush()
    }
    assert.equal(pending.length,0)
    assert.equal(o.parts.length,9-n)
    assert.equal(s.cascades.groups.get('rimBlock')?.count??0,n)
    if(n===9)assert.equal(s.cascades.groups.get('rimBlock').next,3)
    assert(!s.cascades.groups.has('craterRim'))
  }
})

test('Dense rupture keeps all wedges alive even when loose debris recycles',t=>{
  const {sound:s}=setup(t)
  const {place,cross,wave,world,p}=fixture(s)
  for(let i=0;i<8;i++){
    place()
    assert(cross(1200))
  }
  for(let n=0;n<wave.chips.length;n++)wave.chip(0,1,0,0,0,0,1,1,1,0,()=>.5)
  let splits=0,drops=0
  for(let i=1;i<=90;i++){
    s.ctx.currentTime=i/60
    wave.update(world,p,1/60,0,false,(k,...args)=>{
      if(k==='rimSplit')splits++
      else if(k==='rockDrop')drops++
      else assert.fail(k)
      s.onPressureBreak(k,...args)
    })
    for(const v of s.breakVoices)v.flush()
  }
  assert.equal(splits,64)
  assert.equal(drops,72)
  assert.equal(s.cascades.groups.size,1)
  assert.equal(s.cascades.groups.get('craterRim').count,8)
  assert.equal(s.cascades.groups.get('craterRim').next,3)
})

test('Direct and wave counts share the 3/5/8 layers, respect cooldowns and clear on mute',t=>{
  const {sound:s,plays}=setup(t)
  assert.equal(s.cascades.voices.length,9)
  for(const k of ['rimBlock','craterRim']){
    assert.equal(s[k].cooldown,.09)
    assert.equal(s.wave[k].cooldown,.14)
    s.rockHit(true,40,5,k)
    for(let i=1;i<8;i++)s.onPressureBreak(k,15,3)
  }
  for(const time of [0,.035,.061,.114,.167,.209]){
    s.ctx.currentTime=time
    for(const v of s.breakVoices)v.flush()
    for(const k of ['rimBlock','craterRim']){
      const g=s.cascades.groups.get(k)
      assert.equal(g.count,8)
      assert.equal(g.next,[.06,.112,.166].filter(d=>d<=time).length)
    }
  }
  s.ctx.currentTime=.211
  s.onPressureBreak('rimShear',12,8)
  assert.equal(s.cascades.groups.get('rimBlock').count,1)
  s.onPressureBreak('rimSplit',12,8)
  s.onPressureBreak('rockDrop',12,8,.76,'rimWallDrop')
  s.toggle()
  const n=plays.length
  s.rockHit(true,40,5,'craterRim')
  s.rockHit(false,40,5,'rimBlock')
  s.onPressureBreak('rimBlock',12,8)
  for(const v of s.breakVoices)v.flush()
  assert(!s.cascades.groups.size&&!s.wave.rimSplit.count&&!s.groundDrops.best)
  assert.equal(plays.length,n)
})
