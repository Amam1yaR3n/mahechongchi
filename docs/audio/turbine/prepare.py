"""Render D's mast and A's other five pairs as independent cues for the game's 24 kHz mono impact bus."""
from contextlib import chdir
from pathlib import Path
from tempfile import TemporaryDirectory
import array, hashlib, json, math, os
from render import ROOT, build, ff

# Each row: sound ID, start in the recording, rate, gain dB, offset ms,
# duration ms, high/low cutoffs (Hz), attack and release (ms).
def cues(alt):
    yield 'knock', 320, 7, [
        (244983,0,.58 if alt else .52,-10,0,320,50,3100,1,145),
        (245714,.194,.72 if alt else .61,-12,0,260,180,6200,2,110),
    ]
    yield 'blade', 540, 10, [
        (108274,.348,.69 if alt else .62,-7,0,240,135,9600,1,80),
        (51044,.175 if alt else .148,.72,-14,16,260,155,7800,4,90),
        (427979,10.22 if alt else 3.414,.44 if alt else .41,-6 if alt else -4,10,460,60,7700,22,170),
        (132724,11.02 if alt else 9.86,1.31,6,57,480,75,8600,100,200),
    ]
    yield 'rotor', 620, 8, [
        (244983,0,.66 if alt else .71,-11,0,605,40,6800,1,200),
        (51044,.15 if alt else .175,.65,-6,25,410,130,8100,3,100),
        (675486,30.28 if alt else 40.21,1.09,-7,48,350,120,5700,20,110),
        (427979,3.42 if alt else 10.18,.43,-10,55,550,60,5700,52,210),
    ]
    # D: two fastener snaps before the joint gives way at ~280 ms.
    # Leave the first hit room for the separate knock, blade or rotor.
    yield 'mast', 880, 9, [
        (422438,.022,.72 if alt else .65,-10.5,0,236,72,4500,3,107),
        (518731,.727,.65 if alt else .59,-16,52,139,550,7200,2,71),
        (518731,.15,.74 if alt else .70,-12,164 if alt else 154,111,570,7000,2,65),
        (859154,0,.81 if alt else .73,-8.3,232 if alt else 226,648 if alt else 654,43,4540,5,245),
        (675461,2.206 if alt else .016,.73 if alt else .67,-1,277,431,350,6200,2,188),
        (587443,.039,.76 if alt else .71,-19,331 if alt else 323,429,680,7000,2,235),
    ]
    yield 'ground', 680, 5, [
        (218888,1.01,.65 if alt else .54,-6,0,670,34,1250,5,270),
        (513694,.131,.66 if alt else .54,-2,0,550,82,7900,2,195),
        (244983,0,.57 if alt else .51,-16,21,560,52,2100,4,310),
        (51044,.23 if alt else .15,.57,-11,84,490,103,5400,16,230),
    ]
    yield 'water', 820, 6, [
        (469608,0,.76 if alt else .68,-10 if alt else -6,0,810,42,9800,2,350),
        (442773,.03 if alt else 0,.87,-10 if alt else -14,42,775,54,7900,14,400),
        (244983,0,.38,-17,4,520,55,1450,2,260),
    ]

def prepare(folder):
    bank = bytearray()
    for pair in zip(cues(False),cues(True),strict=True):
        for name,ms,gain,layers in pair:
            raw,clip=folder/'mix.wav',folder/'clip.pcm'
            rows=[(t/1000,k,pos,speed,db,0,d/1000,hp,lp,fi/1000,fo/1000)
                  for k,pos,speed,db,t,d,hp,lp,fi,fo in layers]
            with chdir(ROOT/'alternatives' if name=='mast' else ROOT):
                build(rows,raw)
            filters=['pan=mono|c0=c0', 'equalizer=f=3350:t=q:w=1.2:g=-1.8',
                     f'volume={gain}dB','aresample=24000',f'atrim=end_sample={ms*24}',
                     'afade=t=in:ns=40',f'afade=t=out:ss={(ms-45)*24}:ns=1079']
            ff('-i',raw,'-af',','.join(filters),'-f','s16le',clip)
            samples=array.array('h',clip.read_bytes())
            assert len(samples)==ms*24 and samples[0]==samples[-1]==0
            def rms(a): return round(10*math.log10(sum((x/32768)**2 for x in a)/len(a)),1)
            print(name, round(max(map(abs,samples))/32768,3), rms(samples[:3600]),rms(samples),next(i for i,s in enumerate(samples) if abs(s)>700)//24)
            bank.extend(clip.read_bytes())
    return bank

if __name__=='__main__':
    os.chdir(ROOT)
    for folder, mast in [(ROOT, False), (ROOT/'alternatives', True)]:
        sources = {x['key']: x for x in json.loads((folder/'sources.json').read_text())}
        used = {layer[0] for alt in (False,True) for name,_,_,rows in cues(alt)
                if (name=='mast') == mast for layer in rows}
        for key in used:
            item = sources[f'fs:{key}']
            assert item['license']=='CC0' and hashlib.sha256((folder/item['file']).read_bytes()).hexdigest()==item['sha256']
    with TemporaryDirectory() as tmp:
        bank = prepare(Path(tmp))
        assert len(bank) == 370560
        Path('../../../src/turbine-hits.pcm').write_bytes(bank)
