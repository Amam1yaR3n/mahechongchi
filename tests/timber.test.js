import { eaveHit } from '../src/eave.js'
import { breakTimber, pagodaHit } from '../src/timber.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world.js'
import { pace } from '../src/rules.js'
import { contact } from '../src/contact.js'
import { drawDamage } from '../src/pressure.js'
import { createMovement } from '../src/movement.js'
import { directSpeed } from '../src/impact-speed.js'

function town(age=2,landmark=false) {
  const world = new World(new Scene())
  const p = {age,x:0,z:-3,y:0,air:0,yaw:0}
  world.refresh(p,age)
  const tile = world.at(0,0)
  const o = tile.objects.find(a => a.type==='tower' && a.x===22.7 && a.z===(landmark ? -39.7 : -22.7))
  world.tiles = new Map([['0,0',tile]])
  tile.objects = [o]
  tile.movers = []
  const wave = world.pressure, heard = []
  function pass(game,reduced=false) {
    Object.assign(p,{game,v:pace(game).v})
    wave.update(world,p,1/60,1,reduced,kind => heard.push(kind))
  }
  function strike(reduced=false) {
    Object.assign(p,{x:o.x,z:o.z+o.d/2+.6,v:35})
    contact(world,o,p,0,-1,'z',.3,true,reduced)
  }
  return {world,wave,p,o,pass,strike,heard}
}

function remains(o) {
  const parts = []
  assert(drawDamage({put:(...a)=>parts.push(a)},o,false))
  return parts
}

test('The same pass lifts ancient tiles, opens the walls and breaks timber before modern floors', () => {
  const {wave,o,pass,heard} = town()
  pass(124)
  assert(!o.damage)
  pass(125)
  assert.equal(o.damage,1)
  assert(!o.hit)
  const tiles = wave.chips.filter(a => a.type==='pantile')
  assert(tiles.length>=12 && tiles.every(a => a.y>o.h-.1 && a.x<o.x))
  assert.equal(remains(o).filter(a=>a[0]==='wornRoof').length,1)
  assert.equal(wave.blockIndex,0)
  assert(tiles.every(c=>c.w<.7 && c.d<.9 && c.vy>0))
  assert.equal(o.brokenEaves,undefined)
  assert.equal(o.looseSide,3)
  assert.equal(eaveHit(o,{x:o.x-11,y:o.h,z:o.z},3,0)?.side,3)
  const n = wave.chipIndex
  pass(130)
  assert.equal(wave.chipIndex,n)
  pass(160)
  assert.equal(o.damage,2)
  assert(!o.hit)
  assert(remains(o).some(a => a[0]==='box' && a[5]>o.h*.9 && a[4]<1))
  pass(200)
  assert(o.hit && o.damage===3)
  assert(!remains(o).some(a => a[0]==='roofPanel' || a[0]==='eave'))
  assert(!wave.blocks.some(a=>a.type==='roofPanel'))
  assert(!remains(o).some(a=>a[0]==='wornRoof'))
  assert(!wave.impacts.sparks.mesh.visible && !wave.chips.some(a=>a.type==='shard'))
  pass(360)
  assert.deepEqual(heard,['tiles','timber','timberCollapse'])
  const modern = town(0)
  modern.pass(200)
  assert(!modern.o.hit && modern.o.damage===1)
})

test('Direct impact splits all pagoda levels about the contact line and exposes broken posts', () => {
  const {o,p,wave,world,strike} = town(2,true)
  const roofs = o.parts.filter(a => a[0]==='eave')
  strike()
  const rafters = wave.blocks.filter(c => c.type==='box' && c.h===.19 && c.d===.28)
  assert(o.hit && o.damage===3 && roofs.length>1)
  assert.equal(rafters.length,8*roofs.length)
  assert(rafters.every(c => c.w<5 && (c.x-p.x)*c.vx>=0 && c.vz<0 && c.vy>0))
  assert(wave.chips.some(c => c.type==='pantile' && c.bounce))
  assert(wave.chips.some(c => c.type==='box' && c.d>4*c.w))
  assert(wave.blocks.some(c => c.w>12 && c.h<1))
  assert(!wave.impacts.sparks.mesh.visible && wave.impacts.dust.mesh.visible)
  const posts = remains(o).filter(a => a[0]==='box' && a[7]===0xac2e21)
  assert.equal(posts.length,4)
  world.draw(p,0)
  assert(!world.traffic.types.roofPanel?.count)
  assert(world.traffic.types.pantile.count>0)
  const n = wave.chipIndex
  strike()
  assert.equal(wave.chipIndex,n)
  world.refresh(p,3)
  assert(wave.fragments.every(c => !c.life))
})

test('A high-speed pass may skip stages and reduced motion preserves the same collision result', () => {
  const normal = town(), quiet = town()
  normal.pass(480)
  quiet.pass(480,true)
  assert(normal.o.hit && quiet.o.hit)
  assert(normal.wave.chipIndex>quiet.wave.chipIndex && normal.wave.blockIndex>quiet.wave.blockIndex)
  assert(normal.wave.chips.some(c=>c.type==='pantile'))
  assert(quiet.wave.chips.some(c=>c.type==='pantile'))
  assert(Math.max(...normal.wave.blocks.map(c=>c.vy||0))>Math.max(...quiet.wave.blocks.map(c=>c.vy||0)))
  const chip = normal.wave.chips[0]
  const y = chip.y
  normal.wave.update(normal.world,normal.p,0,0,false)
  assert.equal(chip.y,y)
  normal.wave.update(normal.world,normal.p,.05,0,false)
  assert.notEqual(chip.y,y)
})

test('Temples outside town have one destructible roof and leave the other landmarks alone', () => {
  const world = new World(new Scene())
  const p = {age:2,x:0,z:-960,v:48}
  world.refresh(p,2)
  const tile = world.at(0,p.z), temple = tile.objects.find(o => o.type==='tower')
  assert(temple.landmark && temple.parts.some(a=>a[0]==='eave'))
  const ship = tile.ships.find(o=>o.type==='sailboat')
  assert(ship && tile.scenery.every(a=>!temple.parts.includes(a) && !ship.parts.includes(a)))
  Object.assign(p,{x:temple.x,y:temple.y,z:temple.z+5})
  contact(world,temple,p,0,-1,'z',.2,true,false)
  assert(!ship.hit && !ship.damage)
  assert(temple.hit && remains(temple).every(a=>a[0]!=='eave'))
  assert(world.pressure.chips.filter(a=>a.type==='pantile').every(a=>a.floor===temple.y))
})

test('A direct pass at the temple hits the narrowing upper storeys and finial at the right height', () => {
  const world=new World(new Scene()), p={x:32.27,z:-989.05,age:2,v:45}
  world.refresh(p,2)
  const o=world.at(p.x,p.z).objects.find(o=>o.type==='tower' && Math.abs(o.x-p.x)<.1)
  const spire=o.parts.find(a=>a[0]==='peak')
  const probe=(x,y)=>pagodaHit(o,{x:o.x+x,y,z:o.z+8},0,-16)
  assert(probe(0,o.y+o.h+2))
  assert(!probe(6,o.y+o.h+2))
  assert(probe(0,spire[2]) && !probe(2,spire[2]) && !probe(0,spire[2]+3))
  Object.assign(p,{y:spire[2],z:o.z+8})
  contact(world,o,p,0,-1,'z',16*probe(0,p.y).t,true,false,true)
  assert(o.hit && !probe(0,p.y))
  assert(world.pressure.chips.some(c=>c.y>=p.y && c.y<p.y+2 && Math.abs(c.z-o.z)<2))
})

test('Only an attached roof slope can catch a jump beyond the walls, including at its raised corners',()=>{
 const world=new World(new Scene())
 world.refresh({x:32,z:-989},2)
 const o=world.at(32,-989).objects.find(o=>o.type==='tower')
 const probe=(u,y,v,dz)=>eaveHit(o,{x:o.x+u,y:o.y+y,z:o.z+v},0,dz)
 assert(!probe(0,0,8.5,-1.5))
 assert(!probe(0,9.8,8.5,-1.1))
 assert(probe(8.12,8.5,9,-1.3))
 const hit=probe(0,7.9,8.5,-1.5)
 assert(hit.low && hit.side===0)
 o.damage=1
 o.brokenEaves=1
 assert(!probe(0,7.9,8.5,-1.5))
 assert.equal(probe(0,7.9,-8.5,1.5).side,2)
})

test('Skipping timber stages plays just one frame collapse and a direct hit cannot repeat it', () => {
  for (const reduced of [false,true]) {
    const instant = town(2,true)
    instant.pass(480,reduced)
    instant.pass(481,reduced)
    assert.deepEqual(instant.heard,['timberCollapse'])
    const partial = town()
    partial.pass(125,reduced)
    partial.strike(reduced)
    partial.pass(480,reduced)
    assert.deepEqual(partial.heard,['tiles'])
  }
})

test('The wave sweeps the eave in travel order and suspended tiles respect pause and collapse',()=>{
  for (const reduced of [false,true]) {
    const {world,wave,p,o,pass,strike} = town()
    pass(130,reduced)
    const tiles = wave.chips.filter(c=>c.life>0)
    assert(tiles.every(c=>c.type==='pantile') && !wave.blockIndex)
    assert(reduced ? tiles.length>=3 && tiles.length<=10 : tiles.length>=15)
    const early=tiles.reduce((a,b)=>a.delay<b.delay?a:b)
    const late=tiles.reduce((a,b)=>a.delay>b.delay?a:b)
    assert(early.z>late.z && late.delay-early.delay>.065)
    const y=late.y, delay=late.delay
    wave.update(world,p,0,0,reduced)
    assert.equal(late.delay,delay)
    wave.update(world,p,(early.delay+delay)/2,0,reduced)
    assert(early.spin!==0 && late.y===y && late.spin===0)
    world.draw(p,0)
    assert.equal(world.ground.types.wornRoof.count,1)
    assert.equal(world.traffic.types.pantile.count,tiles.length)
    strike(reduced)
    wave.update(world,p,.01,0,reduced)
    assert(o.hit && late.delay===0 && late.y>y)
    assert(!wave.fragments.some(c=>c.type==='roofPanel'))
  }
})

test('A direct eave strike clears only its side, without a single flying roof slab',()=>{
  const {world,wave,o} = town()
  breakTimber(wave,o,1,1,0,0,-1,36,false,{x:o.x,y:o.h,z:o.z+9,side:0})
  assert.equal(o.brokenEaves,1)
  assert.equal(remains(o).filter(a=>a[0]==='roofPanel').length,3)
  assert(!eaveHit(o,{x:o.x,y:o.h,z:o.z+11},0,-3))
  assert(wave.chips.some(c=>c.type==='pantile'))
  assert(wave.blocks.every(c=>!c.life || c.type==='box' && c.w<5))
  world.draw({x:o.x,z:o.z,y:0,age:2},0)
  assert.equal(world.ground.types.roofPanel.count,3)
})

test('Hitting the loosened eave still uses its own cutoff without shedding the same tiles twice',()=>{
  const {world,wave,o,p,pass} = town()
  pass(130)
  const n=wave.chipIndex
  Object.assign(p,{x:o.x-11,y:o.h,z:o.z,air:o.h,fall:0})
  const {move}=createMovement(p,world,{hit(){}},{materialHit(){}},{},false)
  assert(move(1,0,3,directSpeed.eave))
  assert.equal(o.brokenEaves,1<<3)
  assert(!o.hit && !o.tileSupport.attached)
  assert.equal(wave.chipIndex,n)
  assert.equal(remains(o).filter(a=>a[0]==='roofPanel').length,3)
})

test('Wind damage on one face survives strikes on other faces, with a separate gap for each',()=>{
  const {world,wave,o,p,pass}=town()
  pass(130)
  const {move}=createMovement(p,world,{hit(){}},{materialHit(){}},{},false)
  for(const s of [1,-1]) {
    Object.assign(p,{x:o.x,y:o.h,z:o.z+s*11,air:o.h,fall:0})
    for(let i=0;i<4;i++) assert(move(0,-s,.72))
    assert(!eaveHit(o,{x:o.x,y:o.h,z:o.z+s*11},0,-s*3))
    assert.equal(o.damage,1)
    assert(!o.hit && o.tileSupport.attached)
  }
  assert.equal(o.brokenEaves,5)
  world.draw(p,0)
  assert.equal(world.ground.types.wornPanel.count,1)
  assert.equal(world.ground.types.roofPanel.count,1)
  assert(!wave.fragments.some(c=>c.type==='roofPanel'))
})
