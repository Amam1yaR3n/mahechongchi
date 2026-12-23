import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {animalListener} from './animal-listener.js'
import {directKmh,landLiftMach} from '../src/impact-speed.js'
import {drawRhino} from '../src/rhino-model.js'
import {startle} from '../src/wildlife.js'
import {fixture} from '../docs/audio/woolly-rhino/scene.js'

const listen=t=>animalListener(t,'woollyRhino',fixture)

function frontHoof(o){
  const feet=[]
  drawRhino({put(type,x,y,z){
    if(type==='rhinoFoot')feet.push(new Vector3(x,y,z).applyMatrix4(this.transform))
  }},o,true)
  return feet[o.alert.side===1?2:0]
}

test('All eight rhino pairs differ, start promptly, and have clean tails',t=>{
  const {s,hit,warning}=listen(t)
  s.onPressureBreak('woollyRhinoSlide',4,0)
  const land=s.wave.woollyRhinoLand
  const seen=[]
  for(const bank of [s.contacts.get('woollyRhino'),s.contacts.get('rhinoHorn'),
    s.contacts.get('rhinoStampDrop'),hit.clips,warning.clips,s.wave.woollyRhino.clips,
    land.clips,land.peakClips]){
    assert.equal(bank.length,2)
    for(const clip of bank){
      const a=clip.getChannelData(0)
      assert.equal(a[0],0)
      assert.equal(a.at(-1),0)
      assert(a.slice(0,800).some(v=>Math.abs(v)>.03))
      assert(a.every(v=>Math.abs(v)<.66))
      for(const other of seen)assert.notDeepEqual(a,other)
      seen.push(a)
    }
  }
})

test('Only an actual horn contact adds the hard attack to a stop or a single launch',t=>{
  const {s,hit,plays,events,flush,reset}=listen(t)
  for(const fast of [false,true]){
    for(const [phase,air,x,horn] of [[1.6,0,0,true],[1.6,0,1,false],[4,0,0,false],
      [4,3.6,0,true],[4,3.6,.45,false]]){
      const {place,cross}=reset()
      const o=place(),kmh=directKmh(o)-(fast?0:1)
      o.phase=phase
      assert(cross(o,kmh,true,o.h+1))
      assert(!events.length&&!plays.length)
      assert.equal(cross(o,kmh,true,air,x),fast)
      flush()
      assert.equal(plays.length,horn?2:1)
      assert((fast?hit.clips:s.contacts.get('woollyRhino')).includes(plays[0].buffer))
      if(horn)assert(s.contacts.get('rhinoHorn').includes(plays[1].buffer))
      if(fast){
        assert.equal(events.length,1)
        assert.equal(events[0].bank,horn?'rhinoHorn':'woollyRhinoHit')
        assert.equal(s.cascades.groups.get('woollyRhino').count,1)
      }else{
        assert(o.alert&&!o.flight)
        assert(!events.length&&!s.cascades.groups.size)
      }
    }
  }
})

test('Stop, warning and stamp use distinct voices. The stamping hoof is the spatial origin',t=>{
  const {s,warning,events,plays,reset}=listen(t)
  for(const reduced of [false,true])for(const direct of [false,true]){
    const {start,cross,place,p,tick,world}=reset(reduced)
    const o=place()
    if(direct){
      assert(!cross(o,directKmh(o)-1))
      assert(!events.length)
      assert(s.contacts.get('woollyRhino').includes(plays[0].buffer))
    }else{
      start(1.099)
      tick(1)
      assert(!o.alert&&!events.length)
      start(1.1)
      tick(1)
      assert(warning.clips.includes(plays[0].buffer))
      assert.equal(events[0].kind,'woollyRhinoAlert')
      start(landLiftMach(o)-.001)
    }
    for(let i=0;i<19;i++)tick(direct?0:1)
    assert(frontHoof(o).y>o.y+.0001)
    assert(!o.alert.stamped)
    p.yaw=Math.PI/3
    tick()
    const foot=frontHoof(o),e=events.at(-1)
    assert(Math.abs(foot.y-world.height(foot.x,foot.z))<1e-6)
    assert.equal(e.kind,'rhinoStampDrop')
    assert.equal(e.o,o)
    assert(Math.abs(e.d-foot.distanceTo(p))<1e-6)
    assert(Math.abs(e.side-((foot.x-p.x)*Math.cos(p.yaw)+(foot.z-p.z)*Math.sin(p.yaw)))<1e-6)
    assert(s.contacts.get('rhinoStampDrop').includes(plays.at(-1).buffer))
    for(let i=0;i<70;i++)tick()
    assert.equal(plays.length,2)
    assert.equal(events.length,direct?1:2)
    assert(!s.cascades.groups.size&&!o.alert)
  }
})

test('A walking foreleg finishes its swing before the stamp can sound',t=>{
  const {events,reset}=listen(t)
  const {place,wave,tick}=reset()
  const o=place()
  o.walk=.48
  o.stride=.16
  startle(wave,o,1,false)
  tick(0,.34)
  assert(frontHoof(o).y>o.y+.05)
  assert(!events.length)
  o.stride=.39
  tick()
  assert.equal(events[0].kind,'rhinoStampDrop')
  tick(0,.39)
  assert.equal(events.length,1)
})

test('A lift before the foot returns cancels both the warning and the pending stamp',t=>{
  const {s,events,plays,reset}=listen(t)
  for(const direct of [false,true]){
    const {start,cross,place,tick}=reset()
    const o=place()
    start(1.1)
    tick(1)
    const warning=plays[0]
    s.onPressureBreak('woollyRhino',12,3,1,'woollyRhino',{...o})
    tick()
    assert.equal(warning.stoppedAt,undefined)
    for(let i=0;i<8;i++)tick()
    if(direct)cross(o,directKmh(o))
    else start(landLiftMach(o))
    tick(direct?0:1)
    assert(o.flight&&!o.alert)
    assert(warning.stoppedAt<=s.ctx.currentTime+.036)
    for(let i=0;i<100;i++)tick()
    assert(!events.some(e=>e.kind==='rhinoStampDrop'))
  }
})

test('Actual horizontal travel determines the landing take, sharing one landing group',t=>{
  const {s,events,plays,reset}=listen(t)
  for(const reduced of [false,true]){
    const {place,start,p,tick}=reset(reduced)
    const o=place()
    start(landLiftMach(o))
    tick(1)
    assert(o.flight&&!o.flight.direct)
    p.yaw=Math.PI
    while(o.flight&&!o.flight.landed)tick()
    const at={x:o.x,z:o.z}
    assert.equal(events.length,2)
    assert.equal(events[1].kind,reduced?'woollyRhinoLand':'woollyRhinoSlide')
    assert(Math.abs(events[1].side-(p.x-o.x))<1e-6)
    assert.equal(s.wave.woollyRhinoLand.clips.includes(plays.at(-1).buffer),reduced)
    assert(!plays[0].stoppedAt)
    for(let i=0;i<72;i++)tick()
    assert.equal(Math.hypot(o.x-at.x,o.z-at.z)<.4,reduced)
    assert.equal(s.cascades.groups.get('woollyRhinoLand').count,1)
    assert.equal(events.length,2)
  }
})

test('Restart uses the current ear at wave arrival, and does not replay in flight',t=>{
  const {events,reset}=listen(t)
  const {place,restart,p,tick}=reset()
  const o=place()
  restart(35)
  for(let i=0;i<16;i++)tick()
  assert(!events.length)
  restart(15)
  tick()
  assert(!o.flight&&!events.length)
  p.yaw=Math.PI
  p.x+=2
  for(let i=0;i<12;i++)tick()
  assert.equal(events.length,1)
  assert.equal(events[0].kind,'woollyRhino')
  assert.equal(events[0].side,17)
  assert(o.flight.nx<0)
  for(let i=0;i<110;i++)tick()
  assert.equal(events.length,2)
  assert.equal(events[1].kind,'woollyRhinoSlide')
})

test('Dense lift and a mix of long and short landings each use five voices, plus reset and mute',t=>{
  const {s,hit,events,plays,reset,flush}=listen(t)
  const {place,start,tick}=reset()
  place(8)
  start(10,0,11)
  for(let i=0;i<130;i++)tick(i?0:1)
  assert.equal(events.filter(e=>e.kind==='woollyRhino').length,8)
  assert.equal(events.filter(e=>e.kind==='woollyRhinoSlide').length,7)
  assert.equal(events.filter(e=>e.kind==='woollyRhinoLand').length,1)
  assert.equal(plays.length,10)
  assert.equal(hit.cooldown,.16)
  assert.equal(s.wave.woollyRhino.cooldown,.19)
  assert.equal(s.wave.woollyRhinoLand.cooldown,.23)
  assert.equal(s.cascades.voices.length,9)
  for(const key of ['woollyRhino','woollyRhinoLand']){
    assert.equal(s.cascades.groups.get(key).count,8)
    assert.equal(s.cascades.groups.get(key).next,3)
  }
  s.stopImpacts()
  s.ctx.currentTime=3
  s.onPressureBreak('woollyRhinoHit',2,0,1,'rhinoHorn')
  for(let i=1;i<8;i++)s.onPressureBreak('woollyRhino',18,i)
  const g=s.cascades.groups.get('woollyRhino')
  assert.equal(g.count,8)
  assert.equal(g.clips,hit.clips)
  for(const dt of [0,.04,.061,.113,.167,.209]){
    s.ctx.currentTime=3+dt
    flush()
    assert.equal(g.next,[.06,.112,.166].filter(delay=>delay<=dt).length)
  }
  s.ctx.currentTime=3.211
  s.onPressureBreak('woollyRhino',10,1)
  assert.equal(g.count,1)
  s.onPressureBreak('woollyRhinoAlert',3,2)
  s.onPressureBreak('rhinoStampDrop',4,1)
  s.toggle()
  const n=plays.length
  flush()
  assert(!s.cascades.groups.size&&!s.groundDrops.best)
  assert.equal(plays.length,n)
})
