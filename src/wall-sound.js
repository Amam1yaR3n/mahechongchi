// The opening impact plays once. Only the rolling breakers loop.
const swell = 2.25

export class WallSound {
  constructor(ctx, out, pcm) {
    this.ctx = ctx
    this.out = out
    const samples = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 2)
    this.buffer = ctx.createBuffer(2, samples.length / 2, 16000)
    for (let c = 0; c < 2; c++) {
      const data = this.buffer.getChannelData(c)
      for (let i = 0; i < data.length; i++) data[i] = samples[i * 2 + c] / 32768
    }
  }

  start() {
    const ctx = this.ctx, src = ctx.createBufferSource()
    const split = ctx.createChannelSplitter(2), mix = ctx.createChannelMerger(2)
    src.buffer = this.buffer
    src.loop = true
    src.loopStart = swell
    src.connect(split)
    this.sides = [0, 1].map(i => {
      const side = ctx.createGain()
      side.gain.value = 0
      split.connect(side, i)
      side.connect(mix, 0, i)
      return side.gain
    })
    mix.connect(this.out)
    src.start(ctx.currentTime, this.open ? swell : 0)
    this.source = src
  }

  stop(reset = false) {
    if (reset) this.open = false
    if (!this.source) return
    const now = this.ctx.currentTime
    const fade = reset ? .004 : .045
    for (const gain of this.sides) gain.setTargetAtTime(0, now, fade)
    this.source.stop(now + 7 * fade)
    this.source = this.sides = null
  }

  update({ leftHeight, rightHeight }, enabled, contact, hush) {
    const peak = Math.max(leftHeight, rightHeight)
    // Hysteresis keeps grazing a bank or briefly freezing time from
    // replaying the attack. Resume an existing wall inside the swell.
    if (peak < .55) return this.stop(true)
    if (!this.open && (peak < 1 || !contact)) return
    if (!enabled) this.stop()
    else if (!this.source && contact) this.start()
    this.open = true
    if (!this.source) return
    const now = this.ctx.currentTime
    const level = height => hush * 1.14 * Math.sqrt(Math.max(0, height - .5) / 9)
    this.sides[0].setTargetAtTime(level(leftHeight), now, .045)
    this.sides[1].setTargetAtTime(level(rightHeight), now, .045)
  }
}
