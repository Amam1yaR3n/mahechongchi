import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AdditiveBlending, NoBlending, PerspectiveCamera, Scene, Vector3 } from 'three'
import { SceneLens, SpeedPass, Wake } from '../src/speed.js'
import { ImpactWaves } from '../src/impact-waves.js'
import { DeepSpace } from '../src/space.js'
import { Meteor } from '../src/meteor.js'
import { steerFlight } from '../src/observatory.js'
import { Effects } from '../src/effects.js'
import { MAX_SPEED, SPACE, pace } from '../src/rules.js'

function setup() {
  const camera = new PerspectiveCamera(88, 16 / 9, .062, 540)
  const hero = new Vector3(82000, 1, -74000)
  camera.position.copy(hero).add(new Vector3(0, 1.7, 9))
  const motion = { time: 1, distance: 100, strength: 1, wide: 1, rise: 0 }
  const p = { age: 0, yaw: 0 }
  const lens = new SceneLens()
  const update = () => {
    camera.updateMatrixWorld()
    return lens.update(camera, hero, p, motion)
  }
  const move = (ds) => {
    motion.time += 1 / 60
    motion.distance += ds
    if (p.age !== 7) {
      camera.position.z -= ds
      hero.z -= ds
    }
    return update()
  }
  return { camera, hero, p, lens, motion, update, move }
}

test('The travel-axis projection anchors the runner, tightens distant geometry and opens the near field', () => {
  const { camera, hero, update } = setup()
  const view = update()
  for (const z of [-24, 0, 2]) {
    const point = hero.clone().add(new Vector3(1.5, 0, z))
    const x = point.clone().project(view).x
    const normal = point.project(camera).x
    if (z < 0) assert(x < normal * .7)
    if (z === 0) assert(Math.abs(x - normal) < 1e-8)
    if (z > 0) assert(x > normal * 1.3)
  }
})

test('Peak speed keeps midground silhouettes larger on Earth than in the star field', () => {
  const { camera, hero, motion, p, update } = setup()
  motion.warp = 1
  const top = hero.clone().add(new Vector3(5, 5, -16))
  const foot = hero.clone().add(new Vector3(5, -1, -16))
  const height = view => top.clone().project(view).y - foot.clone().project(view).y
  const earth = height(update())
  const ordinary = height(camera)
  assert(earth > ordinary * .5 && earth < ordinary * .7)
  p.age = 7
  const space = height(update())
  assert(earth > space * 1.3)
})

test('Ground, sidewalls and sky share the projected travel direction through a banked turn', () => {
  const { camera, hero, lens, motion, update, p } = setup()
  camera.rotation.set(-.065, -.26, .038, 'YXZ')
  p.yaw = .31
  motion.warp = 1
  const view = update()
  const axis = new Vector3(Math.sin(p.yaw), 0, -Math.cos(p.yaw))
  const focus = lens.focus.clone().multiplyScalar(2).subScalar(1)
  assert(focus.x > .01 && focus.y > .01)
  for (const offset of [[3,-1,0], [-12,3,0], [7,28,0]]) {
    const start = hero.clone().add(new Vector3(...offset))
    const a = start.clone().project(view)
    const b = start.addScaledVector(axis, 42).project(view)
    const cross = (a.x-focus.x)*(b.y-focus.y) - (a.y-focus.y)*(b.x-focus.x)
    assert(Math.abs(cross) < 1e-9)
    assert(Math.hypot(b.x-focus.x, b.y-focus.y) < .15 * Math.hypot(a.x-focus.x, a.y-focus.y))
  }
  p.yaw = .21
  update()
  assert(lens.focus.x < .5)
})

test('The same pixel moves faster on a nearby object and follows a camera turn', () => {
  const { camera, hero, lens, p, update, move } = setup()
  const first = update()
  const world = hero.clone().add(new Vector3(4, 2, -20))
  const last = world.clone().project(first)
  p.yaw = .063
  camera.rotation.y = -.04
  const now = move(1.3)
  const projected = world.clone().project(now)
  assert(projected.clone().applyMatrix4(lens.reproject).distanceTo(last) < 1e-8)
  // Separate straight motion from rotation to measure parallax at equal NDC.
  const next = move(1.3)
  const travel = (z) => {
    const depth = hero.clone().add(new Vector3(0, 0, z)).project(next).z
    const pixel = new Vector3(.6, 0, depth)
    return pixel.x - pixel.applyMatrix4(lens.reproject).x
  }
  assert(travel(0) > travel(-35) * 4)
})

test('Freezing holds exposure, stopping clears it and projection changes invalidate history', () => {
  const { lens, p, update, move, camera } = setup()
  update()
  move(1)
  const frozen = lens.reproject.clone()
  const shutter = lens.exposure
  assert(shutter > 0)
  update()
  assert(lens.reproject.equals(frozen))
  assert.equal(lens.exposure, shutter)
  move(0)
  assert.equal(lens.exposure, 0)
  move(1)
  p.age++
  move(1)
  assert.equal(lens.exposure, 0)
  camera.aspect = .48
  camera.updateProjectionMatrix()
  move(1)
  assert.equal(lens.exposure, 0)
})

test('A slow frame at maximum speed keeps the shutter open, a teleport cuts it', () => {
  const { lens, p, motion, update } = setup()
  p.age = 7
  update()
  motion.time += .065
  motion.distance += MAX_SPEED * .065
  update()
  assert(lens.exposure > 0)
  motion.time += .065
  motion.distance += 100
  update()
  assert.equal(lens.exposure, 0)
})

test('World motion reprojects correctly while the space camera stays at the origin', () => {
  for (const pitch of [0, .7, -1.1]) {
    const { lens, p, hero, update, move } = setup()
    p.age = 7
    p.pitch = pitch
    const star = hero.clone().add(new Vector3(6, 2, -18))
    const previous = star.clone().project(update())
    star.z += 2.2*Math.cos(pitch)
    star.y -= 2.2*Math.sin(pitch)
    const current = star.project(move(2.2))
    assert(current.applyMatrix4(lens.reproject).distanceTo(previous) < 1e-8)
  }
})

test('Peak exposure samples the same scene, wake and actor frame without a sharp actor overlay', () => {
  const { camera, hero, p, motion } = setup()
  const scene = {}, actors = {}, draws = []
  const renderer = {
    domElement: { width: 800, height: 450 },
    setRenderTarget(target) { this.target = target },
    render(object) { draws.push([object, this.target]) },
    clearDepth() {},
  }
  const wake = new Wake(), pass = new SpeedPass(renderer, wake)
  Object.assign(motion, { warp: 1, tunnel: 1, pullback: 3, cool: 1 })
  pass.render(scene, actors, camera, hero, p, motion, 5, false)
  assert.deepEqual(draws, [
    [scene, pass.target], [pass.plane, pass.shortExposure], [wake.mesh, pass.shortExposure],
    [actors, pass.shortExposure], [pass.integrate, pass.rays], [pass.zoom, null],
  ])
  assert.equal(pass.integrate.material.uniforms.image.value, pass.shortExposure.texture)
  assert.equal(pass.zoom.material.uniforms.rays.value, pass.rays.texture)
  assert.equal(pass.u.cool.value, 0)
  draws.length = 0
  pass.render(scene, actors, camera, hero, p, motion, 5, true)
  assert.deepEqual(draws, [[scene, null], [wake.mesh, null], [actors, null]])
})

test('A rewind carries the last light into the chase view and keeps it separate from live stars', () => {
  const { camera, hero, p, motion } = setup()
  const scene = {}, actors = {}, draws = []
  const renderer = {
    domElement: { width: 390, height: 844 },
    setRenderTarget(target) { this.target = target },
    render(object) { draws.push([object, this.target]) },
    clearDepth() {},
  }
  const wake = new Wake(), pass = new SpeedPass(renderer, wake)
  const uniforms = pass.zoom.material.uniforms
  Object.assign(motion, { warp: 1, tunnel: .8, transit: .99, transitTime: -.02 })
  pass.render(scene, actors, camera, hero, p, motion, 5, false)
  assert.deepEqual(draws.at(-2), [pass.integrate, pass.departure])
  assert.equal(uniforms.rays.value, uniforms.afterglow.value)
  assert.equal(uniforms.afterglow.value, pass.departure.texture)
  const weight = pass.integrate.material.uniforms.frameWeight
  assert.equal(weight.value, 1)
  motion.time += 1 / 60
  motion.transitTime += 1 / 60
  pass.render(scene, actors, camera, hero, p, motion, 5, false)
  assert(weight.value > 0 && weight.value < 1)
  draws.length = 0
  p.age++
  Object.assign(motion, { strength: 0, cool: 0, warp: 0, tunnel: 0, transit: .8, transitTime: .15 })
  pass.render(scene, actors, camera, hero, p, motion, 5, false)
  assert.deepEqual(draws, [
    [scene, pass.target], [pass.plane, pass.shortExposure], [wake.mesh, pass.shortExposure],
    [actors, pass.shortExposure], [pass.zoom, null],
  ])
  assert.deepEqual(pass.zoom.material.uniforms.rift.value.toArray(), [.15, .8])
  for (const reduced of [true, false]) {
    draws.length = 0
    if (!reduced) motion.transit = 0
    pass.render(scene, actors, camera, hero, p, motion, 5, reduced)
    assert.deepEqual(draws, [[scene, null], [wake.mesh, null], [actors, null]])
  }
  p.age = 7
  Object.assign(motion, { strength: 1, warp: 1, tunnel: .8, transit: 1, transitTime: 0 })
  pass.render(scene, actors, camera, hero, p, motion, 5, false)
  assert.deepEqual(draws.at(-2), [pass.integrate, pass.rays])
  assert.equal(weight.value, 1)
  assert.notEqual(uniforms.rays.value, uniforms.afterglow.value)
  assert.equal(uniforms.afterglow.value, pass.departure.texture)
})

test('The sonic front finishes even after the shutter closes, leaving the runner sharp', () => {
  const { camera, hero, p, motion } = setup()
  const scene = {}, actors = {}, draws = []
  const renderer = {
    domElement: { width: 390, height: 844 },
    setRenderTarget() {},
    render(object) { draws.push(object) },
    clearDepth() {},
  }
  const wake = new Wake(), pass = new SpeedPass(renderer, wake)
  Object.assign(motion, { strength: 0, cool: 0, warp: 0, tunnel: 0, target: 120,
    charge: 0, release: .25, eventAge: .5, reverse: 0 })
  const render = reduced => {
    draws.length = 0
    pass.render(scene, actors, camera, hero, p, motion, 5, reduced)
    assert.equal(draws.at(-1), actors)
  }
  render(false)
  assert.equal(draws.at(-2), pass.zoom)
  assert.equal(pass.zoom.material.uniforms.release.value, .25)
  assert.equal(pass.zoom.material.uniforms.tier.value, 1)
  render(true)
  assert(!draws.includes(pass.zoom))
  motion.release = 0
  render(false)
  assert(!draws.includes(pass.zoom))
  motion.launch = .8
  motion.launchAge = .12
  motion.boom = .9
  render(false)
  assert.equal(draws.at(-2), pass.zoom)
  assert.deepEqual(pass.zoom.material.uniforms.launch.value.toArray(), [.12, .8])
  const wave = pass.zoom.material.uniforms.boom.value
  assert.equal(wave.z, .9)
  assert(wave.y > pass.u.center.value.y)
  motion.boom = 0
  render(false)
  assert.equal(wave.z, 0)
  render(true)
  assert(!draws.includes(pass.zoom))
})

test('Air impulses only distort scenery before exposure and leave the dust and runner clear', () => {
  const { camera, hero, p, motion } = setup()
  const scene = {}, actors = {}, draws = []
  const renderer = {
    domElement: { width: 391, height: 845 },
    setRenderTarget(target) { this.target = target },
    render(object) { draws.push([object, this.target]) },
    clearDepth() {},
  }
  const wake = new Wake(), air = new ImpactWaves()
  const pass = new SpeedPass(renderer, wake, null, air)
  const render = reduced => pass.render(scene, actors, camera, hero, p, motion, 5, reduced)
  air.hit({ type: 'car', x: 7, z: -21 }, 1, 0, 0, -1, 6, 60, false)
  render(false)
  assert.deepEqual(draws, [
    [scene, pass.target], [air.mesh, air.field], [pass.plane, null],
    [air.dust.mesh, null], [wake.mesh, null], [actors, null],
  ])
  assert.deepEqual([air.field.width, air.field.height], [196, 423])
  assert.equal(pass.u.airFlow.value, air.field.texture)
  assert.equal(air.u.sceneDepth.value, pass.target.depthTexture)
  draws.length = 0
  render(true)
  assert.deepEqual(draws.map(([item]) => item), [scene, air.dust.mesh, wake.mesh, actors])
  draws.length = 0
  air.update(.61)
  render(false)
  assert(!pass.u.hasAirFlow.value && !draws.some(([item]) => item === air.mesh))
  assert(air.dust.mesh.visible)
})

test('Fast lava streaks blend across frames and do not carry through to live stars', () => {
  const {camera, hero, p, motion} = setup()
  const renderer = {
    domElement: {width:800,height:450},
    setRenderTarget() {}, clearDepth() {}, render() {},
  }
  const pass = new SpeedPass(renderer,new Wake())
  const draw = () => {
    pass.render({}, {}, camera, hero, p, motion, 5, false)
    return pass.integrate.material.uniforms.frameWeight.value
  }
  p.age = 6
  Object.assign(motion,{warp:1,tunnel:1})
  assert.equal(draw(),1)
  motion.time += 1/60
  const weight = draw()
  assert(weight>0 && weight<1)
  assert.equal(draw(),0)
  motion.time += 1/30
  assert(Math.abs(draw()-(1-(1-weight)**2))<1e-6)
  p.age = 7
  motion.time += 1/60
  assert.equal(draw(),1)
  assert.equal(pass.zoom.material.uniforms.rays.value,pass.rays.texture)
})

test('Stars and planets stay out of the long exposure and clear on the next Earth frame', () => {
  const { camera, hero, p, motion } = setup()
  const scene = new Scene(), actors = {}, draws = []
  const sky = new DeepSpace().update(camera, 450, 0, 6, 0)
  new Effects(scene)
  assert.ok(sky.children.some(o => o.isPoints))
  assert.ok(!scene.children.some(o => o.isPoints || o.isLineSegments))
  const renderer = {
    domElement: { width: 800, height: 450 }, autoClear: true, target: null,
    setRenderTarget(target) { this.target = target },
    render(object, view) {
      if (!this.target) draws.push([object, view, this.autoClear])
    },
    clearDepth() {},
  }
  const pass = new SpeedPass(renderer, new Wake())
  p.age = 7
  const air = pass.zoom.material.uniforms.slipstream.value
  Object.assign(motion, { warp: 1, tunnel: 1, cool: 1, slipstream: .4, surge: .8 })
  for (const mode of ['running', 'stopped', 'reduced']) {
    draws.length = 0
    if (mode === 'stopped') motion.warp = motion.tunnel = motion.strength = 0
    pass.render(scene, actors, camera, hero, p, motion, 5, mode === 'reduced', sky)
    assert.deepEqual(draws[0], [sky, camera, true])
    assert.equal(air.y + air.z, 0)
    const output = mode === 'running' ? pass.zoom : mode === 'stopped' ? pass.plane : scene
    assert.equal(draws[1][0], output)
    assert.equal(draws[1][2], false)
    if (output !== scene) assert.equal(output.material.blending, AdditiveBlending)
    assert.equal(renderer.autoClear, true)
  }
  p.age = 0
  for (const warp of [0, 1]) {
    draws.length = 0
    motion.warp = warp
    pass.render(scene, actors, camera, hero, p, motion, 5, false)
    assert.equal(draws[0][0], warp ? pass.zoom : pass.plane)
    assert.deepEqual([air.y, air.z], [.4, .8])
    assert.equal(draws[0][0].material.blending, NoBlending)
  }
})

test('The galactic band crosses a populated sky in every direction and parallax reuses its stars', () => {
  const { camera } = setup()
  const sky = new DeepSpace()
  const scene = sky.update(camera, 720, 0, 0, 1)
  const belt = scene.children.find(o => o.material.uniforms.field)
  assert.equal(belt.material.uniforms.zoom,sky.uniforms.zoom)
  assert.equal(belt.material.uniforms.reveal,sky.uniforms.reveal)
  assert(!('offset' in belt.material.uniforms || 'altitude' in belt.material.uniforms))
  const stars = scene.children.find(o => o.isPoints)
  // The looping sky may carry star points, never a second set of planets.
  const drifting = scene.children.filter(o => o.material?.uniforms.offset === sky.uniforms.offset)
  assert.equal(drifting.length,1)
  assert.equal(drifting[0],stars)
  const { position, shine } = stars.geometry.attributes
  const sectors = Array(12).fill(0)
  let nearby = 0
  for (let i = 0; i < position.count; i++) {
    if (shine.getZ(i)) { nearby++; continue }
    // Count the fixed stars within a narrow strip around the horizon.
    if (Math.abs(position.getY(i)) > 24) continue
    const angle = Math.atan2(position.getX(i), -position.getZ(i))
    sectors[Math.floor((angle / (2*Math.PI) + .5)*sectors.length) % sectors.length]++
  }
  assert.ok(nearby > 0 && nearby < position.count / 2)
  assert.ok(Math.min(...sectors) > 300)
  assert.ok(Math.max(...sectors) > 3*Math.min(...sectors))
  assert.equal(sky.uniforms.reveal.value, 0)
  const version = position.version
  for (let i = 0; i < 6000; i++) sky.update(camera, 720, 0, MAX_SPEED/30, 0)
  assert.equal(sky.uniforms.reveal.value, 1)
  assert.ok(sky.uniforms.offset.value.y < 0 && sky.uniforms.offset.value.y > -2)
  assert.equal(stars.geometry.attributes.position, position)
  assert.equal(position.version, version)
  sky.reset()
  assert.equal(sky.uniforms.offset.value.length(), 0)
})

test('Distant crescents stay on the sky through travel and restart without occupying collision slots', () => {
  const sky=new DeepSpace()
  const layer=sky.distantWorlds
  assert(layer.visible && layer.parent===sky.scene)
  assert.deepEqual(Object.keys(layer.material.uniforms).sort(),['reveal','zoom'])
  assert.equal(layer.material.uniforms.zoom,sky.uniforms.zoom)
  assert.equal(layer.material.uniforms.reveal,sky.uniforms.reveal)
  assert(sky.director.systems.every(s=>s.mesh!==layer && s.mesh.renderOrder>layer.renderOrder))
  const {style,direction}=layer.geometry.attributes
  assert(style.count>0 && style.count===direction.count)
  for (let i=0;i<style.count;i++) assert(style.getX(i)>0 && style.getX(i)<.035)
  const {camera}=setup()
  const bearings=direction.array.slice()
  for (const yaw of [0,1.2,-2.8]) {
    camera.rotation.y=-yaw
    sky.update(camera,720,yaw,42000,0)
    assert.deepEqual(direction.array,bearings)
  }
  sky.reset()
  assert(layer.visible && layer.parent===sky.scene)
  assert.equal(sky.distantWorlds,layer)
})

// The midpoint of a ribbon section is a world point relative to its
// floating origin, before perspective or the foreground exposure.
function trailPoint(meteor, i) {
  const a = meteor.coords
  return new Vector3().fromBufferAttribute(a,2+2*i)
    .lerp(new Vector3().fromBufferAttribute(a,3+2*i),.5).add(meteor.mesh.position)
}

test('A meteor follows the runner in 3D and leaves the star field outside the speed pass', () => {
  const {camera, hero, p, motion} = setup(), sky = {}, draws = []
  const renderer = { autoClear: true, render(object) { draws.push(object) } }
  const pass = new SpeedPass(renderer, new Wake())
  Object.assign(p,{age:7, v:900})
  Object.assign(motion,{flight:1, fusion:1, drive:1, range:190, flowDistance:0})
  camera.position.copy(hero).add(new Vector3(70,60,190))
  camera.lookAt(hero)
  camera.updateMatrixWorld()
  const draw = () => {
    draws.length = 0
    pass.render({}, {}, camera, hero, p, motion, 5, false, sky)
    assert.deepEqual(draws,[sky, pass.meteor.mesh])
    assert(renderer.autoClear)
  }
  draw()
  const xy = pass.meteor.coords
  assert(trailPoint(pass.meteor,0).distanceTo(hero)<1e-6)
  assert(trailPoint(pass.meteor,60).distanceTo(camera.position)<hero.distanceTo(camera.position))
  const mid = trailPoint(pass.meteor,60)
  camera.position.x += 30
  camera.updateMatrixWorld()
  draw()
  assert(trailPoint(pass.meteor,60).distanceTo(mid)<1e-5)
  const end = xy.count-1
  const before = xy.getX(end)
  for(let i=0;i<10;i++) {
    p.yaw+=.025
    motion.distance+=p.v/60
    draw()
  }
  assert(Math.abs(xy.getX(end)-before)>.005)
  motion.distance+=300
  draw()
  assert(xy.array.every(Number.isFinite))
})

test('Each round opens with fresh encounters and the first flight begins at the rings', () => {
  const {camera, hero, p, motion} = setup()
  const rig = new DeepSpace().director
  Object.assign(p,{age:7, running:true, v:730, pitch:0})
  Object.assign(motion,{fusion:1, flight:1, drive:1})
  const flight = seed => {
    rig.reset(seed)
    const sequence = []
    for (let i=0; i<700*10 && sequence.length<45; i++) {
      motion.spaceTime = i/10
      rig.place(camera,hero,p,motion,p.v/10,false)
      if (sequence.length===rig.serial) continue
      const system=rig.systems.find(s=>s.live && s.start===rig.distance)
      assert(system && system.bodies[0].w>0)
      // Every visible companion of a planet must be a real target.
      const spheres=system.bodies.filter(body=>body.w>0)
      assert.deepEqual(spheres,system.targets.map(target=>target.bodies[0]))
      if (!sequence.length) assert(system.ringed && system.opacity===0)
      assert(!sequence.slice(-4).includes(system.index))
      sequence.push(system.index)
      if (sequence.length%9===0) assert.equal(new Set(sequence.slice(-9)).size,9)
    }
    assert.equal(sequence.length,45)
    return sequence
  }
  const first=flight(13)
  assert.deepEqual(first,flight(13))
  assert.notDeepEqual(first,flight(17))
})

test('The opening rings and next planet grow from points before their close passes', () => {
  const { camera, hero, p, motion } = setup()
  const rig = new DeepSpace().director
  rig.reset(19)
  Object.assign(p,{age:7, running:true, v:680, pitch:0})
  Object.assign(motion,{spaceTime:8, fusion:1})
  const diameters = [[],[]]
  for (let frame=0; frame<12*60; frame++) {
    rig.place(camera,hero,p,motion,p.v/60,false)
    for (const [i,samples] of diameters.entries()) {
      const system=rig.systems[i]
      // A shattered planet returns its slot immediately to the next encounter.
      if (!system.live || system.index!==[1,0][i] || rig.distance-system.start>system.range-3) continue
      const body=system.bodies[0]
      const gap=system.eye.clone().sub(body).length()
      const pixels=648*body.w/(Math.tan(camera.fov*Math.PI/360)*gap)
      if (samples.length) {
        assert(pixels>samples.at(-1) && pixels<1.09*samples.at(-1))
        if (pixels>8) assert.equal(system.opacity,1)
      }
      samples.push(pixels)
    }
    if (frame===100) {
      const before=rig.systems[0].eye.clone()
      rig.place(camera,hero,p,motion,0,false)
      assert(rig.systems[0].eye.equals(before))
    }
  }
  for (const samples of diameters) {
    assert(samples.length>90 && samples[0]<4 && samples.at(-1)>120)
  }
})

test('Long runs keep the meteor in frame and return to chase view after impact or steep turns', () => {
  const { camera, hero, p, motion } = setup()
  const sky = new DeepSpace(), rig = sky.director, meteor = new Meteor()
  Object.assign(p, { running:true, age:7, pitch:0, climb:0, turn:0, v:740 })
  Object.assign(motion, { fusion:1, flight:1, drive:1 })
  const rocks = sky.rocks.geometry.attributes.rock
  const previous = camera.quaternion.clone()
  const point = new Vector3()
  for (let i=0; i<1800; i++) {
    camera.aspect = i<900 ? 16/9 : 9/16
    const t = i/30
    const input = { turn: t<13 ? 0 : Math.sin(t), climb:t<13 ? 0 : Math.cos(t*.54) }
    steerFlight(p, input, 1/30, rig.controlsLocked)
    motion.spaceTime = t
    motion.distance += p.v/30
    rig.place(camera,hero,p,motion,p.v/30,false)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    sky.update(camera,720,p.yaw,p.v/30,0)
    point.copy(hero).project(camera)
    assert(Math.abs(point.x)<.96 && Math.abs(point.y)<.96)
    if (!rig.pass.cinematic) assert(camera.getWorldDirection(point).dot(rig.velocity)>.75)
    if (i && i!==900) assert(previous.angleTo(camera.quaternion)<.16)
    previous.copy(camera.quaternion)
    meteor.update(camera,hero,p,motion,false)
    assert(meteor.coords.array.every(Number.isFinite))
    assert.equal(sky.rocks.visible,rig.pass.descent<.999)
    assert.equal(camera.userData.vista,rig.pass)
    assert.equal(sky.rocks.geometry.attributes.rock,rocks)
  }
  assert(rig.serial>=5 && rig.serial<=8)
  sky.reset()
  assert.equal(rig.position.length(),0)
  assert.equal(rig.serial,0)
  assert(rig.systems.every(s=>!s.mesh.visible))
})

test('Coasting through the rings bends the path and lets the meteor recede in the frame', () => {
  const {camera,hero,p,motion} = setup()
  const rig = new DeepSpace().director, meteor = new Meteor()
  Object.assign(motion,{fusion:1,drive:1,spaceTime:12})
  Object.assign(p,{age:7,game:SPACE+8,running:true,v:680,pitch:0,yaw:0,turn:0,climb:0})
  for (const aspect of [16/9,9/19]) for (const reduced of [false,true]) {
    rig.reset(19)
    meteor.reset()
    camera.aspect=aspect
    const start=hero.clone()
    let bend=0, travel=0, rise=0, depth=0
    for (let i=0; rig.distance<12.4; i++) {
      rig.place(camera,hero,p,motion,p.v/60,reduced)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      meteor.update(camera,hero,p,motion,reduced)
      const head=trailPoint(meteor,0).project(camera)
      const tail=trailPoint(meteor,90).project(camera)
      if (!i) start.copy(head)
      assert(Math.abs(head.x)<.5 && head.y<0 && tail.y<head.y)
      assert(tail.z<head.z)
      bend=Math.max(bend,rig.position.x)
      travel=Math.max(travel,head.x-start.x)
      rise=Math.max(rise,head.y-start.y)
      depth=Math.max(depth,camera.position.distanceTo(hero)/rig.pass.range)
    }
    if (reduced) assert(bend+travel+rise<1e-6)
    else assert(bend>.15 && travel>.1 && rise>.1 && depth>1.25)
    // Afterwards the pilot is flying straight again, even though the
    // camera can still be travelling sideways across the flight line.
    assert(Math.abs(rig.velocity.x)<.02)
    if (reduced) assert(Math.abs(hero.clone().project(camera).x)<1e-6)
  }
})

test('In open space the camera glides across a steady course independently of frame rate', () => {
  const { camera, hero, p, motion } = setup()
  const rig = new DeepSpace().director
  Object.assign(p,{age:7,game:SPACE+12,v:680,running:true,pitch:0})
  Object.assign(motion,{fusion:1,spaceTime:12})
  const coast = fps => {
    rig.reset(19)
    rig.next = Infinity // Isolate uninterrupted flight without any attractors.
    const samples = []
    for (let i=1; i<=fps*10; i++) {
      rig.place(camera,hero,p,motion,p.v/fps,false)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const head = hero.clone().project(camera)
      assert(Math.abs(head.x)<.3 && head.y<0)
      if (i%fps===0) samples.push(head)
    }
    assert.equal(rig.position.x,0)
    assert.equal(rig.position.y,0)
    const spread = axis => {
      const values = samples.map(head=>head[axis])
      return Math.max(...values)-Math.min(...values)
    }
    assert(spread('x')>.22 && spread('y')>.11)
    const held = camera.position.clone()
    rig.place(camera,hero,p,motion,0,false)
    assert(camera.position.equals(held))
    return samples
  }
  const low = coast(30), high = coast(120)
  assert(low.every((point,i)=>point.distanceTo(high[i])<1e-6))
})

test('Open turns lead the camera without losing the meteor on a narrow screen', () => {
  const {camera,hero,p,motion} = setup()
  const rig = new DeepSpace().director
  Object.assign(motion,{fusion:1,spaceTime:12})
  for (const aspect of [16/9,.46]) {
    camera.aspect=aspect
    Object.assign(p,{age:7,game:SPACE+12,v:680,running:true,yaw:0,pitch:0,turn:0,climb:0})
    rig.reset(19)
    rig.next = Infinity
    for (let i=0; i<600; i++) {
      const turn = i<60 ? 0 : Math.sign(Math.sin((i-60)/36))
      const climb = i<120 ? 0 : Math.sign(Math.cos(i/21))
      steerFlight(p,{turn,climb},1/30)
      rig.place(camera,hero,p,motion,p.v/30,false)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const head = hero.clone().project(camera)
      assert(Math.max(Math.abs(head.x),Math.abs(head.y))<.85)
      if (i===100) assert(camera.getWorldDirection(new Vector3()).angleTo(rig.velocity)>.3)
    }
  }
})

test('Climbing, diving and banked turns move through the same fixed ring system', () => {
  for (const sign of [-1,1]) {
    const { camera, hero, p, motion } = setup()
    const sky = new DeepSpace(), rig = sky.director, meteor = new Meteor()
    Object.assign(p,{age:7, running:true, v:600, pitch:0, climb:0, turn:0})
    Object.assign(motion,{spaceTime:6, fusion:1, flight:1, drive:1})
    const tick = (turn,climb) => {
      const moved = p.running ? p.v/60 : 0
      steerFlight(p,{turn,climb},1/60)
      motion.distance += moved
      motion.spaceTime += moved/p.v
      rig.place(camera,hero,p,motion,moved,false)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      sky.update(camera,720,p.yaw,moved,0)
      meteor.update(camera,hero,p,motion,false)
    }
    tick(0,0)
    const first = rig.systems[0], origin = first.origin.clone()
    for(let i=0; i<32; i++) tick(.45,sign)
    assert(p.turn>0 && sign*p.pitch>.4)
    assert(rig.position.x>0 && sign*rig.position.y>.04)
    assert(sign*sky.uniforms.altitude.value>0)
    assert(sign*meteor.path[6].y<0)
    assert.deepEqual(first.origin,origin)
    for(let i=0; i<90; i++) tick(0,0)
    const pitch = p.pitch, yaw = p.yaw
    for(let i=0; i<30; i++) tick(0,0)
    assert(Math.abs(p.pitch-pitch)+Math.abs(p.yaw-yaw)<.0001)
    const position = rig.position.clone()
    p.running=false
    for (let i=0; i<30; i++) tick(1,1)
    assert.deepEqual(rig.position,position)
    p.running=true
    for(let i=0; i<80; i++) tick(0,-sign)
    assert(sign*p.pitch<0)
  }
})

test('Reduced motion retains two-axis control without banking or near ice', () => {
  const { camera, hero, p } = setup(), sky = new DeepSpace()
  Object.assign(p,{turn:0, climb:0, pitch:0, v:620, running:true})
  for (let i=0; i<24; i++) {
    steerFlight(p,{turn:-.6,climb:1},1/60)
    sky.director.place(camera,hero,p,{spaceTime:i/60,fusion:1},10,true)
    sky.update(camera,720,p.yaw,0,0)
  }
  assert(p.yaw<0 && p.pitch>0 && sky.director.position.y>0)
  assert(!sky.rocks.visible)
  assert.equal(sky.director.exposure.lengthSq(),0)
  assert.equal(sky.director.angles.z,0)
})

test('Acceleration opens the view and sweeps ice past the lens independently of frame rate', () => {
  const { camera, hero, p, motion } = setup()
  const sky = new DeepSpace(), rig = sky.director
  Object.assign(p,{ age:7, running:true, v:660, pitch:.4, yaw:-.2 })
  motion.fusion = 1
  const fly = (t,dt) => {
    const before = rig.distance
    motion.spaceTime = t
    rig.place(camera,hero,p,motion,p.v*dt,false)
    sky.update(camera,720,p.yaw,p.v*dt,0)
    return rig.distance-before
  }
  const early = fly(3,1/30), fov = camera.fov
  const fast = fly(8,1/30), exposure = rig.exposure.clone()
  assert(fast>2*early && camera.fov>fov+10)
  assert(exposure.dot(rig.velocity)>.03)
  assert(Math.abs(fast-4*fly(9,1/120))<1e-8)
  assert(exposure.equals(rig.exposure))
  assert(sky.rocks.children[0].visible)
  assert.equal(fly(9,0),0)
  assert(!sky.rocks.children[0].visible)
  assert.equal(rig.exposure.lengthSq(),0)
})

test('After launch, the speedometer continues to drive the lens, shutter and wake', () => {
  const { camera, hero, p, motion } = setup()
  const sky=new DeepSpace(), rig=sky.director
  Object.assign(p,{ age:7, running:true, pitch:.3 })
  Object.assign(motion,{ spaceTime:12, fusion:1, drive:1 })
  const measure = (seconds, reduced=false) => {
    p.game=SPACE+seconds
    p.v=pace(p.game,p.age).v
    rig.place(camera,hero,p,motion,p.v/60,reduced)
    return [camera.fov,rig.pass.range,rig.pass.speed,rig.pass.intensity,rig.exposure.length(),rig.pass.span]
  }
  let last=measure(10)
  for (const seconds of [20,60,180,600,2000]) {
    const current=measure(seconds)
    assert(current.every((value,i)=>value>last[i]))
    last=current
  }
  assert(camera.fov<125)
  const normal=measure(180)
  motion.spaceTime=180
  assert.deepEqual(measure(180),normal)
  p.running=false
  rig.place(camera,hero,p,motion,0,false)
  assert.equal(rig.exposure.lengthSq(),0)
  p.running=true
  assert.deepEqual(measure(180),normal)
  measure(180,true)
  assert.equal(rig.pass.intensity+rig.exposure.length(),0)
})

test('Ice and meteor share camera and depth before exposure while the sky stays sharp', () => {
  const { camera, hero, p, motion } = setup()
  const sky=new DeepSpace(), draws=[]
  const renderer={
    domElement:{width:720,height:480}, autoClear:true, target:null, alpha:1,
    setRenderTarget(target){ this.target=target },
    getClearAlpha(){ return this.alpha },
    setClearAlpha(value){ this.alpha=value },
    render(object,lens){ draws.push([object,this.target,this.alpha,lens]) },
  }
  const pass=new SpeedPass(renderer,new Wake())
  Object.assign(p,{age:7,running:true,game:SPACE+180,v:1600,pitch:.76,yaw:1.2,turn:.45})
  Object.assign(motion,{spaceTime:180,drive:1,fusion:1})
  sky.director.place(camera,hero,p,motion,p.v/60,false)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const backdrop=sky.update(camera,480,p.yaw,p.v/60,0)
  pass.render({},{},camera,hero,p,motion,12,false,backdrop,sky.rocks)
  assert(!backdrop.children.includes(sky.rocks))
  assert.equal(draws.length,4)
  assert(draws[0][0]===backdrop && draws[0][1]===null)
  assert(draws[1][0]===sky.rocks && draws[2][0]===pass.meteor.mesh)
  assert(draws.slice(1,3).every(([,target,alpha,lens])=>
    target===pass.shortExposure && alpha===0 && lens===camera))
  assert(pass.shortExposure.depthBuffer && sky.rocks.material.depthWrite && pass.meteor.mesh.material.depthTest)
  assert(draws[3][0]===pass.iceBlur && draws[3][1]===null)
  const direction=sky.director.velocity.clone().add(camera.position).project(camera)
  const focus=pass.iceBlur.material.uniforms.focus.value
  assert(Math.abs(2*focus.x-1-direction.x)<1e-6 && Math.abs(2*focus.y-1-direction.y)<1e-6)
  assert(renderer.autoClear)
})

test('The meteor leaves a glint at passage and clears it on cuts, release and reduced motion', () => {
  const { camera, hero, p, motion } = setup()
  const meteor = new Meteor()
  Object.assign(p, { age: 7, v: 700 })
  Object.assign(motion, { spaceTime: 8.5, flight: 1, drive: 1, fusion: 1, range: 340 })
  camera.userData.vista = { span: 400, width: 32 }
  camera.position.copy(hero).add(new Vector3(900, 0, 0))
  camera.lookAt(hero)
  const draw = (dz, ds, reduced = false) => {
    camera.position.z = hero.z + dz
    camera.updateMatrixWorld()
    motion.distance += ds
    motion.spaceTime += ds / p.v
    meteor.update(camera, hero, p, motion, reduced)
    return meteor.u.echo.value
  }
  assert.equal(draw(-100, 0), -1)
  const first = draw(10, 110)
  assert(first > 0 && first < .03)
  assert(meteor.u.glint.value > .95)
  assert(draw(280, 270) > first)
  camera.userData.vista = { span: 360, width: 30 }
  assert.equal(draw(-10, 10), -1)
  assert(draw(40, 50) > 0)
  motion.drive = 0
  assert.equal(draw(55, 15), -1)
  motion.drive = 1
  assert.equal(draw(-10, 5), -1)
  assert.equal(draw(40, 50, true), -1)
  assert.equal(meteor.u.glint.value + meteor.u.clock.value + meteor.u.lifetime.value, 0)
  meteor.reset()
  assert.equal(draw(-30, 5), -1)
})

test('The wake records a banked climb without shifting the head off the player', () => {
  const { camera, hero, p, motion } = setup()
  const sky = new DeepSpace(), meteor = new Meteor()
  Object.assign(p,{ age:7, running:true, v:720, turn:0, climb:0, pitch:0 })
  Object.assign(motion,{ spaceTime:8, flight:1, drive:1, fusion:1 })
  const history = []
  for (let i=0; i<45; i++) {
    steerFlight(p,{ turn:.6, climb:.95 },1/60)
    motion.distance += 12
    sky.director.place(camera,hero,p,motion,12,false)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    meteor.update(camera,hero,p,motion,false)
    history.push({ point:sky.director.position.clone(), distance:sky.director.pass.distance })
    assert(trailPoint(meteor,0).distanceTo(hero)<1e-6)
  }
  // The boosted distance per frame no longer lands on a four-unit sample.
  // Interpolate the actual flight history at every stored trail point.
  const head = history.at(-1)
  for (let i=0; i<meteor.path.length; i++) {
    const d = head.distance - meteor.remainder - i*4
    const index = history.findIndex(h=>h.distance>=d)
    const a = history[index-1], b = history[index]
    const back = a.point.clone().lerp(b.point,(d-a.distance)/(b.distance-a.distance))
    back.sub(head.point).multiplyScalar(680)
    assert(meteor.path[i].distanceTo(back)<1e-6)
  }
})
