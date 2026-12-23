import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { PressureWave } from '../src/pressure.js'
import { World } from '../src/world.js'
import { feedbackAt } from '../src/surface.js'

const sheet = { at: () => ({age:3,kind:'lake'}), height: () => 0, tiles: new Map() }
const p = { age:3, x:0, y:0, z:0, yaw:0, game:240, v:66, air:0, running:true }
const shoe = { footContact(out) { out.set(.25,0,-.5); return true } }

test('Cracks grow from the supporting sole, then fork only when the parent reaches a joint', () => {
  const { ice,cracks } = new PressureWave().impacts
  const slow = {...p,v:9,game:9}
  ice.foot(sheet,slow,shoe,true,.15,false)
  const {ends,pulse} = cracks.mesh.geometry.attributes
  const count = cracks.next
  assert(count>4)
  const joints = new Set()
  let forks = 0
  for (let i=0; i<count; i++) {
    const x = ends.getX(i), z = ends.getY(i), start = pulse.getX(i)
    assert(pulse.getY(i)>start)
    if (x!==.25 || z!==-.5) {
      assert(joints.has([x,z,start].join()))
      if (ends.getZ(i-1)!==x || ends.getW(i-1)!==z) forks++
    }
    joints.add([ends.getZ(i),ends.getW(i),pulse.getY(i)].join())
  }
  assert(forks>0)
  ice.foot(sheet,slow,shoe,false,.15,false)
  ice.foot(sheet,{...slow,air:1},shoe,true,.15,false)
  assert.equal(cracks.next,count)
})

test('Landing intensity controls reach and the landing foot does not duplicate the impact', () => {
  const pressure = new PressureWave(), {ice,cracks} = pressure.impacts
  function impact(force,reduced) {
    pressure.reset()
    ice.land(sheet,p,force,reduced)
    const {ends} = cracks.mesh.geometry.attributes
    const count = cracks.next
    ice.foot(sheet,p,shoe,true,1,reduced)
    assert.equal(cracks.next,count)
    let reach = 0
    for (let i=0; i<count; i++) reach = Math.max(reach,Math.hypot(ends.getZ(i),ends.getW(i)))
    return {count,reach}
  }
  const light = impact(.2,false), heavy = impact(1,false), reduced = impact(1,true)
  assert(heavy.reach>light.reach && heavy.reach>reduced.reach)
  assert(heavy.count>reduced.count && reduced.count>0)
})

test('The crack network stays on the ice at a river bank and clears on an era change', () => {
  const world = new World(new Scene()), {ice,cracks} = world.pressure.impacts
  const runner = {...p,z:-1820}
  world.refresh(runner,3,true)
  const surface = (x,z) => feedbackAt(world.at(x,z),x,z,3).id
  while (runner.x<90 && surface(runner.x+2,runner.z)==='ice') runner.x++
  assert(runner.x<90)
  ice.land(world,runner,1,false)
  const {ends,across} = cracks.mesh.geometry.attributes
  assert(cracks.next>0)
  for (let i=0; i<cracks.next; i++) {
    for (const side of [-1,1]) {
      const x = ends.getZ(i)+side*across.getZ(i), z = ends.getW(i)+side*across.getW(i)
      assert.equal(surface(x,z),'ice')
    }
  }
  world.refresh(runner,4)
  ice.land(world,{...runner,age:4},1,false)
  assert(!cracks.mesh.visible && !cracks.next)
})

test('The pressure front timestamps skipped intervals, stays fixed on release and outlasts the chips', () => {
  const pressure = new PressureWave(), {ice,cracks} = pressure.impacts
  for (const change of [{air:.5},{wall:{}},{blocked:true},{game:119},{age:4}])
    pressure.update(sheet,{...p,...change},.03,9,false)
  assert.equal(cracks.next,0)
  pressure.update(sheet,p,.05,10,false)
  const {ends,pulse} = cracks.mesh.geometry.attributes
  assert(cracks.next>0)
  assert(Math.abs(pulse.getX(0)-(pressure.time-5.6/p.v))<1e-6)
  const start = cracks.clock.value, old = ends.array.slice(0,4*cracks.next)
  pressure.update(sheet,p,0,10,false)
  assert.equal(cracks.clock.value,start)
  pressure.update(sheet,{...p,yaw:1},1.3,0,false)
  assert(!ice.mesh.visible && cracks.mesh.visible)
  assert.deepEqual(ends.array.slice(0,4*cracks.next),old)
  pressure.update(sheet,p,2.3,0,false)
  assert(!cracks.mesh.visible && !cracks.mesh.geometry.instanceCount)
  for (let i=0; i<80; i++) pressure.update(sheet,p,.03,12,false)
  assert.equal(cracks.mesh.geometry.instanceCount,ends.count)
  assert.equal(cracks.mesh.geometry.attributes.ends,ends)
})
