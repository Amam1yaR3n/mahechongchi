import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {animalListener} from './animal-listener.js'
import {directKmh,landLiftMach} from '../src/impact-speed.js'
import {drawDeer} from '../src/deer-model.js'
import {startle} from '../src/wildlife.js'
import {fixture} from '../docs/audio/giant-deer/scene.js'

const listen=t=>animalListener(t,'giantDeer',fixture)

function forefeet(o){
  const feet=[]
  drawDeer({put(type,x,y,z){
    if(type==='deerHoof')feet.push(new Vector3(x,y,z).applyMatrix4(this.transform))
  }},o,true)
  return [feet[0],feet[2]]
}

function located(e,point,p){
  assert(Math.abs(e.d-point.distanceTo(p))<1e-6)
  assert(Math.abs(e.side-((point.x-p.x)*Math.cos(p.yaw)+(point.z-p.z)*Math.sin(p.yaw)))<1e-6)
}

test('All nine deer cues have two distinct, prompt, clean takes',t=>{
  const {s,hit,warning}=listen(t)
  s.onPressureBreak('giantDeer',10,1)
  s.onPressureBreak('giantDeerLand',10,1)
  const seen=[]
  for(const bank of [s.contacts.get('giantDeer'),s.contacts.get('deerRack'),s.contacts.get('deerTine'),
    s.contacts.get('deerHoofDrop'),s.contacts.get('deerPairDrop'),hit.clips,warning.clips,
    s.wave.giantDeer.clips,s.wave.giantDeerLand.clips]){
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

test('Empty forks and the space under the antlers stay silent. Palm and prong colour only one impact',t=>{
  const {s,hit,plays,events,flush,reset}=listen(t)
  for(const fast of [false,true]){
    const {place,cross}=reset()
    for(const [x,y] of [[2.3,0],[2.3,5.7],[0,4.6]]){
      const o=place()
      assert(cross(o,directKmh(o)-(fast?0:1),x,y))
      flush()
      assert(!o.hit&&!o.alert&&!plays.length&&!events.length)
    }
    for(const [x,y,accent] of [[1.85,3.8,'deerRack'],[1.85,5.7,'deerTine'],[0,3],[0,0]]){
      const {place,cross}=reset()
      const o=place()
      assert.equal(cross(o,directKmh(o)-(fast?0:1),x,y),fast)
      flush()
      assert.equal(plays.length,accent?2:1)
      assert((fast?hit.clips:s.contacts.get('giantDeer')).includes(plays[0].buffer))
      if(accent)assert(s.contacts.get(accent).includes(plays[1].buffer))
      if(fast){
        assert.equal(events.length,1)
        assert.equal(events[0].bank,accent??'giantDeerHit')
        assert.equal(s.cascades.groups.get('giantDeer').count,1)
      }else assert(o.alert&&!o.flight&&!events.length&&!s.cascades.groups.size)
    }
  }
})

test('Standing deer set both feet down once, at their midpoint, after a stop or passing pressure',t=>{
  const {s,warning,events,plays,reset}=listen(t)
  for(const reduced of [false,true])for(const direct of [false,true]){
    const {start,cross,place,p,tick}=reset(reduced)
    const o=place(1,5)
    if(direct){
      assert(!cross(o,directKmh(o)-1))
      assert(s.contacts.get('giantDeer').includes(plays[0].buffer))
    }else{
      start(1.099)
      tick(1)
      assert(!o.alert&&!events.length)
      start(1.1)
      tick(1)
      assert(warning.clips.includes(plays[0].buffer))
      assert.equal(events[0].kind,'giantDeerAlert')
      start(landLiftMach(o)-.001)
    }
    o.yaw=.8
    p.yaw=Math.PI/3
    while(o.alert.age<.62)tick(direct?0:1)
    assert(forefeet(o).every(f=>f.y>o.y))
    assert.equal(plays.length,1)
    tick(0,.04)
    const [a,b]=forefeet(o)
    assert.equal(events.at(-1).kind,'deerPairDrop')
    located(events.at(-1),a.lerp(b,.5),p)
    assert(s.contacts.get('deerPairDrop').includes(plays.at(-1).buffer))
    for(let i=0;i<64;i++)tick()
    assert.equal(plays.length,2)
    assert.equal(events.length,direct?1:2)
    assert(!s.cascades.groups.size&&!o.alert)
  }
})

test('Moving deer plant first the supporting foot and then the one still swinging',t=>{
  const {s,events,plays,reset}=listen(t)
  const {place,wave,p,tick}=reset()
  const o=place()
  o.walk=.7
  o.stride=.19
  startle(wave,o,1,false)
  tick(0,.65)
  const [raised,right]=forefeet(o)
  assert(raised.y>right.y+.08)
  located(events[0],right,p)
  tick(0,.16)
  assert.equal(events.length,1)
  o.stride=.51
  tick()
  located(events[1],forefeet(o)[0],p)
  tick(0,.38)
  assert.equal(events.length,2)
  assert.equal(plays.length,2)
  assert(plays.every(v=>s.contacts.get('deerHoofDrop').includes(v.buffer)))
  assert.notEqual(plays[0].buffer,plays[1].buffer)
})

test('Both launch paths cut short only this deer’s call and cancel any pending hoof drops',t=>{
  const {s,events,plays,reset}=listen(t)
  for(const direct of [false,true]){
    const {start,cross,place,tick,p}=reset()
    const o=place()
    start(1.1)
    tick(1)
    const warning=plays[0]
    s.onPressureBreak('giantDeer',12,3,1,'giantDeer',{...o})
    tick()
    assert.equal(warning.stoppedAt,undefined)
    for(let i=0;i<8;i++)tick()
    if(direct)cross(o,directKmh(o))
    else start(landLiftMach(o))
    tick(direct?0:1)
    assert(o.flight&&!o.alert)
    assert(warning.stoppedAt<=s.ctx.currentTime+.036)
    p.yaw=Math.PI
    for(let i=0;i<120&&events.at(-1).kind!=='giantDeerLand';i++)tick()
    assert.equal(events.at(-1).kind,'giantDeerLand')
    located(events.at(-1),new Vector3(o.x,o.y,o.z),p)
    for(let i=0;i<100;i++)tick()
    assert.equal(events.length,4)
    assert(!events.some(e=>e.kind.endsWith('Drop')))
  }
})

test('Relaunch reaches the deer only at the wavefront, then sounds once at the new landing position',t=>{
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
  assert.equal(events[0].kind,'giantDeer')
  assert.equal(events[0].side,17)
  assert(o.flight.nx<0)
  for(let i=0;i<110;i++)tick()
  assert.equal(events.length,2)
  assert.equal(events[1].kind,'giantDeerLand')
  assert(events[1].side>17)
})

test('Eight simultaneous launches and landings stay bounded. An antler strike shares the lift count',t=>{
  const {s,hit,events,plays,reset,flush}=listen(t)
  const {place,start,tick}=reset()
  place(8)
  start(10,0,11)
  for(let i=0;i<130;i++)tick(i?0:1)
  assert.equal(plays.length,10)
  assert.equal(hit.cooldown,.16)
  assert.equal(s.wave.giantDeer.cooldown,.19)
  assert.equal(s.wave.giantDeerLand.cooldown,.23)
  assert.equal(s.cascades.voices.length,9)
  for(const key of ['giantDeer','giantDeerLand']){
    assert.equal(events.filter(e=>e.kind===key).length,8)
    assert.equal(s.cascades.groups.get(key).count,8)
    assert.equal(s.cascades.groups.get(key).next,3)
  }
  s.stopImpacts()
  s.ctx.currentTime=3
  s.onPressureBreak('giantDeerHit',2,0,1,'deerRack',{type:'giantDeer'})
  for(let i=1;i<8;i++)s.onPressureBreak('giantDeer',18,i)
  const g=s.cascades.groups.get('giantDeer')
  assert.equal(g.count,8)
  assert.equal(g.clips,hit.clips)
  for(const dt of [0,.04,.061,.113,.167,.209]){
    s.ctx.currentTime=3+dt
    flush()
    assert.equal(g.next,[.06,.112,.166].filter(delay=>delay<=dt).length)
  }
  s.ctx.currentTime=3.211
  s.onPressureBreak('giantDeer',10,1)
  assert.equal(g.count,1)
  s.onPressureBreak('giantDeerAlert',3,2)
  s.onPressureBreak('deerPairDrop',4,1)
  s.toggle()
  const n=plays.length
  flush()
  assert(!s.cascades.groups.size&&!s.groundDrops.best)
  assert.equal(plays.length,n)
})
