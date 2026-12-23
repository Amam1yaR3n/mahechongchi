import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './audio-context.js'
import {fixture} from '../docs/audio/icicle/scene.js'
import {shedIce} from '../src/icicle.js'
import {breakPeak} from '../src/glacier.js'

function listen(t,reduced=false,inland=false){
  const {sound:s,plays}=setup(t),scene=fixture(s,reduced,inland)
  const {wave,p,world,start}=scene,events=[],hear=s.onPressureBreak
  s.onPressureBreak=(...args)=>{
    const [kind,d,side,weight,bank]=args
    events.push({kind,d,side,weight,bank,time:s.ctx.currentTime})
    hear(...args)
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
    start(mach,-9,4,height)
    tick(1,1)
  }
  const heard=kind=>events.filter(e=>e.kind===kind)
  const played=key=>plays.filter(v=>s.icicles[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}

function located(e,p,[,x,y,z]){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-5)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-5)
}

test('Each icicle take starts promptly, ends cleanly and differs from all other takes',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.icicles).length,18)
  for(const clips of Object.values(s.icicles)){
    assert(clips.length===2||clips.length===3)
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
  assert.equal(seen.length,47)
})

test('Openings stay quiet. Stops use the struck part and the shared obstacle cooldown',t=>{
  const {place,cross,s,tick,events,played,plays,pass}=listen(t)
  const o=place()
  assert(cross(80,-6,-1.45,12,0))
  assert(cross(80,0,4,0,-5))
  pass(1.099)
  pass(1.65,14)
  assert(!plays.length)
  assert(!cross(109,3.79,4,0,-5,2))
  assert(!cross(109,2.27,4,0,-5))
  assert.equal(played('icicleShort').length,1)
  assert(!played('icicleLong').length)
  tick(34)
  assert(!cross(109,2.27,4,0,-5))
  assert.equal(played('icicleLong').length,1)
  tick(34)
  assert(!cross(439,0,4,0,-4,5.12))
  assert.equal(played('iceLedge').length,1)
  assert(!events.length&&!s.cascades.groups.size&&o.parts.length===18)
})

test('A thin shaft breaks once, meets the actual floor, then leaves an open lane',t=>{
  for(const inland of [false,true]){
    const {place,cross,tick,flush,heard,played,events,plays,wave}=listen(t,false,inland)
    const o=place()
    assert(cross(110,1.39,4,0,-4,1.6))
    flush()
    const b=wave.blocks.find(b=>b.life>0&&b.type==='icicle')
    assert(b.w<.75)
    assert.equal(o.parts.length,17)
    assert.equal(plays.length,1)
    assert.equal(played('shortHit').length,1)
    tick(6)
    assert(b.life>0&&!heard('iceDrop').length)
    tick(70)
    const key=inland?'icicleShortSnowDrop':'icicleShortIceDrop'
    assert.equal(heard('iceDrop')[0].bank,key)
    assert.equal(played(key).length,1)
    assert(cross(80,1.39,4,0,-4,1.6))
    tick(60)
    assert.equal(events.length,2)
  }
})

test('Grazing winds detach only long tips, then the rest of the row separates in order',t=>{
  const {s,place,pass,tick,p,heard,played}=listen(t)
  const o=place(),long=o.parts[8]
  pass(1.1)
  assert.equal(heard('icicleLong').length,2)
  located(heard('icicleLong')[0],p,long)
  pass(1.649)
  tick(72)
  assert.equal(played('longWind').length,2)
  assert.equal(heard('iceDrop').length,2)
  assert(!o.hit)
  pass(1.65)
  assert(o.hit)
  tick(80)
  assert.equal(heard('iceLedge').length,1)
  assert.equal(heard('icicleSplit').length,15)
  assert.equal(heard('iceLedgeFree').length,1)
  assert(heard('icicleSplit').every(e=>e.time>heard('iceLedge')[0].time&&e.time<heard('iceLedgeFree')[0].time))
  assert.equal(played('iceLedgeIceDrop').length,1)
  assert.equal(s.cascades.groups.get('iceLedge').count,1)
  assert.equal(s.cascades.groups.get('icicle').count,2)
})

test('One collapse leaves room for both the first shaft landing and the heavy lip',t=>{
  for(const inland of [true,false])for(const reduced of [false,true]){
    const {s,place,cross,tick,flush,heard,played}=listen(t,reduced,inland)
    place()
    assert(cross(440,0,4,0,-4,5.12))
    flush()
    tick(11)
    assert(!heard('iceLedgeFree').length)
    tick()
    assert.equal(played('free').length,1)
    tick(90)
    const suffix=inland?'SnowDrop':'IceDrop'
    assert.equal(heard('iceDrop').length,18)
    assert.equal(played('icicleLong'+suffix).length+played('icicleShort'+suffix).length,1)
    assert.equal(played('iceLedge'+suffix).length,1)
    assert.equal(played('lipHit').length,1)
    assert.equal(s.groundDrops.spacing,.115)
    assert.equal(s.groundDrops.recovery,.42)
    assert.equal(s.groundDrops.voices.length,2)
    assert.equal(s.cascades.groups.size,1)
    assert.equal(s.cascades.groups.get('iceLedge').count,1)
  }
})

test('Breaking the last tooth drops the lip immediately without a duplicate rupture',t=>{
  const {s,wave,place,p,start,tick,heard,played}=listen(t)
  const o=place()
  o.parts.splice(2)
  const last=o.parts[1]
  start(1.1)
  assert(shedIce(wave,o,1,0,false,last,p,s.onPressureBreak,'direct'))
  assert(!shedIce(wave,o,1,0,false,last,p,s.onPressureBreak,'direct'))
  assert(o.hit&&heard('iceLedgeFree').length===1)
  tick(90)
  assert.equal(played('free').length,1)
  assert.equal(heard('iceDrop').length,2)
  assert(!heard('icicleSplit').length&&!s.cascades.groups.has('iceLedge'))
})

test('Removing the supporting cliff by stages, contact or restart releases the lip only once',t=>{
  for(const mode of ['cap','contact','restart']){
    const {world,wave,tile,p,s,place,start,cross,tick,heard,played}=listen(t)
    const o=place(true),lip=o.parts[0]
    start(110,0,-14)
    if(mode==='contact')assert(cross(1200,0,-14,0,12,3))
    else if(mode==='restart'){
      wave.pushOff(world,p,p,12,1)
      p.x+=5
      p.yaw=Math.PI
    }else{
      const advance=stage=>breakPeak(wave,world,tile.peaks[0],stage,p,0,-1,1,false,null,s.onPressureBreak)
      advance(1)
      assert(!o.hit&&!heard('icicleSupport').length)
      advance(2)
      advance(3)
    }
    tick(90)
    assert(o.hit)
    assert.equal(heard('icicleSupport').length,1)
    if(mode==='restart')located(heard('icicleSupport')[0],p,lip)
    assert.equal(played('support').length,1)
    assert(!heard('iceLedge').length&&!heard('iceLedgeHit').length)
    assert.equal(played('free').length,1)
  }
})

test('Restart uses the advancing front and the current listener for individual and row releases',t=>{
  const {p,place,restart,tick,events,heard,played}=listen(t)
  const o=place(),tip=o.parts[3]
  restart(12,109.99)
  tick(24)
  assert(!events.length)
  restart(1.3)
  p.x-=2
  p.yaw=-Math.PI/2
  tick(45)
  assert.equal(heard('icicleLong').length,1)
  located(heard('icicleLong')[0],p,tip)
  assert(!o.hit&&o.parts.length===17)
  restart()
  tick(90)
  assert(o.hit)
  assert(played('shortWind').length>0)
  assert.equal(played('lipWind').length,1)
  assert.equal(played('iceLedgeIceDrop').length,1)
  assert.equal(heard('iceDrop').length,18)
})

test('Nine direct breaks share one foreground pair and the existing three cascade layers',t=>{
  const {s,place,cross,flush,tick,played,plays}=listen(t)
  const o=place()
  assert(cross(250,-6,0,12,0,2.8))
  flush()
  const g=s.cascades.groups.get('icicle')
  assert.equal(o.parts.length,9)
  assert.equal(g.count,9)
  assert.equal(s.wave.icicleHit.cooldown,.12)
  assert.equal(s.wave.icicle.cooldown,.2)
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(d=>d<=i/60).length)
  }
  assert.equal(played('shortHit').length+played('longHit').length,5)
  assert.equal(s.cascades.voices.length,9)
  tick(60)
  s.onPressureBreak('icicleShort',3,1)
  s.onPressureBreak('icicleLongHit',2,-1)
  assert.equal(g.count,2)
  s.onPressureBreak('iceDrop',3,1,.8,'iceLedgeIceDrop')
  s.toggle()
  const n=plays.length
  flush()
  assert(!s.groundDrops.best&&!s.cascades.groups.size)
  assert(!s.wave.icicle.count&&!s.wave.icicleHit.count)
  assert.equal(plays.length,n)
})
