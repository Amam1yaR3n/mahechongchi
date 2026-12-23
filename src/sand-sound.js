import { clamp } from './rules.js'
import { sandSurge } from './surface.js'

// Two different loop lengths keep the close grains and the broad, rolling
// crest from repeating together. Keep both phases through short dune jumps.
export class SandSound {
  constructor(ctx, out, grains, crest) {
    this.ctx = ctx
    this.out = out
    this.grains = grains
    this.crest = crest
  }

  start(buffer) {
    const src = this.ctx.createBufferSource(), level = this.ctx.createGain()
    src.buffer = buffer
    src.loop = true
    level.gain.value = 0
    src.connect(level).connect(this.out)
    src.start(this.ctx.currentTime)
    return { src, gain: level.gain }
  }

  stop(reset = false) {
    if (!this.low) return
    const t = this.ctx.currentTime
    if (!reset && !this.until) {
      // Let the low rumble drop away before the last grains settle.
      this.low.gain.setTargetAtTime(0, t, .18)
      this.fine.gain.setTargetAtTime(0, t, .25)
      this.until = t + 1.48
    }
    if (!reset && t < this.until) return
    for (const { src, gain } of [this.low, this.fine]) {
      gain.setTargetAtTime(0, t, .004)
      src.stop(t + .03)
    }
    this.low = this.fine = null
    this.until = 0
  }

  update(wake, speed, hush, landing) {
    if (!wake) return this.stop()
    if (!this.low) {
      this.fine = this.start(this.grains)
      this.low = this.start(this.crest)
    }
    this.until = 0
    const t = this.ctx.currentTime, surge = sandSurge(speed)
    const force = wake * hush * (1 + .26 * landing)
    this.fine.gain.setTargetAtTime(force * (.36 + .06 * surge), t, .044 - .023 * surge)
    this.low.gain.setTargetAtTime(force * (.29 + .69 * surge), t, .075 - .05 * surge)
    this.fine.src.playbackRate.setTargetAtTime(.91 + .16 * clamp(speed / 135), t, .12)
    this.low.src.playbackRate.setTargetAtTime(1.03 - .21 * surge, t, .16)
  }
}
