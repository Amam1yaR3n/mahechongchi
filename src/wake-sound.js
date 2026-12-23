// The near bow wave and the broad rush run independently of footfall timing.
export class WakeSound {
  constructor(ctx, out, near, rush) {
    this.ctx = ctx
    this.out = out
    this.buffers = [near, rush]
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

  update(level, rise, hush) {
    if (!level) return this.stop()
    if (!this.voices) this.voices = this.buffers.map(buffer => this.start(buffer))
    this.until = 0
    const now = this.ctx.currentTime
    // Equal-power blend. Keep some close spray even at the top of the curve.
    const angle = 1.06 * rise
    const gain = level * hush * (.75 + .37 * rise)
    this.voices[0].gain.setTargetAtTime(gain * Math.cos(angle), now, .042)
    this.voices[1].gain.setTargetAtTime(gain * Math.sin(angle), now, .065)
  }

  stop(reset = false) {
    if (!this.voices) return
    const now = this.ctx.currentTime
    // Preserve both loop positions on short hops. Let the heavier wash
    // retreat first when the runner stops or the ocean starts to split.
    if (!reset && !this.until) {
      this.voices[0].gain.setTargetAtTime(0, now, .13)
      this.voices[1].gain.setTargetAtTime(0, now, .09)
      this.until = now + .7
    }
    if (!reset && now < this.until) return
    for (const { src, gain } of this.voices) {
      gain.setTargetAtTime(0, now, .004)
      src.stop(now + .03)
    }
    this.voices = null
    this.until = 0
  }
}
