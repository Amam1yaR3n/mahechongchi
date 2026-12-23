"""Thin, load-bearing lava crust. One instrument for shoes, cracks and falling plates."""
from pathlib import Path
import sys
import numpy as np
import soundfile as sf
from scipy import signal
sys.path.insert(0,str(Path.home()/'.codex/skills/procedural-audio/scripts'))
import audio_kit as ak

base=Path(__file__).resolve().parent
src=base.parents[2]/'src'
sr=ak.SR
assert sr==48000

def read(folder,key):
    a,fs=sf.read(next((base.parent/folder).glob(f'fs_{key}_*')),always_2d=True)
    return signal.resample_poly(a.mean(1),sr,fs)

boots=signal.resample_poly(np.fromfile(src/'basalt-steps.pcm','<i2').reshape(8,-1)/32768,2,1,axis=1)
block=read('rock/raw',268055)
grit=read('rock/raw',567249)
smash=read('rock/raw',512243)
split=read('glacier/source',268862)
snap=read('glacier/source',342546)
fire=read('contacts/source',17786)
layout=[('step',8,175),('piece',3,300),('whole',3,520),('peel',3,390),
        ('burst',3,600),('corner',3,250),('centre',2,320)]

def band(a,lo,hi):
    return signal.sosfilt(signal.butter(2,(lo,hi),'bandpass',fs=sr,output='sos'),a)

def put(m,x,at,db,attack=.0005,tail=.018):
    ak.place(m,ak.fade(np.stack([x,x]),attack,tail),at,db)

def cut(m,x,pos,length,rate,at,db,lo=92,hi=6730):
    t=np.arange(round(length*sr))*rate+pos*sr
    # Narrow the interpolation window for the long source recordings.
    first=int(t[0])
    clip=x[first:int(t[-1])+2]
    put(m,band(np.interp(t-first,np.arange(len(clip)),clip),lo,hi),at,db,tail=.38*length)

def plate(m,rng,f,at,db,decay):
    t=np.arange(round(4.5*decay*sr))/sr
    body=np.zeros(len(t))
    for partial,weight,speed in [(1,.74,1),(1.62,.42,1.3),(2.77,.31,1.14),(4.03,.21,1.47),(6.79,.16,1.86)]:
        angle=2*np.pi*partial*f*rng.uniform(.975,1.024)*(t+.0028*(1-np.exp(-t/.0036)))
        body+=weight*np.sin(angle)*np.exp(-t*speed/decay)
    body+=band(rng.standard_normal(len(t)),190,4900)*np.exp(-t/.0047)
    put(m,body,at,db,.0009)

def dust(m,rng,at,db,seconds,peak,lo,hi):
    t=np.arange(round(seconds*sr))/sr
    env=np.minimum(t/peak,1)*np.exp(-4.1*np.maximum(t-peak,0)/seconds)
    hiss=band(rng.standard_normal(len(t)),lo,hi)
    put(m,hiss*env*(.9+.1*np.sin(156*t)),at,db)

def sole(m,rng,i):
    # Retain the game's heel and toe, add a short flex without a fracture.
    put(m,boots[i],0,-2.5)
    plate(m,rng,(223,195,202,214,196,213,228,188)[i],.004,-18,.037)
    cut(m,block,(4.207,10.135,12.854,8.382,6.876,15.981,1.618,17.562)[i],
        .114,1.16,.003,-15,145,4130)
    dust(m,rng,.026,-25,.102,.004,1700,6100)
    cut(m,grit,(.125,.38,1.38,1.1,2.12,.786,.592,.951)[i],.094,1.39,.034,-13,1530,5800)

def crack(m,rng,i,r,at,db):
    # A seam snaps near the foot. The broader scrape is the hot underside.
    cut(m,snap,(4.081,1.356,2.566)[i],.109,.71*r,at,db,510,6800)
    cut(m,split,(10.242,19.307,24.661)[i],.168,.72*r,at+.018,db-5,385,6500)
    plate(m,rng,166*r,at+.001,db-9,.051)
    cut(m,block,(4.205,12.857,10.137)[i],.145,.89*r,at,db-5,84,3770)
    dust(m,rng,at+.009,db-16,.187,.014,890,5560)
    cut(m,fire,(6.136,10.672,13.963)[i],.21,1.12*r,at+.041,db-4,1040,7000)
    cut(m,grit,(.245,.631,1.146)[i],.164,1.27*r,at+.079,db-6,286,4900)

def open_plate(m,rng,i,r,at):
    # A fracture travels across the seven faces, one gesture in the mixer.
    cut(m,smash,(.344,2.636,4.198)[i],.407,.76*r,at,-4,51,4380)
    plate(m,rng,81*r,at+.014,-8,.077)
    crack(m,rng,i,r,at,-2)
    for j,delay in enumerate((.018,.041,.062,.079,.103,.124,.147)):
        delay*=rng.uniform(.92,1.08)
        cut(m,split,(9.305,10.251,12.592,19.316,24.678,26.068,13.026)[j],
            .091,r*rng.uniform(.68,1.28),at+delay,-5.8-.46*j,682,6650)
        if j in (2,5):
            plate(m,rng,rng.uniform(117,196),at+delay,-13,.058)
    cut(m,grit,(.843,1.561,.163)[i],.306,.83*r,at+.113,-6,119,4500)
    dust(m,rng,at+.04,-11,.37,.075,130,1630)
    dust(m,rng,at+.133,-18,.291,.044,1550,6510)
    cut(m,fire,(9.084,13.207,11.669)[i],.314,.9*r,at+.108,-4,731,6690)
    cut(m,snap,(4.837,4.543,1.928)[i],.098,.8*r,at+.218,-5.2,850,5700)

def strike(m,rng,i,r,large):
    # The corner strikes first. The thud and crumbled edge follow it.
    cut(m,block,(8.384,15.984,6.875)[i],.154,.86*r,0,-5,110,5360)
    plate(m,rng,(106 if large else 155)*r,.002,-10 if large else -12,.052 if large else .037)
    cut(m,grit,(1.817,.863,.606)[i],.211,.92*r,.018,-4,153,5160)
    cut(m,snap,(.563,1.927,4.541)[i],.086,1.12*r,.004,-6,663,6700)
    if large:
        cut(m,smash,(.362,2.647)[i],.212,.87*r,.042,-7,78,1800)
        dust(m,rng,.036,-15,.218,.009,530,4300)
    else:
        dust(m,rng,.018,-17,.161,.005,1073,5720)

def render(k,i,ms):
    rng=np.random.default_rng(9019+i+ms*37)
    m=ak.timeline(ms/1000)
    r=(1,.926,1.068)[i%3]
    if k=='step':
        sole(m,rng,i)
    elif k=='piece':
        crack(m,rng,i,r,0,(-1.2,.7,0)[i])
    elif k=='whole':
        open_plate(m,rng,i,r,0)
    elif k=='peel':
        dust(m,rng,0,-6,.32,.041,151,2480)
        dust(m,rng,.003,-13,.25,.022,2110,6320)
        crack(m,rng,i,r,.051*r,(-3,-1.2,-1.5)[i])
        cut(m,split,(13.012,26.062,9.297)[i],.17,.69*r,.128,-6,460,4240)
        plate(m,rng,131*r,.134,-13,.046)
    elif k=='burst':
        dust(m,rng,0,-6,.383,.071,98,2090)
        dust(m,rng,.011,-14,.323,.041,1560,6150)
        open_plate(m,rng,i,r,.078*r)
    elif k in ('corner','centre'):
        strike(m,rng,i,r,k=='centre')
    else:
        raise ValueError(k)
    x=.674*np.tanh(band(m[0],47,8550)/.674)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00032,.028)[0],5,12)
    x[0]=x[-1]=0
    print(k,i,'peak/rms dB',np.round(20*np.log10([abs(x).max(),x.std()]),2))
    assert len(x)==ms*20 and abs(x).max()<.70
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(k,i,ms) for k,n,ms in layout for i in range(n)]).tofile(src/'lava-plate.pcm')
