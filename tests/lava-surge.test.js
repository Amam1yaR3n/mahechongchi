import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { PressureWave } from '../src/pressure.js'
import { faultDistance } from '../src/lava-surge.js'
import { GRAVITY } from '../src/terrain.js'
import { World } from '../src/world.js'

const plain = { at: () => ({kind:'plain',age:6}), height: () => 0, tiles: new Map() }
const runner = { age:6, x:0, y:0, z:0, yaw:0, air:0, v:66, game:240, running:true }

function run(wave,p,world=plain,reduced=false,steps=40,dt=1/60) {
  for (let i=0; i<steps; i++) {
    p.x += Math.sin(p.yaw)*p.v*dt
    p.z -= Math.cos(p.yaw)*p.v*dt
    p.y = world.height(p.x,p.z)
    wave.update(world,p,dt,p.v*dt,reduced)
  }
}

test('Only grounded supersonic runs over primordial crust can lift lava', () => {
  const wave = new PressureWave(), lava = wave.impacts.lava
  for (const patch of [{age:3},{age:5},{age:7},{game:119},{air:.1},{wall:{}},{blocked:true}]) {
    wave.reset()
    run(wave,{...runner,...patch})
    assert(!lava.mesh.visible && !lava.next)
  }
  run(wave,{...runner,game:120,v:52})
  assert(lava.mesh.visible && lava.next>0)
})

test('Jets originate on glowing faults, clear the runner and meet the slope under gravity', () => {
  const wave = new PressureWave(), lava = wave.impacts.lava
  const world = {...plain,height:(x,z) => .23*x-.05*z}
  run(wave,{...runner},world)
  const {vent,velocity} = lava.mesh.geometry.attributes
  assert(lava.next>0 && lava.next<vent.count)
  const sides = new Set()
  for (let i=0; i<lava.next; i++) {
    const x=vent.getX(i), y=vent.getY(i), z=vent.getZ(i), t=velocity.getW(i)
    assert(faultDistance(x,z)<.116)
    assert(Math.abs(y-world.height(x,z))<.0001)
    assert(Math.abs(x)>1.2 && x*velocity.getX(i)>0)
    sides.add(Math.sign(x))
    const h = y+(velocity.getY(i)-.5*GRAVITY*t)*t
    assert(Math.abs(h-world.height(x+t*velocity.getX(i),z+t*velocity.getZ(i)))<.0001)
  }
  assert.equal(sides.size,2)
})

test('A jet hits the near slope of a ridge even when it would clear the flat ground behind it', () => {
  const lava = new PressureWave().impacts.lava
  const ridge = {height:x => Math.max(0,12-2*Math.abs(x-6))}
  lava.erupt(ridge,2,4,0,1,0,0,-1,0,1,66,false)
  const {velocity} = lava.mesh.geometry.attributes
  let hits = 0
  for (let i=0; i<lava.next; i++) {
    const t = velocity.getW(i), x = 2+t*velocity.getX(i)
    const h = 4+t*(velocity.getY(i)-.5*GRAVITY*t)
    assert(Math.abs(h-ridge.height(x))<.0001)
    if (x<6) hits++
  }
  assert(hits>0)
})

test('Skipping several vent sites in a single frame keeps the same positions and eruption times', () => {
  const trace = (steps,dt) => {
    const wave = new PressureWave(), lava = wave.impacts.lava
    run(wave,{...runner,game:720,v:174},plain,false,steps,dt)
    const {vent} = lava.mesh.geometry.attributes
    assert(lava.next>0 && lava.next<vent.count)
    return vent.array.slice(0,lava.next*4)
  }
  const slow = trace(4,1/16), fast = trace(16,1/64)
  assert.equal(slow.length,fast.length)
  slow.forEach((v,i) => assert(Math.abs(v-fast[i])<.0001))
})

test('Release lets existing lava fall, pause freezes it and reaching space clears it', () => {
  const world = new World(new Scene()), wave = world.pressure, lava = wave.impacts.lava
  const p = {...runner}
  world.refresh(p,6)
  run(wave,p,world)
  const count = lava.next, before = lava.clock.value
  assert(count>0)
  wave.update(world,p,0,10,false)
  assert.equal(lava.clock.value,before)
  wave.update(world,p,.05,0,false)
  assert.equal(lava.next,count)
  wave.update(world,p,1.3,0,false)
  assert(!lava.mesh.visible && !lava.next)
  run(wave,p,world)
  assert(lava.mesh.visible)
  world.refresh(p,7)
  assert(!lava.mesh.visible && !lava.mesh.geometry.instanceCount)
})

test('Reduced motion limits the vents and height, and long runs reuse a fixed pool', () => {
  const wave = new PressureWave(), lava = wave.impacts.lava
  const {velocity,vent} = lava.mesh.geometry.attributes
  const sample = reduced => {
    wave.reset()
    run(wave,{...runner},plain,reduced)
    let max = 0
    for (let i=0; i<lava.next; i++) max = Math.max(max,velocity.getY(i))
    return {max,count:lava.next}
  }
  const normal = sample(false), reduced = sample(true)
  assert(reduced.count>0 && reduced.count<normal.count && reduced.max<normal.max)
  run(wave,{...runner,v:396,game:1440},plain,false,120,1/30)
  assert.equal(lava.mesh.geometry.instanceCount,vent.count)
  assert.equal(lava.glow.geometry.attributes.vent,vent)
})

test('The same fault throws larger, faster fans from Mach 1 through light speed to the final hold', () => {
  const lava = new PressureWave().impacts.lava
  const {velocity,shape} = lava.mesh.geometry.attributes
  let previous
  for (const speed of [52,66,79,101,134,174,285,396]) {
    lava.reset()
    lava.erupt(plain,2,0,-16,1,0,0,-1,0,1,speed,false)
    // Height when the runner is abreast of the vent matters more than
    // the apex, which is often well behind the camera at this point.
    const t = lava.lead(speed,false)/speed
    const height = t*(velocity.getY(0)-.5*GRAVITY*t)
    const radius = shape.getX(0)
    const spread = velocity.getX(0)
    if (previous) {
      assert(height>previous.height)
      assert(radius>previous.radius && spread>previous.spread)
      assert(lava.next>=previous.count)
    }
    previous = {height,radius,spread,count:lava.next}
  }
  assert(previous.height>7)
})

test('Fast pressure reaches outer faults without covering the centre or displacing older streams', () => {
  const wave = new PressureWave(), lava = wave.impacts.lava
  const {vent,velocity,shape} = lava.mesh.geometry.attributes
  const width = () => {
    let far = 0
    for (let i=0; i<lava.next; i++) {
      const x = vent.getX(i), z = vent.getZ(i)
      assert(Math.abs(x)>1.2 && x*velocity.getX(i)>0)
      assert(faultDistance(x,z)<.116)
      far = Math.max(far,Math.abs(x))
    }
    return far
  }
  run(wave,{...runner},plain,false,32,1/66)
  const early = width(), count = lava.next
  const snapshot = shape.array.slice(0,count*4)
  const fast = {...runner,game:1440,v:396}
  run(wave,{...fast},plain,false,32,1/396)
  assert(lava.next<vent.count && lava.next-count>count)
  assert(width()>early+3)
  assert.deepEqual(shape.array.slice(0,count*4),snapshot)
  const full = lava.next-count
  wave.reset()
  run(wave,fast,plain,true,32,1/396)
  assert(lava.next>0 && lava.next<full && width()<6)
})

test('At constant speed the front mixes one-sided gaps, low splashes and tall bursts', () => {
  const lava = new PressureWave().impacts.lava
  const {vent,velocity,shape} = lava.mesh.geometry.attributes
  const p = {...runner,game:720,v:174}
  let single = 0, uneven = 0, low = 0, tall = 0, detached = 0
  // Compare whole silhouettes just before passing, excluding loose drops.
  // A different seed or radius on every particle cannot satisfy this alone.
  for (let i=0; i<96; i++) {
    lava.reset()
    p.z = -i*4.4
    lava.front(plain,p,0,-1,lava.lead(p.v,false),0,false)
    let left = 0, right = 0
    for (let j=0; j<lava.next; j++) {
      if (shape.getW(j)<1) continue
      const t = Math.min(.18-vent.getW(j),velocity.getW(j))
      if (t<=0) continue
      const h = t*(velocity.getY(j)-.5*GRAVITY*t)
      if (vent.getX(j)<0) left = Math.max(left,h)
      else right = Math.max(right,h)
      if (h>5 && t-shape.getY(j)>.08) detached++
    }
    const top = Math.max(left,right)
    if (!top) continue
    if (!left || !right) single++
    else if (top>2*Math.min(left,right)) uneven++
    if (top<5) low++
    if (top>9) tall++
  }
  assert(single>=20 && uneven>=5)
  assert(low>=10 && tall>=10)
  assert(detached>=10)
})

test('Secondary bursts open later along hot faults, with different widths, angles and timing', () => {
  const lava = new PressureWave().impacts.lava
  const {vent,velocity,shape} = lava.mesh.geometry.attributes
  const delays = new Set(), widths = new Set(), counts = new Set()
  for (let z=0; z>-90; z-=.5) {
    if (faultDistance(2,z)>.08) continue
    lava.reset()
    lava.erupt(plain,2,0,z,1,0,0,-1,0,1,100,false)
    counts.add(lava.next)
    widths.add(shape.getX(0))
    const dx = vent.getX(1)-2, dz = vent.getZ(1)-z
    if (Math.hypot(dx,dz)<.01) continue
    assert(dx>=0 && Math.hypot(dx,dz)<1.7)
    assert(faultDistance(vent.getX(1),vent.getZ(1))<.11)
    assert(vent.getW(1)>vent.getW(0))
    assert.notEqual(velocity.getZ(0),velocity.getZ(1))
    delays.add(vent.getW(1))
    lava.reset()
    lava.erupt(plain,2,0,z,1,0,0,-1,0,1,100,true)
    for (let i=0; i<lava.next; i++) {
      assert.equal(vent.getX(i),2)
      assert.equal(vent.getZ(i),z)
    }
  }
  assert(delays.size>2 && widths.size>2 && counts.size>1)
})

test('Vent glow blends into scene depth and falls back to hardware occlusion in direct rendering', () => {
  const lava = new PressureWave().impacts.lava
  lava.erupt(plain,2,0,0,1,0,0,-1,0,1,100,false)
  const draws = [], renderer = {render: mesh => draws.push(mesh)}
  const depth = {}, material = lava.glow.material
  lava.render(renderer,{},depth)
  assert.deepEqual(draws,[lava.glow,lava.mesh])
  assert.equal(material.uniforms.depthMap.value,depth)
  assert(material.uniforms.soft.value && !material.depthTest)
  lava.render(renderer,{},null)
  assert(!material.uniforms.soft.value && material.depthTest)
  assert.equal(material.uniforms.depthMap.value,null)
})
