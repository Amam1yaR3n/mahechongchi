import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { contact } from '../src/contact.js'
import { meetSwimmers } from '../src/animal-contact.js'
import { makeFlock, brushFlyers, updateFlocks } from '../src/pterosaur.js'
import { pace } from '../src/rules.js'
import { setup } from './audio-context.js'

const bundle = buildSync({
  entryPoints: [fileURLToPath(new URL('../src/wildlife/sounds.js', import.meta.url))],
  bundle: true, loader: { '.pcm': 'binary' }, format: 'esm', write: false,
})
const { animalHits } = await import('data:text/javascript;base64,' +
  Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

function isolated(age, x, z, select) {
  const w = new World(new Scene())
  w.refresh({x,z}, age)
  const tile = w.at(x,z)
  const o = select(tile)
  w.giants = []
  for (const t of w.tiles.values()) {
    t.objects = t.vegetation = t.peaks = t.flock = t.swimmers = t.movers = []
  }
  tile.movers = [o]
  const game = 360
  const p = { age, x:o.x-4, z:o.z+18, y:o.y, yaw:0, air:0, game, v:pace(game,age).v, running:true }
  return { w, o, tile, p }
}

function landAnimal(type, age) {
  test(type+' sends one launch and one spatial landing for both kinds of contact', t => {
    const { sound, motion, plays, notes } = setup(t, null, null, null, animalHits)
    for (const direct of [true,false]) for (const reduced of [true,false]) {
      const { w, o, p } = isolated(age,0,0,tile => tile.movers.find(o => o.type==='animal'))
      const events = []
      const hear = (...args) => { events.push(args); sound.onPressureBreak(...args) }
      sound.stopImpacts()
      plays.length = 0
      if (direct) {
        o.hit = true
        contact(w,o,p,0,-1,'z',.05,true,reduced,false,hear)
      }
      w.pressure.update(w,p,1/60,1,reduced,hear)
      sound.update(p,motion,false,'forest')
      assert.equal(o.flight.direct,direct)
      assert.deepEqual(events.map(e=>e[0]), [direct ? type+'Hit' : type])
      assert.ok((direct ? sound.giantHits.get(type).hit : sound.wave[type]).clips.includes(plays[0].buffer))
      p.yaw = Math.PI
      for(let i=0; i<310; i++) {
        w.pressure.update(w,p,1/60,0,reduced,hear)
        sound.ctx.currentTime += 1/60
        sound.update(p,motion,false,'forest')
      }
      assert.equal(events.length,2)
      assert.equal(events[1][0],type+'Land')
      assert.ok(events[0][2]>0 && events[1][2]<0)
      assert.equal(plays.length,2)
      assert.ok(sound.wave[type+'Land'].clips.includes(plays[1].buffer))
      assert.equal(notes.length,0)
    }
  })
}

landAnimal('mammoth',3)
landAnimal('sauropod',4)

for (const [type, bank] of Object.entries(animalHits)) {
  test(type+' has alternate takes and bounded layers on all stages', t => {
    const {sound:s, motion, plays, p} = setup(t,null,null,null,animalHits)
    const stages = [type+'Hit', type, type==='pterosaur' ? 'pterosaurRecover' : type+'Land']
    for (const [index,kind] of stages.entries()) {
      const voice = index === 0 ? s.giantHits.get(type).hit : s.wave[kind]
      const clips = voice.clips
      assert.equal(clips.length,2)
      assert.notDeepEqual(clips[0].getChannelData(0), clips[1].getChannelData(0))
      for (const clip of clips) {
        assert.equal(clip.duration, bank[index+2]/1000)
        const a = clip.getChannelData(0)
        assert.ok(a.subarray(0,800).some(x=>Math.abs(x)>.03))
        assert.ok(a.every(x=>Math.abs(x)<.66))
        assert.equal(a.at(-1),0)
      }
      s.stopImpacts()
      plays.length = 0
      const start = s.ctx.currentTime
      for(let i=0;i<12;i++) s.onPressureBreak(kind,13,i*2-12)
      for (const t of [0,.04,.07,.12,.18,.3]) {
        s.ctx.currentTime = start+t
        s.update(p,motion,false,'forest')
      }
      assert.equal(plays.length,5)
      assert.ok(plays.every(v=>clips.includes(v.buffer)))
      assert.notEqual(plays[0].buffer,plays[1].buffer)
    }
  })
}

test('lake and ocean reptiles sound once at first water contact, including an early flipper', t => {
  const {sound:s, motion, plays} = setup(t,null,null,null,animalHits)
  let early = false
  for (const lake of [false,true]) for (const direct of [true,false]) {
    for (const game of [direct ? 140 : 60,150,200,270,400]) {
      const {w,o,tile,p} = isolated(4,lake ? 0 : 192,lake ? -14688 : -20352,
        tile => lake ? tile.swimmers[0] : tile.movers[0])
      s.stopImpacts()
      plays.length = 0
      o.phase = 0
      Object.assign(p,{x:o.x,y:0,z:o.z+(direct ? .2 : 12),game,v:pace(game,4).v})
      const events = []
      const hear = (...args) => {events.push(args);s.onPressureBreak(...args)}
      if (lake) {
        tile.movers = []
        tile.swimmers = [o]
        if (direct) meetSwimmers(w,p,0,-1,.5,false,hear)
      } else if (direct) {
        o.hit = true
        contact(w,o,p,0,-1,'z',.05,true,false,false,hear)
      }
      w.pressure.update(w,p,1/60,1,false,hear)
      assert.equal(o.flight?.direct,direct)
      const dive = o.flight.mode === 'dive'
      assert.deepEqual(events.map(e=>e[0]),dive ? [] : [direct ? 'marineHit' : 'marine'])
      s.update(p,motion,false,'sea')
      let water
      for (let i=0; i<370 && o.flight; i++) {
        w.pressure.update(w,p,1/60,0,false,hear)
        s.ctx.currentTime += 1/60
        s.update(p,motion,false,'sea')
        const burst = w.pressure.splashes.find(b=>b.style!=='wake')
        if (burst && !water) {
          water = burst
          early ||= !o.flight.landed
          const [kind,distance,side] = events.at(-1)
          assert.equal(kind,dive ? 'marineDive' : {side:'marineSide',head:'marineHead',belly:'marineLand'}[burst.style])
          assert.equal(side,burst.x-p.x)
          assert.ok(Number.isFinite(distance))
        }
      }
      assert.ok(water)
      assert.equal(events.length,dive ? 1 : 2)
      assert.equal(plays.length,events.length)
    }
  }
  assert.ok(early)
})

test('mixed sea entry poses share bounded layers and use their own clips', t => {
  const {sound:s, p, motion, plays} = setup(t,null,null,null,animalHits)
  for (const [kind,ms] of Object.entries(animalHits.marine[5])) {
    s.stopImpacts()
    plays.length=0
    for (let i=0;i<8;i++) s.onPressureBreak('marine'+kind,10,i)
    const start=s.ctx.currentTime
    for (const dt of [0,.04,.07,.12,.18,.3]) {
      s.ctx.currentTime=start+dt
      s.update(p,motion,false,'sea')
    }
    assert.equal(plays.length,5)
    assert.ok(plays.every(v=>v.buffer.duration === ms/1000))
    assert.equal(s.cascades.groups.get('marineLand').count,8)
  }
  s.stopImpacts()
  plays.length=0
  s.onPressureBreak('marineHead',0,0)
  s.onPressureBreak('marineSide',10,5)
  s.onPressureBreak('marineLand',30,-6)
  for (const dt of [0,.04,.03]) {
    s.ctx.currentTime+=dt
    s.update(p,motion,false,'sea')
  }
  const {Head,Side}=animalHits.marine[5]
  assert.deepEqual(plays.map(v=>v.buffer.duration*1000),[Head,Side,Head])
})

test('pterosaur sounds once when struck and once on the first recovery stroke', t => {
  const {sound:s, motion, plays} = setup(t,null,null,null,animalHits)
  for (const reduced of [false,true]) for (const action of ['direct','gust','avoid']) {
    const tile={landmarks:[['pterosaur',0,14,0,1,1,1,0xb35432,0]]}
    makeFlock(tile)
    const wave={time:0,nextFlyover:0}
    const world={height:()=>0,tiles:new Map([['sky',tile]]),pressure:wave}
    const o=tile.flock[0]
    Object.assign(o,{cx:0,cz:-17,phase:0,seed:.4,level:11,yaw:0})
    const p={x:0,y:0,z:23,yaw:0,v:72,age:4,running:true}
    const mach=action==='avoid' ? .7 : 10
    s.stopImpacts()
    plays.length=0
    const events=[]
    const hear=(...args)=>{ events.push(args); s.onPressureBreak(...args) }
    if (action==='direct') {
      Object.assign(p,{y:o.y-.6,z:o.z+.3})
      brushFlyers(world,p,0,-1,.7,mach,reduced,hear)
      brushFlyers(world,p,0,-1,.7,mach,reduced,hear)
    }
    const tick=(dt,moved=0)=>{
      wave.time+=dt
      updateFlocks(world,wave,p,dt,moved,reduced,mach,hear)
      s.ctx.currentTime+=dt
      s.update(p,motion,false,'forest')
    }
    tick(1/60,1)
    assert.equal(o.gust?.direct,action==='direct')
    const first=action==='avoid'?[]:[action==='direct'?'pterosaurHit':'pterosaur']
    while(o.gust.t+1/60<o.gust.duration) tick(1/60)
    assert.deepEqual(events.map(e=>e[0]),first)
    tick(1/60)
    assert.equal(events.at(-1)[0],'pterosaurRecover')
    for(let i=0;i<135;i++) tick(1/60)
    assert.equal(o.gust,null)
    assert.equal(events.length,first.length+1)
    assert.equal(plays.length,events.length)
    assert.ok(s.wave.pterosaurRecover.clips.includes(plays.at(-1).buffer))
  }
})

test('herd density combines contact and wind while reset and mute discard queued events', t => {
  const {sound:s,p,motion,plays} = setup(t,null,null,null,animalHits)
  const frame = dt => {
    s.ctx.currentTime += dt
    s.update(p,motion,false,'forest')
  }
  s.onPressureBreak('mammothHit',0,1)
  s.onPressureBreak('mammoth',25,-9)
  s.onPressureBreak('mammoth',35,11)
  s.onPressureBreak('sauropod',10,-5)
  frame(0)
  frame(.04)
  frame(.03)
  assert.equal(plays.length,5)
  assert.equal(s.cascades.groups.get('mammoth').count,3)
  assert.equal(s.cascades.groups.get('sauropod').count,1)
  assert.ok(s.giantHits.get('mammoth').hit.clips.includes(plays.at(-1).buffer))
  s.onPressureBreak('marineSide',10,0)
  s.idle(true)
  assert.equal(s.cascades.groups.size,0)
  assert.ok(plays.every(v=>v.stoppedAt!==undefined))
  frame(.2)
  s.onPressureBreak('pterosaurRecover',7,3)
  s.toggle()
  s.onPressureBreak('mammothHit',0,0)
  s.toggle()
  frame(.3)
  assert.equal(plays.length,5)
})
