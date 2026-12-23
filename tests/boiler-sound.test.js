import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture,stops} from '../docs/audio/boiler/scene.js'
import {leverX,leverZ,wheelTime,wheelBounce,ventX,barrelPose,coverTime,flueTime,dialTime} from "../src/boiler.js"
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
  const played=key=>plays.filter(v=>s.boiler[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
function located(e,p,x,y,z){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-6)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
}

test('Boiler parts, escaping steam and impacts have clean, distinct recordings',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.boiler).length,20)
  for(const clips of Object.values(s.boiler)){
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
  assert.equal(seen.length,47)
})

test('Gaps are silent. All seven swept parts select the right stop and respect the same obstacle delay',t=>{
  const {place,cross,played,plays,tick,events}=listen(t)
  const o=place(1,-1)
  assert(cross(60,0,3.91))
  assert(!plays.length)
  for(const [key,u,h] of stops){
    assert(!cross(134.99,u,h))
    tick(18)
    assert(!cross(134.99,u,h))
    assert.equal(played(key).length,1)
    tick(18)
    assert(!cross(134.99,u,h))
    assert.equal(played(key).length,2)
    assert.notEqual(played(key)[0].buffer,played(key)[1].buffer)
    tick(35)
  }
  assert(!o.release&&!o.hit&&!events.length)
})

test('A skim shears one wheel. Returning to the steam resumes the current offset. An empty shell barely hisses',t=>{
  const {s,place,skim,cross,played,tick,heard,p,wave}=listen(t)
  const create=s.ctx.createBufferSource.bind(s.ctx)
  s.ctx.createBufferSource=()=>{
    const b=create(),start=b.start
    b.start=(now,offset)=>{b.offset=offset;start.call(b,now,offset)}
    return b
  }
  const o=place(1,-1)
  assert(skim(135)&&o.release&&!o.hit)
  tick(31)
  assert(skim(135))
  assert.equal(played('shear').length,1)
  assert.equal(played('boilerWheelDrop').length,0)
  tick(24)
  assert.equal(played('boilerWheelDrop').length,2)
  for(const [i,a] of [wheelTime,wheelTime+wheelBounce].entries()){
    const e=heard('boilerWheelDrop')[i]
    assert(e.time>=a&&e.time<a+1/60)
    located(e,p,o.x-leverX-1.41*a,o.y+.487,o.z-leverZ-2.77*a+.73*a*a)
  }
  located(heard('boilerSteam').at(-1),p,o.x-ventX,o.y+3.434,o.z)
  assert.equal(played('jet').length,1)
  const [first]=played('jet'),level=first.output.gain.target.value
  p.x+=40
  tick(5)
  assert(first.output.gain.target.value<level*.5)
  p.x+=70
  tick(30)
  assert(first.stoppedAt&&!s.boilerSteam.voice)
  p.x-=110
  tick()
  assert.equal(played('jet').length,2)
  assert(Math.abs(played('jet')[1].offset-wave.time)<1e-6)
  tick(70)
  assert(!s.boilerSteam.voice&&!wave.activeBoilers.size)
  assert(!cross(769.99)&&!o.hit)
  assert(cross(770)&&o.hit)
  tick(150)
  assert.equal(played('burst')[0].output.gain.value,.13)
  assert.equal(heard('boilerWheelDrop').length,2)
  assert.equal(s.cascades.groups.get('pole').count,1)
  assert.equal(s.cascades.groups.get('collapse').count,1)
})

for(const reduced of [false,true])test('A square hit stops on the exposed pipe and a second strike preserves the first wheel, reduced='+reduced,t=>{
  const {s,place,cross,played,tick,heard,p,wave}=listen(t,reduced)
  const o=place()
  assert(!cross(135,leverX))
  tick(13)
  assert.equal(played('boilerPipe').length,1)
  assert.equal(played('shear').length,1)
  assert(cross(770,'end'))
  tick(1)
  assert(!s.boilerSteam.voice&&played('jet')[0].stoppedAt)
  assert.equal(played('boilerHatch').length,1)
  assert.equal(played('hit').length,1)
  assert.equal(played('burst')[0].output.gain.value,.13+.87*o.wreck.pressure)
  tick(83)
  const w=o.wreck
  assert.equal(heard('boilerWheelDrop').length,2)
  assert(heard('boilerWheelDrop')[0].time<wheelTime+1/60)
  assert.equal(heard('boilerBodyDrop').length,2)
  assert.equal(played('boilerBodyDrop').length,2)
  for(const [i,a] of [w.land,w.land+w.bounce].entries()){
    const e=heard('boilerBodyDrop')[i],b=barrelPose(w,a)
    assert(e.time>=w.start+a&&e.time<w.start+a+1/60)
    located(e,p,o.x+b.x,o.y+b.y,o.z+b.z)
  }
  for(const [kind,at,name] of [['boilerCover',coverTime,'cover'],['boilerStack',flueTime,'stack'],['boilerGauge',dialTime,'gauge']]){
    const [e]=heard(kind)
    assert(e.time>=w.start+at&&e.time<w.start+at+1/60)
    assert.equal(played(name).length,1)
  }
  assert.equal(heard('boilerBrickDrop').length,reduced?18:36)
  assert(played('boilerBrickDrop').length>=2&&played('boilerBrickDrop').length<=5)
  const a=heard('boilerRoll')[0].time-w.start-w.land-1.33*w.bounce
  assert(a>=0&&a<1/60)
  const b=barrelPose(w,wave.time-w.start)
  located(heard('boilerRoll').at(-1),p,o.x+b.x,o.y+b.y,o.z+b.z)
  assert.equal(played('rolling').length,1)
  assert(s.boilerRoll.voice)
  tick(80)
  assert(!wave.activeBoilers.size&&!s.boilerRoll.voice)
  assert.equal(s.cascades.groups.size,2)
})

test('The wake distinguishes a high miss, a single valve release and a pressure-dependent ejection',t=>{
  const {s,place,pass,tick,events,played}=listen(t)
  const o=place()
  pass(1.649)
  pass(6,18)
  assert(!events.length)
  pass(1.65)
  tick(52,1)
  pass(4.399)
  assert(o.release&&!o.hit)
  assert.equal(played('vent').length,1)
  assert.equal(played('jet').length,1)
  pass(4.4)
  assert(!s.boilerSteam.voice&&played('jet')[0].stoppedAt)
  pass(6)
  tick(150)
  assert(o.wreck.pressure>0&&o.wreck.pressure<1)
  assert.equal(played('blast').length,1)
  assert.equal(played('burst').length,1)
  assert(!played('hit').length)
  assert.equal(s.cascades.groups.get('collapse').count,1)
})

test('Eight boilers share the original restart, cooldown, landing and cascade limits',t=>{
  const {s,place,restart,tick,heard,played,tile,wave}=listen(t)
  const o=place()
  restart(109.99)
  tick(18)
  assert(!o.hit&&!played('blast').length)
  place(8)
  restart(110,23)
  for(let n=0;n<15&&!heard('boiler').length;n++)tick()
  // The outward-facing wheel on the far side leaves one vessel a frame behind.
  assert.equal(heard('boiler').length,7)
  tick()
  assert(tile.objects.every(o=>o.hit))
  assert.equal(heard('boiler').length,8)
  assert.equal(s.wave.pole.cooldown,.14)
  assert.equal(s.wave.collapse.cooldown,.24)
  const g=s.cascades.groups.get('collapse')
  assert.equal(g.count,8)
  assert.equal(s.cascades.voices.length,9)
  for(let i=2;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(d=>d<=i/60).length)
  }
  assert.equal(played('blast').length,5)
  assert.equal(played('burst').length,2)
  tick(146)
  assert.equal(played('boilerBodyDrop').length,2)
  assert.equal(played('boilerWheelDrop').length,2)
  assert.equal(heard('boilerBrickDrop').length,288)
  assert(played('boilerBrickDrop').length<=5)
  assert(!wave.activeBoilers.size)
  assert.equal(g.count,8)
  assert.equal(s.cascades.groups.size,1)
})

test('Mute, reset and era changes clear the boiler voices without replaying pending drops',t=>{
  const {s,wave,p,place,skim,cross,tick,plays,played}=listen(t)
  place()
  assert(skim(135))
  tick(15)
  assert(s.boilerSteam.voice)
  s.onPressureBreak('boilerWheelDrop',1,1)
  s.toggle()
  const n=plays.length
  tick(30)
  assert(!s.boilerSteam.voice&&!s.boilerWheels.best&&!s.cascades.groups.size)
  assert.equal(plays.length,n)
  s.toggle()
  tick()
  assert(s.boilerSteam.voice)
  p.age=0
  tick()
  assert(!s.boilerSteam.voice&&!wave.activeBoilers.size)
  p.age=1
  place()
  assert(cross(770))
  tick(3)
  wave.reset(1)
  tick(120)
  assert(!wave.activeBoilers.size&&!played('boilerBodyDrop').length)
})
