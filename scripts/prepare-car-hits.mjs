// CC0 recordings by craigsmith and squareal. Original preview URLs and edit points are in cues.json.
import { renderImpact } from './render-impact.mjs'
import { readFileSync, writeFileSync } from 'node:fs'

const base = new URL('../docs/audio/car/', import.meta.url)
const { variants, sources, highpassHz } = JSON.parse(readFileSync(new URL('cues.json', base)))
const { blocked, launched, audition } = variants.find(v => v.label === 'A')
const [[hood1, crash1], [hood2, crash2]] = launched

// Leave room for footsteps underneath. The second pair uses different hood strikes
// from the same recording, with the debris arriving a little later.
const stops = [blocked, [{ ...blocked[0], startSeconds: 36.087, gainDb: -4.5, rate: 1.02 }]]
const hits = [...launched,
  [{ ...hood1, startSeconds: 15.517, rate: .94 }, { ...crash2, delayMs: 20, rate: 1.04 }],
  [{ ...hood2, startSeconds: 24.384, gainDb: -2 }, { ...crash1, delayMs: 16, rate: .96 }],
]

const render = (layers, seconds) => renderImpact({ base, sources, highpassHz }, layers, seconds, audition.levelDb)

writeFileSync(new URL('../src/car-hits.pcm', import.meta.url),
  Buffer.concat([...stops.map(s => render(s, .25)), ...hits.map(h => render(h, .5))]))
