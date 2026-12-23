// Fission9, Rock Splash, CC0. https://freesound.org/people/Fission9/sounds/583348/
// Recut the approved 02 contact from the original, without its audition padding.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const source = fileURLToPath(new URL('../docs/audio/sea/power/sources/fs_583348_Rock-Splash.mp3', import.meta.url))
const rate = 24000, duration = .181
// Alternate feet. Vary the leading slap, the link to the low impact and the
// spray itself so successive steps do not replay an identical burst of noise.
// Head end, body start, spray start (ms), left channel share, gain (dB).
const cuts = [
  [24, 242, 960, .68, -4.2], [21, 243, 1014, .27, -4.6],
  [26, 245, 1063, .38, -3.9], [23, 240, 987, .75, -4.4],
  [20, 241, 938, .53, -4.8], [25, 244, 1043, .33, -4.1],
  [22, 243, 1000, .80, -4.5], [26, 242, 972, .45, -4.7],
]

const clips = cuts.map(([head, body, spray, left, gain]) => {
  const filter = [
    '[0:a]aformat=sample_fmts=fltp,pan=mono|c0=' + left + '*c0+' + (1-left) + '*c1,' +
      'highpass=f=40,asplit=3[h][b][s]',
    '[h]atrim=end=' + head/1000 + ',asetpts=PTS-STARTPTS,afade=t=in:d=0.0012[h1]',
    '[b]atrim=start=' + body/1000 + ':duration=0.054,asetpts=PTS-STARTPTS,volume=2dB[b1]',
    '[s]atrim=start=' + spray/1000 + ':duration=0.19,asetpts=PTS-STARTPTS,volume=-4.8dB[s1]',
    '[h1][b1]acrossfade=d=0.011:c1=qsin:c2=qsin[hb]',
    '[hb][s1]acrossfade=d=0.018:c1=qsin:c2=qsin,volume=' + gain + 'dB,' +
      'aresample=' + rate + ',atrim=duration=' + duration + ',afade=t=out:st=0.065:d=0.114',
  ].join(';')
  return execFileSync('ffmpeg', [
    '-v', 'error', '-i', source, '-filter_complex', filter, '-f', 's16le', 'pipe:1',
  ])
})
if (clips.some(clip => clip.length !== duration * rate * 2)) throw Error('Unexpected water contact length')
writeFileSync(new URL('../src/sea-steps.pcm', import.meta.url), Buffer.concat(clips))
