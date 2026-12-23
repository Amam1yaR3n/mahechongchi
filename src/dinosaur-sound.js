import { clamp, hash } from './rules.js'

// Pick one visible or nearby caller across land, water and sky. Never use
// body size to change its pitch or create one voice per herd member.
function caller(tiles, p, previous) {
  let best, score = Infinity
  const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw)
  for (const tile of tiles.values()) {
    if (tile.age !== 4) continue
    for (const group of [tile.movers, tile.swimmers, tile.flock, tile.giants]) {
      if (!group) continue
      for (const o of group) {
        if (group === tile.movers && o.type !== 'animal' && o.type !== 'beast') continue
        if (o.hit || o.flight || o.gust || (o.type === 'beast' && Math.sin(o.phase * .33) > .8)) continue
        const x = o.x - p.x, z = o.z - p.z
        const distance = Math.hypot(x, o.y - p.y, z)
        if (distance > 82) continue
        const behind = Math.max(0, z * cos - x * sin)
        const cost = distance + behind + (o === previous ? 32 : 0)
        if (cost < score) {
          score = cost
          best = o
        }
      }
    }
  }
  return best
}

export class DinosaurCalls {
  constructor(ctx, out, buffer) {
    this.ctx = ctx
    this.out = out
    this.buffer = buffer
  }

  stop() {
    if (this.voice) {
      const t = this.ctx.currentTime
      this.voice.gain.setTargetAtTime(0, t, .008)
      this.voice.src.stop(t + .05)
      this.voice = null
    }
    this.previous = this.next = null
  }

  update(tiles, p, hush) {
    if (!tiles || p.age !== 4 || p.starting) {
      if (this.next != null) this.stop()
      return
    }
    const t = this.ctx.currentTime
    this.next ??= t + .65
    if (this.voice && t >= this.voice.end) this.voice = null
    if (!this.voice) {
      if (t < this.next || hush < .55) return
      const o = caller(tiles, p, this.previous)
      if (!o) {
        this.next = t + .25
        return
      }
      const src = this.ctx.createBufferSource(), level = this.ctx.createGain()
      const pan = this.ctx.createStereoPanner?.()
      src.buffer = this.buffer
      level.gain.value = 0
      src.connect(level)
      if (pan) level.connect(pan).connect(this.out)
      else level.connect(this.out)
      src.start(t)
      this.voice = { src, gain: level.gain, pan: pan?.pan, o, end: t + this.buffer.duration }
      this.previous = o
      this.next = t + 7 + 4 * hash(o.x * 31, o.z * 37, Math.floor(t))
    }

    const { o, gain, pan } = this.voice
    const x = o.x - p.x, z = o.z - p.z
    const distance = Math.hypot(x, o.y - p.y, z)
    const side = x * Math.cos(p.yaw) + z * Math.sin(p.yaw)
    const speed = p.running && !p.blocked ? clamp(p.v / 75) : 0
    const volume = (.55 + .67 * speed) * hush / (1 + (distance / 45) ** 2)
    // Let the tail recede smoothly even when the player crosses several tiles.
    gain.setTargetAtTime(volume, t, distance > 82 ? .55 : .085)
    pan?.setTargetAtTime(.76 * side / Math.max(12, distance), t, .09)
  }
}
