"""One lava arch. Render the chipped seams, piers and ash impacts at 48 kHz."""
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

def load(number):
    library='contacts/source' if number==474852 else 'rock/raw'
    x,fs=sf.read(next((base.parent/library).glob(f'fs_{number}_*')),always_2d=True)
    return signal.resample_poly(x.mean(axis=1),sr,fs)

knock=load(350750)
split=load(109360)
fall=load(381645)
rubble=load(567249)
grit=load(567251)
lava=load(474852)

def band(x,lo,hi):
    return signal.sosfilt(signal.butter(2,[lo,hi],btype='band',output='sos',fs=sr),x)

def add(mix,x,at,db,attack=.0004,tail=.021):
    ak.place(mix,ak.fade(np.stack([x,x]),attack,tail),at,db)

def cut(mix,src,start,dur,rate,at,db,lo=70,hi=6300):
    t=start*sr+rate*np.arange(int(dur*sr))
    x=np.interp(t,np.arange(len(src)),src)
    add(mix,band(x,lo,hi),at,db,tail=dur*.32)

def body(mix,rng,at,hz,life,db):
    t=np.arange(round(life*4*sr))/sr
    phase=2*np.pi*hz*(t+.019*(1-np.exp(-t/.022)))
    x=.68*np.sin(phase)+.32*np.sin(phase*2.24)*np.exp(-t/.038)
    x+=band(rng.normal(size=len(t)),80,800)*1.7
    add(mix,x*np.exp(-t/life),at,db,.0016)

def dust(mix,rng,at,dur,db,lo,hi,crest=.09):
    u=np.arange(round(sr*dur))/(sr*dur)
    env=np.minimum(1,u/crest)*np.exp(-4.6*np.maximum(0,u-crest))
    x=band(rng.normal(size=len(u)),lo,hi)
    add(mix,x*env,at,db,tail=.036)

# The visual joints release at 39 ms intervals. Use staggered surface cracks
# within a single voice so a five-block span never counts as five breaks.
def seam(mix,rng,at,n,db):
    for j in range(n):
        pos=at+.039*j
        cut(mix,grit,rng.choice([.121,.326,.519,.746,1.551,2.244]),.063,
            rng.uniform(.87,1.29),pos,db-j*.85,480,7050)
        dust(mix,rng,pos,.04,db-4-j,1200,6410,.03)
    cut(mix,lava,rng.choice([.187,1.095,2.245,3.43]),.241,1.29,at+.01,db+3,1270,7200)

def render(kind,i,ms):
    rng=np.random.default_rng(477+89*ms+i)
    mix=ak.timeline(ms/1000)
    ratio=[1,.93,1.08][i]
    hit=[.466,.908,.635][i]
    if kind=='stop':
        cut(mix,knock,hit,.118,.73*ratio,0,-1)
        body(mix,rng,.001,116*ratio,.041,-8)
        cut(mix,split,.104,.123,.95,.038,-5,480)
    elif kind=='crown':
        cut(mix,split,0,.36,.93*ratio,0,-1)
        body(mix,rng,0,143*ratio,.049,-7)
        seam(mix,rng,.004,3,-4)
        cut(mix,fall,[.741,1.042,.899][i],.31,1.19*ratio,.079,0)
        dust(mix,rng,.044,.34,-11,380,3180)
    elif kind=='pier':
        cut(mix,knock,hit,.156,.65,0,-2)
        body(mix,rng,.002,92*ratio,.064,-6)
        cut(mix,rubble,[.233,.816][i],.278,.81*ratio,.009,-3)
        seam(mix,rng,.006,2,-6)
    elif kind=='shear':
        cut(mix,split,0,.385,.7*ratio,0,0)
        body(mix,rng,.003,79*ratio,.081,-7)
        cut(mix,rubble,[.013,.627,1.608][i],.45,.91*ratio,.017,-5)
        seam(mix,rng,.006,7,-5)
        # The far shoulder releases last.
        body(mix,rng,.233,124*ratio,.035,-12)
        cut(mix,fall,[.736,1.02,.89][i],.365,.84*ratio,.198,-3)
        dust(mix,rng,.123,.365,-13,260,2110)
    elif kind=='lift':
        dust(mix,rng,0,.289,-5,270,2640,.22)
        seam(mix,rng,.048,3,-3)
        cut(mix,fall,.74,.266,1.28,.136,-3)
        cut(mix,split,0,.354,1.07*ratio,.055,-2)
        body(mix,rng,.059,133*ratio,.056,-7)
        cut(mix,grit,[.116,1.532][i],.277,1.25,.105,-6)
    elif kind=='sweep':
        dust(mix,rng,0,.293,-6,150,1960,.17)
        body(mix,rng,.047,102*ratio,.061,-6)
        cut(mix,rubble,[.254,1.156][i],.31,.78*ratio,.048,-3)
        cut(mix,fall,[1.202,.738][i],.244,.97,.122,-2)
        seam(mix,rng,.058,2,-6)
    elif kind=='burst':
        front=[.084,.071,.094][i]
        dust(mix,rng,0,.356,-6,190,2310,.22)
        body(mix,rng,front,68*ratio,.104,-5)
        cut(mix,rubble,[.026,.522,1.301][i],.456,.72*ratio,front,-2)
        cut(mix,split,0,.415,.88*ratio,front+.005,-3)
        seam(mix,rng,front+.003,4,-3)
        cut(mix,fall,.719,.396,.86*ratio,.17,-2)
        dust(mix,rng,.139,.42,-12,310,3240)
    elif kind=='drop':
        body(mix,rng,0,[82,121,96][i],.046,-10)
        cut(mix,fall,[.746,1.209,.909][i],.262,.83*ratio,0,-4)
        cut(mix,grit,[2.058,.978,.313][i],.16,.94*ratio,.006,-9,190,3800)
        cut(mix,split,[.136,.402,.644][i],.244,1.41*ratio,.046,1,520,7100)
        dust(mix,rng,.021,.286,-14,330,2280)
    else:
        raise ValueError(kind)
    a=.69*np.tanh(band(mix[0],47,8200)/.69)
    x=signal.resample_poly(ak.fade(np.stack([a,a]),.00046,.032)[0],5,12)
    x[0]=x[-1]=0
    assert len(x)==ms*20 and np.max(abs(x))<.8
    print(kind,i,'peak/rms dB',np.round(20*np.log10([np.max(abs(x)),np.mean(x*x)**.5]),2))
    return np.rint(x*32767).astype('<i2')

if __name__=='__main__':
    layout=[('stop',2,190),('crown',3,430),('pier',2,340),('shear',3,590),
            ('lift',2,460),('sweep',2,420),('burst',3,640),('drop',3,330)]
    np.concatenate([render(k,i,ms) for k,n,ms in layout for i in range(n)]).tofile(base.parents[2]/'src/lava-arch.pcm')
