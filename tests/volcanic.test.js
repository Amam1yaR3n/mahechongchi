import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { pace } from '../src/rules.js'
import { drawVent, volcanicGeometry, strikeVent } from '../src/volcanic.js'

function field() {
  const world = new World(new Scene())
  world.refresh({x:0,z:-96},5)
  const tile = world.at(0,-96), v = tile.vents[0], wave = world.pressure
  const rocks = tile.objects
  world.tiles = new Map([['0,-1',tile]])
  tile.vents = [v]
  tile.objects = []
  const p = {x:v.x,y:v.y,z:v.z+12,yaw:0,age:5,air:0}
  function pass(game,reduced=false,moved=1,dt=1/60) {
    Object.assign(p,{game,v:pace(game,5).v})
    wave.update(world,p,dt,moved,reduced)
  }
  function parts() {
    const a = []
    drawVent({put:type=>a.push(type)},v)
    return a
  }
  return {world,wave,tile,rocks,p,v,pass,parts}
}

test('Sonic wind moves loose stones first and leaves larger boulders until later',()=>{
  const {p,v,rocks,tile,pass,wave} = field()
  const small=rocks.find(o=>o.h<.7), large=rocks.find(o=>o.h>1.2)
  tile.objects = [small,large]
  for (const [i,o] of tile.objects.entries()) {
    o.x = o.parts[0][1] = p.x+(i ? 3 : -3)
    o.z = o.parts[0][3] = p.z-6
  }
  pass(124)
  assert.ok(!small.hit && !large.hit)
  pass(125)
  assert.ok(small.hit && !large.hit)
  assert.ok(wave.chips[0].vx<0 && wave.chips[0].vy>0)
  assert.equal(v.lost,0)
  pass(230)
  assert.ok(large.hit)
})

test('Rim, plume and lower flanks detach once, leaving a broken apron',()=>{
  const {wave,v,pass,parts} = field()
  assert.deepEqual(parts(),['volcano',...Array(5).fill('smoke')])
  pass(185)
  assert.ok(v.lost && !v.rubble.length)
  assert.equal(parts().filter(t=>t==='flank').length,11)
  assert.ok(!parts().includes('smoke'))
  assert.equal(wave.blocks.filter(c=>c.type==='smoke').length,5)
  const before = wave.blockIndex
  pass(185)
  assert.equal(wave.blockIndex,before)
  pass(260)
  assert.equal(wave.blockIndex,27)
  assert.equal(v.rubble.length,11)
  assert.ok(parts().every(t=>t==='talus' || t==='stone'))
  assert.ok(wave.chips.some(c=>c.type==='cinder'))
  assert.ok(wave.blocks.some(c=>c.vx<0) && wave.blocks.some(c=>c.vx>0))
  assert.ok(!wave.impacts.lava.mesh.visible)
  pass(300)
  assert.equal(wave.blockIndex,27)
})

test('A glancing pass opens only one side and a second, closer pass can finish it',()=>{
  const {p,v,wave,pass,parts} = field()
  p.x = v.x-36
  pass(260)
  assert.ok(v.lost && parts().includes('rim') && parts().includes('flank'))
  assert.ok(wave.blocks.filter(c=>c.type==='rim').every(c=>c.x<v.x && c.vx>0))
  p.x = v.x
  pass(260)
  assert.equal(v.rubble.length,11)
  assert.equal(wave.blockIndex,27)
})

test('The front follows the turn, respects altitude and does not break scenery at rest',()=>{
  const {p,v,pass} = field()
  pass(300,false,0)
  p.blocked = true
  pass(300)
  p.blocked = false
  p.air = 10
  pass(300)
  p.air = 0
  p.x = v.x-55
  p.z = v.z
  pass(300)
  assert.equal(v.lost,0)
  p.yaw = Math.PI/2
  pass(300)
  assert.ok(v.lost)
})

test('Motion reduction preserves the breach, pause freezes debris, era change clears it',()=>{
  const full=field(), low=field()
  full.pass(300)
  low.pass(300,true)
  assert.equal(full.v.lost,low.v.lost)
  assert.ok(low.wave.chipIndex<full.wave.chipIndex)
  assert.ok(Math.abs(low.wave.blocks[0].turn)<Math.abs(full.wave.blocks[0].turn))
  const time = full.wave.blocks[0].life
  full.pass(300,false,0,0)
  assert.equal(full.wave.blocks[0].life,time)
  full.world.refresh(full.p,6)
  assert.ok(full.wave.fragments.every(c=>!c.life))
  assert.ok(!full.world.at(full.p.x,full.p.z).vents)
  assert.ok(!full.wave.impacts.dust.mesh.visible)
})

test('Fractured rock has closed exterior and exposed interior faces with finite normals',()=>{
  for (const mesh of [volcanicGeometry.rim,volcanicGeometry.flank]) {
    const {position,cut,normal} = mesh.attributes
    assert.equal(cut.count,position.count)
    const edges = new Map()
    const point = i=>[position.getX(i),position.getY(i),position.getZ(i)].join()
    for (let i=0; i<position.count; i++) {
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99)
      const edge = [point(i),point(i%3===2 ? i-2 : i+1)].sort().join('|')
      edges.set(edge,(edges.get(edge)||0)+1)
    }
    assert.ok([...edges.values()].every(n=>n===2))
    assert.ok(cut.array.some(x=>x>2))
  }
})

test('Direct contact opens a local breach, ignores smoke and never emits a lost section twice',()=>{
 const {world,wave,v,p}=field()
 Object.assign(p,{x:v.x,z:v.z+v.w*.48,y:v.y+v.h,game:130,v:53})
 const hit=()=>strikeVent(world,v,p,0,-1,1,false)
 assert(!hit())
 p.y=v.y
 assert(hit())
 const count=wave.blockIndex
 assert(count>0 && count<22 && v.rubble.length)
 assert(!hit())
 assert.equal(wave.blockIndex,count)
 p.z=v.z-v.w*.48
 assert(hit() && wave.blockIndex>count)
})

test('A glancing pass through the volcanic crown leaves the flank standing',()=>{
 const {world,wave,v,p}=field()
 Object.assign(p,{x:v.x,z:v.z+v.w*.15,y:v.y-6+v.h*.88,game:130,v:53})
 assert(strikeVent(world,v,p,0,-1,.9,true))
 assert(wave.blocks.some(b=>b.type==='rim'))
 assert(!v.rubble.length&&!wave.blocks.some(b=>b.type==='flank'))
})
