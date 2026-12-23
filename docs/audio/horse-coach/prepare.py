"""Horse-drawn street coach. Contact, carriage loss, road impacts and the fleeing horse."""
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

bag,belt,plank,snap,thud,chain=map(read,[435534,234863,589866,569694,215162,387240])
oak,clutter,ply,twig,creak=map(read,[676730,349273,518791,400653,502511])
cart,harness,clop,snort,nicker,whinny,call=map(read,[538438,475481,564628,437111,861234,59569,437110])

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
    # Keep the metal tongue and the short trailing loop. Trim before the next buckle.
    cut(m,harness,(9.434,42.016,142.326,71.14)[i],.251,rate,at,db+21,632,7480,.003,.072)
    cut(m,chain,(.147,1.832,2.843,4.926)[i],.181,rate*1.24,at+.027,db-18,2536,7510,.008,.076)

def timber(m,i,at,db,rate=1):
    cut(m,oak,(1.028,3.003,5.001,6.511,8.003,10.022)[i],.234,rate,at,db,64,3920,.002,.109)

def rim(m,at,f,db):
    t=np.arange(round(.196*sr))/sr
    phase=2*np.pi*f*t
    tone=sum(a*np.sin(phase*k)*np.exp(-b*t) for a,k,b in
             [(.41,1,21),(.34,1.046,19),(.22,2.78,34),(.17,4.33,45)])
    put(m,tone,at,db,.001,.046)

def cab(m,g,i):
    timber(m,i,0,(-5,-8)[i],(.91,.84)[i])
    cut(m,creak,(.023,.267)[i],.239,.715,.026,2,332,3421,.004,.079)
    cut(m,cart,(13.421,12.384)[i],.193,.778,.042,-4,204,4487)

def seat(m,g,i):
    leather(m,i,0,-1,.853)
    timber(m,i+3,0,-10,1.3)
    cut(m,twig,(.121,1.286)[i],.145,1.07,.006,-7,622,4210)

def driver(m,g,i):
    cut(m,thud,0,.161,.88,.003,-8,88,1263)
    cut(m,bag,(12.01,.924)[i],.216,1.02,0,26,193,3610)
    breath(m,g,.024,.191,-13,311,2617,.022)
    cut(m,belt,(8.197,15.206)[i],.22,.884,.036,18,496,5817)

def rear(m,g,i):
    bark(m,(0,2)[i],0,-4,.652)
    knock(m,.005,(138,156)[i],-13)
    rim(m,.009,(582,617)[i],-16)
    cut(m,clutter,.407,.212,.684,.028,-13,175,2853)

def front(m,g,i):
    bark(m,(3,1)[i],0,-9,1.075)
    knock(m,.004,(251,267)[i],-11,.026)
    rim(m,.012,(864,806)[i],-15)
    cut(m,cart,(12.38,14.531)[i],.16,1.18,.021,-5,281,4601)

def shaft(m,g,i):
    bark(m,(0,2)[i],0,-4,1.28)
    knock(m,0,(338,364)[i],-13,.019)
    cut(m,belt,(3.227,8.165)[i],.182,1.27,.018,23,356,5278)
    tack(m,i,.011,1,1.11)

def horse(m,g,i):
    cut(m,thud,0,.201,.781,0,-8,55,1230)
    leather(m,2-i,.006,-1,.871)
    tack(m,2+i,.014,-4)
    cut(m,snort,(2.068,8.521)[i],.268,1.086,.031,(2,-8)[i],173,3515,.026,.137)

def muzzle(m,g,i):
    leather(m,i,0,1,1.19)
    tack(m,i,.012,-1,1.13)
    cut(m,snort,(4.315,6.152)[i],.356,(1.12,1.085)[i],.018,(-3,-7)[i],137,4917,.029,.129)
    cut(m,nicker,.197,.268,.933,.043,-4,168,2393,.031,.115)

def release(m,i,at,db,rate):
    cut(m,snap,(.607,1.162,.611)[i],.174,rate,at,db-3,184,6482)
    cut(m,ply,(2.274,10.21,14.966)[i],.264,rate*.762,at+.024,db+(-9,-11,-6)[i],122,5184)
    cut(m,belt,(15.208,13.854,6.878)[i],.256,1.23,at+.049,db+23,381,5571)
    tack(m,i,at+.091,db,.89)

def hit(m,g,i):
    timber(m,2+i,0,-8,(.91,.828,1.027)[i])
    release(m,i,.014,(-1,-1,1)[i],(1.12,.976,1.194)[i])
    cut(m,clutter,.424,.301,(.763,.607,.688)[i],.091,-14,148,4600)
    cut(m,cart,(6.337,12.371,13.432)[i],.319,.898,.149,-4,140,6382,.011,.139,-.159)
    rim(m,.112,437+34*i,-16)

def blast(m,g,i):
    breath(m,g,0,.36,-9,107,1241,.063)
    cut(m,cart,(12.33,13.418,14.457)[i],.276,1.071,0,-2,178,4485)
    release(m,2-i,.049,0,(.843,.972,.783)[i])
    cut(m,clutter,.407,.376,.842,.117,-12,84,4573)
    cut(m,creak,(.07,.219,.328)[i],.306,.697,.216,1,226,3345,.014,.105)
    rim(m,.142,549-31*i,-15)

def axle(m,g,i):
    timber(m,(1,4,5)[i],0,-10,(.731,.82,.778)[i])
    cut(m,cart,(9.1,6.371,12.584)[i],.321,.741,.007,1,187,5851,.002,.121,-.22)
    cut(m,creak,(.003,.146,.33)[i],.27,.75,.044,3,213,4084)
    cut(m,clutter,.431,.204,.963,.048,-15,112,4388)
    tack(m,i,.078,-5,.915)

def bounce(m,g,i):
    bark(m,(1,3,4)[i],0,-9,(.914,.791,.86)[i])
    knock(m,.006,(173,157,162)[i],-11,.028)
    rim(m,.009,(566,589,536)[i],-13)
    cut(m,cart,(14.535,15.061,12.626)[i],.235,.917,.024,-4,301,5780)

def settle(m,g,i):
    cut(m,clutter,(.431,.618)[i],.339,(.891,.763)[i],0,-10,128,3861)
    knock(m,.007,(242,214)[i],-13,.026)
    rim(m,.014,(721,681)[i],-17)
    cut(m,cart,(12.37,13.394)[i],.263,1.174,.063,-6,193,5541)
    cut(m,chain,(1.836,2.828)[i],.246,.764,.089,-17,906,5853)

def hoof(m,g,i):
    # Cut one isolated strike per leg. The diagonal partner plants just behind it.
    cut(m,clop,(2.517,4.068,5.706,6.836,7.396,3.335)[i],.068,1,0,-4,113,6154,.0008,.017)
    cut(m,clop,(7.636,6.517,1.209,8.448,4.484,6.187)[i],.064,.933,
        (.031,.025,.029,.027,.026,.032)[i],-6,179,5135,.0009,.018)
    knock(m,.007,(212,193,227,195,223,206)[i],-15,.016)
    cut(m,cart,(12.428,14.564,13.5,6.416,9.127,12.654)[i],.139,1.034,.008,-6,452,6230,.001,.064)

def whicker(m,g,i):
    # Short startled calls. Exclude the slate at the beginning of the field recordings.
    if i==0:
        cut(m,whinny,3.347,.736,.975,0,-8,170,5138,.018,.091)
    elif i==1:
        cut(m,call,10.732,1.335,1.166,0,-6,169,4912,.022,.139)
    else:
        cut(m,whinny,5.022,.578,.86,0,-5,163,4319,.026,.182)
    tack(m,i,0,-5,.982)
    breath(m,g,0,.221,-14,302,1657,.031)

score=[(cab,2,280),(seat,2,255),(driver,2,265),(rear,2,250),
       (front,2,225),(shaft,2,265),(horse,2,315),(muzzle,2,380),
       (hit,3,475),(blast,3,525),(axle,3,335),(bounce,3,265),
       (settle,2,345),(hoof,6,150),(whicker,3,1360)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(200031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'horse-coach.pcm')
