// Keep the original wall stops and window takes separate from the second-round demolition mix.
import { readFileSync, writeFileSync } from 'node:fs'
import { renderImpact } from './render-impact.mjs'

const base = new URL('../docs/audio/tower/', import.meta.url)
const cues = JSON.parse(readFileSync(new URL('cues.json', base)))
const [a, b] = ['A', 'B'].map(label => cues.variants.find(v => v.label === label))
const render = (layers, seconds) => renderImpact({ base, ...cues }, layers, seconds, -2.6)
const stops = [a.blocked, b.blocked]
const breaks = readFileSync(new URL('power/pcm/B.pcm', base))
if (breaks.length !== 3 * 16320 * 2) throw Error('Expected three 680 ms mono demolition takes')
// Retain the window timing and trim 1.5 dB so the concrete leads even on repeated hits.
const glass = b.breakthrough.map(([, layer], i) => [{
  ...layer, gainDb: -15.5, delayMs: i ? 37 : 20, lowpassHz: 8900,
}])

writeFileSync(new URL('../src/tower-hits.pcm', import.meta.url), Buffer.concat([
  ...stops.map(s => render(s, .22)),
  breaks,
  ...glass.map(s => render(s, .56)),
]))
