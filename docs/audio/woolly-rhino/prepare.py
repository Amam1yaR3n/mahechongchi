"""Woolly rhinoceros. The hoof stamp follows the animation in-game."""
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

indian,white,crust,drag,deep,step,thud,body=map(read,[535810,792852,268056,450847,775014,543385,215162,457531])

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

def compression(m,g,at,hz,db):
    t=np.arange(round(.313*sr))/sr
    x=band(g.normal(size=len(t)),49,184)
    phase=2*np.pi*hz*(t+.022*(1-np.exp(-t/.024)))
    x=.58*np.sin(phase)*np.exp(-t/.036)+.19*x/x.std()*np.exp(-t/.073)
    put(m,x,at,db,.003)

def stop(m,g,i):
    cut(m,thud,0,.156,(.84,.92)[i],0,-6,50,1480)
    cut(m,step,(1.365,2.767)[i],.264,.84,.013,-6,180,3460)
    cut(m,indian,(4.695,7.23)[i],.298,(.78,.83)[i],.082,1,276,4170,.017,.079,-.049)
    breath(m,g,.054,.342,-11,181,2260,.053)
    compression(m,g,.003,(94,87)[i],-12)

def horn(m,g,i):
    # A dry bending knock on the actual keratin tip. No metallic ring.
    t=np.arange(round(.185*sr))/sr
    h=(272,306)[i]
    x=sum(v*np.sin(2*np.pi*h*k*t)*np.exp(-t/tau)
          for k,v,tau in [(1,.32,.022),(2.24,.23,.014),(3.89,.16,.009),(6.01,.09,.006)])
    put(m,x,0,-7.5)
    cut(m,crust,(3.151,7.041)[i],.156,1.52,0,-5,546,6320)
    breath(m,g,.014,.166,-13,522,5450,.009)

def alert(m,g,i):
    # A rough inward rattle resolving into a nasal exhalation as the head comes up.
    breath(m,g,0,.354,-9,153,1480,.05)
    cut(m,white,(76.524,63.702)[i],.681,(1.04,.916)[i],.012,(8.5,1.2)[i],74,1800,.024,.165,-.092)
    cut(m,indian,(7.232,4.699)[i],.347,.73,.087,5,396,5600,.021,.093)
    breath(m,g,.217,.374,-14,434,3216,.065)

def stamp(m,g,i):
    cut(m,crust,(7.042,10.697)[i],.185,.79,0,-8,240,5120)
    cut(m,step,(.276,3.922)[i],.29,.84,.004,-3,106,4100)
    compression(m,g,.01,(87,94)[i],-6.5)
    cut(m,deep,(3.562,30.557)[i],.278,1.32,.041,-10,176,4020)

def hit(m,g,i):
    cut(m,thud,0,.164,.84,0,-6,53,1260)
    cut(m,body,(.091,3.031)[i],.413,.81,.003,-10,82,2740)
    compression(m,g,.012,(71,66)[i],-10)
    cut(m,indian,(.038,1.232)[i],.556,(.91,.856)[i],.042,(-4,-1)[i],103,2250,.024,.172,-.209)
    cut(m,white,(76.701,76.878)[i],.513,1.01,.074,9,85,1380,.023,.138,-.132)
    breath(m,g,.104,.461,-13,339,2510,.027)

def lift(m,g,i):
    breath(m,g,0,.383,-8,119,950,.036)
    breath(m,g,.008,.448,-14,793,5360,.05)
    cut(m,deep,(3.533,30.523)[i],.391,1.02,.008,-7,118,5110)
    cut(m,white,(13.507,24.287)[i],.566,(.64,.592)[i],.073,-5,125,3250,.05,.169,-.148)
    cut(m,white,(63.715,63.745)[i],.722,(1,.91)[i],.036,-2,67,1250,.038,.17,-.1)
    cut(m,indian,(1.257,.082)[i],.523,.792,.187,(-3,-7)[i],168,1130,.067,.211,-.09)
    breath(m,g,.322,.45,-14,149,1842,.042)

def land(m,g,i,slide):
    compression(m,g,.006,(59,66)[i],-7)
    cut(m,body,(3.029,.079)[i],.394,.84,0,-10,48,2210)
    cut(m,step,(2.765,1.369)[i],.328,.83,.006,-5,174,5910)
    cut(m,deep,(30.511,3.56)[i],.413,1.13,.058,-10,184,5350)
    cut(m,thud,0,.144,.88,(.098,.115)[i],-10,70,1180)
    if slide:
        cut(m,drag,(2.704,.495)[i],.59,(1.18,1.13)[i],.126,(-6,-5)[i],225,5530,.047,.215,-.53)
        breath(m,g,.15,.508,-16,379,4820,.044)

def render(k,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(141027+ms+i)
    if k in ('land','slide'):land(m,g,i,k=='slide')
    else:
        gesture={'stop':stop,'horn':horn,'stamp':stamp,'alert':alert,'hit':hit,'lift':lift}[k]
        gesture(m,g,i)
    x=band(m[0],45,7850)
    x=.61*np.tanh(x/.61)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00027,.036)[0],5,12)
    x[0]=x[-1]=0
    assert len(x)==20*ms and np.max(np.abs(x))<.66
    print(k,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),2))
    return np.rint(32767*x).astype('<i2')

def pair(k,ms):
    return np.concatenate([render(k,0,ms),render(k,1,ms)])

if __name__=='__main__':
    pair('stop',455).tofile(src/'contacts/woollyRhino.pcm')
    pair('horn',205).tofile(src/'contacts/rhinoHorn.pcm')
    pair('stamp',355).tofile(src/'contacts/rhinoStampDrop.pcm')
    np.concatenate([pair('hit',685),pair('lift',845),pair('land',565),pair('slide',735),pair('alert',735)]).tofile(src/'wildlife/woolly-rhino.pcm')
