import { readFileSync } from 'node:fs'
import { Sound } from '../src/effects.js'
import { Motion } from '../src/motion.js'

export function mockAudioContext(t) {
  const plays = [], loops = []
  const param = () => ({
    value: 0,
    setTargetAtTime(value, time, constant) { this.target = { value, time, constant } },
  })
  const connect = function (node) { this.output = node; return node }
  class AudioContext {
    sampleRate = 48000
    currentTime = 0
    createGain() { return { gain: param(), connect } }
    createBiquadFilter() { return { frequency: param(), connect } }
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length))
      return { channels, sampleRate, duration: length / sampleRate, getChannelData: i => data[i] }
    }
    createBufferSource() {
      return {
        connect, playbackRate: { ...param(), value: 1 },
        start() { (this.loop ? loops : plays).push(this) },
        stop(time) { this.stoppedAt = time },
      }
    }
  }
  const prior = globalThis.window
  globalThis.window = { AudioContext }
  t.after(() => { if (prior === undefined) delete globalThis.window; else globalThis.window = prior })
  return { plays, loops }
}

export function setup(t, sand, dinosaur, snow, giants, contacts, passage) {
  const { plays, loops } = mockAudioContext(t)
  const notes = []
  const pcm = kind => readFileSync(new URL(`../src/${kind}-steps.pcm`, import.meta.url))
  const cars = readFileSync(new URL('../src/car-hits.pcm', import.meta.url))
  const towers = readFileSync(new URL('../src/tower-hits.pcm', import.meta.url))
  const trees = readFileSync(new URL('../src/tree-hits.pcm', import.meta.url))
  const banyan = readFileSync(new URL('../src/banyan-hits.pcm', import.meta.url))
  const rocks = readFileSync(new URL('../src/rock-hits.pcm', import.meta.url))
  const ice = readFileSync(new URL('../src/ice-hits.pcm', import.meta.url))
  const timber = readFileSync(new URL('../src/timber-hits.pcm', import.meta.url))
  const ships = readFileSync(new URL('../src/ship-hits.pcm', import.meta.url))
  const turbines = readFileSync(new URL('../src/turbine-hits.pcm', import.meta.url))
  const relaunch = readFileSync(new URL('../src/relaunch.pcm', import.meta.url))
  const sound = new Sound(pcm('city'), pcm('grass'), pcm('ridge'), pcm('beach'), pcm('sea'), pcm('desert'),
    null, null, cars, towers, trees, relaunch, null, rocks, ice, sand, dinosaur, snow, turbines, banyan, giants, ships, timber,
    { passage, contacts, lavaBombHits: readFileSync(new URL('../src/lava-bomb.pcm', import.meta.url)),
      pileHits: readFileSync(new URL('../src/coal-pile.pcm', import.meta.url)),
      barrelHits: readFileSync(new URL('../src/barrel.pcm', import.meta.url)),
      boilerHits: readFileSync(new URL('../src/boiler.pcm', import.meta.url)),
      tankHits: readFileSync(new URL('../src/water-tower.pcm', import.meta.url)),
      wagonHits: readFileSync(new URL('../src/coal-wagon.pcm', import.meta.url)),
      motorHits: readFileSync(new URL('../src/motorcar.pcm', import.meta.url)),
      storeHits: readFileSync(new URL('../src/granary.pcm', import.meta.url)),
      lanternHits: readFileSync(new URL('../src/stone-lantern.pcm', import.meta.url)),
      gateHits: readFileSync(new URL('../src/paifang.pcm', import.meta.url)),
      stallHits: readFileSync(new URL('../src/market-stall.pcm', import.meta.url)),
      oxHits: readFileSync(new URL('../src/ox-cart.pcm', import.meta.url)),
      coachHits: readFileSync(new URL('../src/horse-coach.pcm', import.meta.url)),
      floeHits: readFileSync(new URL('../src/ice-floe.pcm', import.meta.url)),
      icicleHits: readFileSync(new URL('../src/icicle.pcm', import.meta.url)),
      campHits: readFileSync(new URL('../src/ice-camp.pcm', import.meta.url)),
      craterHits: readFileSync(new URL('../src/crater-rim.pcm', import.meta.url)),
      crystalHits: readFileSync(new URL('../src/crystal-cluster.pcm', import.meta.url)),
      bubbleHits: readFileSync(new URL('../src/magma-bubble.pcm', import.meta.url)),
      plateHits: readFileSync(new URL('../src/lava-plate.pcm', import.meta.url)),
      fountainHits: readFileSync(new URL('../src/lava-fountain.pcm', import.meta.url)),
      ironHits: readFileSync(new URL('../src/meteoric-iron.pcm', import.meta.url)),
      pumiceHits: readFileSync(new URL('../src/pumice.pcm', import.meta.url)),
      domeHits: readFileSync(new URL('../src/lava-dome.pcm', import.meta.url)),
      archHits: readFileSync(new URL('../src/lava-arch.pcm', import.meta.url)),
      smokerHits: readFileSync(new URL('../src/hydrothermal.pcm', import.meta.url)),
      sulfurHits: readFileSync(new URL('../src/sulfur.pcm', import.meta.url)),
      snowSteps: pcm('snow'), iceSteps: pcm('ice'), basaltSteps: pcm('basalt'), ashSteps: pcm('ash'),
      landings: readFileSync(new URL('../src/land.pcm', import.meta.url)),
      personHits: readFileSync(new URL('../src/person-hits.pcm', import.meta.url)),
      poleHits: readFileSync(new URL('../src/pole-hits.pcm', import.meta.url)),
      cactusHits: readFileSync(new URL('../src/cactus-hits.pcm', import.meta.url)),
      waterWake: readFileSync(new URL('../src/water-wake.pcm', import.meta.url)) })
  sound.init()
  sound.note = (...args) => notes.push(args)
  return { sound, plays, notes, loops, p: { v: 12, running: true, age: 0 }, motion: new Motion() }
}
