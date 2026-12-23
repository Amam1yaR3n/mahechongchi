"""Build only the two continuous water layers. Keep the original A and C mixes."""
import array, math, tempfile
from pathlib import Path
from preview import R, N, track, ff, meter, wav, here

RATE = 16000

def wrap(name, ms, folder):
    parts = track(name)
    data = array.array('f', (sum(x[i]*gain for x,gain in parts) for i in range(2*N)))
    # Join the last section to the first with the same gains in both channels.
    length = R*ms//1000
    overlap = N-length
    for i in range(overlap):
        phase = math.pi*.5*i/(overlap-1)
        a,b = math.sin(phase),math.cos(phase)
        for k in [2*i,2*i+1]:
            data[k] = data[k]*a + data[k+2*length]*b
    del data[2*length:]
    # Start inside continuous audio. Give the resampler real samples across both ends.
    offset = 2*R*2
    data = data[offset:]+data[:offset]
    pad = 2*R//10
    src = folder/(name+'.wav')
    wav(data[-pad:]+data+data[:pad],src)
    pcm = array.array('h',ff('-i',src,'-ar',RATE,'-f','s16le','-').stdout)
    pad = 2*RATE//10
    pcm = pcm[pad:-pad]
    assert len(pcm)==ms*RATE//1000*2
    # Rotate by at most 100 ms to put the loop join on a small zero crossing.
    i = min(range(2,pad,2),key=lambda j:max(map(abs,pcm[j-2:j+2])))
    pcm = pcm[i:]+pcm[:i]
    seam = max(abs(pcm[i]-pcm[i-2]) for i in [0,1])/32768
    assert seam < .01 and max(map(abs,pcm)) < 30000
    raw = folder/(name+'.pcm')
    raw.write_bytes(pcm.tobytes())
    loop = folder/(name+'-loop.wav')
    ff('-f','s16le','-ar',RATE,'-ac',2,'-i',raw,'-c:a','pcm_f32le',loop)
    print(name,ms,'ms',len(pcm)*2,'bytes',meter(loop),'mono',meter(loop,'pan=mono|c0=.5*c0+.5*c1,'),'seam',seam)
    return pcm.tobytes()

if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp:
        bank = wrap('A',7250,Path(tmp)) + wrap('C',7800,Path(tmp))
    (here.parents[2]/'src/water-wake.pcm').write_bytes(bank)
