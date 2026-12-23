"""An elastic, hot gas pocket. Contact, membrane return, rupture and cooling drops."""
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
    a,fs=sf.read(next((base.parent/folder/'source').glob(f'fs_{key}_*')),always_2d=True)
    return signal.resample_poly(a.mean(1),sr,fs)

lava=read('contacts',474852)
fire=read('contacts',17786)
gurgle=read('giants',539823)
liquid=read('ships',521950)
splat=read('wildlife',495117),read('wildlife',495118)
layout=[('dip',3,210),('rise',3,200),('pop',4,400),('wake',4,460),('drop',3,215)]

def band(x,lo,hi):
    return signal.sosfilt(signal.butter(2,(lo,hi),'bandpass',fs=sr,output='sos'),x)

def put(m,x,at,db,rise=.0007,tail=.014):
    ak.place(m,ak.fade(np.stack((x,x)),rise,tail),at,db)

def cut(m,a,pos,duration,rate,at,db,lo,hi):
    p=pos*sr+np.arange(round(sr*duration))*rate
    start=int(p[0])
    x=a[start:int(p[-1])+2]
    put(m,band(np.interp(p-start,np.arange(len(x)),x),lo,hi),at,db,tail=.39*duration)

def gas(m,rng,at,db,life,peak,lo,hi):
    t=np.arange(round(life*sr))/sr
    x=band(rng.standard_normal(len(t)),lo,hi)
    env=np.minimum(1,t/peak)*np.exp(-4.6*np.maximum(t-peak,0)/life)
    put(m,x*env*(.83+.17*np.sin(118*t+.5)),at,db)

def pocket(m,rng,at,start,end,duration,db):
    # The pitch relaxes as gas escapes. Smaller droplets pinch off upwards.
    t=np.arange(round(sr*duration))/sr
    a=duration*.158
    angle=2*np.pi*(end*t+(start-end)*a*(1-np.exp(-t/a)))
    tone=.8*np.sin(angle)+.24*np.sin(angle*1.94)+.13*np.sin(angle*3.25)
    tone+=.49*band(rng.normal(size=len(t)),174,2190)
    put(m,tone*np.exp(-3.85*t/duration),at,db,.0023)

def skin(m,i,r,at,db):
    cut(m,splat[i%2],(.022,.076)[i%2],.152,.76*r,at,db,124,5280)
    cut(m,lava,(3.53,8.642,18.942,34.725)[i],.213,1.23*r,at+.008,db-3,60,1270)

def flex(m,rng,i,r,returning):
    if returning:
        pocket(m,rng,0,128*r,211*r,.157,-11)
        pocket(m,rng,.017,246*r,423*r,.123,-17)
        cut(m,gurgle,(1.316,3.164,2.618)[i],.178,.67*r,0,(.6,-1,.9)[i],145,1670)
        gas(m,rng,.012,-17,.169,.021,983,4600)
    else:
        pocket(m,rng,0,228*r,92*r,.174,-9)
        cut(m,liquid,.112,.164,.72*r,.001,-5,96,1830)
        cut(m,lava,(31.56,.363,33.574)[i],.164,1.21*r,.001,-5,76,1650)
        cut(m,gurgle,(1.602,2.296,.92)[i],.127,.55*r,.045,1,124,2010)
        gas(m,rng,.006,-16,.156,.01,550,3510)

def cool(m,rng,i,r):
    skin(m,i,r,0,-14)
    pocket(m,rng,.004,229*r,478*r,.069,-12)
    gas(m,rng,.002,-14,.139,.014,2480,6940)
    cut(m,fire,(9.275,10.63,6.129)[i],.124,1.16*r,.016,-7,1870,6610)
    pocket(m,rng,.044,339*r,607*r,.07,-15)

def tear(m,rng,i,r,wake):
    # The crown opens first and the tearing edge retreats over 230 ms.
    start=(.051,.04,.057,.047)[i] if wake else 0
    if wake:
        gas(m,rng,0,-4,.27,start,132,1590)
        gas(m,rng,.002,-12,.23,.028,1220,4790)
    skin(m,i,r,start,-5)
    pocket(m,rng,start,(306,258,285,271)[i]*r,71*r,.172,-6)
    cut(m,liquid,.112,.218,.72*r,start+.004,-2,84,2960)
    cut(m,gurgle,(.929,1.611,2.573,3.121)[i],.254,(.62,.77,.65,.68)[i]*r,start+(.026,.04,.057,.046)[i],(2,1.1,1.2,.45)[i],168,3220)
    gas(m,rng,start+.008,-11.5,.266,.023,340,3830)
    cut(m,fire,(9.308,6.881,10.45,7.81)[i],.278,.96*r,start+.073,-3,920,6600)
    for j,offset in enumerate((.035,.064,.103,.156,.209,.243)):
        at=start+offset*rng.uniform(.91,1.09)
        f=rng.uniform(161,313)
        pocket(m,rng,at,f,f*rng.uniform(1.38,2.02),.081,-12.5-j*.9)
        gas(m,rng,at,-16-j,.067,.0015,2200,6810)
    gas(m,rng,start+.059,-15,.303,.071,1700,6420)

def render(k,i,ms):
    rng=np.random.default_rng(10091+41*ms+i)
    m=ak.timeline(ms/1000)
    r=(1,.923,1.065,.97)[i]
    if k in ('dip','rise'):
        flex(m,rng,i,r,k=='rise')
    elif k in ('pop','wake'):
        tear(m,rng,i,r,k=='wake')
    elif k=='drop':
        cool(m,rng,i,r)
    else:
        raise ValueError(k)
    x=.665*np.tanh(band(m[0],49,8420)/.665)
    x=signal.resample_poly(ak.fade(np.stack((x,x)),.00034,.029)[0],5,12)
    x[0]=x[-1]=0
    assert len(x)==ms*20 and abs(x).max()<.69
    print(k,i,'peak/rms dB',np.round(20*np.log10([abs(x).max(),x.std()]),2))
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(k,i,ms) for k,n,ms in layout for i in range(n)]).tofile(base.parents[2]/'src/magma-bubble.pcm')
