import { writeFileSync } from 'node:fs'
import { renderImpact } from './render-impact.mjs'

const base = new URL('../docs/audio/banyan/source/', import.meta.url)
const sources = {
  forest: { file: 'fs_494071_Big-Tree-Fall-in-Forest.mp3' },
  timber: { file: 'fs_515313_timber-tree-falling-1.mp3' },
  branch: { file: 'fs_515312_timber-tree-falling-2.mp3' },
}
const cut = (id, startSeconds, durationSeconds, rate, gainDb, delayMs = 0, lowpassHz) => ({
  id, startSeconds, durationSeconds, rate, gainDb, delayMs, lowpassHz,
  fadeInSeconds: .004, fadeOutSeconds: Math.min(.14, durationSeconds * .32),
})
const mix = (layers, seconds, level) => renderImpact({ base, sources, highpassHz: 37 }, layers, seconds, level)

// Start on a woody transient, then stretch the splintering and the leafy sweep.
// Keep the final canopy thump separate: flight duration depends on speed and terrain.
const roots = [
  mix([
    cut('timber', 1.487, .42, .69, -1),
    cut('forest', .636, .62, .71, -3, 34),
    cut('forest', 4.628, .31, .92, -3, 4, 360),
    cut('timber', 2.68, .52, .84, -5, 205),
    cut('forest', 1.76, .56, .66, -7, 410),
  ], 1.22, -5),
  mix([
    cut('branch', 3.163, .63, .67, 4),
    cut('forest', .983, .59, .72, -3, 27),
    cut('forest', 4.615, .37, .87, -3, 4, 390),
    cut('timber', 2.91, .48, .76, -5, 177),
    cut('forest', 1.86, .54, .61, -8, 370),
  ], 1.22, -5),
]
const ground = [
  mix([
    cut('timber', 3.724, .93, .74, -2),
    cut('forest', 4.59, 1.1, .93, 0),
    cut('branch', 3.145, .66, .89, -1, 160),
  ], 1.12, -4),
  mix([
    cut('branch', 3.166, .92, .72, 2),
    cut('forest', 4.61, 1.12, .85, 0),
    cut('timber', 3.67, .8, .84, -3, 48),
  ], 1.12, -4),
]
writeFileSync(new URL('../src/banyan-hits.pcm', import.meta.url), Buffer.concat([...roots, ...ground]))
