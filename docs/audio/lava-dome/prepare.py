"""Lava dome. Dry toes, thin hot plates and a pressurised molten core."""
from pathlib import Path
import sys
import numpy as np
import soundfile as sf
from scipy import signal
sys.path.insert(0,str(Path.home()/'.codex/skills/procedural-audio/scripts'))
import audio_kit as ak

base=Path(__file__).resolve().parent
sr=ak.SR
assert sr==48000

def source(folder,number):
    x,rate=sf.read(next((base.parent/folder).glob(f'fs_{number}_*')),always_2d=True)
    return signal.resample_poly(x.mean(1),sr,rate)

stone=source('rock/raw',268055)
chips=source('rock/raw',567251)
smash=source('rock/raw',512243)
plates=source('ancient/source',554367)
lava=source('contacts/source',474852)
fire=source('contacts/source',17786)

def band(x,lo,hi):
    return signal.sosfilt(signal.butter(2,[lo,hi],'bandpass',fs=sr,output='sos'),x)

def put(m,x,at,db,rise=.0005,tail=.022):
    ak.place(m,ak.fade(np.stack([x,x]),rise,tail),at,db)

def cut(m,src,start,seconds,rate,at,db,lo=88,hi=6800):
    pos=start*sr+rate*np.arange(round(sr*seconds))
    a=band(np.interp(pos,np.arange(len(src)),src),lo,hi)
    put(m,a,at,db,tail=seconds*.32)

def vent(m,rng,at,length,db,lo,hi,crest):
    t=np.arange(round(length*sr))/sr
    env=np.minimum(t/crest,1)*np.exp(-4.1*np.maximum(0,t-crest)/length)
    grains=1+3*band(rng.normal(size=len(t)),23,103)
    put(m,band(rng.normal(size=len(t)),lo,hi)*grains*env,at,db)

def punch(m,rng,at,hz,length,db):
    t=np.arange(round(sr*length))/sr
    phase=2*np.pi*hz*(t+.018*(1-np.exp(-t/.026)))
    thump=.59*np.sin(phase)+.21*np.sin(phase*2.4)*np.exp(-t/.046)
    thump+=band(rng.normal(size=len(t)),95,1190)
    put(m,thump*np.exp(-4.9*t/length),at,db,.0014)

def molten(m,rng,i,at,level):
    # Short, irregular gas pockets opening through a sticky liquid surface.
    cut(m,lava,[.174,3.362,8.43][i],.454,1.25,at,level+2,98,2680)
    cut(m,fire,[5.86,6.42,7.13][i],.384,1.17,at+.012,level-11,830,5280)
    for t in [.012,.064,.122,.177,.28,.341]:
        f=rng.uniform(129,355)
        s=np.arange(int(.066*sr))/sr
        p=f*2*np.pi*(s+5.8*s*s)
        a=np.sin(p)*np.exp(-s/.013)*np.minimum(s/.0016,1)
        put(m,a,at+t*rng.uniform(.88,1.12),level-15-15*t)

def take(role,i,ms):
    rng=np.random.default_rng(3087+ms*13+i)
    m=ak.timeline(ms/1000)
    r=[1,.924,1.074][i]
    tap=[.239,1.624,4.213][i]
    fracture=[.365,2.655,4.18][i]
    tile=[.017,1.615,3.005][i]
    if role=='stop':
        cut(m,stone,tap,.127,.82*r,0,-2)
        punch(m,rng,.001,146*r,.151,-7)
        cut(m,fire,[6.19,7.27][i],.119,1.06,.029,-10,1100)
    elif role=='lobe':
        punch(m,rng,0,176*r,.16,-8)
        cut(m,stone,tap,.14,1.17*r,0,-3)
        cut(m,chips,[.112,1.533][i],.19,1.33*r,.014,-4,210,5770)
    elif role=='shell':
        cut(m,plates,tile,.14,.69*r,0,-5,350,4170)
        punch(m,rng,.001,218*r,.14,-9)
        cut(m,smash,fracture,.19,1.16*r,.01,-6,144,5480)
        vent(m,rng,.026,.323,-12,1300,6510,.056)
        cut(m,fire,[5.33,6.912,7.211][i],.263,1.36,.066,-7,680,6910)
    elif role=='core':
        punch(m,rng,.003,73*r,.408,-5)
        cut(m,smash,fracture,.31,.87*r,0,-3)
        vent(m,rng,.016,.36,-8,182,1800,.045)
        molten(m,rng,i,.079,1)
        cut(m,chips,[1.217,.726,2.015][i],.205,.95,.107,-8)
    elif role=='roll':
        vent(m,rng,0,.177,-9,490,2650,.039)
        cut(m,stone,tap,.126,.93,.036,-4)
        cut(m,chips,[2.152,.325][i],.21,1.28*r,.051,-4,144,4700)
    elif role=='peel':
        vent(m,rng,0,.341,-9,510,3810,.057)
        for j,t in enumerate(([.039,.077,.135],[.058,.082,.162],[.033,.098,.144])[i]):
            cut(m,plates,[.017,1.621,3.006][(j+i)%3],.105,(.7-.081*j)*r,t,-5-2*j,251,4150)
            punch(m,rng,t,187*r-j*19,.09,-11-j)
        cut(m,fire,[6.188,7.756,5.378][i],.312,1.34,.069,-7,485,5800)
        cut(m,chips,[.513,2.142,.747][i],.208,1.27*r,.101,-9)
    elif role=='burst':
        front=[.078,.092,.074][i]
        vent(m,rng,0,.338,-7,230,2760,front)
        punch(m,rng,front,62*r,.394,-5)
        cut(m,smash,fracture,.39,.74*r,front,-4)
        cut(m,chips,[.114,.704,1.802][i],.29,.83,front+.047,-7)
        vent(m,rng,front+.042,.405,-11,650,4850,.052)
        molten(m,rng,i,front+.074,2)
    elif role=='drop':
        punch(m,rng,0,161*r,.143,-12)
        cut(m,chips,[.402,1.255,.738][i],.178,1.14*r,.001,-7,150,3760)
        cut(m,stone,tap,.116,.86*r,.008,-8)
        cut(m,fire,[5.32,6.873,7.34][i],.149,1.18,.067,-11,1090,5610)
    elif role=='lid':
        punch(m,rng,0,85*r,.224,-8)
        cut(m,stone,[2.966,4.214][i],.147,.69*r,0,-5)
        cut(m,chips,[2.242,.316][i],.21,[.85,.93][i],.016,-9)
        cut(m,lava,[3.523,.317][i],.222,1.29,.043,0)
        vent(m,rng,.032,.295,-14,1150,4800,.027)
    else:
        raise ValueError(role)
    a=.69*np.tanh(band(m[0],51,8260)/.69)
    x=signal.resample_poly(ak.fade(np.stack([a,a]),.00046,.036)[0],5,12)
    x[0]=x[-1]=0
    assert len(x)==ms*20 and np.max(abs(x))<.8
    print(role,i,'peak/rms dB',np.round(20*np.log10([np.max(abs(x)),np.mean(x*x)**.5]),2))
    return np.rint(x*32767).astype('<i2')

if __name__=='__main__':
    layout=[('stop',2,180),('lobe',2,230),('shell',3,370),('core',3,600),('roll',2,300),
            ('peel',3,430),('burst',3,680),('drop',3,250),('lid',2,350)]
    np.concatenate([take(k,i,ms) for k,n,ms in layout for i in range(n)]).tofile(base.parents[2]/'src/lava-dome.pcm')
