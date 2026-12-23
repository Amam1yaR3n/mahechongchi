import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PerspectiveCamera, Vector3 } from 'three'
import { starPosition } from '../src/eclipse-planet.js'
import { Observatory, ECLIPSE, BINARY, PULSAR, BLACK_HOLE } from '../src/observatory.js'
import { SPACE } from '../src/rules.js'
import { setup } from './audio-context.js'

const folder=new URL('../src/passage/',import.meta.url)
const samples=Object.fromEntries(readdirSync(folder).filter(f=>f.endsWith('.pcm'))
  .map(f=>[f.slice(0,-4),readFileSync(new URL(f,folder))]))

function flight(t,hz=30,aspect=16/9,reduced=false,opening) {
  const {sound,plays}=setup(t,null,null,null,{},null,samples)
  const audio=sound.passage
  const camera=new PerspectiveCamera(82,aspect,.062,540), hero=new Vector3()
  const rig=new Observatory(undefined,opening)
  rig.reset(19)
  const p={age:7,running:true,v:680,yaw:0,pitch:0,turn:0,climb:0,game:SPACE+9}
  const m={spaceTime:9,fusion:1,drive:1}
  const events=[]
  rig.onImpact=hit=>audio.strike(hit)
  rig.onBurst=hit=>audio.burst(hit)
  const names=new Map(Object.entries(audio.bank).map(([k,b])=>[b,k]))
  function tick() {
    const dt=1/hz
    const old=plays.length
    sound.ctx.currentTime+=dt
    if (p.running) m.spaceTime+=dt
    rig.place(camera,hero,p,m,p.running?p.v*dt:0,reduced,dt)
    audio.update(rig,m,p)
    for(const src of plays.slice(old)) {
      assert(names.has(src.buffer))
      events.push({name:names.get(src.buffer),time:sound.ctx.currentTime,progress:rig.shot?.progress,exited:rig.shot?.exited})
    }
  }
  return {sound,audio,p,m,rig,tick,events,plays}
}

for(const [hz,aspect] of [[15,.49],[30,16/9],[120,16/9]]) {
  test('Space audio follows the actual crossing, exit and delayed explosion at '+hz+' Hz',t=>{
    const {audio,events,tick}=flight(t,hz,aspect)
    for(let i=0;i<32*hz;i++) tick()
    const names=events.map(e=>e.name)
    assert.deepEqual(names,['fusion','ring','plunge','impact','wave','lift','bore','fault',
      'tension','branches','breakout','strain','burst','shock','fallout','rejoin','comet'])
    const at=key=>events[names.indexOf(key)]
    assert(at('fault').progress>=.29 && at('branches').progress>=.6)
    assert.equal(at('tension').time,at('fault').time)
    assert.equal(at('strain').time,at('breakout').time)
    assert.equal(audio.tension,null)
    assert.equal(at('breakout').exited,true)
    const gap=at('burst').time-at('breakout').time
    assert(gap>=.56-1e-6 && gap<.56+1/hz)
    assert(gap-audio.bank.strain.duration>=.13)
    assert.deepEqual([...audio.loops.keys()].sort(),['ablaze','bank','cloud','orbit'])
    for (const key of ['cloud','ablaze']) assert.equal(audio.loops.get(key).level,0)
  })
}

test('Core detonation starts centred, then opens out without cancelling in mono',t=>{
  const {audio}=flight(t)
  const burst=audio.bank.burst
  assert.equal(burst.channels,2)
  assert.equal(burst.duration,3.58)
  const left=burst.getChannelData(0), right=burst.getChannelData(1)
  const sideRatio=(start,end)=>{
    let mid=0,side=0
    for (let i=Math.round(start*burst.sampleRate);i<end*burst.sampleRate;i++) {
      mid+=(left[i]+right[i])**2
      side+=(left[i]-right[i])**2
    }
    return side/mid
  }
  assert(sideRatio(0,.05)<.001)
  const shell=sideRatio(.1,1.2)
  assert(shell>.01 && shell<.25)
  assert.equal(audio.bank.strain.channels,1)
})

test('The rising shell resonance tracks the fracture front and releases on exit',t=>{
  const {audio,tick,rig}=flight(t)
  for(let i=0;i<18*30 && !audio.tension;i++) tick()
  const voice=audio.tension
  assert(voice && !rig.shot.exited)
  const start=voice.gain.target.value
  const pitch=voice.source.playbackRate.target.value
  for(let i=0;i<50 && rig.shot.progress<.9;i++) tick()
  assert(voice.gain.target.value>start*3)
  assert(voice.source.playbackRate.target.value>pitch*2)
  for(let i=0;i<30 && !rig.shot.exited;i++) tick()
  assert.equal(voice.gain.target.value,0)
  assert.equal(audio.tension,null)
})

test('Mute while penetrating does not queue old sounds on unmute, restart clears the bank of active voices',t=>{
  const {audio,events,tick,rig,sound}=flight(t)
  for(let i=0;i<18*30 && !rig.shot;i++) tick()
  assert(rig.shot)
  sound.toggle()
  const count=events.length
  for(let i=0;i<120 && !rig.shot.exited;i++)tick()
  assert(rig.shot.exited)
  assert.equal(events.length,count)
  assert.equal(audio.voices.size,0)
  sound.toggle()
  for(let i=0;i<30;i++)tick()
  assert.deepEqual(events.slice(count).map(e=>e.name),['burst','shock','fallout'])
  sound.idle(true)
  assert.equal(audio.voices.size,0)
  assert.equal(audio.loops.size,0)
  assert.equal(audio.hit,null)
})

test('Glancing hit triggers only the scrape, and cannot arm a delayed burst',t=>{
  const {tick,rig,plays,audio}=flight(t)
  tick()
  const body=rig.systems[0]
  body.index=0
  rig.position.copy(body.attractor).add(new Vector3(.967*body.bodies[0].w,0,3))
  rig.velocity.set(0,0,-1)
  const before=plays.length
  rig.collide(7,120,1/30)
  assert(rig.shot.graze)
  for(let i=0;i<42;i++)tick()
  assert.deepEqual(plays.slice(before).map(src=>src.buffer),[audio.bank.graze])
})

test('Reduced motion skips the camera cues and still times the exit and main blast',t=>{
  const {tick,events}=flight(t,30,16/9,true)
  for(let i=0;i<1500;i++)tick()
  assert.deepEqual(events.map(e=>e.name),['fusion','ring','impact','fault','branches','breakout','strain','burst','shock','fallout'])
})

test('A miss and a stop leave the ring and entry silent and space wind off',t=>{
  const {p,rig,sound,tick,audio,events}=flight(t)
  tick()
  p.yaw=1.2
  for(let i=0;i<179;i++)tick()
  p.running=false
  tick()
  sound.update(p,{pre:0},false,null,0)
  assert.equal(sound.wind.gain.target.value,0)
  assert.deepEqual(events.map(e=>e.name),['fusion'])
  for(const voice of audio.loops.values())assert.equal(voice.level,0)
  assert(!rig.shot)
})

test('The first round covers every flyby once and keeps distant bodies quiet',t=>{
  const {tick,events,rig,p}=flight(t)
  // Steer around the three destructible worlds after the opening hit.
  const approached=new Set()
  for(let i=0;i<100*30 && rig.serial<=9;i++){
    for(const planet of rig.systems){
      if(!planet.live || !planet.fracturable || approached.has(planet.start) || rig.controlsLocked) continue
      if(!planet.eclipse && !planet.volcanic && !planet.icy) continue
      const delta=planet.attractor.clone().sub(rig.position)
      if(delta.length()>5.3 || delta.dot(rig.velocity)<=0) continue
      approached.add(planet.start)
      const side=delta.x*Math.cos(p.yaw)+delta.z*Math.sin(p.yaw)>0 ? -1 : 1
      p.yaw=Math.atan2(delta.x,-delta.z)+side*Math.asin(Math.min(1,1.86/delta.length()))
    }
    tick()
  }
  const names=events.map(e=>e.name)
  const flybys=['eclipse','binary','comet','magma','aurora','pulsar','horizon']
  assert.deepEqual(names.filter(k=>flybys.includes(k)).slice(0,7).sort(),flybys.sort())
  assert(names.indexOf('horizon')>names.indexOf('rejoin'))
})

test('Direct eclipse, magma and ice crossings play their destruction sequence in place of passing cues',t=>{
  const {rig,tick,events}=flight(t)
  const struck=new Set()
  for(let i=0;i<120*30;i++){
    tick()
    if(rig.shot) struck.add(rig.shot.type)
    if(struck.size===4 && !rig.shot) break
  }
  const names=events.map(e=>e.name)
  assert(struck.has('eclipsePlanet') && struck.has('magmaPlanet') && struck.has('icePlanet'))
  assert(!names.includes('eclipse') && !names.includes('magma') && !names.includes('aurora'))
  for(const key of ['impact','breakout','burst','rejoin']) assert.equal(names.filter(name=>name===key).length,4,key)
})

test('The companion receives the travelling shock before answering with its own burst',t=>{
  for(const opening of [BINARY,-BINARY]){
    const {rig,events,tick}=flight(t,30,16/9,false,opening)
    for(let i=0;i<720;i++){
      tick()
      if(rig.shot?.binary && rig.shot.time>rig.shot.burst+rig.shot.pair.reply+.22) break
    }
    const bursts=events.filter(e=>e.name==='burst')
    const impacts=events.filter(e=>e.name==='impact')
    assert.equal(bursts.length,2)
    assert.equal(impacts.length,2)
    const {arrival,reply}=rig.shot.pair
    assert(Math.abs(impacts[1].time-bursts[0].time-arrival)<1/30)
    assert(Math.abs(bursts[1].time-bursts[0].time-reply)<1/30)
  }
})

test('A direct pulsar hit sends two differently pitched shocks out of a single detonation',t=>{
  const {rig,events,tick,plays,audio}=flight(t,30,16/9,false,PULSAR)
  for(let i=0;i<720;i++){
    tick()
    if(rig.shot?.pulsar && rig.shot.time>rig.shot.burst+.75) break
  }
  const jets=plays.filter(source=>source.buffer===audio.bank.shock)
  assert.equal(jets.length,2)
  assert(jets[0].playbackRate.value<1 && jets[1].playbackRate.value>1)
  assert.equal(events.filter(event=>event.name==='burst').length,1)
  assert.equal(events.filter(event=>event.name==='pulsar' && event.progress>.4).length,1)
})

for (const hz of [15,30,120]) test('Black hole cues follow the orbit, darkness, flash and exit at '+hz+' Hz',t=>{
  const {rig,tick,events,audio}=flight(t,hz,16/9,false,BLACK_HOLE)
  let hush=false
  for(let i=0;i<23*hz;i++){
    tick()
    if(rig.capture.active && rig.capture.time>rig.capture.burst-.16 && !rig.capture.burstPlayed){
      assert.equal(audio.loops.get('orbit').level,0)
      hush=true
    }
    if(rig.capture.burstPlayed && !rig.capture.active) break
  }
  assert(hush)
  const cues=events.slice(events.findIndex(event=>event.name==='capture'))
  assert.deepEqual(cues.map(e=>e.name),['capture','spiral','pinch','recoil','escape'])
  const times=[0,.8,rig.capture.spiral-.8,rig.capture.burst,rig.capture.burst+.4]
  for(const [i,cue] of cues.entries()){
    assert(Math.abs(cue.time-cues[0].time-times[i])<1/hz+1e-8)
    const clip=audio.bank[cue.name]
    assert.equal(clip.channels,2)
    assert.equal(clip.sampleRate,24000)
    for(let channel=0;channel<2;channel++){
      const data=clip.getChannelData(channel)
      assert(data[0]===0 && data.at(-1)===0)
      assert(data.some(v=>Math.abs(v)>.02) && data.every(v=>Math.abs(v)<.95))
    }
  }
  assert(cues[3].time-cues[2].time-audio.bank.pinch.duration>.1)
})

test('Black hole mute rejoins the current lap without replaying capture or a missed recoil',t=>{
  const {sound,rig,tick,audio,events}=flight(t,30,.49,false,BLACK_HOLE)
  for(let i=0;i<600 && !audio.spiral;i++) tick()
  assert(audio.spiral)
  sound.toggle()
  assert.equal(audio.spiral,null)
  for(let i=0;i<55;i++) tick()
  sound.toggle()
  tick()
  assert(audio.spiral)
  assert.equal(events.filter(e=>e.name==='capture').length,1)
  sound.toggle()
  for(let i=0;i<240 && !rig.capture.burstPlayed;i++) tick()
  sound.toggle()
  for(let i=0;i<20;i++) tick()
  assert.equal(events.at(-1).name,'escape')
  assert(!events.some(e=>['pinch','recoil'].includes(e.name)))
  sound.idle(true)
  assert.equal(audio.voices.size,0)
})

test('Reduced motion skips the long build and plays one black hole recoil',t=>{
  const {rig,tick,events}=flight(t,30,16/9,true,BLACK_HOLE)
  for(let i=0;i<1800 && !rig.capture.burstPlayed;i++) tick()
  assert.deepEqual(events.filter(e=>['capture','spiral','pinch','recoil','escape'].includes(e.name))
    .map(e=>e.name),['recoil'])
})

function solarFlight(t,hz,speed,reduced=false) {
  const run=flight(t,hz,.49,reduced,ECLIPSE)
  const {rig,p,tick,audio}=run
  const starts=[]
  const play=audio.play.bind(audio)
  audio.play=(...args)=>{
    const voice=play(...args)
    if (voice && args[0]==='plasma') starts.push(args[5])
    return voice
  }
  p.v=speed
  for (let i=0;i<25*hz && rig.serial<2;i++) tick()
  const planet=rig.incoming
  const aim=new Vector3(...starPosition).applyMatrix3(planet.inverse.clone().transpose())
    .multiplyScalar(planet.bodies[0].w).add(planet.attractor).sub(rig.position).normalize()
  p.yaw=Math.atan2(aim.x,-aim.z)
  p.pitch=Math.asin(aim.y)
  return {...run,starts}
}

test('Solar plasma follows the meteor in and the chase camera out at different flight speeds',t=>{
  for (const [hz,speed,reduced] of [[15,680,false],[120,2320,false],[30,680,true]]) {
    const {audio,rig,starts,tick}=solarFlight(t,hz,speed,reduced)
    assert.equal(audio.bank.plasma.channels,2)
    assert.equal(audio.bank.plasma.duration,5.2)
    let inside=0
    for (let i=0;i<60*hz;i++) {
      tick()
      const sun=rig.suns.nearest
      assert(!rig.controlsLocked)
      if (sun.meteorDistance<1) {
        assert.equal(audio.plasma.phase,'inside')
        assert(audio.plasma.source.loop && audio.plasma.source.loopStart>1.6)
        assert(audio.plasma.level<=(reduced ? .32 : .56))
        inside++
      }
      if(audio.plasma?.phase==='exit') {
        assert(sun.meteorDistance>1 && sun.eyeDistance>=1 && !audio.plasma.source.loop)
        break
      }
    }
    if(reduced) assert(inside>5.2*hz)
    else assert(inside>hz)
    assert.equal(starts.length,3)
    assert(starts[0]<1.48)
    assert.deepEqual(starts.slice(1),[1.55,4.12])
  }
})

test('Stopping and muting inside the star rejoin the hot layer without a second entry hit',t=>{
  const {sound,p,audio,starts,tick}=solarFlight(t,30,680)
  for(let i=0;i<600 && !audio.inSun;i++) tick()
  const entry=audio.plasma
  p.running=false
  tick()
  assert.equal(audio.plasma,null)
  assert.equal(entry.gain.target.value,0)
  assert(entry.source.stoppedAt>sound.ctx.currentTime)
  p.running=true
  tick()
  assert.equal(starts.at(-1),2.08)
  sound.toggle()
  for(let i=0;i<8;i++) tick()
  assert.equal(audio.plasma,null)
  sound.toggle()
  tick()
  assert.deepEqual(starts.slice(1),[1.55,2.08,2.08])
  sound.toggle()
  for(let i=0;i<150;i++) tick()
  sound.toggle()
  tick()
  assert(!starts.includes(4.12))
  sound.idle(true)
  assert(!audio.inSun && !audio.plasma && !audio.voices.size)
})

test('Skimming or turning away from the corona only plays the quiet lead',t=>{
  const {audio,rig,starts,tick,p}=solarFlight(t,60,680)
  for(let i=0;i<1200 && !audio.plasma;i++) tick()
  assert.equal(audio.plasma.phase,'approach')
  assert(rig.suns.nearest.meteorDistance>2)
  p.yaw+=Math.PI/2
  for(let i=0;i<180;i++) tick()
  assert(!audio.plasma && !audio.inSun)
  assert.equal(starts.length,1)
})
