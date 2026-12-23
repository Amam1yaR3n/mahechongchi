import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { LIGHT, pace } from '../src/rules.js'
import { World } from '../src/world.js'
import { giantPose, strikeGiants } from '../src/giants/motion.js'

function encounter(type,age,z,x=0) {
  const w=new World(new Scene())
  w.refresh({x,z},age)
  const o=w.giants.filter(o=>o.type===type).sort((a,b)=>
    Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0]
  assert.ok(o,type)
  return {w,o}
}

function exercise(type,age,z,x=0) {
  test(type+' — direct hit, pressure, reduced motion, landing and rewind',()=>{
    for(const direct of [true,false]) for(const reduced of [false,true]) {
      const {w,o}=encounter(type,age,z,x)
      const pos=new Vector3().setFromMatrixPosition(giantPose(o,0).m)
      const p={x:pos.x,z:pos.z+35,y:pos.y-.85,age,yaw:0,game:360,v:79,air:0}
      if(direct) {
        assert.ok(strikeGiants(w,p,0,-1,70,reduced))
        assert.equal(strikeGiants(w,p,0,-1,70,reduced),false)
      } else w.pressure.update(w,p,.01,1,reduced)
      const f=o.flight
      assert.equal(f?.direct,direct)
      if(reduced) assert.equal(f.spin,false)
      w.pressure.update(w,p,f.duration/2,0,reduced)
      assert.ok(giantPose(o,w.pressure.time,reduced).m.elements[13]>pos.y)
      w.draw(p,0,0,0,reduced)
      for(const mesh of Object.values(w.traffic.types))
        assert.ok(mesh.instanceMatrix.array.subarray(0,16*mesh.count).every(Number.isFinite))
      const stamp=w.pressure.time
      w.pressure.update(w,p,0,2,reduced)
      assert.equal(stamp,w.pressure.time)
      w.pressure.update(w,p,f.duration/2+.001,0,reduced)
      assert.equal(o.flight,null)
      if(o.model.water) assert.ok(w.pressure.splashes.length)
      w.refresh(p,7)
      assert.equal(w.giants.length,0)
    }
  })
}

exercise('whale',0,-960)
test('Whale is present in each historic ocean, blow is passable',()=>{
  for(const age of [0,1,2]) {
    const {w,o}=encounter('whale',age,-960)
    assert.equal(o.z,-960)
    assert.equal(strikeGiants(w,{x:-6,z:-950,y:7,v:45},0,-1,22,false),false)
  }
})
exercise('octopus',1,-1056)
exercise('elephant',0,-384)
test('Herd has separate adults and calf',()=>{
  const {o}=encounter('elephant',2,-384)
  const group=o.tile.giants
  assert.ok(group.length>=3 && group.some(a=>a.size<1))
  assert.equal(new Set(group.map(a=>a.phase)).size,group.length)
})
exercise('banyan',2,-480)
test('Banyan roots sound once at launch; landing follows flight time and the current heading',()=>{
  for(const direct of [true,false]) for(const reduced of [true,false]) {
    const {w,o}=encounter('banyan',2,-480)
    w.giants=[o]
    const game=direct?150:219
    const p={x:o.x-(direct?0:8),y:o.y,z:o.z+(direct?3:26),age:2,game,v:pace(game).v,air:0,yaw:0}
    const events=[]
    const hear=(kind,d,side)=>{if(kind.startsWith('banyan'))events.push([kind,d,side])}
    const step=(dt,moved=0)=>w.pressure.update(w,p,dt,moved,reduced,hear)
    if(direct) {
      assert.ok(strikeGiants(w,p,0,-1,1,reduced,hear))
      assert.ok(!strikeGiants(w,p,0,-1,1,reduced,hear))
      assert.deepEqual(events,[['banyan',p.v,undefined]])
    } else {
      step(.01,1)
      assert.deepEqual(events,[['banyan',Math.hypot(8,26),8]])
    }
    const duration=o.flight.duration
    step(0)
    step(duration-.001)
    assert.equal(events.length,1)
    p.yaw=Math.PI
    p.x=o.x-6
    p.z=o.z
    p.y=o.y
    step(.002)
    assert.deepEqual(events[1],['banyanLand',6,-6])
    step(.1,1)
    assert.ok(o.fallen)
    assert.equal(events.length,2)
  }
})

test('An offscreen banyan does not replay its landing on return',()=>{
  const {w,o}=encounter('banyan',2,-480)
  const p={x:o.x,y:o.y,z:o.z+3,age:2,game:150,v:55.5,air:0,yaw:0}
  assert.ok(strikeGiants(w,p,0,-1,1,false))
  w.giants=[]
  w.pressure.update(w,p,o.flight.duration+1,0,false)
  w.giants=[o]
  const events=[]
  w.pressure.update(w,p,.016,0,false,k=>events.push(k))
  assert.ok(o.fallen)
  assert.deepEqual(events,[])
})
exercise('airliner',0,-768)
test('A low pass leaves clearance under the cabin',()=>{
  const {w,o}=encounter('airliner',0,-768)
  const p=new Vector3().setFromMatrixPosition(giantPose(o,0).m)
  assert.equal(strikeGiants(w,{x:p.x,z:p.z+6,y:o.y,v:50},0,-1,12,false),false)
})
exercise('wheel',0,-768,96)
exercise('freighter',0,-1152)
test('Freighter sheds independently rotating containers',()=>{
  const {w,o}=encounter('freighter',0,-1152)
  strikeGiants(w,{x:o.x,z:o.z+12,y:0,game:280,v:70},0,-1,24,false)
  const load=w.pressure.blocks.filter(item=>item.life)
  assert.ok(load.length>=30 && new Set(load.map(b=>b.turn)).size>25)
  assert.equal(o.unloaded,'all')
})
exercise('train',1,-192)
exercise('airship',1,-768)
exercise('bell',2,-192)
exercise('statue',2,-768)
exercise('dragonboat',2,-1152)
exercise('ankylosaur',4,-96)
exercise('mosasaur',4,-960)
exercise('triceratops',4,-192)
exercise('meteor',5,-192)
test('Meteor falls into reach before the wake deflects it',()=>{
  const {w,o}=encounter('meteor',6,-192)
  const p={x:o.x,z:o.z+46,y:o.y,age:6,v:90,game:360,yaw:0}
  w.pressure.update(w,p,.01,1,false)
  assert.ok(o.drop && !o.flight)
  const sky=giantPose(o,w.pressure.time).m.elements[13]
  w.pressure.update(w,p,o.delay*.9,1,false)
  assert.ok(o.flight && o.flight.y<sky-30 && o.flight.height>30)
})
exercise('rex',4,-288)

test('Water walls follow the same path with or without a breaching whale',async()=>{
  const {WaterWalls}=await import('../src/water-walls.js')
  const {w,o}=encounter('whale',0,-960)
  const p={x:0,z:-886,y:0,age:0,v:pace(LIGHT).v,yaw:0,game:LIGHT,air:0}
  const walls=new WaterWalls(), reference=new WaterWalls()
  const empty={at:w.at.bind(w),giants:[],pressure:w.pressure}
  const uniforms=wall=>Object.fromEntries(Object.entries(wall.u)
    .filter(([,u])=>typeof u.value==='number').map(([k,u])=>[k,u.value]))
  let airborne=0
  for(let i=0;i<84;i++) {
    const ds=p.v/60
    p.yaw=i>34?.18:0
    p.x+=Math.sin(p.yaw)*ds
    p.z-=Math.cos(p.yaw)*ds
    w.pressure.update(w,p,1/60,ds,false)
    if(o.flight) airborne++
    walls.update(w,p,1/60,ds)
    reference.update(empty,p,1/60,ds)
    assert.deepEqual(uniforms(walls),uniforms(reference))
    for(const name of ['position','across'])
      assert.deepEqual(walls.mesh.geometry.attributes[name].array,reference.mesh.geometry.attributes[name].array)
  }
  assert.ok(airborne>50 && walls.mesh.visible)
})

test('Forward sea wake lifts the whale early, leaving its launch arc independent of steering',()=>{
  const {w,o}=encounter('whale',0,-960)
  const p={x:0,z:-892,y:0,age:0,v:79,yaw:0,game:360,air:0}
  w.pressure.update(w,p,.01,1,false)
  assert.ok(o.flight && !o.flight.direct)
  const later=w.pressure.time+.45
  const m=giantPose(o,later).m
  assert.ok(m.elements[13]>10)
  p.yaw=Math.PI/2
  w.pressure.update(w,p,.45,1,false)
  assert.deepEqual(giantPose(o,w.pressure.time).m,m)
  const {w:reduced,o:other}=encounter('whale',0,-960)
  reduced.pressure.update(reduced,{...p,yaw:0},.01,1,true)
  assert.ok(!other.flight)
})

test('Wheel keeps rolling after landing, then stops with the cabins attached',()=>{
  const {w,o}=encounter('wheel',0,-768,96)
  const p={x:o.x,z:o.z+32,y:o.y,age:0,v:79,yaw:0,game:360,air:0}
  w.pressure.update(w,p,.02,1,false)
  w.pressure.update(w,p,o.flight.duration+.01,0,false)
  const {x,z,rotation}=o
  assert.ok(o.loose)
  w.pressure.update(w,p,.4,0,false)
  const distance=Math.hypot(o.x-x,o.z-z)
  assert.ok(distance>1)
  assert.ok(Math.abs(distance-19.54*Math.abs(o.rotation-rotation))<.001)
  w.pressure.update(w,p,1.2,0,false)
  assert.equal(o.roll,null)
})

test('The locomotive leads the derailment when struck at the front',async()=>{
  const {drawGiant}=await import('../src/giants/motion.js')
  const {w,o}=encounter('train',1,-192)
  const center=new Vector3().setFromMatrixPosition(giantPose(o,0).m)
  assert.ok(strikeGiants(w,{x:center.x-24,z:o.z+12,y:1,game:300,v:72},0,-1,24,false))
  const levels=[]
  drawGiant({put(type,x,y,z,width){
    if(type==='box' && width===4.51) levels.push(this.transform.elements[13])
  }},o,o.flight.duration*.2,false)
  assert.equal(levels.length,5)
  assert.ok(levels[0]>levels[1] && levels[1]>levels[2] && levels[2]===levels[4])
})

test('All seventeen debug routes meet real field objects without changing spawns',async()=>{
  const {encounters,approach}=await import('../src/debug.js')
  assert.equal(new Set(encounters.map(e=>e[1])).size,17)
  for(const entry of encounters){
    const w=new World(new Scene()),p=approach(entry)
    w.refresh(p,p.age,true)
    p.starting=true
    w.pressure.update(w,p,.1,0,false)
    assert.ok(!w.giants.some(o=>o.flight || o.drop!==undefined))
    p.starting=false
    let hit=false
    for(let i=0;i<105 && !hit;i++){
      const ds=p.v/60
      p.x+=Math.sin(p.yaw)*ds
      p.z-=Math.cos(p.yaw)*ds
      w.refresh(p,p.age)
      p.y=w.height(p.x,p.z)
      w.pressure.update(w,p,1/60,ds,false)
      hit=w.giants.some(o=>o.type===entry[1] && o.flight)
    }
    assert.ok(hit,entry[0])
  }
})
