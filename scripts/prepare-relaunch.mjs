// Render the two Mixkit recordings into one short stereo cue for Web Audio.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const base = new URL('../docs/audio/relaunch/', import.meta.url)
const source = name => fileURLToPath(new URL('source/' + name, base))
const layers = [
  // A supplies the initial contact. Roll off the sustained roar before its second peak.
  '[0:a]atrim=start=0.029:duration=0.54,asetpts=PTS-STARTPTS,aresample=48000,' +
    'highpass=f=36,bass=f=110:g=2.5,equalizer=f=345:t=q:w=1:g=-2,lowpass=f=2700,' +
    'afade=t=in:d=0.002,afade=t=out:st=0.105:d=0.435:curve=qua,volume=-6.5dB[a]',
  // B opens with the camera recoil, keeping the high-frequency sweep clear of A's bass.
  '[1:a]atrim=start=0.248:duration=0.46,asetpts=PTS-STARTPTS,aresample=48000,' +
    'highpass=f=185,equalizer=f=3300:t=q:w=1:g=1.5,' +
    'afade=t=in:d=0.005,afade=t=out:st=0.24:d=0.22,volume=-6dB[b]',
  '[a][b]amix=inputs=2:normalize=0,volume=-1dB,aresample=24000,afade=t=out:st=0.52:d=0.02[mix]',
]
const pcm = execFileSync('ffmpeg', [
  '-v', 'error', '-i', source('mk_2186_Blast-hit-with-echo.wav'),
  '-i', source('mk_1467_Cinematic-laser-swoosh.wav'),
  '-filter_complex', layers.join(';'), '-map', '[mix]', '-ac', '2', '-f', 's16le', '-',
])
if (pcm.length !== 24000 * .54 * 4) throw Error('Unexpected relaunch duration')
writeFileSync(new URL('../src/relaunch.pcm', import.meta.url), pcm)
