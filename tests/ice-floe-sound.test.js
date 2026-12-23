import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/ice-floe/scene.js'
import {floeShapes} from '../src/floe-model.js'
import {splitFloe} from '../src/ice-floe.js'

function listen(t,reduced=false){
  const {sound:s,plays}=setup(t),scene=fixture(s,reduced)
  const {wave,p,world,start}=scene,events=[],hear=s.onPressureBreak
  s.onPressureBreak=(...args)=>{
    const [kind,d,side,weight,bank]=args
    events.push({kind,d,side,weight,bank,time:s.ctx.currentTime})
    hear(...args)
  }
  function flush(){for(const v of s.breakVoices)v.flush()}
  function tick(n=1,moved=0,dt=1/60){
    for(let i=0;i<n;i++){
      s.ctx.currentTime+=dt
      wave.update(world,p,dt,moved,reduced,s.onPressureBreak)
      flush()
    }
  }
  function pass(mach,height=0){
    start(mach,-10,7,height)
    tick(1,1)
  }
  const heard=key=>events.filter(e=>(e.bank??e.kind)===key)
  const played=key=>plays.filter(v=>s.floe[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}

function located(e,p,{x,y,z}){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-5)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-5)
}

test('All floe actions have independent takes, clean edges, headroom and prompt attacks',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.floe).length,13)
  for(const clips of Object.values(s.floe))for(const clip of clips){
    const x=clip.getChannelData(0)
    assert.equal(x[0],0)
    assert.equal(x.at(-1),0)
    assert(x.slice(0,800).some(v=>Math.abs(v)>.03))
    assert(x.every(v=>Math.abs(v)<.66))
    for(const other of seen)assert.notDeepEqual(x,other)
    seen.push(x)
  }
  assert.equal(seen.length,43)
})

test('Pond and snow shelf use moving faces and paired steps. Open gaps retain the surrounding ice',t=>{
  const {s,p,place,start,foot,motion,tick,plays,cross}=listen(t)
  const o=place()
  for(const [u,v,key] of [[-3.45,-.08,'pond'],[-5.7,0,'deck'],[2.7,2,'deck']]){
    start(.04,u,v)
    tick(24)
    const bank=s.stepsFor(foot(),3)
    assert.equal(bank.clips,s.floe[key])
    const prev=[]
    for(let i=0;i<14;i++){
      const side=i%2
      s.ctx.currentTime+=.2
      s.update(p,motion,true,foot(),side)
      const clip=plays.at(-1).buffer
      assert.equal(bank.clips.indexOf(clip)%2,side)
      assert.notEqual(clip,prev[side])
      prev[side]=clip
    }
    p.air=.15
    assert.equal(foot(),'sea')
    p.air=0
    p.wall={}
    assert.equal(foot(),'sea')
    p.wall=null
    p.y+=.25
    assert.equal(foot(),'sea')
  }
  assert(cross(165))
  assert.equal(o.parts.length,2)
  start(.04,-3.45,-.08)
  assert.equal(s.stepsFor(foot(),3),s.iceSteps)
  start(.04,2.7,2)
  assert.equal(foot(),'floeDeck')
})

test('Landing on the melt pond plays one landing pair and suppresses a same-frame step',t=>{
  const {s,p,world,motion,place,start,settle,foot,plays}=listen(t)
  place()
  start(.04,-3.45,-.08,3.5)
  p.fall=15
  settle(world.height(p.x,p.z),.3)
  assert.equal(plays.length,2)
  assert(s.landings.includes(plays[0].buffer))
  assert(s.floe.pond.includes(plays[1].buffer))
  s.update(p,motion,true,foot(),0)
  assert.equal(plays.length,2)
})

test('Compression needs actual load. Waiting on a bobbing bank never retriggers it',t=>{
  for(const reduced of [false,true]){
    const {s,p,place,start,tick,heard,played,events}=listen(t,reduced)
    const o=place()
    start(.05,-4,.4,2)
    tick(120)
    assert(!events.length)
    start(.05,-4,.4)
    p.running=false
    tick(1)
    assert(!events.length)
    tick(180)
    assert(o.loaded&&o.dip<0)
    assert.equal(played('flex').length,1)
    start(.05,-11,0)
    tick(140)
    assert(!o.loaded)
    assert.equal(heard('floeUnload').length,1)
    assert.equal(played('unload').length,1)
    assert.equal(events.length,2)
    assert(!s.cascades.groups.size)
  }
})

test('A 165 km/h step depresses one bank, rebounds once and skids from the actual first corner',t=>{
  for(const reduced of [false,true]){
    const {s,p,place,wave,cross,events,heard,played,tick,flush,plays}=listen(t,reduced)
    const o=place()
    assert(cross(164.99))
    assert(cross(700,-3,4))
    assert(!events.length)
    assert(cross(165))
    flush()
    assert.equal(o.parts.length,2)
    assert.equal(plays.length,1)
    assert.equal(played('piece').length,1)
    assert(cross(440))
    assert.equal(events.length,1)
    const b=wave.bodies.find(b=>b.o===o)
    p.x+=1
    p.yaw=1.74
    tick(12)
    assert(!heard('floeRebound').length)
    tick()
    assert.equal(played('rebound').length,1)
    located(heard('floeRebound')[0],p,floeShapes[b.name].pivot.clone().applyMatrix4(b.pose))
    for(let i=0;i<60&&!b.landing;i++)tick()
    assert(b.landing)
    const corner=floeShapes[b.name].base.map(v=>v.clone().applyMatrix4(b.pose)).sort((a,b)=>a.y-b.y)[0]
    located(heard('floeDrop')[0],p,corner)
    assert.equal(played('touch').length,1)
    tick(27)
    assert(!heard('floeFinish').length)
    tick()
    assert.equal(played('finish').length,1)
    tick(75)
    assert.equal(heard('floeRebound').length,1)
    assert.equal(heard('floeFinish').length,1)
    assert.equal(heard('floeShardDrop').length,7)
    assert.equal(heard('floeCoreDrop').length,1)
    assert.equal(s.cascades.groups.get('floe').count,1)
  }
})

test('Single-bank speed follows the swept path. Whole fracture counts once despite three landings',t=>{
  const {place,cross,tick,flush,heard,played,s}=listen(t)
  const o=place()
  assert(cross(439.99,3))
  flush()
  assert.equal(o.parts.length,1)
  tick(130)
  assert.equal(heard('floePieceHit').length,2)
  assert.equal(played('piece').length,2)
  const next=place()
  assert(cross(440,3))
  assert(next.hit)
  assert(cross(440))
  flush()
  assert.equal(played('whole').length,1)
  tick(135)
  assert.equal(heard('floeHit').length,1)
  assert.equal(heard('floeDrop').length,5)
  assert.equal(heard('floeFinish').length,5)
  assert.equal(heard('floeCoreDrop').length,5)
  assert.equal(heard('floeShardDrop').length,31)
  assert.equal(s.cascades.groups.get('floe').count,1)
  assert.equal(s.cascades.groups.size,1)
  assert.equal(s.groundDrops.voices.length,2)
  assert.equal(s.groundDrops.spacing,.115)
  assert.equal(s.groundDrops.recovery,.42)
  assert(played('core').length+played('flake').length<8)
})

test('A wave peels one bank, then takes the remainder without a foot rebound',t=>{
  const {s,p,place,pass,tick,events,heard,played,wave}=listen(t)
  const o=place()
  pass(1.099)
  pass(1.98,4)
  assert(!events.length)
  pass(1.1)
  assert.equal(played('peel').length,1)
  located(heard('floePiece')[0],p,wave.bodies.find(b=>b.o===o).origin)
  pass(1.979)
  assert.equal(o.parts.length,2)
  tick(110)
  assert.equal(heard('floeDrop').length,1)
  assert.equal(played('core').length,1)
  pass(1.98)
  pass(1.98)
  tick(130)
  assert.equal(played('burst').length,1)
  assert.equal(heard('floeDrop').length,3)
  assert.equal(heard('floeFinish').length,3)
  assert(!heard('floeRebound').length)
  assert.equal(s.cascades.groups.size,1)
})

test('Restart follows the moving listener and closes with the last bank, without a spurious unload',t=>{
  const {p,s,place,start,tick,restart,foot,heard,played}=listen(t)
  const o=place(),pond=o.parts[0]
  start(1,-3.45,-.08)
  tick(20)
  assert(o.loaded)
  restart(14,109.99)
  tick(20)
  assert.equal(o.parts.length,3)
  restart(1.3)
  tick()
  assert(p.air>0&&foot()==='sea')
  assert.equal(o.parts.length,2)
  located(heard('floePiece')[0],p,pond.centre)
  tick(110)
  assert(!heard('floeUnload').length)
  restart()
  p.x+=4
  p.yaw=-Math.PI/2
  const rest=o.parts.slice()
  tick(18)
  assert(o.hit)
  const last=heard('floe')[0]
  assert.equal(heard('floePiece').length,2)
  assert(rest.some(a=>Math.abs(last.d-a.centre.distanceTo(p))<1e-5))
  assert.equal(s.cascades.groups.get('floe').count,2)
  tick(120)
  assert.equal(played('burst').length,1)
  assert.equal(heard('floeDrop').length,3)
  assert(!heard('floeRebound').length)
})

test('A full restart counts the three physical releases and all follow-up motion stays outside the cascade',t=>{
  const {place,restart,tick,s,heard}=listen(t)
  place()
  restart()
  tick(120)
  assert.equal(heard('floePiece').length,2)
  assert.equal(heard('floe').length,1)
  assert.equal(heard('floeFinish').length,3)
  const g=s.cascades.groups.get('floe')
  assert.equal(g.count,3)
  assert.equal(g.next,1)
})

test('Dense direct and wave releases share the 3/5/8 tiers and mute clears pending motion',t=>{
  const {place,world,wave,start,p,s,flush,tick,plays}=listen(t)
  start(.7,-6,0)
  for(let i=0;i<8;i++){
    const o=place()
    assert(splitFloe(wave,o,1,0,false,o.parts[0],!!(i%2),p,s.onPressureBreak))
  }
  flush()
  assert.equal(s.wave.floeHit.cooldown,.12)
  assert.equal(s.wave.floe.cooldown,.2)
  const g=s.cascades.groups.get('floe')
  assert.equal(g.count,8)
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(d=>d<=i/60).length)
  }
  assert.equal(s.cascades.voices.length,9)
  assert.equal(plays.length,7)
  tick(110)
  assert.equal(g.count,8)
  s.onPressureBreak('floePieceHit',2,0)
  assert.equal(g.count,1)
  s.onPressureBreak('floeFinish',3,1)
  s.onPressureBreak('iceDrop',3,1,.8,'floeDrop')
  s.toggle()
  const n=plays.length
  flush()
  assert(!s.cascades.groups.size&&!s.groundDrops.best)
  assert(!s.wave.floeHit.count&&!s.wave.floeFinish.count)
  assert.equal(plays.length,n)
  world.refresh(p,4)
  assert(!wave.bodies.some(b=>b.o))
})
