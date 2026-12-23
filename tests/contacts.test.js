import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { setup } from './audio-context.js'
import { encounters } from '../src/debug.js'
import { Scene,Vector3 } from 'three'
import { World } from '../src/world.js'
import { giantPose } from '../src/giants/motion.js'
import { createMovement } from '../src/movement.js'
import { FrontSound } from '../src/front-sound.js'
import { readFileSync } from 'node:fs'
import { pace } from '../src/rules.js'
import { LaunchWave } from '../src/launch-wave.js'

const { outputFiles } = buildSync({ entryPoints: ['src/contacts/sounds.js'], bundle: true,
  loader: { '.pcm': 'binary' }, format: 'esm', write: false })
const { contacts } = await import('data:text/javascript;base64,' +
  Buffer.from(outputFiles[0].contents).toString('base64'))

test('Light contacts have distinct takes, clean edges, prompt attacks and headroom', t => {
  const {sound:s,plays,motion} = setup(t,null,null,null,{},contacts)
  for (const [key, clips] of s.contacts) {
    assert.notDeepEqual(clips[0].getChannelData(0),clips[1].getChannelData(0),key)
    for (const clip of clips) {
      const x=clip.getChannelData(0)
      assert.equal(x.at(-1),0,key)
      assert.ok(x.subarray(0,800).some(v=>Math.abs(v)>.03),key)
      assert.ok(x.every(v=>Math.abs(v)<.66),key)
    }
    if (key === 'skid') {
      s.stopImpacts()
      plays.length=0
      s.onPressureBreak(key,0,2,.5)
      assert.ok(clips.includes(plays[0].buffer))
      continue
    }
    if (key === 'pane') {
      s.stopImpacts()
      plays.length=0
      s.onPressureBreak(key,15,1)
      s.wave.glass.flush()
      assert.ok(clips.includes(plays[0].buffer))
      continue
    }
    if (key.endsWith('Drop')) {
      s.stopImpacts()
      plays.length=0
      s.onPressureBreak(key,95,0)
      s.update({age:0,v:0},motion,false,"city")
      assert.equal(plays.length,0)
      s.onPressureBreak(key,12,5)
      s.onPressureBreak(key,4,3)
      s.update({age:0,v:0},motion,false,"city")
      assert.equal(plays.length,1)
      assert.ok(clips.includes(plays[0].buffer))
      continue
    }
    const o={type:key}, hit=()=>s.blockedHit(key,20,o)
    s.stopImpacts()
    plays.length=0
    hit()
    s.ctx.currentTime+=.3
    hit()
    assert.equal(plays.length,1,key)
    s.ctx.currentTime+=.36
    hit()
    assert.equal(plays.length,2,key)
    assert.notEqual(plays[0].buffer,plays[1].buffer)
    assert.ok(plays.every(src=>clips.includes(src.buffer)))
    s.toggle()
    s.ctx.currentTime++
    hit()
    assert.equal(plays.length,2)
    s.toggle()
  }
})


test('Every giant routes slow entry to its own knock without launching or repeating', t => {
  const {sound,plays,motion}=setup(t,null,null,null,{},contacts)
  for(const [,type,age,z,x=0] of encounters){
    const world=new World(new Scene())
    world.refresh({x,z},age)
    const o=world.giants.filter(v=>v.type===type).sort((a,b)=>
      Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0]
    world.giants=[o]
    const c=new Vector3().setFromMatrixPosition(giantPose(o,0).m)
    const p={x:c.x,y:c.y-.86,z:c.z+35,air:0,game:45,age,v:30,yaw:0}
    const {move}=createMovement(p,world,motion,sound,{},false)
    sound.ctx.currentTime++
    plays.length=0
    assert.equal(move(0,-1,70),false,type)
    assert.ok(p.blocked && !o.flight,type)
    sound.ctx.currentTime++
    move(0,-1,70)
    assert.equal(plays.length,1,type)
    assert.ok(sound.contacts.get(type).includes(plays[0].buffer),type)
  }
})

test('Pressure fronts bridge the spaces between emissions and release on exit', t => {
  const {sound:s,loops} = setup(t)
  for(const key of ['ice','lava']){
    const pcm=readFileSync(new URL('../src/'+key+'-front.pcm',import.meta.url))
    const x=new Int16Array(pcm.buffer,pcm.byteOffset,pcm.length/2)
    assert.ok(Math.abs(x[0]-x.at(-1))<1800)
    const front=new FrontSound(s.ctx,s.out,{ duration: x.length / 20000 },.55,.09)
    const n=loops.length
    front.update(true,0,70,1)
    assert.equal(loops.length,n)
    front.update(true,.65,70,1)
    s.ctx.currentTime+=.08
    front.update(true,0,70,1)
    assert.ok(front.gain.target.value>0)
    s.ctx.currentTime+=.16
    front.update(true,0,70,1)
    assert.equal(front.gain.target.value,0)
    front.update(true,1,100,.4)
    assert.equal(loops.length,n+1)
    front.update(false,1,100,1)
    assert.ok(loops[n].stoppedAt)
    assert.equal(front.source,null)
    const start=front.origin
    s.ctx.currentTime+=.4
    front.update(true,1,100,1)
    assert.equal(front.origin,start)
    front.stop(true)
    assert.equal(front.origin,null)
  }
})

function approachObstacle(game, age = 0, reduced = false) {
  const world = new World(new Scene())
  const p = { x:0, y:0, z:0, age, air:0, fall:0, peak:0, yaw:0, shake:0, game, v:pace(game).v }
  world.refresh(p,age)
  const events = []
  const onPressureBreak = kind => events.push(kind)
  const { move } = createMovement(p,world,{hit(){}},{carHit(){},onPressureBreak},{smash(){}},reduced)
  const tick = () => world.pressure.update(world,p,1/60,0,reduced,onPressureBreak)
  return { world, p, events, tile:world.at(0,0), move, tick }
}

test('Skids, side panels and falling cars sound only when the car reaches the surface', () => {
  for (const [game,reduced,expected] of [
    [40,false,['skid']], [51,false,['skid','tipDrop']], [51,true,['skid']], [94,false,['carDrop']],
  ]) {
    const { p, tile, move, tick, events } = approachObstacle(game,0,reduced)
    const car = tile.movers.find(o => o.type==='car')
    tile.objects=[]
    tile.movers=[car]
    p.x=car.x
    p.z=car.z+car.d/2+.55
    move(0,-1,.6)
    for(let i=0;i<12;i++) tick()
    assert.deepEqual(events,expected.filter(e=>e==='skid'))
    for(let i=0;i<75;i++) tick()
    assert.deepEqual(events,expected)
  }
})

test('Opening a factory passage breaks only windows still present', () => {
  for(const damage of [0,1]){
    const { p, tile, move, events } = approachObstacle(120,1)
    const o = tile.objects.find(o=>o.type==='tower' && !o.landmark)
    o.damage=damage
    tile.objects=[o]
    tile.movers=[]
    p.x=o.x
    p.z=o.z+o.d/2+.55
    move(0,-1,.75)
    assert.ok(o.bay)
    assert.deepEqual(events,damage ? ['facade'] : ['pane','facade'])
  }
})

test('Launch waves add window shards only when skipping the first glass fracture', () => {
  for(const [age,damage,range,expected] of [
    [0,0,0,['pane','collapse']], [1,0,65,['pane','facade']], [1,1,0,['collapse']],
    [0,0,76,['glass']], [2,0,0,['timberCollapse']],
  ]) {
    const origin = { x:0, z:0, v:130, yaw:0, age }
    const o = { x:range, z:0, damage }
    const events = []
    const wave = { breakTower(o,stage){ o.damage=stage } }
    const hit = () => LaunchWave.prototype.strike.call({ origin, radius:80 },
      wave, {}, origin, o, 'tower', range, false, k=>events.push(k))
    hit()
    hit()
    assert.deepEqual(events,expected)
  }
})

test('A real ice peak, mammoth, sauropod and sea serpent each stop the runner once', t => {
  const {sound,plays,motion}=setup(t,null,null,null,{},contacts)
  for (const [age,spawn,x,z,key] of [
    [3,0,-181.79,-215.83,'iceberg'], [3,0,-186.78,-205.69,'mammoth'],
    [4,0,-191.61,-190.11,'sauropod'], [4,-960,-175.06,-1149.76,'marine'],
  ]) {
    const world = new World(new Scene())
    const p = { x:0, y:0, z:spawn, age, yaw:0, air:0, fall:0, peak:0, game:0, v:pace(0,age).v }
    world.refresh(p,age,true)
    world.moveTraffic(p,0)
    Object.assign(p,{x,z:z+.18,y:world.height(x,z+.18)})
    const { move } = createMovement(p,world,motion,sound,{},false)
    sound.idle(true)
    plays.length=0
    assert.equal(move(0,-1,.45),false,key)
    sound.ctx.currentTime++
    move(0,-1,.45)
    assert.equal(plays.length,1,key)
    assert.ok(sound.contacts.get(key).includes(plays[0].buffer),key)
  }
})

test('First whole stone contact follows the actual surface and is not repeated', () => {
  for (const [kind,key] of [['sea','waterDrop'],['grass','soilDrop'],['ridge','rockDrop']]) {
    const { world, tick, events } = approachObstacle(40)
    world.at=()=>({kind})
    world.height=()=>0
    Object.assign(world.pressure.fragments[0],{
      x:2, y:.04, z:2, vx:0, vy:-8, vz:0, h:.5, life:1, rolling:true, gravity:34, bounce:true,
    })
    for(let i=0;i<40;i++) tick()
    assert.deepEqual(events,[key])
  }
})

test('Restart and mute discard queued landings and stop tire and contact sounds', t => {
  const {sound:s,plays,motion}=setup(t,null,null,null,{},contacts)
  for (const mute of [true,false]) {
    plays.length=0
    s.onPressureBreak('skid',0,0)
    s.blockedHit('elephant',20,{})
    s.onPressureBreak('rockDrop',5,0)
    s.onPressureBreak('carDrop',5,0)
    assert.equal(plays.length,2)
    if (mute) { s.toggle(); s.toggle() }
    else s.idle(true)
    s.ctx.currentTime++
    s.update({age:0,v:0},motion,false,'city')
    assert.equal(plays.length,2)
    assert.ok(plays.every(p=>p.stoppedAt !== undefined))
  }
})
