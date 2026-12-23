"""Rebuild the two interleaved stereo loops from the B audition with FFmpeg."""
from pathlib import Path
from tempfile import TemporaryDirectory
import array, math, os, sys

root = Path(__file__).resolve().parents[1]
folder = root / 'docs/audio/sandstorm'
sys.path.insert(0, str(folder))
sys.dont_write_bytecode = True
from render import build, sets, ff, meter

os.chdir(folder)
rate = 20000
# Keep the relative gain and stereo image of B but remove the film's stop
# and cut. Fold the first 700 ms into the end of each sustained passage.
def loop(tmp, name, fine, length, eq):
    raw, out = tmp/'raw.wav', tmp/(name+'.wav')
    rows = [r for r in sets['B'] if r[7] >= 6 and (r[0] in (627070,467301,326304)) == fine]
    build(rows, raw, [(0,1),(12.8,1)])
    buf = tmp/'loop.f32'
    ff('-i', raw, '-ss', 6.74, '-t', length+.7, '-af', eq+',volume=6dB',
       '-ar', rate, '-f', 'f32le', buf)
    samples = array.array('f', buf.read_bytes())
    frames, fade = round(length*rate), round(.7*rate)
    assert len(samples) == 2*(frames+fade)
    for i in range(fade):
        angle = math.pi/2*i/fade
        for ch in (0,1):
            k = i*2+ch
            samples[k] = samples[2*frames+k]*math.cos(angle) + samples[k]*math.sin(angle)
    # Place the file boundary on a quiet slope in both channels, keeping
    # the natural grain transients inside the loop.
    samples = samples[:2*frames]
    cut = min(range(0,400,2), key=lambda i: sum((samples[i+c]-samples[i+c-2])**2 for c in (0,1)))
    buf.write_bytes((samples[cut:]+samples[:cut]).tobytes())
    ff('-f','f32le','-ar',rate,'-ac',2,'-i',buf,'-c:a','pcm_f32le',out)
    print(name, meter(out))
    pcm = tmp/(name+'.pcm')
    ff('-i', out, '-f', 's16le', pcm)
    assert pcm.stat().st_size == round(length*rate)*4
    return pcm.read_bytes()

with TemporaryDirectory() as path:
    tmp = Path(path)
    grains = loop(tmp,'grains',True,4.2,'equalizer=f=5800:t=q:w=1:g=-2.5,lowpass=f=8900')
    crest = loop(tmp,'crest',False,4.5,'highpass=f=56,equalizer=f=365:t=q:w=1.1:g=-1.5')
    (root/'src/sandstorm.pcm').write_bytes(grains+crest)
