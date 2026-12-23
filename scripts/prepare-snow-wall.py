"""Render A as two independently looping banks. Requires Python 3 and FFmpeg."""
from pathlib import Path
from tempfile import TemporaryDirectory
import array, math, os, sys

root = Path(__file__).resolve().parents[1]
folder = root / 'docs/audio/snow-wall'
sys.path.insert(0, str(folder))
sys.dont_write_bytecode = True
from render import build, sets, ff, meter

os.chdir(folder)
rate = 20000

def bank(tmp, channel, start, length):
    # Crossfade the end with its lead-in, then cut at a quiet slope.
    frames, overlap = round(rate * length), round(rate * .64)
    buf = tmp / 'bank.f32'
    # The left near-mic pass has a sharper scrape than the far side.
    trim = "volume='1-.24*clip(1-abs(t-3.45)/.91,0,1)':eval=frame," if not channel else ""
    ff('-i', tmp/'powder.wav', '-ss', start, '-t', length + .64,
       '-af', f'pan=mono|c0=c{channel},{trim}highpass=f=85,lowpass=f=8900,volume=6dB',
       '-ar', rate, '-f', 'f32le', buf)
    a = array.array('f', buf.read_bytes())
    assert len(a) == frames + overlap
    for i in range(overlap):
        angle = math.pi * .5 * i / overlap
        a[i] = a[frames+i] * math.cos(angle) + a[i] * math.sin(angle)
    a = a[:frames]
    cut = min(range(400), key=lambda i: abs(a[i]-a[i-1])+abs(a[i]))
    buf.write_bytes((a[cut:]+a[:cut]).tobytes())
    pcm = tmp/'bank.pcm'
    ff('-f','f32le','-ar',rate,'-ac',1,'-i',buf,'-f','s16le',pcm)
    ff('-f','s16le','-ar',rate,'-ac',1,'-i',pcm,tmp/'check.wav')
    print(channel, meter(tmp/'check.wav'))
    return pcm.read_bytes()

with TemporaryDirectory() as work:
    tmp = Path(work)
    # Close the audition pause, reduce the sharpest restart scrapes and
    # remove the scripted fades and turns. The live banks supply both.
    rows = []
    for row in sets['A']:
        take = list(row)
        if take[7] > 5:
            if take[7] < 6:
                take[3] -= 2.5
            take[7] -= 1.40
        rows.append(take)
    build(rows, tmp/'powder.wav', [(0,1),(12,1)], [(0,0),(12,0)])
    left = bank(tmp, 0, .52, 6.9)
    right = bank(tmp, 1, .72, 7.45)
    (root/'src/snow-wall.pcm').write_bytes(left + right)
