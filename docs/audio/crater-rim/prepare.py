"""Crater rim. Separate the first breach, the travelling cracks and the landings."""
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
layout=[('stop',2,295),('breach',3,475),('rupture',3,695),('lift',3,425),
        ('shear',3,555),('burst',3,720),('split',3,235),('toe',3,310),('wall',3,420)]

def read(key):
    x,fs=sf.read(next((base.parent/'rock/raw').glob(f'fs_{key}_*')),always_2d=True)
    return signal.resample_poly(x.mean(1),sr,fs)

knock,block,fall,crack,dirt,scree=map(read,[350750,268055,381645,512243,109360,567251])

def band(x,lo,hi):
    return signal.sosfilt(signal.butter(2,(lo,hi),'bandpass',fs=sr,output='sos'),x)

def layer(m,x,at,db,rise=.0006):
    x=x/max(.0001,np.max(np.abs(x)))
    ak.place(m,ak.fade(np.stack([x,x]),rise,min(.08,.36*len(x)/sr)),at,db)

def rock(m,a,pos,length,rate,at,db,lo=83,hi=5750):
    t=pos*sr+np.arange(round(length*sr))*rate
    first=int(t[0])
    x=a[first:int(t[-1])+2]
    layer(m,band(np.interp(t-first,np.arange(len(x)),x),lo,hi),at,db)

def shove(m,g,at,db,hz,decay):
    # Brief pitched knock, followed by the broad subsoil response.
    t=np.arange(round(4*decay*sr))/sr
    phase=2*np.pi*hz*(t+.018*(1-np.exp(-t/.021)))
    x=.58*np.sin(phase)*np.exp(-2*t/decay)+.19*np.sin(phase*2.24)*np.exp(-4*t/decay)
    n=band(g.normal(size=len(t)),49,202)
    layer(m,(x+.17*n/n.std())*np.exp(-t/decay),at,db,.002)

def gust(m,g,at,db,span,rise,lo,hi):
    t=np.arange(round(span*sr))/sr
    env=np.minimum(1,t/rise)**1.4*np.exp(-5*np.maximum(0,t-rise)/span)
    x=band(g.normal(size=len(t)),lo,hi)
    layer(m,x*env,at,db)

def fracture(m,g,i,r,at,wide):
    rock(m,crack,(.371,2.642,4.193)[i],.24,.76*r,at,-5,115,6300)
    shove(m,g,at+.009,-6 if wide else -8,(63 if wide else 86)*r,.145 if wide else .086)
    rock(m,dirt,(.028,.379,.647)[i],.358,1.16*r,at+.042,-11,182,4110)
    if wide:
        gust(m,g,at+.035,-11,.56,.083,55,316)
        rock(m,fall,(20.394,28.339,29.091)[i],.439,.72*r,at+.069,-13,129,1910)
        rock(m,scree,(1.76,2.48,.663)[i],.308,.82*r,at+.148,-12,540,6510)
    else:
        rock(m,knock,.889,.18,.62*r,at+.089,-12)

def render(k,i,ms):
    g=np.random.default_rng(12048+ms*9+i)
    m=ak.timeline(ms/1000)
    r=(1,.937,1.066)[i]
    if k=='stop':
        rock(m,knock,(.422,.88)[i],.195,.78*r,0,-5)
        rock(m,block,(12.84,6.862)[i],.136,.86*r,.005,-8)
        shove(m,g,.005,-7,112*r,.073)
    elif k=='breach':
        fracture(m,g,i,r,0,False)
    elif k=='rupture':
        fracture(m,g,i,r,0,True)
    elif k=='lift':
        gust(m,g,0,-8,.25,.03,271,3130)
        rock(m,fall,(.696,20.472,29.556)[i],.285,1.21*r,.009,-6,138)
        rock(m,dirt,.66,.242,1.36*r,.08,-11)
        shove(m,g,.044,-9,97*r,.078)
        # Let the rasp outlast the foot pulse without delaying the initial contact.
        rock(m,scree,(.285,1.468,2.08)[i],.238,1.35*r,.135,-7,955,6820)
        rock(m,block,(6.859,15.97,4.19)[i],.126,1.41*r,.215,-11,510,7250)
    elif k=='shear':
        gust(m,g,0,-7,.337,.042,136,1520)
        rock(m,scree,(.251,1.458,2.09)[i],.424,.62*r,.031,-6,98,3750)
        rock(m,block,(4.187,12.834,15.964)[i],.17,.54*r,.096,-12)
        shove(m,g,.064,-7,78*r,.124)
    elif k=='burst':
        gust(m,g,0,-7,.395,.071,110,2500)
        gust(m,g,.014,-12,.276,.038,991,6100)
        fracture(m,g,i,.87*r,.058,True)
    elif k=='split':
        # One short fissure per delayed release. Timing comes from the wall geometry.
        rock(m,block,(10.13,4.19,17.547)[i],.139,.72*r,0,-9)
        rock(m,dirt,(.036,.403,.986)[i],.186,1.45*r,.011,-6,306,7200)
        rock(m,scree,(1.09,.63,2.07)[i],.129,1.17*r,.044,-11,691,6500)
    elif k=='toe':
        rock(m,fall,(.724,20.489,28.431)[i],.239,1.27*r,0,-9,231)
        rock(m,scree,(.65,1.735,2.48)[i],.209,1.31*r,.035,-8,513)
        shove(m,g,.006,-14,141*r,.054)
    elif k=='wall':
        rock(m,crack,(6.646,4.17,2.63)[i],.229,.65*r,0,-10,56,1340)
        shove(m,g,.022,-10,67*r,.098)
        rock(m,block,(6.858,10.13,4.19)[i],.153,.64*r,.012,-13)
        rock(m,scree,(.2,.96,2.068)[i],.291,.99*r,.076,-10,395)
    else:
        raise ValueError(k)
    # Weak reflections from different depths on the opposite bank.
    x=m[0].copy()
    y=band(x,188,2440)
    for delay,level in [(.046,.16),(.087,-.093),(.123,.054)]:
        n=round(sr*delay/r)
        x[n:]+=y[:-n]*level
    x=.65*np.tanh(band(x,44,7810)/.65)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00042,.039)[0],5,12)
    x[0]=x[-1]=0
    assert len(x)==ms*20 and abs(x).max()<.71
    print(k,i,'peak/rms dB',np.round(20*np.log10([abs(x).max(),x.std()]),2))
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(k,i,ms) for k,n,ms in layout for i in range(n)]).tofile(base.parents[2]/'src/crater-rim.pcm')
