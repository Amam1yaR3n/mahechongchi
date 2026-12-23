"""Rebuild the matching relaunch previews without changing the runtime assets."""
import sys
import tempfile
from pathlib import Path

out = Path(__file__).resolve().parent
root = out.parent
sys.path.insert(0, str(root))
from audition import ff, readout

a=next((root/'source').glob('mk_2186*'))
b=next((root/'source').glob('mk_1467*'))
low=('atrim=start=0.029:duration=0.54,asetpts=PTS-STARTPTS,aresample=48000,'
     'highpass=f=36,bass=f=165:g=7,equalizer=f=118:t=q:w=1.1:g=2,'
     'equalizer=f=345:t=q:w=1:g=-2.5,lowpass=f=2700,'
     'afade=t=in:d=0.002,afade=t=out:st=0.105:d=0.435:curve=qua,volume=-6.5dB,'
     "asetnsamples=n=96:p=0,volume='1.28-0.63*clip((t-0.079)/0.048,0,1)':eval=frame")
high=('atrim=start=0.248:duration=0.46,asetpts=PTS-STARTPTS,aresample=48000,'
      'highpass=f=185,equalizer=f=3300:t=q:w=1:g=1.5,afade=t=in:d=0.005,volume=-6dB,asplit=2[h][t];'
      '[h]atrim=end=0.119[head];'
      '[t]atrim=start=0.101,asetpts=PTS-STARTPTS,asetrate=38400,aresample=48000,treble=f=3200:g=2,'
      "asetnsamples=n=192:p=0,volume='1+0.75*clip(t/0.14,0,1)':eval=frame[tail];"
      '[head][tail]acrossfade=d=0.018:c1=qsin:c2=qsin,afade=t=out:st=0.32:d=0.22')

with tempfile.TemporaryDirectory() as work:
    q = Path(work)
    ff('-i', a, '-af', low, '-c:a', 'pcm_f32le', q/'bass.wav')
    ff('-i', b, '-filter_complex', high, '-c:a', 'pcm_f32le', q/'sweep.wav')
    ff('-i', q/'bass.wav', '-i', q/'sweep.wav', '-filter_complex',
       '[0:a][1:a]amix=inputs=2:normalize=0,atrim=end=0.54,aresample=24000,afade=t=out:st=0.52:d=0.02',
       '-c:a', 'pcm_f32le', q/'sum.wav')
    ff('-i', q/'sum.wav', '-af', 'volume=-2.9dB', '-f', 's16le', out/'strong.pcm')
    for name, src in [('current', root/'sonic/original.pcm'), ('strong', out/'strong.pcm')]:
        assert src.stat().st_size == 51840
        sample = q/f'{name}.wav'
        solo = out/f'{name}-solo.wav'
        ff('-f', 's16le', '-ar', '24000', '-ac', '2', '-i', src, '-ar', '48000',
           '-c:a', 'pcm_f32le', sample)
        ff('-i', sample, '-af', 'adelay=200:all=1,apad=whole_dur=1.75', '-c:a', 'pcm_s24le', solo)
        print(name, 'LUFS / dBTP', readout(solo))
    ff('-i', out/'current-solo.wav', '-i', out/'strong-solo.wav', '-filter_complex',
       '[0:a][1:a]concat=n=2:v=0:a=1,aloop=loop=1:size=168000', '-c:a', 'pcm_s24le', out/'compare.wav')
