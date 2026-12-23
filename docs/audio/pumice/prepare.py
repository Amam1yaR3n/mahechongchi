"""Floating pumice. Render wet, porous contacts and two distinct water entries."""
from pathlib import Path
import sys
import numpy as np
from scipy import signal
import soundfile as sf
sys.path.insert(0,str(Path.home()/'.codex/skills/procedural-audio/scripts'))
import audio_kit as ak

base=Path(__file__).resolve().parent
sr=ak.SR
assert sr==48000

def source(folder,number):
    x,fs=sf.read(next((base.parent/folder).glob(f'fs_{number}_*')),always_2d=True)
    return signal.resample_poly(x.mean(1),sr,fs)

stone=source('rock/raw',350750)
chip=source('rock/raw',567249)
split=source('rock/raw',109360)
wash=source('ships/source',161717)
wet=source('ships/source',479071)
plop=source('turbine/source',378262)
splash=source('turbine/source',469608)

def band(x,lo,hi):
    return signal.sosfilt(signal.butter(2,[lo,hi],'bandpass',fs=sr,output='sos'),x)

def put(m,x,at,db,rise=.0005,tail=.022):
    ak.place(m,ak.fade(np.stack([x,x]),rise,tail),at,db)

def cut(m,src,start,duration,rate,at,db,lo=122,hi=7100):
    p=start*sr+rate*np.arange(round(duration*sr))
    a=np.interp(p,np.arange(len(src)),src)
    put(m,band(a,lo,hi),at,db,tail=duration*.36)

# A hollow impact with a short granular surface, not the long body of basalt.
def pore(m,rng,at,hz,db,life):
    t=np.arange(round(sr*life*4))/sr
    a=.48*np.sin(2*np.pi*hz*(t+.004*(1-np.exp(-t/.006))))
    a+=.28*np.sin(2*np.pi*hz*2.57*t)*np.exp(-t/.014)
    a+=band(rng.normal(size=len(t)),520,4330)*np.exp(-t/.007)
    put(m,a*np.exp(-t/life),at,db,.0009)

def spray(m,rng,at,seconds,db,lo,hi):
    u=np.arange(round(sr*seconds))/(sr*seconds)
    a=band(rng.normal(size=len(u)),lo,hi)
    tufts=(.78+4*band(rng.normal(size=len(u)),26,124))
    put(m,a*tufts*np.minimum(1,u/.17)*np.exp(-3.8*np.maximum(0,u-.17)),at,db)

# A few pinched air pockets at the back of a slip or re-entry.
def pearls(m,rng,at,hz,db):
    for i,dt in enumerate([0,.018,.051,.082]):
        f=hz*rng.uniform(.74,1.24)
        t=np.arange(round(.06*sr))/sr
        x=np.sin(2*np.pi*f*(t+6*t*t))*np.exp(-t/.014)
        put(m,x,at+dt*rng.uniform(.88,1.1),db-i*1.9,.0015)

def render(role,i,ms):
    m=ak.timeline(ms*.001)
    rng=np.random.default_rng(66004+i+31*ms)
    r=(1,.93,1.08)[i]
    click=(.466,.634,.909)[i]
    if role=='push':
        pore(m,rng,0,255*r,-10,.016)
        cut(m,wet,(.266,.498)[i],.184,1.05*r,.008,[-4,1][i])
        cut(m,wash,(3.626,4.052)[i],.214,1.16,.004,[-11,-9][i],305,3110)
        spray(m,rng,.014,.193,-13,790,4280)
        pearls(m,rng,.061,456*r,-25)
    elif role=='small':
        cut(m,stone,click,.093,1.19*r,0,-3)
        pore(m,rng,.002,363*r,-7,.022)
        cut(m,wet,(.265,.087,1.015)[i],.202,1.34,.018,-2)
        spray(m,rng,.015,.209,-10,1150,6580)
        cut(m,plop,1.138,.159,1.52*r,.039,1)
    elif role=='slab':
        pore(m,rng,.008,141*r,-6,.049)
        cut(m,split,0,.238,1.43*r,.009,-2)
        cut(m,chip,(.022,.624,1.141)[i],.232,1.23*r,.023,-6)
        cut(m,splash,.014,.36,1.03*r,.064,-9,191,4750)
        cut(m,wash,(3.632,4.663,1.183)[i],.294,1.21,.107,-9)
        spray(m,rng,.067,.328,-13,840,5360)
        cut(m,wet,.27,.287,1.11*r,.139,-3,357,6180)
        pearls(m,rng,.202,355,-20)
    elif role=='drift':
        spray(m,rng,0,.236,-8,615,4910)
        cut(m,wash,(3.641,4.591,5.04)[i],.285,1.22*r,.013,(-9,-7,-6)[i])
        for j,t in enumerate(((.038,.074,.141),(.032,.099,.132),(.045,.061,.154))[i]):
            pore(m,rng,t,rng.uniform(228,515),-8-j*2,.017)
            cut(m,wet,(.273,.094,.277)[j],.112,1.38*r,t,-4-j)
        cut(m,plop,1.145,.184,1.28*r,.09,1)
    elif role=='fan':
        front=(.075,.086,.061)[i]
        spray(m,rng,0,.304,-8,282,3190)
        pore(m,rng,front,142*r,-6,.047)
        cut(m,split,0,.265,1.23*r,front,-3)
        cut(m,chip,(.246,1.265,.012)[i],.223,1.15*r,front+.019,-6)
        cut(m,splash,.012,.381,.93*r,front+.024,-6,137,5290)
        cut(m,wash,(4.024,5.006,3.57)[i],.27,1.02*r,front+.073,-9)
        spray(m,rng,front+.052,.327,-12,1200,5850)
        pearls(m,rng,.26,290,-19)
    elif role=='skip':
        cut(m,wet,(.091,.279,.093)[i],.16,1.38*r,0,-2,440,7890)
        cut(m,plop,1.144,.18,1.44*r,.005,3,176,5100)
        spray(m,rng,.002,.161,-11,1320,7530)
        cut(m,splash,(.313,.468,.662)[i],.128,1.21,.054,-10,900,6640)
        pearls(m,rng,.023,498*r,-24)
    elif role=='sink':
        cut(m,plop,1.144,.224,.84*r,0,3,123,3200)
        cut(m,wash,(4.041,3.654,5.929)[i],.211,1.12*r,.01,-12,190,2280)
        cut(m,wet,(.27,.42,.282)[i],.169,.88*r,.038,-5,400,4650)
        pearls(m,rng,.047,315*r,-21)
        spray(m,rng,.011,.177,-14,540,3460)
    else:
        raise ValueError(role)
    out=.69*np.tanh(band(m[0],79,8350)/.69)
    x=signal.resample_poly(ak.fade(np.stack([out,out]),.0004,.031)[0],5,12)
    x[0]=x[-1]=0
    assert len(x)==ms*20 and np.max(abs(x))<.8
    print(role,i,np.round(20*np.log10([np.max(abs(x)),np.mean(x*x)**.5]),2))
    return np.rint(x*32767).astype('<i2')

if __name__=='__main__':
    order=[('push',2,240),('small',3,260),('slab',3,450),('drift',3,340),
           ('fan',3,530),('skip',3,210),('sink',3,260)]
    np.concatenate([render(k,i,ms) for k,n,ms in order for i in range(n)]).tofile(base.parents[2]/'src/pumice.pcm')
