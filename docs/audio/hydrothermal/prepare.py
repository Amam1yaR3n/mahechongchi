"""Hydrothermal vents. Render with the sound skill's Python environment."""
from pathlib import Path
import sys
import numpy as np
from scipy import signal
import soundfile as sf
sys.path.insert(0,str(Path.home()/'.codex/skills/procedural-audio/scripts'))
import audio_kit as ak

folder=Path(__file__).resolve().parent
sr=ak.SR
assert sr==48000

def load(path,number):
    audio,rate=sf.read(next((folder.parent/path).glob(f'fs_{number}_*.mp3')),always_2d=True)
    return signal.resample_poly(audio.mean(1),sr,rate)

stone=load('rock/raw',268055)
rock=load('rock/raw',512243)
water=load('ships/source',479071)
slap=load('ships/source',521950)
bubble=load('giants/source',539823)
hits=[.239,1.624,2.967,4.213]
cracks=[.365,2.655,4.18]

def filt(x,lo,hi):
    return signal.sosfilt(signal.butter(2,[lo,hi],btype='band',fs=sr,output='sos'),x)

def put(out,x,at,db,attack=.0006,release=.025):
    a=ak.fade(np.stack([x,x]),attack,release)
    ak.place(out,a,at,db)

def take(out,x,start,length,rate,at,db,lo=96,hi=6900):
    pos=start*sr+rate*np.arange(round(sr*length))
    a=np.interp(pos,np.arange(len(x)),x)
    if x is bubble:
        db-=9
        a=filt(a,120,780)
    put(out,filt(a,lo,hi),at,db,release=length*.32)

# Short, uneven trapped-air resonances. The submerged base sounds deeper
# than the porous rim. The bore drops in pitch as it opens.
def bore(out,rng,hz,length,at,db):
    t=np.arange(round(length*sr))/sr
    phase=2*np.pi*hz*(t+.012*(1-np.exp(-t/.044)))
    body=np.sin(phase)+.52*np.sin(2.71*phase)*np.exp(-t/.043)
    a=body*.56+filt(rng.standard_normal(len(t)),hz,5*hz)
    put(out,a*np.exp(-4.4*t/length),at,db,.002)

def steam(out,rng,at,length,db,lo,hi,crest=.18):
    t=np.arange(round(length*sr))/sr
    u=t/length
    env=(np.minimum(u/crest,1)**1.5)*np.exp(-4.3*np.maximum(0,u-crest))
    x=filt(rng.standard_normal(len(t)),lo,hi)
    ripples=filt(rng.standard_normal(len(t)),19,91)
    put(out,x*env*(.9+3*ripples),at,db,release=.036)

def render(kind,i,ms):
    out=ak.timeline(ms*.001)
    rng=np.random.default_rng(3851+ms*27+i)
    scale=(1,.91,1.08)[i]
    if kind=='stop':
        take(out,stone,hits[i],.125,.91*scale,0,-2)
        bore(out,rng,197*scale,.166,.002,-7)
        take(out,bubble,[1.32,2.58][i],.138,.67,.049,-7)
    elif kind=='spray':
        steam(out,rng,0,.245,-12,950,6700,.27)
        steam(out,rng,.017,.185,-7,230,1950,.33)
        take(out,water,[.247,.095][i],.236,1.24*scale,.006,1)
        take(out,slap,.063,.214,1.08,.019,-1,170,3750)
    elif kind=='lip':
        take(out,stone,hits[i+1],.139,1.2*scale,0,-3)
        take(out,rock,cracks[i],.214,1.48*scale,.008,-6,370)
        bore(out,rng,312*scale,.123,.005,-8)
        steam(out,rng,.033,.29,-11,1200,6600)
        take(out,bubble,[1.51,2.18,3.052][i],.215,1.05,.095,-1)
    elif kind=='side':
        bore(out,rng,163*scale,.232,0,-6)
        take(out,rock,cracks[1-i],.29,1.27*scale,.001,-4)
        take(out,slap,.035,.293,.89*scale,.048,0)
        steam(out,rng,.028,.33,-11,620,4280)
        take(out,bubble,[1.76,2.44][i],.205,.8,.137,0)
    elif kind=='base':
        bore(out,rng,98*scale,.326,0,-6)
        take(out,rock,cracks[i],.409,.83*scale,.002,-3,90)
        take(out,stone,hits[2-i],.147,.74,.053,-5)
        steam(out,rng,.042,.376,-10,380,2770)
        take(out,slap,.052,.44,.82*scale,.07,1)
        take(out,bubble,[1.54,2.36,3.021][i],.316,.56,.122,1)
    elif kind=='vent':
        steam(out,rng,0,.372,-9,1060,6470,.104)
        for j,at in enumerate(([.036,.103],[.046,.131])[i]):
            take(out,stone,hits[i+j],.144,1.21-j*.27,at,-4-j*3)
            bore(out,rng,(274-j*62)*scale,.129,at,-10-j)
        take(out,water,.087,.307,1.19,.073,1)
        take(out,bubble,[1.27,3.02][i],.264,.86*scale,.077,0)
    elif kind=='burst':
        crest=[.092,.073,.108][i]
        steam(out,rng,0,.328,-10,490,4860,crest/.328)
        bore(out,rng,82*scale,.364,crest,-6)
        take(out,rock,cracks[2-i],.425,.79*scale,crest,-4,76)
        take(out,water,.27,.363,.78*scale,crest+.029,0)
        steam(out,rng,crest+.045,.416,-10,180,1770,.22)
        take(out,bubble,[1.244,2.355,1.761][i],.365,.59*scale,.153,1)
    elif kind=='drop':
        take(out,water,[.275,.09][i],.342,[1.03,1.26][i],0,1)
        take(out,slap,[.041,.319][i],.202,.78,.009,-3,100,1950)
        bore(out,rng,125*scale,.159,.008,-10)
        steam(out,rng,.035,.266,-12,850,3450,.121)
        take(out,bubble,[2.45,1.68][i],.237,.64,.085,-4)
    else:
        raise ValueError(kind)
    a=.7*np.tanh(filt(out[0],58,8290)/.7)
    x=signal.resample_poly(ak.fade(np.stack([a,a]),.0006,.037)[0],5,12)
    x[0]=x[-1]=0
    assert len(x)==ms*20 and np.max(abs(x))<.8
    print(kind,i,np.round(20*np.log10([np.max(abs(x)),np.mean(x*x)**.5]),2))
    return np.rint(x*32767).astype('<i2')

if __name__=='__main__':
    layout=[('stop',2,200),('spray',2,270),('lip',3,340),('side',2,390),
            ('base',3,560),('vent',2,420),('burst',3,650),('drop',2,390)]
    np.concatenate([render(k,i,ms) for k,n,ms in layout for i in range(n)]).tofile(folder.parents[2]/'src/hydrothermal.pcm')
