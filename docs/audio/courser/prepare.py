"""Ancient courser. Bridle, brass stirrups, a three-beat canter and a jumping horse."""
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

bag,belt,thud,chain,fur=map(read,[435534,234863,215162,387240,504626])
stone,clop,harness=map(read,[479756,564628,475481])
snuffle,blow,whuff,call,nicker,neigh=map(read,[475483,538697,437111,416873,861234,59569])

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

def leather(m,i,at,db,rate):
    cut(m,bag,(.924,6.664,12.009)[i],.231,rate,at,db+23,68,2830,.0008,.065)
    cut(m,belt,(3.232,8.18,2.422)[i],.23,.81*rate,at+.017,db+22,382,5940,.012,.078)

def tack(m,i,at,db,rate=1):
    # Keep the metal tongue and the short trailing loop. Trim before the next buckle.
    cut(m,harness,(9.434,42.016,142.326,71.14)[i],.251,rate,at,db+21,632,7480,.003,.072)
    cut(m,chain,(.147,1.832,2.843,4.926)[i],.181,rate*1.24,at+.027,db-18,2536,7510,.008,.076)

def brass(m,at,hz,db,damp=1):
    t=np.arange(round(.237*sr))/sr
    tone=sum(a*np.sin(2*np.pi*hz*k*t)*np.exp(-b*t*damp) for a,k,b in
             [(.53,1,19),(.24,1.025,16),(.33,2.46,26),(.14,3.84,29)])
    put(m,tone,at,db,.0006,.044)

def horse(m,g,i):
    cut(m,thud,0,.174,(.863,.946)[i],0,(-8,-6)[i],71,1472)
    cut(m,fur,(.415,1.118)[i],.182,1.14,.003,-13,127,2203)
    breath(m,g,.014,.194,-16,312,1816,.024)
    if i:cut(m,whuff,2.083,.302,1.047,.021,1,136,4186,.019,.114)
    else:cut(m,snuffle,.009,.328,.935,.028,-6,116,3290,.015,.127)

def horseTail(m,g,i):
    cut(m,fur,(1.069,.371)[i],.271,1.271,0,-12,636,6723,.006,.111)
    breath(m,g,0,.295,-10,1263,4836,.034)
    breath(m,g,.062,.19,-13,392,4764,.029)

def horseLeg(m,g,i):
    cut(m,bag,(12.006,.924)[i],.152,1.184,0,23,223,3522)
    knock(m,.004,241+22*i,-13,.018)
    cut(m,clop,(3.337,6.832)[i],.077,.839,.011,-13,371,3875,.003,.023)

def horseHoof(m,g,i):
    cut(m,stone,(8.336,11.271)[i],.138,1.048,0,-4,327,5382,.002,.057)
    knock(m,.005,327+33*i,-12,.019)
    brass(m,.007,1047+115*i,-23)

def horseSaddle(m,g,i):
    leather(m,i,0,(2,-2)[i],(.824,.899)[i])
    cut(m,belt,(13.843,15.19)[i],.213,1.175,.048,21,214,4324,.007,.082)
    tack(m,i,.034,-5,.877)

def horseStirrup(m,g,i):
    tack(m,2+i,0,-2,1.037)
    brass(m,.012,853+131*i,-18)
    brass(m,.058,1131-64*i,-23)
    cut(m,belt,(8.192,3.239)[i],.177,1.145,.009,22,424,5292)

def horseMuzzle(m,g,i):
    cut(m,blow,(.184,1.754)[i],.355,1.013,0,-1,163,4129,.017,.111)
    cut(m,nicker,.203,.255,.912,.008,-9,174,1876,.014,.082)
    breath(m,g,0,.23,-17,499,2712,.021)

def horseBridle(m,g,i):
    cut(m,belt,(2.432,8.18)[i],.22,1.076,0,21,231,5678)
    tack(m,1-i,.009,1,1.235)
    brass(m,.03,1378-142*i,-23)
    cut(m,whuff,(6.261,4.386)[i],.217,1.082,.048,-10,327,4193,.024,.091)

contacts=[(horse,365),(horseTail,300),(horseLeg,165),(horseHoof,245),
          (horseSaddle,295),(horseStirrup,260),(horseMuzzle,365),(horseBridle,275)]

def plant(m,index,at,db,rate):
    # One close hoof edge and a short reflection from the street.
    cut(m,clop,(3.727,6.515,3.335,2.516,7.634,5.307)[index],.071,rate,at,db-6,118,5894,.001,.021)
    cut(m,stone,(7.989,8.953,9.464,9.985,10.294,11.272)[index],.122,rate*.974,at+.003,db-6,142,4561,.002,.048)
    knock(m,at+.004,(174,192,221,246,204,187)[index],db-12,.021)
    knock(m,at+.009,(438,459,516,537,497,474)[index],db-18,.01)

def horseHindDrop(m,g,i):
    plant(m,i,0,1,.882)

def horsePairDrop(m,g,i):
    plant(m,4+i,0,-1,.968)
    plant(m,1-i,.022,-2,1.113)
    tack(m,i,.009,-9,.947)

def horseForeDrop(m,g,i):
    plant(m,2+i,0,1,1.066)
    brass(m,.011,1083-121*i,-31,2.4)

contacts.extend([(horseHindDrop,145),(horsePairDrop,275),(horseForeDrop,255)])

def hit(m,g,i):
    cut(m,thud,0,.176,.865+.053*i,0,-5,61,1616)
    cut(m,fur,(1.116,.417)[i],.204,.957,0,-11,144,3493)
    cut(m,bag,(.92,6.662)[i],.252,.817,.007,23,81,2056)
    tack(m,2-i,.058,-3,1.038)
    breath(m,g,.01,.269,-14,179,2291,.026)
    cut(m,call,(.774,5.882)[i],.618,(1.089,.98)[i],.042,(-4,-6)[i],172,4495,.024,.114)

def lift(m,g,i):
    breath(m,g,0,.415,-9,121,1118,.046)
    breath(m,g,.003,.366,-15,783,4354,.068)
    cut(m,belt,(15.208,8.172)[i],.219,.871,0,21,282,4519)
    tack(m,i,.037,-1,.91)
    if i:
        cut(m,neigh,.814,.891,1.042,.061,-10,196,4291,.038,.155,-.046)
    else:
        cut(m,call,16.39,.973,1.134,.04,-10,151,4392,.045,.135,-.066)

def landing(m,g,i,pair):
    plant(m,3-i,0,0,.926 if pair else .994)
    if pair:plant(m,4+i,.033,-2,.796)
    cut(m,thud,0,.182,.821+.061*i,.003,-8,51,1134)
    cut(m,bag,(12.009,.92)[i],.263,.925,.015,20,83,2771)
    tack(m,3-i,.061,-7,.94)
    cut(m,whuff,(4.345,8.412)[i],.328,1.04,.079,-9,169,3201,.042,.103)

def land(m,g,i):
    landing(m,g,i,False)

def diagonal(m,g,i):
    landing(m,g,i,True)

def warning(m,g,i):
    breath(m,g,0,.211,-14,463,2642,.021)
    tack(m,1+i,0,-10,1.142)
    if i:
        cut(m,blow,7.741,.597,.944,.026,-7,122,4319,.031,.122)
    else:
        cut(m,blow,5.002,.574,1.02,.059,-2,153,4092,.026,.135)
    cut(m,nicker,.146,.368,.89+.15*i,.036,-10,114,1622,.027,.114)

reactions=[(hit,670),(lift,1020),(land,415),(diagonal,415),(warning,645)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(280031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

def pair(fn,ms):
    return np.concatenate([render(fn,i,ms) for i in range(2)])

if __name__=='__main__':
    for fn,ms in contacts:
        pair(fn,ms).tofile(src/'contacts'/(fn.__name__+'.pcm'))
    if reactions:
        np.concatenate([pair(fn,ms) for fn,ms in reactions]).tofile(src/'wildlife/courser.pcm')
