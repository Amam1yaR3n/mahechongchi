"""Industrial boiler. Pressure valve, iron cylinder and firebrick."""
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

steam,hiss,roll,drum,clang,shell,rattle,slam,rod,clay,tiles=map(read,[457294,234782,512215,432217,562198,556708,51044,406197,188206,623130,554367])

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

def wheel(m,g,i):
    cut(m,rod,[17.643,28.135][i],.223,1.1,0,-6,260,6500)
    knock(m,.001,217-26*i,-10,.026)
    ring(m,.007,583+45*i,-10,.056)
    cut(m,rattle,.299,.15,1.21,.037,-13,343,5600)

def body(m,g,i):
    cut(m,shell,[.398,.633][i],.324,.68+.07*i,0,-8,56,3720,tail=.137)
    knock(m,.003,73+7*i,-6,.074)
    ring(m,.012,181-15*i,-13,.121)

def hatch(m,g,i):
    cut(m,slam,.319,.314,.98-.13*i,0,-10,110,4610,tail=.14)
    knock(m,.002,116+11*i,-9)
    cut(m,drum,[3.394,4.36][i],.203,.85,.034,5)
    ring(m,.005,292+18*i,-13,.094)

def flue(m,g,i):
    cut(m,clang,.05,.361,.62+.08*i,0,-13,116,4400,tail=.192)
    knock(m,.001,147-13*i,-10,.042)
    ring(m,.01,226-20*i,-11,.128)
    breath(m,g,.017,.205,-19,213,1120,.03)

def valve(m,g,i):
    cut(m,rattle,[.05,.876][i],.206,.87+.18*i,0,-8+2*i)
    knock(m,.001,207+9*i,-10,.024)
    ring(m,.005,393+27*i,-12,.045)
    cut(m,hiss,.69,.146,.73,.025,-21,680,4130,tail=.113)

def dial(m,g,i):
    cut(m,drum,[3.16,3.745][i],.2,1.26,0,5)
    knock(m,.001,322+37*i,-11,.019)
    ring(m,.005,984+69*i,-14,.047)
    cut(m,rod,[29.248,31.737][i],.162,1.42,.024,-10,920,6940)

def pipe(m,g,i):
    cut(m,rod,[31.737,17.643][i],.278,.73-.08*i,0,-5,161,4840,tail=.11)
    knock(m,.001,165+17*i,-10,.035)
    ring(m,.002,431-37*i,-11,.095)

def shear(m,g,i):
    cut(m,rattle,[.05,.297,2.276][i],.277,.83+.08*i,0,-5)
    knock(m,.003,132-13*i,-6,.039)
    cut(m,rod,[28.135,29.248,17.643][i],.257,1.16,.021,-6)
    ring(m,.021,566+32*i,-10,.086)
    cut(m,drum,[3.16,3.393,4.36][i],.171,1.1,.093,4)

def vent(m,g,i):
    breath(m,g,0,.239,-7,89,786,.031)
    cut(m,shell,[.398,.858][i],.266,.81,.027,-9)
    knock(m,.034,101+12*i,-7,.05)
    cut(m,rod,[17.643,28.135][i],.271,.99,.06,-5)
    ring(m,.069,541-33*i,-11,.078)

# Steam streams start on the valve's mechanical attack. Follow the
# pressure curve and lose the high whistle first as the head falls.
def jet(m,g,i):
    t=np.arange(round(2.55*sr))/sr
    u=t/2.55
    head=1-u*u*(3-2*u)
    rate=.99+.08*i
    raw=np.interp(sr*([0,9.06][i]+rate*t-.065*t*t),np.arange(len(steam)),steam)
    x=band(raw,315,2880)+.59*head*band(raw,2940,6580)
    put(m,x*head**(.59+.31*i),0,-5-.7*i,.012,.143)
    cut(m,hiss,.52,.529,.82,.012,-15,1530,7160,rise=.031,tail=.375,bend=-.17)
    tone=np.sin(2*np.pi*(1240*t-66*t*t+1.7*np.sin(19*t)))*head**3
    put(m,tone,.0,-40,.106,.1)

def burst(m,g,i):
    breath(m,g,0,.538,-8,95,1160,.046)
    cut(m,hiss,[.425,.669][i],.793,.83,.018,-13,285,5150,rise=.034,tail=.536,bend=-.27)
    cut(m,steam,[.18,9.57][i],1.217,.78,.036,-9,162,3610,rise=.07,tail=.847,bend=-.23)

def mounting(m,i,at):
    cut(m,slam,.319,.502,.74-.055*i,at,-7,61,3240,tail=.252,bend=-.1)
    knock(m,at+.004,76-6*i,-5,.085)
    cut(m,clay,[1.704,2.864,4.958][i],.36,.8,at+.028,-6)
    cut(m,tiles,[0,1.592,3.004][i],.458,.96,at+.079,-12)
    cut(m,clang,.05,.496,.62+.048*i,at+.064,-14,163,3600,tail=.25)
    ring(m,at+.026,159+11*i,-12,.169)

def hit(m,g,i):
    mounting(m,i,0)
    cut(m,shell,[.398,.633,.858][i],.34,.66,0,-7,74,4110,tail=.137)
    cut(m,rattle,[.05,.876,2.276][i],.333,.75,.051,-8)

def blast(m,g,i):
    breath(m,g,0,.469,-6,74,625,.064)
    knock(m,.004,85+6*i,-9,.06)
    mounting(m,i,.053)
    cut(m,shell,[.858,.398,.633][i],.395,.6,.091,-7,62,2640,tail=.193)
    breath(m,g,.088,.525,-13,256,1730,.075)

def wheelDrop(m,g,i):
    cut(m,rod,[29.248,17.643,28.135][i],.259,.93+.08*i,0,-6,212,5000)
    ring(m,.003,574+19*i,-11,.083)
    cut(m,drum,[3.392,3.742,4.841][i],.147,1.29,.032,4)
    knock(m,.001,172+18*i,-10,.023)

def brickDrop(m,g,i):
    cut(m,clay,[1.704,2.864,3.744,4.958][i],.254,.94+.08*i,0,-5,196,5870,tail=.124)
    knock(m,.002,146+11*i,-10,.023)
    cut(m,tiles,[1.592,3.004,0,1.592][i],.171,1.13,.021,-14,312,4710,tail=.108)

def bodyDrop(m,g,i):
    knock(m,.002,70+5*i,-5,.083)
    cut(m,shell,[.633,.398,.858][i],.362,.63-.04*i,0,-6,67,3360,tail=.144)
    cut(m,slam,.319,.34,.59,.013,-11,68,1900,tail=.126)
    ring(m,.019,169+9*i,-10,.136)

def rolling(m,g,i):
    cut(m,drum,[4.36,6.9][i],.416,.72,0,6,78,2520)
    knock(m,.001,88+8*i,-9,.053)
    cut(m,roll,[.16,2.23][i],1.218,1.38,.002,8,68,2830,tail=.58,bend=-.992)
    cut(m,drum,[7.86,3.34][i],1.03,.94+.17*i,.073,1+i,109,2450,tail=.553,bend=-.34)

def cover(m,g,i):
    cut(m,slam,.319,.421,.89-.12*i,0,-10,108,4070,tail=.229)
    knock(m,.002,137+8*i,-9)
    cut(m,rattle,[.297,.876][i],.286,.8,.054,-8)
    ring(m,.005,302-21*i,-12,.093)

def stack(m,g,i):
    cut(m,clang,.05,.387,.71+.09*i,0,-12,169,4820,tail=.138)
    cut(m,drum,[3.162,3.745][i],.234,.67,.03,6)
    knock(m,.003,128+15*i,-9)
    ring(m,.011,226+18*i,-11,.103)

def gauge(m,g,i):
    cut(m,drum,[4.844,3.395][i],.238,1.12,0,6)
    cut(m,rod,[17.643,28.135][i],.252,1.39,.014,-7,442,6770)
    knock(m,.002,285+28*i,-11,.019)
    ring(m,.007,862-69*i,-13,.065)

score=[(wheel,2,245),(body,2,365),(hatch,2,330),(flue,2,385),(valve,2,225),(dial,2,210),(pipe,2,285),
       (shear,3,340),(vent,2,390),(jet,2,2550),(burst,2,1260),(hit,3,670),(blast,3,725),
       (wheelDrop,3,285),(brickDrop,4,270),(bodyDrop,3,475),(rolling,2,1230),
       (cover,2,435),(stack,2,415),(gauge,2,280)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(240031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'boiler.pcm')
