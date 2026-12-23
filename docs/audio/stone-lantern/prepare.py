"""Six-sided stone lantern. Heavy pedestal, bronze cage, capstone, finial and sparks."""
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

rock,rub,heavy,tin=map(read,[179365,516924,513694,792525])
buckle,drop,wood=map(read,[264206,369981,676730])
block,tap,chips=map(read,[268055,350750,109360])
embers,flame=map(read,[508110,364992])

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

# The low stone body sounds through the lip of each course.
def granite(m,i,at,db,rate):
    cut(m,block,(.235,1.621,2.964,4.209,5.409,6.874,8.384,10.144)[i],
        .224,rate,at,db,72,4952,.001,.081)

def grit(m,i,at,db,rate,span=.143):
    cut(m,rock,(.37,1.716,4.399,5.754,7.504,10.049,12.993)[i],span,rate,at,db,336,5526,.001,.047)

def scrape(m,i,at,db,rate,span):
    cut(m,rub,(4.976,7.139,8.658,10.695,12.604)[i],span,rate,at,db,225,3470,.008,.088,-.135)

def rail(m,i,at,db,rate):
    cut(m,tin,(.749,1.83,.744)[i],.113,rate,at,db+(-2,-13,-3)[i],360,5820)
    ring(m,at+.003,(473,453,489)[i]*rate,db-13,.053)

def copper(m,i,at,db,rate):
    cut(m,buckle,(3.115,3.333,3.978)[i],.146,rate,at,db+(4 if i==2 else 0),327,6423)
    ring(m,at+.004,(659,638,676)[i]*rate,db-16,.047)

def step(m,g,i):
    granite(m,i+2,0,-7-i,.749)
    knock(m,.002,97+8*i,-10,.036)
    cut(m,heavy,.129,.154,.766,.009,-9,123,2540)

def stem(m,g,i):
    granite(m,i,0,-6,.974)
    knock(m,.004,151+8*i,-11,.044)
    grit(m,5+i,.015,-14,.87)

def lotus(m,g,i):
    cut(m,tap,(.43,.906)[i],.142,.939,0,-8,183,4713)
    granite(m,i+4,.008,-9,1.12)
    knock(m,.003,235-11*i,-14,.04)

def frame(m,g,i):
    cut(m,wood,(8.008,14.504)[i],.186,1.17,0,-10,156,3706)
    rail(m,i,.003,-1,.913)
    ring(m,.014,826-42*i,-21,.035)

def crown(m,g,i):
    granite(m,7-i,0,-7,.815)
    grit(m,1+i,.006,-13,.957)
    knock(m,.002,174+6*i,-11,.042)
    ring(m,.006,524-17*i,-19,.054)

def bud(m,g,i):
    copper(m,i,0,1,1.016)
    knock(m,.002,329+15*i,-13,.036)
    ring(m,.007,1267-31*i,-25,.031)

score=[(step,2,237),(stem,2,251),(lotus,2,228),(frame,2,269),(crown,2,284),(bud,2,352)]

# Small isolated cinders. Keep the body below the click of the finial.
def sparks(m,g,i,at,db):
    cut(m,embers,(1.534,2.674,14.765)[i],.306,.947+.074*i,at,db+(7 if i==1 else 3),578,6470,.001,.136)
    cut(m,flame,(21.814,28.804,30.047)[i],.223,1.073,at+.011,db-3,455,6430,.002,.118)
    for j,t0 in enumerate((.011,.039,.108,.164,.265,.318)):
        t=np.arange(round(.028*sr))/sr
        x=band(g.normal(size=len(t)),1274,g.uniform(4150,7320))
        put(m,x/x.std()*.28*np.exp(-t/.005),at+t0+g.uniform(-.008,.008),db-9-j*1.4,.0004,.01)

def snuff(m,g,i):
    breath(m,g,.002,.32,-8,209,1305,.027)
    sparks(m,g,i,.037,0)
    breath(m,g,.064,.365,-15,1584,6971,.038)

def puff(m,g,i):
    breath(m,g,0,.401,-8,163,1112,.039)
    breath(m,g,.017,.258,-14,723,3640,.052)
    sparks(m,g,i,.077,0)
    breath(m,g,.102,.386,-15,1953,7067,.03)

score.extend([(snuff,3,438),(puff,3,492)])

def edge(m,i,at,db):
    scrape(m,2+i,at,db+10,.762,.213)
    granite(m,4+i,at+.029,db-8,.944)
    rail(m,i,at+.053,db-7,.878)
    knock(m,at+.017,214+8*i,db-13,.031)

def lift(m,g,i):
    grit(m,i,0,-10,.878)
    edge(m,i,.004,0)
    breath(m,g,.084,.255,-14,217,2204,.053)

def gust(m,g,i):
    breath(m,g,0,.374,-8,109,1322,.038)
    scrape(m,i,.018,9,.632,.224)
    edge(m,i,.054,-2)
    breath(m,g,.077,.383,-14,653,3780,.073)

def shear(m,g,i):
    granite(m,1+i,0,-9,.72)
    cut(m,wood,(6.516,8.01,11.536)[i],.217,.949,.036,-11,116,4158)
    rail(m,i,.026,0,.757)
    grit(m,6-i,.073,-11,.733,.214)
    scrape(m,i,.019,8,.71,.264)
    ring(m,.103,312-12*i,-16,.058)

def split(m,i,at,db):
    granite(m,5+i,at,db-8,.668)
    knock(m,at+.009,91-5*i,db-10,.061)
    cut(m,heavy,.131,.239,.855,at+.021,db-6,77,3276)
    cut(m,chips,(.659,.957,1.556)[i],.345,.965,at+.034,db,163,4820)
    grit(m,i,at+.055,db-10,.74,.203)
    scrape(m,i,at+.019,db+11,.886,.194)

def breakUp(m,g,i):
    split(m,i,0,0)
    breath(m,g,.025,.297,-14,102,983,.063)

def blast(m,g,i):
    breath(m,g,0,.418,-7,94,1004,.056)
    scrape(m,i+1,0,11,1.13,.204)
    split(m,i,.057,-1)
    breath(m,g,.095,.304,-16,485,2612,.052)

score.extend([(lift,3,338),(gust,3,467),(shear,3,379),(breakUp,3,425),(blast,3,483)])

# Each stone section stays whole. The cage rolls without shedding glass.
def stepDrop(m,g,i):
    cut(m,heavy,.128,.205,.812+.097*i,0,-5,71,4311)
    granite(m,2+i,.01,-9,.742)
    knock(m,.002,114+5*i,-11,.037)
    cut(m,chips,(.39,.677,.992)[i],.16,1.17,.021,-3,200,4088)

def stemDrop(m,g,i):
    granite(m,4+i,0,-8,.811)
    cut(m,drop,(.481,4.589,9.524)[i],.163,.792,.014,-7,106,3912)
    knock(m,.006,143+8*i,-12,.048)

def lotusDrop(m,g,i):
    grit(m,i,0,-9,.853)
    granite(m,i+1,.009,-8,.99)
    knock(m,.004,207-9*i,-12,.031)
    scrape(m,i,.047,9,.86,.143)

def frameDrop(m,g,i):
    cut(m,wood,(1.038,3.009,8.012)[i],.176,1.212,.002,-11+i*.6,152,3740)
    rail(m,i,0,0,.759+.052*i)
    copper(m,2-i,.03,-8,.782)
    ring(m,.006,227+10*i,-13,.046)
    scrape(m,i+2,.063,3,.726,.174)

def crownDrop(m,g,i):
    cut(m,tap,(.43,.905,.43)[i],.179,.652+.061*i,0,-9,119,3980)
    granite(m,5+i,.006,-9,.817)
    knock(m,.003,147+7*i,-12,.044)
    ring(m,.017,394-9*i,-16,.056)
    cut(m,chips,(.026,.391,.657)[i],.204,.881,.03,-3,222,4191)

def budDrop(m,g,i):
    copper(m,i,0,1,.95+.039*i)
    grit(m,5-i,.002,-11,1.18,.085)
    ring(m,.008,983+16*i,-25,.036)
    knock(m,.003,319-16*i,-15,.023)

score.extend([(stepDrop,3,238),(stemDrop,3,242),(lotusDrop,3,214),
              (frameDrop,3,298),(crownDrop,3,317),(budDrop,3,288)])

def settle(m,g,i):
    cut(m,wood,(5.011,11.535,6.513)[i],.133,1.17,0,-10,189,4325)
    cut(m,tin,(.75,1.83,.743)[i],.085,.69+.047*i,.011,(-6,-17,-5)[i],295,4126)
    ring(m,.008,428-16*i,-17,.027)

score.append((settle,3,166))

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(310031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'stone-lantern.pcm')
