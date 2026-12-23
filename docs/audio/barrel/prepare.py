"""Coopered cask. Oak staves, inset heads and four steel hoops."""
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

metal,iron,oak,blocks,clatter,creak,tear,crack,plank,lid,crate,scatter,snap=map(read,[51044,188206,676730,202104,349273,502511,467014,383347,589866,596484,66780,856631,569694])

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

# Each part rings at different, inharmonic metal modes.
def ring(m,at,f,db,decay):
    t=np.arange(round(decay*6*sr))/sr
    x=sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-b*t/decay) for a,k,b in
          [(.4,1,1),(.27,1.13,1.24),(.19,2.79,1.3),(.13,5.42,2.1),(.07,7.31,3)])
    put(m,x,at,db,.00065,.022)

# A taut hoop against an oak cavity. The stave edge is drier than the
# recessed planks at the head. The head also has a loose bung.
def bandStop(m,g,i):
    cut(m,oak,[3.011,13.046][i],.257,.8+.08*i,0,-10,67,3290)
    knock(m,.002,114+9*i,-9,.046)
    cut(m,iron,[29.248,28.135][i],.189,.81,.009,-11,439,5820)
    ring(m,.006,382-27*i,-16,.057)

def lipStop(m,g,i):
    cut(m,oak,[8.012,14.503][i],.19,1.12-.09*i,0,-7,122,5440)
    knock(m,.001,179+19*i,-10,.026)
    cut(m,blocks,[.625,1.081][i],.128,.82,.011,-9,226,4050)

def headStop(m,g,i):
    cut(m,oak,[1.037,6.519][i],.293,.83+.04*i,0,-9,64,2860)
    knock(m,.001,94+8*i,-8,.067)
    cut(m,lid,[.721,1.043][i],.187,.77,.02,-6,165,4160)
    cut(m,blocks,.625,.106,.81+.2*i,.061,-13)

# The first direct thump is supplied separately by the swept contact.
def tip(m,g,i):
    cut(m,clatter,[.446,.641,.483][i],.189,.77+.055*i,0,-13,93,2580)
    cut(m,creak,[.019,.103,.246][i],.291,1.06-.09*i,.024,3,162,3240,tail=.106)
    knock(m,.006,89+6*i,-11,.042)

def gust(m,g,i):
    breath(m,g,0,.297,-8,124,1140,.048)
    cut(m,oak,[16.02,10.031][i],.247,.81,.039,-10,76,3790)
    knock(m,.047,103+7*i,-8,.048)
    cut(m,creak,[.12,.011][i],.276,.87,.069,4,220,3410,tail=.119)
    ring(m,.064,397-25*i,-16,.058)

# Start when the centre of mass passes over the foot at 0.24 s.
# Invert barrelPose's steps*v*(2-v) for every landing including rest.
def turnover(m,g,i,steps):
    cut(m,creak,[.31,.386][i],.268,.92,0,2,136,3180,tail=.152,bend=-.21)
    cut(m,blocks,[.625,1.081][i],.106,.64,.002,-10,183,2450)
    breath(m,g,.068,.218,-18,183,2710,.098)
    cut(m,clatter,[.446,.641][i],.23,.75,.248,-12,113,2660)
    cut(m,oak,[5.013,6.519][i],.277,.71,.297,-8,66,3830)
    knock(m,.3,92+i*7,-6,.058)
    ring(m,.301,347-23*i,-14,.084)
    cut(m,iron,[28.135,31.737][i],.194,.79,.305,-10,263,5070)
    # Very light gritty contact under the changing cadence.
    t=np.arange(round(1.46*sr))/sr
    rasp=band(g.normal(size=len(t)),122,998)
    put(m,rasp*(1-t/1.46)**.8,.301,-21,.009,.136)
    for n in range(1,steps+1):
        speed=np.sqrt(1-n/steps)
        at=.30+1.46*(1-speed)
        db=-10-7*(1-speed)
        j=(n*3+i)%5
        cut(m,oak,[8.012,3.011,14.503,10.031,13.046][j],.111,.78+g.uniform(0,.17),at,db,80,2960,tail=.063)
        knock(m,at+.002,103+g.uniform(-9,9),db+.5,.032)
        ring(m,at+.005,382+g.uniform(-28,28),db-4,.054)
        cut(m,blocks,[1.08,.625][n%2],.069,.89,at+.006,db-2,211,4180,tail=.033)
        cut(m,iron,[29.248,28.135,31.737][n%3],.058,.83,at+.003,db-7,552,4160,tail=.028)
    cut(m,lid,[1.043,.721][i],.16,.69,1.779,-9,127,2790)

def roll(m,g,i):
    turnover(m,g,i,11)

def shortRoll(m,g,i):
    turnover(m,g,i,6)

# The head comes off with a short pop. Splitting a barrel already on its
# side sends a lower, shorter scrape along the street instead.
def release(m,g,i,at):
    cut(m,crack,[2.267,2.615,2.805][i],.157,.86,at,-7,95,6370)
    cut(m,tear,[12.836,13.126,12.943][i],.303,1.12,at+.015,-4,148,5380,tail=.124)
    cut(m,snap,[.625,1.18,.625][i],.135,.81+.1*i,at+.062,-4)
    cut(m,metal,[.05,.298,2.276][i],.284,.81,at+.043,-13,232,5190)
    cut(m,iron,[28.135,29.248,31.737][i],.302,.86,at+.074+.023*i,-12,397,5820)
    ring(m,at+.073,366+25*i,-17,.111)
    cut(m,scatter,.319,.29,.88+.08*i,at+.106,-2,113,4360,tail=.135)
    cut(m,plank,[2.907,5.365,8.475][i],.204,.79,at+.122+.036*i,-11,215,4170)

def split(m,g,i):
    cut(m,oak,[13.046,3.011,5.013][i],.265,.81,0,-8)
    knock(m,.004,94+7*i,-6,.061)
    release(m,g,i,.009)
    cut(m,crate,0,.385,.94,.03,-9,133,5680,tail=.181)
    cut(m,lid,[.721,1.043,1.345][i],.196,.85,.035,-5,137,3970)

def crush(m,g,i):
    cut(m,oak,[6.519,10.031,16.02][i],.219,.91,0,-7)
    knock(m,.001,83+6*i,-7,.039)
    release(m,g,i,0)
    cut(m,clatter,.446,.284,.87+.07*i,.009,-10,81,2490)
    breath(m,g,.045,.316,-14,215,2920,.053)

def blast(m,g,i):
    breath(m,g,0,.349,-6,94,1150,.043)
    knock(m,.009,107-8*i,-8,.057)
    release(m,g,i,.043)
    cut(m,crate,0,.384,.79+.06*i,.056,-8,111,4380)
    cut(m,oak,[1.037,6.519,13.046][i],.249,.71,.082,-8,67,2520)

def staveDrop(m,g,i):
    cut(m,plank,[2.907,5.365,8.475,2.889][i],.231,[.79,.98,.87,1.09][i],0,-8,181,4700,tail=.103)
    knock(m,.003,168+13*i,-11,.022)
    cut(m,blocks,[.625,1.081,1.961,.625][i],.127,.85,.021,-10,183,3630)

def hoopDrop(m,g,i):
    cut(m,iron,[29.248,28.135,31.737][i],.276,.93-.082*i,0,-9,201,4790)
    cut(m,metal,[.298,2.276,.876][i],.169,1.21,.006,-12,331,5370)
    knock(m,.001,197-18*i,-12,.019)
    ring(m,.003,429-42*i,-15,.107)

def headDrop(m,g,i):
    cut(m,lid,[.721,1.043,1.345][i],.206,.82-.083*i,0,-3,117,4830)
    cut(m,oak,[14.503,8.012,10.031][i],.227,.79+.08*i,.002,-11,89,3290)
    knock(m,.007,124+13*i,-10,.043)
    cut(m,blocks,.625,.126,.91,.052,-11)

score=[(bandStop,2,275),(lipStop,2,210),(headStop,2,320),(tip,3,330),(gust,2,380),
       (roll,2,1950),(shortRoll,2,1950),(split,3,500),(crush,3,475),(blast,3,550),
       (staveDrop,4,245),(hoopDrop,3,355),(headDrop,3,285)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(250031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'barrel.pcm')
