import { EraAudio, creatureAge } from './era-audio.js'
import { PassageSound } from './passage/sound.js'
import * as T from 'three'
import { drawPerson } from './people.js'
import { Swoosh } from './swoosh.js'
import { SnowSound } from './snow-sound.js'
import { FrontSound } from './front-sound.js'
import { SandSound } from './sand-sound.js'
import { DinosaurCalls } from './dinosaur-sound.js'
import { WallSound } from './wall-sound.js'
import { WakeSound } from './wake-sound.js'
import { canLiftParticles, feedbackAt, surfaceFeedback, hasLiquidWater } from './surface.js'
import { Batches, env } from './graphics.js'
import { clamp, pace, random, MAX_SPEED } from './rules.js'

// Airborne glints in a repeating world volume. They are depth-tested against
// the scenery and exposed with it, so a building can hide even a long trace.
function makeGlints(scene) {
  const randomValue = random(73, 12)
  const geometry = new T.InstancedBufferGeometry()
  const sources = new Float32Array(300 * 4)
  for (let i = 0; i < sources.length; i += 4) {
    sources[i] = randomValue() * 72
    sources[i + 1] = .09 + randomValue() ** 2 * 17
    sources[i + 2] = randomValue() * 72
    sources[i + 3] = randomValue()
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute([
    0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0,
  ], 3))
  geometry.setIndex([0, 1, 2, 1, 3, 2])
  geometry.setAttribute('seed', new T.InstancedBufferAttribute(sources, 4))
  geometry.instanceCount = sources.length / 4
  const material = new T.ShaderMaterial({
    uniforms: env, blending: T.AdditiveBlending, depthWrite: false,
    transparent: true, side: T.DoubleSide, forceSinglePass: true,
    vertexShader: `
      attribute vec4 seed;
      uniform vec3 hero, travel;
      uniform float warp,exposure,blueHour;
      varying vec2 uvTrail;
      varying vec3 tint;
      void main(){
        vec3 source=seed.xyz;
        source.y+=hero.y-.93;
        source.xz=hero.xz+mod(source.xz-hero.xz+36.,72.)-36.;
        vec3 side=cross(travel,source-cameraPosition);
        float radius=length(side);
        float intensity=smoothstep(1.4,5.,radius)*(1.-smoothstep(14.,31.,distance(source,hero)));
        float t=position.x;
        float size=fract(seed.w*37.);
        // Thin wind streaks skim the sides as the pressure front opens.
        // Hand them back to the long exposure before the final tunnel.
        float gust=smoothstep(.1,.31,warp)*(1.-smoothstep(.36,.82,warp));
        vec3 point=source+travel*(t-.5)*(2.+size*5.)*(warp+1.25*gust);
        point+=side/max(.001,radius)*position.y*(.072+.16*size*size)*(1.-.55*gust);
        vec3 color=seed.w<.16?vec3(.98,.067,.41):mix(vec3(.08,.84,1.),vec3(.79,.94,1.),size*size);
        color=mix(color,vec3(1.,.78,.42),gust*(1.-blueHour));
        tint=color*intensity*(warp*warp+.62*gust)*(1.-exposure);
        uvTrail=position.xy;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader: `
      varying vec2 uvTrail;
      varying vec3 tint;
      void main(){
        float t=uvTrail.x, y=uvTrail.y;
        float fall=smoothstep(0.,.23,t)*(1.-smoothstep(.23,1.,t));
        float core=exp(-y*y*54.)+.17*exp(-y*y*4.);
        gl_FragColor=vec4(tint*1.7,fall*core);
      }`,
  })
  const glints = new T.Mesh(geometry, material)
  glints.frustumCulled = false
  scene.add(glints)
  return glints
}

export class Effects {
  constructor(scene) {
    this.glints = makeGlints(scene)
    this.batch = new Batches(scene)
    this.pool = Array.from({ length: 320 }, () => ({ life: 0 }))
    this.idx = 0
    this.spray = 0
    this.landingTime = 1
  }
  clear() {
    this.spray = 0
    this.landingTime = 1
    env.landing.value.w = 0
    env.landingTint.value.setScalar(0)
    this.pool.forEach((b) => (b.life = 0))
  }
  spawn(x, y, z, a, b, c, size, color, kind = 'cube', life = 1, surface = null) {
    const item = this.pool[this.idx++ % this.pool.length]
    Object.assign(item, { x, y, z, a, b, c, size, color, kind, life, spin: Math.random() * 3,
      type: surface?.ember && color === surface.accent ? 'ember' : surface?.shard ? 'shard' : 'box',
      floor: surface ? y - (kind === 'dust' ? .07 : .17) : 0, bounce: surface?.bounce ?? true })
    return item
  }
  // A light stride flicks loose material back off the toe. Leave the
  // surface intact and keep the dust at the point of contact.
  scuff(p, shoe, power, world, surface, reduced) {
    const { x, z } = shoe, y = world.height(x, z)
    const dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw)
    const r = random(x*73, z*291)
    const strength = Math.sqrt(power)
    const count = reduced ? 3 : Math.round(6 + 18*strength)
    for (let i = 0; i < count; i++) {
      const side = (i%2 ? 1 : -1) * (.8+5*strength) * (.4+r())
      const back = (1+5*strength)*r()
      this.spawn(x, y+.07, z, -dx*back-dz*side, .7+r()*(1.3+3*strength), -dz*back+dx*side,
        (.023+.046*strength)*(.5+r()), i%3 ? surface.grit : surface.accent, 'dust', .29, surface)
    }
    if (reduced) return
    const { dust } = world.pressure.impacts
    for (const side of [-1, 1]) {
      const spread = side*(.16+.7*strength)
      dust.burst(x, y, z, -dz*spread, dx*spread,
        dx, dz, p.v*.45, surface, .10+.44*power, false, 'scrape')
    }
  }
  land(p, force, world, reduced) {
    if (p.age === 7 || force < .1) return
    const surface = feedbackAt(world.at(p.x, p.z), p.x, p.z, p.age)
    if (!surface) return
    const onGround = Math.abs(p.y - world.height(p.x, p.z)) < .1
    if (onGround && !reduced && force > .24) {
      this.landingTime = 0
      this.force = force
      const ring = surface.ring ?? 0
      env.landingTint.value.set(ring >> 16, (ring >> 8) & 255, ring & 255).divideScalar(255)
      env.landing.value.set(p.x, p.z, 0, force)
    }
    // Fan out along the surface. Carry some forward momentum so the burst
    // is readable even when the runner covers several metres in a frame.
    const count = Math.ceil((reduced ? 8 : 40) * force)
    const carry = p.running && !p.blocked ? p.v * .46 : 0
    const dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw)
    if (onGround && !surface.liquid && force > .24) {
      for (const side of [-1, 1]) {
        const nx = -dz * side, nz = dx * side
        const x = p.x + nx, z = p.z + nz
        const ground = feedbackAt(world.at(x, z), x, z, p.age)
        if (!ground || ground.liquid) continue
        world.pressure.impacts.dust.burst(x, world.height(x, z), z, nx, nz, dx, dz,
          carry ? p.v : 0, ground, (ground.loose ? .5 : .22) + force, reduced, 'impact')
      }
    }
    for (let i = 0; i < count; i++) {
      const a = (i + Math.random()) * 2 * Math.PI / count
      const speed = (5 + 20 * force) * (.35 + .65 * Math.random())
      const vx = Math.cos(a) * speed + dx * carry, vz = Math.sin(a) * speed + dz * carry
      const rise = clamp(world.height(p.x + vx * .1, p.z + vz * .1) - p.y, 0, 4)
      this.spawn(p.x + .32 * Math.cos(a), p.y + .07, p.z + .32 * Math.sin(a),
        vx, 1 + Math.random() * (2 + 6 * force) + 10 * rise, vz,
        .04 + Math.random() * .16 * force,
        i % 3 ? surface.grit : surface.accent, 'dust', .24 + force * .24, surface)
    }
  }
  smash(o, p, dx, dz) {
    const person = o.type === 'person', r = Math.random
    if (person) {
      const side = Math.sign((o.z - p.z) * dx - (o.x - p.x) * dz) || 1
      const body = this.spawn(
        o.x,
        (o.y || 0) + .95,
        o.z,
        -dz * side * 9 + dx * p.v * 0.82,
        9 + r() * 8,
        dx * side * 9 + dz * p.v * 0.82,
        1,
        o.color,
        o.type,
        2.2,
      )
      // Keep a compact pose without retaining the streamed terrain tile.
      body.age = o.tile.age
      body.variant = o.variant
      body.offset = o.offset
      body.yaw = o.yaw
      body.floor = (o.y || 0) + .95
      body.spin = 0
    }
    for (let i = 0; i < (person ? 6 : 19); i++) {
      this.spawn(
        o.x + (r() - .5) * .85,
        p.y + r() * 1.8,
        o.z + (r() - .5) * .85,
        (r() - 0.5) * 22 + dx * p.v * 0.48,
        r() * 13 - 3,
        (r() - 0.5) * 22 + dz * p.v * 0.48,
        .09 + r() * .5,
        i % 3 ? o.color : 0xffd18d,
      )
    }
  }
  update(p, dt, rate, kind, moved = dt * p.v, reduced = false) {
    const d = this.batch
    d.reset()
    const moving = p.running && !p.blocked,
      power = clamp(p.v / 100)
    const dx = Math.sin(p.yaw),
      dz = -Math.cos(p.yaw),
      r = Math.random
    if (this.landingTime < 1) {
      const t = this.landingTime = clamp(this.landingTime + dt / .32)
      const wave = env.landing.value
      wave.z = .35 + (4 + 14 * this.force) * t * (2 - t)
      wave.w = this.force * (1 - t) ** 2
    }
    // Water spray is emitted from the animated shoe after the gait update.
    const surface = surfaceFeedback(kind, p.age)
    if (moving && moved > 0 && !p.wall && !p.air && canLiftParticles(surface, pace(p.game, p.age).kmh)) {
      this.spray += Math.min(moved * 2.2, dt * 110) * (reduced ? .24 : 1)
      const count = Math.floor(this.spray)
      this.spray -= count
      for (let i = 0; i < count; i++) {
        const back = .38 + moved * i / count
        const side = (this.idx % 2 ? 1 : -1) * (2 + power * 9)
        this.spawn(
          p.x - dx * back,
          p.y + 0.17,
          p.z - dz * back,
          dz * side,
          1.1 + r() * 3,
          -dx * side,
          surface.loose ? .018 + r() * .058 : .04 + r() * .14,
          this.idx % 3 ? surface.grit : surface.accent,
          'trail', .31, surface,
        )
      }
    } else this.spray = 0
    for (const o of this.pool) {
      if (o.life <= 0) continue
      const t = (o.kind === 'dust' || (o.kind === 'trail' && moving) ? 1 : rate) * dt
      o.life -= t
      o.x += o.a * t
      o.y += o.b * t
      o.z += o.c * t
      o.b -= 23 * t
      o.spin += t * 5
      if (o.y < o.floor) {
        if (!o.bounce) { o.life = 0; continue }
        o.y = o.floor + 0.04
        o.b *= -0.34
        o.life = Math.min(o.life, 0.25)
      }
      const { x, y, z, color, spin } = o
      const s = o.size * clamp(o.life * 4)
      if (o.kind === 'person') {
        d.opacity = clamp(o.life / .22)
        drawPerson(d, o, true, true)
        d.opacity = 1
      } else d.put(o.type, x, y, z, s, o.type === 'shard' ? .16 * s : s, s, color, spin, spin)
    }
    d.flush()
  }
}
// Decode interleaved samples once, before the first gesture when possible.
function pcmClips(ctx, bytes, count, channels = 1, rate = 24000) {
  const pcm = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const length = pcm.byteLength / (count * channels * 2)
  return Array.from({ length: count }, (_, index) => {
    const buffer = ctx.createBuffer(channels, length, rate)
    for (let ch = 0; ch < channels; ch++) {
      const samples = buffer.getChannelData(ch)
      let offset = (index * length * channels + ch) * 2
      for (let j = 0; j < length; j++, offset += channels * 2) samples[j] = pcm.getInt16(offset, true) / 32768
    }
    return buffer
  })
}
// Unpack one material in score order. Durations are per take, 20 kHz mono.
function impactTakes(decode, bytes, layout) {
  let offset = 0
  const groups = {}
  for (const [key, count, ms] of layout) {
    const start = offset
    offset += count * ms * 40
    if (offset > bytes.length) throw Error('Incomplete audio for ' + key)
    groups[key] = decode(bytes.subarray(start, offset), count, 1, 20000)
  }
  if (offset !== bytes.length) throw Error('Unexpected data after ' + layout.at(-1)[0])
  return groups
}

function stepBank(ctx, bytes, count, paired = true) {
  return stepRotation(pcmClips(ctx, bytes, count), paired)
}

function stepRotation(clips, paired = true) {
  const count = clips.length
  if (!paired) {
    // Shuffle one round in place. Leave the last two contacts out of the
    // first draw, and the very last one out of the second, across rounds.
    const order = clips.slice()
    let cursor = 0
    const next = () => {
      const i = cursor
      const j = i + Math.floor(Math.random() * Math.min(count - 2, count - i))
      const clip = order[j]
      order[j] = order[i]
      order[i] = clip
      cursor = (i + 1) % count
      return clip
    }
    return { clips, next }
  }
  const last = [-1, -1], pairs = count / 2
  const next = side => {
    const previous = last[side]
    let take = Math.floor(Math.random() * (previous < 0 ? pairs : pairs - 1))
    if (previous >= 0 && take >= previous) take++
    last[side] = take
    return clips[2 * take + side]
  }
  return { clips, next }
}

// Each material has its own cooldown. A burst of cars must not hide a wall impact.
class ImpactPlayer {
  constructor(ctx, out, recovery = .32) {
    this.ctx = ctx
    this.out = out
    this.recovery = recovery
    this.last = -Infinity
    this.previous = new Map()
  }
  next(clips) {
    if (clips.length === 1) return clips[0]
    const prev = this.previous.get(clips) ?? -1
    let i = Math.floor(Math.random() * (prev < 0 ? clips.length : clips.length - 1))
    if (prev >= 0 && i >= prev) i++
    this.previous.set(clips, i)
    return clips[i]
  }
  stop() {
    this.last = -Infinity
    if (!this.voice) return
    const { sources, gain } = this.voice
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, .006)
    for (const src of sources) src.stop(this.ctx.currentTime + .035)
    this.voice = null
  }
  play(clips, level, cooldown, detail, pitch = 1, pan, offset) {
    const now = this.ctx.currentTime, gap = now - this.last
    if (gap < cooldown) return
    this.stop()
    this.last = now
    const gain = this.ctx.createGain()
    gain.gain.value = level * (.58 + .42 * clamp((gap - .085) / this.recovery))
    let panner
    if (pan != null && this.ctx.createStereoPanner) {
      panner = this.ctx.createStereoPanner()
      panner.pan.value = pan
      gain.connect(panner).connect(this.out)
    } else gain.connect(this.out)
    const sources = new Set()
    this.voice = { sources, gain, panner }
    const rate = offset != null ? pitch : pitch * (1 + (pan == null ? .05 : .14) * (Math.random() - .5))
    const start = bank => {
      const src = this.ctx.createBufferSource()
      src.buffer = this.next(bank)
      src.playbackRate.value = rate
      src.connect(gain)
      sources.add(src)
      src.onended = () => {
        sources.delete(src)
        if (!sources.size && this.voice?.sources === sources) this.voice = null
      }
      src.start(now, offset ?? 0)
    }
    start(clips)
    if (detail) start(detail)
    return this.voice
  }
}

// Follow one nearby source. Returning to earshot joins the remaining flow
// at the current simulation time without replaying the initial pressure burst.
class TrackedFlow extends ImpactPlayer {
  queue(clips, owner, distance, pan, weight, elapsed, hold = 0) {
    const level = weight * (1 - distance / 90) / (1 + distance / 24)
    // Nearly equidistant grain streams can trade places as their piles
    // rise. Prefer the playing take on ties without boosting its gain.
    const priority = this.voice?.owner === owner ? level * (1 + hold) : level
    if (!this.best || priority > this.best.priority) this.best = { clips, owner, level, pan, elapsed, priority }
  }
  flush() {
    const best = this.best
    this.best = null
    if (!best || best.owner.hit) {
      if (this.voice) this.stop()
      return
    }
    const { clips, owner, level, pan } = best
    if (this.voice?.owner === owner) {
      this.voice.gain.gain.setTargetAtTime(level, this.ctx.currentTime, .026)
      this.voice.panner?.pan.setTargetAtTime(pan, this.ctx.currentTime, .026)
      return
    }
    const voice = this.play(clips, level, .22, null, 1, pan, best.elapsed)
    if (voice) voice.owner = owner
  }
  stop() {
    this.best = null
    super.stop()
  }
}

// A single wreck can release several bodies. Keep the strongest nearby
// landing per frame and let two tails overlap without a cascade of splashes.
class DebrisLandings {
  constructor(ctx, out, spacing, recovery) {
    this.ctx = ctx
    this.spacing = spacing
    this.recovery = recovery
    this.voices = [new ImpactPlayer(ctx, out), new ImpactPlayer(ctx, out)]
    this.voices[1].previous = this.voices[0].previous
    this.stop()
  }
  stop() {
    for (const v of this.voices) v.stop()
    this.best = null
  }
  get last() {
    return this.voices[1].last
  }
  queue(clips, distance, pan, weight, group) {
    // When a whole row falls, let the teeth compete for one landing so the
    // later lip can use the second voice. A rejected candidate costs nothing.
    if (distance >= 90 || group?.played) return
    const level = .88 * weight * (1 - distance / 90)
    if (!this.best || level > this.best.level) this.best = { clips, level, pan, weight, group }
  }
  flush() {
    if (!this.best) return
    const { clips, level, pan, weight, group } = this.best
    this.best = null
    const [older, newer] = this.voices
    const now = this.ctx.currentTime
    if (now - newer.last < this.spacing || now - older.last < this.recovery) return
    if (group) group.played = true
    older.play(clips, level, 0, null, 1.25 - .3 * weight, pan)
    this.voices.reverse()
  }
}

// One foreground impact and one quieter follow-up per material. Store the
// loudest hit separately so its pan, pitch and glass layer stay attached.
// The other hits share a bounded mix, even when a whole block goes at once.
class Breaks {
  constructor(ctx, out, clips, cooldown, recovery = .32) {
    this.ctx = ctx
    this.clips = clips
    this.cooldown = cooldown
    this.main = new ImpactPlayer(ctx, out, recovery)
    this.layer = new ImpactPlayer(ctx, out, .22)
    this.layer.previous = this.main.previous
    this.clear()
  }
  clear() {
    this.count = this.sum = this.balance = this.pitches = this.peak = 0
    this.second = 0
    this.primaryDetail = this.otherDetail = null
    this.following = false
  }
  stop() {
    this.main.stop()
    this.layer.stop()
    this.clear()
  }
  strike(level, pitch = 1, detail = null, clips = this.clips) {
    this.queue(level, undefined, pitch, detail, clips)
    this.flush()
  }
  queue(level, pan, pitch, detail = null, clips = this.clips) {
    this.count++
    this.sum += level
    this.balance += level * (pan ?? 0)
    this.pitches += level * pitch
    // Keep the two strongest takes' banks when several stages of ice
    // compete for the same pair of voices in one frame.
    const primary = !this.following && level > this.peak
    // A louder hit can displace an earlier contact in the same frame.
    // Keep the displaced material with the follow-up, even if both have detail.
    const other = primary ? this.primaryDetail : detail
    if (other && (primary || level > this.second || !this.otherDetail)) this.otherDetail = other
    if (primary) {
      this.second = this.peak
      this.secondClips = this.peakClips
      this.peak = level
      this.peakClips = clips
      this.pan = pan
      this.pitch = pitch
      this.primaryDetail = detail
    } else if (level > this.second) {
      this.second = level
      this.secondClips = clips
    }
    if (this.following) this.peak = Math.max(this.peak, level)
  }
  flush() {
    if (!this.count) return
    const now = this.ctx.currentTime, gap = now - this.main.last
    const density = Math.min(1, (this.count - 1) / 4)
    if (!this.following && gap >= this.cooldown) {
      this.main.play(this.peakClips, this.peak * (1 + .14 * density), 0,
        this.primaryDetail, this.pitch, this.pan)
      if (--this.count === 0) return this.clear()
      this.following = true
      this.sum -= this.peak
      this.balance -= this.peak * (this.pan ?? 0)
      this.pitches -= this.peak * this.pitch
      this.peak = this.sum / this.count
      return
    }
    // Wait for separation, but keep the final event even if the runner stops.
    if (gap < .032 || now - this.layer.last < Math.max(.065, this.cooldown * .5)) return
    const pan = this.pan == null ? undefined : this.balance / this.sum
    const pitch = this.pitches / this.sum
    const clips = this.following ? this.secondClips : this.peakClips
    const detail = this.following ? this.otherDetail : this.primaryDetail ?? this.otherDetail
    this.layer.play(clips, this.peak * (.72 + .22 * density), 0, detail,
      pitch * (pitch >= 1.3 ? 1.075 : 1.13), pan)
    this.clear()
  }
}

// Leave normal impacts linear. Soften only summed peaks, reserving headroom
// for steps and wind. Halve before the shaper to accept inputs above unity.
function impactBus(ctx, out) {
  if (!ctx.createWaveShaper) return out
  const input = ctx.createGain(), guard = ctx.createWaveShaper()
  input.gain.value = .5
  guard.curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const x = (i - 2048) / 1024
    return Math.abs(x) <= .6 ? x : Math.sign(x) * (.6 + .17 * Math.tanh((Math.abs(x) - .6) / .17))
  })
  input.connect(guard).connect(out)
  return input
}

// A material keeps its immediate hit and follow-up. Count actual events before
// cooldowns, so a single crowded frame can still unfold across the stereo field.
const cascadeLayers = [
  { count: 3, delay: .060, gain: 1.15 },
  { count: 5, delay: .112, gain: .92 },
  { count: 8, delay: .166, gain: .74 },
]
const wood = { rates: [.54, .78, 1.23], gain: 1, wave: 1.5 }
const heavy = { rates: [.72, .91, 1.16], gain: .78, wave: 1.32 }
const bear = { rates: [.78, .94, 1.09], gain: .43, wave: 1.08 }
const stag = { rates: [.83, .97, 1.15], gain: .48, wave: 1.12 }
const rhino = { ...heavy, gain: .49, wave: 1.12 }
const feline = { rates: [.84, .98, 1.12], gain: .44, wave: 1.11 }
const brittle = { rates: [.83, 1.09, 1.25], gain: .69, wave: 1.22 }
const metal = { rates: [.71, .94, 1.19], gain: .83, wave: 1.32 }
const profiles = {
  banyan: heavy, banyanLand: heavy,
  tree: wood, mast: wood, boat: wood, sailboat: wood, funnel: metal,
  shrub: brittle, sail: brittle, tiles: brittle, gravel: brittle, glass: brittle,
  timber: wood, timberHit: wood,
  // A roof already contains several falling beams. Keep background hits short and light.
  timberCollapse: { rates: [.87, 1.07, 1.18], gain: .51, wave: 1.06 },
  pole: metal, blade: metal, rotor: metal, turbine: metal, car: metal, steamer: metal,
  rock: heavy, stone: heavy, lavaBomb: { rates: [.76, .95, 1.18], gain: .64, wave: 1.20 }, facade: heavy, collapse: heavy,
  coach: { rates: [.81, .97, 1.16], gain: .46, wave: 1.1 },
  floe: { rates: [.79, .96, 1.14], gain: .43, wave: 1.11 },
  icicle: { rates: [.82, 1.01, 1.16], gain: .46, wave: 1.1 },
  iceLedge: { rates: [.78, .96, 1.1], gain: .41, wave: 1.07 },
  campHide: { rates: [.78, 1.03, 1.17], gain: .49, wave: 1.08 },
  iceCamp: { rates: [.82, .96, 1.14], gain: .43, wave: 1.06 },
  rimBlock: { rates: [.77, .96, 1.14], gain: .54, wave: 1.13 },
  craterRim: { rates: [.73, .94, 1.08], gain: .43, wave: 1.08 },
  crystalBlade: { rates: [.83, 1.05, 1.17], gain: .54, wave: 1.14 },
  crystalFan: { rates: [.78, .97, 1.12], gain: .51, wave: 1.12 },
  crystalCluster: { rates: [.76, .94, 1.09], gain: .47, wave: 1.09 },
  magmaBubble: { rates: [.81, 1.04, 1.22], gain: .54, wave: 1.14 },
  platePiece: { rates: [.84, 1.09, 1.24], gain: .55, wave: 1.13 },
  lavaPlate: { rates: [.78, .96, 1.11], gain: .49, wave: 1.1 },
  fountainRim: { rates: [.84, 1.07, 1.23], gain: .58, wave: 1.15 },
  fountain: { rates: [.77, .94, 1.11], gain: .54, wave: 1.12 },
  ironScale: { rates: [.81, 1.06, 1.21], gain: .55, wave: 1.14 },
  iron: { rates: [.76, .94, 1.1], gain: .53, wave: 1.13 },
  pumiceSmall: { rates: [.84, 1.08, 1.26], gain: .57, wave: 1.16 },
  pumice: { rates: [.79, .97, 1.15], gain: .55, wave: 1.13 },
  domeShell: { rates: [.78, 1.05, 1.22], gain: .59, wave: 1.16 },
  lavaDome: { rates: [.76, .93, 1.14], gain: .54, wave: 1.12 },
  archCrown: { rates: [.82, 1, 1.2], gain: .61, wave: 1.12 }, archPier: heavy,
  lavaArch: { rates: [.76, .92, 1.09], gain: .54, wave: 1.1 },
  smokerLip: brittle, smokerSide: heavy, smoker: { rates: [.81, .98, 1.15], gain: .59, wave: 1.15 },
  sulfurSide: brittle, sulfur: { rates: [.81, .98, 1.16], gain: .62, wave: 1.14 },
  crack: brittle, cap: heavy, ice: heavy,
  contact: { rates: [.76, .93, 1.15], gain: .65, wave: 1 },
}

class ImpactCascades {
  constructor(ctx, out) {
    this.ctx = ctx
    this.groups = new Map()
    this.ready = []
    // Share a fixed pool across materials, including overlapping city damage.
    this.voices = Array.from({ length: 9 }, () => new ImpactPlayer(ctx, out, .12))
    for (const v of this.voices) v.previous = this.voices[0].previous
    this.stop()
  }
  stop() {
    this.last = -Infinity
    this.groups.clear()
    this.ready.length = this.cursor = 0
    for (const v of this.voices) v.stop()
  }
  add(kind, clips, level, pitch = 1, pan, profile = profiles[kind]) {
    const now = this.ctx.currentTime
    let g = this.groups.get(kind)
    if (!g) {
      g = { profile, start: -Infinity, last: -Infinity }
      this.groups.set(kind, g)
    }
    if (pan != null) level *= g.profile.wave
    else pan = 0
    if (now - g.start >= .21) {
      g.start = now
      g.count = g.next = g.sum = g.balance = g.pitches = 0
      g.strongest = -Infinity
      g.left = g.right = pan
    }
    // A direct strike and a pressure launch count together but use different takes.
    if (level > g.strongest) {
      g.strongest = level
      g.clips = clips
    }
    g.count++
    g.sum += level
    g.pitches += level * pitch
    g.balance += level * pan
    g.left = Math.min(g.left, pan)
    g.right = Math.max(g.right, pan)
  }
  flush() {
    const now = this.ctx.currentTime
    if (now - this.last < .02) return
    this.ready.length = 0
    let active = 0
    for (const g of this.groups.values()) {
      const age = now - g.start, layer = cascadeLayers[g.next]
      if (g.count < 3 || age > .26) continue
      active++
      if (layer && g.count >= layer.count && age >= layer.delay && now - g.last >= .043)
        this.ready.push(g)
    }
    if (!this.ready.length) return
    // Stagger competing materials instead of summing every onset on one sample.
    // Older layers go first. Never attenuate a material's original two voices here.
    if (this.ready.length > 3) this.ready.sort((a, b) => a.last - b.last || b.sum - a.sum)
    for (let n = 0; n < Math.min(3, this.ready.length); n++) {
      const g = this.ready[n], i = g.next++, center = g.balance / g.sum
      if (!i) g.leftFirst = center >= 0
      const edge = (i === 1) === g.leftFirst ? g.left : g.right
      const pan = i ? clamp(edge * 1.3, -.86, .86) : center
      const density = clamp((g.count - 3) / 9)
      const level = g.sum / g.count * (1 + .35 * density) * g.profile.gain *
        cascadeLayers[i].gain / Math.sqrt(active)
      const pitch = g.pitches / g.sum * g.profile.rates[i]
      const voice = this.voices[this.cursor++ % this.voices.length]
      voice.play(g.clips, level, 0, null, pitch, pan)
      g.last = this.last = now
    }
  }
}

export class Sound {
  constructor(cityPcm, grassPcm, ridgePcm, beachPcm, seaPcm, desertPcm,
    swooshPcm, wallPcm, carPcm, towerPcm, treePcm, relaunchPcm, vortexPcm, rockPcm, icePcm, sandPcm, dinosaurPcm, snowPcm,
    turbinePcm, banyanPcm, creaturePcm = {}, shipPcm, timberPcm, foley = {}) {
    this.on = true
    this.cityPcm = cityPcm
    this.grassPcm = grassPcm
    this.ridgePcm = ridgePcm
    this.beachPcm = beachPcm
    this.seaPcm = seaPcm
    this.desertPcm = desertPcm
    this.swooshPcm = swooshPcm
    this.vortexPcm = vortexPcm
    this.wallPcm = wallPcm
    this.sandPcm = sandPcm
    this.snowPcm = snowPcm
    this.dinosaurPcm = dinosaurPcm
    this.carPcm = carPcm
    this.towerPcm = towerPcm
    this.treePcm = treePcm
    this.rockPcm = rockPcm
    this.icePcm = icePcm
    this.turbinePcm = turbinePcm
    this.banyanPcm = banyanPcm
    this.creaturePcm = creaturePcm
    this.shipPcm = shipPcm
    this.timberPcm = timberPcm
    this.foley = foley
    this.relaunchPcm = relaunchPcm
    this.giantHits = new Map()
    this.breakVoices = []
  }
  init() {
    this.prepare(this.age, true)
    if (this.failed) return
    try {
      if (this.ctx?.state === 'suspended') this.ctx.resume()?.catch(error => this.disable(error))
      this.pendingLoop?.start()
      this.pendingLoop = null
    } catch (error) {
      this.disable(error)
    }
  }
  disable(error) {
    if (this.failed) return
    this.failed = true
    this.on = false
    this.pendingLoop = this.passage = null
    this.eras?.select(-1)
    this.out?.disconnect?.()
    this.ctx?.close?.()?.catch(() => {})
    this.onUnavailable?.(error)
  }
  selectAge(age) {
    this.age = age
    this.eras?.select(age)
  }
  warm(age) {
    if (!this.failed && this.eras) this.eras.warm(age, age === 7 ? 1 : 3)
  }
  // Build buffers and routing silently. Only a user gesture may start playback.
  prepare(age, gesture = false) {
    if (this.ctx || this.failed) return
    this.age = age
    const C = window.AudioContext || window.webkitAudioContext
    if (!C) return this.disable()
    try {
      this.ctx = new C()
    } catch (error) {
      // Some hosts allow context creation only on the first gesture.
      if (gesture) this.disable(error)
      return
    }
    try {
      if (age != null) this.eras = new EraAudio(error => this.disable(error))
      this.buildGraph(this.ctx)
      this.selectAge(age)
    } catch (error) {
      if (age == null) throw error // Surface invalid source data to offline renderers.
      this.disable(error)
    }
  }
  buildGraph(c) {
    // Offline renderers omit the age and keep the eager decoder.
    const forAge = age => (bytes, count, channels, rate) => {
      const decode = () => pcmClips(c, bytes, count, channels, rate)
      return this.eras && age != null ? this.eras.bank(age, count, decode) : decode()
    }
    this.out = c.createGain()
    this.out.connect(c.destination)
    if (this.dinosaurPcm)
      this.dinosaurs = new DinosaurCalls(c, this.out, pcmClips(c, this.dinosaurPcm, 1)[0])
    if (this.swooshPcm) {
      const [sweep] = pcmClips(c, this.swooshPcm, 1, 2, 48000)
      const vortex = this.vortexPcm && pcmClips(c, this.vortexPcm, 1, 2)[0]
      this.swoosh = new Swoosh(c, this.out, sweep, vortex)
    }
    if (this.wallPcm) this.wallSound = new WallSound(c, this.out, this.wallPcm)
    if (this.foley.lavaFront)
      this.lavaFront = new FrontSound(c, this.out, pcmClips(c, this.foley.lavaFront, 1, 1, 20000)[0], .69, .135)
    if (this.foley.iceFront)
      this.iceFront = new FrontSound(c, this.out, pcmClips(c, this.foley.iceFront, 1, 1, 20000)[0], .46, .085)
    if (this.foley.waterWake) {
      const split = 116000 * 4 // Stereo 16 kHz, 7.25 s of spray then 7.8 s of rushing water.
      const loop = bytes => pcmClips(c, bytes, 1, 2, 16000)[0]
      this.wakeSound = new WakeSound(c, this.out,
        loop(this.foley.waterWake.subarray(0, split)), loop(this.foley.waterWake.subarray(split)))
    }
    if (this.sandPcm) {
      const split = 84000 * 4 // 4.2 s of grains, then 4.5 s of wind at 20 kHz stereo.
      const loop = bytes => pcmClips(c, bytes, 1, 2, 20000)[0]
      this.sandSound = new SandSound(c, this.out,
        loop(this.sandPcm.subarray(0, split)), loop(this.sandPcm.subarray(split)))
    }
    if (this.snowPcm) {
      const split = 138000 * 2 // Mono 20 kHz, left 6.9 s then right 7.45 s.
      const bank = bytes => pcmClips(c, bytes, 1, 1, 20000)[0]
      this.snowSound = new SnowSound(c, this.out,
        bank(this.snowPcm.subarray(0, split)), bank(this.snowPcm.subarray(split)))
    }
    if (this.relaunchPcm) {
      this.relaunchClips = pcmClips(c, this.relaunchPcm, 1, 2)
      this.relaunch = new ImpactPlayer(c, this.out)
    }
    const impacts = this.impacts = impactBus(c, this.out)
    if (this.banyanPcm) {
      // Two uprootings (1.22 s), then two canopy impacts (1.12 s), mono 24 kHz.
      const split = 2 * 29280 * 2
      this.banyanRoots = pcmClips(c, this.banyanPcm.subarray(0, split), 2)
      this.banyanFalls = pcmClips(c, this.banyanPcm.subarray(split), 2)
      this.banyans = new Breaks(c, impacts, this.banyanRoots, .22)
    }
    if (this.turbinePcm) {
      let offset = 0
      const pair = ms => {
        const start = offset
        offset += 2 * 24 * ms * 2 // Two mono 24 kHz, 16-bit takes.
        return pcmClips(c, this.turbinePcm.subarray(start, offset), 2)
      }
      this.turbine = {
        knock: pair(320), blade: pair(540), rotor: pair(620),
        mast: pair(880), ground: pair(680), water: pair(820),
      }
      this.turbineKnocks = new ImpactPlayer(c, impacts)
      this.turbines = new Breaks(c, impacts, this.turbine.mast, .18)
      this.turbineLandings = new DebrisLandings(c, impacts, .16, 1.15)
    }
    if (this.foley.passage) {
      const decode = forAge(7)
      this.passage = new PassageSound(c, this.out, this.foley.passage,
        (_, bytes, count, channels) => decode(bytes, count, channels))
    }
    if (this.rockPcm) {
      const stopEnd = 2 * 4320 * 2
      this.rockStops = pcmClips(c, this.rockPcm.subarray(0, stopEnd), 2)
      this.rockBreaks = pcmClips(c, this.rockPcm.subarray(stopEnd), 3)
      this.rockKnocks = new ImpactPlayer(c, this.out, .36)
      this.rocks = new Breaks(c, impacts, this.rockBreaks, .09, .36)
    }
    if (this.foley.lavaBombHits) {
      // Two 200 ms knocks, then three 520 ms contact and three 580 ms venting takes.
      const bytes = this.foley.lavaBombHits
      if (bytes.length !== 148000) throw Error('Invalid lava bomb sound bank')
      this.bombStops = pcmClips(c, bytes.subarray(0,16000), 2, 1, 20000)
      this.bombHits = new Breaks(c, impacts, pcmClips(c, bytes.subarray(16000,78400), 3, 1, 20000), .09, .36)
      this.bombRuptures = pcmClips(c, bytes.subarray(78400), 3, 1, 20000)
    }
    if (this.icePcm) {
      // Three takes each: 280 ms fissure, 440 ms cap and 620 ms collapse.
      const crackEnd = 3 * 6720 * 2, capEnd = crackEnd + 3 * 10560 * 2
      this.iceCracks = pcmClips(c, this.icePcm.subarray(0, crackEnd), 3)
      this.iceCaps = pcmClips(c, this.icePcm.subarray(crackEnd, capEnd), 3)
      this.iceBreaks = pcmClips(c, this.icePcm.subarray(capEnd), 3)
      this.ice = new Breaks(c, impacts, this.iceBreaks, .12)
    }
    if (this.treePcm) {
      const stopEnd = 2 * 5040 * 2 // Two 210 ms knocks followed by three 310 ms breaks.
      this.treeStops = pcmClips(c, this.treePcm.subarray(0, stopEnd), 2)
      this.treeSnaps = pcmClips(c, this.treePcm.subarray(stopEnd), 3)
      this.treeKnocks = new ImpactPlayer(c, this.out, .28)
      this.trees = new Breaks(c, impacts, this.treeSnaps, .09)
    }
    if (this.towerPcm) {
      const stopEnd = 2 * 5280 * 2, wallEnd = stopEnd + 3 * 16320 * 2
      this.towerStops = pcmClips(c, this.towerPcm.subarray(0, stopEnd), 2)
      this.towerBreaks = pcmClips(c, this.towerPcm.subarray(stopEnd, wallEnd), 3)
      this.towerGlass = pcmClips(c, this.towerPcm.subarray(wallEnd), 2)
      this.towerKnocks = new ImpactPlayer(c, this.out, .55)
      this.towers = new Breaks(c, impacts, this.towerBreaks, .11, .55)
    }
    if (this.carPcm) {
      this.carKnocks = new ImpactPlayer(c, this.out)
      const split = 2 * 6000 * 2 // Two quarter-second stops, followed by four half-second launches.
      this.carStops = pcmClips(c, this.carPcm.subarray(0, split), 2)
      this.carLaunches = pcmClips(c, this.carPcm.subarray(split), 4)
      this.cars = new Breaks(c, impacts, this.carLaunches, .085)
      this.metal = new Breaks(c, impacts, this.carStops, .1)
    }

    // Keep direct hits independent of the pressure wave. Variants of one
    // material share its two voices rather than multiplying with stage count.
    const wave = (clips, cooldown) => clips && new Breaks(c, impacts, clips, cooldown)
    this.wave = {
      banyan: wave(this.banyanRoots, .24), banyanLand: wave(this.banyanFalls, .28),
      car: wave(this.carLaunches, .12), tree: wave(this.treeSnaps, .125),
      pole: wave(this.carStops, .14), glass: wave(this.towerGlass, .14),
      facade: wave(this.towerBreaks, .17), collapse: wave(this.towerBreaks, .24),
      rock: wave(this.rockBreaks, .14), lavaBomb: wave(this.bombRuptures, .14), ice: wave(this.iceBreaks, .20),
      blade: wave(this.turbine?.blade, .14), rotor: wave(this.turbine?.rotor, .16),
      turbine: wave(this.turbine?.mast, .24),
    }
    const w = this.wave
    const cues = {
      banyan: [w.banyan, 1.32, 1], banyanLand: [w.banyanLand, 1.2, 1],
      car: [w.car, .64, 1], tree: [w.tree, .55, 1], shrub: [w.tree, .32, 1.32],
      pole: [w.pole, .54, 1.36],
      blade: [w.blade, .94, 1], rotor: [w.rotor, .94, 1], turbine: [w.turbine, 1.08, 1],
      glass: [w.glass, 1.95, 1], facade: [w.facade, .36, 1.2], collapse: [w.collapse, .78, .85],
      lavaBomb: [w.lavaBomb, .65, .96],
      rock: [w.rock, .5, 1], gravel: [w.rock, .32, 1.26], stone: [w.rock, .63, .82],
      crack: [w.ice, .4, 1, this.iceCracks], cap: [w.ice, .5, 1, this.iceCaps], ice: [w.ice, .62, 1],
    }
    if (this.timberPcm) {
      // Three mono takes per stage in docs/audio/ancient/prepare.py order.
      let offset = 0
      const trio = ms => {
        const start = offset
        offset += ms * 20 * 2 * 3
        return forAge(2)(this.timberPcm.subarray(start, offset), 3, 1, 20000)
      }
      const bank = this.timber = {
        tiles: trio(510), doors: trio(540), hit: trio(700), collapse: trio(930),
      }
      if (offset !== this.timberPcm.length) throw new Error('Invalid timber sound bank')
      this.eaveHits = wave(bank.tiles, .14)
      this.timberHits = new Breaks(c, impacts, bank.hit, .11, .45)
      w.tiles = wave(bank.tiles, .17)
      w.timber = wave(bank.doors, .18)
      w.timberCollapse = wave(bank.collapse, .26)
      cues.tiles = [w.tiles, 1.27, 1]
      cues.timber = [w.timber, 1.08, 1]
      cues.timberCollapse = [w.timberCollapse, 1.15, 1]
    }
    const entries = new Map()
    this.hulls = {}
    if (this.shipPcm) {
      // Two 20 kHz mono takes per cue, in docs/audio/ships/prepare.py order.
      let offset = 0
      const pair = ms => {
        const start = offset
        offset += ms * 20 * 2 * 2
        return pcmClips(c, this.shipPcm.subarray(start, offset), 2, 1, 20000)
      }
      const ship = this.ship = {
        funnel: pair(640), steamer: pair(840), sail: pair(620), mast: pair(670),
        sailboat: pair(740), boat: pair(470), funnelEntry: pair(650), mastEntry: pair(650),
        steamerEntry: pair(910), sailboatEntry: pair(780), boatEntry: pair(520),
        knock: pair(240), steelKnock: pair(280),
      }
      if (offset !== this.shipPcm.length) throw new Error('Invalid ship sound bank')
      for (const [kind, level] of Object.entries({
        funnel: .98, steamer: 1.04, sail: 1.34, mast: 1.22, sailboat: 1.16, boat: 1.16,
      })) {
        w[kind] = wave(ship[kind], .18)
        cues[kind] = [w[kind], level, 1]
      }
      this.shipKnocks = new ImpactPlayer(c, impacts)
      this.lastShip = -Infinity
      this.waterSteps = c.createGain()
      this.waterSteps.gain.value = 1
      this.waterSteps.connect(this.out)
      // A mast and a hull can touch the water in the same frame.
      this.hullEntries = new DebrisLandings(c, impacts, .068, .76)
      this.rigEntries = new DebrisLandings(c, impacts, .10, .72)
      for (const type of ['steamer', 'sailboat', 'boat']) {
        this.hulls[type] = wave(ship[type], .13)
        entries.set(type+'Entry', this.hullEntries)
      }
      for (const kind of ['mastEntry', 'funnelEntry', 'knock', 'steelKnock'])
        entries.set(kind, this.rigEntries)
    }
    // Each creature has two takes per stage. A landing must never cut off a
    // launch, even when reduced motion brings them close together.
    const warnings = new Map()
    for (const [type, [pcm, material, hitMs, liftMs, landMs, entries, alertMs]] of Object.entries(this.creaturePcm)) {
      let offset = 0
      const pair = ms => {
        const start = offset
        offset += ms * 20 * 2 * 2 // 20 kHz, two mono 16-bit clips
        return forAge(creatureAge[type])(pcm.subarray(start, offset), 2, 1, 20000)
      }
      const profile = { heavy, metal, wood, brittle, feline, rhino, stag, bear }[material]
      const hit = wave(pair(hitMs), .16)
      this.giantHits.set(type, { hit, profile })
      // Wildlife contacts retain their position and count with nearby launches.
      cues[type+'Hit'] = [hit, 1.06, 1, hit.clips, profile, type]
      const land = type === 'pterosaur' ? 'pterosaurRecover' : type + 'Land'
      w[type] = wave(pair(liftMs), .19)
      w[land] = wave(pair(landMs), .23)
      cues[type] = [w[type], 1.14, 1, w[type].clips, profile]
      cues[land] = [w[land], 1.27, 1, w[land].clips, profile]
      // Different entry poses share the same two voices and density window.
      for (const [pose, ms] of Object.entries(entries ?? {}))
        cues[type+pose] = [w[land], 1.27, 1, pair(ms), profile, land]
      if (alertMs) {
        const warning = { voice: new ImpactPlayer(c, impacts), clips: pair(alertMs) }
        this.giantHits.get(type).warning = warning
        warnings.set(type + 'Alert', warning)
      }
      if (offset !== pcm.length || !profile) throw new Error('Invalid creature sound bank: ' + type)
    }
    this.cascades = new ImpactCascades(c, impacts)
    this.blockVoice = new ImpactPlayer(c, impacts)
    this.contacts = new Map()
    for (const [kind, data] of Object.entries(this.foley.contacts ?? {}))
      this.contacts.set(kind, pcmClips(c, data, 2, 1, 20000))
    if (this.foley.pileHits) {
      const bank = this.pile = impactTakes(forAge(1), this.foley.pileHits, [
        ['pileLoose',2,235], ['pileCrest',2,275], ['pileCore',2,315],
        ['pileBoard',2,240], ['pileCap',2,255], ['pileSpade',2,340],
        ['scatter',3,325], ['strip',3,375], ['slide',3,465], ['shear',3,480],
        ['breakUp',3,555], ['blast',3,625], ['rake',2,345],
        ['pileChunkDrop',4,215], ['pileChipDrop',4,280], ['pileSmallDrop',3,170], ['pileSkipDrop',3,185],
        ['pileBoardDrop',3,320], ['pileCapDrop',3,205], ['pileSpadeDrop',3,410], ['pileSpadeSettleDrop',2,255],
      ])
      for (const [key, clips] of Object.entries(bank))
        if (key.startsWith('pile')) this.contacts.set(key, clips)
      this.pileFrame = new DebrisLandings(c, impacts, .115, .42)
      this.pileSpades = new DebrisLandings(c, impacts, .115, .42)
      // Preserve the gravel and rock counters for partial and full hits.
      cues.pileScatter = [w.rock, .79, 1, bank.scatter, profiles.gravel, 'gravel']
      cues.pileStrip = [w.rock, .89, 1, bank.strip, profiles.gravel, 'gravel']
      cues.pileSlide = [w.rock, .87, 1, bank.slide, profiles.gravel, 'gravel']
      cues.pileShear = [w.rock, .95, 1, bank.shear, profiles.gravel, 'gravel']
      cues.pileBreak = [w.rock, .87, 1, bank.breakUp, profiles.rock, 'rock']
      cues.coalPile = [w.rock, .96, 1, bank.blast, profiles.rock, 'rock']
      w.pileRake = wave(bank.rake, .14)
      cues.pileRake = [w.pileRake, .92, 1]
    }
    if (this.foley.barrelHits) {
      const bank = this.barrel = impactTakes(forAge(1), this.foley.barrelHits, [
        ['barrelBand',2,275], ['barrelLip',2,210], ['barrelHead',2,320],
        ['tip',3,330], ['gust',2,380], ['roll',2,1950], ['shortRoll',2,1950],
        ['split',3,500], ['crush',3,475], ['blast',3,550],
        ['barrelStaveDrop',4,245], ['barrelHoopDrop',3,355], ['barrelHeadDrop',3,285],
      ])
      for (const [key, clips] of Object.entries(bank))
        if (key.startsWith('barrel')) this.contacts.set(key, clips)
      this.barrelRoll = new TrackedFlow(c, impacts)
      this.barrelHoops = new DebrisLandings(c, impacts, .115, .42)
      this.barrelHeads = new DebrisLandings(c, impacts, .115, .42)
      cues.barrelGust = [w.timber, .89, 1, bank.gust, wood, 'timber']
      cues.barrel = [w.timber, .88, 1, bank.blast, wood, 'timber']
    }
    if (this.foley.boilerHits) {
      const bank = this.boiler = impactTakes(forAge(1), this.foley.boilerHits, [
        ['boilerWheel',2,245], ['boilerBody',2,365], ['boilerHatch',2,330], ['boilerFlue',2,385],
        ['boilerValve',2,225], ['boilerDial',2,210], ['boilerPipe',2,285],
        ['shear',3,340], ['vent',2,390], ['jet',2,2550], ['burst',2,1260], ['hit',3,670], ['blast',3,725],
        ['boilerWheelDrop',3,285], ['boilerBrickDrop',4,270], ['boilerBodyDrop',3,475], ['rolling',2,1230],
        ['cover',2,435], ['stack',2,415], ['gauge',2,280],
      ])
      for (const [key, clips] of Object.entries(bank))
        if (key.startsWith('boiler')) this.contacts.set(key, clips)
      this.boilerSteam = new TrackedFlow(c, impacts)
      this.boilerRoll = new TrackedFlow(c, impacts)
      this.boilerWheels = new DebrisLandings(c, impacts, .115, .42)
      this.boilerBodies = new DebrisLandings(c, impacts, .115, .42)
      cues.boilerShear = [w.pole, .83, 1, bank.shear, metal, 'pole']
      cues.boilerVentWave = [w.pole, .91, 1, bank.vent, metal, 'pole']
      cues.boilerHit = [w.collapse, .77, 1, bank.hit, heavy, 'collapse']
      cues.boiler = [w.collapse, .81, 1, bank.blast, heavy, 'collapse']
      w.boilerBurst = wave(bank.burst, .24)
      w.boilerParts = wave(bank.cover, .14)
      cues.boilerCover = [w.boilerParts, .88, 1, bank.cover]
      cues.boilerStack = [w.boilerParts, .88, 1, bank.stack]
      cues.boilerGauge = [w.boilerParts, .88, 1, bank.gauge]
    }
    if (this.foley.tankHits) {
      const bank = this.tank = impactTakes(forAge(1), this.foley.tankHits, [
        ['tankPipe',2,270], ['tankLeg',2,295], ['tankShell',2,360], ['tankRoof',2,305],
        ['split',3,320], ['snap',3,480], ['vent',2,335], ['fold',2,450],
        ['jet',2,4750], ['tankPipeDrop',2,355], ['tankLegDrop',2,415],
        ['hit',3,915], ['blast',3,940], ['tankDeckDrop',3,570], ['surge',3,1320],
        ['tankStaveDrop',4,330], ['tankCapDrop',2,470],
      ])
      for (const [key, clips] of Object.entries(bank))
        if (key.startsWith('tank')) this.contacts.set(key, clips)
      this.tankFlow = new TrackedFlow(c, impacts)
      this.tankLandings = new DebrisLandings(c, impacts, .115, .42)
      w.tankSurge = wave(bank.surge, .24)
      cues.tankSurge = [w.tankSurge, 1.08, 1]
      cues.tankSplit = [w.pole, .86, 1, bank.split, metal, 'pole']
      cues.tankSnap = [w.pole, .82, 1, bank.snap, metal, 'pole']
      cues.tankVent = [w.pole, .88, 1, bank.vent, metal, 'pole']
      cues.tankFold = [w.pole, .77, 1, bank.fold, metal, 'pole']
      cues.tankHit = [w.collapse, .79, 1, bank.hit, heavy, 'collapse']
      cues.waterTower = [w.collapse, .84, 1, bank.blast, heavy, 'collapse']
    }
    if (this.foley.wagonHits) {
      const bank = this.wagon = impactTakes(forAge(1), this.foley.wagonHits, [
        ['wagonBuffer',2,285], ['wagonPivot',2,265], ['wagonHopper',2,245], ['wagonHollow',2,345],
        ['wagonLoad',2,255], ['tip',2,340], ['sweep',2,350], ['fan',3,365], ['pour',3,425],
        ['wagonLatchDrop',2,295], ['coalDrop',4,270], ['coalBounceDrop',3,175],
        ['wagonDerail',3,465], ['blast',3,500], ['wagonCrashDrop',3,440], ['wagonSettleDrop',2,295],
      ])
      for (const [key, clips] of Object.entries(bank))
        if (key.endsWith('Drop')) this.contacts.set(key, clips)
      // Keep the original gravel and vehicle budgets. The moving load
      // and its landings are secondary sounds, never extra fractures.
      cues.wagonTip = [w.rock, .84, 1, bank.tip, profiles.gravel, 'gravel']
      cues.wagonSweep = [w.rock, .84, 1, bank.sweep, profiles.gravel, 'gravel']
      cues.wagonFan = [w.rock, .82, 1, bank.fan, profiles.gravel, 'gravel']
      cues.coalWagon = [w.car, .68, 1, bank.blast, profiles.car, 'car']
      w.wagonPour = wave(bank.pour, .14)
      cues.wagonPour = [w.wagonPour, .84, 1]
    }
    if (this.foley.motorHits) {
      const bank = this.motor = impactTakes(forAge(1), this.foley.motorHits, [
        ['shell',2,260], ['wheel',2,230], ['canopy',2,295], ['nudge',2,335], ['slide',2,295],
        ['skid',3,500], ['tip',2,370], ['side',2,395], ['lift',3,455], ['throw',3,555],
        ['sway',3,320], ['blast',3,490], ['drop',3,490],
      ])
      this.contacts.set('motorSideDrop', bank.side)
      this.contacts.set('motorDrop', bank.drop)
      w.motorSway = wave(bank.sway, .12)
      cues.motorSway = [w.motorSway, .65, 1]
      cues.motorcar = [w.car, .68, 1, bank.blast, profiles.car, 'car']
    }
    if (this.foley.storeHits) {
      const bank = this.store = impactTakes(forAge(2), this.foley.storeHits, [
        ['storeGate',2,286], ['storePost',2,307], ['storeFloor',2,294], ['storeWall',2,306],
        ['storeSign',2,244], ['storeSpout',2,278], ['storeStraw',2,311], ['storeKnot',2,271], ['storeFill',2,257],
        ['pull',3,352], ['unlatch',3,413], ['strip',3,511], ['billow',3,557],
        ['collapse',3,631], ['blast',3,689],
        ['pour',2,2140], ['trickle',2,1520], ['spill',2,1680], ['scatter',2,1420],
        ['storeGateDrop',3,302], ['storePostDrop',3,284], ['storeFloorDrop',3,344], ['storeWallDrop',3,317],
        ['storeSignDrop',3,238], ['storeSpoutDrop',3,277], ['storeStrawDrop',3,358], ['storeKnotDrop',3,262],
      ])
      for (const [key, clips] of Object.entries(bank))
        if (key.startsWith('store')) this.contacts.set(key,clips)
      this.storePour = new TrackedFlow(c, impacts)
      this.storeSpill = new TrackedFlow(c, impacts)
      this.storePanels = new DebrisLandings(c, impacts, .115, .42)
      this.storeTrim = new DebrisLandings(c, impacts, .115, .42)
      this.storeGates = new DebrisLandings(c, impacts, .115, .42)
      cues.storePull = [w.timber, .83, 1, bank.pull, wood, 'timber']
      cues.storeUnlatch = [w.timber, .96, 1, bank.unlatch, wood, 'timber']
      cues.storeStrip = [w.timber, .89, 1, bank.strip, wood, 'timber']
      cues.storeBillow = [w.timber, .94, 1, bank.billow, wood, 'timber']
      cues.storeBreak = [w.timberCollapse, .89, 1, bank.collapse, profiles.timberCollapse, 'timberCollapse']
      cues.granary = [w.timberCollapse, .98, 1, bank.blast, profiles.timberCollapse, 'timberCollapse']
    }
    if (this.foley.lanternHits) {
      const bank = this.lantern = impactTakes(forAge(2), this.foley.lanternHits, [
        ['lanternStep',2,237], ['lanternStem',2,251], ['lanternLotus',2,228],
        ['lanternFrame',2,269], ['lanternCrown',2,284], ['lanternBud',2,352],
        ['snuff',3,438], ['puff',3,492],
        ['lift',3,338], ['gust',3,467], ['shear',3,379], ['breakUp',3,425], ['blast',3,483],
        ['lanternStepDrop',3,238], ['lanternStemDrop',3,242], ['lanternLotusDrop',3,214],
        ['lanternFrameDrop',3,298], ['lanternCrownDrop',3,317], ['lanternBudDrop',3,288], ['lanternSettleDrop',3,166],
      ])
      for (const [key, clips] of Object.entries(bank))
        if (key.startsWith('lantern')) this.contacts.set(key,clips)
      this.contacts.set('lanternPane',bank.lanternFrame)
      this.lanternEmbers = new ImpactPlayer(c, impacts, .22)
      this.lanternBody = new DebrisLandings(c, impacts, .115, .42)
      this.lanternTips = new DebrisLandings(c, impacts, .115, .42)
      cues.lanternLift = [w.rock, .77, 1, bank.lift, profiles.gravel, 'gravel']
      cues.lanternGust = [w.rock, .92, 1, bank.gust, profiles.gravel, 'gravel']
      cues.lanternShear = [w.rock, .76, 1, bank.shear, profiles.gravel, 'gravel']
      cues.lanternBreak = [w.rock, .83, 1, bank.breakUp, profiles.rock, 'rock']
      cues.stoneLantern = [w.rock, .88, 1, bank.blast, profiles.rock, 'rock']
    }
    if (this.foley.gateHits) {
      const bank = this.gate = impactTakes(forAge(2), this.foley.gateHits, [
        ['gateFoot',2,289], ['gateLowPost',2,302], ['gateHighPost',2,362],
        ['gateLowBeam',2,283], ['gateHighBeam',2,347], ['gateLowRoof',2,268],
        ['gateHighRoof',2,327], ['gateTablet',2,411],
        ['unhook',3,486], ['peel',3,579], ['wing',3,581], ['gust',3,617],
        ['collapse',3,788], ['blast',3,806],
        ['gateFootDrop',3,344], ['gatePostDrop',3,376], ['gateBeamDrop',3,313],
        ['gateTabletDrop',3,429], ['gateRoofDrop',3,498], ['gateSettleDrop',3,276],
      ])
      for (const [key, clips] of Object.entries(bank))
        if (key.startsWith('gate')) this.contacts.set(key,clips)
      // Tablets, beams and roofs all touch down within a third of a second.
      this.gateTablets = new DebrisLandings(c, impacts, .115, .42)
      this.gateBeams = new DebrisLandings(c, impacts, .115, .42)
      this.gateRoofs = new DebrisLandings(c, impacts, .115, .42)
      cues.gateUnhook = [w.timber, .89, 1, bank.unhook, wood, 'timber']
      cues.gatePeel = [w.timber, 1, 1, bank.peel, wood, 'timber']
      cues.gateWing = [w.timber, .8, 1, bank.wing, wood, 'timber']
      cues.gateGust = [w.timber, .8, 1, bank.gust, wood, 'timber']
      cues.gateBreak = [w.timber, .85, 1, bank.collapse, wood, 'timber']
      cues.paifang = [w.timber, .78, 1, bank.blast, wood, 'timber']
    }
    if (this.foley.stallHits) {
      const bank = this.stall = impactTakes(forAge(2), this.foley.stallHits, [
        ['stallTray',2,224], ['stallPersimmon',2,233], ['stallPear',2,195], ['stallMelon',2,238],
        ['stallSilk',2,305], ['stallHem',2,251], ['stallLamp',2,306], ['stallCap',2,310],
        ['stallCounter',2,255], ['stallPost',2,285], ['stallBrace',2,220],
        ['rake',3,319], ['gust',3,381], ['tug',3,428], ['peel',3,465],
        ['billow',3,525], ['collapse',3,452], ['blast',3,475],
        ['stallPersimmonDrop',4,165], ['stallPearDrop',4,135], ['stallMelonDrop',4,240],
        ['stallPersimmonRollDrop',3,365], ['stallPearRollDrop',3,470], ['stallMelonRollDrop',3,560],
        ['stallTrayDrop',3,262], ['stallWoodDrop',4,244], ['stallPostDrop',3,280],
        ['stallLampDrop',3,312], ['stallCapDrop',2,226], ['stallClothDrop',2,376],
      ])
      for (const [key,clips] of Object.entries(bank))
        if (key.startsWith('stall')) this.contacts.set(key,clips)
      this.stallWood = new DebrisLandings(c, impacts, .115, .42)
      this.stallTrim = new DebrisLandings(c, impacts, .115, .42)
      // A single sweep may empty all three trays and tear the fabric.
      // Keep the original timber counter for both direct and wave events.
      cues.stallRake = [w.timber, .73, 1, bank.rake, wood, 'timber']
      cues.stallGust = [w.timber, .9, 1, bank.gust, wood, 'timber']
      cues.stallTug = [w.timber, .86, 1, bank.tug, wood, 'timber']
      cues.stallPeel = [w.timber, 1, 1, bank.peel, wood, 'timber']
      cues.stallBreak = [w.timber, .88, 1, bank.collapse, wood, 'timber']
      cues.stall = [w.timber, .83, 1, bank.blast, wood, 'timber']
      w.stallBillow = wave(bank.billow, .18)
      cues.stallBillow = [w.stallBillow, .95, 1]
    }
    if (this.foley.oxHits) {
      const bank = this.ox = impactTakes(forAge(2), this.foley.oxHits, [
        ['oxBed',2,275], ['oxWheel',2,245], ['oxLoad',2,320], ['oxHide',2,265],
        ['oxHead',2,355], ['oxHorn',2,218], ['oxYoke',2,278], ['oxShaft',2,226],
        ['scatter',3,435], ['gust',3,490], ['hit',3,465], ['blast',3,530],
        ['oxBundleDrop',5,315], ['oxWheelDrop',3,289], ['oxShaftDrop',2,337],
        ['hoof',6,135], ['call',3,1660],
      ])
      for (const [key,clips] of Object.entries(bank))
        if (key.startsWith('ox')) this.contacts.set(key,clips)
      cues.oxGust = [w.timber, .94, 1, bank.gust, wood, 'timber']
      cues.oxCart = [w.timber, 1.07, 1, bank.blast, wood, 'timber']
      w.oxSlide = wave(bank.scatter, .18)
      cues.oxSlide = [w.oxSlide, .82, 1]
      this.oxHooves = new DebrisLandings(c, impacts, .11, .44)
      this.oxCalls = new DebrisLandings(c, impacts, 1.1, 1.42)
    }
    if (this.foley.coachHits) {
      const bank = this.coach = impactTakes(forAge(2), this.foley.coachHits, [
        ['coachCab',2,280], ['coachSeat',2,255], ['coachDriver',2,265], ['coachRear',2,250],
        ['coachFront',2,225], ['coachShaft',2,265], ['coachHorse',2,315], ['coachHead',2,380],
        ['hit',3,475], ['blast',3,525], ['axle',3,335], ['coachWheelDrop',3,265],
        ['coachRimDrop',2,345], ['hoof',6,150], ['call',3,1360],
      ])
      for (const [key,clips] of Object.entries(bank))
        if (key.startsWith('coach')) this.contacts.set(key,clips)
      w.coachHit = new Breaks(c, impacts, bank.hit, .11, .45)
      w.coach = wave(bank.blast, .18)
      w.coachAxle = wave(bank.axle, .18)
      cues.coachHit = [w.coachHit, .91, 1, bank.hit, profiles.coach, 'coach']
      cues.coach = [w.coach, .98, 1]
      cues.coachAxle = [w.coachAxle, .57, 1]
      this.coachHooves = new DebrisLandings(c, impacts, .11, .44)
      this.coachCalls = new DebrisLandings(c, impacts, 1.1, 1.42)
    }
    if (this.foley.floeHits) {
      const bank = this.floe = impactTakes(forAge(3), this.foley.floeHits, [
        ['deck',6,180], ['pond',6,195], ['flex',2,410], ['unload',2,350],
        ['piece',3,350], ['whole',3,475], ['peel',3,485], ['burst',3,565],
        ['rebound',3,390], ['touch',3,450], ['finish',3,405], ['flake',3,245], ['core',3,285],
      ])
      this.floeDeck = stepRotation(bank.deck)
      this.floePond = stepRotation(bank.pond)
      this.contacts.set('floeDrop', bank.touch)
      this.contacts.set('floeShardDrop', bank.flake)
      this.contacts.set('floeCoreDrop', bank.core)
      w.floeHit = wave(bank.whole, .12)
      w.floe = wave(bank.burst, .20)
      w.floeFlex = wave(bank.flex, .20)
      w.floeRebound = wave(bank.rebound, .14)
      w.floeFinish = wave(bank.finish, .20)
      cues.floePieceHit = [w.floeHit, 1.02, 1, bank.piece, profiles.floe, 'floe']
      cues.floeHit = [w.floeHit, 1.16, 1, bank.whole, profiles.floe, 'floe']
      cues.floePiece = [w.floe, 1.01, 1, bank.peel, profiles.floe, 'floe']
      cues.floe = [w.floe, 1.03, 1]
      cues.floeFlex = [w.floeFlex, .52, 1]
      cues.floeUnload = [w.floeFlex, .42, 1, bank.unload]
      cues.floeRebound = [w.floeRebound, .68, 1]
      cues.floeFinish = [w.floeFinish, .76, 1]
    }
    if (this.foley.icicleHits) {
      const bank = this.icicles = impactTakes(forAge(3), this.foley.icicleHits, [
        ['icicleShort',2,235], ['icicleLong',2,315], ['iceLedge',2,325],
        ['shortHit',3,355], ['longHit',3,425], ['lipHit',3,605],
        ['shortWind',3,365], ['longWind',3,465], ['lipWind',3,605],
        ['support',2,415], ['split',3,215], ['free',2,415],
        ['icicleShortIceDrop',3,315], ['icicleLongIceDrop',3,425], ['iceLedgeIceDrop',2,605],
        ['icicleShortSnowDrop',3,285], ['icicleLongSnowDrop',3,385], ['iceLedgeSnowDrop',2,485],
      ])
      for (const key of ['icicleShort','icicleLong','iceLedge'])
        for (const suffix of ['','IceDrop','SnowDrop']) this.contacts.set(key+suffix,bank[key+suffix])
      w.icicleHit = wave(bank.longHit, .12)
      w.icicle = wave(bank.longWind, .20)
      w.iceLedge = wave(bank.lipWind, .20)
      w.icicleSplit = wave(bank.split, .14)
      w.iceLedgeFree = wave(bank.free, .20)
      cues.icicleShortHit = [w.icicleHit, 1.07, 1, bank.shortHit, profiles.icicle, 'icicle']
      cues.icicleLongHit = [w.icicleHit, 1.12, 1, bank.longHit, profiles.icicle, 'icicle']
      cues.iceLedgeHit = [w.icicleHit, .97, 1, bank.lipHit, profiles.iceLedge, 'iceLedge']
      cues.icicleShort = [w.icicle, .84, 1, bank.shortWind, profiles.icicle, 'icicle']
      cues.icicleLong = [w.icicle, 1.01, 1, bank.longWind, profiles.icicle, 'icicle']
      cues.iceLedge = [w.iceLedge, .91, 1]
      cues.icicleSupport = [w.iceLedge, .78, 1, bank.support, profiles.iceLedge, 'iceLedge']
      cues.icicleSplit = [w.icicleSplit, .41, 1]
      cues.iceLedgeFree = [w.iceLedgeFree, .62, 1]
    }
    if (this.foley.campHits) {
      const bank = this.camp = impactTakes(forAge(3), this.foley.campHits, [
        ['campHide',2,315], ['campWood',2,265], ['campBone',2,255],
        ['tear',3,485], ['peel',3,555], ['hit',3,575], ['collapse',3,615], ['campBillow',2,525],
        ['campBrush',2,415], ['campGust',2,595], ['campOut',2,565],
        ['campHideDrop',3,355], ['campWoodDrop',3,335], ['campBoneDrop',3,325],
      ])
      for (const key of ['campHide','campWood','campBone','campHideDrop','campWoodDrop','campBoneDrop'])
        this.contacts.set(key,bank[key])
      this.campFlame = new ImpactPlayer(c, impacts, .22)
      this.campEmbers = new ImpactPlayer(c, impacts, .22)
      w.campTear = new Breaks(c, impacts, bank.tear, .11, .45)
      w.campHit = new Breaks(c, impacts, bank.hit, .11, .45)
      w.campPeel = wave(bank.peel, .18)
      w.iceCamp = wave(bank.collapse, .26)
      cues.campTear = [w.campTear, 1.14, 1, bank.tear, profiles.campHide, 'campHide']
      cues.campPeel = [w.campPeel, 1.04, 1, bank.peel, profiles.campHide, 'campHide']
      cues.campHit = [w.campHit, .93, 1, bank.hit, profiles.iceCamp, 'iceCamp']
      cues.iceCamp = [w.iceCamp, .94, 1]
    }
    if (this.foley.craterHits) {
      const bank = impactTakes(forAge(6), this.foley.craterHits, [
        ['stop',2,295], ['breach',3,475], ['rupture',3,695], ['lift',3,425],
        ['shear',3,555], ['burst',3,720], ['split',3,235], ['toe',3,310], ['wall',3,420],
      ])
      this.rimStops = bank.stop
      this.contacts.set('rimBlockDrop', bank.toe)
      this.contacts.set('rimWallDrop', bank.wall)
      this.rimBlock = new Breaks(c, impacts, bank.breach, .09, .36)
      this.craterRim = new Breaks(c, impacts, bank.rupture, .09, .36)
      w.rimBlock = wave(bank.lift, .14)
      w.craterRim = wave(bank.burst, .14)
      w.rimSplit = wave(bank.split, .14)
      cues.rimBlock = [w.rimBlock, .63, 1.01]
      cues.rimShear = [w.rimBlock, .57, .97, bank.shear, profiles.rimBlock, 'rimBlock']
      cues.craterRim = [w.craterRim, .57, .94]
      cues.rimSplit = [w.rimSplit, .51, .96]
    }
    if (this.foley.crystalHits) {
      const bank = impactTakes(forAge(6), this.foley.crystalHits, [
        ['stop',2,270], ['blade',3,380], ['fan',3,470], ['cluster',3,640],
        ['clip',3,340], ['strip',3,510], ['sweep',3,690],
        ['tip',3,245], ['heart',3,290], ['foot',3,255],
      ])
      this.crystalStops = bank.stop
      this.contacts.set('crystalCrownDrop', bank.tip)
      this.contacts.set('crystalHeartDrop', bank.heart)
      this.contacts.set('crystalFootDrop', bank.foot)
      this.crystalBlade = new Breaks(c, impacts, bank.blade, .09, .36)
      this.crystalFan = new Breaks(c, impacts, bank.fan, .09, .36)
      this.crystalCluster = new Breaks(c, impacts, bank.cluster, .09, .36)
      w.crystalBlade = wave(bank.clip, .14)
      w.crystalFan = wave(bank.strip, .14)
      w.crystalCluster = wave(bank.sweep, .14)
      cues.crystalBlade = [w.crystalBlade, .51, 1.04]
      cues.crystalFan = [w.crystalFan, .54, .99]
      cues.crystalCluster = [w.crystalCluster, .5, .94]
    }
    if (this.foley.bubbleHits) {
      const bank = impactTakes(forAge(6), this.foley.bubbleHits, [
        ['dip',3,210], ['rise',3,200], ['pop',4,400], ['wake',4,460], ['drop',3,215],
      ])
      this.bubbleDips = bank.dip
      this.bubbleReturns = bank.rise
      this.dipVoice = new ImpactPlayer(c, impacts, .22)
      this.reboundVoice = new ImpactPlayer(c, impacts, .22)
      this.contacts.set('bubbleDrop', bank.drop)
      this.magmaBubble = new Breaks(c, impacts, bank.pop, .09, .36)
      w.magmaBubble = wave(bank.wake, .14)
      cues.magmaBubble = [w.magmaBubble, .59, 1]
    }
    if (this.foley.plateHits) {
      const bank = impactTakes(forAge(6), this.foley.plateHits, [
        ['step',8,175], ['piece',3,300], ['whole',3,520], ['peel',3,390],
        ['burst',3,600], ['corner',3,250], ['centre',2,320],
      ])
      this.plateSteps = stepRotation(bank.step)
      this.contacts.set('plateCornerDrop', bank.corner)
      this.contacts.set('plateCentreDrop', bank.centre)
      this.platePiece = new Breaks(c, impacts, bank.piece, .09, .36)
      this.lavaPlate = new Breaks(c, impacts, bank.whole, .09, .36)
      w.platePiece = wave(bank.peel, .14)
      w.lavaPlate = wave(bank.burst, .14)
      cues.platePiece = [w.platePiece, .53, 1.02]
      cues.lavaPlate = [w.lavaPlate, .54, .96]
    }
    if (this.foley.fountainHits) {
      const bank = impactTakes(forAge(6), this.foley.fountainHits, [
        ['stop',2,210], ['pool',3,420], ['rim',3,320], ['vent',3,610], ['bend',3,470],
        ['peel',3,430], ['blast',3,690], ['bank',3,280], ['bead',2,210],
      ])
      this.fountainStops = bank.stop
      this.fountainPool = bank.pool
      this.poolVoice = new ImpactPlayer(c, impacts, .22)
      this.contacts.set('fountainBankDrop', bank.bank)
      this.contacts.set('fountainBeadDrop', bank.bead)
      this.fountainRim = new Breaks(c, impacts, bank.rim, .09, .36)
      this.fountain = new Breaks(c, impacts, bank.vent, .09, .36)
      w.fountainFlow = wave(bank.bend, .14)
      w.fountainRim = wave(bank.peel, .14)
      w.fountain = wave(bank.blast, .14)
      cues.fountainFlow = [w.fountainFlow, .63, 1]
      cues.fountainRim = [w.fountainRim, .53, 1.025]
      cues.fountain = [w.fountain, .59, .95]
    }
    if (this.foley.ironHits) {
      const bank = impactTakes(forAge(6), this.foley.ironHits, [
        ['stop',2,230], ['scale',3,340], ['core',3,560], ['peel',3,420],
        ['burst',3,660], ['plate',3,250], ['heavy',3,330], ['settle',2,210],
      ])
      this.ironStops = bank.stop
      this.contacts.set('ironPlateDrop', bank.plate)
      this.contacts.set('ironHeavyDrop', bank.heavy)
      this.contacts.set('ironSettleDrop', bank.settle)
      this.ironScale = new Breaks(c, impacts, bank.scale, .09, .36)
      this.iron = new Breaks(c, impacts, bank.core, .09, .36)
      w.ironScale = wave(bank.peel, .14)
      w.iron = wave(bank.burst, .14)
      cues.ironScale = [w.ironScale, .48, 1.025]
      cues.iron = [w.iron, .52, .95]
    }
    if (this.foley.pumiceHits) {
      const bank = impactTakes(forAge(5), this.foley.pumiceHits, [
        ['push',2,240], ['small',3,260], ['slab',3,450], ['drift',3,340],
        ['fan',3,530], ['skip',3,210], ['sink',3,260],
      ])
      this.pumicePush = bank.push
      this.floatVoice = new ImpactPlayer(c, impacts, .22)
      this.contacts.set('pumiceSkipDrop', bank.skip)
      this.contacts.set('pumiceSinkDrop', bank.sink)
      this.pumiceSmall = new Breaks(c, impacts, bank.small, .09, .36)
      this.pumice = new Breaks(c, impacts, bank.slab, .09, .36)
      w.pumiceSmall = wave(bank.drift, .14)
      w.pumice = wave(bank.fan, .14)
      cues.pumiceSmall = [w.pumiceSmall, .54, 1.06]
      cues.pumice = [w.pumice, .63, .99]
    }
    if (this.foley.domeHits) {
      const bank = impactTakes(forAge(5), this.foley.domeHits, [
        ['stop',2,180], ['lobe',2,230], ['shell',3,370], ['core',3,600],
        ['roll',2,300], ['peel',3,430], ['burst',3,680], ['drop',3,250], ['lid',2,350],
      ])
      this.domeStops = bank.stop
      this.contacts.set('domeDrop', bank.drop)
      this.contacts.set('domeLidDrop', bank.lid)
      this.domeLobe = new Breaks(c, impacts, bank.lobe, .09, .36)
      this.domeShell = new Breaks(c, impacts, bank.shell, .09, .36)
      this.lavaDome = new Breaks(c, impacts, bank.core, .09, .36)
      w.domeLobe = wave(bank.roll, .14)
      w.domeShell = wave(bank.peel, .14)
      w.lavaDome = wave(bank.burst, .14)
      cues.domeLobe = [w.domeLobe, .41, 1.04, bank.roll, profiles.domeShell, 'domeShell']
      cues.domeShell = [w.domeShell, .47, 1.01]
      cues.lavaDome = [w.lavaDome, .56, .95]
    }
    if (this.foley.archHits) {
      const bank = impactTakes(forAge(5), this.foley.archHits, [
        ['stop',2,190], ['crown',3,430], ['pier',2,340], ['shear',3,590],
        ['lift',2,460], ['sweep',2,420], ['burst',3,640], ['drop',3,330],
      ])
      this.archStops = bank.stop
      this.contacts.set('archDrop', bank.drop)
      this.archCrown = new Breaks(c, impacts, bank.crown, .09, .36)
      this.archPier = new Breaks(c, impacts, bank.pier, .09, .36)
      this.lavaArch = new Breaks(c, impacts, bank.shear, .09, .36)
      w.archCrown = wave(bank.lift, .14)
      w.archPier = wave(bank.sweep, .14)
      w.lavaArch = wave(bank.burst, .14)
      cues.archCrown = [w.archCrown, .54, 1.02]
      cues.archPier = [w.archPier, .51, .97]
      cues.lavaArch = [w.lavaArch, .53, .94]
    }
    if (this.foley.smokerHits) {
      const bank = impactTakes(forAge(5), this.foley.smokerHits, [
        ['stop',2,200], ['spray',2,270], ['lip',3,340], ['side',2,390],
        ['base',3,560], ['vent',2,420], ['burst',3,650], ['drop',2,390],
      ])
      this.smokerStops = bank.stop
      this.smokerJets = bank.spray
      this.jetVoice = new ImpactPlayer(c, impacts, .22)
      this.contacts.set('smokerDrop', bank.drop)
      this.smokerLip = new Breaks(c, impacts, bank.lip, .09, .36)
      this.smokerSide = new Breaks(c, impacts, bank.side, .09, .36)
      this.smoker = new Breaks(c, impacts, bank.base, .09, .36)
      w.smokerLip = wave(bank.vent, .14)
      w.smoker = wave(bank.burst, .14)
      cues.smokerLip = [w.smokerLip, .64, 1.04]
      cues.smoker = [w.smoker, .72, .96]
    }
    if (this.foley.sulfurHits) {
      const bank = impactTakes(forAge(5), this.foley.sulfurHits, [
        ['stop',2,150], ['side',3,220], ['spine',3,380],
        ['peel',2,250], ['fan',3,420], ['drop',2,170],
      ])
      this.sulfurStops = bank.stop
      this.contacts.set('sulfurDrop', bank.drop)
      // A tip and the spine can be struck in one step. A tip's cooldown
      // must not swallow the larger fracture or count its debris as hits.
      this.sulfurSide = new Breaks(c, impacts, bank.side, .09, .36)
      this.sulfur = new Breaks(c, impacts, bank.spine, .09, .36)
      w.sulfurSide = wave(bank.peel, .14)
      w.sulfur = wave(bank.fan, .14)
      cues.sulfurSide = [w.sulfurSide, .36, 1.04]
      cues.sulfur = [w.sulfur, .49, .95]
    }
    // A skipped glass stage shares the normal pane budget, including at restart.
    if (this.contacts.has('pane')) cues.pane = [w.glass, .79, 1, this.contacts.get('pane'), brittle, 'glass']
    this.carDrops = new DebrisLandings(c, impacts, .11, .44)
    this.groundDrops = new DebrisLandings(c, impacts, .115, .42)
    // A single canter lasts three beats. Give the simultaneous diagonal
    // pair one shared attack without stealing the following forefoot.
    if (this.contacts.has('horsePairDrop')) this.horsePairs = new DebrisLandings(c, impacts, .115, .42)
    this.tires = new ImpactPlayer(c, impacts)
    this.contactVoice = new ImpactPlayer(c, impacts, .22)
    if (this.foley.cactusHits) this.cactusHits = pcmClips(c, this.foley.cactusHits, 2)
    if (this.foley.poleHits) this.poleHits = pcmClips(c, this.foley.poleHits, 2)
    if (this.foley.personHits) this.personHits = pcmClips(c, this.foley.personHits, 3)
    this.breakVoices = [this.cars, this.towers, this.trees, this.banyans, this.rocks, this.bombHits,
      this.rimBlock, this.craterRim, this.crystalBlade, this.crystalFan, this.crystalCluster,
      this.magmaBubble, this.platePiece, this.lavaPlate, this.fountainRim, this.fountain,
      this.ironScale, this.iron, this.pumiceSmall, this.pumice, this.domeLobe, this.domeShell, this.lavaDome, this.archCrown, this.archPier, this.lavaArch,
      this.smokerLip, this.smokerSide, this.smoker, this.sulfurSide, this.sulfur, this.metal, this.ice,
      this.pileFrame, this.pileSpades, this.horsePairs, this.stallWood, this.stallTrim,
      this.storePour, this.storeSpill, this.storePanels, this.storeTrim, this.storeGates,
      this.gateTablets, this.gateBeams, this.gateRoofs, this.lanternBody, this.lanternTips,
      this.barrelRoll, this.barrelHoops, this.barrelHeads,
      this.boilerSteam, this.boilerRoll, this.boilerWheels, this.boilerBodies,
      this.tankFlow, this.tankLandings, this.oxHooves, this.oxCalls, this.coachHooves, this.coachCalls,
      this.timberHits, this.eaveHits, this.turbines, this.turbineLandings, this.groundDrops, this.carDrops, this.hullEntries, this.rigEntries, ...Object.values(this.hulls),
      ...Array.from(this.giantHits.values(), g => g.hit),
      ...Object.values(w), this.cascades].filter(Boolean)
    this.onGiantHit = (type, speed) => {
      if (!this.on) return
      if (type === 'banyan') return this.directBreak('banyan', this.banyans, 1.08 + .24 * clamp(speed / 65))
      const giant = this.giantHits.get(type)
      if (giant) this.directBreak(type, giant.hit, .85 + .24 * clamp(speed / 65), 1, null, giant.profile)
    }
    this.onPressureBreak = (kind, distance, lateral, weight = 1, bank = kind, source) => {
      if (!this.on) return
      const pan = clamp(lateral / 20, -.72, .72)
      // A flinch never contributes to herd density. Only the animal that
      // started a growl can cut it short on contact or takeoff.
      const warning = warnings.get(kind)
      if (warning) {
        const playing = warning.voice.play(warning.clips, .94 * weight / (1 + distance / 58), .22, null, 1, pan)
        if (playing) playing.animal = source
        return
      }
      if (this.store && source && kind === 'storePour')
        return this.storePour.queue(source.reduced ? this.store.trickle : this.store.pour,
          source, distance, pan, .94 * weight, source.elapsed, .01)
      if (this.store && source && kind === 'storeSpill')
        return this.storeSpill.queue(source.reduced ? this.store.scatter : this.store.spill,
          source, distance, pan, .88 * weight, source.elapsed, .01)
      if (this.lantern && (kind === 'lanternSnuff' || kind === 'lanternPuff')) {
        const clips = kind === 'lanternSnuff' ? this.lantern.snuff : this.lantern.puff
        return this.lanternEmbers.play(clips, .91 * weight / (1 + distance / 42), .22, null, 1, pan)
      }
      if (source?.type === 'iceCamp' && this.camp) {
        // A fire can be blown out before the gust has finished. Other camps
        // must not silence the one still burning, or inflate the break count.
        if (kind === 'campOut') {
          if (this.campFlame.voice?.camp === source) this.campFlame.stop()
          return this.campEmbers.play(this.camp.campOut, .91 * weight / (1 + distance / 42), .22, null, 1, pan)
        }
        if (kind === 'campGust' || kind === 'campBrush') {
          const playing = this.campFlame.play(this.camp[kind], 1.16 * weight / (1 + distance / 42), .22, null, 1, pan)
          if (playing) playing.camp = source
          return
        }
      } else if (source && (kind === source.type || kind === source.type + 'Hit')) this.stopWarning(source)
      if (kind === 'tankFlow' && this.tank && source?.leak)
        return this.tankFlow.queue(this.tank.jet, source, distance, pan, weight, source.leak.elapsed)
      if (kind === 'barrelRoll' && this.barrel && source?.tumble) {
        const roll = source.tumble.steps === 6 ? this.barrel.shortRoll : this.barrel.roll
        return this.barrelRoll.queue(roll, source, distance, pan, weight, source.tumble.elapsed)
      }
      if (kind === 'boilerSteam' && this.boiler && source?.release)
        return this.boilerSteam.queue(this.boiler.jet, source, distance, pan, weight, source.release.elapsed)
      if (kind === 'boilerRoll' && this.boiler && source)
        return this.boilerRoll.queue(this.boiler.rolling, source, distance, pan, weight, source.elapsed)
      if ((kind === 'boiler' || kind === 'boilerHit') && w.boilerBurst && source?.wreck)
        w.boilerBurst.queue((.13 + .87 * source.wreck.pressure) * weight / (1 + distance / 58), pan, 1)
      if (kind === 'oxHoof' && this.ox)
        return this.oxHooves.queue(this.ox.hoof, distance, pan, .65 * weight / (1 + distance / 21))
      if (kind === 'oxCall' && this.ox)
        return this.oxCalls.queue(this.ox.call, distance, pan, 1.13 * weight / (1 + distance / 43))
      if (kind === 'coachHoof' && this.coach)
        return this.coachHooves.queue(this.coach.hoof, distance, pan, .78 * weight / (1 + distance / 21))
      if (kind === 'coachCall' && this.coach)
        return this.coachCalls.queue(this.coach.call, distance, pan, 1.05 * weight / (1 + distance / 43))
      if (kind === 'bubbleReturn')
        return this.reboundVoice?.play(this.bubbleReturns, .54 * weight / (1 + distance / 32), .22, null, 1.34 - .36 * weight, pan)
      if (kind === 'skid') {
        const clips = bank === 'motorSkid' && this.motor ? this.motor.skid : this.contacts.get(kind)
        if (clips) this.tires.play(clips, weight, .21, null, 1, pan)
        return
      }
      if (this.contacts.has(bank) && kind.endsWith('Drop')) {
        const drops = kind === 'storeFloorDrop' || kind === 'storeStrawDrop' ? this.storePanels
          : kind === 'storeSignDrop' || kind === 'storeSpoutDrop' ? this.storeTrim
          : kind === 'storeGateDrop' || kind === 'storeKnotDrop' ? this.storeGates
          : kind === 'lanternBudDrop' ? this.lanternTips
          : kind === 'lanternFrameDrop' || kind === 'lanternSettleDrop' || kind === 'lanternStemDrop' ? this.lanternBody
          : kind === 'gateTabletDrop' ? this.gateTablets
          : kind === 'gateBeamDrop' ? this.gateBeams
          : kind === 'gateRoofDrop' || kind === 'gateSettleDrop' ? this.gateRoofs
          : kind === 'stallLampDrop' || kind === 'stallCapDrop' || kind === 'stallClothDrop' ? this.stallTrim
          : kind === 'stallTrayDrop' || kind === 'stallWoodDrop' || kind === 'stallPostDrop' ? this.stallWood
          : kind === 'horsePairDrop' ? this.horsePairs
          : kind === 'pileSpadeDrop' || kind === 'pileSpadeSettleDrop' ? this.pileSpades
          : kind === 'pileBoardDrop' || kind === 'pileCapDrop' ? this.pileFrame
          : kind === 'barrelHoopDrop' ? this.barrelHoops
          : kind === 'barrelHeadDrop' ? this.barrelHeads
          : kind === 'boilerWheelDrop' ? this.boilerWheels
          : kind === 'boilerBodyDrop' ? this.boilerBodies
          : kind === 'tankDeckDrop' || kind === 'tankCapDrop' ? this.tankLandings
          : kind === 'tipDrop' || kind === 'carDrop' ? this.carDrops : this.groundDrops
        drops.queue(this.contacts.get(bank), distance, pan, weight,
          kind === 'iceDrop' || kind === 'stallCapDrop' ? source : undefined)
        return
      }
      const entry = entries.get(kind)
      if (entry) return entry.queue(this.ship[kind], distance, pan, weight)
      if (kind === 'turbineDrop' || kind === 'turbineSplash') {
        this.turbineLandings?.queue(kind === 'turbineDrop' ? this.turbine.ground : this.turbine.water,
          distance, pan, weight)
        return
      }
      if (!Array.isArray(cues[kind])) return
      const [voice, level, basePitch, clips, profile, group = kind] = cues[kind]
      const pitch = kind === 'magmaBubble' ? 1.54 - .61 * weight : basePitch
      if (!voice) return
      // On long streets, soften repeated roofs without ducking the first
      // door or frame that follows a tile break on the same building.
      if (voice === w.tiles || voice === w.timber || voice === w.timberCollapse)
        weight *= 1 - .32 * clamp((voice.main.last + .52 - c.currentTime) / .25)
      const gain = level * weight / (1 + distance / 58)
      if (this.ship?.[kind] && distance <= 65) this.lastShip = c.currentTime
      const accent = kind === 'campHit' && bank === 'campHide' ? this.camp.tear
        : kind === 'iceCamp' && bank === 'campBillow' ? this.camp.campBillow
        : source && bank !== kind ? this.contacts.get(bank) : null
      voice.queue(gain, pan, pitch, accent, clips)
      if (voice === w.boilerParts || voice === w.pileRake || voice === w.stallBillow) return
      if (voice === w.oxSlide || voice === w.coachAxle || voice === w.motorSway || voice === w.wagonPour || voice === w.tankSurge) return
      // One fracture can displace three banks. Their motion adds no new breaks.
      if (voice === w.floeFlex || voice === w.floeRebound || voice === w.floeFinish) return
      // Flow and the travelling cracks of a single rupture add no extra breaks.
      if (kind === 'fountainFlow' || kind === 'rimSplit' || kind === 'icicleSplit' || kind === 'iceLedgeFree') return
      this.cascades.add(group, clips ?? voice.clips, gain, pitch, pan, profile)
    }
    this.citySteps = stepBank(c, this.cityPcm, 8)
    this.grassSteps = stepBank(c, this.grassPcm, 8)
    this.ridgeSteps = stepBank(c, this.ridgePcm, 5, false)
    this.beachSteps = stepBank(c, this.beachPcm, 8)
    this.seaSteps = stepBank(c, this.seaPcm, 8)
    this.desertSteps = stepBank(c, this.desertPcm, 8)
    for (const key of ['snowSteps', 'iceSteps', 'basaltSteps', 'ashSteps']) {
      if (this.foley[key]) this[key] = stepBank(c, this.foley[key], 8)
    }
    if (this.foley.landings) {
      this.landings = pcmClips(c, this.foley.landings, 3)
      this.landingVoice = new ImpactPlayer(c, this.out, .18)
    }
    this.filter = c.createBiquadFilter()
    this.wind = c.createGain()
    this.wind.gain.value = 0
    const loop = c.createBufferSource()
    loop.buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const noise = loop.buffer.getChannelData(0)
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1
    loop.loop = true
    loop.connect(this.filter).connect(this.wind).connect(this.out)
    this.pendingLoop = loop
  }
  stopImpacts(reset = true) {
    this.passage?.stop(reset)
    this.blockVoice?.stop()
    this.tires?.stop()
    this.contactVoice?.stop()
    this.campFlame?.stop()
    this.lanternEmbers?.stop()
    this.campEmbers?.stop()
    this.jetVoice?.stop()
    this.dipVoice?.stop()
    this.reboundVoice?.stop()
    this.poolVoice?.stop()
    this.floatVoice?.stop()
    this.lastObstacle = null
    this.landingVoice?.stop()
    this.carKnocks?.stop()
    this.rockKnocks?.stop()
    this.treeKnocks?.stop()
    this.towerKnocks?.stop()
    this.turbineKnocks?.stop()
    this.shipKnocks?.stop()
    this.lastShip = -Infinity
    for (const { warning } of this.giantHits.values()) warning?.voice.stop()
    for (const voice of this.breakVoices) voice.stop()
  }
  toggle() {
    if (this.failed) return
    this.on = !this.on
    if (this.passage) this.passage.muted = !this.on
    if (!this.on) {
      this.swoosh?.cancel(true)
      this.relaunch?.stop()
      this.wallSound?.stop()
      this.wakeSound?.stop(true)
      this.lavaFront?.stop(true)
      this.iceFront?.stop(true)
      this.sandSound?.stop(true)
      this.snowSound?.stop()
      this.dinosaurs?.stop()
      this.stopImpacts(false)
    }
    if (this.out) this.out.gain.value = +this.on
  }
  suspend(now) {
    if (this.ctx && !this.pendingLoop && !this.failed) {
      const pending = now ? this.ctx.suspend() : this.ctx.resume()
      pending?.catch(error => this.disable(error))
    }
  }
  advance(before, game, growthRate) {
    if (this.on) this.swoosh?.advance(before, game, growthRate)
  }
  transit(remaining) {
    if (this.on) this.swoosh?.transit(remaining)
  }
  idle(reset = false) {
    if (this.failed) return
    if (reset) {
      this.snowSound?.stop()
      this.dinosaurs?.stop()
      this.relaunch?.stop()
      this.stopImpacts()
    }
    this.swoosh?.cancel(reset)
    this.wallSound?.stop(reset)
    this.wakeSound?.stop(reset)
    this.lavaFront?.stop(reset)
    this.iceFront?.stop(reset)
    this.sandSound?.stop(reset)
    if (this.wind) this.wind.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04)
  }
  stopWarning(animal) {
    const player = this.giantHits.get(animal.type)?.warning?.voice
    if (player?.voice?.animal === animal) player.stop()
  }
  blockedHit(type, speed, obstacle, detail) {
    if (!this.on || !this.blockVoice) return
    const key = type === 'animal' ? (obstacle?.tile?.age === 3 ? 'mammoth' : 'sauropod')
      : type === 'iceCamp' || type === 'icicle' || type === 'coach' || type === 'oxCart' || type === 'stall' || type === 'paifang' || type === 'stoneLantern' || type === 'granary' || type === 'waterTower' || type === 'boiler' || type === 'barrel' || type === 'coalPile'
        ? detail?.kind : type === 'beast' ? 'marine' : type
    const pair = this.contacts.get(key)
    if (pair) {
      // Moving legs can leave and re-enter the runner's path several frames apart.
      const same = obstacle && obstacle === this.lastObstacle
      const gap = this.ctx.currentTime - this.contactVoice.last
      if (gap < (same ? .54 : .11)) return
      if (obstacle) this.stopWarning(obstacle)
      this.lastObstacle = obstacle
      const accent = detail?.accent ? this.contacts.get(detail.accent) : null
      this.contactVoice.play(pair, (.62 + .32 * clamp(speed / 42)) * (same && gap < 1.3 ? .76 : 1), 0, accent)
      return
    }
    // The locked shore stops the shoe on the bank, before entering water.
    if (!type) this.blockVoice.play(this.beachSteps.clips, .86, .14, null, .79)
    else if (type === 'mesa') this.rockHit(false, speed, 3)
    else if (type === 'cactus' && this.cactusHits)
      this.blockVoice.play(this.cactusHits, .59 + .21 * clamp(speed / 10), .12)
    else if (type === 'pole' && this.poleHits)
      this.blockVoice.play(this.poleHits, .46 + .24 * clamp(speed / 14), .13)
    else if (type === 'person' && this.personHits)
      this.blockVoice.play(this.personHits, .38 + .17 * clamp(speed / 7), .08, null, 1.14)
  }
  pushOff(force, age) {
    if (age === 7 || !this.on || !this.relaunch || !force) return
    // Leave the approaching milestone in front if it shares this stride.
    const crossing = this.swoosh?.voice
    const level = crossing && !crossing.crossed && crossing.hit - this.ctx.currentTime < .32 ? .46 : 1
    this.relaunch.play(this.relaunchClips, level * (.12 + .83 * force), .12, null, 1.06 - .07 * force)
  }
  directBreak(kind, voice, level, pitch = 1, detail = null, profile, clips = voice?.clips) {
    if (!voice) return
    voice.strike(level, pitch, detail, clips)
    this.cascades.add(kind, clips, level, pitch, undefined, profile)
    if (kind === 'collapse' && detail) this.cascades.add('glass', detail, level, pitch)
  }
  carHit(launched, speed, stage, nudge = false) {
    if (!this.on || !this.cars) return
    const level = launched ? .78 + .17 * clamp((speed - 14) / 32) : .62 + .19 * clamp(speed / 14)
    const clips = this.motor?.[stage] ?? this.wagon?.[stage]
    if (launched) this.directBreak('car', this.cars, level, 1, null, profiles.car, clips)
    else this.carKnocks.play(clips ?? this.carStops, level, .22, nudge && this.motor?.nudge)
  }
  bubbleHit(broken, weight) {
    if (!this.on || !this.magmaBubble) return
    if (broken) this.directBreak('magmaBubble', this.magmaBubble, .58 * weight, 1.54 - .61 * weight)
    else this.dipVoice.play(this.bubbleDips, .5 * weight, .22, null, 1.34 - .36 * weight)
  }
  crossFountain(power) {
    if (this.on) this.poolVoice?.play(this.fountainPool, .43 + .16 * power, .22)
  }
  crossJet(power) {
    if (this.on) this.jetVoice?.play(this.smokerJets, .27 + .21 * power, .22)
  }
  rockHit(broken, speed, height, type) {
    if (!this.on || !this.rocks) return
    const size = clamp((height - .5) / 2.5)
    const level = broken ? .77 + .12 * clamp((speed - 12) / 34) + .08 * size : .69 + .16 * clamp(speed / 14)
    const pitch = 1.05 - .13 * size
    if (this.rimStops && (type === 'rimBlock' || type === 'craterRim')) {
      const rate = 1.1 - .21 * clamp(height / 7)
      if (broken) this.directBreak(type, this[type], level * (type === 'rimBlock' ? .59 : .61), rate)
      else this.rockKnocks.play(this.rimStops, level * .61, .22, null, rate)
    } else if (this.crystalStops && (type === 'crystalBlade' || type === 'crystalFan' || type === 'crystalCluster')) {
      const length = clamp((height - 2) / 7)
      const rate = 1.09 - .19 * length
      const gain = type === 'crystalBlade' ? .49 : type === 'crystalFan' ? .57 : .53
      if (broken) this.directBreak(type, this[type], level * gain * (.88 + .12 * length), rate)
      else this.rockKnocks.play(this.crystalStops, level * .61, .22, null, rate)
    } else if (broken && this.lavaPlate && (type === 'platePiece' || type === 'lavaPlate')) {
      this.directBreak(type, this[type], level * (type === 'lavaPlate' ? .56 : .51), pitch)
    } else if (this.fountainStops && (type === 'fountain' || type === 'fountainRim')) {
      if (broken) this.directBreak(type, this[type], level * (type === 'fountain' ? .63 : .6), pitch)
      else this.rockKnocks.play(this.fountainStops, level * .69, .22, null, pitch)
    } else if (this.ironStops && (type === 'iron' || type === 'ironScale')) {
      if (broken) this.directBreak(type, this[type], level * .59, pitch)
      else this.rockKnocks.play(this.ironStops, level * .55, .22, null, pitch)
    } else if (this.pumicePush && (type === 'pumiceSmall' || type === 'pumice')) {
      if (broken) this.directBreak(type, this[type], level * (type === 'pumice' ? .59 : .64), pitch)
      else this.floatVoice.play(this.pumicePush, level * (.52 + .13 * size), .22, null, pitch)
    } else if (this.domeStops && (type === 'domeLobe' || type === 'domeShell' || type === 'lavaDome')) {
      // The cool toe and the hot plates are a single outer layer for density.
      const gain = type === 'domeLobe' ? .51 : type === 'domeShell' ? .52 : .60
      if (broken) this.directBreak(type === 'domeLobe' ? 'domeShell' : type, this[type], level * gain, pitch)
      else this.rockKnocks.play(this.domeStops, level * (.44 + .24 * gain), .22, null, pitch)
    } else if (this.archStops && (type === 'archCrown' || type === 'archPier' || type === 'lavaArch')) {
      const gain = type === 'archCrown' ? .63 : type === 'archPier' ? .55 : .61
      if (broken) this.directBreak(type, this[type], level * gain, pitch)
      else this.rockKnocks.play(this.archStops, level * .64, .22, null, pitch)
    } else if (this.smokerStops && (type === 'smokerLip' || type === 'smokerSide' || type === 'smoker')) {
      const gain = type === 'smokerLip' ? .63 : type === 'smokerSide' ? .56 : .72
      if (broken) this.directBreak(type, this[type], level * gain, pitch)
      else this.rockKnocks.play(this.smokerStops, level * .67, .22, null, pitch)
    } else if ((type === 'sulfur' || type === 'sulfurSide') && this.sulfurStops) {
      if (broken) this.directBreak(type, this[type], level * (type === 'sulfur' ? .64 : .53), pitch)
      else this.rockKnocks.play(this.sulfurStops, level * .59, .22, null, pitch)
    } else if (type === 'lavaBomb' && this.bombHits) {
      if (broken) this.directBreak(type, this.bombHits, level * .96, pitch)
      else this.rockKnocks.play(this.bombStops, level * .88, .22, null, pitch)
    } else if (broken) this.directBreak('rock', this.rocks, level, pitch)
    else this.rockKnocks.play(this.rockStops, level, .22, null, pitch)
  }
  treeHit(snapped, speed) {
    if (!this.on || !this.trees) return
    if (!snapped) return this.treeKnocks.play(this.treeStops, .7 + .18 * clamp(speed / 18), .22)
    const level = .8 + .14 * clamp((speed - 18) / 30)
    this.directBreak('tree', this.trees, level)
  }
  towerHit(broken, speed, intactGlass = false) {
    if (!this.on || !this.towers) return
    if (!broken) {
      this.towerKnocks.play(this.towerStops, .72 + .19 * clamp(speed / 24), .22)
      return
    }
    const level = .86 + .12 * clamp((speed - 32) / 45)
    this.directBreak('collapse', this.towers, level, 1, intactGlass && this.towerGlass)
  }
  turbineHit(broken, speed, part) {
    if (!this.on || !this.turbine) return
    const level = broken ? .86 + .1 * clamp((speed - 25) / 36) : .47 + .24 * clamp(speed / 25)
    const bank = broken && (part === 'blade' || part === 'rotor') ? this.turbine[part] : this.turbine.knock
    this.turbineKnocks.play(bank, level, .16)
    if (broken) this.directBreak('turbine', this.turbines, level)
  }
  shipKnock(type, speed) {
    if (!this.on || !this.ship) return
    const clips = type === 'steamer' ? this.ship.steelKnock : this.ship.knock
    this.shipKnocks.play(clips, .54 + .19 * clamp(speed / 25), .2)
  }
  materialHit(type, speed, part) {
    if (!this.on) return
    if (type === 'iceberg') this.directBreak('ice', this.ice, .83, .96)
    else if (type === 'tiles') this.directBreak('tiles', this.eaveHits, .86)
    else if ((type === 'oxCart' || type === 'oxSpill') && this.ox) {
      const split = type === 'oxCart'
      const level = (split ? .79 : .87) + .16 * clamp(speed / 52)
      this.directBreak('timberHit', this.timberHits, level, 1, this.contacts.get(part), wood,
        split ? this.ox.hit : this.ox.scatter)
    }
    else if (type === 'barrelTip' || type === 'barrelSplit' || type === 'barrelCrush') {
      const clips = type === 'barrelTip' ? this.barrel?.tip : type === 'barrelSplit' ? this.barrel?.split : this.barrel?.crush
      this.directBreak('timberHit', this.timberHits, .86 + .16 * clamp(speed / 52), 1, null, wood, clips)
    }
    else if (type === 'timberHit') this.directBreak(type, this.timberHits, .86 + .16 * clamp(speed / 52))
    else if (type === 'cactus' || type === 'shrub') this.directBreak('shrub', this.trees, .59, 1.3)
    else if (type === 'pole') this.directBreak('pole', this.metal, .74, 1.32)
    else if (type === 'turbine') this.turbineHit(true, speed)
    else if (type === 'steamer' || type === 'boat' || type === 'sailboat') {
      if (this.ship) this.lastShip = this.ctx.currentTime
      this.directBreak(type, this.hulls?.[type], (type === 'boat' ? .78 : .93) + .12 * clamp(speed / 70))
    }
    else if (type === 'mesa' || type === 'stack' || type === 'post') this.rockHit(true, speed, 3)
    else if (this.personHits) {
      const force = .63 + .24 * clamp(speed / 40)
      this.blockVoice.play(this.personHits, force, .055)
      this.cascades.add('contact', this.personHits, force)
    }
  }
  land(force, surface, age) {
    if (!this.ctx || !this.on) return
    const bank = this.stepsFor(surface, age)
    if (!bank) return
    if (bank === this.seaSteps) {
      // Stretch a single splash for a heavier impact without doubling the contact.
      this.playStep(this.seaSteps, Math.floor(Math.random() * 2), .98 - .2 * force, .8 + .43 * force)
      return
    }
    // Pair one low landing with the actual surface. Both follow the same
    // playback rate and share a voice so a stronger landing can take over.
    this.landingVoice?.play(this.landings, .44 + .57 * force, 0, bank.clips, 1.03 - .23 * force)
  }
  stepsFor(surface, age) {
    if (age === 3 && (surface === 'floeDeck' || surface === 'floePond'))
      return this[surface] ?? this.iceSteps
    if (age === 6 && surface === 'lavaPlate' && this.plateSteps) return this.plateSteps
    const bank = surfaceFeedback(surface, age)?.steps
    return bank ? this[bank] : null
  }
  playStep(bank, side, rate, level, release = 0) {
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain()
    src.buffer = bank.next(side)
    src.playbackRate.value = rate
    gain.gain.value = level
    if (release) gain.gain.setTargetAtTime(0, this.ctx.currentTime + release, .018)
    src.connect(gain).connect(bank === this.seaSteps && this.waterSteps ? this.waterSteps : this.out)
    src.start()
  }
  update(p, motion, step, surface, side, walls, sandWake = 0, tiles, snowWave, fronts) {
    if (this.failed || !this.ctx || this.pendingLoop) return
    for (const voice of this.breakVoices) voice.flush()
    const t = this.ctx.currentTime, u = clamp(p.v / 132)
    const rush = clamp((p.v - 132) / (MAX_SPEED - 132))
    if (!p.running || p.blocked) this.swoosh?.cancel()
    // Keep the first sweep audible over the wind and breaking water.
    const duck = this.relaunch?.voice ? .48 * clamp((.35 - (t - this.relaunch.last)) / .24) : 0
    // Give the ceramic attack space against fast strides and spray. Only a
    // played voice can trigger this, including when a pass skips stages.
    const timberTime = this.timber && p.age === 2 ? Math.max(this.wave.tiles.main.last,
      this.wave.timber.main.last, this.wave.timberCollapse.main.last, this.timberHits.main.last,
      this.eaveHits.main.last) : -Infinity
    const timberDip = clamp((timberTime + .48 - t) / .23)
    const hush = (1 - motion.pre * .94) * (1 - duck) * (1 - .32 * timberDip)
    // Duck the running spray, including a step already sounding at contact.
    let shipDip = 0
    if (this.waterSteps) {
      const splash = Math.max(this.hullEntries.last, this.rigEntries.last)
      shipDip = Math.max(.69 * clamp((this.lastShip + .84 - t) / .34), .47 * clamp((splash + .52 - t) / .25))
      // Let the two pipe fractures and their water entries cut through
      // the running spray. Anchor the dip to played voices, not requests.
      if (this.smoker && p.age === 5) {
        const last = Math.max(this.smokerLip.main.last, this.smokerSide.main.last, this.smoker.main.last,
          this.wave.smokerLip.main.last, this.wave.smoker.main.last)
        shipDip = Math.max(shipDip, .57 * clamp((last + .91 - t) / .37))
      }
      if (this.pumice && p.age === 5) {
        const scatter = Math.max(this.pumice.main.last, this.wave.pumice.main.last)
        const tap = Math.max(this.pumiceSmall.main.last, this.wave.pumiceSmall.main.last)
        shipDip = Math.max(shipDip, .55 * clamp((scatter + .89 - t) / .35),
          .51 * clamp((tap + .84 - t) / .31), .39 * clamp((this.floatVoice.last + .36 - t) / .18))
      }
      this.waterSteps.gain.setTargetAtTime(1 - Math.max(shipDip, .42 * timberDip), t, .016)
    }
    if (this.on) this.dinosaurs?.update(tiles, p, hush)
    const bank = this.stepsFor(surface, p.age)
    const water = bank === this.seaSteps
    const liquid = hasLiquidWater(p.age)
    const waterEnabled = this.on && p.running && !p.blocked && liquid
    const waterHush = hush * (1 - .45 * shipDip)
    this.wallSound?.update(walls, waterEnabled, surface === 'sea' && !p.air && !p.wall, waterHush)
    if (!liquid) this.wakeSound?.stop(true)
    else if (waterEnabled && water && !p.air && !p.wall && walls?.wakeLevel)
      this.wakeSound?.update(walls.wakeLevel, walls.wakeRise, waterHush)
    else this.wakeSound?.stop()
    const sweeping = this.on && p.running && !p.blocked && !p.air && !p.wall
    this.lavaFront?.update(sweeping && p.age === 6, fronts?.lavaFront, p.v, hush)
    const frozen = bank && (bank === this.iceSteps || bank === this.floeDeck || bank === this.floePond)
    this.iceFront?.update(sweeping && frozen, fronts?.iceFront, p.v, hush)
    const sand = this.sandSound && this.on && p.running && !p.blocked ? sandWake : 0
    this.sandSound?.update(sand, p.v, hush, motion.landing * clamp(1 - motion.landingAge / .21))
    const snow = this.on && this.snowSound ? this.snowSound.update(snowWave, p.v, hush) : 0
    // Let the final vortex ring out without bringing the wind back as it fades.
    if (p.age === 7) {
      this.wind.gain.setTargetAtTime(0, t, .018)
      this.relaunch?.stop()
      return
    }
    // Ease the wind down on contact. Keep the normal wind over a midair crossing.
    const cascade = clamp(1 - (t - this.cascades.last) / .32)
    const exposure = water && !p.air ? .25 : 1 - .43 * sand - .51 * snow
    const wind = (.04 + .23 * u) * hush * (1 - .42 * cascade) * exposure
    this.wind.gain.setTargetAtTime(p.running && !p.blocked ? wind : 0, t, .09)
    this.filter.frequency.setTargetAtTime(270 + u * 1200 + rush * 950, t, 0.11)
    if (step && bank && this.on && p.running && !p.blocked && !p.air) {
      if (motion.landingAge < .085) return
      const push = clamp((p.v - 2) / 16)
      if (water) {
        // Keep the impact audible at speed. When steps crowd together, shorten
        // the spray tail rather than speeding up the whole recording.
        const level = .72 + .1 * push - .1 * clamp((p.v - 40) / 50) - .27 * rush
        const release = p.v > 110 ? .14 - .087 * clamp((p.v - 110) / (MAX_SPEED - 110)) : 0
        // Clear a brief space for blades and steel over the water transients.
        const last = this.turbine ? Math.max(this.turbines.main.last, this.wave.blade.main.last,
          this.wave.rotor.main.last, this.wave.turbine.main.last) : -Infinity
        const dip = .42 * clamp((.55 - (t - last)) / .28)
        this.playStep(bank, side, .965 + .05 * Math.random(), level * hush * (1 - dip), release)
        return
      }
      const fade = clamp((p.v - 30) / 62)
      const rate = .98 + .075 * clamp(p.v / 65) + .03 * Math.random()
      this.playStep(bank, side, rate, (.56 + .14 * push) * (1 - .92 * fade) * hush)
    }
  }
}
