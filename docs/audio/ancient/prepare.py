"""Regenerate src/timber-hits.pcm from the approved C/A/A/B preview layers."""
from pathlib import Path
from tempfile import TemporaryDirectory
import array, hashlib, json, math, os
from render import ROOT, score, build, ff

# Three takes in eachbank. Separate mono cues let Web Audio place each 
# building in the street independently, even during a dense pass.
BANK = [
    ('tiles', 510, (11.3,10.8,13)),
    ('doors', 540, (9.3,9.5,9)),
    ('hit', 700, (9.2,10.4,11.4)),
    ('collapse', 930, (9,9,9.5)),
]

def layers(event, take):
    layers=[]
    for t,k,pos,rate,db,_,d,hp,lp,attack,tail in score('mix',event=event,take=take):
        # Tighten the crack and let the heavy roof arrive just behind it.
        if event=='collapse':
            t*=.71
            if k==652709: db-=1.8
            if k==487142: db-=2.5
        if event=='tiles':
            if take==1 and k==623130 and t<.15: db-=3
            if k==554367: db-=3
            if k==734610: db-=1.25
            t*=.89
        if event=='hit' and k==676730: pos+=.011
        if event=='doors' and k==856631: pos+=.016
        if take==2:
            # Change the source transient, not just playback speed.
            if k==623130: pos=2.837 if t<.2 else 6.341
            if k==734610: pos=10.369
            if k==676730: pos=1.031
            if k==873248: pos=11.395
            if k==400645: pos=70.061 if event=='tiles' else 68.154
            if k==467014: pos=15.56 if event=='hit' else 45.243
            if k==652709: pos=2.31
        layers.append((t,k,pos,rate,db,0,d,hp,lp,attack,tail))
    return layers

def prepare(folder):
    bank=bytearray()
    metadata={int(s['key'][3:]):s for s in json.loads(Path('sources.json').read_text())}
    checked=set()
    for name,ms,gains in BANK:
        for i,gain in enumerate(gains):
            rows=layers(name,i)
            for _,k,*_ in rows:
                if k in checked: continue
                item=metadata[k]
                assert item['license']=='CC0' and hashlib.sha256(Path(item['file']).read_bytes()).hexdigest()==item['sha256']
                checked.add(k)
            raw,clip=folder/'layers.wav',folder/'take.pcm'
            build(rows,raw)
            tail=min(235,ms//3)
            filters=['pan=mono|c0=c0','highpass=f=42']
            if name=='tiles': filters+=['equalizer=f=4200:t=q:w=1.3:g=-1.8']
            filters+=[f'volume={gain}dB','aresample=20000',f'atrim=end_sample={20*ms}',
                      'afade=t=in:ns=26',f'afade=t=out:ss={20*(ms-tail)}:ns={20*tail-1}:curve=qsin']
            ff('-i',raw,'-af',','.join(filters),'-f','s16le',clip)
            data=array.array('h',clip.read_bytes())
            assert len(data)==20*ms and data[0]==data[-1]==0
            def rms(a): return round(10*math.log10(sum((x/32768)**2 for x in a)/len(a)),1)
            print(name,i,round(max(map(abs,data))/32768,3),rms(data[:3000]),rms(data),next(j for j,x in enumerate(data) if abs(x)>700)//20)
            bank.extend(clip.read_bytes())
    return bank

if __name__=='__main__':
    os.chdir(ROOT)
    with TemporaryDirectory() as tmp:
        Path('../../../src/timber-hits.pcm').write_bytes(prepare(Path(tmp)))
