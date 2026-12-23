"""Industrial touring car. Spring travel, thin steel panels and a taut fabric top."""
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

door,idle,frame,scrap,rim,cloth,road,tyre=map(read,[262325,511766,406197,587443,562198,870601,420392,76804])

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

def knock(m,at,f,db,decay=.034):
    t=np.arange(round(decay*6*sr))/sr
    phase=2*np.pi*f*(t+.0021*(1-np.exp(-t/.006)))
    x=sum(a*np.sin(phase*k)*np.exp(-b*t/decay) for a,k,b in
          [(.61,1,1),(.32,1.66,1.6),(.16,2.71,1.4),(.094,4.19,2.8)])
    put(m,x,at,db,.0009,.019)

# Three distinct door latches. Avoid the hinge squeal until a spring actually moves.
def panel(m,i,at,db,rate):
    cut(m,door,[3.596,13.029,20.887][i%3],.246,rate,at,db,72,4850)
    cut(m,door,1.368,.119,rate*.86,at+.054+.01*i,db-2,450,4630)

def steel(m,i,at,db,rate):
    cut(m,rim,.050,.226,rate,at,db,560,5240,tail=.122)
    cut(m,scrap,[.031,2.436,8.082][i%3],.251,rate*.82,at+.024+.013*i,db+1,199,3660,tail=.163)

def spring(m,i,at,db):
    cut(m,door,[11.135,11.615,19.804][i],.226,[.84,.78,.93][i],at,db+4,165,3350,.015,.071,-.18)

def top(m,i,at,db):
    cut(m,cloth,[3.417,4.526,5.843][i],.294,.91,at,db,139,5120,.005,.108,-.29)

def shell(m,g,i):
    panel(m,i,0,-5,1.03-.12*i)
    knock(m,.006,109+12*i,-10,.028)
    steel(m,i,.009,-20,.81+.1*i)

def wheel(m,g,i):
    knock(m,0,86+i*9,-6,.043)
    cut(m,door,.894,.17,.73+.14*i,0,3,129,2050)
    cut(m,road,4.624,.135,.61,.004,-4,210,1750)
    knock(m,.066,191-15*i,-19,.014)

def canopy(m,g,i):
    top(m,i,0,1)
    knock(m,.008,131+17*i,-10,.027)
    cut(m,door,1.366,.153,.71+.11*i,.023,-4,245,3420)
    breath(m,g,.004,.157,-9,288,1470,.012)

def nudge(m,g,i):
    cut(m,road,4.651,.23,.66,.004,-7,210,3110)
    spring(m,i,.041,1)
    knock(m,.154,87+8*i,-14)
    cut(m,door,.89,.116,.86,.206,1)

def slide(m,g,i):
    panel(m,i,0,-3,.91+.07*i)
    knock(m,.006,94-7*i,-8)
    cut(m,frame,.318,.192,.91,.013,-14,135,2500,tail=.117)
    spring(m,1-i,.053,-4)

def skid(m,g,i):
    cut(m,road,4.63,.479,.9,.003,-8,173,3600,.012,.18,-.38)
    cut(m,tyre,7.56+.25*i,.448,1.07-.07*i,.006,[-7,-2,-6][i],315,3490,.039,.15,-.29)
    breath(m,g,0,.414,-10,630,2820,.053)

def tip(m,g,i):
    panel(m,i+1,0,-2,.88)
    steel(m,i,.006,-14,.74)
    knock(m,0,88+7*i,-6,.042)
    spring(m,i,.086,2)
    top(m,i,.114,-5)

def side(m,g,i):
    top(m,i,.018,-2)
    cut(m,frame,.322,.228,.92,.001,-8,80,2900,tail=.125)
    knock(m,.005,83+8*i,-7,.051)
    cut(m,scrap,2.437,.263,.77+.12*i,.063,-12,375,3660,tail=.111)
    cut(m,road,4.633,.302,.74,.083,-4,230,3860,tail=.148,bend=-.32)

def lift(m,g,i):
    panel(m,i,0,-2,.89)
    knock(m,0,84+6*i,-6,.049)
    steel(m,i,.002,-14,.73+.05*i)
    cut(m,idle,13.3+.55*i,.38,1.39,.046,10,128,2930,.023,.16,-.62)
    top(m,i,.115,-1)
    breath(m,g,.012,.343,-6,147,827,.054)

def throw(m,g,i):
    cut(m,frame,.313,.367,.74+.09*i,0,-6,72,2850,tail=.212)
    knock(m,.004,78+4*i,-4,.067)
    steel(m,i,.006,-11,.63+.05*i)
    panel(m,i,.096,-6,.72)
    breath(m,g,0,.424,-3,125,1276,.045)
    cut(m,idle,13+.43*i,.412,1.71,.091,10,105,2750,.036,.21,-.93)
    top(m,i,.213,-2)

def sway(m,g,i):
    top(m,i,0,2)
    spring(m,i,.016,2)
    cut(m,door,[1.55,1.578,1.588][i],.21,.64+.06*i,.093,6,410,3020,.035,.062,-.18)
    cut(m,door,1.37,.162,.79+.06*i,.11,-3,315,4120)
    knock(m,.104,136+9*i,-15)
    breath(m,g,0,.32,-9,180,1300,.033)

def blast(m,g,i):
    top(m,i,0,1)
    breath(m,g,0,.414,-2,97,965,.053)
    spring(m,i,0,-3)
    panel(m,i,.06,-3,.81+.05*i)
    knock(m,.059,91-5*i,-6,.053)
    steel(m,i,.077,-14,.8-.06*i)
    cut(m,idle,13+.42*i,.344,1.34,.123,6,113,3000,.017,.18,-.57)
    cut(m,cloth,4.11+.24*i,.312,1.13,.154,-2,170,4530,.045,.16,-.43)

def drop(m,g,i):
    knock(m,.001,74+4*i,-4,.065)
    cut(m,frame,.323,.304,.83+.1*i,0,-8,67,2370,tail=.16)
    steel(m,i,[.013,.067,.035][i],[-16,-19,-12][i],[.74,.92,.65][i])
    t=[.145,.097,.184][i]
    panel(m,i,t,-5,.86)
    knock(m,t,99+7*i,-12,.032)
    cut(m,road,4.642,.279,.73,t,-4,174,3240,tail=.174,bend=-.35)
    cut(m,door,1.373,.138,.91-.12*i,t+[.13,.091,.156][i],-7)

score=[(shell,2,260),(wheel,2,230),(canopy,2,295),(nudge,2,335),(slide,2,295),
       (skid,3,500),(tip,2,370),(side,2,395),(lift,3,455),(throw,3,555),
       (sway,3,320),(blast,3,490),(drop,3,490)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(210031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'motorcar.pcm')
