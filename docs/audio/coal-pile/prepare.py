"""Roadside coal pile. Loose slopes, crest, timber crib and steel shovel."""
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

scoop,cage,chip,sand,spade,oak,split,plank,iron,crumble,tap,stones,smash,grit,block=map(read,[395876,504156,746473,467301,268056,676730,467014,589866,188206,109360,350750,567251,512243,567249,268055])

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

# Inharmonic ring for the folded blade and the capped uprights.
def ring(m,at,f,db,decay):
    t=np.arange(round(decay*6*sr))/sr
    x=sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-b*t/decay) for a,k,b in
          [(.4,1,1),(.27,1.13,1.24),(.19,2.79,1.3),(.13,5.42,2.1),(.07,7.31,3)])
    put(m,x,at,db,.00065,.022)

# Dull beneath the black dust, small sharp clicks at the exposed edges.
def flecks(m,g,at,span,db,n):
    for j in range(n):
        u=(j+g.uniform(.1,.8))/n
        pos=g.choice([.061,.105,.261,.359,.396,.464])
        cut(m,chip,pos,.048,g.uniform(.83,1.37),at+u*span,db-7*u,450,6210,tail=.022)

def loam(m,i,at,span,db):
    cut(m,sand,[.69,1.44,1.91][i],span,1.03,at,db+18,920,6770,.008,span*.6,-.28)

def loose(m,g,i):
    cut(m,chip,[.061,.359][i],.174,.84,0,-2,213,5920)
    cut(m,grit,[.414,.958][i],.205,1.19,.006,-11,237,4770,tail=.12)
    knock(m,.001,158+17*i,-10,.024)
    loam(m,i,.004,.184,-3)

def crest(m,g,i):
    cut(m,tap,[.432,.902][i],.186,.87+.1*i,0,-9,108,4830)
    cut(m,stones,[.64,1.187][i],.224,.89,.024,-12,192,4990,tail=.123)
    knock(m,.002,136-13*i,-9,.036)
    flecks(m,g,.019,.15,-5,4)

def core(m,g,i):
    cut(m,block,[4.21,12.014][i],.209,.87,0,-7,69,3470)
    knock(m,.002,87+8*i,-7,.053)
    cut(m,crumble,0,.262,.92+.14*i,.017,-7,235,4200,tail=.124)
    cut(m,grit,[2.15,.629][i],.192,.84,.013,-12,153,3350,tail=.118)

def board(m,g,i):
    cut(m,oak,[14.503,13.046][i],.222,.85,0,-8,71,4450)
    knock(m,.004,119+15*i,-9,.033)
    cut(m,split,[12.84,13.126][i],.18,.88,.029,-12,246,3760,tail=.096)
    flecks(m,g,.024,.123,-10,3)

def cap(m,g,i):
    cut(m,oak,[3.011,10.031][i],.23,.91,0,-11)
    cut(m,iron,[31.737,28.135][i],.213,1.15,.004,-8,254,5320)
    knock(m,.001,175+13*i,-10,.026)
    ring(m,.006,614+42*i,-13,.061)

def shovel(m,g,i):
    cut(m,scoop,[17.337,17.604][i],.194,1.12+.1*i,0,-9,143,5140,tail=.084)
    cut(m,cage,.01,.204,.77+.08*i,.017,-18,208,4330)
    ring(m,.005,364+31*i,-13,.083)
    knock(m,.006,157-19*i,-10)
    cut(m,spade,[3.155,10.73][i],.175,.77,.048,-14,330,4990)

# On a direct hit the mixer adds the tactile layer from the struck
# part. A wake instead pushes dust ahead of the first moving stones.
def scatter(m,g,i):
    cut(m,grit,[.397,.942,1.722][i],.286,1.27,0,-8,117,5260,tail=.114,bend=-.32)
    cut(m,spade,[3.155,10.729,3.157][i],.158,1.09,.011,-12,289,5630)
    loam(m,i,.018,.29,2)
    flecks(m,g,.028,.235,-6,6)

def strip(m,g,i):
    breath(m,g,0,.263,-9,163,1470,.033)
    cut(m,sand,[.54,1.32,1.74][i],.352,1.43,0,21,374,6310,.013,.167,-.41)
    cut(m,stones,[.064,.638,2.111][i],.267,1.25,.033,-8,153,5240,tail=.154)
    flecks(m,g,.052,.261,-4,6)

def slide(m,g,i):
    cut(m,stones,[.28,2.144,1.529][i],.399,.84,0,-7,116,4280,tail=.15,bend=.49)
    cut(m,block,[.235,1.62,10.143][i],.169,.82,.021,-6)
    cut(m,crumble,.025,.319,1.16,.091,-7,226,5640,tail=.139)
    flecks(m,g,.078,.31,-5,8)
    loam(m,i,.054,.391,-3)

def shear(m,g,i):
    breath(m,g,0,.336,-7,115,1410,.045)
    cut(m,grit,[.604,1.765,2.116][i],.385,.92,.024,-8,125,3970,tail=.147,bend=.35)
    cut(m,tap,[.432,.904,.433][i],.156,1.07,.061,-7)
    flecks(m,g,.084,.329,-4,8)
    loam(m,i,.038,.418,2)

def crib(m,g,i,at):
    cut(m,split,[12.83,13.12,12.908][i],.313,.89,at,-4,141,3940,tail=.11)
    cut(m,oak,[3.011,6.518,13.045][i],.264,.78,at+.014,-8,76,3270)
    cut(m,grit,[.015,.577,1.471][i],.495,.76,at+.019,-9,95,3870,tail=.25,bend=.41)
    cut(m,crumble,0,.417,1.3,at+.051,-5,245,5530,tail=.196)
    cut(m,iron,[28.135,29.248,31.737][i],.183,.85,at+.067,-14,360,4470)
    flecks(m,g,at+.129,.261,-5,6)

def breakUp(m,g,i):
    cut(m,smash,[.36,2.646,4.178][i],.328,1.07,0,-12,72,2910,tail=.156)
    knock(m,.004,71+6*i,-7,.065)
    crib(m,g,i,.007)
    loam(m,i,.087,.391,1)
    cut(m,block,[4.211,12.856,12.014][i],.192,.72,.113,-6,62,1940)

def blast(m,g,i):
    breath(m,g,0,.421,-5,87,982,.052)
    cut(m,smash,[6.645,4.174,2.64][i],.368,.93,.043,-11,65,2560,tail=.179)
    knock(m,.053,90-7*i,-8,.066)
    crib(m,g,i,.073)
    loam(m,i,.028,.54,3)
    cut(m,block,[12.014,4.211,12.856][i],.183,.71,.144,-7,63,1920)

def rake(m,g,i):
    cut(m,scoop,[3.829,11.046][i],.294,.98,0,-5-3*i,324,5310,rise=.012,tail=.107,bend=.19)
    cut(m,spade,[10.732,3.155][i],.202,.89,.012,-11,248,4140)
    ring(m,.083,405-29*i,-14,.09)

# Short impacts share the street landing budget. Use a more brittle
# high layer when a large lump actually kicks fine chips up on screen.
def chunk(m,g,i):
    cut(m,block,[1.618,4.208,11.224,12.857][i],.185,.97+.09*i,0,-6,76,4480)
    knock(m,.003,124+9*i,-9,.029)
    cut(m,stones,[.053,.294,1.129,2.133][i],.18,.89,.016,-12,115,3720,tail=.098)

def splinter(m,g,i):
    chunk(m,g,i)
    cut(m,crumble,.002,.251,1.58,.009,-6,328,6480,tail=.167)
    flecks(m,g,.025,.172,-6,5)

def pebble(m,g,i):
    cut(m,tap,[.432,.902,.441][i],.133,1.07+.12*i,0,-8,168,5600)
    cut(m,chip,[.261,.361,.061][i],.133,.91,.014,-3,277,6140)
    knock(m,.002,202+21*i,-12,.018)

def skip(m,g,i):
    cut(m,chip,[.061,.36,.102][i],.098,1.01,0,-7,211,4010)
    cut(m,grit,[1.411,2.41,.633][i],.171,1.18,0,-12,340,5240,tail=.119)
    knock(m,.001,219-21*i,-13,.017)
    flecks(m,g,.019,.124,-9,3)

def plankDrop(m,g,i):
    cut(m,plank,[2.908,5.37,8.478][i],.303,.73+.07*i,0,-8,95,3970,tail=.128)
    cut(m,oak,[13.045,10.031,8.01][i],.222,.94,.005,-10,103,2830)
    knock(m,.004,146-13*i,-10,.037)
    cut(m,split,[12.836,13.121,12.91][i],.166,1.19,.047,-12,224,4870)

def bolt(m,g,i):
    cut(m,iron,[28.135,29.248,31.737][i],.161,1.01+.1*i,0,-9,387,5270)
    ring(m,.004,631+43*i,-15,.051)
    knock(m,.001,238+14*i,-12,.018)

def clang(m,g,i):
    cut(m,scoop,[17.335,17.602,5.827][i],.298,.93+.06*i,0,-8,122,4610,tail=.159)
    ring(m,.004,356+23*i,-13,.089)
    knock(m,.004,153-17*i,-10,.039)
    cut(m,cage,.109,.203,.83+.05*i,.026,-17,179,4170)
    cut(m,oak,[8.013,14.503,10.031][i],.173,1.25,.064,-14,129,4280)
    cut(m,scoop,[3.881,11.074,17.811][i],.237,.94,.068,-12,361,3880,rise=.026,tail=.143,bend=-.21)

def settle(m,g,i):
    cut(m,iron,[31.737,28.135][i],.22,.85,.002,-9,282,5630)
    ring(m,.001,391-27*i,-14,.073)
    cut(m,oak,[10.03,8.012][i],.18,1.29,.025,-12)
    cut(m,sand,[1.4,.853][i],.199,.82,.032,14,556,4210,tail=.106)
    knock(m,.003,181-23*i,-11,.025)

score=[(loose,2,235),(crest,2,275),(core,2,315),(board,2,240),(cap,2,255),(shovel,2,340),
       (scatter,3,325),(strip,3,375),(slide,3,465),(shear,3,480),(breakUp,3,555),(blast,3,625),(rake,2,345),
       (chunk,4,215),(splinter,4,280),(pebble,3,170),(skip,3,185),
       (plankDrop,3,320),(bolt,3,205),(clang,3,410),(settle,2,255)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(260031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'coal-pile.pcm')
