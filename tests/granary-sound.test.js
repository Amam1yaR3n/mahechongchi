import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture,stops,grainStop} from '../docs/audio/granary/scene.js'
import {storeDistance} from "../src/granary.js"
import {frame,hatch,thatch,whole,storeParts,storeMaterial,drawGranaryEffects} from "../src/granary-model.js"
import {setup} from './audio-context.js'

function listen(t,reduced=false){
  const {sound:s,plays}=setup(t),scene=fixture(s,reduced)
  const {p,wave,world}=scene,events=[],hear=s.onPressureBreak
  s.onPressureBreak=(...args)=>{
    const [kind,d,side,weight,bank,source]=args
    events.push({kind,d,side,weight,bank,source,elapsed:source?.elapsed,time:wave.time})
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
  function pass(mach,u=8,height=0){
    scene.pass(mach,u,height)
    tick(1,1)
  }
  const heard=key=>events.filter(e=>e.kind===key)
  const played=key=>plays.filter(v=>s.store[key].includes(v.buffer))
  return {...scene,s,events,plays,flush,tick,pass,heard,played}
}
function located(e,p,x,y,z){
  assert(Math.abs(e.d-Math.hypot(x-p.x,y-p.y,z-p.z))<1e-6)
  assert(Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
}

test('Granary contacts, displacements and landings have clean, distinct recordings',t=>{
  const {s}=listen(t),seen=[]
  assert.equal(Object.keys(s.store).length,27)
  for(const clips of Object.values(s.store)){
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
  assert.equal(seen.length,68)
})

test('Nine distinct surfaces, two takes per stop, with quiet paths under and over the structure',t=>{
  const {place,skim,cross,tick,s,played,plays}=listen(t)
  const o=place()
  assert(skim(550,0,0)&&cross(550,0,11.3))
  assert(!plays.length)
  for(const [key,...args] of [...stops,grainStop]){
    if(key==='storeFill'){
      assert(skim(220)&&o.stripped===thatch)
      tick(120)
    }
    const count=played(key).length
    assert(!cross(...args))
    tick(23)
    assert(!cross(...args))
    assert.equal(played(key).length,count+1,key)
    tick(10)
    assert(!cross(...args))
    assert.equal(played(key).length,count+2,key)
    assert.notEqual(played(key).at(-1).buffer,played(key).at(-2).buffer)
    tick(36)
  }
  assert(!s.storePour.voice&&!s.storeSpill.voice)
})

test('The spout can stop a step that unlatched the hatch. The bare roof opening is silent',t=>{
  const {place,cross,skim,heard,played,s,tick}=listen(t)
  const o=place()
  assert(!cross(135,0,1))
  tick(136)
  assert.equal(o.stripped,hatch)
  for(const k of ['pull','storeGate','storeSpout','pour'])assert.equal(played(k).length,1,k)
  assert.equal(heard('storeGateDrop').length,2)
  assert(!s.storePour.voice&&!heard('storeSpill').length)
  assert(skim(220))
  tick(130)
  assert.equal(o.stripped,hatch|thatch)
  assert.equal(played('strip').length,1)
  assert.equal(played('pour').length,1)
  assert(cross(550,0,8)&&!o.hit)
  assert(cross(550,1.81))
  tick(130)
  assert.equal(heard('storeBreak')[0].weight,.78)
  assert.equal(heard('storeGateDrop').length,2)
  assert.equal(heard('storeStrawDrop').length,12)
  assert.equal(played('spill').length,1)
})

test('Removing a roof alone releases no millet. One high step can catch the exposed sign next',t=>{
  const {place,cross,skim,tick,s,heard,played}=listen(t)
  let o=place()
  assert(skim(220))
  tick(140)
  assert(!heard('storePour').length&&!heard('storeSpill').length)
  assert.equal(o.stripped,thatch)
  assert.equal(heard('storeKnotDrop').length,2)
  assert.equal(heard('storeStrawDrop').length,12)
  o=place()
  assert(cross(550,0,6.5))
  tick(144)
  assert.deepEqual(o.bursts.map(e=>e.mask),[thatch,frame|hatch])
  assert.equal(heard('storeBreak')[0].bank,'storeSign')
  assert.equal(played('strip').length,2)
  assert.equal(played('collapse').length,1)
  assert.equal(s.cascades.groups.get('timber').count,1)
  assert.equal(s.cascades.groups.get('timberCollapse').count,1)
})

for(const reduced of [true,false])test('The hatch and the later collapse keep independent grain streams, reduced='+reduced,t=>{
  const {place,cross,heard,played,wave,p,s,tick}=listen(t,reduced)
  const o=place(1,-1)
  assert(cross(135,0,0,-1))
  tick(40)
  const gate=o.bursts[0],source=s.storePour.voice
  assert.equal(source.owner,gate)
  const e=heard('storePour').at(-1)
  located(e,p,o.x,o.y+.807*((e.elapsed-.49)/1.01)**.62,o.z-6.68)
  assert(cross(550,1.81))
  tick(6)
  assert(o.hit)
  assert.equal(s.storePour.voice,source)
  assert.equal(s.storeSpill.voice.owner,o.bursts[1])
  assert.equal(played(reduced?'trickle':'pour').length,1)
  assert.equal(played(reduced?'scatter':'spill').length,1)
  assert.equal(s.cascades.groups.size,2)
  tick(130)
  assert(!s.storePour.voice&&!s.storeSpill.voice&&!wave.activeStores.size)
  assert.equal(heard('storeGateDrop').length,2)
  assert.equal(heard('storeGateDrop')[0].source,undefined)
  const last=kind=>heard(kind).at(-1).elapsed
  assert(Math.abs(last('storePour')-(reduced?1.52:2.14))<.017)
  assert(Math.abs(last('storeSpill')-(reduced?1.42:1.68))<.017)
})

for(const reduced of [true,false])test('Each rigid landing and rebound uses the rendered piece on either frontage, reduced='+reduced,t=>{
  const {place,cross,events,p,tick,played}=listen(t,reduced)
  for(const front of [1,-1]){
    const o=place(1,front),start=events.length
    assert(cross(550,1.81))
    p.yaw=.43
    tick(140)
    const drops=events.slice(start).filter(e=>e.kind.endsWith('Drop'))
    const burst=o.bursts[0]
    assert.equal(burst.mask,whole)
    assert.equal(burst.pieces.length,storeParts.length-1)
    assert.equal(drops.length,60)
    for(const [j,a] of burst.pieces.entries())for(const i of [0,1]){
      const when=burst.start+a.delay+a.land+i*a.bounce
      const positions=[]
      drawGranaryEffects({opacity:1,put(k){
        if(k!=='sandShadow'&&k!=='stone'&&k!=='spiltMillet')positions.push(this.transform.elements.slice(12,15))
      }},o,when)
      const [x,y,z]=positions[j]
      const kind=storeMaterial(a.p.type)+'Drop'
      const n=drops.findIndex(e=>e.kind===kind&&e.time>=when-1e-8&&e.time-when<1/60+1e-8&&
        Math.abs(e.side-((x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)))<1e-6)
      assert(n>=0,a.p.type+' '+i)
      located(drops.splice(n,1)[0],p,x,y,z)
    }
    assert(!drops.length)
    for(const k of ['Gate','Post','Floor','Wall','Sign','Spout','Straw','Knot'])
      assert(played('store'+k+'Drop').length>0,k)
  }
})

test('Wakes release only remaining courses at the three Mach thresholds',t=>{
  const {place,pass,tick,heard,played,events,s}=listen(t)
  const o=place()
  pass(1.099)
  pass(4,8,22)
  assert(!events.length)
  pass(1.1)
  pass(1.649)
  tick(136)
  assert.equal(o.stripped,hatch)
  pass(1.65)
  pass(3.299)
  tick(126)
  assert.equal(o.stripped,hatch|thatch)
  assert.equal(heard('storeBillow')[0].bank,undefined)
  assert.equal(played('storeGate').length,0)
  pass(3.3)
  pass(5)
  tick(126)
  assert(o.hit)
  for(const k of ['unlatch','billow','blast','pour','spill'])assert.equal(played(k).length,1,k)
  assert.equal(heard('storeGateDrop').length,2)
  assert.equal(heard('storeStrawDrop').length,12)
  const other=place()
  pass(1.65,-8)
  tick(131)
  assert.equal(other.stripped,hatch|thatch)
  assert.equal(heard('storeBillow')[1].bank,'storeGate')
  assert.equal(played('storeGate').length,1)
  assert.equal(played('pour').length,2)
  assert.equal(s.cascades.groups.get('timber').count,1)
})

test('A single pulse inside the legs and eight simultaneous stores share the existing collapse limit',t=>{
  const {place,tile,p,wave,s,tick,heard,played,restart}=listen(t)
  const o=place()
  Object.assign(p,{x:o.x,z:o.z})
  const d=storeDistance(o,p)
  restart(110,d-.02)
  tick(18)
  restart(109.999,d+.02)
  tick(18)
  assert(!o.hit&&!heard('granary').length)
  restart(110,d+.02)
  tick(140)
  assert(o.hit&&played('blast').length===1)
  const roofs=played('storeStrawDrop').length
  place(8)
  restart(110,34)
  for(let i=0;i<16&&heard('granary').length===1;i++)tick()
  assert.equal(heard('granary').length,9)
  assert.equal(s.wave.timber.cooldown,.18)
  assert.equal(s.wave.timberCollapse.cooldown,.26)
  assert.equal(s.cascades.voices.length,9)
  const g=s.cascades.groups.get('timberCollapse')
  for(let i=1;i<=11;i++){
    tick()
    assert.equal(g.next,[.06,.112,.166].filter(x=>x<=i/60).length)
  }
  assert.equal(g.count,8)
  assert.equal(played('blast').length,6)
  assert(tile.objects.every(o=>o.hit))
  tick(131)
  assert.equal(played('spill').length,2)
  assert.equal(heard('storeStrawDrop').length,108)
  assert(played('storeStrawDrop').length-roofs<=4)
  assert.deepEqual([...s.cascades.groups.keys()],['timberCollapse'])
  assert.equal(g.count,8)
  assert(!wave.activeStores.size)
})

test('Eight hatches use one nearby stream, one follow-up and three timber layers',t=>{
  const {place,s,cross,tick,played,heard}=listen(t)
  for(let i=0;i<8;i++){
    place()
    assert(cross(135))
  }
  tick(145)
  assert.equal(heard('storePull').length,8)
  assert.equal(played('pull').length,5)
  assert.equal(played('pour').length,1)
  assert.equal(played('storeGateDrop').length,2)
  assert.equal(s.cascades.groups.get('timber').count,8)
  assert.equal(s.cascades.groups.get('timber').next,3)
})

test('Rejoining a grain stream seeks into the take. Reset, mute and time travel discard tails',t=>{
  const {place,plays,s,p,wave,tick,played,cross}=listen(t)
  const make=s.ctx.createBufferSource.bind(s.ctx)
  s.ctx.createBufferSource=()=>{
    const src=make(),start=src.start
    src.start=function(when,offset){this.offset=offset;start.call(this)}
    return src
  }
  place()
  assert(cross(135))
  p.x+=148
  tick(54)
  assert.equal(played('pour').length,0)
  p.x-=148
  tick()
  assert(Math.abs(played('pour')[0].offset-55/60)<1e-6)
  assert(!played('storeGateDrop').length)
  s.toggle()
  const n=plays.length
  tick(95)
  assert.equal(plays.length,n)
  assert(!s.storePour.voice&&!s.storeGates.best&&!s.cascades.groups.size)
  s.toggle()
  place()
  assert(cross(550,1.81))
  tick(2)
  assert(s.storeSpill.voice)
  p.age=1
  tick()
  assert(!wave.activeStores.size&&!s.storeSpill.voice)
  p.age=2
  place()
  assert(cross(550,1.81))
  wave.reset(2)
  tick(150)
  assert(!wave.activeStores.size&&!played('storePostDrop').length)
})

test('Near-equal flows retain the current take until the listener moves to another store',t=>{
  const {place,tile,restart,tick,p,s,played}=listen(t)
  place(8)
  restart(110,32)
  tick(66)
  assert.equal(played('spill').length,1)
  const first=s.storeSpill.voice.owner
  const next=tile.objects.find(o=>o.bursts[0]!==first)
  Object.assign(p,{x:next.x,z:next.z})
  tick(1)
  assert.equal(s.storeSpill.voice.owner,next.bursts[0])
  assert.equal(played('spill').length,2)
  assert(next.bursts[0].elapsed>0.9)
  tick(65)
  assert(!s.storeSpill.voice)
})
