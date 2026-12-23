"""Review exactly one two-take contact. Installation requires its measured digest."""
import argparse, hashlib, json, re, subprocess, sys
from pathlib import Path
import numpy as np
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'giants'))
import mix
ap=argparse.ArgumentParser()
ap.add_argument('name')
ap.add_argument('folder',type=Path)
ap.add_argument('--recipe')
ap.add_argument('--accept')
args=ap.parse_args()
name=args.name
assert re.fullmatch('[a-zA-Z]+',name)
recipe=here/'cues'/(name+'.json')
dest=args.folder
dest.mkdir(exist_ok=True,parents=True)
preview=here/'preview'/(name+'.wav')
pcm=dest/(name+'.pcm')
src=here.parents[2]/'src'/'contacts'
def digest():
    return hashlib.sha256(recipe.read_bytes()+pcm.read_bytes()+preview.read_bytes()).hexdigest()[:10]
if args.accept:
    assert not args.recipe and digest()==args.accept
    src.mkdir(exist_ok=True)
    registry=src/'sounds.js'
    data=registry.read_text() if registry.exists() else 'export const contacts = {\n}\n'
    if '  '+name+',\n' not in data:
        data=f"import {name} from './{name}.pcm'\n"+data.replace('}\n','  '+name+',\n}\n')
    (src/pcm.name).write_bytes(pcm.read_bytes())
    registry.write_text(data)
    print(name,'installed',len(pcm.read_bytes()))
    sys.exit()
if args.recipe:
    recipe.write_text(json.dumps(json.loads(args.recipe),ensure_ascii=False)+'\n')
cue=json.loads(recipe.read_text())
original=mix.recording
def locate(key,library):
    for folder in ['giants','wildlife']:
        path=here.parent/folder
        if str(key) in mix.sources(path):return original(key,path)
    source=json.loads((here/'sources.json').read_text())[str(key)]
    path=here.parent/source['file']
    assert source["license"]=="CC0" and hashlib.sha256(path.read_bytes()).hexdigest()==source['sha256']
    return str(path)
mix.recording=locate
# The wall supplies the impact. Retain only the panes and falling shards.
if name=="pane":
    ff=mix.ff
    def shards(args):
        args[args.index("-af")+1]+=",highpass=f=660,highpass=f=570"
        return ff(args)
    mix.ff=shards
data=mix.mix(cue,0)+mix.mix(cue,1)
pcm.write_bytes(data)
a=np.frombuffer(data,dtype='<i2').reshape(2,-1)/32768
demo=np.zeros(2*max(20000,len(a[0])+5000),dtype='<f4')
for i,y in enumerate(a):
    demo[3600+i*len(demo)//2:3600+i*len(demo)//2+len(y)]=y
    def rms(v):return np.sqrt(np.mean(v**2))
    spec=abs(np.fft.rfft(y))**2
    print('peak time %d ms, >350Hz %d%%, final 50ms %.1f dB rel'%(np.argmax(abs(y))/20,100*spec[round(len(y)*.0175):].sum()/spec.sum(),20*np.log10(max(1e-7,rms(y[-1000:])/rms(y)))))
sys.path.insert(0,str(here))
from master import master
master(demo,20000,preview)
print(name,digest())
