"""Industrial tip wagon. Buffer, pivot, hopper, loose coal and rail impacts."""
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

forge,cage,chip,drum,gate,crank,steel,chain,rocks=map(read,[395876,504156,746473,556708,570004,453333,245714,387240,567251])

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

# Short flange tones with inharmonic partials. A full hopper damps the ring.
def ring(m,at,f,db,decay):
    t=np.arange(round(decay*6*sr))/sr
    x=sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-b*t/decay) for a,k,b in
          [(.4,1,1),(.27,1.13,1.24),(.19,2.79,1.3),(.13,5.42,2.1),(.07,7.31,3)])
    put(m,x,at,db,.00065,.022)

def iron(m,i,at,db,rate):
    cut(m,forge,[5.821,17.601,17.335][i],.185,rate,at,db,86,4960,tail=.083)
    ring(m,at+.007,[477,530,428][i],db-5,.061)

def grains(m,i,at,db,rate):
    cut(m,chip,[.061,.279,.362,.465][i],.14,rate,at,db,195,5730,tail=.051)
    cut(m,rocks,[.094,1.516,.695,2.12][i],.178,rate*1.23,at+.008,db-7,173,4860,tail=.09)

def buffer(m,g,i):
    iron(m,i,0,-5,.76+.09*i)
    knock(m,.002,98+9*i,-8,.043)
    cut(m,gate,.051,.24,.88,.023,-10,112,1580,tail=.113)
    cut(m,chain,.14,.182,.77+.05*i,.04,-6,740,6240)
    ring(m,.064,319-21*i,-13,.075)

def pivot(m,g,i):
    cut(m,cage,0,.194,1.11-.13*i,0,-7,287,4730)
    knock(m,.003,146-17*i,-10,.025)
    ring(m,.002,625+63*i,-12,.074)
    cut(m,chain,1.8,.154,.76,.03,-8,450,6350)

def hopper(m,g,i):
    cut(m,drum,[.633,.858][i],.226,1.06+.15*i,0,-9,141,2900,tail=.124)
    knock(m,.005,119-15*i,-10,.027)
    grains(m,i,.016,-4,.85)
    ring(m,.002,364+20*i,-16,.026)

def hollow(m,g,i):
    cut(m,drum,[.401,.858][i],.337,.92+.05*i,0,[-3,-7][i],87,5200,tail=.139)
    ring(m,.009,272+29*i,-11,.097)
    knock(m,.001,132+6*i,-12,.034)

def load(m,g,i):
    grains(m,i,0,[-2,0][i],.83+.12*i)
    knock(m,.007,143+25*i,-11,.024)
    cut(m,forge,6.913,.19,.82+.06*i,.024,-4,253,4200,tail=.084)
    grains(m,3-i,.068,-8,.99)

# The turn, lip and return are separate events. A second strike can leave the
# hinge tilted and send only the last course of stones over the moving rim.
def turn(m,i,at,db):
    cut(m,crank,.761+.047*i,.279,.81+.077*i,at,db-3,175,2310,.036,.108,-.15)
    cut(m,chain,[1.8,2.71,3.65][i],.225,.69,at+.021,db+4,382,5320,.009,.085)
    cut(m,steel,1.014+.12*i,.238,.79,at+.016,db+4,236,3510,.035,.089,-.21)

def tip(m,g,i):
    cut(m,forge,1.418,.195,.82+.12*i,0,-6,167,4360)
    turn(m,i,.044,-9)
    cut(m,drum,.401,.174,.91,.017,-9)
    ring(m,.017,516+39*i,-18,.048)

def sweep(m,g,i):
    grains(m,i,0,-1,.82+.08*i)
    breath(m,g,0,.223,-8,134,1210,.016)
    knock(m,.001,145-13*i,-11)
    turn(m,i,.051,-11)
    cut(m,forge,3.901,.204,.88,.044,-5,231,4090)

def fan(m,g,i):
    breath(m,g,0,.297,-4,103,1190,.04)
    cut(m,forge,3.944+.019*i,.247,.86,.016,-6,147,3650,.026,.088,.23)
    turn(m,i,.064,-10)
    ring(m,.038,487-28*i,-14,.072)

def pour(m,g,i):
    cut(m,rocks,[.02,.48,1.47][i],.375,[1.2,1.03,1.12][i],0,-7,297,4930,.012,.116,.26)
    grains(m,i,.007,-5,1)
    cut(m,cage,0,.226,.84,.078+.036*i,-15,310,4820)
    cut(m,forge,6.776,.305,.83+.1*i,.041,-4,183,4420,.029,.112)
    grains(m,3-i,.203,-8,1.1)

def latch(m,g,i):
    iron(m,2-i,0,-6,1.13)
    cut(m,cage,0,.217,1.33-.22*i,.029,-10,394,4630)
    cut(m,chain,2.77,.163,.92,.094,-6,476,6420)
    ring(m,.048,373+37*i,-16,.057)

def coal(m,g,i):
    grains(m,i,0,[-2,0,1,-1][i],.66+.074*i)
    knock(m,.003,156+17*i,-10,.027)
    cut(m,rocks,[.3,.69,1.236,1.792][i],.201,.83+.16*i,.02,-10,196,3810,tail=.1)
    grains(m,3-i,.063+.008*i,-6,1.04)

def bounce(m,g,i):
    cut(m,chip,[.061,.257,.363][i],.162,1.15-.14*i,0,0,205,5310)
    knock(m,.002,239-19*i,-14,.017)
    cut(m,rocks,[.626,1.41,2.16][i],.123,1.23,.014,-10,325,5820,tail=.076)

def rails(m,i,at,db,rate):
    cut(m,steel,.195,.288,rate,at,db,248,5650,tail=.144)
    cut(m,gate,.053,.337,rate+.12,at+.012,db+1,71,1900,tail=.135)
    ring(m,at+.013,389+32*i,db-1,.107)
    cut(m,chain,3.628,.247,rate,at+.075,db+2,590,6070,tail=.106)

def derail(m,g,i):
    cut(m,forge,[46.544,.995,17.603][i],.325,.82+.08*i,0,[-10,-8,-4][i],71,3820,tail=.166)
    knock(m,.002,83-4*i,-5,.057)
    rails(m,i,.017+.009*i,-10,.71+.07*i)
    cut(m,steel,1.063,.31,.81,.108,-4,236,4250,.045,.12,-.19)
    cut(m,crank,.855,.273,1.17,.146,-14,421,3300,.038,.134,-.43)

def blast(m,g,i):
    breath(m,g,0,.409,-3,88,935,.052)
    cut(m,forge,3.879+.044*i,.249,1.12,0,-5,231,3680,.014,.092)
    knock(m,.06,75+8*i,-6,.056)
    rails(m,i,.058,-8,.78+.06*i)
    cut(m,drum,.64,.281,.84+.05*i,.079,-8,83,2570,tail=.123)
    cut(m,steel,1.59,.333,.91+.09*i,.132,-4,326,4530,.041,.155,-.31)

def crash(m,g,i):
    knock(m,0,71+6*i,-4,.068)
    cut(m,gate,.044,.388,.74+.11*i,0,-6,65,2660,tail=.207)
    cut(m,forge,[.997,46.544,5.822][i],.306,.82+.05*i,.022,[-9,-11,-4][i],85,3950,tail=.123)
    cut(m,drum,.857,.251,.72+.08*i,.04,-10,112,2510,tail=.154)
    cut(m,steel,1.664,.325,.83,.091,-5,182,4640,.013,.15,-.28)
    ring(m,.014,311+33*i,-14,.082)

def settle(m,g,i):
    iron(m,i,0,-7,.88)
    cut(m,steel,1.16,.253,.77+.1*i,.005,-6,230,3320,tail=.132)
    cut(m,drum,.63,.204,.96,.02,-12,113,2900,tail=.089)
    knock(m,.002,94+i*9,-9,.039)
    ring(m,.073,362+35*i,-18,.053)

score=[(buffer,2,285),(pivot,2,265),(hopper,2,245),(hollow,2,345),(load,2,255),
       (tip,2,340),(sweep,2,350),(fan,3,365),(pour,3,425),(latch,2,295),(coal,4,270),(bounce,3,175),
       (derail,3,465),(blast,3,500),(crash,3,440),(settle,2,295)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(220031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'coal-wagon.pcm')
