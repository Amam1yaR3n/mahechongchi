"""Render one creature to a review directory. Never write to the live game."""
from array import array
from functools import lru_cache
from hashlib import sha256
from pathlib import Path
import argparse, json, math, subprocess, sys, re
ROOT = Path(__file__).resolve().parent
RATE = 20000

@lru_cache(maxsize=None)
def sources(library):
    return json.loads((library/'sources.json').read_text())

@lru_cache(maxsize=None)
def recording(src, library=ROOT):
    entry = sources(library)[str(src)]
    path = ROOT.parent / entry['file']
    if entry['license'] != 'CC0' or sha256(path.read_bytes()).hexdigest() != entry['sha256']:
        raise ValueError(f'Check source or license for {path}')
    return str(path)

def ff(args, stdin=None):
    return subprocess.run(['ffmpeg','-v','error',*args], input=stdin, stdout=subprocess.PIPE, check=True).stdout

def layer(row, length, take, library=ROOT):
    # Start in seconds, rate, relative dB, delay in ms optional low pass and decay in ms.
    # Any entry may be a pair to audition two different cuts of a recording.
    src, start, rate, db, delay, low, decay = [v[take] if isinstance(v,list) else v for v in row+[None]*(7-len(row))]
    delay = round((delay or 0) * RATE / 1000)
    n = length-delay
    filters = ['aresample=48000','aformat=sample_fmts=fltp:channel_layouts=mono','highpass=f=40']
    if low: filters.append(f'lowpass=f={low}')
    filters += [f'asetrate={round(48000*rate)}', f'aresample={RATE}', 'highpass=f=32']
    raw = ff(['-ss',str(start),'-t',str(rate*n/RATE+.06),'-i',recording(src,library),'-af',','.join(filters),'-f','f32le','-'])
    x = array('f',raw)[:n]
    # Balance heterogeneous field recordings by the strongest 80 ms, keeping
    # the intended dB ratios. Do not lift quiet tails after the initial hit.
    win = RATE*8//100
    energy = max(sum(v*v for v in x[j:j+win]) for j in range(0,len(x),win//4))
    if energy < 1e-6: raise ValueError(row)
    gain = 10**(db/20)/math.sqrt(energy/win)
    fade = min(len(x), round(decay*RATE/1000)) if decay else min(len(x)//3,round(.14*RATE))
    return delay,[v*gain*min(1,i/70,(len(x)-1-i)/fade) for i,v in enumerate(x)]

def mix(cue, take, library=ROOT):
    ms, level, *rows = cue
    out = [0.] * (ms * RATE // 1000)
    for row in rows:
        offset, samples = layer(row,len(out),take,library)
        for j,v in enumerate(samples): out[j+offset] += v
    rms = lambda a: math.sqrt(sum(v*v for v in a)/len(a))
    # Control contact energy and sustained tails separately without pumping.
    gain = 10**(level/20)/max(rms(out[:7000]),rms(out)*1.12)
    def knee(x):
        return x if abs(x)<.47 else math.copysign(.47+.18*math.tanh((abs(x)-.47)/.18),x)
    y = [knee(v*gain) for v in out]
    y[0]=y[-1]=0.
    peak = max(map(abs,y))
    onset = next(i for i,v in enumerate(y) if abs(v)>.036)
    print(f'{ms}ms {"AB"[take]}   onset {onset/20:.1f}ms   peak {peak:.3f}   first 350ms {20*math.log10(rms(y[:7000])):.1f}dB   knee {sum(abs(v*gain)>.47 for v in out)/len(y):.2%}')
    return array('h',(round(32767*v) for v in y)).tobytes()

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('name', help='One cue file stem')
    parser.add_argument('review',type=Path)
    parser.add_argument('--library', choices=['giants', 'wildlife'], default='giants')
    args = parser.parse_args()
    assert sys.byteorder=='little' and re.fullmatch('[a-z]+',args.name)
    library = ROOT.parent / args.library
    spec=json.loads((library/'cues'/f'{args.name}.json').read_text())
    folder=args.review
    folder.mkdir(exist_ok=True,parents=True)
    pcm=bytearray()
    stages = ['hit','lift','land']
    if 'head' in spec:
        stages.extend(['head','side','dive'])
    assert set(stages)==set(spec)
    demo=[bytearray(RATE*2*5*(len(stages)//3)) for _ in range(2)]
    for i,stage in enumerate(stages):
        for take in range(2):
            clip=mix(spec[stage],take,library)
            pcm.extend(clip)
            begin=round((.18+1.57*(i%3)+5*(i//3))*RATE)*2
            demo[take][begin:begin+len(clip)]=clip
    base=folder/args.name
    base.with_suffix('.pcm').write_bytes(pcm)
    for take in range(2):
        ff(['-y','-f','s16le','-ar',str(RATE),'-ac','1','-i','-','-ar','48000','-c:a','pcm_f32le',str(base)+('AB'[take])+'.wav'],demo[take])
if __name__=='__main__': main()
