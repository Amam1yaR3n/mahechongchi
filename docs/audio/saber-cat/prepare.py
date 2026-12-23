"""Saber cat only. Design at 48 kHz and store the pairs in game playback order."""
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
    assert hashlib.sha256(f.read_bytes()).hexdigest()==d['sha256']
    x,rate=sf.read(f,always_2d=True)
    return signal.resample_poly(x.mean(1),sr,rate)

snarl,call,snow,pad,fur,thud=map(read,[439280,263115,543385,167080,504626,215162])

def band(x,lo,hi):
    return signal.sosfilt(signal.butter(2,(lo,hi),'bandpass',fs=sr,output='sos'),x)

def put(m,x,at,db,rise=.001,tail=.04):
    ak.place(m,ak.fade(np.stack([x,x]),rise,tail),at,db)

def cut(m,x,pos,span,rate,at,db,lo=80,hi=6900,rise=.001,tail=.04,bend=0):
    t=np.arange(round(span*sr))/sr
    idx=sr*(pos+rate*t+.5*bend*t*t/span)
    n=int(idx[0])
    a=x[n:int(idx[-1])+2]
    assert idx[-1]<len(x)
    put(m,band(np.interp(idx-n,np.arange(len(a)),a),lo,hi),at,db,rise,tail)

def rush(m,g,at,span,db,lo,hi,attack):
    t=np.arange(round(span*sr))/sr
    env=np.minimum(1,t/attack)*np.exp(-4*np.maximum(t-attack,0)/span)
    x=band(g.normal(size=len(t)),lo,hi)
    put(m,x/x.std()*.23*env,at,db,tail=.07)

def stop(m,i):
    # Short breath and a padded bump. Keep the throat quieter than the strike.
    cut(m,thud,0,.121,(1.15,1.09)[i],0,-7,57,1330)
    cut(m,fur,(.421,1.134)[i],.171,1.37,.001,-11,90,3800)
    cut(m,snow,(.275,1.362)[i],.23,1.47,.014,-8,240,7110)
    cut(m,snarl,(60.039,59.604)[i],(.345,.313)[i],(1.015,.88)[i],.046,(-8,-4)[i],114,3410,.014,.091,-.08)

def alert(m,g,i):
    # Snow moves before the jaw reaches its widest point at 160 ms.
    cut(m,snow,(.242,1.324)[i],.224,1.46,0,-11,510,6790)
    rush(m,g,0,.303,-14,303,2710,.045)
    cut(m,snarl,(3.036,12.960)[i],.797,(.979,1.026)[i],.062,-5,103,4480,.039,.224,-.109)
    rush(m,g,.396,.451,-16,820,3545,.062)

def hit(m,i):
    cut(m,thud,0,.141,(1,.956)[i],0,-4,51,2250)
    cut(m,fur,(.395,.414)[i],.29,(1.44,1.21)[i],.001,-8,86,4290)
    cut(m,pad,0,.244,(1.29,1.13)[i],.012,-13,496,5190)
    cut(m,snarl,(44.741,52.99)[i],.505,(1.15,1.09)[i],.034,-5,101,4680,.019,.165,-.23)
    cut(m,call,1.129,.434,1.32,.078,-10,131,1450,.045,.147,-.3)

def lift(m,g,i):
    rush(m,g,0,.385,-10,160,1650,.039)
    rush(m,g,.007,.317,-11,1542,7180,.056)
    cut(m,snow,(2.735,3.898)[i],.326,1.1,.008,-8,121,6620)
    cut(m,snarl,(11.143,42.506)[i],.743,(1.24,1.189)[i],.044,-6,112,4780,.041,.271,-.263)
    cut(m,call,1.013,.674,(1.3,1.216)[i],.051,-7.5,129,1920,.043,.227,-.261)
    rush(m,g,.338,.456,-12,641,3350,.07)

def land(m,g,i):
    # Front paws land almost together, followed by the lighter hind pads and snow drag.
    cut(m,pad,0,.222,(1.28,1.32)[i],0,-9,239,7410)
    cut(m,thud,0,.111,1.13,.002,-5,68,960)
    cut(m,snow,(1.367,.28)[i],.283,1.17,.001,-2,114,5210)
    at=(.057,.071)[i]
    cut(m,snow,(2.767,3.925)[i],.264,1.09,at,-6.5,128,4050)
    cut(m,fur,1.132,.194,1.09,at+.013,-12,124,2240)
    rush(m,g,at+.02,.356,-10,218,4320,.033)

def render(k,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(131284+ms+i)
    if k=='stop':stop(m,i)
    if k=='alert':alert(m,g,i)
    if k=='hit':hit(m,i)
    if k=='lift':lift(m,g,i)
    if k=='land':land(m,g,i)
    x=band(m[0],55,7730)
    x=.615*np.tanh(x/.615)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00034,.037)[0],5,12)
    x[0]=x[-1]=0
    assert len(x)==20*ms and np.max(np.abs(x))<.66
    print(k,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),2))
    return np.rint(32767*x).astype('<i2')

def pair(k,ms):
    return np.concatenate([render(k,0,ms),render(k,1,ms)])

if __name__=='__main__':
    pair('stop',415).tofile(src/'contacts/saberCat.pcm')
    np.concatenate([pair('hit',575),pair('lift',835),pair('land',490),pair('alert',885)]).tofile(src/'wildlife/saber-cat.pcm')
