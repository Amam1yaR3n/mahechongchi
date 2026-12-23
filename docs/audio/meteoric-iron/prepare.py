"""One buried nickel-iron mass. Damped metal contacts, release and impact on basalt."""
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

def source(n):
    x,fs=sf.read(next((base.parent/'turbine/source').glob(f'fs_{n}_*')),always_2d=True)
    return signal.resample_poly(x.mean(1),sr,fs)

pipe=source(244983)
crush=source(513694)
flex=source(556714)
scrap=source(587443)
strike=source(614063)

def band(x,lo,hi):
    return signal.sosfilt(signal.butter(2,[lo,hi],btype='bandpass',fs=sr,output='sos'),x)

def put(m,x,at,db,rise=.00036,tail=.023):
    ak.place(m,ak.fade(np.stack([x,x]),rise,tail),at,db)

def cut(m,src,start,length,rate,at,db,lo=75,hi=6700):
    p=start*sr+rate*np.arange(round(length*sr))
    x=band(np.interp(p,np.arange(len(src)),src),lo,hi)
    put(m,x,at,db,tail=length*.36)

def ring(m,rng,at,freq,life,db):
    # Closely spaced modes in a rough, solid block decay at different rates.
    t=np.arange(round(life*4*sr))/sr
    x=np.zeros_like(t)
    for mul,level,damping in [(1,.51,1.5),(2.43,.33,1),(2.49,.19,1.22),(4.96,.25,1.38),
                              (7.74,.14,1.73),(11.18,.079,2.43)]:
        f=freq*mul*rng.uniform(.986,1.017)
        x+=level*np.sin(2*np.pi*f*t)*np.exp(-damping*t/life)
    x+=band(rng.standard_normal(len(t)),440,6490)*np.exp(-t/.0035)
    put(m,x,at,db,.00065)

def weight(m,rng,at,f,db):
    t=np.arange(round(.31*sr))/sr
    u=2*np.pi*f*(t+.028*(1-np.exp(-t/.018)))
    x=.65*np.sin(u)+.27*np.sin(u*1.89)*np.exp(-t/.032)
    x+=band(rng.standard_normal(len(t)),82,1370)
    put(m,x*np.exp(-t/.059),at,db,.0013)

def spray(m,rng,at,length,db,lo,hi,peak):
    t=np.arange(round(sr*length))/sr
    a=band(rng.standard_normal(len(t)),lo,hi)
    env=np.minimum(1,t/peak)*np.exp(-4.6*np.maximum(0,t-peak)/length)
    put(m,a*env,at,db)

def sparks(m,rng,at,db):
    for i,t in enumerate([.009,.015,.036,.059,.087,.146]):
        noise=band(rng.standard_normal(670),1700,7200)
        put(m,noise*np.exp(-np.arange(670)/110),at+t*rng.uniform(.81,1.2),db-1.7*i,tail=.004)

def separate(m,rng,i,front):
    r=(1,.924,1.076)[i]
    # Point, crown, heel. Match the stagger in breakIron without scoring
    # individual segments again. Actual landings happen in the game.
    cut(m,strike,.008,.238,.59*r,front,-7,155,3640)
    ring(m,rng,front,127*r,.087,-8)
    cut(m,crush,.103,.221,.81*r,front+.009,0)
    cut(m,scrap,(.073,2.534,3.319)[i],.254,.71*r,front+.037,-6,256,5780)
    ring(m,rng,front+.037,187*r,.175,-11)
    ring(m,rng,front+.064,347*r,.118,-17)
    weight(m,rng,front+.066,65*r,-5.6)
    cut(m,pipe,0,.286,.67*r,front+.066,-6,66,1820)
    spray(m,rng,front+.083,.344,-13,165,2040,.031)
    sparks(m,rng,front+.026,-13)

def render(kind,i,ms):
    m=ak.timeline(ms/1000)
    rng=np.random.default_rng(7021+i+19*ms)
    r=(1,.924,1.076)[i]
    scrape=(.076,2.946,4.769)[i]
    if kind=='stop':
        cut(m,pipe,0,.106,1.03*r,0,-6.5,145,3500)
        cut(m,strike,.012,.164,.92*r,.002,-10,340,4850)
        ring(m,rng,0,205*r,.061,-8)
        sparks(m,rng,0,-16)
    elif kind=='scale':
        cut(m,scrap,scrape,.192,.85*r,0,-5,370,5690)
        cut(m,crush,.115,.12,1.27*r,0,-2,315,6300)
        ring(m,rng,.004,312*r,.091,-7.5)
        ring(m,rng,.049,477*r,.091,-13)
        cut(m,flex,(.44,.794,1.204)[i],.235,1.38*r,.017,6,241,4720)
        sparks(m,rng,.011,-12)
    elif kind=='core':
        separate(m,rng,i,0)
    elif kind=='peel':
        t=(.045,.062,.051)[i]
        spray(m,rng,0,.236,-8,610,4640,t)
        cut(m,flex,(.39,.76,1.057)[i],.301,1.26*r,.009,7,209,3650)
        cut(m,scrap,scrape,.192,.81*r,t,-5,341,6200)
        ring(m,rng,t,291*r,.12,-9)
        sparks(m,rng,t,-13)
    elif kind=='burst':
        front=(.084,.069,.091)[i]
        spray(m,rng,0,.344,-7,169,2130,front)
        spray(m,rng,.012,.29,-15,1230,5610,.044)
        separate(m,rng,i,front)
        cut(m,flex,(.372,.814,1.125)[i],.352,1.15*r,front+.074,3,186,3400)
    elif kind=='plate':
        cut(m,crush,.114,.169,1.09*r,0,-5)
        cut(m,scrap,(2.531,.081,3.328)[i],.161,1.17*r,.011,-9,390,4810)
        ring(m,rng,.002,266*r,.068,-9)
        sparks(m,rng,.006,-19)
    elif kind=='heavy':
        weight(m,rng,0,84*r,-8)
        cut(m,pipe,0,.172,.75*r,.007,-8,98,2880)
        cut(m,crush,.107,.268,.73*r,.003,-4)
        ring(m,rng,.002,136*r,.064,-11)
        sparks(m,rng,.013,-18)
    elif kind=='settle':
        cut(m,crush,.113,.164,1.23*r,0,-5)
        cut(m,scrap,(.078,2.948)[i],.14,.93*r,.017,-10,350,4600)
        ring(m,rng,.003,186*r,.029,-14)
        spray(m,rng,.006,.174,-15,325,2380,.012)
    else:
        raise ValueError(kind)
    x=.68*np.tanh(band(m[0],48,8330)/.68)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.04)[0],5,12)
    x[0]=x[-1]=0
    assert len(x)==ms*20 and np.max(abs(x))<.8
    print(kind,i,'peak/rms dB',np.round(20*np.log10([np.max(abs(x)),np.mean(x*x)**.5]),2))
    return np.rint(x*32767).astype('<i2')

if __name__=='__main__':
    layout=[('stop',2,230),('scale',3,340),('core',3,560),('peel',3,420),
            ('burst',3,660),('plate',3,250),('heavy',3,330),('settle',2,210)]
    np.concatenate([render(k,i,ms) for k,n,ms in layout for i in range(n)]).tofile(base.parents[2]/'src/meteoric-iron.pcm')
