import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Euler,Vector3} from 'three'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/ice-camp/scene.js'
import {campGeometry} from '../src/camp-model.js'

function listen(t,reduced=false){
  const {sound:s,plays}=setup(t),scene=fixture(s,reduced)
  const {wave,p,world,start}=scene,events=[],hear=s.onPressureBreak
  s.onPressureBreak=(kind,d,side,weight,bank,o)=>{
    events.push({kind,d,side,weight,bank,o})
    hear(kind,d,side,weight,bank,o)
  }
  function flush(){for(const v of s.breakVoices)v.flush()}
  function tick(n=1,moved=0){
    for(let i=0;i<n;i++){
      s.ctx.currentTime+=1/60
      wave.update(world,p,1/60,moved,reduced,s.onPressureBreak)
      flush()
    }
  }
  function pass(mach,height=0){
    start(mach,-4,17,height)
    tick(1,1)
  }
  const heard=kind=>events.filter(e=>e.kind===kind)
  const played=key=>plays.filter(v=>s.camp[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
function located(e,p,{x,y,z}){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-5)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-5)
}

test('All 14 camp actions have independent clean takes with immediate attacks',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.camp).length,14)
  for(const [key,clips] of Object.entries(s.camp)){
    assert.equal(clips.length,['tear','peel','hit','collapse'].includes(key)||key.endsWith('Drop')?3:2)
    for(const clip of clips){
      const x=clip.getChannelData(0)
      assert.equal(x[0],0)
      assert.equal(x.at(-1),0)
      assert(x.slice(0,800).some(v=>Math.abs(v)>.03))
      assert(x.every(v=>Math.abs(v)<.66))
      for(const other of seen)assert.notDeepEqual(x,other)
      seen.push(x)
    }
  }
})

test('The open tunnel, high passes and the space left by a missing panel stay silent',t=>{
  const {s,place,cross,tick,flush,events,plays,played,p}=listen(t)
  const o=place()
  assert(cross(275,0,7,0,-14))
  assert(cross(275,0,-7,0,14))
  assert(cross(275,0,7,0,-14,5.6))
  assert(cross(60,5.22,5,0,-5,1.6))
  assert(!plays.length&&!events.length)
  assert(!cross(84,6,0,-6,0))
  assert.equal(played('campHide').length,1)
  tick(31)
  assert(!cross(84,6,0,-6,0))
  assert.equal(plays.length,1)
  tick(2)
  assert(!cross(84,6,0,-6,0))
  assert.equal(plays.length,2)
  assert.notEqual(plays[0].buffer,plays[1].buffer)
  assert(!s.cascades.groups.size)
  const before=o.parts.slice()
  assert(cross(85,6,0,-6,0))
  flush()
  assert.equal(played('tear').length,1)
  const [,x,y,z]=before.find(a=>!o.parts.includes(a))
  const ear={...p,x:p.x+6*o.s*Math.cos(o.yaw),z:p.z-6*o.s*Math.sin(o.yaw)}
  located(events[0],ear,{x,y,z})
  assert(cross(40,6,0,-6,0))
  assert.equal(events.length,1)
  assert.equal(plays.length,3)
  assert(!o.hit&&o.parts.length===12)
})

test('Poles, ridge and both bone ribs stop at 274. The contact layer at 275 shares a single collapse',t=>{
  const {s,place,cross,flush,events,plays,played,heard}=listen(t)
  for(const [x,y,key] of [[3.5,0,'campWood'],[0,3,'campWood'],[2.4,0,'campBone'],[-2.4,0,'campBone']]){
    s.stopImpacts()
    plays.length=events.length=0
    const o=place()
    assert(!cross(274,x,7,0,-7,y))
    assert.equal(played(key).length,1)
    assert(!events.length&&!s.cascades.groups.size)
    assert(cross(275,x,7,0,-7,y))
    flush()
    assert(o.hit)
    assert.equal(played(key).length,2)
    assert.equal(played('hit').length,1)
    assert.equal(played('campOut').length,1)
    assert.equal(heard('campHit')[0].bank,key)
    assert.equal(s.cascades.groups.get('iceCamp').count,1)
    assert.equal(s.cascades.groups.size,1)
    assert(cross(60,5.22,5,0,-5))
    assert.equal(events.length,2)
  }
  s.stopImpacts()
  plays.length=events.length=0
  place()
  assert(cross(275,6,0,-6,0))
  flush()
  assert.equal(played('tear').length,1)
  assert.equal(heard('campTear').length,0)
  assert.equal(s.cascades.groups.size,1)
})

test('The hearth follows a single 1.4 s gust. Extinguishing it stops only its own flame',t=>{
  const {s,place,cross,tick,pass,played,heard,events}=listen(t)
  const o=place()
  for(let i=0;i<3;i++)assert(cross(60,5.22,5,0,-5))
  assert.equal(played('campBrush').length,1)
  tick(82)
  pass(1.1)
  assert.equal(events.length,1)
  tick(2)
  pass(1.1)
  const voice=played('campGust')[0]
  assert(voice&&!s.cascades.groups.size)
  s.onPressureBreak('campOut',3,0,1,'campOut',{...o})
  assert.equal(voice.stoppedAt,undefined)
  tick(14)
  pass(1.98)
  assert(voice.stoppedAt<=s.ctx.currentTime+.036)
  assert.equal(played('campOut').length,2)
  assert.equal(heard('campGust').length,1)
  assert.equal(heard('iceCamp').length,1)
})

test('Passing pressure and direct tearing share one panel group. Only real windward detachments sound',t=>{
  const {s,place,p,cross,tick,pass,played,heard,events}=listen(t,true)
  const o=place()
  pass(1.099)
  pass(2,o.h+2)
  assert(!events.length)
  pass(1.1)
  located(heard('campGust')[0],p,o.fire)
  pass(1.319)
  assert.equal(events.length,1)
  const before=o.parts.slice()
  pass(1.32)
  const [,x,y,z]=before.find(a=>!o.parts.includes(a))
  located(heard('campPeel')[0],p,{x,y,z})
  pass(1.979)
  assert.equal(played('peel').length,1)
  assert(cross(200,-7,0,14,0))
  tick(4)
  assert.equal(s.cascades.groups.get('campHide').count,1+heard('campTear').length)
  assert(!o.hit)
  tick(78)
  pass(1.32)
  assert.equal(heard('campPeel').length,2)
  pass(1.98)
  assert(o.hit)
  assert.equal(played('campBillow').length,1)
  assert.equal(heard('iceCamp').length,1)
  assert.equal(heard('campOut').length,1)
  located(heard('campOut')[0],p,o.fire)
})

test('Two transverse tears play separately. A bare frame cannot play peeling or billowing hides',t=>{
  const {s,place,cross,tick,played,pass,heard}=listen(t)
  const o=place()
  assert(cross(200,-7,0,14,0))
  tick(4)
  assert.equal(played('tear').length,2)
  assert.notEqual(played('tear')[0].buffer,played('tear')[1].buffer)
  for(const z of [-2,2])assert(cross(200,-7,z,14,0))
  assert.equal(o.parts.length,7)
  assert.equal(heard('campTear').length,6)
  assert.equal(s.cascades.groups.get('campHide').count,6)
  pass(1.32)
  assert(!heard('campPeel').length)
  pass(1.98)
  assert.equal(played('collapse').length,1)
  assert.equal(played('campBillow').length,0)
  assert.equal(s.cascades.groups.get('iceCamp').count,1)
})

test('A descending panel sounds at its rotating edge, once. Lifetime expiry and recycled chips are quiet',t=>{
  for(const reduced of [false,true]){
    const {place,p,wave,cross,tick,played,heard}=listen(t,reduced)
    place()
    assert(cross(85,6,0,-6,0))
    const panel=wave.blocks.find(a=>a.life>0&&a.type==='campLoose')
    p.yaw=.75
    for(let i=0;i<102&&!heard('campHideDrop').length;i++)tick()
    assert(panel.vy<0&&panel.y>panel.floor)
    const pos=campGeometry.campLoose.attributes.position
    const rot=new Euler(panel.spin*.76,panel.yaw+panel.spin,panel.spin*.44,'YXZ')
    const points=Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i)
      .multiplyScalar(panel.w*Math.min(1,panel.life*5)).applyEuler(rot).add(panel))
    const foot=points.sort((a,b)=>a.y-b.y)[0]
    assert(foot.y<=panel.floor)
    foot.y=panel.floor
    located(heard('campHideDrop')[0],p,foot)
    tick(90)
    assert.equal(played('campHideDrop').length,1)
    assert.equal(heard('campHideDrop').length,1)
    place()
    cross(85,6,0,-6,0)
    const fresh=wave.blocks.find(a=>a.life>0&&a.type==='campLoose')
    fresh.life=.001
    tick()
    wave.blockIndex=wave.blocks.indexOf(fresh)
    const chip=wave.chip(0,0,0,0,-1,0,1,1,1,0,()=>.5,0,'box',true)
    assert.equal(chip,fresh)
    assert(!chip.campDrop)
    tick()
    assert.equal(heard('campHideDrop').length,1)
  }
})

test('Restart respects distance through the open door, remaining material and current listener pose',t=>{
  const {p,place,tick,restart,events,heard}=listen(t)
  const o=place()
  restart(true)
  tick(11)
  assert(!events.length)
  p.x+=4
  p.yaw=Math.PI
  tick(4)
  assert.equal(heard('campPeel').length,1)
  located(heard('campGust')[0],p,o.fire)
  assert(!o.hit&&o.parts.length===12)
  restart()
  tick()
  assert(!o.hit)
  p.z+=3
  p.yaw=-Math.PI/2
  tick(14)
  assert(o.hit)
  assert.equal(heard('iceCamp').length,1)
  located(heard('iceCamp')[0],p,o)
  located(heard('campOut')[0],p,o.fire)
})

test('Eight simultaneous collapses use five structural voices and one extinction. Drops do not multiply them',t=>{
  const {s,place,tick,start,flush,played,heard,plays}=listen(t)
  place(8)
  start(10,0,11)
  tick(1,1)
  assert.equal(heard('iceCamp').length,8)
  assert.equal(heard('campOut').length,8)
  assert.equal(played('campOut').length,1)
  assert(!played('campGust').length)
  assert.equal(s.wave.campHit.cooldown,.11)
  assert.equal(s.wave.campTear.cooldown,.11)
  assert.equal(s.wave.campPeel.cooldown,.18)
  assert.equal(s.wave.iceCamp.cooldown,.26)
  const g=s.cascades.groups.get('iceCamp')
  assert.equal(g.count,8)
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(d=>d<=i/60).length)
  }
  tick(102)
  assert.equal(played('collapse').length,5)
  assert.equal(heard('campWoodDrop').length,40)
  assert.equal(heard('campBoneDrop').length,16)
  assert(heard('campHideDrop').length>0)
  assert.equal(s.cascades.groups.size,1)
  assert.equal(s.cascades.voices.length,9)
  assert(['campWoodDrop','campBoneDrop','campHideDrop'].reduce((n,key)=>n+played(key).length,0)<10)
  s.onPressureBreak('iceCamp',3,2)
  assert.equal(g.count,1)
  s.onPressureBreak('campHideDrop',2,0)
  s.toggle()
  const n=plays.length
  flush()
  assert(!s.groundDrops.best&&!s.cascades.groups.size)
  assert(!s.campFlame.voice&&!s.campEmbers.voice)
  assert.equal(plays.length,n)
})
