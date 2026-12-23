"""Green bladed crystals on basalt. Render this one material at a time."""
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
    a,fs=sf.read(next((base.parent/folder).glob(f'*{key}*.mp3')),always_2d=True)
    return signal.resample_poly(a.mean(1),sr,fs)

ceramic=read('ancient/source',623130)
tile=read('ancient/source',583310)
chink=read('ancient/source',554367)
split=read('glacier/source',380493)
glass=read('tower',452667)
stone=read('rock/raw',268055)
grit=read('rock/raw',567249)
layout=[('stop',2,270),('blade',3,380),('fan',3,470),('cluster',3,640),
        ('clip',3,340),('strip',3,510),('sweep',3,690),
        ('tip',3,245),('heart',3,290),('foot',3,255)]

def band(x,lo,hi):
    return signal.sosfilt(signal.butter(2,(lo,hi),'bandpass',fs=sr,output='sos'),x)

def put(m,x,at,db,rise=.00048,tail=.018):
    ak.place(m,ak.fade(np.stack((x,x)),rise,tail),at,db)

def cut(m,a,pos,length,rate,at,db,lo=91,hi=6590):
    p=pos*sr+np.arange(round(length*sr))*rate
    first=int(p[0])
    x=a[first:int(p[-1])+2]
    put(m,band(np.interp(p-first,np.arange(len(x)),x),lo,hi),at,db,tail=.44*length)

def facets(m,rng,at,f,decay,db):
    # Split inharmonic modes of a tapered blade. Damp the upper partials first.
    t=np.arange(round(4.7*decay*sr))/sr
    x=np.zeros_like(t)
    for partial,level,damping in [(1,.65,1),(1.028,.27,1.15),(2.67,.38,1.49),(4.32,.21,1.85),(6.13,.14,2.6)]:
        hz=f*partial*rng.uniform(.989,1.011)
        if hz>6950:continue
        x+=level*np.sin(2*np.pi*hz*t)*np.exp(-damping*t/decay)
    x+=band(rng.standard_normal(len(t)),602,5380)*np.exp(-t/.0021)
    put(m,x,at,db,.0007)

def air(m,rng,at,db,length,peak,lo,hi):
    t=np.arange(round(length*sr))/sr
    env=np.minimum(t/peak,1)*np.exp(-4.8*np.maximum(t-peak,0)/length)
    put(m,band(rng.standard_normal(len(t)),lo,hi)*env,at,db)

def weight(m,rng,at,f,db):
    t=np.arange(round(.22*sr))/sr
    a=2*np.pi*f*(t+.016*(1-np.exp(-t/.014)))
    body=.8*np.sin(a)+.26*np.sin(a*2.38)+band(rng.standard_normal(len(t)),113,1700)
    put(m,body*np.exp(-t/.044),at,db,.0013)

def cleavage(m,rng,i,r,at,db):
    # Crown first, then heart and buried foot. They separate in 45 ms.
    cut(m,ceramic,(0,1.709,2.866)[i],.214,.92*r,at,db-2,238,6260)
    facets(m,rng,at,814*r,.081,db-15)
    cut(m,tile,0,.167,.84*r,at+.022,db-5,380,6430)
    facets(m,rng,at+.023,496*r,.079,db-13.5)
    weight(m,rng,at+.044,141*r,db-13)
    cut(m,stone,(4.207,8.384,12.852)[i],.126,.92*r,at+.045,db-6,110,3860)
    cut(m,glass,(.32,.614,4.014)[i],.204,1.06*r,at+.032,db-5,751,6950)
    cut(m,split,(.047,3.518,6.919)[i],.183,1.18*r,at+.001,db-6,347,6310)
    for j,delay in enumerate((.078,.106,.167,.219)):
        facets(m,rng,at+delay*rng.uniform(.9,1.1),rng.uniform(926,2160),.034,db-18-1.3*j)

def spread(m,rng,i,r,at,whole):
    # Successive neighbours part, then the opposite fan answers across the gap.
    cleavage(m,rng,i,r,at,-3)
    cut(m,chink,(.008,3.006,4.555)[i],.244,.93*r,at+.006,-7,187,5350)
    cut(m,glass,(.281,.682,4.361)[i],.328,.88*r,at+.028,-4,385,6380)
    for j,delay in enumerate((.017,.034,.049,.061)):
        pos=at+delay*rng.uniform(.85,1.14)
        cut(m,ceramic,(1.71,3.74,4.971,6.38)[j],.131,r*rng.uniform(.82,1.29),pos,-7-j,415,7010)
        facets(m,rng,pos,rng.uniform(336,1170),.091,-17)
    air(m,rng,at+.018,-14,.31,.027,390,3530)
    if whole:
        t=at+(.087,.109,.096)[i]
        cut(m,split,(.046,3.515,6.912)[i],.371,.83*r,t,-6.5,65,5720)
        cut(m,glass,(3.333,4.033,4.963)[i],.371,.76*r,t+.029,-4,216,6020)
        weight(m,rng,t,79*r,-10)
        cut(m,grit,(.217,1.121,1.742)[i],.268,.87*r,t+.074,-4,88,3130)
        for j,d in enumerate((.019,.041,.067,.103,.177,.239)):
            facets(m,rng,t+d,rng.uniform(392,1380),.089,-15.8-j*1.3)
        air(m,rng,t+.027,-12,.371,.048,128,1590)

def floor(m,rng,i,r,k):
    if k=='tip':
        cut(m,tile,.008,.172,1.14*r,0,-7,609,6710)
        cut(m,ceramic,(3.742,4.966,6.376)[i],.16,1.12*r,.011,-6,378,6490)
        facets(m,rng,.001,976*r,.046,-16)
        facets(m,rng,.072,1401*r,.041,-20)
        cut(m,glass,(.432,3.425,4.154)[i],.168,1.21*r,.022,-6,790,6320)
        air(m,rng,.008,-19,.167,.011,2310,6410)
    if k=='heart':
        cut(m,chink,(.018,3.006,4.553)[i],.233,.78*r,0,-7,135,5020)
        cut(m,grit,(.244,.61,1.603)[i],.155,1.18*r,.021,-6,134,4800)
        cut(m,split,(.135,3.611,7.023)[i],.163,.86*r,.015,-8,314,5850)
        facets(m,rng,.002,479*r,.058,-14)
        facets(m,rng,.052,704*r,.047,-18)
    if k=='foot':
        cut(m,stone,(10.137,6.876,15.979)[i],.138,.896*r,0,-6)
        cut(m,grit,(.015,.883,1.141)[i],.173,1.05*r,.008,-4,146,4760)
        weight(m,rng,0,138*r,-12)
        facets(m,rng,.018,394*r,.04,-16)

def render(k,i,ms):
    rng=np.random.default_rng(11071+i*739+ms)
    m=ak.timeline(ms/1000)
    r=(1,.928,1.061)[i]
    if k=='stop':
        cut(m,stone,(4.206,12.856)[i],.143,1.09*r,0,-4)
        weight(m,rng,0,160*r,-10)
        facets(m,rng,.003,625*r,.081,-12.5)
    elif k in ('tip','heart','foot'):
        floor(m,rng,i,r,k)
    elif k=='blade':
        cleavage(m,rng,i,r,0,0)
    elif k in ('fan','cluster'):
        spread(m,rng,i,r,0,k=='cluster')
    elif k=='clip':
        # An individual blade reached by the planted foot's radial front.
        air(m,rng,0,-9,.189,.021,432,3310)
        cleavage(m,rng,i,r,.025,-3)
    elif k in ('strip','sweep'):
        rise=(.058,.046,.063)[i]
        air(m,rng,0,-6,.331,rise,113,2090)
        air(m,rng,.003,-15,.247,.028,1410,5270)
        spread(m,rng,i,r,rise,k=='sweep')
    else:
        raise ValueError(k)
    x=.67*np.tanh(band(m[0],53,8190)/.67)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00034,.035)[0],5,12)
    x[0]=x[-1]=0
    assert len(x)==ms*20 and abs(x).max()<.703
    print(k,i,'peak/rms dB',np.round(20*np.log10([abs(x).max(),x.std()]),2))
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(k,i,ms) for k,n,ms in layout for i in range(n)]).tofile(base.parents[2]/'src/crystal-cluster.pcm')
