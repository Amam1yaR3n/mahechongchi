import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture,stops} from '../docs/audio/water-tower/scene.js'
import {pipeX,flight,jet,impact,legEnd,legTime,pipeTime,capDuration,drain,damageWaterTower} from '../src/water-tower.js'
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
  const played=key=>plays.filter(v=>s.tank[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
function located(e,p,x,y,z){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-6)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
}

test('Water tower parts, moving water and impacts have clean, distinct recordings',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.tank).length,17)
  for(const clips of Object.values(s.tank)){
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
  assert.equal(seen.length,42)
})

test('First swept material colours each stop and respects the existing same-object cooldown',t=>{
  const {s,place,cross,plays,played,events,tick}=listen(t)
  const o=place()
  assert(cross(880,0,0,7))
  assert(cross(880,0,13.3))
  assert(cross(880,2.53,9))
  assert.equal(plays.length,0)
  for(const [key,kmh,u,h] of stops){
    assert(!cross(kmh,u,h))
    assert.equal(played(key).length,1)
    tick(18)
    assert(!cross(kmh,u,h))
    assert.equal(played(key).length,1)
    tick(18)
    assert(!cross(kmh,u,h))
    assert.equal(played(key).length,2)
    assert.notEqual(played(key)[0].buffer,played(key)[1].buffer)
    tick(35)
  }
  assert(!o.hit&&!o.broken&&!o.leak&&!events.length&&!s.cascades.groups.size)
})

test('The broken valve has one stream, a pipe touchdown and a final slug. Returning joins the current offset',t=>{
  const {s,place,cross,played,tick,heard,p,wave}=listen(t)
  const create=s.ctx.createBufferSource.bind(s.ctx)
  s.ctx.createBufferSource=()=>{
    const b=create(),start=b.start
    b.start=(now,offset)=>{b.offset=offset;start.call(b,now,offset)}
    return b
  }
  const o=place(1,-1)
  assert(cross(110,pipeX))
  tick(31)
  assert.equal(played('split').length,1)
  assert(!played('tankPipeDrop').length)
  assert(cross(20,pipeX))
  tick(9)
  assert.equal(played('tankPipeDrop').length,1)
  const [e]=heard('tankPipeDrop')
  assert(e.time>=pipeTime&&e.time<pipeTime+1/60)
  assert.equal(played('jet').length,1)
  const [x,y,z]=jet(flight,wave.time)
  located(heard('tankFlow').at(-1),p,o.x-x,o.y+y,o.z-z)
  const [first]=played('jet')
  assert.equal(first.playbackRate.value,1)
  const level=first.output.gain.target.value
  p.x+=40
  tick(5)
  assert(first.output.gain.target.value<level*.5)
  p.x+=70
  tick(45)
  assert(first.stoppedAt&&!s.tankFlow.voice)
  p.x-=110
  tick()
  assert.equal(played('jet').length,2)
  assert(Math.abs(played('jet')[1].offset-wave.time)<1e-6)
  tick(180)
  assert(wave.time>drain&&wave.time<drain+flight&&s.tankFlow.voice)
  tick(25)
  assert(!s.tankFlow.voice&&!wave.activeTanks.size)
  assert.equal(s.cascades.groups.get('pole').count,1)
  assert.equal(s.cascades.groups.size,1)
  assert(cross(880,0,9))
  tick(130)
  assert.equal(heard('tankPipeDrop').length,1)
  assert(Math.abs(heard('tankSurge')[0].weight-Math.sqrt(.33))<1e-6)
  assert.equal(played('tankShell').length,1)
})

for(const reduced of [false,true])test('Two legs in one sweep count one fold and one collapse, reduced='+reduced,t=>{
  const {s,place,cross,p,played,tick,heard,wave}=listen(t,reduced)
  const o=place()
  assert(cross(440,1.61,0,6.87))
  assert(o.hit&&o.leg&&o.fall)
  tick(42)
  assert.equal(played('snap').length,1)
  assert.equal(played('hit').length,1)
  assert.equal(played('tankLeg').length,1)
  assert.equal(played('tankLegDrop').length,0)
  tick(5)
  const [x,y,z]=legEnd(o.leg,legTime)
  located(heard('tankLegDrop')[0],p,o.x+x,o.y+y,o.z+z)
  assert.equal(played('tankLegDrop').length,1)
  assert(!heard('tankDeckDrop').length)
  tick(80)
  const [deck]=heard('tankDeckDrop'),[cap]=heard('tankCapDrop')
  assert(deck.time>=impact&&deck.time<impact+1/60)
  assert(cap.time>=impact+capDuration&&cap.time<impact+capDuration+1/60)
  assert.equal(heard('tankSurge')[0].time,deck.time)
  assert.equal(heard('tankSurge')[0].weight,reduced?.76:1)
  assert.equal(played('tankDeckDrop').length,1)
  assert.equal(played('tankCapDrop').length,1)
  assert.equal(heard('tankStaveDrop').length,24)
  assert(played('tankStaveDrop').length>=2&&played('tankStaveDrop').length<=3)
  assert.equal(s.cascades.groups.get('pole').count,1)
  assert.equal(s.cascades.groups.get('collapse').count,1)
  assert.equal(s.cascades.groups.size,2)
  assert(!wave.activeTanks.size)
})

test('Pressure splits the valve, folds one support and then cuts off the jet on collapse',t=>{
  const {s,place,pass,played,tick,heard,events}=listen(t)
  const o=place()
  pass(1.099)
  pass(6,26)
  assert(!events.length)
  pass(1.1)
  tick(35,1)
  pass(2.749)
  assert.equal(played('vent').length,1)
  assert(!o.broken&&!o.hit)
  pass(2.75)
  tick(45,1)
  pass(5.499)
  assert.equal(played('fold').length,1)
  assert.equal(played('jet').length,1)
  assert(s.tankFlow.voice&&!o.hit)
  pass(5.5)
  assert(!s.tankFlow.voice&&played('jet')[0].stoppedAt)
  pass(6)
  tick(130)
  assert(o.hit&&o.fall.water<1&&o.fall.water>.33)
  assert.equal(played('blast').length,1)
  assert.equal(played('surge').length,1)
  assert.equal(heard('tankSurge')[0].weight,Math.sqrt(o.fall.water))
  assert.equal(s.cascades.groups.get('collapse').count,1)
})

test('Only reachable restart pulses cause collapse. Eight towers share existing voice and cascade budgets',t=>{
  const {s,place,restart,tick,heard,played,tile,wave}=listen(t)
  const o=place()
  restart(109.99,3)
  tick(18)
  restart(110,.48)
  tick(18)
  assert(!o.hit&&!played('blast').length)
  place(8)
  restart(110,23)
  for(let n=0;n<15&&!heard('waterTower').length;n++)tick()
  assert(tile.objects.every(o=>o.hit))
  assert.equal(heard('waterTower').length,8)
  assert.equal(s.wave.pole.cooldown,.14)
  assert.equal(s.wave.collapse.cooldown,.24)
  const g=s.cascades.groups.get('collapse')
  assert.equal(g.count,8)
  assert.equal(s.cascades.voices.length,9)
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(d=>d<=i/60).length)
  }
  assert.equal(played('blast').length,5)
  tick(146)
  assert.equal(played('tankDeckDrop').length,1)
  assert.equal(played('tankCapDrop').length,1)
  assert.equal(played('surge').length,2)
  assert.equal(heard('tankStaveDrop').length,192)
  assert(played('tankStaveDrop').length<=3)
  assert(!wave.activeTanks.size)
  assert.equal(g.count,8)
  assert.equal(s.cascades.groups.size,1)
})

test('A collapsing tower cannot silence another jet. Mute, reset and era changes clear pending sounds',t=>{
  const {s,world,wave,p,place,cross,tick,played,plays,flush}=listen(t)
  const a=place()
  assert(cross(110,pipeX))
  tick(25)
  const b=place()
  assert(damageWaterTower(world,b,'tank',0,1,false))
  tick(15)
  assert.equal(played('jet').length,1)
  assert.equal(s.tankFlow.voice.owner,a)
  s.onPressureBreak('tankSurge',3,2)
  s.onPressureBreak('tankCapDrop',4,1)
  s.toggle()
  const n=plays.length
  tick(30)
  assert(!s.tankFlow.voice&&!s.tankLandings.best&&!s.cascades.groups.size)
  assert.equal(plays.length,n)
  s.toggle()
  tick()
  assert(s.tankFlow.voice)
  p.age=0
  tick()
  assert(!s.tankFlow.voice&&!wave.activeTanks.size)
  p.age=1
  place()
  assert(cross(880,0,11.5))
  flush()
  assert.equal(played('tankRoof').length,1)
  wave.reset(1)
  tick(120)
  assert(!wave.activeTanks.size&&!played('tankDeckDrop').length)
})
