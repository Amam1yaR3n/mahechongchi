import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture,stops} from '../docs/audio/coal-wagon/scene.js'
import {coalLoad,coalPose,wagonPose,strikeWagon} from '../src/coal-wagon.js'
import {setup} from './audio-context.js'

function listen(t,reduced=false){
  const {sound:s,plays}=setup(t),scene=fixture(s,reduced)
  const {p,wave,world,start}=scene,events=[],hear=s.onPressureBreak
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
    start(mach,3,height)
    tick(1,1)
  }
  const heard=key=>events.filter(e=>e.kind===key)
  const played=key=>plays.filter(v=>s.wagon[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
function located(e,p,x,y,z){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-6)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
}

test('Hopper sounds have clean edges, independent variations, prompt attack and headroom',t=>{
  const {s}=listen(t),seen=[]
  for(const clips of Object.values(s.wagon)){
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
  assert.equal(seen.length,40)
})

test('The first swept face selects the buffer, hinge, full wall or coal. Clearances are silent',t=>{
  const {s,place,cross,tick,played,plays,move,events}=listen(t)
  const o=place()
  assert(cross(660,0,3))
  assert(cross(660,2))
  assert(!plays.length)
  for(const [key,x,y] of stops){
    assert(!cross(219.99,x,y))
    assert.equal(played(key).length,1)
    tick(17)
    move(0,-1,.35,219)
    assert.equal(played(key).length,1)
  }
  assert(!o.spill&&!events.length&&!s.cascades.groups.size)
})

test('At 220 the runner still hits the buffer. Unloading follows the moving lip and each bounce, then latches once',t=>{
  const {s,place,cross,tick,played,heard,p,wave,plays}=listen(t)
  const o=place()
  assert(!cross(220))
  assert.equal(played('wagonBuffer').length,1)
  tick(1)
  assert.equal(played('tip').length,1)
  assert(!played('pour').length)
  const pieces=o.spill.pieces
  const first=pieces.reduce((a,b)=>a.delay<b.delay?a:b)
  tick(18)
  assert(!heard('wagonPour').length)
  tick(10)
  const [e]=heard('wagonPour')
  assert(e.time>=first.delay&&e.time<first.delay+1/60)
  located(e,p,o.x+first.origin.x,first.origin.y,o.z+first.origin.z)
  assert(!played('coalDrop').length)
  p.yaw=Math.PI/3
  tick(85)
  for(const key of ['coalDrop','coalBounceDrop']){
    const list=heard(key)
    assert.equal(list.length,coalLoad.length)
    for(const [i,a] of pieces.entries()){
      const at=a.delay+a.fall+(key==='coalDrop'?0:a.bounce/8)
      const c=coalPose(o,i,at)
      assert(list.some(e=>e.time>=at&&e.time<at+1/60&&
        Math.abs(e.side-((o.x+c.x-p.x)*Math.cos(p.yaw)+(o.z+c.z-p.z)*Math.sin(p.yaw)))<1e-6))
    }
    assert(played(key).length>=1&&played(key).length<=2)
  }
  assert.equal(played('pour').length,1)
  assert.equal(played('wagonLatchDrop').length,1)
  assert.equal(heard('carDrop')[0].bank,'wagonLatchDrop')
  assert(heard('carDrop')[0].time>=1.76)
  assert(!wave.looseWagons.size)
  assert.equal(s.cascades.groups.get('gravel').count,1)
  assert.equal(s.cascades.groups.size,1)
  const n=plays.length
  assert(cross(659,0,2.24))
  assert.equal(plays.length,n)
  assert(!cross(659,.61,1.11))
  assert.equal(played('wagonHollow').length,1)
  tick(60)
  assert.equal(heard('wagonPour').length,1)
})

test('A high sweep clears the runner. Mid-spill derail does not reset released stones or latch the bin',t=>{
  const {s,place,cross,tick,played,heard,wave,p}=listen(t)
  const o=place()
  assert(cross(220,0,2.24))
  tick(28)
  assert.equal(played('sweep').length,1)
  assert(!played('tip').length&&!played('wagonLoad').length)
  assert.equal(played('pour').length,1)
  const {pieces}=o.spill
  const airborne=pieces.filter(a=>a.delay<wave.time)
  assert(airborne.length>0&&airborne.length<pieces.length)
  const at=wave.time
  assert(cross(660))
  tick(120)
  assert.equal(played('wagonDerail').length,1)
  assert.equal(heard('wagonPour').length,1)
  assert.equal(heard('coalDrop').length,coalLoad.length)
  assert.equal(heard('coalBounceDrop').length,coalLoad.length)
  assert.equal(played('wagonLatchDrop').length,0)
  assert.equal(s.cascades.groups.get('car').count,1)
  const drops=heard('carDrop')
  assert.deepEqual(drops.map(e=>e.bank),['wagonCrashDrop','wagonSettleDrop'])
  for(const [i,delay] of [.77,1.003].entries()){
    const pose=wagonPose(o,at+delay)
    assert(drops[i].time>=at+delay&&drops[i].time<at+delay+1/60)
    located(drops[i],p,pose.x,0,pose.z)
    assert.equal(played(drops[i].bank).length,1)
  }
  assert(!wave.looseWagons.size)
})

test('An empty wagon can derail much later without emitting a second load. Reduced motion retains both landings',t=>{
  const {s,place,cross,tick,played,heard,wave}=listen(t,true)
  place()
  assert(!cross(659.99))
  tick(210)
  assert(!wave.looseWagons.size)
  assert(cross(660))
  tick(110)
  assert.equal(heard('wagonPour').length,1)
  assert.equal(heard('coalDrop').length,coalLoad.length)
  assert.equal(played('wagonCrashDrop').length,1)
  assert.equal(played('wagonSettleDrop').length,1)
  assert(heard('carDrop').at(-2).weight<1)
  assert.equal(s.cascades.groups.get('car').count,1)
})

test('Wave stages, distance, flight clearance and restart respect the existing thresholds',t=>{
  const {s,place,pass,tick,played,heard,events,restart,p}=listen(t)
  const o=place()
  pass(1.649)
  pass(3.3,18)
  assert(!events.length)
  pass(1.65)
  pass(3.299)
  assert(!o.hit&&o.spill)
  assert.equal(played('fan').length,1)
  pass(3.3)
  pass(3.3)
  assert(o.hit)
  assert.equal(played('blast').length,1)
  assert.equal(s.cascades.groups.get('car').count,1)
  assert.equal(s.cascades.groups.get('gravel').count,1)
  p.x+=150
  tick(180)
  assert(!heard('wagonPour').length&&!heard('carDrop').length&&!heard('coalDrop').length)
  const a=place()
  restart(109.99)
  tick(20)
  assert(!a.hit)
  restart(110)
  tick(130)
  assert(a.hit)
  assert.equal(heard('coalWagon').length,2)
  assert.equal(played('blast').length,2)
  assert.equal(played('wagonCrashDrop').length,1)
})

test('Eight simultaneous derailments share car and ground voices, 3/5/8 layers and mute',t=>{
  const {s,wave,tile,place,start,flush,tick,plays,heard,played}=listen(t)
  place(8)
  start(3.3)
  for(const o of tile.movers){
    assert(strikeWagon(wave,o,true,-1,0,false))
    s.onPressureBreak('coalWagon',5,o.x)
  }
  flush()
  const g=s.cascades.groups.get('car')
  assert.equal(g.count,8)
  assert.equal(s.cars.cooldown,.085)
  assert.equal(s.wave.car.cooldown,.12)
  assert.equal(s.wave.rock.cooldown,.14)
  assert.equal(s.cascades.voices.length,9)
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(d=>d<=i/60).length)
  }
  assert.equal(played('blast').length,5)
  tick(150)
  assert.equal(heard('coalDrop').length,8*coalLoad.length)
  assert.equal(heard('coalBounceDrop').length,8*coalLoad.length)
  assert.equal(played('wagonCrashDrop').length,1)
  assert.equal(played('wagonSettleDrop').length,1)
  assert.equal(played('pour').length,2)
  assert(played('coalDrop').length+played('coalBounceDrop').length<=6)
  assert.equal(g.count,8)
  assert.equal(s.cascades.groups.size,1)
  s.onPressureBreak('wagonPour',3,1)
  s.onPressureBreak('coalDrop',5,1)
  s.onPressureBreak('carDrop',1,1,1,'wagonCrashDrop')
  s.toggle()
  const n=plays.length
  flush()
  assert.equal(plays.length,n)
  assert(!s.groundDrops.best&&!s.carDrops.best&&!s.cascades.groups.size)
})

test('Reset, era changes and a skipped frame leave no pending wagon sounds',t=>{
  const {wave,place,cross,tick,events,p}=listen(t)
  for(const how of ['era','reset','late']){
    place()
    assert(cross(660))
    assert.equal(wave.looseWagons.size,1)
    if(how==='era')p.age=0
    if(how==='reset')wave.reset(1)
    tick(1,0,how==='late'?3:1/60)
    assert(!wave.looseWagons.size)
    assert(!events.length)
    p.age=1
  }
})
