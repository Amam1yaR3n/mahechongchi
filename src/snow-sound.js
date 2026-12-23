import { clamp } from './rules.js'

// Powder from each side has its own recording and phase. Follow the
// existing banks as they settle, even after the runner has left the snow.
export class SnowSound {
  constructor(ctx, out, left, right) {
    this.ctx = ctx
    this.out = out
    this.buffers = [left, right]
  }

  start(elapsed) {
    this.voices = this.buffers.map((buffer, side) => {
      const src = this.ctx.createBufferSource(), level = this.ctx.createGain()
      src.buffer = buffer
      src.loop = true
      level.gain.value = 0
      src.connect(level)
      if (this.ctx.createStereoPanner) {
        const pan = this.ctx.createStereoPanner()
        pan.pan.value = side ? .78 : -.78
        level.connect(pan).connect(this.out)
      } else level.connect(this.out)
      // Keep moving through the recording while the runner crosses a gap.
      src.start(this.ctx.currentTime, elapsed % buffer.duration)
      return { src, gain: level.gain }
    })
  }

  stop() {
    if (!this.voices) return
    const now = this.ctx.currentTime
    for (const { src, gain } of this.voices) {
      gain.setTargetAtTime(0, now, .005)
      src.stop(now + .035)
    }
    this.voices = null
  }

  update(wave, speed, hush) {
    if (!wave || Math.max(wave.leftHeight, wave.rightHeight) < .025) {
      this.stop()
      return 0
    }
    if (!this.voices) {
      if (!wave.join) return 0
      this.start(wave.clock.value)
    }
    const t = this.ctx.currentTime
    const rate = .94 + .12 * clamp((speed - 52) / 100)
    for (let i = 0; i < 2; i++) {
      const height = i ? wave.rightHeight : wave.leftHeight
      const { src, gain } = this.voices[i]
      gain.setTargetAtTime(.62 * hush * Math.pow(height / 3, .72), t, .035)
      src.playbackRate.setTargetAtTime(rate, t, .12)
    }
    return clamp((wave.leftHeight + wave.rightHeight) / 5)
  }
}
