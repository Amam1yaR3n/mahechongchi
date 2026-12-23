import { LIGHT } from './rules.js'

// B / Speeding swoosh. The pressure peak is 565 ms into the original recording.
const stages = [
  { time: 120, lead: .44, tail: .66, echo: [] },
  { time: 360, lead: .36, tail: .81, echo: [.045, .026, .012] },
  { time: LIGHT, lead: .59, tail: 1.02, echo: [.083, .057, .03] },
].map((stage, i) => ({
  ...stage,
  anchor: .565,
  rate: 2 ** (i * .6 / 12),
  level: 10 ** ((-5.69 + i * .25) / 20) * (i ? .98 : 1),
}))
const rift = { anchor: .8, lead: .8, tail: .8, rate: 1, level: 1, echo: [] }
const delays = [.064, .113, .181]

export class Swoosh {
  constructor(ctx, out, sweep, vortex) {
    this.ctx = ctx
    this.out = out
    this.sweep = sweep
    this.vortex = vortex
  }

  // Cancel an unfinished approach on release. A completed burst can ring out.
  cancel(all = false) {
    const voice = this.voice
    if (!voice || (voice.crossed && !all)) return
    const now = this.ctx.currentTime
    voice.gate.gain.setTargetAtTime(0, now, .003)
    voice.source.stop(now + .018)
    this.voice = null
  }

  advance(before, game, growthRate) {
    const stage = stages.find(s => s.time > before)
    if (!stage) return
    this.approach(stage, this.sweep, Math.max(0, (stage.time - game) / growthRate))
  }

  transit(remaining) {
    if (this.vortex) this.approach(rift, this.vortex, remaining)
  }

  approach(stage, buffer, remaining) {
    const lead = Math.min(stage.lead, stage.anchor / stage.rate)
    const now = this.ctx.currentTime
    // The simulation caps long frames, while Web Audio continues in real time.
    if (this.voice && !this.voice.crossed && Math.abs(this.voice.hit - now - remaining) > .08)
      this.cancel()
    if (remaining > lead) return
    if (!this.voice || this.voice.crossed) {
      this.play(stage, buffer, lead, remaining, now)
    }
    this.voice.crossed = remaining <= 0
  }

  play(stage, buffer, lead, remaining, now) {
    const { anchor, rate, level } = stage
    const ctx = this.ctx, hit = now + remaining
    const source = ctx.createBufferSource(), attack = ctx.createGain()
    const mix = ctx.createGain(), gate = ctx.createGain()
    source.buffer = buffer
    source.playbackRate.value = rate
    source.connect(attack).connect(mix).connect(gate).connect(this.out)
    stage.echo.forEach((weight, i) => {
      const delay = ctx.createDelay(), tap = ctx.createGain()
      delay.delayTime.value = delays[i]
      tap.gain.value = weight
      attack.connect(delay).connect(tap).connect(mix)
    })

    // Start partway through the recording when resuming close to the threshold.
    // The vortex recording already includes the full entrance and exit fades.
    const fadeIn = stage === rift ? .012 : Math.min(.12, lead * .27)
    const fadeOut = stage === rift ? .012 : Math.min(.31, stage.tail * .38)
    const end = hit + stage.tail
    attack.gain.setValueAtTime(0, now)
    attack.gain.linearRampToValueAtTime(1, now + Math.max(.005, fadeIn - (lead - remaining)))
    mix.gain.setValueAtTime(level, now)
    mix.gain.setValueAtTime(level, end - fadeOut)
    mix.gain.linearRampToValueAtTime(0, end)
    source.start(now, Math.max(0, anchor - remaining * rate))
    source.stop(end)
    this.voice = { source, gate, hit, crossed: false }
    source.onended = () => {
      if (this.voice?.source === source) this.voice = null
    }
  }
}
