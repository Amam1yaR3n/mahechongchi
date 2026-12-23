import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from '../docs/audio/motorcar/scene.js'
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
  const played=key=>plays.filter(v=>s.motor[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
test('Touring car contacts have clean edges, prompt attacks and independent variants',t=>{
  const {s}=listen(t),seen=[]
  for(const clips of Object.values(s.motor)){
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
  assert.equal(seen.length,32)
})

test('Front bumper, rear spare, roof and nudge share the stopped car voice',t=>{
  const {s,place,cross,plays,played,events,tick,move}=listen(t)
  place()
  assert(cross(550,0,2.4))
  assert(cross(550,2))
  assert(!plays.length)
  for(const [kmh,side,h,key] of [[54,1,0,'shell'],[54,-1,0,'wheel'],[54,1,1.55,'canopy'],[55,1,0,'shell'],[109,-1,0,'wheel']]){
    plays.length=0
    assert(!cross(kmh,0,h,side))
    assert.equal(played(key).length,1)
    assert.equal(played('nudge').length,Number(kmh>=55))
    tick(15)
    move(0,-side,1,kmh)
    assert.equal(played(key).length,1)
  }
  assert(!s.cascades.groups.size&&!events.length)
})

test('The skid leads the first tip contact. A tipped car can slide again without a second tyre or side hit',t=>{
  const {s,place,cross,tick,heard,played,p}=listen(t)
  const o=place()
  for(const kmh of [110,164,165,274]){
    assert(cross(kmh))
    if(kmh<165)assert(!s.cascades.groups.size)
    if(kmh===165){
      assert.equal(played('tip').length,1)
      assert(!heard('tipDrop').length)
      assert.equal(s.cascades.groups.get('car').count,1)
    }
    tick(40)
    assert(o.parked&&!o.skid)
    assert.equal(!!o.tipped,kmh>=165)
    if(kmh===165){
      const [e]=heard('tipDrop')
      assert(e.time>heard('skid').at(-1).time+.2)
      assert.equal(e.bank,'motorSideDrop')
      assert(Math.sign(e.side)===Math.sign(o.x-p.x))
    }
  }
  assert.equal(played('slide').length,3)
  assert.equal(played('skid').length,3)
  assert.equal(played('side').length,1)
  assert.equal(heard('tipDrop').length,1)
})

test('Reduced motion uses the actual slide while retaining the existing high speed car group',t=>{
  const {s,place,cross,tick,played}=listen(t,true)
  place()
  assert(cross(165))
  tick(45)
  assert.equal(played('slide').length,1)
  assert.equal(played('skid').length,1)
  assert(!played('tip').length&&!played('side').length)
  assert.equal(s.cascades.groups.get('car').count,1)
})

test('Lift, heavy throw and their single landings follow the vehicle. Distant landings stay silent',t=>{
  const {s,place,cross,tick,heard,played,p,wave}=listen(t)
  for(const kmh of [275,549,550,900]){
    const o=place(),prior=heard('carDrop').length
    assert(cross(kmh))
    const body=wave.bodies.find(b=>b.o===o)
    assert(body&&!body.landed)
    if(kmh===900)p.x+=250
    tick(80)
    assert.equal(heard('carDrop').length,prior+Number(kmh!==900))
    assert.equal(s.cascades.groups.get('car').count,1)
  }
  assert.equal(played('lift').length,2)
  assert.equal(played('throw').length,2)
  assert.equal(played('drop').length,3)
  assert(heard('carDrop').every(e=>e.bank==='motorDrop'&&e.d<90))
  assert(!played('skid').length&&!played('side').length)
})

test('One soft creak per pass, quiet below the threshold and separate from pressure launch',t=>{
  const {s,place,pass,tick,played,heard}=listen(t)
  const o=place()
  pass(.329)
  pass(.9,11)
  assert(!heard('motorSway').length)
  pass(.331)
  tick(36,1)
  assert.equal(played('sway').length,1)
  tick(30)
  pass(1.099)
  assert.equal(heard('motorSway').length,2)
  assert(heard('motorSway')[1].weight>heard('motorSway')[0].weight)
  assert(!s.cascades.groups.size&&!o.hit)
  pass(1.1)
  tick(65)
  assert(o.hit)
  assert.equal(played('blast').length,1)
  assert.equal(played('drop').length,1)
  assert.equal(s.cascades.groups.get('car').count,1)
})

test('Restart pulse reaches moving cars once and shares the normal car landing budget',t=>{
  const {s,place,restart,tick,heard,played,tile}=listen(t)
  place(8)
  restart(110,30)
  tick(90)
  assert(tile.movers.every(o=>o.hit))
  assert.equal(heard('motorcar').length,8)
  assert.equal(heard('carDrop').length,8)
  assert(played('drop').length>0&&played('drop').length<=2)
  assert.equal(s.carDrops.spacing,.11)
  assert.equal(s.carDrops.recovery,.44)
  const g=s.cascades.groups.get('car')
  assert.equal(g.count,8)
  assert.equal(g.next,3)
  assert.equal(g.clips,s.motor.blast)
})

test('Motor and sedan share direct and wave cooldowns and 3/5/8 layers. Mute clears pending cues',t=>{
  const {s,tick,plays,flush,played}=listen(t)
  assert.equal(s.cars.cooldown,.085)
  assert.equal(s.wave.car.cooldown,.12)
  s.carHit(true,33,'throw')
  for(let i=0;i<7;i++)s.onPressureBreak(i===0?'car':'motorcar',3,i)
  flush()
  const g=s.cascades.groups.get('car')
  assert.equal(g.count,8)
  assert.equal(s.cascades.voices.length,9)
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(d=>d<=i/60).length)
  }
  assert.equal(played('throw').length,4)
  assert.equal(played('blast').length,2)
  s.onPressureBreak('motorcar',2,0)
  s.onPressureBreak('motorSway',1,0)
  s.onPressureBreak('carDrop',3,2,.8,'motorDrop')
  s.toggle()
  const n=plays.length
  flush()
  assert(!s.carDrops.best&&!s.cascades.groups.size)
  assert.equal(plays.length,n)
})
