import { readFileSync, writeFileSync } from 'node:fs'
import { renderImpact } from './render-impact.mjs'

const base = new URL('../docs/audio/tree/', import.meta.url)
const cues = JSON.parse(readFileSync(new URL('cues.json', base)))
const b = cues.variants.find(v => v.label === 'B' && v.audition.revision === 2)
// The older tree-fall recording contains voices. Use only the approved short cuts.
if (!b || [b.blocked, ...b.snapped].flat().some(l => l.id === 438343))
  throw Error('Expected the revised B cuts without the tree-fall recording')

const [first, second] = b.snapped
const stops = [b.blocked, [{ ...b.blocked[0], rate: .97 }]]
const snaps = [first, second, [
  second[0], { ...first[1], delayMs: 13 }, { ...second[2], delayMs: 87 }, first[3],
]]
const render = (layers, seconds) => renderImpact({ base, ...cues }, layers, seconds, b.audition.levelDb)
writeFileSync(new URL('../src/tree-hits.pcm', import.meta.url), Buffer.concat([
  ...stops.map(s => render(s, .21)),
  ...snaps.map(s => render(s, .31)),
]))
