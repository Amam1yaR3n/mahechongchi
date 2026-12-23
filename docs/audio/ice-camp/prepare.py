"""Ice camp. Skin panels, lashings, poles, bone arches, hearth and snow contacts."""
from pathlib import Path
import hashlib,json,sys
import numpy as np
import soundfile as sf
from scipy import signal
sys.path.insert(0,str(Path.home()/'.codex/skills/procedural-audio/scripts'))
import audio_kit as ak

base=Path(__file__).resolve().parent
src=base.parents[2]/'src'
catalog=json.loads((base/'sources.json').read_text())
sr=ak.SR
assert sr==48000

def read(key):
    d=catalog[str(key)]
    f=base.parent/d['file']
    assert d.get('used',True) and hashlib.sha256(f.read_bytes()).hexdigest()==d['sha256']
    x,rate=sf.read(f,always_2d=True)
    return signal.resample_poly(x.mean(1),sr,rate)

bag,belt,embers,bonfire,rip,flag,plank,snap,horn,step,snow,thud=map(read,[435534,234863,508110,364992,133440,870601,589866,569694,264205,543385,167080,215162])

def band(x,lo,hi):
    return signal.sosfilt(signal.butter(2,(lo,hi),'bandpass',fs=sr,output='sos'),x)

def put(m,x,at,db,rise=.0009,tail=.042):
    ak.place(m,ak.fade(np.stack([x,x]),rise,tail),at,db)

def cut(m,x,pos,span,rate,at,db,lo=74,hi=5720,rise=.001,tail=.053,bend=0):
    t=np.arange(round(span*sr))/sr
    idx=sr*(pos+rate*t+.5*bend*t*t/span)
    n=int(idx[0])
    a=x[n:int(idx[-1])+2]
    assert idx[-1]<len(x)
    put(m,band(np.interp(idx-n,np.arange(len(a)),a),lo,hi),at,db,rise,tail)

def breath(m,g,at,span,db,lo,hi,attack):
    t=np.arange(round(span*sr))/sr
    env=np.minimum(1,t/attack)**1.2*np.exp(-4*np.maximum(t-attack,0)/span)
    x=band(g.normal(size=len(t)),lo,hi)
    put(m,x/x.std()*.21*env,at,db,tail=.075)

def knock(m,at,f,db,decay=.034):
    t=np.arange(round(decay*6*sr))/sr
    phase=2*np.pi*f*(t+.0021*(1-np.exp(-t/.006)))
    x=sum(a*np.sin(phase*k)*np.exp(-b*t/decay) for a,k,b in
          [(.61,1,1),(.32,1.66,1.6),(.16,2.71,1.4),(.094,4.19,2.8)])
    put(m,x,at,db,.0009,.019)

def bark(m,i,at,db,rate):
    cut(m,plank,(.659,2.887,5.373,8.46,10.77)[i],.222,rate,at,db,108,4100,.001,.086)

def leather(m,i,at,db,rate):
    cut(m,bag,(.924,6.664,12.009)[i],.231,rate,at,db+23,68,2830,.0008,.065)
    cut(m,belt,(3.232,8.18,2.422)[i],.23,.81*rate,at+.017,db+22,382,5940,.012,.078)

def antler(m,i,at,db):
    cut(m,horn,(1.065,3.197,10.142)[i],.184,(.75,.81,.705)[i],at,db,346,6100)
    knock(m,at+.004,(453,509,464)[i],db-4,.03)

def hideStop(m,g,i):
    leather(m,i,0,0,1.07)
    knock(m,.007,(112,126)[i],-10,.043)
    cut(m,flag,(1.625,3.694)[i],.284,.738,.008,-7,116,2820)
    breath(m,g,.038,.219,-14,342,3451,.024)

def woodStop(m,g,i):
    bark(m,i,0,(-9,-13)[i],(.568,.61)[i])
    knock(m,.002,(194,181)[i],-10)
    cut(m,belt,(6.885,2.591)[i],.194,1.23,.042,20,382,4510)

def boneStop(m,g,i):
    antler(m,i,0,-8)
    knock(m,.006,(259,288)[i],-11,.037)
    cut(m,belt,(2.415,3.13)[i],.167,.83,.032,22,421,4519)

def stitches(m,g,i,at,db,rate):
    cut(m,rip,(.459,2.265,3.782)[i],.363,rate,at,db,199,6320,.001,.069,-.174)
    for j,dt in enumerate([.008,.029,.061,.108,.17]):
        knock(m,at+dt,760+g.uniform(-185,259),db-10-j,.009)

def tear(m,g,i):
    leather(m,i,0,-2,1.12)
    stitches(m,g,i,.005,(-8,-8,-6)[i],(1.27,1.09,1.35)[i])
    cut(m,flag,(1.536,3.371,5.848)[i],.373,.959,.087,-5,97,3340,.014,.109)
    breath(m,g,.073,.246,-15,978,5980,.016)

def peel(m,g,i):
    cut(m,flag,(3.68,1.61,4.984)[i],.514,.817,0,-4,116,3860)
    breath(m,g,0,.443,-11,163,1740,.047)
    cut(m,belt,(8.153,2.287,13.754)[i],.386,1.394,0,24,350,5260)
    stitches(m,g,i,.065,(-10,-10,-8)[i],(.966,1.095,.913)[i])
    cut(m,snow,.001,.183,1.04,.196,-11,497,6540)

def billow(m,g,i):
    cut(m,flag,(5.86,3.673)[i],.49,.839,0,-6,89,3950)
    cut(m,belt,(8.217,3.207)[i],.363,1.21,.053,22,234,4420)
    cut(m,snow,.001,.19,.72,.16,-12,765,6410)

def split(m,i,at,db):
    cut(m,snap,(.616,1.179,.613)[i],.236,(.846,.697,1.065)[i],at,db,119,6280)
    knock(m,at+.012,(174,189,148)[i],db-2,.027)

def hit(m,g,i):
    cut(m,thud,0,.17,(.887,.939,.841)[i],0,-7,58,981)
    split(m,i,0,-7)
    bark(m,(3,0,4)[i],.047,-8,(.653,.711,.639)[i])
    cut(m,belt,(3.165,8.19,2.575)[i],.267,1.2,.065,24,265,5750)
    split(m,(i+1)%3,.155,-8)
    bark(m,(0,4,2)[i],.207,-14,.877)
    breath(m,g,.085,.446,-15,225,3135,.061)

def collapse(m,g,i):
    breath(m,g,0,.514,-10,114,1150,.041)
    split(m,i,.003,-9)
    cut(m,belt,(2.505,8.188,3.181)[i],.31,1.2,.014,24,320,5320)
    bark(m,(4,1,3)[i],.093,-9,.742)
    knock(m,.144,(112,97,124)[i],-9,.046)
    split(m,(i+1)%3,(.168,.196,.219)[i],-9)
    bark(m,(2,0,1)[i],(.248,.276,.31)[i],-9,.556)
    breath(m,g,.195,.374,-15,413,2780,.042)

def sparks(m,g,i,at,db):
    # Short ember clusters give direction to the flame without looping a fire bed.
    cut(m,embers,(13.316,2.655)[i],.398,(1.11,.942)[i],at,db+15,460,7520,.001,.105)
    cut(m,bonfire,(28.791,21.82)[i],.344,1.03,at+.007,db+5,338,6890,.001,.147)
    for dt in [.003,.037,.104,.179,.263,.293,.357]:
        t=np.arange(round(.032*sr))/sr
        x=band(g.normal(size=len(t)),1194,g.uniform(4150,7520))
        put(m,x/x.std()*.38*np.exp(-t/.004),at+dt,db-8-dt*14,.0003,.012)

def brush(m,g,i):
    sparks(m,g,i,0,-3)
    cut(m,embers,(1.533,14.761)[i],.166,.79,.181,9,669,7390,.003,.059)
    breath(m,g,.001,.297,-10,352,2710,.014)
    breath(m,g,.024,.283,-15,1852,6630,.026)

def gust(m,g,i):
    breath(m,g,0,.551,-7,141,1360,.068)
    breath(m,g,.017,.413,-14,886,4880,.063)
    sparks(m,g,i,.127,-4.5)
    cut(m,embers,(1.516,14.749)[i],.257,1.12,.282,10,340,6180,.006,.129)

def out(m,g,i):
    sparks(m,g,i,.002,-10)
    breath(m,g,0,.375,-10,130,910,.021)
    t=np.arange(round(.433*sr))/sr
    steam=band(g.normal(size=len(t)),(1870,1590)[i],7240)
    put(m,steam/steam.std()*.046*np.exp(-t*2.72),.097,0,.061,.196)
    cut(m,bonfire,(30.023,29.518)[i],.342,.797,.076,5,311,4410,.025,.133,-.194)

def settle(m,g,i):
    cut(m,step,(.279,1.366,2.763)[i],.263,1.132,0,-5,114,4860)
    cut(m,snow,.001,.17,(1.01,1.172,1.09)[i],.013,-10,530,6410)

def hideDrop(m,g,i):
    settle(m,g,i)
    cut(m,flag,(1.616,4.919,3.679)[i],.323,.97,.006,-5,88,3160)
    leather(m,i,.047,-5,1.165)

def woodDrop(m,g,i):
    settle(m,g,i)
    bark(m,(0,2,3)[i],.002,-10,.731)
    knock(m,.008,(172,207,158)[i],-11)
    cut(m,step,(2.762,3.908,1.357)[i],.216,1.22,.074,-12,97,2440)

def boneDrop(m,g,i):
    settle(m,g,i)
    antler(m,i,.004,-10)
    cut(m,step,(1.361,.261,3.902)[i],.254,1.28,.048,-10,114,3450)

# Preserve the exact order of impactTakes() in effects.js.
score=[(hideStop,2,315),(woodStop,2,265),(boneStop,2,255),(tear,3,485),(peel,3,555),
       (hit,3,575),(collapse,3,615),(billow,2,525),(brush,2,415),(gust,2,595),
       (out,2,565),(hideDrop,3,355),(woodDrop,3,335),(boneDrop,3,325)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(170031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'ice-camp.pcm')
