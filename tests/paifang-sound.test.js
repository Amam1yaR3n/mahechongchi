import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture,stops} from '../docs/audio/paifang/scene.js'
import {gateDistance} from "../src/paifang.js"
import {hall,left,right,plaque,gateParts,drawPaifangEffects} from "../src/paifang-model.js"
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
  function pass(mach,u=4,height=0){
    scene.pass(mach,u,height)
    tick(1,1)
  }
  const heard=key=>events.filter(e=>e.kind===key)
  const played=key=>plays.filter(v=>s.gate[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
function located(e,p,x,y,z){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-6)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
}

test('Paifang contacts, displacements and landings have clean, distinct recordings',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.gate).length,20)
  for(const clips of Object.values(s.gate)){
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
  assert.equal(seen.length,52)
})

test('Each gate surface stops with its own pair. Passages and tips leave silence',t=>{
  const {place,cross,plays,events,s,tick,played}=listen(t)
  const o=place()
  for(const u of [-5.78,0,5.78])for(const side of [-1,1])assert(cross(54,u,0,side))
  assert(cross(660,9.18,4.21)&&cross(660,0,10.5))
  assert(!plays.length)
  for(const [key,...args] of stops){
    assert(!cross(...args))
    tick(20)
    assert(!cross(...args))
    assert.equal(played(key).length,1,key)
    tick(14)
    assert(!cross(...args))
    assert.equal(played(key).length,2,key)
    assert.notEqual(played(key)[0].buffer,played(key)[1].buffer)
    tick(34)
  }
  assert(!events.length&&!o.stripped&&!s.cascades.groups.size)
  assert(!cross(100,8.24))
  place()
  tick(5)
  assert(!cross(100,8.24))
  assert.equal(played('gateFoot').length,3)
  tick(2)
  assert(!cross(100,8.24))
  assert.equal(played('gateFoot').length,4)
})

test('Both faces detach before the stop at the beam. A single step at 660 can break both',t=>{
  const {s,place,cross,tick,heard,played}=listen(t)
  for(const side of [1,-1]){
    const o=place()
    assert(!cross(135,0,5.26,side))
    tick(105)
    assert.equal(o.stripped,plaque)
    const n=side===1?1:2
    for(const k of ['unhook','gateTablet','gateHighBeam'])assert.equal(played(k).length,n,k)
    assert.equal(heard('gateTabletDrop').length,4*n)
    assert.equal(played('gateTabletDrop').length,2*n)
    assert(!heard('gateBeamDrop').length)
  }
  const o=place()
  assert(cross(660,0,5.26))
  tick(120)
  assert.deepEqual(o.bursts.map(a=>a.mask),[plaque,hall|left|right])
  assert.equal(heard('gateTabletDrop').length,12)
  assert.equal(played('unhook').length,3)
  assert.equal(played('collapse').length,1)
  assert.equal(s.cascades.groups.get('timber').count,2)
})

test('A fallen wing has its own clock and cannot fall again with the main posts',t=>{
  const {place,cross,tick,heard,played}=listen(t)
  const o=place()
  assert(cross(660,-8.24,1.6))
  tick(21)
  assert.equal(o.stripped,left)
  assert(cross(660,3.32))
  tick(120)
  assert.equal(heard('gateWing')[0].bank,'gateLowPost')
  assert.equal(heard('gateBreak')[0].bank,'gateFoot')
  assert.equal(played('wing').length,1)
  assert.equal(played('collapse').length,1)
  assert.equal(heard('gateFootDrop').length,8)
  assert.equal(heard('gateRoofDrop').length,3)
  const [a,b,c]=heard('gateRoofDrop')
  assert(a.time<1.06&&b.time>1.38&&c.time>1.54)
  assert.equal(heard('gateTabletDrop').length,4)
  assert.equal(heard('gateSettleDrop').length,3)
})

for(const reduced of [false,true])test('Every drop and rebound follows its rendered gate on either frontage, reduced='+reduced,t=>{
  const {place,cross,tick,p,events,wave,played}=listen(t,reduced)
  for(const front of [1,-1]){
    const o=place(1,front),start=events.length
    assert(cross(660,3.32,2))
    p.yaw=.73
    tick(105)
    const burst=o.bursts[0],drops=events.slice(start+1)
    assert.equal(burst.pieces.length,gateParts.length)
    assert.equal(drops.length,gateParts.length*2)
    assert(!wave.activeGates.size)
    for(const [j,a] of burst.pieces.entries())for(const bounce of [0,1]){
      const time=burst.start+a.delay+a.land+bounce*.262
      const matrices=[]
      drawPaifangEffects({opacity:1,put(k){
        if(k!=='sandShadow')matrices.push(this.transform.clone())
      }},o,time)
      const m=matrices[j]
      if(a.post)m.multiply(m.clone().makeTranslation(0,(a.p.y1-a.p.y0)/2,0))
      const [x,y,z]=m.elements.slice(12,15)
      const kind=a.tablet?'gateTabletDrop':a.post?'gatePostDrop':a.roof?
        (bounce?'gateSettleDrop':'gateRoofDrop'):a.p.type==='gateFoot'?'gateFootDrop':'gateBeamDrop'
      const n=drops.findIndex(e=>e.kind===kind&&e.time>=time-1e-8&&e.time-time<1/60+1e-8&&
        Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
      assert(n>=0,a.p.type+' '+bounce)
      located(drops.splice(n,1)[0],p,x,y,z)
    }
    assert(!drops.length)
    for(const k of ['gateFootDrop','gatePostDrop','gateBeamDrop','gateTabletDrop','gateRoofDrop'])
      assert(played(k).length>0,k)
  }
})

test('Wakes select a tablet, one nearest wing, then the remaining frame without replaying fittings',t=>{
  const {place,pass,tick,heard,played,events}=listen(t)
  const o=place()
  pass(1.099)
  pass(4,4,19)
  assert(!events.length)
  pass(1.1)
  pass(2.199)
  tick(110)
  assert.equal(o.stripped,plaque)
  pass(2.2)
  pass(3.739,-4)
  tick(110)
  assert.equal(o.stripped,plaque|right)
  assert(heard('gateGust')[0].side>0)
  pass(3.74)
  pass(4)
  tick(110)
  assert(o.hit)
  assert.equal(heard('gateTabletDrop').length,4)
  assert.equal(heard('gateRoofDrop').length,3)
  for(const k of ['peel','gust','blast'])assert.equal(played(k).length,1)
  assert.equal(played('gateTablet').length,0)
  const next=place()
  pass(2.2,-4)
  tick(105)
  assert.equal(next.stripped,plaque|left)
  assert(heard('gateGust')[1].side<0)
  assert.equal(played('gateTablet').length,1)
  assert.equal(played('peel').length,1)
})

test('A restart reaches only remaining plinths. Eight simultaneous gates use the shared timber limit',t=>{
  const {place,p,s,cross,tick,heard,played,restart,wave,tile}=listen(t)
  const o=place()
  assert(cross(360,8.24))
  tick(110)
  Object.assign(p,{x:o.x+8.24,z:o.z})
  const next=gateDistance(o,p)
  assert(next>4)
  restart(110,next-.02,8.24)
  tick(18)
  restart(109.999,next+.02,8.24)
  tick(18)
  assert(!o.hit)
  restart(110,next+.02,8.24)
  tick(120)
  assert(o.hit&&played('blast').length===1)
  assert.equal(heard('gateRoofDrop').length,3)
  const n=played('gateRoofDrop').length
  place(8)
  restart(110,30)
  for(let i=0;i<16&&heard('paifang').length===1;i++)tick()
  assert.equal(heard('paifang').length,9)
  assert.equal(s.wave.timber.cooldown,.18)
  assert.equal(s.cascades.voices.length,9)
  const g=s.cascades.groups.get('timber')
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(x=>x<=i/60).length)
  }
  assert.equal(g.count,8)
  assert.equal(played('blast').length,6)
  assert(tile.objects.every(o=>o.hit))
  tick(120)
  assert.equal(heard('gateRoofDrop').length,27)
  assert.equal(heard('gateTabletDrop').length,36)
  assert.equal(played('gateRoofDrop').length-n,2)
  assert.equal(g.count,8)
  assert.deepEqual([...s.cascades.groups.keys()],['timber'])
  assert(!wave.activeGates.size)
})

test('Muted, distant, previous-era and reset gates cannot replay delayed roof and tablet sounds',t=>{
  const {place,cross,plays,wave,played,tick,s,p}=listen(t)
  place()
  assert(cross(660,3.32))
  p.x+=145
  tick(123)
  p.x-=145
  tick(42)
  assert(!played('gateRoofDrop').length&&!played('gateTabletDrop').length)
  place()
  assert(cross(660,3.32))
  tick(3)
  s.toggle()
  const n=plays.length
  tick(120)
  assert(!s.gateBeams.best&&!s.gateTablets.best&&!s.gateRoofs.best&&!s.cascades.groups.size)
  assert.equal(plays.length,n)
  s.toggle()
  place()
  assert(cross(660,3.32))
  p.age=1
  tick()
  assert(!wave.activeGates.size)
  p.age=2
  place()
  assert(cross(660,3.32))
  wave.reset(2)
  tick(120)
  assert(!wave.activeGates.size&&!played('gateTabletDrop').length&&!played('gateRoofDrop').length)
})
