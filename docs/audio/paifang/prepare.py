"""Paifang. Lacquered timber, twin tablets, stone plinths and tiled eaves."""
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

oak,creak,split,plank,clay,beam,ceramic=map(read,[676730,502511,467014,589866,734610,675967,383720])
stone,grit,clasp=map(read,[369981,109360,264206])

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

def pole(m,i,at,db,rate):
    cut(m,oak,(1.041,3.009,5.011,6.514,8.009,11.534,14.503,16.019)[i],
        .278,rate,at,db,65,3530,.001,.097)

def baseHit(m,i,at,db,rate):
    cut(m,stone,(.48,4.591,9.524,13.155,16.004)[i],.195,rate,at,db,71,5250)

def trim(m,i,at,db,rate):
    cut(m,clasp,(3.115,3.333,3.978)[i],.197,rate,at,db+(5 if i==2 else 0),304,5730)
    ring(m,at+.002,(583,558,551)[i]*rate,db-16,.052)

def tiles(m,i,at,db,rate,span=.26):
    cut(m,clay,(1.019,3.818,8.848,10.394)[i],span,rate,at,db,239,4980,.001,.092)

def foot(m,g,i):
    baseHit(m,i,0,-5,.82+.04*i)
    knock(m,.006,109+7*i,-12,.047)
    cut(m,grit,(.669,1.56)[i],.221,1.14,.012,5,186,5080)
    ring(m,.013,387+26*i,-22,.038)

def lowPost(m,g,i):
    pole(m,i,0,-4-3*i,.93)
    knock(m,.005,163-12*i,-11-i,.036)
    cut(m,creak,.04,.17,.85,.042,-3,194,3280)

def highPost(m,g,i):
    pole(m,3+i,0,-7,.686)
    knock(m,.004,95+5*i,-11,.051)
    ring(m,.011,343+8*i,-22,.064)

def lowBeam(m,g,i):
    pole(m,5+i,0,-9,.921)
    cut(m,plank,(.66,5.373)[i],.14,.87,.023,-9,187,4230)
    knock(m,.01,219-12*i,-14,.039)

def highBeam(m,g,i):
    pole(m,7-i,.002,-9,.635)
    cut(m,plank,(8.467,10.763)[i],.183,.564,.023,-11,112,3405)
    knock(m,.005,132+5*i,-15,.053)

def lowRoof(m,g,i):
    tiles(m,i,0,-8,.91-.046*i,.176)
    knock(m,.002,224-14*i,-12,.03)
    ring(m,.008,711+56*i,-19,.036)

def highRoof(m,g,i):
    tiles(m,2+i,0,-10,.657+.047*i)
    pole(m,5-i,.003,-10,.76)
    ring(m,.018,524+26*i,-20,.059)

def tablet(m,g,i):
    pole(m,i+1,0,-12,.8)
    trim(m,i,.002,1,.847)
    ring(m,.005,359+9*i,-14,.089)
    knock(m,.003,178+15*i,-14,.039)

score=[(foot,2,289),(lowPost,2,302),(highPost,2,362),(lowBeam,2,283),
       (highBeam,2,347),(lowRoof,2,268),(highRoof,2,327),(tablet,2,411)]

def shear(m,i,at,db,rate,span):
    cut(m,split,(12.832,27.044,45.413)[i],span,rate,at,db,77,4630,.001,.135,-.16)

def unhook(m,g,i):
    trim(m,i,.059,2,.9)
    shear(m,i,.013,-10,.98,.146)
    cut(m,plank,(2.888,5.374,8.469)[i],.162,.872,.063,-11,162,4490)
    ring(m,.078,322-8*i,-11,.096)
    breath(m,g,.051,.303,-13,158,1480,.065)

def peel(m,g,i):
    breath(m,g,0,.426,-7,106,1173,.048)
    cut(m,creak,(.001,.225,.466)[i],.19,.68,.018,0,177,3190)
    trim(m,i,.084,1,.754+.041*i)
    pole(m,1+i,.107,-12,.87)
    ring(m,.114,339-13*i,-12,.118)
    breath(m,g,.168,.372,-15,265,2300,.072)

# The tenons separate before the roof starts to slide at 168 ms.
def joints(m,g,i,at,db,rate):
    shear(m,i,at,db-5,rate,.43)
    knock(m,at+.027,102+6*i,db-10,.065)
    cut(m,creak,(.001,.221,.471)[i],.273,.55,at+.067,db+1,146,2110,.014,.072,-.15)
    pole(m,5-i,at+.093,db-11,.7)
    tiles(m,3-i,.166+.007*i,db-17,.75,.327)
    cut(m,beam,(15.675,17.843,24.444)[i],.421,.859,.135,db-5,65,1705,.06,.17)

def wing(m,g,i):
    joints(m,g,i,.003,-1,.855)
    breath(m,g,.113,.441,-14,96,1150,.093)

def gust(m,g,i):
    breath(m,g,0,.432,-7,89,805,.058)
    breath(m,g,.052,.48,-14,461,2115,.096)
    joints(m,g,i,.061,-1,.763)

def frame(m,g,i,at,db):
    joints(m,g,i,at,db-.8,.728)
    knock(m,at+.011,64+4*i,db-11,.085)
    shear(m,(i+1)%3,at+.117,db-9,.624,.534)
    cut(m,beam,(21.674,29.94,41.409)[i],.534,.653,.227,db-7,52,2210,.043,.212)
    tiles(m,i,.254+.023*i,db-16,.62,.391)
    breath(m,g,.19,.582,db-13,71,834,.148)

def collapse(m,g,i):
    frame(m,g,i,0,0)
    baseHit(m,i+2,.016,-9,.653)
    cut(m,grit,.66,.326,.788,.029,-7,128,3654)

def blast(m,g,i):
    breath(m,g,0,.559,-7,98,1173,.062)
    cut(m,creak,.016,.285,.964,.006,-2,96,2930)
    frame(m,g,i,.055,-1.3)

score.extend([(unhook,3,486),(peel,3,579),(wing,3,581),(gust,3,617),
              (collapse,3,788),(blast,3,806)])

def footDrop(m,g,i):
    baseHit(m,i+2,0,(-8,-4,-4)[i],.63+.06*i)
    knock(m,.007,83+7*i,-12,.052)
    cut(m,grit,(.012,.651,.938)[i],.294,.877,.014,(0,4,4)[i],142,3670,.004,.136)
    breath(m,g,.031,.245,-17,184,1702,.024)

def postDrop(m,g,i):
    pole(m,i+2,0,-8,.57+i*.043)
    knock(m,.004,85+4*i,-11,.061)
    cut(m,plank,(2.892,5.366,10.766)[i],.243,.549,.018,-10,132,3534)
    cut(m,grit,.384,.226,1.15,.05,-8,206,2826)

def beamDrop(m,g,i):
    cut(m,plank,(.655,8.464,5.368)[i],.275,.58,.001,(-5,-9,-6)[i],99,3984)
    pole(m,5+i,.015,-10,.75)
    knock(m,.005,117+8*i,-13,.044)
    shear(m,i,.042,-13,.91,.203)

def tabletDrop(m,g,i):
    pole(m,i+2,0,-10,.79)
    trim(m,i,.008,1,.71)
    ring(m,.014,288+11*i,-14,.091)
    cut(m,plank,(2.889,8.466,10.765)[i],.196,.677,.029,-11,166,3584)
    ring(m,.048,574-7*i,-19,.044)

def roofDrop(m,g,i):
    pole(m,5-i,.003,-10,.54)
    knock(m,.008,88+4*i,-12,.055)
    tiles(m,i,.008,-11,.593+.031*i,.42)
    cut(m,ceramic,(.947,11.074,11.474)[i],.311,.462+.037*i,.035,-21,331,3420,.003,.146)
    cut(m,beam,(15.541,21.715,24.436)[i],.393,.616,.032,-8,68,1305,.015,.18)
    tiles(m,3-i,.134,-18,.793,.25)

def settle(m,g,i):
    tiles(m,i,.003,-8,.838,.24)
    cut(m,grit,.953,.207,.98,.022,-4,206,4841)
    ring(m,.005,472-14*i,-19,.032)

score.extend([(footDrop,3,344),(postDrop,3,376),(beamDrop,3,313),
              (tabletDrop,3,429),(roofDrop,3,498),(settle,3,276)])

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(300031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'paifang.pcm')
