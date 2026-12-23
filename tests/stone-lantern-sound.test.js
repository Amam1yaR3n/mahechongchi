import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pace} from '../src/rules.js'
import {gameAtMach} from './game-at-mach.js'
import {fixture,stops} from '../docs/audio/stone-lantern/scene.js'
import {lanternDistance} from "../src/stone-lantern.js"
import {lid,chamber,base,all,lanternParts,drawLanternEffects} from "../src/lantern-model.js"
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
  function pass(mach,u=5,height=0){
    scene.pass(mach,u,height)
    tick(1,1)
  }
  const heard=key=>events.filter(e=>e.kind===key)
  const played=key=>plays.filter(v=>s.lantern[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
function located(e,p,x,y,z){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-6)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
}

test('Stone lantern contacts, displacements and landings have clean, distinct recordings',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.lantern).length,20)
  for(const clips of Object.values(s.lantern)){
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
  assert.equal(seen.length,54)
})

test('Raised tips clear the runner. Six contact surfaces rotate takes after the existing cooldown',t=>{
  const {place,cross,tick,played,plays,s}=listen(t)
  const o=place()
  assert(cross(135,1.2)&&cross(360,0,2.61))
  assert(!plays.length)
  for(const [key,...args] of stops){
    if(key==='lanternLotus')assert(cross(135,.97)&&o.lit)
    if(key==='lanternStep')assert(cross(220,.795)&&!o.lit)
    tick(75)
    assert(!cross(...args))
    tick(22)
    assert(!cross(...args))
    assert.equal(played(key).length,1,key)
    tick(12)
    assert(!cross(...args))
    assert.equal(played(key).length,2,key)
    assert.notEqual(played(key)[0].buffer,played(key)[1].buffer)
  }
  assert.equal(s.contacts.get('lanternPane'),s.lantern.lanternFrame)
  place()
  tick(5)
  assert(!cross(134,.97))
  assert.equal(played('lanternCrown').length,3) // two stops and a lift accent
  tick(2)
  assert(!cross(134,.97))
  assert.equal(played('lanternCrown').length,4)
})

test('A low swipe leaves the lamp lit, a high graze strikes the finial, and neither makes a fire sound',t=>{
  const {place,cross,heard,played,tick,s}=listen(t)
  const o=place()
  assert(cross(135,.97)&&o.lit&&o.stripped===lid)
  tick(85)
  const high=place()
  assert(cross(135,0,2.23)&&high.lit&&high.stripped===lid)
  tick(85)
  assert.deepEqual(heard('lanternLift').map(e=>e.bank),['lanternCrown','lanternBud'])
  assert(!played('snuff').length&&!played('puff').length&&!heard('lanternFrameDrop').length)
  assert.equal(played('lanternBudDrop').length,4)
  assert.equal(played('lanternCrownDrop').length,4)
  assert.deepEqual([...s.cascades.groups.keys()],['gravel'])
})

test('Stopping at the next course preserves prior clocks and snuffs the lantern exactly once',t=>{
  const {place,cross,tick,heard,played,s}=listen(t)
  const o=place()
  assert(!cross(135)&&o.lit)
  tick(18)
  assert(!cross(220)&&!o.lit)
  tick(18)
  assert(cross(360)&&o.hit)
  tick(115)
  assert.deepEqual(o.bursts.map(e=>e.mask),[lid,chamber,base])
  assert.equal(played('lift').length,1)
  assert.equal(played('shear').length,1)
  assert.equal(played('breakUp').length,1)
  assert.equal(played('snuff').length,1)
  assert.equal(heard('lanternSnuff')[0].time,o.bursts[1].start)
  assert(heard('lanternCrownDrop')[0].time<.74)
  assert(heard('lanternFrameDrop')[0].time>.83)
  assert(heard('lanternStepDrop')[0].time>.81)
  assert.equal(heard('lanternBreak')[0].weight,.8)
  assert.equal(s.cascades.groups.get('rock').count,1)
})

test('In one movement a cage swipe counts as gravel, a whole lantern as one rock',t=>{
  const {place,cross,heard,played,s,tick}=listen(t)
  let o=place()
  assert(cross(220,.795)&&o.stripped===(lid|chamber)&&!o.hit)
  tick(90)
  assert.equal(heard('lanternShear')[0].bank,'lanternLotus')
  assert.equal(s.cascades.groups.get('gravel').count,1)
  assert(!heard('lanternStepDrop').length&&!played('lift').length)
  o=place()
  assert(cross(360,0,.4)&&o.stripped===all)
  tick(90)
  assert.equal(heard('lanternBreak')[0].bank,'lanternStem')
  assert.equal(played('snuff').length,2)
  assert.equal(played('breakUp').length,1)
  assert.equal(played('shear').length,1)
  assert.equal(s.cascades.groups.get('rock').count,1)
  assert(!s.cascades.groups.get('rock').next)
})

for(const reduced of [false,true])test('Visible stone, frame and finial trajectories match all twelve sounds across curbs, reduced='+reduced,t=>{
  const {place,p,cross,tick,wave,events,played}=listen(t,reduced)
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const o=place(1,sx,sz),start=events.length
    assert(cross(360,0,0,sz))
    p.yaw=.57
    tick(95)
    assert(!wave.activeLanterns.size)
    const drops=events.slice(start).filter(e=>e.kind.endsWith('Drop'))
    assert.equal(drops.length,12)
    assert.equal(o.bursts.flatMap(e=>e.pieces).length,lanternParts.length-1)
    assert(!drops.some(e=>e.kind==='lanternPaneDrop'))
    for(const burst of o.bursts)for(const a of burst.pieces)for(const i of [0,1]){
      const when=burst.start+a.land+i*a.bounce
      let xyz
      drawLanternEffects({opacity:1,put(k){
        if(k===a.p.type)xyz=this.transform.elements.slice(12,15)
      }},o,when)
      const kind=i&&a.p.type==='lanternFrame'?'lanternSettleDrop':a.p.type+'Drop'
      const n=drops.findIndex(e=>e.kind===kind&&e.time>=when-1e-8&&e.time-when<1/60+1e-8)
      assert(n>=0,kind)
      located(drops.splice(n,1)[0],p,...xyz)
    }
    assert(!drops.length)
  }
  for(const k of ['Step','Stem','Lotus','Frame','Crown','Bud'])
    assert(played('lantern'+k+'Drop').length>=4,k)
})

test('A cold wick cannot sputter twice or count as stone, even when a later wake removes the lid',t=>{
  const {place,pass,tick,s,heard,played,events,wave,cross}=listen(t)
  const o=place()
  pass(1.099)
  pass(4,5,11)
  assert(!events.length)
  pass(1.1)
  pass(1.649)
  tick(80)
  assert(!o.lit&&!o.stripped&&!wave.activeLanterns.size)
  assert.equal(heard('lanternPuff').length,1)
  assert.equal(played('puff').length,1)
  assert(!s.cascades.groups.size)
  pass(1.65)
  pass(2.749)
  tick(85)
  assert.equal(o.stripped,lid)
  assert.equal(played('gust').length,1)
  pass(2.75)
  pass(3)
  tick(85)
  assert.equal(heard('lanternPuff').length,1)
  assert.equal(played('blast').length,1)
  assert.equal(heard('lanternCrownDrop').length,2)
  assert.equal(heard('lanternBudDrop').length,2)
  assert.equal(heard('stoneLantern')[0].weight,.92)
  const fresh=place()
  pass(1.65,-5)
  tick(85)
  assert(!fresh.lit&&fresh.stripped===lid)
  assert(heard('lanternPuff')[1].side>0)
  assert.equal(played('puff').length,2)
  assert.equal(played('gust').length,2)
  assert(cross(360))
  tick(90)
  assert(!heard('lanternSnuff').length)
})

test('A direct lid swipe followed by a wake can extinguish the lamp without a second lid',t=>{
  const {place,pass,tick,cross,played,heard,s}=listen(t)
  const o=place()
  assert(cross(135,.97)&&o.lit)
  tick(4)
  pass(1.65)
  tick(90)
  assert(!o.lit&&!o.hit)
  assert.equal(played('puff').length,1)
  assert.equal(played('gust').length,0)
  assert.equal(heard('lanternCrownDrop').length,2)
  assert.equal(s.cascades.groups.get('gravel').count,1)
})

test('Eight lid gusts share the gravel timing and only one ember sound',t=>{
  const {place,tick,played,s,heard,p,wave}=listen(t)
  const o=place()
  const tile=o.tile
  for(let i=1;i<8;i++)tile.objects.push({...o,x:o.x+i*1.9})
  const game=gameAtMach(1.65)
  Object.assign(p,{game,v:pace(game,2).v,x:o.x+6.65,z:o.z+8,yaw:0})
  tick(1,1)
  tick(100)
  assert.equal(heard('lanternPuff').length,8)
  assert.equal(played('puff').length,1)
  assert.equal(played('gust').length,5)
  assert.equal(s.cascades.groups.get('gravel').count,8)
  assert.equal(s.cascades.groups.get('gravel').next,3)
  assert(!wave.activeLanterns.size)
})

test('Restart measures remaining stone. Eight full lanterns share the rock budget and landing voices',t=>{
  const {place,cross,tick,played,heard,p,s,tile,restart,wave}=listen(t)
  const o=place()
  Object.assign(p,{x:o.x,y:1.65,z:o.z+1.85})
  const first=lanternDistance(o,p)
  assert(cross(135,.97))
  tick(90)
  restart(110,first+.01,1.65)
  tick(18)
  const next=lanternDistance(o,p)
  assert(next>first+.3)
  restart(109.999,next+.01,1.65)
  tick(18)
  assert(o.lit&&!o.hit)
  restart(110,next+.01,1.65)
  tick(95)
  assert(o.hit)
  assert.equal(played('blast').length,1)
  assert.equal(heard('lanternCrownDrop').length,2)
  const n=played('lanternBudDrop').length
  place(8)
  restart(110,22)
  for(let i=0;i<16&&heard('stoneLantern').length===1;i++)tick()
  assert.equal(heard('stoneLantern').length,9)
  assert.equal(s.wave.rock.cooldown,.14)
  assert.equal(s.cascades.voices.length,9)
  const g=s.cascades.groups.get('rock')
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(x=>x<=i/60).length)
  }
  assert.equal(g.count,8)
  assert.equal(played('blast').length,6)
  assert(tile.objects.every(o=>o.hit))
  tick(100)
  assert.equal(heard('lanternBudDrop').length,18)
  assert.equal(played('lanternBudDrop').length-n,2)
  assert.equal(played('puff').length,2)
  assert.equal(g.count,8)
  assert(!wave.activeLanterns.size)
})

test('Distant, muted, reset and previous-era lanterns leave no queued voices',t=>{
  const {place,cross,tick,plays,played,wave,s,p}=listen(t)
  place()
  assert(cross(360))
  p.x+=145
  tick(72)
  p.x-=145
  tick(70)
  assert(!played('lanternStepDrop').length&&!played('lanternBudDrop').length)
  place()
  assert(cross(360))
  tick(5)
  assert(s.lanternEmbers.voice)
  s.toggle()
  const n=plays.length
  tick(100)
  assert(!s.lanternEmbers.voice&&!s.lanternBody.best&&!s.lanternTips.best&&!s.cascades.groups.size)
  assert.equal(plays.length,n)
  s.toggle()
  place()
  assert(cross(360))
  p.age=1
  tick()
  assert(!wave.activeLanterns.size)
  p.age=2
  place()
  assert(cross(360))
  wave.reset(2)
  tick(100)
  assert(!wave.activeLanterns.size&&!played('lanternFrameDrop').length)
})
