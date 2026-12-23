"""Build the three selected ship sounds from the original audition layers."""
from pathlib import Path
from tempfile import TemporaryDirectory
import array, hashlib, json, math, os
from render import ROOT, recipes, build, ff

# Seconds within a recording are independent of the gameplay clock. Every
# row here becomes one event, with two alternate takes at 20 kHz mono.
# Name, recipe, length in ms, gain trims in dB.
BANK = [
    ('funnel','B',640,(3.5,2.6)), ('steamer','B',840,(2.2,1.8)),
    ('sail','A',620,(6.4,8)), ('mast','A',670,(6,6)), ('sailboat','A',740,(4,3)),
    ('boat','C',470,(7,7)),
    ('funnelEntry','B',650,(6.5,8.5)), ('mastEntry','A',650,(6,7.8)),
    ('steamerEntry','B',910,(5.8,5.8)), ('sailboatEntry','A',780,(6.5,6.5)),
    ('boatEntry','C',520,(5,5)),
    ('knock','C',240,(5,5)), ('steelKnock','B',280,(1,1)),
]

def layers(name, recipe, alt):
    rows,stack,steel,cloth,mast,hull,entry=recipes(recipe)
    origin=1
    if name=='funnel': stack(origin,0)
    elif name=='steamer': steel(origin)
    elif name=='sail': cloth(origin,0)
    elif name=='mast': mast(origin,0)
    elif name in ('boat','sailboat'): hull(origin,name=='boat')
    elif name=='steelKnock':
        rows.append((origin,859154,0,.89 if alt else .77,-5,0,.28,65,3150,.003,.15))
    elif name=='knock':
        rows.append((origin,616858,9.64 if alt else 38.863,.91,-6,0,.23,65,3800,.003,.12))
    else:
        part=name.removesuffix('Entry')
        if part in ('sailboat','steamer'): part='hull'
        entry(origin,.61 if alt else -.2,0,part)

    takes=[]
    for t,k,pos,rate,gain,_,d,hp,lp,attack,tail in rows:
        # Fold the preview's pre-roll into the attack so a direct strike
        # never needs to start playing before a collision is known.
        t=round(t-origin,4)
        if t<0:
            pos-=t*rate
            d+=t
            attack=max(.012,attack+t)
            t=0
        if alt:
            # Keep the selected palette, varying individual layers within it.
            if k==500008: pos=7.64
            if k==543627: pos=67.14
            if k==705629: pos=1.78
            if k==133440: pos=2.259
            if k==870601: pos=1.29
            if k==467014: pos=18.043 if name=='mast' else 45.18 if name=='sailboat' else 100.195
            if k==873248: pos=12.849 if name!='boat' else 10.064
            if k==320330 and name=='boatEntry': pos=6.39
            rate*=.92 if k%2 else 1.09
            t*=.82
        if alt and name=='funnelEntry' and k==479071: pos=.266
        if k==543627: gain-=2.1
        if k==616858 and name=='boat': gain-=1.5
        if k==133440: gain-=1.2
        if k==529794: gain-=1.5
        takes.append((t,k,pos,rate,gain,0,d,hp,lp,attack,tail))
    return takes

def prepare(folder):
    bank=bytearray()
    metadata={int(s['key'][3:]):s for s in json.loads(Path('sources.json').read_text())}
    checked=set()
    for name,recipe,ms,gains in BANK:
        for i,gain in enumerate(gains):
            rows=layers(name,recipe,i)
            for _,k,*_ in rows:
                if k in checked: continue
                item=metadata[k]
                assert item['license']=='CC0' and hashlib.sha256(Path(item['file']).read_bytes()).hexdigest()==item['sha256']
                checked.add(k)
            raw,clip=folder/'layers.wav',folder/'take.pcm'
            build(rows,raw)
            tail=min(175,ms//3)
            filters=['pan=mono|c0=c0','highpass=f=40','equalizer=f=3550:t=q:w=1.2:g=-1.6',
                     f'volume={gain}dB','aresample=20000',f'atrim=end_sample={20*ms}',
                     'afade=t=in:ns=30',f'afade=t=out:ss={20*(ms-tail)}:ns={20*tail-1}:curve=qsin']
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
        Path('../../../src/ship-hits.pcm').write_bytes(prepare(Path(tmp)))
