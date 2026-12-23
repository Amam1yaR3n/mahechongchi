"""Giant deer. Design bone, cloven hoof, hide and three vocal reactions separately."""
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

bone,bark,call,stag,step,snow,fur,thud=map(read,[264205,569926,351113,653533,543385,167080,504626,215162])

def band(x,lo,hi):
    return signal.sosfilt(signal.butter(2,(lo,hi),'bandpass',fs=sr,output='sos'),x)

def put(m,x,at,db,rise=.0005,tail=.03):
    ak.place(m,ak.fade(np.stack([x,x]),rise,tail),at,db)

def cut(m,x,pos,span,rate,at,db,lo=92,hi=6010,rise=.0008,tail=.042,bend=0):
    t=np.arange(round(span*sr))/sr
    idx=sr*(pos+rate*t+.5*bend*t*t/span)
    n=int(idx[0])
    a=x[n:int(idx[-1])+2]
    assert idx[-1]<len(x)
    put(m,band(np.interp(idx-n,np.arange(len(a)),a),lo,hi),at,db,rise,tail)

def air(m,g,at,span,db,lo,hi,attack):
    t=np.arange(round(span*sr))/sr
    env=np.minimum(1,t/attack)**1.3*np.exp(-4.2*np.maximum(t-attack,0)/span)
    x=band(g.normal(size=len(t)),lo,hi)
    put(m,x/x.std()*.24*env,at,db,tail=.061)

def knock(m,at,hz,decay,db):
    t=np.arange(round(5*decay*sr))/sr
    cycle=2*np.pi*hz*(t+.0014*(1-np.exp(-t/.005)))
    x=sum(a*np.sin(cycle*k)*np.exp(-t*d/decay) for a,k,d in
          [(.61,1,1),(.29,1.7,1.3),(.18,3.04,1.8),(.09,5.53,2.3)])
    put(m,x,at,db,.00074,.013)

def antler(m,g,i,tine):
    # Let a narrow prong flex longer. A broad palm has a lower, shorter response.
    if tine:
        cut(m,bone,(3.19,23.072)[i],.184,(.828,.786)[i],0,-4,463,6320)
        knock(m,.003,(722,803)[i],.037,-15)
        knock(m,.018,(1287,1199)[i],.023,-24)
    else:
        cut(m,bone,(1.066,10.138)[i],.23,(.567,.606)[i],0,-6,240,4630)
        knock(m,.004,(362,414)[i],.028,-8)
        knock(m,.039,(613,562)[i],.017,-18)
        air(m,g,.01,.153,-16,240,1470,.009)

def plant(m,g,i,at,db):
    # Two edges of the cleft hoof touch within a few milliseconds.
    knock(m,at,(226,253)[i],.021,db-8)
    knock(m,at+.009,(416,469)[i],.01,db-15)
    cut(m,snow,.001,.138,(1.19,1.32)[i],at+.003,db-10,689,6450)
    cut(m,step,(1.361,2.764)[i],.202,1.45,at+.004,db-5,121,4970)
    air(m,g,at+.025,.163,db-14,411,3770,.017)

def stop(m,g,i):
    cut(m,thud,0,.14,(1.01,1.09)[i],0,-6,66,1450)
    cut(m,fur,(.413,1.129)[i],.205,1.2,.004,-12,110,3410)
    air(m,g,.017,.269,-11,480,4370,.042)
    cut(m,bark,(3.061,8.619)[i],.267,1.12,.052,14,276,3350,.021,.097,-.1)

def warning(m,g,i):
    air(m,g,0,.249,-12,340,3830,.025)
    cut(m,step,(.255,3.884)[i],.187,1.47,0,-9,491,6680)
    cut(m,bark,(2.931,8.519)[i],.57,(.952,.895)[i],.028,21,182,4670,.02,.148,-.094)
    cut(m,stag,(9.123,10.505)[i],.414,1.03,.094,1,118,647,.035,.115,-.145)

def hit(m,g,i):
    cut(m,thud,0,.148,(.971,1.034)[i],0,-5,58,1460)
    cut(m,fur,(.394,.422)[i],.293,(1.22,1.13)[i],0,-8,86,4010)
    cut(m,step,(.269,3.908)[i],.263,1.16,.021,-7,239,5100)
    cut(m,call,(4.475,10.926)[i],.469,(.669,.721)[i],.022,3,140,3980,.015,.171,-.137)
    cut(m,stag,(8.384,10.455)[i],.401,1.064,.048,8,106,1030,.037,.15,-.116)

def lift(m,g,i):
    air(m,g,0,.351,-8,126,1051,.037)
    air(m,g,.012,.392,-13,871,5400,.052)
    cut(m,step,(2.717,1.323)[i],.293,1.34,.008,-6,203,4900)
    cut(m,call,(5.266,7.475)[i],.592,(.694,.636)[i],.059,4,159,3990,.036,.186,-.162)
    cut(m,stag,(10.371,8.311)[i],.613,.937,.075,9,105,1082,.039,.213,-.207)
    air(m,g,.24,.39,-19,414,2930,.042)

def land(m,g,i):
    plant(m,g,i,0,-2)
    cut(m,thud,0,.158,.946,.006,-6,58,1680)
    cut(m,step,(.287,3.928)[i],.305,1.07,.017,-6,126,6810)
    plant(m,g,1-i,(.115,.139)[i],-4)
    cut(m,fur,1.117,.212,1.22,.125,-12,110,1870)
    air(m,g,.161,.268,-14,254,3340,.03)

def render(k,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(15081+ms*3+i)
    if k in ('rack','tine'):
        antler(m,g,i,k=='tine')
    elif k in ('hoof','pair'):
        plant(m,g,i,0,0)
        if k=='pair':plant(m,g,1-i,.036,-2.3)
    else:
        gesture={'stop':stop,'warning':warning,'hit':hit,'lift':lift,'land':land}[k]
        gesture(m,g,i)
    x=.607*np.tanh(band(m[0],51,7910)/.607)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00026,.03)[0],5,12)
    x[0]=x[-1]=0
    assert len(x)==20*ms and np.max(np.abs(x))<.66
    print(k,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),2))
    return np.rint(32767*x).astype('<i2')

def pair(k,ms):
    return np.concatenate([render(k,0,ms),render(k,1,ms)])

if __name__=='__main__':
    pair('stop',365).tofile(src/'contacts/giantDeer.pcm')
    pair('rack',250).tofile(src/'contacts/deerRack.pcm')
    pair('tine',265).tofile(src/'contacts/deerTine.pcm')
    pair('hoof',240).tofile(src/'contacts/deerHoofDrop.pcm')
    pair('pair',285).tofile(src/'contacts/deerPairDrop.pcm')
    np.concatenate([pair('hit',540),pair('lift',745),pair('land',475),pair('warning',630)]).tofile(src/'wildlife/giant-deer.pcm')
