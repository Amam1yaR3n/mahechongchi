import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { ImpactWaves } from '../src/impact-waves.js'
import { FootSpray } from '../src/foot-spray.js'
import { kickProfile } from '../src/terrain-kick.js'

const shoe = new Vector3(12,0,15)
const p = { age:0, x:12.2, z:14.8, y:0, v:84, yaw:.29, running:true }
function ground(kind,age=0) {
  const tile = { x:0, z:0, kind, age }
  return { at: () => tile, height: () => 0 }
}

test('Age and actual surface choose the material before movement, with city markings only on asphalt', () => {
  const { terrain } = new ImpactWaves()
  for (const [age,kind,id] of [
    [0,'city','paving'], [1,'city','coal'], [2,'city','earth'],
    [0,'plain','grass'], [0,'forest','grass'], [4,'forest','jungle'], [4,'ridge','rock'],
    [0,'beach','wetSand'], [0,'desert','sand'], [3,'beach','snow'],
    [5,'plain','ash'], [5,'ridge','ash'], [6,'plain','basalt'],
  ]) {
    const world = ground(kind,age)
    terrain.reset()
    assert(terrain.strike(world,{...p,age},shoe,.84,false,false))
    assert.equal(terrain.profile.id,id)
    const mesh = terrain.group.children[0], g = mesh.geometry
    assert(g.drawRange.count > 0 && g.drawRange.count <= g.attributes.position.count)
    const flight = g.attributes.flight
    let left = false, right = false
    for (let i=0;i<g.drawRange.count;i++) {
      if (flight.getX(i)<0) left=true
      if (flight.getX(i)>0) right=true
    }
    assert(left && right)
  }
  assert.equal(kickProfile(ground('city'),0,14,0),null)
  for (const change of [{age:7},{wall:{}},{air:.1},{blocked:true}])
    assert(!terrain.strike(ground('plain'),{...p,...change},shoe,1,false,false))
  assert(!terrain.strike(ground('plain'),p,shoe,.15,false,false))
})

test('The sloping mark stops at the waterline and never follows the moving toe', () => {
  const { terrain } = new ImpactWaves()
  const world = { at: x => ({kind:x<12.7?'ridge':'sea'}), height: (x,z) => x*.2+z*.35 }
  assert(!terrain.strike(world,p,new Vector3(13,0,15),.8,false,false))
  assert(terrain.strike(world,p,shoe,.8,false,false))
  const mesh=terrain.group.children[0]
  mesh.updateMatrixWorld()
  const {position,flight}=mesh.geometry.attributes
  const point=new Vector3()
  for(let i=0;i<mesh.geometry.drawRange.count;i++){
    point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
    assert(point.x<12.7)
    if(!flight.getW(i)) assert(Math.abs(point.y-world.height(point.x,point.z))<.07)
  }
  terrain.follow({pushOffPoint(out){out.set(26,0,16)}},true)
  assert.equal(terrain.toe.x,26)
  assert.equal(mesh.position.x,shoe.x)
})

test('Low quality reduces debris, reduced motion keeps just the mark and repeated restarts reuse slots', () => {
  const impacts=new ImpactWaves(), { terrain }=impacts, world=ground('desert')
  const sizes=[]
  for (let i=0;i<9;i++){
    impacts.update(i*.57)
    assert(terrain.strike(world,p,shoe,.8,i===2,i!==0))
    const g=terrain.group.children[i%3].geometry
    sizes.push(g.drawRange.count)
    if(i===2) for(let k=0;k<g.drawRange.count;k++) assert.equal(g.attributes.flight.getW(k),0)
  }
  assert(sizes[0]>sizes[1] && sizes[1]>sizes[2])
  assert.equal(terrain.group.children.length,3)
  impacts.update(7)
  assert(!terrain.group.visible)
  impacts.reset()
  assert(!terrain.profile && terrain.age>1)
})

test('Sea, river and lake share one water patch and switch to a single ice strike when frozen', () => {
  const spray=new FootSpray(), { terrain,ice,cracks }=new ImpactWaves()
  const patch=spray.kick.mesh
  for(const kind of ['sea','river','lake']){
    const water=ground(kind)
    assert(spray.pushOff(water,p,shoe,.82,false,false))
    assert.equal(spray.kick.mesh,patch)
    assert.equal(spray.kick.kind,kind)
    assert(!terrain.strike(water,p,shoe,.82,false,false))
    const cold={...p,age:3}
    assert(!spray.pushOff(water,cold,shoe,.82,false,false))
    assert(terrain.strike(water,cold,shoe,.82,false,false))
    assert.equal(terrain.profile.id,'ice')
    const n=cracks.next
    assert(n>0 && ice.next>0 && !terrain.group.visible)
    ice.foot(water,cold,{footContact(v){v.copy(shoe);return true}},true,1,false)
    assert.equal(cracks.next,n)
    spray.reset()
  }
})
