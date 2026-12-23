import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// Mix the selected source layers at build time, with one fade across the finished tail.
export function renderImpact({ base, sources, highpassHz }, layers, seconds, levelDb) {
  const args = [], graph = []
  for (const [i, l] of layers.entries()) {
    args.push('-i', fileURLToPath(new URL(sources[l.id].file, base)))
    graph.push([
      `[${i}:a]aresample=48000`, 'aformat=sample_fmts=fltp:channel_layouts=mono',
      `atrim=start=${l.startSeconds}:duration=${l.durationSeconds}`, 'asetpts=PTS-STARTPTS',
      `highpass=f=${highpassHz}`,
      ...(l.lowpassHz ? [`lowpass=f=${l.lowpassHz}`] : []), `volume=${l.gainDb}dB`, `afade=t=in:d=${l.fadeInSeconds}`,
      `afade=t=out:st=${l.durationSeconds - l.fadeOutSeconds}:d=${l.fadeOutSeconds}`,
      `asetrate=${Math.round(48000 * l.rate)}`, 'aresample=24000', `adelay=${l.delayMs}:all=1[x${i}]`,
    ].join(','))
  }
  const fade = Math.min(.15, seconds * .3)
  graph.push(layers.map((_, i) => `[x${i}]`).join('') +
    `amix=inputs=${layers.length}:normalize=0,volume=${levelDb}dB,` +
    `asetpts=N/SR/TB,atrim=end_sample=${Math.round(seconds * 24000)},afade=t=out:st=${seconds - fade}:d=${fade}[mix]`)
  const data = execFileSync('ffmpeg', ['-v', 'error', ...args, '-filter_complex', graph.join(';'),
    '-map', '[mix]', '-ar', '24000', '-ac', '1', '-f', 's16le', 'pipe:1'])
  if (data.length !== Math.round(seconds * 24000) * 2) throw Error(`Unexpected impact length ${data.length} for ${seconds}s`)
  return data
}
