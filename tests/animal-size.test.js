import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { World } from '../src/world.js'
import { animalScale, placeAnimals, roam } from '../src/wildlife.js'
import { drawAnimal } from '../src/animal-model.js'
import { swimmerHit } from '../src/animal-contact.js'
import { makeFlock, drawFlyer, brushFlyers } from '../src/pterosaur.js'

test('Spawn size has a modest mean increase, smaller individuals and a rare giant tail', () => {
  let total=0, small=0, large=0, giant=0
  for (let i=0;i<20000;i++) {
    const size=animalScale(i*.73,-i*13.17)
    assert.ok(size>=.74 && size<=3.2)
    total+=size
    if (size<1) small++
    if (size>2) large++
    if (size>3) giant++
  }
  assert.ok(total/20000>1.16 && total/20000<1.20)
  assert.ok(small>5000 && small<8000)
  assert.ok(large>300 && large<800)
  assert.ok(giant>10 && giant<120)
})

test('Land, lake, ocean and flock sizes are stable on reload, independent of movement', () => {
  const w=new World(new Scene())
  for (const [age,x,z] of [[3,0,0],[4,0,0],[4,0,-14688],[4,192,-20352]]) {
    const p={x,z}
    w.refresh(p,age)
    const sizes=()=>{
      const t=w.at(x,z)
      const herd=[...t.movers.filter(o=>o.type!=='person'),...t.swimmers??[]]
      assert.ok(herd.length)
      for (const o of herd) assert.equal(o.h,6*o.size)
      const birds=[...w.tiles.values()].flatMap(t=>t.flock??[])
      if (age===4) assert.ok(birds.length)
      return [...herd,...birds].map(o=>o.size)
    }
    const initial=sizes()
    assert.ok(initial.every(s=>s>0))
    assert.ok(new Set(initial).size>1)
    for (let i=0;i<60;i++) w.moveTraffic(p,i/60)
    assert.deepEqual(sizes(),initial)
    w.refresh({x:5000,z},age)
    w.refresh(p,age)
    assert.deepEqual(sizes(),initial)
  }
})

test('Giant legs stay grounded, with the torso, shadow and rotated hit box scaled together', () => {
  for (const age of [3,4]) {
    const tile={x:0,z:0,age,objects:[],movers:[]}
    const o={tile,type:'animal',x:0,z:0,offset:0}
    tile.movers.push(o)
    placeAnimals(tile)
    o.size=3
    o.yaw=Math.PI/2
    roam(o,0)
    assert.ok(Math.abs(o.w-19.2)<1e-6 && Math.abs(o.d-10.95)<1e-6)
    const feet=[]
    let shadow,body
    drawAnimal({put(type,x,y,z,w,h,d){
      if (type==='sandShadow') shadow=[w,d]
      if (type==='haunch' && !body) body=new Vector3(x,y,z).applyMatrix4(this.transform)
      if (type==='rock') feet.push(new Vector3(x,y,z).applyMatrix4(this.transform))
    }},o,true)
    assert.deepEqual(shadow,[18,27])
    assert.ok(body.y>9 && body.y<11)
    assert.equal(feet.length,4)
    assert.ok(Math.abs(Math.min(...feet.map(p=>p.y))-.72)<1e-6)
  }
})

test('A giant spanning a tile edge has one live collision reference which follows its return', () => {
  const w=new World(new Scene()), p={x:45,z:0}
  w.refresh(p,3)
  const o=w.at(0,0).movers[0], neighbour=w.at(50,0)
  Object.assign(o,{size:3,x:39,z:0,yaw:Math.PI/2})
  for(let i=0;i<3;i++) w.moveTraffic(p,0)
  assert.equal(neighbour.fringe.filter(a=>a===o).length,1)
  o.x=30
  w.moveTraffic(p,0)
  assert.ok(!neighbour.fringe.includes(o))
})

test('Contact reaches a giant flipper and wing beyond the original broad phase', () => {
  const w=new World(new Scene())
  w.refresh({x:0,z:-14688},4)
  const o=w.at(0,-14688).swimmers[0]
  Object.assign(o,{size:3,yaw:0,phase:0})
  let tip
  drawAnimal({put(type,x,y,z,width){
    if (type==='stone' && width>5 && x>0) tip=new Vector3(x+.9,y,z).applyMatrix4(this.transform)
  }},o,true)
  assert.ok(tip.x-o.x>14)
  const p={x:tip.x,y:tip.y-.8,z:tip.z+.25,v:14}
  assert.ok(swimmerHit(o,p,0,-1,.5))
  o.phase=Math.PI/.66
  assert.ok(!swimmerHit(o,{...p,y:0},0,-1,.5))

  const tile={landmarks:[['pterosaur',0,20,0,1,1,1,0xb35432,0]]}
  makeFlock(tile)
  const bird=tile.flock[0]
  Object.assign(bird,{size:3,yaw:0,beat:0})
  drawFlyer({put(type){
    if(type==='wingTip') tip=new Vector3(.48,.085,.55).applyMatrix4(this.transform)
  }},bird,true)
  assert.ok(tip.x>14)
  brushFlyers({tiles:[tile],pressure:w.pressure},{...p,x:tip.x,y:tip.y-.7,z:tip.z+.3},0,-1,.6,1,false)
  assert.ok(bird.gust?.direct)
})
