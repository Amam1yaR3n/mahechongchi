import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture,stops,fruitStops} from '../docs/audio/market-stall/scene.js'
import {stallDistance} from "../src/market-stall.js"
import {canvas,trays,frame,stallParts,drawStallEffects} from "../src/market-model.js"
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
  const played=key=>plays.filter(v=>s.stall[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
function located(e,p,x,y,z){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-6)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
}

test('Market stall contacts, displacements and landings have clean, distinct recordings',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.stall).length,30)
  for(const clips of Object.values(s.stall)){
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
  assert.equal(seen.length,81)
})

test('The hem, fabric, lantern, cap, wood and trays stop once per contact and vary after cooldown',t=>{
  const {s,place,cross,tick,played,plays,events}=listen(t)
  const o=place()
  assert(cross(54,1.72)&&cross(180,0,3.84))
  assert(!plays.length)
  for(const [key,...args] of stops){
    assert(!cross(...args))
    tick(18)
    assert(!cross(...args))
    assert.equal(played(key).length,1,key)
    tick(16)
    assert(!cross(...args))
    assert.equal(played(key).length,2,key)
    assert.notEqual(played(key)[0].buffer,played(key)[1].buffer)
    tick(35)
  }
  assert(!o.stripped&&!events.length&&!s.cascades.groups.size)
})

test('On the ground a spill still blocks at the counter. On a jump the beam is next',t=>{
  const {place,cross,played,tick,heard}=listen(t)
  const o=place()
  assert(!cross(55,0,0,0))
  tick(130)
  assert.equal(o.stripped,2)
  assert.equal(played('stallTray').length,1)
  assert.equal(played('stallCounter').length,1)
  assert.equal(heard('stallPearDrop').length,13)
  assert(!heard('stallPersimmonDrop').length&&!heard('stallMelonDrop').length)
  const bare=place()
  assert(cross(85,1.74,1.24))
  tick(130)
  for(const [i,[key,v,...args]] of fruitStops.entries()){
    assert(!cross(v,...args))
    tick(40)
    assert(!cross(55,...args))
    tick(110)
    assert.equal(played(key).length,2)
    assert.equal(played('stallBrace').length,i+1)
    assert.equal(heard('stallRake').at(-1).bank,key)
    assert(played(key+'Drop').length&&played(key+'RollDrop').length)
    assert.equal(bare.stripped,[9,11,15][i])
  }
  assert.equal(played('rake').length,4)
  assert(!bare.hit)
})

test('A lateral sweep keeps the original three timber requests, even when the runner reverses',t=>{
  const {s,place,cross,wave,played,heard,tick}=listen(t)
  const o=place()
  assert(cross(95,1.365))
  assert.deepEqual(o.bursts.map(b=>b.mask),trays)
  tick(3)
  const g=s.cascades.groups.get('timber')
  assert.equal(g.count,3)
  assert.equal(g.next,0)
  tick()
  assert.equal(g.next,1)
  assert.equal(played('rake').length,3)
  assert(cross(95,1.365,0,-1))
  tick(150)
  assert.equal(heard('stallRake').length,3)
  assert.equal(heard('stallTrayDrop').length,6)
  assert.equal(heard('stallPersimmonDrop').length,13)
  assert.equal(heard('stallPearDrop').length,13)
  assert.equal(heard('stallMelonDrop').length,5)
  assert(!heard('stallBillow').length&&!wave.activeStalls.size)
  assert.deepEqual([...s.cascades.groups.keys()],['timber'])
  assert.equal(g.count,3)
})

for(const reduced of [true,false])test('Landing, bounce, rolling and canopy audio follow the visible pieces on both sides, reduced='+reduced,t=>{
  const {place,cross,p,events,tick,wave}=listen(t,reduced)
  for(const front of [1,-1]){
    const o=place(1,front),first=events.length
    assert(cross(180,-.81))
    p.yaw=.67
    tick(155)
    assert(!wave.activeStalls.size)
    const recent=events.slice(first)
    const burst=o.bursts[0]
    assert.equal(burst.flight.length,stallParts.filter(a=>a.group!==canvas).length)
    function positions(type,at){
      const pts=[]
      drawStallEffects({opacity:1,put(k){
        if(k===type)pts.push(this.transform.elements.slice(12,15))
      }},o,burst.start+at)
      return pts
    }
    for(const [type,key] of [['persimmon','stallPersimmon'],['marketPear','stallPear'],['marketMelon','stallMelon'],
      ['marketTray','stallTray'],['marketPost','stallPost'],['marketLamp','stallLamp']]){
      const pieces=burst.flight.filter(a=>a.p.type===type)
      const found=recent.filter(e=>e.kind===key+'Drop'||e.kind===key+'RollDrop')
      assert.equal(found.length,pieces.length*2)
      for(const [j,a] of pieces.entries())for(const bounce of [0,1]){
        const at=a.delay+a.land+bounce*a.bounce
        const [x,,z]=positions(type,at)[j]
        const y=o.y-.031*Math.min(1,Math.max(0,((z-o.z)*front-2.13)/.1))
        const e=found.find(e=>e.time>=burst.start+at&&e.time-burst.start-at<1/60&&
          Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
        assert(e,type+' '+j)
        located(e,p,x,y,z)
        assert.equal(e.kind,key+(a.fruit&&bounce?'RollDrop':'Drop'))
      }
    }
    for(const at of [Math.PI/6,7*Math.PI/18,1.98]){
      const e=recent.find(e=>e.kind===(at===1.98?'stallClothDrop':'stallBillow')&&
        e.time>=burst.start+at&&e.time-burst.start-at<1/60)
      located(e,p,...positions('marketSilk',at)[2])
    }
  }
})

test('A frame that collapses during earlier releases leaves both original clocks alone',t=>{
  const {s,place,cross,heard,tick,played}=listen(t)
  const o=place()
  assert(cross(55,1.31,0,1,2.78))
  tick(8)
  assert(cross(85,1.716,1.18))
  tick(10)
  assert(!cross(179.99,0))
  assert(cross(180,-.81))
  tick(145)
  assert.deepEqual(o.bursts.map(b=>b.mask),[1,8,22])
  assert.equal(heard('stallBreak').length,1)
  assert.equal(heard('stallPersimmonDrop').length,13)
  assert.equal(heard('stallBillow').length,2)
  assert.equal(heard('stallClothDrop').length,1)
  assert.equal(played('stallCapDrop').length,1)
  assert(played('stallLampDrop').length)
  assert.equal(s.cascades.groups.get('timber').count,1)
})

test('Wave height, tray selection and three thresholds preserve intact neighbours and empty gaps',t=>{
  const {place,pass,tick,heard,played}=listen(t)
  for(let i=0;i<3;i++){
    const o=place(),u=(i-1)*1.3
    pass(1.099,0,u)
    pass(3,12,u)
    assert(!o.stripped)
    pass(1.1,0,u)
    pass(1.319,0,-u)
    tick(100)
    assert.equal(o.stripped,trays[i])
    pass(1.32)
    pass(1.649)
    tick(130)
    assert.equal(o.stripped,trays[i]|canvas)
    pass(1.65)
    pass(4)
    tick(150)
    assert(o.hit)
    assert.equal(o.bursts[2].mask,frame|(7^trays[i]))
    assert.equal(heard('stallTrayDrop').length,(i+1)*6)
    for(const k of ['gust','peel','blast'])assert.equal(played(k).length,i+1)
  }
  assert.equal(heard('stallGust').length,3)
  assert.equal(heard('stallPeel').length,3)
  assert.equal(heard('stall').length,3)
})

test('Restart measures remaining pieces. Eight stalls share the same timber budget and bounded tails',t=>{
  const {place,p,s,cross,tick,heard,played,restart,wave,tile}=listen(t)
  const o=place()
  Object.assign(p,{x:o.x,z:o.z+1.7})
  const old=stallDistance(o,p)
  assert(!cross(55,0,0,0))
  restart(110,old+.01,true)
  tick(20)
  assert(!o.hit)
  const next=stallDistance(o,p)
  restart(109.999,next+.06,true)
  tick(20)
  assert(!o.hit)
  restart(110,next+.06,true)
  tick(150)
  assert(o.hit&&played('blast').length===1)
  const n=played('stallTrayDrop').length
  place(8)
  restart(110,23)
  for(let i=0;i<16&&heard('stall').length===1;i++)tick()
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
  tick(160)
  assert.equal(heard('stallTrayDrop').length,54)
  assert.equal(heard('stallLampDrop').length,36)
  assert(played('stallTrayDrop').length-n<=4)
  assert.equal(g.count,8)
  assert(!wave.activeStalls.size)
})

test('Distant, muted and reset releases never replay at the next stall',t=>{
  const {place,cross,plays,wave,played,tick,s,p}=listen(t)
  place()
  assert(cross(180,0))
  p.x+=145
  tick(155)
  assert(!played('billow').length&&!played('stallLampDrop').length)
  place()
  assert(cross(180,0))
  tick(3)
  s.toggle()
  const n=plays.length
  tick(160)
  assert(!s.stallWood.best&&!s.stallTrim.best&&!s.cascades.groups.size)
  assert.equal(plays.length,n)
  s.toggle()
  place()
  assert(cross(180,0))
  p.age=1
  tick()
  assert(!wave.activeStalls.size)
  p.age=2
  place()
  assert(cross(180,0))
  wave.reset(2)
  tick(150)
  assert(!wave.activeStalls.size&&!played('stallClothDrop').length)
})
