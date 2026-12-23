import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture,stops} from '../docs/audio/coal-pile/scene.js'
import {pileDistance} from "../src/coal-pile.js"
import {left,right,crown,pileParts} from "../src/coal-pile-model.js"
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
  function pass(mach,height=0,u=0){
    scene.pass(mach,height,u)
    tick(1,1)
  }
  const heard=key=>events.filter(e=>e.kind===key)
  const played=key=>plays.filter(v=>s.pile[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
function located(e,p,x,y,z){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-6)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
}

test('Coal pile contacts, displacements and landings have clean, distinct recordings',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.pile).length,21)
  for(const clips of Object.values(s.pile)){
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
  assert.equal(seen.length,57)
})

test('Six materials follow first contact, silent gaps and the same-object delay',t=>{
  const {s,place,cross,played,plays,tick,events}=listen(t)
  const o=place(1,1)
  assert(cross(50,0,2.4))
  assert(cross(50,-.45,1.64,1,2.14))
  assert(!plays.length)
  for(const [key,...args] of stops){
    assert(!cross(...args))
    tick(18)
    assert(!cross(...args))
    assert.equal(played(key).length,1)
    tick(18)
    assert(!cross(...args))
    assert.equal(played(key).length,2)
    assert.notEqual(played(key)[0].buffer,played(key)[1].buffer)
    tick(36)
  }
  assert(!o.stripped&&!o.hit&&!events.length&&!s.cascades.groups.size)
})

test('Skimming a single slope leaves its opposite and spade alone. The crown can be cleared separately',t=>{
  const {s,place,cross,played,heard,tick}=listen(t)
  const o=place()
  assert(cross(55,1.78,0,1,3.4))
  tick(90)
  assert.equal(o.stripped,left)
  assert.equal(played('scatter').length,1)
  assert.equal(played('pileLoose').length,1)
  assert.equal(heard('pileSkipDrop').length,15)
  assert.equal(heard('pileRake').length,0)
  assert(cross(55,1.78,0,1,3.4))
  assert(cross(55,1.5,0,0,2.42))
  tick(90)
  assert.equal(o.stripped,left|right)
  assert.equal(played('pileSpade').length,1)
  assert.equal(played('rake').length,1)
  assert.equal(played('pileSpadeDrop').length,1)
  assert.equal(played('pileSpadeSettleDrop').length,1)
  assert(cross(110,-.45,1.64))
  tick(90)
  assert.equal(o.stripped,left|right|crown)
  assert.equal(played('slide').length,1)
  assert.equal(played('pileCrest').length,1)
  assert.equal(heard('pileSkipDrop').length,38)
  assert.equal(s.cascades.groups.size,1)
  assert(cross(220,-.45))
  tick(100)
  assert.equal(heard('pileBreak')[0].weight,.76)
  assert.equal(played('breakUp').length,1)
  assert.equal(heard('pileRake').length,1)
  assert.equal(heard('pileSkipDrop').length,74)
  assert.equal(s.cascades.groups.get('rock').count,1)
})

test('One sweep through the shoulder and bank preserves the material of each hit when the louder one wins',t=>{
  const {s,place,cross,tick,played,heard}=listen(t)
  const o=place(1,1)
  assert(cross(220,0)&&o.hit)
  tick()
  assert.equal(heard('pileScatter')[0].bank,'pileLoose')
  assert.equal(heard('pileBreak')[0].bank,'pileBoard')
  assert.equal(played('breakUp').length,1)
  assert.equal(played('pileBoard').length,1)
  assert(!played('scatter').length)
  tick(2)
  assert.equal(played('scatter').length,1)
  assert.equal(played('pileLoose').length,1)
  assert.equal(played('pileBoard').length,1)
  assert.equal(s.cascades.groups.get('gravel').count,1)
  assert.equal(s.cascades.groups.get('rock').count,1)
})

for(const reduced of [false,true])test('A second hit cannot restart the shovel or duplicate coal. All landings follow their own burst, reduced='+reduced,t=>{
  const {s,place,cross,tick,played,heard,p,events,wave}=listen(t,reduced)
  const o=place(1,reduced?1:-1)
  assert(cross(55,1.5,0,0,2.42))
  const before={...p}
  tick(12)
  assert.equal(played('rake').length,1)
  assert.equal(played('pileSpadeDrop').length,0)
  assert(cross(220,-.5,.93))
  tick(105)
  assert(!wave.activePiles.size)
  assert.equal(played('pileCore').length,1)
  assert.equal(played('pileSpadeDrop').length,1)
  assert.equal(played('pileSpadeSettleDrop').length,1)
  assert.equal(heard('pileRake').length,1)
  assert.equal(heard('pileBoardDrop').length,24)
  assert.equal(heard('pileCapDrop').length,24)
  assert.equal(heard('pileSmallDrop').length,14)
  assert.equal(heard('pileChipDrop').length,reduced?0:60)
  assert.equal(heard('pileChunkDrop').length,reduced?60:0)
  assert.equal(heard('pileSkipDrop').length,74)
  assert.equal(s.cascades.groups.size,2)
  const parts=o.bursts.flatMap(b=>b.flight.map(a=>a.p))
  assert.equal(parts.length,pileParts.length)
  assert.equal(new Set(parts).size,99)
  const left=events.filter(e=>e.kind.endsWith('Drop'))
  for(const b of o.bursts)for(const a of b.flight)for(let j=0;j<2;j++){
    const time=b.start+a.delay+a.land+j*a.bounce
    const d=a.land+j*.39*a.bounce,z=a.p.z+d*a.vz
    const X=o.x+(a.p.x+d*a.vx)*o.front,Z=o.z+z*o.front
    const Y=o.y-.031*Math.min(1,Math.max(0,(z-2.42)/.1))
    const listener=time<=o.bursts[1].start?before:p
    const i=left.findIndex(e=>e.time>=time-1e-8&&e.time<time+1/60+1e-8&&Math.abs(e.d-Math.hypot(X-listener.x,Y-listener.y,Z-listener.z))<1e-6)
    assert(i>=0,a.p.kind+' at '+time)
    located(left.splice(i,1)[0],listener,X,Y,Z)
  }
  assert(!left.length)
})

test('The wake can only remove one shoulder and distinguishes the crest and the bank',t=>{
  const {s,place,pass,cross,played,events,tick,heard}=listen(t)
  const o=place(1,1)
  pass(1.099)
  pass(4,13)
  assert(!events.length)
  pass(1.1,0,-.34)
  tick(28)
  pass(1.319,0,.34)
  assert.equal(o.stripped,left)
  assert.equal(played('strip').length,1)
  assert(!played('rake').length)
  pass(1.32)
  tick(48)
  pass(1.759)
  assert.equal(o.stripped,left|crown)
  assert.equal(played('shear').length,1)
  assert(!played('blast').length)
  pass(1.76)
  pass(3)
  tick(100)
  assert(o.hit&&cross(55,0))
  assert.equal(played('blast').length,1)
  assert.equal(played('rake').length,1)
  assert.equal(heard('pileSkipDrop').length,74)
  assert(!played('scatter').length&&!played('breakUp').length)
  assert.equal(s.cascades.groups.get('rock').count,1)
})

test('A restart must reach the remaining pile. Eight full banks share the original rock limits',t=>{
  const {s,place,p,cross,restart,tick,heard,played,tile,wave}=listen(t)
  const o=place()
  Object.assign(p,{x:o.x-.6*o.front,z:o.z+3*o.front})
  const first=pileDistance(o,p)
  assert(cross(55,1.78,0,1,3.4))
  restart(110,first+.03,true)
  tick(20)
  assert(!o.hit)
  const next=pileDistance(o,p)
  restart(109.999,next+.08,true)
  tick(20)
  assert(!o.hit)
  restart(110,next+.08,true)
  tick(115)
  assert(o.hit&&played('blast').length===1)
  const n=played('pileChipDrop').length
  place(8)
  restart(110,23)
  for(let i=0;i<15&&heard('coalPile').length===1;i++)tick()
  const g=s.cascades.groups.get('rock')
  assert.equal(s.wave.rock.cooldown,.14)
  assert.equal(s.cascades.voices.length,9)
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(d=>d<=i/60).length)
  }
  assert(tile.objects.every(o=>o.hit))
  assert.equal(g.count,8)
  assert.equal(played('blast').length,6)
  tick(115)
  assert.equal(heard('pileSkipDrop').length,9*74)
  assert.equal(heard('pileBoardDrop').length,9*24)
  assert.equal(heard('pileSpadeDrop').length,9)
  assert.equal(played('pileSpadeDrop').length,2)
  assert(played('pileChipDrop').length-n<=5)
  assert.equal(g.count,8)
  assert(!wave.activePiles.size)
})

test('Distant landings, mute, reset and era changes never replay earlier debris',t=>{
  const {s,place,p,cross,tick,plays,played,wave}=listen(t)
  place()
  assert(!cross(140,0))
  assert.equal(played('pileBoard').length,1)
  p.x+=155
  tick(100)
  assert(!played('pileSmallDrop').length&&!played('pileSkipDrop').length)
  p.x-=155
  tick(40)
  assert(!wave.activePiles.size&&!played('pileSkipDrop').length)
  place()
  assert(cross(220,-.45))
  s.onPressureBreak('pileSpadeDrop',1,1)
  s.toggle()
  const n=plays.length
  tick(116)
  assert(!s.pileSpades.best&&!s.pileFrame.best&&!s.cascades.groups.size)
  assert.equal(plays.length,n)
  s.toggle()
  place()
  assert(cross(220,-.45))
  p.age=0
  tick()
  assert(!wave.activePiles.size)
  p.age=1
  place()
  assert(cross(220,-1.46))
  tick(2)
  wave.reset(1)
  tick(110)
  assert(!wave.activePiles.size&&!played('pileSpadeDrop').length)
})
