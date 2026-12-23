"""Ox cart. Woven rice bundles, wooden running gear and the freed ox."""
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

bag,belt,plank,snap,thud=map(read,[435534,234863,589866,569694,215162])
oak,clutter,ply,creak=map(read,[676730,349273,518791,502511])
cart,harness,clop,hooves=map(read,[538438,475481,564628,479698])
leaves,rice,cane,wood=map(read,[59315,264123,108274,467014])
bell,low,bawl,dry=map(read,[1743,1744,1747,1748])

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

def bark(m,i,at,db,rate):
    cut(m,plank,(.659,2.887,5.373,8.46,10.77)[i],.222,rate,at,db,108,4100,.001,.086)

def leather(m,i,at,db,rate):
    cut(m,bag,(.924,6.664,12.009)[i],.231,rate,at,db+23,68,2830,.0008,.065)
    cut(m,belt,(3.232,8.18,2.422)[i],.23,.81*rate,at+.017,db+22,382,5940,.012,.078)

def tack(m,i,at,db,rate=1):
    cut(m,harness,(9.434,42.016,142.326,71.14)[i],.251,rate,at,db+21,632,7480,.003,.072)
    cut(m,bell,.062,.234,.635*rate,at+.016,db-22,761,5293,.002,.111)

def timber(m,i,at,db,rate=1):
    cut(m,oak,(1.028,3.003,5.001,6.511,8.003,10.022)[i],.234,rate,at,db,64,3920,.002,.109)

def rim(m,at,f,db):
    t=np.arange(round(.196*sr))/sr
    phase=2*np.pi*f*t
    tone=sum(a*np.sin(phase*k)*np.exp(-b*t) for a,k,b in
             [(.41,1,21),(.34,1.046,19),(.22,2.78,34),(.17,4.33,45)])
    put(m,tone,at,db,.001,.046)

def bed(m,g,i):
    timber(m,i,0,(-5,-7)[i],(.792,.735)[i])
    knock(m,.009,123+13*i,-13,.042)
    cut(m,creak,(.024,.267)[i],.244,.821,.019,2,267,3206)
    cut(m,cane,(.343,6.66)[i],.133,.91,.042,-17,518,5143)

def wheel(m,g,i):
    bark(m,(0,2)[i],0,-4,.757)
    knock(m,.004,166-14*i,-11,.038)
    rim(m,.012,451+42*i,-15)
    cut(m,cart,(12.373,13.423)[i],.201,.731,.021,-2,207,3762)

def straw(m,i,at,db,rate):
    cut(m,leaves,(1.391,1.692,2.093,2.669,3.017)[i],.306,rate,at,db+12,198,6571,.007,.111)
    cut(m,rice,(5.38,10.551,12.238,17.36,19.161)[i],.274,rate*.66,at+.028,db+3,517,4169,.029,.107)

def load(m,g,i):
    leather(m,i,0,2,.79)
    knock(m,.003,107+11*i,-13,.024)
    straw(m,i,.004,(2,-2)[i],1.17)

def hide(m,g,i):
    cut(m,thud,0,.203,.677,0,-8,56,992)
    leather(m,2-i,.012,1,.809)
    breath(m,g,.014,.222,-12,189,1776,.022)

def head(m,g,i):
    leather(m,i,0,1,1.12)
    knock(m,.006,178+17*i,-15,.024)
    cut(m,(dry,bawl)[i],(1.135,1.282)[i],.338,1.072,.008,-12,124,2304,.034,.136)
    breath(m,g,.012,.235,-10,205,2948,.031)

def horn(m,g,i):
    bark(m,(1,4)[i],0,-8,1.43)
    knock(m,.001,417-37*i,-10,.016)
    rim(m,.006,952+121*i,-17)
    cut(m,belt,(3.234,8.188)[i],.176,1.15,.019,23,286,4942)

def yoke(m,g,i):
    timber(m,i+3,0,-8,1.181)
    knock(m,.003,223+26*i,-13)
    tack(m,i,.009,4,.867)
    cut(m,creak,(.201,.011)[i],.227,.968,.044,0,246,3901)

def shaft(m,g,i):
    bark(m,(2,3)[i],0,-6,1.146)
    knock(m,.003,303-25*i,-11,.022)
    cut(m,cane,(6.662,.342)[i],.137,.793,.019,-12,379,5406)
    cut(m,belt,(15.211,8.185)[i],.172,1.031,.048,21,312,5466)

def scatter(m,g,i):
    cut(m,snap,(.608,1.158,.611)[i],.177,.78+.145*i,0,(-4,-5,-2)[i],163,6081)
    cut(m,belt,(3.227,8.166,2.427)[i],.217,1.047,.016,23,241,4612)
    straw(m,i,.023,(3,2,4)[i],1.03)
    straw(m,i+2,.123,1,.817)

def gust(m,g,i):
    breath(m,g,0,.412,-7,144,2311,.071)
    cut(m,creak,(.025,.232,.33)[i],.311,.853,0,4,213,4174)
    straw(m,2-i,.038,2,.857)
    cut(m,belt,(6.877,15.212,13.851)[i],.26,.876,.072,24,253,5467)
    straw(m,i+2,.179,-2,.78)

def crack(m,i,at,rate):
    cut(m,wood,(12.827,13.122,12.841)[i],.241,rate,at,-6,99,4381,.001,.083)
    cut(m,ply,(14.965,2.272,10.206)[i],.286,rate*.78,at+.038,(-7,-10,-11)[i],143,5016)
    cut(m,cane,(.338,6.656,.343)[i],.183,rate*.866,at+.069,-10,245,5915)
    tack(m,i,at+.098,0,.96)

def hit(m,g,i):
    timber(m,2+i,0,-7,(.798,.709,.851)[i])
    knock(m,.007,126+14*i,-11,.044)
    crack(m,i,.013,(.873,.986,1.14)[i])
    cut(m,clutter,.414,.26,.71,.107,-15,167,3925)
    cut(m,cart,(9.109,6.362,12.572)[i],.328,.763,.131,-2,198,4076,.012,.129,-.17)

def blast(m,g,i):
    breath(m,g,0,.423,-8,92,1315,.073)
    cut(m,cart,(12.364,14.49,13.417)[i],.293,.967,0,-2,173,4161)
    crack(m,2-i,.042,(.702,.917,.797)[i])
    timber(m,i+1,.118,-11,.745)
    cut(m,creak,(.027,.231,.317)[i],.352,.728,.17,3,248,3753,.016,.124,-.243)
    rim(m,.148,457-26*i,-17)

def bundle(m,g,i):
    leather(m,(0,1,2,0,1)[i],0,(2,0,1,3,-2)[i],(.914,.83,.883,.808,.971)[i])
    knock(m,.005,(112,119,121,108,115)[i],-10,.032)
    cut(m,thud,0,.157,.78+.06*i,0,-11,67,857)
    straw(m,i,.006,(-5,-7,-3,-4,-4)[i],(.91,.98,.86,.773,.826)[i])

def roll(m,g,i):
    bark(m,(3,1,4)[i],0,-7,(.732,.859,.926)[i])
    knock(m,.003,156+15*i,-12,.036)
    rim(m,.011,436+34*i,-14)
    cut(m,cart,(13.434,14.534,12.629)[i],.265,.733,.017,-3,275,4196,.003,.099,-.143)

def settle(m,g,i):
    timber(m,3+i,0,(-9,-6)[i],1.122)
    bark(m,1+i,.034,-8,1.034)
    cut(m,clutter,(.43,.62)[i],.247,.967,.044,(-16,-11)[i],246,4874)
    tack(m,2+i,.078,-3,.782)

def hoof(m,g,i):
    # One split hoof per beat. Keep the earthy weight under a short toe sound.
    cut(m,hooves,(6.45,6.866,7.405,7.879,8.179,8.613)[i],.126,.869,0,(-5,-1,-2,-1,0,0)[i],83,2592,.002,.053)
    cut(m,clop,(2.517,4.068,5.706,6.836,7.396,3.335)[i],.074,.932,.003,-2,242,5457,.001,.026)
    knock(m,.013,473+14*i,-18,.013)
    knock(m,.007,(152,137,158,142,162,147)[i],-13,.022)

def call(m,g,i):
    cut(m,(low,bawl,dry)[i],(.805,.109,.194)[i],(1.506,1.633,1.447)[i],
        (.931,.958,.924)[i],.016,(-12,-10,-8)[i],88,3534,.054,.158)
    breath(m,g,0,.293,-14,171,1531,.026)
    tack(m,i,0,-14,.873)

score=[(bed,2,275),(wheel,2,245),(load,2,320),(hide,2,265),
       (head,2,355),(horn,2,218),(yoke,2,278),(shaft,2,226),
       (scatter,3,435),(gust,3,490),(hit,3,465),(blast,3,530),
       (bundle,5,315),(roll,3,289),(settle,2,337),(hoof,6,135),(call,3,1660)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(270031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'ox-cart.pcm')
