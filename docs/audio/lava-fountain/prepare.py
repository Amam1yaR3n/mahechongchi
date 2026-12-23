"""A spatter vent in a basalt fissure. Render the fountain alone."""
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

def read(folder,key):
    x,rate=sf.read(next((base.parent/folder).glob(f'fs_{key}_*')),always_2d=True)
    return signal.resample_poly(x.mean(1),sr,rate)

lava=read('contacts/source',474852)
fire=read('contacts/source',17786)
air=read('giants/source',539823)
knock=read('rock/raw',350750)
fracture=read('rock/raw',109360)
scree=read('rock/raw',567251)
layout=[('stop',2,210),('pool',3,420),('rim',3,320),('vent',3,610),
        ('bend',3,470),('peel',3,430),('blast',3,690),('bank',3,280),('bead',2,210)]

def band(a,lo,hi):
    return signal.sosfilt(signal.butter(2,(lo,hi),'bandpass',fs=sr,output='sos'),a)

def lay(m,x,at,db,attack=.0006,release=.017):
    ak.place(m,ak.fade(np.stack((x,x)),attack,release),at,db)

def cut(m,src,pos,duration,rate,at,db,lo=80,hi=7200,attack=.0006):
    p=pos*sr+rate*np.arange(round(duration*sr))
    x=band(np.interp(p,np.arange(len(src)),src),lo,hi)
    lay(m,x,at,db,attack,duration*.39)

def rush(m,rng,at,duration,crest,lo,hi,db):
    t=np.arange(round(duration*sr))/sr
    noise=band(rng.standard_normal(len(t)),lo,hi)
    env=np.minimum(t/crest,1)*np.exp(-4*np.maximum(t-crest,0)/duration)
    ripple=.92+.14*np.sin(119*t)+.09*np.sin(221*t+.3)
    lay(m,noise*env*ripple,at,db)

def glob(m,rng,at,f,db):
    # A hot bubble pinches off and breaks into a brief spray.
    t=np.arange(round(.105*sr))/sr
    angle=2*np.pi*f*(1.6*t-.009*(1-np.exp(-t/.014)))
    body=np.sin(angle)+.34*np.sin(1.83*angle)
    body+=.57*band(rng.standard_normal(len(t)),230,2950)
    lay(m,body*np.exp(-t/.016),at,db,.002)
    rush(m,rng,at+.006,.076,.003,1330,6850,db-2)

def flow(m,rng,i,at,db):
    r=(1,.918,1.071)[i]
    cut(m,lava,(3.524,33.569,8.631)[i],.31,1.19*r,at,db-3,56,1830)
    cut(m,air,(1.62,3.17,2.283)[i],.348,.64*r,at+.008,db+5.9,89,2630,.009)
    cut(m,air,(2.56,1.245,3.853)[i],.238,.72*r,at+.132,db+3.6,133,2320,.021)
    cut(m,fire,(6.12,10.61,13.96)[i],.36,.93*r,at+.012,db-6,760,6890,.018)
    rush(m,rng,at,.358,.023,320,5200,db-17)
    for j,delay in enumerate((0,.019,.067,.123,.215,.295)):
        glob(m,rng,at+delay*rng.uniform(.84,1.12),rng.uniform(132,277)*r,db-11-.74*j)

def thump(m,rng,at,f,db):
    t=np.arange(round(.291*sr))/sr
    low=np.sin(2*np.pi*f*(t+.021*(1-np.exp(-t/.014))))
    body=low+.38*np.sin(2*np.pi*2.34*f*t)+.59*band(rng.standard_normal(len(t)),120,1840)
    lay(m,body*np.exp(-t/.046),at,db,.001)

def lip(m,rng,i,at,db):
    r=(1,.918,1.071)[i]
    cut(m,knock,(.461,.628,.903)[i],.138,.91*r,at,db-2,164,5350)
    cut(m,scree,(.302,.735,1.791)[i],.235,1.17*r,at+.012,db-5,280,6360)
    thump(m,rng,at,137*r,db-11)
    rush(m,rng,at+.014,.268,.019,1650,6830,db-15)
    glob(m,rng,at+.067*r,195*r,db-11)
    glob(m,rng,at+.141*r,244*r,db-15)

def rupture(m,rng,i,at):
    r=(1,.918,1.071)[i]
    cut(m,fracture,0,.465,.82*r,at,-1,67,6580)
    thump(m,rng,at,73*r,-7)
    cut(m,scree,(.063,1.92,2.369)[i],.405,.857*r,at+.013,-3,93,5400)
    rush(m,rng,at+.014,.496,.046,95,1280,-6.4)
    flow(m,rng,i,at+.09,-5.5)
    cut(m,fire,(6.22,11.43,13.72)[i],.38,.68*r,at+.132,-4,510,6300,.03)
    glob(m,rng,at+.293,113*r,-15)
    glob(m,rng,at+.335,174*r,-19)

def render(k,i,ms):
    rng=np.random.default_rng(8602+i*173+ms)
    m=ak.timeline(ms/1000)
    r=(1,.918,1.071)[i]
    if k=='stop':
        cut(m,knock,(.464,.905)[i],.137,.75*r,0,-3)
        thump(m,rng,0,162*r,-9)
        cut(m,fire,(11.64,6.183)[i],.175,.94*r,.01,-5,920,5790)
    elif k=='rim':
        lip(m,rng,i,0,0)
    elif k=='peel':
        rush(m,rng,0,.308,.043,165,2410,-6)
        cut(m,fire,(9.07,10.6,13.16)[i],.348,r,.011,-4,490,5240,.033)
        lip(m,rng,i,.064*r,-2)
        cut(m,scree,(2.101,.96,.082)[i],.193,.933*r,.119,-6,160,4190)
    elif k=='vent':
        rupture(m,rng,i,0)
    elif k=='blast':
        rush(m,rng,0,.373,.077,124,2300,-6)
        rush(m,rng,.003,.364,.057,1400,5750,-13)
        rupture(m,rng,i,.086*r)
    elif k=='bank':
        cut(m,scree,(.113,2.047,1.535)[i],.241,.935*r,.003,-4,114,5320)
        cut(m,knock,(.628,.901,.461)[i],.146,.67*r,0,-4,89,3790)
        thump(m,rng,0,96*r,-12)
        cut(m,fire,(13.2,10.61,11.6)[i],.166,1.28*r,.039,-6,1590,6940)
    elif k=='pool':
        flow(m,rng,i,0,0)
        rush(m,rng,0,.358,.024,112,1240,-10.5)
        glob(m,rng,.102*r,115*r,-11)
    elif k=='bend':
        t=(.058,.044,.068)[i]
        rush(m,rng,0,.38,t,95,1650,-6.7)
        rush(m,rng,.004,.34,.033,1220,4800,-13)
        flow(m,rng,i,t,-1.5)
    elif k=='bead':
        glob(m,rng,0,246*r,-15)
        cut(m,fire,(13.97,6.157)[i],.189,r,0,-10,1150,6350)
        rush(m,rng,.001,.197,.017,2250,7560,-12)
        glob(m,rng,.055*r,427*r,-19)
        rush(m,rng,.049,.139,.013,3190,7120,-16)
    else:
        raise ValueError(k)
    x=.67*np.tanh(band(m[0],48,8440)/.67)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00035,.033)[0],5,12)
    x[0]=x[-1]=0
    print(k,i,'peak/rms dB',np.round(20*np.log10([abs(x).max(),x.std()]),2))
    assert len(x)==ms*20 and abs(x).max()<.72
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(k,i,ms) for k,n,ms in layout for i in range(n)]).tofile(base.parents[2]/'src/lava-fountain.pcm')
