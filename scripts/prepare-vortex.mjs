// Qvantor / Magic Vortex Swirl (CC0). Align both layers at the 1.055 s crest.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const source = new URL('../docs/audio/time-rift/source/fs_880777_Magic-Vortex-Swirl.mp3', import.meta.url)
const layers = [
  '[0:a]aformat=sample_fmts=fltp:sample_rates=48000,asplit=2[swirl][body]',
  // Preserve the stereo orbit and soften the bright resonance at the centre.
  '[swirl]atrim=start=0.255:duration=1.6,asetpts=PTS-STARTPTS,' +
    'treble=f=4100:g=-4.5,equalizer=f=1700:t=q:w=0.8:g=1.5,' +
    'afade=t=in:d=0.16:curve=qsin,afade=t=out:st=1.22:d=0.38:curve=hsin[air]',
  // Stretch just the centre to add a quiet, mono-compatible lower register.
  '[body]atrim=start=0.955:duration=0.2,asetpts=PTS-STARTPTS,asetrate=6000,aresample=48000,' +
    'pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1,highpass=f=90,lowpass=f=760,' +
    'afade=t=in:d=0.8:curve=hsin,afade=t=out:st=0.8:d=0.8:curve=hsin,volume=-10dB[low]',
  '[air][low]amix=inputs=2:normalize=0,volume=3dB,aresample=24000[mix]',
]
const pcm = execFileSync('ffmpeg', [
  '-v', 'error', '-i', fileURLToPath(source), '-filter_complex', layers.join(';'),
  '-map', '[mix]', '-ac', '2', '-f', 's16le', '-',
])
if (pcm.length !== 24000 * 1.6 * 4) throw Error('Unexpected vortex duration')
writeFileSync(new URL('../src/vortex.pcm', import.meta.url), pcm)
