import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from '../docs/audio/barrel/scene.js'
import {barrelPose,tipTime,rollTime} from "../src/barrel.js"
import {setup} from './audio-context.js'

function listen(t,reduced=false){
  const {sound:s,plays}=setup(t),scene=fixture(s,reduced)
  const {p,wave,world}=scene,events=[],hear=s.onPressureBreak
  s.onPressureBreak=(...args)=>{
    const [kind,d,side,weight,bank,source]=args
    events.push({kind,d,side,weight,bank,source,time:wave.time})
    hear(...args)
  }
  function flush(){for(const v of s.breakVoices)v.flush()}
  function tick(n=1,moved=0,dt=1/60){
    for(let i=0;i<n;i++){
      s.ctx.currentTime+=dt
      world.moveTraffic(p,wave.time)
      wave.update(world,p,dt,moved,reduced,s.onPressureBreak)
      flush()
    }
  }
  function pass(mach,height=0){
    scene.pass(mach,height)
    tick(1,1)
  }
  const heard=key=>events.filter(e=>e.kind===key)
  const played=key=>plays.filter(v=>s.barrel[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
function located(e,p,x,y,z){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-6)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
}

test('Barrel contacts, rolls and landings have clean, distinct recordings',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.barrel).length,13)
  for(const clips of Object.values(s.barrel)){
    assert(clips.length>=2)
    for(const clip of clips){
      const x=clip.getChannelData(0)
      assert.equal(x[0],0)
      assert.equal(x.at(-1),0)
      assert(x.subarray(0,800).some(v=>Math.abs(v)>.03))
      assert(x.every(v=>Math.abs(v)<.66))
      for(const other of seen)assert.notDeepEqual(x,other)
      seen.push(x)
    }
  }
  assert.equal(seen.length,34)
})

test('The bevel clears a near miss. The wood lip and steel hoops use the same obstacle delay',t=>{
  const {place,cross,played,plays,tick,events}=listen(t)
  const o=place()
  assert(cross(65,.87,1.522))
  assert(cross(65,0,1.58))
  assert(!plays.length)
  for(const [key,h] of [['barrelBand',0],['barrelLip',1.522]]){
    assert(!cross(69.999,0,h))
    tick(18)
    assert(!cross(69,0,h))
    assert.equal(played(key).length,1)
    tick(18)
    assert(!cross(69,0,h))
    assert.equal(played(key).length,2)
    assert.notEqual(played(key)[0].buffer,played(key)[1].buffer)
    tick(36)
  }
  assert(!o.tumble&&!o.hit&&!events.length)
})

for(const reduced of [false,true])test('One tip, a decelerating roll, then a stop at the relocated head and side, reduced='+reduced,t=>{
  const {s,place,cross,tick,p,wave,heard,played}=listen(t,reduced)
  const o=place(1,reduced?1:-1),x=o.x
  assert(!cross(70,.14)&&o.tumble)
  assert.equal(played('barrelBand').length,1)
  assert.equal(played('tip').length,1)
  const key=reduced?'shortRoll':'roll'
  tick(14)
  assert.equal(played(key).length,0)
  tick(1)
  const [roll]=played(key)
  assert.equal(roll.playbackRate.value,1)
  assert.equal(o.tumble.steps,reduced?6:11)
  // Each polygon flat has a transient at the matching simulation time.
  const samples=roll.buffer.getChannelData(0)
  for(let n=0;n<=o.tumble.steps;n++){
    const t=tipTime+rollTime*(1-Math.sqrt(1-n/o.tumble.steps))
    const k=Math.round((t-.24)*20000)
    assert(samples.subarray(k,k+500).some(x=>Math.abs(x)>.048))
  }
  tick(57)
  const pose=barrelPose(o,wave.time)
  located(heard('barrelRoll').at(-1),p,pose.x,o.y+pose.y,pose.z)
  tick(62)
  assert(o.resting&&o.x<x-1.5&&!wave.activeBarrels.size&&!s.barrelRoll.voice)
  assert.equal(played(key).length,1)
  assert(cross(45,x-o.x))
  assert(!cross(164.99))
  assert.equal(played('barrelHead').length,1)
  tick(40)
  assert(!cross(164.99,0,0,true))
  assert.equal(played('barrelBand').length,2)
  assert.equal(played('tip').length,1)
  assert.equal(s.cascades.groups.get('timberHit').count,1)
  assert(cross(165)&&o.hit)
  assert.equal(played('crush').length,1)
  assert.equal(played('split').length,0)
})

test('A listener returning to a moving barrel hears its current position and remaining flats only',t=>{
  const {s,place,cross,p,tick,wave,played}=listen(t)
  const create=s.ctx.createBufferSource.bind(s.ctx)
  s.ctx.createBufferSource=()=>{
    const b=create(),start=b.start
    b.start=(now,offset)=>{b.offset=offset;start.call(b,now,offset)}
    return b
  }
  place()
  assert(!cross(70))
  tick(37)
  const [first]=played('roll')
  const level=first.output.gain.target.value
  p.x+=40
  tick(3)
  assert(first.output.gain.target.value<level*.5)
  p.x+=70
  tick(20)
  assert(first.stoppedAt&&!s.barrelRoll.voice)
  p.x-=110
  tick()
  assert.equal(played('roll').length,2)
  assert(Math.abs(played('roll')[1].offset-(wave.time-.24))<1e-7)
  assert(cross(165))
  tick()
  assert(!s.barrelRoll.voice&&played('roll')[1].stoppedAt)
  assert.equal(played('crush').length,1)
})

for(const reduced of [false,true])test('An off-screen split uses all 20 fragment paths and each rebound once, reduced='+reduced,t=>{
  const {s,place,cross,tick,heard,played,events,p,wave}=listen(t,reduced)
  const o=place(1,reduced?1:-1)
  assert(cross(165)&&o.hit)
  assert.equal(played('split').length,1)
  assert(!played('tip').length&&!played('barrelBand').length)
  tick(20,0,.1)
  assert(!wave.activeBarrels.size&&!heard('barrelRoll').length)
  assert.equal(heard('barrelStaveDrop').length,28)
  assert.equal(heard('barrelHoopDrop').length,8)
  assert.equal(heard('barrelHeadDrop').length,4)
  assert.equal(s.cascades.groups.size,1)
  assert.equal(s.cascades.groups.get('timberHit').count,1)
  const left=events.slice()
  for(const f of o.loss.parts)for(let j=0;j<2;j++){
    const time=f.land+j*f.bounce,d=f.land+j*f.bounce*.5
    const x=f.start.x+f.vx*d
    const z=f.start.z+o.front*Math.max(Math.min(0,-f.drift),f.vz*d*o.front)+o.front*Math.max(0,-f.drift)
    const y=Math.min(1,Math.max(0,(Math.abs(z-o.tile.z)-9.94)/.14))*o.y
    const i=left.findIndex(e=>e.time>=time&&e.time<time+.100001&&Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-6)
    assert(i>=0)
    located(left.splice(i,1)[0],p,x,y,z)
  }
  assert.equal(left.length,0)
  for(const k of ['barrelStaveDrop','barrelHoopDrop','barrelHeadDrop'])assert(played(k).length>=1&&played(k).length<=5)
})

test('A wake tips once, ignores a high pass and cuts the roll off on a stronger wave',t=>{
  const {s,place,pass,tick,events,played}=listen(t)
  const o=place()
  pass(1.099)
  pass(3,18)
  assert(!events.length)
  pass(1.1)
  tick(36)
  pass(1.319)
  assert(o.tumble&&!o.hit)
  assert.equal(played('gust').length,1)
  assert.equal(played('roll').length,1)
  pass(1.32)
  assert(o.hit&&!s.barrelRoll.voice&&played('roll')[0].stoppedAt)
  pass(3)
  tick(150)
  assert.equal(played('blast').length,1)
  assert.equal(s.cascades.groups.size,1)
  assert.equal(s.cascades.groups.get('timber').count,1)
})

test('The restart sound follows the advancing barrel and eight simultaneous bursts share timber voices',t=>{
  const {s,place,cross,restart,tick,heard,played,tile,wave}=listen(t)
  const o=place()
  restart(109.999)
  tick(18)
  assert(!o.hit&&!played('blast').length)
  assert(!cross(70,.14))
  tick(60)
  restart(110,.265,-.91)
  tick()
  assert(!o.hit&&s.barrelRoll.voice)
  tick(15)
  assert(o.hit&&!s.barrelRoll.voice&&played('roll')[0].stoppedAt)
  assert.equal(played('blast').length,1)
  tick(100)
  const before=played('barrelStaveDrop').length
  place(8)
  restart(110,32)
  for(let n=0;n<15&&heard('barrel').length===1;n++)tick()
  assert(tile.objects.every(o=>o.hit))
  assert.equal(heard('barrel').length,9)
  assert.equal(s.wave.timber.cooldown,.18)
  assert.equal(s.timberHits.cooldown,.11)
  const g=s.cascades.groups.get('timber')
  assert.equal(g.count,8)
  assert.equal(s.cascades.voices.length,9)
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(d=>d<=i/60).length)
  }
  assert.equal(played('blast').length,6)
  tick(146)
  assert.equal(heard('barrelStaveDrop').length,252)
  assert.equal(heard('barrelHoopDrop').length,72)
  assert.equal(heard('barrelHeadDrop').length,36)
  assert(played('barrelStaveDrop').length-before<=5)
  assert(!wave.activeBarrels.size)
  assert.equal(g.count,8)
})

test('Splitting in mid-tip, mute, era changes and reset leave no stale roll or queued fragments',t=>{
  const {s,wave,p,place,cross,tick,plays,played}=listen(t)
  place()
  assert(!cross(70))
  tick(19)
  assert(s.barrelRoll.voice&&cross(165))
  tick()
  assert(!s.barrelRoll.voice&&played('roll')[0].stoppedAt)
  s.onPressureBreak('barrelHoopDrop',1,1)
  s.toggle()
  const n=plays.length
  tick(90)
  assert(!s.barrelHoops.best&&!s.cascades.groups.size)
  assert.equal(plays.length,n)
  s.toggle()
  place()
  assert(!cross(70))
  tick(18)
  assert(s.barrelRoll.voice)
  p.age=0
  tick()
  assert(!s.barrelRoll.voice&&!wave.activeBarrels.size)
  p.age=1
  place()
  assert(cross(165))
  tick(2)
  wave.reset(1)
  tick(120)
  assert(!wave.activeBarrels.size&&!played('barrelHeadDrop').length)
})
