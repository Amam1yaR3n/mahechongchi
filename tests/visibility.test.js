import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Matrix4 } from 'three'
import { World } from '../src/world.js'
import { Batches } from '../src/graphics.js'
import { detailRange, moverRange, horizon, canopyRange } from '../src/visibility.js'
import { SIZE } from '../src/rules.js'

test('Crossing a tile edge keeps the same visible street trees, including crowns, on both axes', () => {
  const world = new World(new Scene())
  const matrix = new Matrix4()
  for (const axis of ['x','z']) for (const sign of [-1,1]) {
    const p = {x:0,z:0}
    const snapshot = offset => {
      p[axis]=sign*(SIZE/2+offset)
      world.refresh(p,0)
      world.draw(p,0)
      const tile=world.at(axis==='x'?sign*SIZE*2:0,axis==='z'?sign*SIZE*2:0)
      const tree=tile.objects.find(o=>o.type==='tree' && Math.hypot(o.x-p.x,o.z-p.z)<135)
      assert.ok(tree?.slots?.length>1)
      return tree.parts.map(([type,x,y,z],i)=>{
        const mesh=world.ground.types[type]
        mesh.getMatrixAt(tree.slots[i],matrix)
        assert.deepEqual(matrix.elements.slice(12,15),[x,y,z].map(Math.fround))
        return matrix.toArray()
      })
    }
    const before=snapshot(-.001)
    assert.deepEqual(snapshot(.001),before)
    assert.deepEqual(snapshot(-.001),before)
  }
  assert.ok(horizon < SIZE*2 && canopyRange <= SIZE && detailRange <= SIZE)
})

test('Cars on the near edge of a distant street keep their own fade and detail distances', () => {
  const world = new World(new Scene()), p={x:0,z:0}
  world.refresh(p,0)
  const tile=world.at(0,192)
  const o=tile.movers.find(o=>o.type==='car' && o.z===160)
  for(const t of world.tiles.values()) t.movers=[]
  tile.movers=[o]
  p.x=o.x
  function draw(distance) {
    p.z=o.z-distance
    world.refresh(p,0)
    world.draw(p,0)
    const box=world.traffic.types.box
    const bands=box.geometry.attributes.instanceBand
    return Array.from({length:box.count},(_,i)=>[bands.getX(i),bands.getY(i)])
  }
  const nearEdge=draw(124)
  assert.ok(nearEdge.length>0 && nearEdge.every(([,alpha])=>alpha===1))
  assert.deepEqual(draw(122),nearEdge)
  const fading=draw(moverRange-16)
  assert.ok(fading.length>0 && fading.every(([,alpha])=>alpha===.5))
  assert.equal(draw(moverRange).length,0)
  const blend=draw(70)
  assert.deepEqual(new Set(blend.map(([band])=>band)),new Set([detailRange,-detailRange]))
})

test('Visibility attributes survive batch growth and do not leak from scenery to traffic', () => {
  const scene=new Scene(), a=new Batches(scene), b=new Batches(scene)
  for (let i=0;i<270;i++) {
    a.band=i%2 ? detailRange : -detailRange
    a.opacity=.25
    a.put('box',i,0,0,1,1,1,0)
  }
  b.put('box',0,0,0,1,1,1,0)
  const data=batch=>batch.types.box.geometry.attributes.instanceBand
  for(let i=0;i<270;i++) {
    assert.equal(data(a).getX(i),i%2 ? detailRange : -detailRange)
    assert.equal(data(a).getY(i),.25)
  }
  assert.equal(data(b).getX(0),0)
  assert.equal(data(b).getY(0),1)
})
