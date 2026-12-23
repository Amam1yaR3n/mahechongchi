"""Suspended icicles and their supporting lip. Individual fractures and terrain contacts."""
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

tink,wall,hanging,snap,tap,scatter,crack,crush,slam,snow,thud=map(read,[264420,677716,677717,114253,368620,677718,342546,625740,380493,167080,215162])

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

def ring(m,at,f,db,decay):
    # Brief bending modes, with the high partials damped first.
    t=np.arange(round(decay*5*sr))/sr
    x=sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-b*t/decay) for a,k,b in
          [(.53,1,1),(.31,2.51,1.4),(.22,4.62,1.82),(.13,6.24,3.1)])
    put(m,x,at,db,.0012,.017)

def shortStop(m,g,i):
    cut(m,tap,(1.584,5.505)[i],.153,1.24,0,(-6,-2)[i],254,6100)
    ring(m,.005,(946,841)[i],-17,.029)
    cut(m,hanging,7.056,.151,1.03,.012,6,518,7380)
    ring(m,.001,238,-13,.024)

def longStop(m,g,i):
    cut(m,tap,(5.504,1.584)[i],.191,.74,0,(-2,-5)[i],112,4310)
    ring(m,.006,(495,421)[i],-16,.057)
    cut(m,thud,0,.168,.82,0,-7,81,938)
    cut(m,hanging,7.055,.154,.77,.015,1,275,5420)

def lipStop(m,g,i):
    cut(m,thud,0,.235,.69,0,-5,52,718)
    ring(m,.007,(145,164)[i],-10,.066)
    cut(m,tap,(1.584,3.315)[i],.251,.534,0,-4,105,2480)
    cut(m,snow,.001,.193,.83,.032,-13,490,3651)

def tip(m,i,at,db,rate):
    cut(m,snap,(.547,3.116,.559)[i],.173,rate,at,db+(0,3,0)[i],258,6920)
    ring(m,at+.005,(758,834,659)[i]*rate,db-14,.032)

def root(m,i,at,db,rate):
    cut(m,crack,(.548,1.903,1.313)[i],.244,rate,at,db,110,5630)
    ring(m,at+.011,(345,407,318)[i]*rate,db-14,.053)

def chips(m,i,at,db,rate):
    cut(m,hanging,(10.13,8.05,8.7)[i],.312,rate,at,db,387,7320,.001,.088,-.13)

def shortHit(m,g,i):
    tip(m,i,0,2,(1.17,1.06,.955)[i])
    cut(m,tap,(1.586,5.504,3.316)[i],.142,.94,0,(-6,-1,-8)[i])
    chips(m,i,.038,-1,1.11)
    ring(m,0,186,-11,.025)

def longHit(m,g,i):
    root(m,i,0,0,(.91,.84,.98)[i])
    cut(m,thud,0,.15,.975,.002,-6,59,1261)
    cut(m,scatter,(.301,2.332,5.124)[i],.36,.93,.036,-1,256,6230)
    chips(m,2-i,.104,-4,.956)

def lipHit(m,g,i):
    cut(m,slam,(.052,3.497,6.918)[i],.487,.873,0,(-13,-13,-10)[i],56,2710,.001,.154)
    cut(m,crack,(2.48,4.814,1.316)[i],.28,.71,0,-3)
    cut(m,wall,(7.012,8.216,6.5)[i],.405,.741,.054,2,285,4920)
    cut(m,scatter,(7.84,6.08,5.122)[i],.411,1.045,.186,1,422,7170)

def shortWind(m,g,i):
    breath(m,g,0,.19,-11,748,4610,.031)
    cut(m,hanging,7.052,.157,1.145,0,5)
    tip(m,i,.036,2,(1.31,.97,1.08)[i])
    cut(m,tink,(3.919,8.114,10.724)[i],.28,1.08,.076,-3,486,6760)

def longWind(m,g,i):
    breath(m,g,0,.34,-11,267,2430,.039)
    ring(m,.003,(425,361,483)[i],-22,.036)
    root(m,i,.042,-1,(1.12,.934,.99)[i])
    cut(m,wall,(6.493,7.019,5.33)[i],.315,.96,.085,4,302,6240,.005,.107,-.168)
    chips(m,i,.146,-1,1.03)

def lipWind(m,g,i):
    breath(m,g,0,.489,-8,119,1934,.051)
    cut(m,crack,(4.804,2.472,1.309)[i],.377,.624,.008,-2)
    cut(m,crush,(31.163,27.35,24.738)[i],.36,.938,.069,-7,116,4690)
    cut(m,scatter,(2.325,5.118,6.069)[i],.454,.825,.141,3,223,6970,.002,.13,-.095)

def support(m,g,i):
    cut(m,wall,(5.32,8.2)[i],.382,.74,0,5,240,4810)
    cut(m,crack,(.539,1.313)[i],.252,.855,.02,-4,273,5180)
    chips(m,i,.097,2,.907)

def split(m,g,i):
    tip(m,i,0,0,(.935,1.1,1.22)[i])
    cut(m,tink,(10.72,3.916,8.435)[i],.175,1.165,.035,-5,434,6100)

def free(m,g,i):
    cut(m,crush,(.1,38.04)[i],.32,.853,0,-9,113,4730)
    cut(m,scatter,(5.127,7.85)[i],.362,.89,.047,1)
    ring(m,.01,(173,162)[i],-15,.063)

def shortIce(m,g,i):
    cut(m,tink,(.032,8.114,11.29)[i],.312,(1.19,1.214,1.08)[i],0,(-1,4,0)[i],329,7350)
    ring(m,.004,637,-14,.022)

def longIce(m,g,i):
    cut(m,scatter,(5.124,7.85,2.332)[i],.387,.864,0,1,152,6280)
    cut(m,tink,(8.412,11.268,.037)[i],.372,.938,.042,-1,312,7650)
    cut(m,crush,25.846,.173,(.91,.688,.818)[i],0,-5,93,1754)

def lipIce(m,g,i):
    cut(m,slam,(10.407,6.91)[i],.502,.783,0,-10,60,1981,.004,.181)
    cut(m,crush,(24.747,27.345)[i],.39,.792,.021,-7)
    cut(m,tink,(.01,11.192)[i],.502,.82,.095,-1,410,7030,.007,.176)

def powder(m,g,i,db,rate):
    cut(m,snow,.001,.171,rate,.003,db-8,136,3910)
    breath(m,g,.004,.248,db-13,389,4010,.017)
    cut(m,wall,(6.5,7.014,5.333)[i],.253,rate,.027,db+3,251,3812)

def shortSnow(m,g,i):
    powder(m,g,i,-1,1.078)
    cut(m,tink,(3.914,10.717,8.109)[i],.195,.916,.016,-4,472,5280)

def longSnow(m,g,i):
    powder(m,g,i,1,.821)
    cut(m,crush,(31.165,.104,24.746)[i],.298,.91,0,-8,97,3410)
    chips(m,i,.068,-3,.923)

def lipSnow(m,g,i):
    powder(m,g,i,0,.64)
    cut(m,slam,(3.501,.055)[i],.415,.71,0,-15,56,1061,.001,.166)
    cut(m,crush,(38.036,27.345)[i],.378,.749,.016,-10,118,4170)
    cut(m,scatter,(6.074,2.324)[i],.36,.855,.11,1,445,6250)

score=[(shortStop,2,235),(longStop,2,315),(lipStop,2,325),
       (shortHit,3,355),(longHit,3,425),(lipHit,3,605),
       (shortWind,3,365),(longWind,3,465),(lipWind,3,605),
       (support,2,415),(split,3,215),(free,2,415),
       (shortIce,3,315),(longIce,3,425),(lipIce,2,605),
       (shortSnow,3,285),(longSnow,3,385),(lipSnow,2,485)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(180031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'icicle.pcm')
