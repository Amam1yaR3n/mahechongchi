import { passage } from './passage/sounds.js'
import { createMovement, soundFooting } from './movement.js'
import { speedKmh } from './impact-speed.js'
import { animalHits } from './wildlife/sounds.js'
import * as T from 'three'
import { setupDebug } from './debug.js'
import { createAlbum } from './album.js'
import { observeViewport } from './viewport.js'
import { makeRunner } from './runner.js'
import { env, makeSky, prepareMaterials } from './graphics.js'
import { World } from './world.js'
import { clamp, mix, pace, progressAt, advanceJourney, epochs, dateLabel, timeRate, LIGHT, SPACE, MACH_KMH, LIGHT_KMH } from './rules.js'
import { surfaceKind, terrainStride } from './terrain.js'
import { Motion, obstruction, travelDirection } from './motion.js'
import { DeepSpace, prepareSky } from './space.js'
import { steerFlight, MAGMA, AURORA, ECLIPSE, RINGS, BINARY, PULSAR, BLACK_HOLE } from './observatory.js'
import { SpeedPass, Wake } from './speed.js'
import { WaterWalls } from './water-walls.js'
import { SnowWave } from './snow-wave.js'
import { FootSpray } from './foot-spray.js'
import { feedbackAt, surfaceFeedback } from './surface.js'
import { Effects, Sound } from './effects.js'
import citySteps from './city-steps.pcm'
import grassSteps from './grass-steps.pcm'
import ridgeSteps from './ridge-steps.pcm'
import beachSteps from './beach-steps.pcm'
import seaSteps from './sea-steps.pcm'
import desertSteps from './desert-steps.pcm'
import swoosh from './swoosh.pcm'
import seaWalls from './sea-walls.pcm'
import lavaFront from './lava-front.pcm'
import iceFront from './ice-front.pcm'
import { contacts } from './contacts/sounds.js'
import waterWake from './water-wake.pcm'
import sandstorm from './sandstorm.pcm'
import snowWall from './snow-wall.pcm'
import dinosaurCall from './dinosaur.pcm'
import carHits from './car-hits.pcm'
import towerHits from './tower-hits.pcm'
import treeHits from './tree-hits.pcm'
import banyanHits from './banyan-hits.pcm'
import { giantHits } from './giants/sounds.js'
import rockHits from './rock-hits.pcm'
import lavaBombHits from './lava-bomb.pcm'
import pileHits from './coal-pile.pcm'
import barrelHits from './barrel.pcm'
import boilerHits from './boiler.pcm'
import tankHits from './water-tower.pcm'
import wagonHits from './coal-wagon.pcm'
import motorHits from './motorcar.pcm'
import storeHits from './granary.pcm'
import lanternHits from './stone-lantern.pcm'
import gateHits from './paifang.pcm'
import stallHits from './market-stall.pcm'
import oxHits from './ox-cart.pcm'
import coachHits from './horse-coach.pcm'
import floeHits from './ice-floe.pcm'
import icicleHits from './icicle.pcm'
import campHits from './ice-camp.pcm'
import craterHits from './crater-rim.pcm'
import crystalHits from './crystal-cluster.pcm'
import bubbleHits from './magma-bubble.pcm'
import plateHits from './lava-plate.pcm'
import fountainHits from './lava-fountain.pcm'
import ironHits from './meteoric-iron.pcm'
import pumiceHits from './pumice.pcm'
import domeHits from './lava-dome.pcm'
import archHits from './lava-arch.pcm'
import smokerHits from './hydrothermal.pcm'
import sulfurHits from './sulfur.pcm'
import iceHits from './ice-hits.pcm'
import snowSteps from './snow-steps.pcm'
import iceSteps from './ice-steps.pcm'
import basaltSteps from './basalt-steps.pcm'
import ashSteps from './ash-steps.pcm'
import landings from './land.pcm'
import personHits from './person-hits.pcm'
import poleHits from './pole-hits.pcm'
import cactusHits from './cactus-hits.pcm'
import timberHits from './timber-hits.pcm'
import shipHits from './ship-hits.pcm'
import turbineHits from './turbine-hits.pcm'
import relaunch from './relaunch.pcm'
import vortex from './vortex.pcm'
const $ = (id) => document.getElementById(id)
const canvas = $('screen')
const album = createAlbum($, __DEBUG__)
const primaryTouch = matchMedia('(pointer: coarse)')
const coarse = primaryTouch.matches
let renderer
try {
  // Three's alpha option only sets the clear alpha. Keep the canvas opaque
  // when shaders store cloud depth or glow in alpha for the speed pass.
  const context = canvas.getContext('webgl2', {
    antialias: !coarse,
    alpha: false,
    powerPreference: 'high-performance',
  })
  if (!context) throw new Error('WebGL 2 unavailable')
  renderer = new T.WebGLRenderer({ canvas, context })
} catch (e) {
  $('error').textContent = '未能启动 3D 画面，请在开启硬件加速并支持 WebGL 2 的浏览器中打开。'
  $('error').hidden = false
  throw e
}
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(55, 1, 0.062, 540)
const sky = makeSky(scene),
  world = new World(scene, album.record),
  actors = new T.Scene(),
  runner = makeRunner(actors),
  motion = new Motion(),
  wake = new Wake(),
  walls = new WaterWalls(),
  footSpray = new FootSpray(),
  snowWave = new SnowWave(),
  speedPass = new SpeedPass(renderer, wake, walls, world.pressure.impacts, footSpray, snowWave),
  fx = new Effects(scene),
  sound = new Sound(citySteps, grassSteps, ridgeSteps, beachSteps, seaSteps, desertSteps,
    swoosh, seaWalls, carHits, towerHits, treeHits, relaunch, vortex, rockHits, iceHits, sandstorm, dinosaurCall, snowWall,
    turbineHits, banyanHits, { ...giantHits, ...animalHits }, shipHits, timberHits,
    { passage, lavaBombHits, sulfurHits, smokerHits, archHits, domeHits, pumiceHits, ironHits, fountainHits, plateHits, bubbleHits, crystalHits, craterHits, campHits, icicleHits, floeHits, storeHits, lanternHits, gateHits, stallHits, oxHits, coachHits, motorHits, wagonHits, tankHits, boilerHits, barrelHits, pileHits, snowSteps, iceSteps, basaltSteps, ashSteps, landings, personHits, poleHits, cactusHits, waterWake, contacts, iceFront, lavaFront })
const sun = new T.DirectionalLight(0xffdab5, 2.3),
  rim = new T.DirectionalLight(0xffbc79, 1.25)
sun.position.set(-7, 8, -3)
rim.position.set(3, 4, 2)
actors.add(new T.HemisphereLight(0xfff4ff, 0xffd8e0, 1.5), sun, rim)
// Bake the contact ellipse into the ground plane so the mesh can follow the slope.
const shade = new T.Mesh(
  new T.CircleGeometry(1, 16).scale(.41, .38, 1).rotateX(-Math.PI / 2).translate(0, .035, .06),
  new T.MeshBasicMaterial({ color: 0x101124, transparent: true, depthWrite: false }),
)
scene.add(shade)
const vertical = new T.Vector3(0, 1, 0), normal = new T.Vector3()
const launchSole = new T.Vector3()
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
let pixelCap = coarse ? 990000 : 2450000
let viewWidth, viewHeight, needsRedraw = false
function resize() {
  const w = viewWidth,
    h = viewHeight,
    mode = $('quality').value
  const pixels = mode === 'auto' ? pixelCap : mode === 'low' ? 560000 : 3600000
  const scale = Math.min(devicePixelRatio, Math.sqrt(pixels / (w * h)))
  renderer.setSize(Math.max(1, (w * scale) | 0), Math.max(1, (h * scale) | 0), false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  needsRedraw = true
}
$('quality').onchange = resize
function startingProgress(age) {
  const journey = epochs[age].start
  const progress = progressAt(journey)
  return { journey, ...progress, v: pace(progress.game, age).v }
}
const state = {
  x: 0,
  z: 33,
  y: 0,
  yaw: 0,
  turn: 0,
  pitch: 0,
  climb: 0,
  ...startingProgress(__DEBUG__ ? __DEBUG_OPTIONS__.age : 0),
  elapsed: 0,
  world: 0,
  running: false,
  wall: null,
  fall: 0,
  peak: 0,
  airView: 0,
  incline: 0,
  bump: 0,
  shake: 0,
  air: 0,
  starting: true,
  blocked: false,
}
const spawn = { ...state }
const debug = __DEBUG__ ? setupDebug($, __DEBUG_OPTIONS__, (age, route) => {
  Object.assign(spawn, { x:0, z:33, yaw:0 }, startingProgress(age), route)
  restart()
}) : null
const growthRate = () => __DEBUG__ ? debug.rate : 1
const controls = {
  mouse: {
    hold: '按住鼠标左键',
    steer: '左右拖动转向 · 松开停步',
    help: '按住鼠标左键奔跑，左右拖动转向。松开停步，点击右上角暂停。',
  },
  touch: {
    hold: '按住屏幕',
    steer: '左右滑动转向 · 松手停步',
    help: '按住屏幕奔跑，左右滑动转向。松手停步，轻点右上角暂停。',
  },
}
let activeControls
function updatePrompt() {
  const flight = state.age === 7
  $('prompt').textContent = activeControls.hold + (state.starting ? (flight ? '飞行' : '奔跑') : '继续')
  $('keys').textContent = flight ? '左右转向 · 上拖爬升 · 下拖俯冲' : activeControls.steer
  canvas.setAttribute('aria-description', flight
    ? activeControls.hold + '飞行，左右拖动转向，上拖爬升，下拖俯冲，松开停下。突破大气层时自动飞行，镜头回到流星后方时恢复操作。'
    : activeControls.help)
}
function detectControls() {
  const touch = primaryTouch.matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches)
  activeControls = touch ? controls.touch : controls.mouse
  updatePrompt()
}
detectControls()
primaryTouch.addEventListener('change', detectControls)
let deepSpace
let paused = false
const input = { id: null, x: 0, y: 0, lastX: 0, lastY: 0, turn: 0, climb: 0, recenter: false }
observeViewport((width, height) => {
  viewWidth = width
  viewHeight = height
  resize()
  // A held pointer can survive rotation. Its old coordinates no longer
  // describe a steering offset in the new viewport.
  if (input.id !== null) {
    input.turn = input.climb = 0
    input.recenter = true
  }
})
const autoFlight = () => state.age === 7 && !!deepSpace?.director.controlsLocked
let lastMove = 0
function resetInput() {
  input.id = null
  input.turn = input.climb = 0
  if (!paused && autoFlight()) return
  if (state.running) album.flush()
  state.running = false
  state.blocked = false
  lastMove = performance.now()
  sound.idle()
}
function beginRun(e) {
  if (paused || input.id !== null || (e.type === 'pointerdown' && e.button !== 0)) return
  if (activeControls === controls.mouse && e.pointerType !== 'mouse') return
  if (!canvas.hasPointerCapture(e.pointerId)) canvas.setPointerCapture(e.pointerId)
  input.id = e.pointerId
  input.recenter = false
  input.x = input.lastX = e.clientX
  input.y = input.lastY = e.clientY
  input.turn = input.climb = 0
  sound.init()
  if (state.starting) {
    state.starting = false
    updatePrompt()
  }
}
function steer(e) {
  if (e.pointerId !== input.id) return
  // With another mouse button held, releasing the left one fires pointermove.
  if (e.pointerType === 'mouse' && !(e.buttons & 1)) return resetInput()
  // Track the finger, never the drag. There must be no stored turn when
  // the chase camera takes over again, even if the pointer stayed down.
  input.lastX = e.clientX
  input.lastY = e.clientY
  if (input.recenter) {
    input.x = e.clientX
    input.y = e.clientY
    input.recenter = false
    return
  }
  if (autoFlight()) return
  const width = Math.min(145, viewWidth * 0.245)
  const diff = clamp((e.clientX - input.x) / width, -1, 1)
  input.turn = Math.sign(diff) * clamp((Math.abs(diff) - 0.04) / 0.96)
  input.x = e.clientX - diff * width
  if (state.age === 7) {
    const height = Math.min(130, viewHeight*.23, width*1.2)
    const rise = clamp((input.y-e.clientY)/height, -1, 1)
    input.climb = Math.sign(rise)*clamp((Math.abs(rise)-.07)/.93)
    input.y = e.clientY + rise*height
  } else {
    // A drag begun on land should enter space level.
    input.y = e.clientY
  }
}
function enableInput() {
  const held = canvas.takeHeldPointer?.()
  canvas.onpointerdown = beginRun
  canvas.onpointermove = steer
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = e => {
    if (e.pointerId !== input.id) return
    if (e.type === 'pointerup' && sound.ctx?.state === 'suspended' && !paused) sound.init()
    resetInput()
  }
  if (held) beginRun(held)
}
canvas.oncontextmenu = (e) => e.preventDefault()
// Keep focused menu controls from turning key presses into game actions.
for (const control of document.querySelectorAll('button, select')) {
  control.onkeydown = (e) => {
    if (activeControls === controls.mouse && e.key !== 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey)
      e.preventDefault()
  }
}
function togglePause(value) {
  paused = value
  resetInput()
  if (value) {
    album.flush()
    if (__DEBUG__) debug.showAge(state.age)
    $('menu').showModal()
    sound.suspend(true)
  } else {
    $('menu').close()
    sound.suspend(false)
    $('pause').blur()
  }
}
$('menu').oncancel = (e) => {
  e.preventDefault()
  if (activeControls === controls.touch) togglePause(false)
}
$('records').oncancel = $('album').oncancel = (e) => {
  if (activeControls === controls.mouse) e.preventDefault()
}
$('pause').onclick = () => togglePause(true)
$('resume').onclick = () => togglePause(false)
$('restart').onclick = restart
function restart() {
  Object.assign(state, spawn)
  updatePrompt()
  world.tiles.clear()
  world.refresh(state, state.age, true)
  selectEra()
  fx.clear()
  motion.reset()
  deepSpace?.reset()
  if (__DEBUG__) {
    state.y = world.height(state.x, state.z)
    motion.yaw = state.yaw
  }
  sound.idle(true)
  wake.reset()
  walls.reset()
  footSpray.reset()
  snowWave.reset()
  runner.reset()
  album.reset()
  togglePause(false)
  hud(performance.now())
}
sound.onUnavailable = error => {
  const button = $('audio')
  button.disabled = true
  button.classList.add('off')
  button.setAttribute('aria-label', '声音不可用')
  if (error) console.warn('声音初始化失败，继续静音运行。', error)
}
$('audio').onclick = (e) => {
  sound.init()
  if (sound.failed) return
  sound.toggle()
  e.currentTarget.classList.toggle('off', !sound.on)
  e.currentTarget.setAttribute('aria-label', sound.on ? '关闭声音' : '开启声音')
  e.currentTarget.blur()
}
function blur() {
  resetInput()
  if (!paused && !state.starting) togglePause(true)
}
window.addEventListener('blur', blur)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) blur()
})
const { move, settle } = createMovement(state, world, motion, sound, fx, reduced)
const breakthroughs = [120, 360, LIGHT]
// Terrain height excludes raised supports such as rooftops.
function canPlant(p) {
  return p.age !== 7 && !p.air && !p.wall && Math.abs(p.y - world.height(p.x, p.z)) < .1
}
function pushOff(departure) {
  const grounded = canPlant(departure)
  const foot = departure.air || departure.wall ? 0 : (grounded || !runner.stepSide ? -1 : 1)
  const force = motion.pushOff(departure.v, reduced, foot, grounded)
  if (force) sound.pushOff(force, departure.age)
  // A soft push can move the shoe without triggering the impact sound.
  if (!grounded || motion.launchAge !== 0) return
  const low = $('quality').value === 'low' || pixelCap < 750000
  const planted = runner.pushOffPoint(launchSole)
  if (force) world.pressure.pushOff(world, departure, planted, motion.restart.radius, force)
  const impacts = world.pressure.impacts
  if (motion.scuff) {
    const { x, z } = planted
    const surface = feedbackAt(world.at(x, z), x, z, departure.age)
    if (!surface) return
    if (surface.liquid) footSpray.scuff(departure, planted, motion.scuff, reduced, low)
    else {
      fx.scuff(departure, planted, motion.scuff, world, surface, reduced)
      if (!reduced && motion.restart.sparks && (surface.id === 'asphalt' || surface.ember))
        impacts.asphalt.scrape(planted, departure.yaw, Math.sqrt(motion.scuff), low)
    }
    return
  }
  const strike = impacts.asphalt.strike(world, departure, planted, force, reduced, low) ||
    footSpray.pushOff(world, departure, planted, force, reduced, low) ||
    impacts.terrain.strike(world, departure, planted, force, reduced, low)
  if (!strike) fx.land(departure, force, world, reduced)
}
function simulate(dt) {
  const p = state
  p.running = input.id !== null
  if (p.age === 7) steerFlight(p, input, dt, autoFlight(), deepSpace?.director)
  else {
    const power = clamp(p.v / 90)
    p.turn = mix(p.turn, p.running ? input.turn : 0, 1 - Math.exp(-dt * (11 - power * 6)))
    if (p.running) p.yaw += p.turn * (3.06 - power * 1.54) * dt
  }
  const rate = timeRate(p.game, p.running)
  if (!p.starting) p.world += dt * rate
  world.moveTraffic(p, p.world)
  let moved = 0
  if (p.running) {
    // At high speed even one frame can carry the runner across a shoreline.
    const departure = motion.stopTime > 0 ? { ...p } : null
    const dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw)
    const kmh = speedKmh(p)
    let left = dt * p.v
    while (left > 0.00001) {
      // A fast frame can cross a tile border and several terrain faces.
      // The runner stays at the origin in space. No collision substeps are needed.
      const ds = p.age === 7 ? left : terrainStride(p.x, p.z, dx, dz, Math.min(left, .9))
      if (!move(dx, dz, ds, kmh)) break
      p.blocked = false
      moved += ds
      left -= ds
    }
    if (moved) {
      const seconds = moved / p.v
      const oldTime = p.game, oldAge = p.age
      p.elapsed += seconds
      p.journey = advanceJourney(p.journey, seconds, growthRate())
      Object.assign(p, progressAt(p.journey))
      const speed = pace(p.game, p.age)
      p.v = speed.v
      album.advance(speed.kmh)
      if (oldTime < LIGHT) sound.advance(oldTime, p.game, growthRate() * p.multiplier)
      // The hold clock resets on arrival and stays at zero in space.
      if (oldAge < 7 && oldTime === SPACE) sound.transit(p.age === oldAge ? p.untilSwap : 0)
      if (p.age !== oldAge) {
        selectEra()
        fx.clear()
        wake.reset()
        walls.reset()
        footSpray.reset()
        snowWave.reset()
        p.wall = null
        if (p.age === 7) {
          updatePrompt()
          motion.trigger(SPACE)
          p.air = p.fall = p.peak = p.airView = 0
          p.y = 0
        }
      } else {
        for (const time of breakthroughs) {
          if (oldTime < time && p.game >= time) motion.trigger(time)
        }
        if (departure && !p.blocked) pushOff(departure)
      }
    }
  }
  // Gravity continues after release without adding distance or journey time.
  if (!p.running) p.blocked = false
  if (!p.running || p.blocked) {
    if (p.air) settle(p.y - p.air, Math.max(0, dt - moved / p.v))
    else p.fall = 0
  }
  world.refresh(p, p.age)
  world.pressure.update(world, p, dt, moved, reduced, sound.onPressureBreak)
  const tile = world.at(p.x, p.z)
  fx.update(p, dt, Math.abs(rate), surfaceKind(tile, p.x, p.z), moved, reduced)
  world.draw(p, p.world, dt, moved, reduced)
  p.bump = Math.max(0, p.bump - dt * 3.8)
  p.shake *= Math.exp(-dt * 16)
  return moved
}
function prepareSpace(skyData) {
  let opening
  if (__DEBUG__) {
    if (location.pathname.endsWith('/magma.html')) opening=MAGMA
    if (location.pathname.endsWith('/aurora.html')) opening=AURORA
    if (location.pathname.endsWith('/eclipse.html')) opening=ECLIPSE
    if (location.pathname.endsWith('/rings.html')) opening=RINGS
    if (location.pathname.endsWith('/binary.html')) opening=BINARY
    if (location.pathname.endsWith('/binary-cold.html')) opening=-BINARY
    if (location.pathname.endsWith('/pulsar.html')) opening=PULSAR
    if (location.pathname.endsWith('/black-hole.html')) opening=BLACK_HOLE
  }
  deepSpace = new DeepSpace(opening, skyData)
  if (__DEBUG__ && location.pathname.endsWith('/space-stars.html'))
    deepSpace.distantWorlds.visible=false
  // Submit shader compilation early, without running the flight simulation.
  renderer.compileAsync(deepSpace.fractures[0], camera)
  renderer.compileAsync(speedPass.horizon, speedPass.flat)
  deepSpace.director.onImpact = hit => {
    if (!hit.graze && !hit.singularity) album.record({type:hit.type})
    sound.passage?.strike(hit)
  }
  deepSpace.director.onBurst = hit => {
    if (hit.singularity) album.record({type:hit.type})
    sound.passage?.burst(hit)
  }
}
function render(dt, moved) {
  const p = state
  const moving = p.running && !p.blocked
  const rig = runner.rig
  rig.position.set(p.age === 7 ? 0 : p.x, p.y, p.age === 7 ? 0 : p.z)
  let yaw = p.yaw
  if (p.wall) {
    const angle = p.wall.axis === 'z' ? (p.wall.dir < 0 ? 0 : Math.PI) : (p.wall.dir * Math.PI) / 2
    yaw = angle + Math.round((yaw - angle) / (2 * Math.PI)) * 2 * Math.PI
    rig.rotation.set(Math.PI / 2, -yaw, 0, 'YXZ')
  } else {
    let incline = 0
    if (!p.air && world.at(p.x, p.z)?.land) {
      const dx = Math.sin(yaw) * .6, dz = -Math.cos(yaw) * .6
      const ahead = world.height(p.x + dx, p.z + dz)
      const behind = world.height(p.x - dx, p.z - dz)
      incline = clamp(Math.atan((ahead - behind) / 1.2), -.65, .65)
    }
    p.incline = mix(p.incline, incline, 1 - Math.exp(-dt * 16))
    rig.rotation.set(p.age === 7 ? p.pitch : p.incline * .52, -yaw, 0, 'YXZ')
  }
  const tile = world.at(p.x, p.z)
  const surface = surfaceKind(tile, p.x, p.z)
  const ground = surfaceFeedback(surface, p.age)
  const onWater = !!ground?.liquid
  shade.material.opacity = onWater ? .17 : .41
  shade.position.copy(rig.position)
  shade.position.y -= p.air
  shade.visible = !p.wall && p.age !== 7 && p.air < 3
  shade.scale.setScalar(1 - .23 * Math.min(3, p.air))
  if (shade.visible && world.at(p.x, p.z)?.land) {
    const sx = world.height(p.x + .35, p.z) - world.height(p.x - .35, p.z)
    const sz = world.height(p.x, p.z + .35) - world.height(p.x, p.z - .35)
    shade.quaternion.setFromUnitVectors(vertical, normal.set(-sx, .7, -sz).normalize())
  } else shade.quaternion.identity()
  const m = motion
  m.update(p, dt, moved, growthRate(), reduced, camera.aspect, yaw, obstruction(world, p, m.yaw), surface)
  runner.energy.value = m.energy
  const { asphalt, terrain, ice } = world.pressure.impacts
  const step = runner.animate(dt, moving, p.v, p.turn, p.bump, p.game, m, reduced, camera.aspect,
    m.launchGrounded && m.launch > 0)
  const driving = moving && !p.wall && !p.air && (m.launch > 0 || m.scuff > 0)
  asphalt.follow(runner, driving)
  terrain.follow(runner, driving)
  snowWave.update(world, p, dt, moved, reduced, camera.aspect)
  ice.foot(world, p, runner, step, moved, reduced)
  footSpray.update(p, runner, step, onWater, moved, dt, reduced, onWater && surface !== 'sea')
  wake.update(rig.position, p, m, moved, reduced, runner, ground)
  walls.update(world, p, dt, moved, reduced, camera.aspect, step ? runner.stepSide : null)
  const footing = step ? soundFooting(tile, p, surface) : surface
  sound.update(p, m, step, footing, runner.stepSide, walls, world.pressure.sandWake, world.tiles, snowWave, world.pressure)
  env.hero.value.copy(rig.position).y += 0.93
  if (p.age < 7)
    env.sun.value
      .set(0.008 + Math.sin(p.world * 0.012) * 0.15, 0.126 + 0.09 * Math.sin(0.023 * p.world), -1)
      .normalize()
  const shake = reduced ? 0 : p.shake
  const lateral = m.drift + shake * Math.sin(m.time * 103)
  const rear = m.range
  const sin = Math.sin(m.yaw), cos = Math.cos(m.yaw)
  camera.position.copy(rig.position)
  camera.position.x += -sin * rear + cos * lateral
  camera.position.z += cos * rear + sin * lateral
  camera.position.y += mix(m.height, -.8, m.rise) + shake * Math.cos(m.time * 89) + .31 * m.quake
  const aim = m.yaw + m.turn * .085
  let pitch = mix(m.pitch, .335, m.rise)
  // Ease up to show the valley and the landing while retaining the
  // hillside clearance check behind the runner throughout the flight.
  p.airView = mix(p.airView, Math.min(1, p.air / 8), 1 - Math.exp(-dt * 7))
  if (!p.wall && p.age !== 7) {
    // Keep the boom above the hillside on descents and pivot about the
    // runner, so changing elevation doesn't push the feet off screen.
    // The speed lens stretches depth as the camera recedes. Check the
    // corresponding ground segment, not distant hills behind the view.
    const boom = m.range / m.pullback
    const rearX = p.x - sin * boom + cos * lateral, rearZ = p.z + cos * boom + sin * lateral
    const rear = world.height(rearX, rearZ)
    const mid = world.height((p.x + rearX) / 2, (p.z + rearZ) / 2)
    const slope = clamp(rear - p.y, -boom * .24, boom * .32) * (reduced ? .32 : .58)
    const view = mix(slope, boom * (reduced ? .13 : .31), p.airView)
    const lift = Math.max(rear + .75 - camera.position.y, (mid - p.y) * 2 - m.height, view)
    camera.position.y += lift
    pitch += Math.atan2(m.height - 1, m.range) - Math.atan2(m.height + lift - 1, m.range)
  }
  camera.rotation.set(pitch + .026 * m.quake, -aim, m.roll, 'YXZ')
  camera.fov = m.fov
  if (p.age === 7) {
    const locked = autoFlight()
    deepSpace.director.place(camera, env.hero.value, p, m, moved, reduced, dt)
    if (!p.starting) sound.passage?.update(deepSpace.director, m, p)
    if (locked !== autoFlight()) {
      input.turn = input.climb = 0
      input.x = input.lastX
      input.y = input.lastY
      if (locked && input.id === null) resetInput()
    }
  }
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  travelDirection(env.travel.value, p).multiplyScalar(reduced ? 0 : m.strength)
  env.warp.value = m.warp
  // Fade out terrestrial glints once the lens exposes the full scene.
  env.exposure.value = m.tunnel
  fx.glints.visible = m.warp > .1 && p.age !== 7 && m.tunnel < .999
  paint(dt, moved)
}
function paint(dt, moved) {
  const p = state, m = motion, speed = clamp(p.v / 105)
  needsRedraw = false
  sky(camera, p.age, dt, p.world, speed, motion.cool)
  const quality = $('quality').value
  const samples = quality === 'high' ? 16 : quality === 'low' || pixelCap < 750000 ? 5 : coarse ? 7 : 12
  const backdrop = p.age === 7 ? deepSpace.update(
    camera, canvas.height, p.yaw, reduced ? 0 : moved, m.transit) : null
  speedPass.render(scene, actors, camera, env.hero.value, p, m, samples, reduced, backdrop,
    backdrop ? deepSpace.rocks : null)
}
const put = (id, text) => {
  const el = $(id)
  if (el.textContent !== text) el.textContent = text
}
const two = (n) => String(Math.floor(n)).padStart(2, '0')
function hud(now) {
  const p = state
  const epoch = epochs[p.age], hasNext = p.age < epochs.length - 1
  put('epoch', epoch.name)
  $('shade').hidden = !hasNext
  $('charge').hidden = !hasNext
  if (hasNext) {
    const charge = clamp((p.journey - epoch.start) / (epoch.light - epoch.start))
    $('chargeFill').style.transform = `scaleX(${charge})`
  }
  put('date', dateLabel(p.journey))
  $('date').classList.toggle('reversing', hasNext && p.game >= LIGHT)
  $('hud').classList.toggle('panorama', p.age === 7 && !!deepSpace?.director.active)
  $('hud').classList.toggle('dive', autoFlight())
  const energy = motion.energy
  $('hud').style.setProperty('--sun', `rgb(${255 - 112 * energy}, ${218 + 22 * energy}, ${86 + 169 * energy})`)
  const km = p.starting ? 0 : pace(p.game, p.age).kmh
  const [number, unit] =
    km < MACH_KMH ? [Math.floor(km), 'km/h'] : km < 10792528 ? [km / MACH_KMH, '马赫'] : [km / LIGHT_KMH, 'c']
  put(
    'velocity',
    unit === 'km/h' ? String(number) : unit === 'c' && number >= 1e6 ? number.toExponential(2)
      : number.toFixed(unit === 'c' && number < 1 ? 3 : number < 10 ? 2 : 1),
  )
  put('unit', unit)
  put('elapsed', two(p.elapsed / 60) + ':' + two(p.elapsed % 60))
  const flying = p.age === 7 && p.running
  const help = flying && motion.spaceTime < 3.2
  $('hint').classList.toggle('flight-help', flying)
  $('hint').style.opacity = help || (!p.running && (p.starting || now - lastMove > 780)) ? '1' : '0'
}
let last = 0,
  slow = 0,
  lastUI = 0
function drawFrame(now) {
  const elapsed = (now - last) / 1000,
    dt = clamp(elapsed, 0, 0.065)
  last = now
  if (!paused && !document.hidden) {
    const moved = simulate(dt)
    // Resizing clears WebGL. Always redraw before presenting this frame.
    if (state.running && $('quality').value === 'auto') {
      slow = clamp(slow + (elapsed > 0.022 ? 1 : -0.3), 0, 45)
      if (slow > 42 && pixelCap > 540000) {
        pixelCap = Math.max(540000, pixelCap * 0.78)
        resize()
        slow = 0
      }
    }
    render(dt, moved)
    if (__DEBUG__) debug.frame(now, state, canvas)
    if (now - lastUI > 65) {
      hud(now)
      lastUI = now
    }
  } else if (paused && needsRedraw && !document.hidden) {
    // Resizing clears WebGL even when a dialog is open. Repaint the
    // background without advancing controls, simulation or audio.
    paint(0, 0)
  }
}
let materials
function selectEra() {
  sound.selectAge(state.age)
  materials?.return()
  materials = prepareMaterials(state.age + 1, renderer, camera, scene, reduced ? null : speedPass.target)
}
function frame(now) {
  const start = performance.now()
  drawFrame(now)
  if (!paused && !document.hidden) {
    // Spend spare time on immutable assets first. Arrival coordinates only
    // become predictable in the last two seconds at fixed scene velocity.
    const p = state
    if (performance.now() - start < 11) {
      sound.warm(p.age)
      if (p.age < 7 && p.game >= 120) sound.warm(p.age + 1)
      if (materials && materials.next().done) materials = null
    }
    if (p.running && performance.now() - start < 14) world.prepareArrival(p)
  }
  requestAnimationFrame(frame)
}

// These are weighted startup milestones. The script download itself has no
// reliable byte count on file:// or inside Toy, so it starts indeterminate.
function stage(percent, label) {
  const track = $('loadTrack')
  track.setAttribute('aria-valuenow', percent)
  track.style.setProperty('--progress', percent / 100)
  $('loadPercent').textContent = percent + '%'
  $('loadStage').textContent = label
  // Let the browser paint before starting the next block of synchronous work.
  return new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)))
}
async function start() {
  await stage(35, '生成起点')
  world.refresh(state, state.age)
  await stage(45, '准备声音')
  sound.prepare(state.age)
  selectEra()
  await stage(55, '生成星空')
  const steps = prepareSky()
  let slice = performance.now()
  let step
  while (!(step = steps.next()).done) {
    if (performance.now() - slice < 14) continue
    await stage(55 + Math.floor(28 * step.value), '生成星空')
    slice = performance.now()
  }
  await stage(83, '准备星体')
  prepareSpace(step.value)
  await stage(90, '绘制画面')
  drawFrame(performance.now())
  await stage(100, '准备就绪')
  $('loading').remove()
  $('hud').removeAttribute('inert')
  enableInput()
  last = performance.now()
  requestAnimationFrame(frame)
}
start().catch(error => {
  $('error').hidden = false
  console.error(error)
})
