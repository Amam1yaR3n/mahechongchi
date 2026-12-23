import { clamp } from './rules.js'

// A front emits by distance, so several frames can separate two patches.
// The short hold bridges those gaps without replaying the start of the loop.
export class FrontSound {
  constructor(ctx, out, buffer, level, release) {
    Object.assign(this, { ctx, out, buffer, level, release })
  }
  stop(reset = false) {
    if (reset) this.origin = null
    if (!this.source) return
    const t = this.ctx.currentTime
    this.gain.setTargetAtTime(0, t, reset ? .005 : .035)
    this.source.stop(t + (reset ? .035 : .19))
    this.source = null
  }
  update(active, strength, speed, hush) {
    if (!active) return this.stop()
    const t = this.ctx.currentTime
    if (strength > 0) {
      this.until = t + .11
      this.strength = strength
      if (!this.source) {
        const gain = this.ctx.createGain()
        this.gain = gain.gain
        this.gain.value = 0
        this.source = this.ctx.createBufferSource()
        this.source.loop = true
        this.source.buffer = this.buffer
        this.source.connect(gain).connect(this.out)
        // Short gaps between patches should not repeat the same crack.
        this.origin ??= t
        this.source.start(t, (t - this.origin) % this.buffer.duration)
      }
    }
    if (!this.source) return
    if (t > this.until + 5 * this.release) return this.stop()
    const u = clamp((speed - 52) / 185)
    const volume = this.level * (.67 + .33 * u) * this.strength * hush
    this.source.playbackRate.setTargetAtTime(.92 + .19 * u, t, .13)
    this.gain.setTargetAtTime(t > this.until ? 0 : volume, t, t > this.until ? this.release : .018)
  }
}
