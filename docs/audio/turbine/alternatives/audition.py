"""Render a single mast audition. No game files are written."""
from pathlib import Path
import sys, array, os
HERE=Path(__file__).resolve().parent
os.chdir(HERE)
sys.path.insert(0, str(HERE.parents[1]/'foley'))
from foley import cut, mix, rms, master

def layer(key,start,speed,gain,offset,length,hp,lp,release,attack=2):
    audio=cut(key,start,length,speed,f'highpass=f={hp},lowpass=f={lp}',attack,release)
    return audio,gain,offset

def mast(name,alt):
    if name in ('original','installed'):
        return bank['mast'][alt]
    if name=='D':
        # Flange bolts let go, followed by a heavy joint impact.
        layers=[
         layer(422438,.022,.72 if alt else .65,-9,0,248,64,4700,107),
         layer(518731,.727,.65 if alt else .59,-15,51,139,550,7650,71),
         layer(518731,.15,.7,-11,154,111,570,7310,65),
         layer(859154,0,.81 if alt else .73,-8.5,229,651,43,4540,282,5),
         layer(675461,2.206 if alt else .016,.73 if alt else .67,-1,277,431,350,6200,188),
         layer(587443,.039,.71,-18,323,452,680,7450,240)]
    elif name=='E':
        layers=[
         layer(547979,10.89 if alt else 9.57,.63 if alt else .56,-3 if alt else -5,0,423,47,4260,195),
         layer(669692,2.415 if alt else 1.27,.83,-12,39,242,480,6990,85,14),
         layer(547979,3.749 if alt else 1.771,.67 if alt else .6,-8 if alt else -9,245,635,45,4860,368),
         layer(422438,.02,.59,-7,267,598,43,3800,265),
         layer(518731,2.832,.49,-22,377,375,360,5260,195),
         layer(859154,.10,.83,-15,309,571,44,910,256,33)]
    elif name=='F':
        layers=[
         layer(587443,10.78 if alt else 8.043,.54 if alt else .49,-16,0,497,147,5920,196),
         layer(547979,.291,.56,-8.5,0,494,45,1750,242),
         layer(859154,.028,.53 if alt else .49,-10.5,213,667,35,2450,289,16),
         layer(675461,3.907 if alt else 2.206,.56 if alt else .52,-1,241,600,97,6140,290),
         layer(387139,3.136 if alt else 2.752,.54,-18,282,557,310,6270,242),
         layer(587443,11.52 if alt else 8.321,.56,-21,463,409,175,5420,145)]
    else: raise ValueError(name)
    a=mix(*layers)
    assert len(a)==21120
    return a

bank={}
name=sys.argv[1]
source=HERE.parents[3]/'src/turbine-hits.pcm' if name=='installed' else HERE.parent/'archive/A-turbine-hits.pcm'
pcm=array.array('h',source.read_bytes())
cursor=0
for label,ms in [('knock',320),('blade',540),('rotor',620),('mast',880),('ground',680),('water',820)]:
    n=ms*24
    bank[label]=[[v/32768 for v in pcm[cursor+i*n:cursor+(i+1)*n]] for i in (0,1)]
    cursor+=n*2
assert cursor==len(pcm)
a,b=mast(name,False),mast(name,True)
for sample in (a,b):
    print('peak',round(max(map(abs,sample)),3),'rms',round(rms(sample),1),'attack (80 ms bins)',[round(rms(sample[i:i+1920])) for i in range(0,len(sample),1920)])
    assert max(map(abs,sample))<1 and abs(sample[0])+abs(sample[-1])<.0002
# Two solo takes, direct hit, then pressure wave at sea. The other parts
# here always come from the shipped PCM, on the same beats for every audition.
demo=mix((a,0,170),(b,0,1350),
         (bank['knock'][0],-1,2720),(a,0,2720),
         (bank['blade'][0],-2,4160),(bank['rotor'][0],-2,4350),(b,0,4550),
         (bank['water'][0],-4,5230),(bank['water'][1],-7,5480))
master(demo,Path('preview')/(name+'.wav'),-24)
