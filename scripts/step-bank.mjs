import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Keep PCM preparation separate from the offline game build.
export function prepareSteps(surface, id, options) {
  const sources = new URL(`../docs/audio/${surface}/`, import.meta.url)
  const cue = JSON.parse(readFileSync(new URL('cues.json', sources))).find(c => c.id === id)
  const source = fileURLToPath(new URL(`${surface}-${id}.mp3`, sources))
  const { duration = cue.durationSeconds, fadeIn = .002, fadeOut = .025, filters = [] } = options
  const rate = 24000, length = Math.round(duration * rate)
  const steps = cue.startSeconds.map((start, i) => {
    const offset = start + (options.trimMs?.[i] ?? 0) / 1000
    const filter = [
      `atrim=start=${offset}:duration=${duration}`, 'asetpts=PTS-STARTPTS',
      ...filters, ...(options.gainDb ? [`volume=${options.gainDb[i]}dB`] : []),
      `afade=t=in:d=${fadeIn}`, `afade=t=out:st=${duration - fadeOut}:d=${fadeOut}`,
    ].join(',')
    return execFileSync('ffmpeg', [
      '-v', 'error', '-i', source, '-af', filter, '-ar', String(rate), '-ac', '1', '-f', 's16le', 'pipe:1',
    ])
  })
  if (steps.length !== (options.count ?? 8) || steps.some(s => s.length !== length * 2))
    throw Error('Unexpected step bank size')
  writeFileSync(new URL(`../src/${surface}-steps.pcm`, import.meta.url), Buffer.concat(steps))
}
