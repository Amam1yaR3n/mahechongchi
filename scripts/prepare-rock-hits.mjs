import { readFileSync, writeFileSync } from 'node:fs'
import { renderImpact } from './render-impact.mjs'

const base = new URL('../docs/audio/rock/', import.meta.url)
const cues = JSON.parse(readFileSync(new URL('cues.json', base)))
const takes = cues.variants.filter(v => v.label === 'B')
if (takes.length !== 3 || takes.some(v => v.layers.map(l => l.id).join() !== '512243,350750,567249'))
  throw Error('Expected three B takes with a smash, stone knock and falling rubble')

// A blocked runner hears only the stone-on-stone transient, without any debris.
const stops = takes.slice(0, 2).map(({ layers }) => {
  const knock = { ...layers[1], delayMs: 0 }
  return renderImpact({ base, ...cues }, [knock], .18, 0)
})
const breaks = takes.map(({ layers: [smash, knock, rubble], levelDb }) =>
  renderImpact({ base, ...cues }, [
    smash, knock, { ...rubble, gainDb: rubble.gainDb - 1.5, delayMs: 43 },
  ], .44, levelDb + .6))

writeFileSync(new URL('../src/rock-hits.pcm', import.meta.url), Buffer.concat([...stops, ...breaks]))
