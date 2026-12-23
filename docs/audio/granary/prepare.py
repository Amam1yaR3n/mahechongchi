"""Raised millet granary. Sliding hatch, tied thatch, timber and two independent spills."""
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

grass,dry,sugar,latch,lock=map(read,[319206,437356,98794,532787,330635])
oak,split,plank,creak,beam,stone=map(read,[676730,467014,589866,502511,675967,369981])
leaves,rice,cane,ply,rope=map(read,[59315,264123,108274,518791,234863])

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

def board(m,i,at,db,rate):
    cut(m,plank,(.658,2.888,5.372,8.463,10.761)[i],.217,rate,at,db,112,3915,.001,.088)

def catch(m,i,at,db,rate):
    cut(m,lock,(43.391,44.096,45.125)[i],.16,rate,at,db,267,5565,.001,.07)
    ring(m,at+.005,rate*(613,599,643)[i],db-15,.047)

def bolt(m,i,at,db,rate):
    cut(m,latch,(1.833,9.201,4.069)[i],.217,rate,at,db+(-3,-6,3)[i],109,4195,.001,.089)

def sheaf(m,i,at,db,rate):
    cut(m,grass,(1.312,1.982,1.789)[i],.232,rate,at,db+19,198,4761,.004,.107)
    cut(m,leaves,(1.396,1.689,2.084)[i],.26,rate,at+.007,db+11,239,6084,.006,.115)
    cut(m,dry,(2.582,2.939,3.224)[i],.242,rate*.77,at+.021,db+8,466,5615,.025,.103)

def twine(m,i,at,db,rate):
    cut(m,rope,(3.227,8.166,2.427)[i],.217,rate,at,db+22,241,4612)
    cut(m,cane,(.343,6.661,7.277)[i],.123,rate,at+.024,db-16,428,4997)

def gate(m,g,i):
    pole(m,1+i,.002,-11,.89)
    catch(m,i,.008,1,.866)
    bolt(m,i,0,-8,.831)

def post(m,g,i):
    pole(m,3+i,0,-9,.702)
    knock(m,.006,93+4*i,-11,.05)
    cut(m,stone,(.48,4.591)[i],.126,.696,.019,-12,180,2570)

def deck(m,g,i):
    pole(m,7-i,0,-8,.771)
    board(m,i,.021,-10,.72)
    knock(m,.01,143+7*i,-15,.045)

def wall(m,g,i):
    pole(m,i+2,0,-9,.894)
    cut(m,creak,(.024,.251)[i],.215,.83,.016,1,202,3618)
    ring(m,.017,397-18*i,-21,.062)

def sign(m,g,i):
    board(m,3+i,0,-10,.94)
    knock(m,.004,237+11*i,-12,.034)
    ring(m,.017,664+27*i,-21,.038)

def spout(m,g,i):
    pole(m,5+i,0,-10,1.06)
    bolt(m,1+i,.014,-9,.714)
    knock(m,.005,174-8*i,-12,.052)

def straw(m,g,i):
    sheaf(m,i,0,0,.864+.108*i)
    knock(m,.007,133+7*i,-15,.031)

def knot(m,g,i):
    twine(m,i,0,3,.907)
    sheaf(m,2-i,.018,-5,1.22)
    knock(m,.004,204+9*i,-12,.037)

def fill(m,g,i):
    cut(m,rice,(5.393,10.566)[i],.227,.458,0,12,163,4624,.011,.086)
    breath(m,g,0,.151,-8,132,1181,.009)
    knock(m,.003,121+10*i,-15,.024)

score=[(gate,2,286),(post,2,307),(deck,2,294),(wall,2,306),(sign,2,244),
       (spout,2,278),(straw,2,311),(knot,2,271),(fill,2,257)]

def fracture(m,i,at,db,rate,span=.38):
    cut(m,split,(12.831,27.046,45.413)[i],span,rate,at,db,98,4561,.001,.136,-.146)

def pull(m,g,i):
    catch(m,i,0,0,.91)
    bolt(m,i,.018,-8,.833)
    fracture(m,i,.035,-10,1.17,.219)
    board(m,i+1,.079,-10,.937)
    cut(m,creak,.208,.238,.916,.067,2,207,3824)

def unlatch(m,g,i):
    breath(m,g,0,.33,-8,154,1345,.043)
    cut(m,creak,(.002,.213,.446)[i],.221,.819,.009,3,154,2845)
    catch(m,i,.048,-1,.727)
    bolt(m,i,.077,-6,.811)
    board(m,i+2,.119,-9,.784)

def strip(m,g,i):
    twine(m,i,0,4,1.06)
    sheaf(m,i,.009,-1,.839)
    fracture(m,i,.051,-11,1.11,.222)
    cut(m,dry,(2.587,3.127,5.45)[i],.352,.594,.113,(7,6,3)[i],284,4301,.042,.143,-.124)
    breath(m,g,.024,.341,-13,125,956,.072)

def billow(m,g,i):
    breath(m,g,0,.487,-7,96,933,.062)
    cut(m,dry,(2.541,3.158,5.374)[i],.48,.62,.011,(7,6,4)[i],175,4860,.043,.189,-.167)
    twine(m,i,.055,3,.874)
    sheaf(m,i,.103,-2,.757)
    breath(m,g,.142,.361,-14,698,3180,.111)

def frame(m,g,i,at,db):
    fracture(m,i,at,db-6,.782,.427)
    knock(m,at+.01,78+4*i,db-12,.064)
    cut(m,ply,(14.961,2.271,10.21)[i],.356,.744,at+.052,db+(-10,-12,-12)[i],109,4678,.002,.17)
    cut(m,creak,(.013,.235,.422)[i],.271,.564,at+.094,db+2,179,2356,.008,.122)
    pole(m,5+i,at+.129,db-12,.67)
    cut(m,beam,(15.672,24.45,29.889)[i],.444,.751,at+.136,db-6,68,2212,.067,.194)
    fracture(m,(i+1)%3,at+.195,db-11,.679,.315)

def collapse(m,g,i):
    frame(m,g,i,0,0)
    breath(m,g,.041,.444,-12,94,826,.122)

def blast(m,g,i):
    breath(m,g,0,.537,-7,90,1190,.053)
    cut(m,creak,.008,.224,.901,.003,-2,170,3218)
    frame(m,g,i,.046,-1)
    breath(m,g,.193,.42,-14,306,1707,.094)

score.extend([(pull,3,352),(unlatch,3,413),(strip,3,511),(billow,3,557),
              (collapse,3,631),(blast,3,689)])

# A stream exiting a narrow chute gathers into a pile at 0.49 s.
# The higher, wider collapse rains down later and ends sooner.
def millet(m,g,i,full,reduced):
    n=m.shape[1]
    t=np.arange(n)/sr
    peak=(.89 if full else .53)
    end=n/sr
    rise=np.clip((t-peak+.19)/.22,0,1)
    tail=np.clip((end-t)/(.46 if full else .61),0,1)
    body=(.41+.59*rise)*tail**1.3
    grain=np.zeros(n)
    # Small, non-periodic ticks on timber and on the growing grain bed.
    for start in g.integers(0,n-740,int(end*(1850 if full else 1130))):
        u=np.arange(720)/sr
        f=g.uniform(865,4210)*(1-.27*rise[start])
        w=g.uniform(.18,1)**2
        a=np.exp(-u*g.uniform(640,1540))
        grain[start:start+len(u)]+=w*a*(np.sin(2*np.pi*f*u)+.74*g.normal(size=len(u)))
    put(m,band(grain,225,5710)*body,0,-19 if full else -19.5,.012,.072)
    # Slow down the real rice to bring its individual grains forward.
    x=ak.timeline(end)
    cut(x,rice,((17.175,21.266) if full else (3.27,24.35))[i],
        end,.39+.044*i,0,6 if full else 5,411,4934,.02,.127,-.017)
    cut(x,sugar,((12.338,26.983) if full else (3.683,14.167))[i],
        end,.78,0,6,282,3502,.045,.144,-.028)
    put(m,x[0]*body,0,0,.003,.113)
    impact=peak-(.074 if reduced else 0)
    breath(m,g,impact-.1,.43 if full else .28,-12 if full else -17,112,719,.092)
    knock(m,impact,91+6*i if full else 188+13*i,-17 if full else -22,.052 if full else .032)

def pour(m,g,i):
    millet(m,g,i,False,False)

def trickle(m,g,i):
    millet(m,g,i,False,True)

def spill(m,g,i):
    millet(m,g,i,True,False)

def scatter(m,g,i):
    millet(m,g,i,True,True)

score.extend([(pour,2,2140),(trickle,2,1520),(spill,2,1680),(scatter,2,1420)])

def gateDrop(m,g,i):
    board(m,i+2,0,(-4,-9,-9)[i],.714)
    bolt(m,i,.011,-9,.682)
    catch(m,i,.037,-5,.837)
    knock(m,.004,121+6*i,-12,.046)

def postDrop(m,g,i):
    cut(m,stone,(4.59,9.522,13.157)[i],.194,.665,0,-6,91,4459)
    pole(m,5+i,.012,-10,.647)
    knock(m,.007,88+7*i,-11,.045)

def deckDrop(m,g,i):
    pole(m,i+2,0,-9,.622)
    board(m,i+1,.026,-11,.696)
    knock(m,.008,98+8*i,-13,.063)
    cut(m,beam,(17.858,21.721,30.01)[i],.23,.875,.027,-9,79,2417,.014,.114)

def wallDrop(m,g,i):
    board(m,4-i,0,(-9,-9,-4)[i],.626)
    fracture(m,i,.012,-10,.85,.25)
    pole(m,i+2,.032,-11,.717)
    ring(m,.008,312+14*i,-18,.058)

def signDrop(m,g,i):
    board(m,i+1,.001,(-9,-5,-9)[i],1.06)
    knock(m,.003,192+16*i,-12,.035)
    ring(m,.011,531+13*i,-19,.041)

def spoutDrop(m,g,i):
    pole(m,i+5,.002,-9,.782)
    bolt(m,i,.017,-9,.612)
    ring(m,.031,329+17*i,-17,.053)

def strawDrop(m,g,i):
    sheaf(m,i,0,-1,.713+.028*i)
    knock(m,.005,112+7*i,-13,.042)
    cut(m,dry,(2.578,3.174,5.437)[i],.287,.76,.038,(7,8,3)[i],208,4952,.012,.166)
    breath(m,g,.018,.268,-16,114,1123,.042)

def knotDrop(m,g,i):
    sheaf(m,i,0,-4,1.073)
    twine(m,i,.001,-1,.758)
    knock(m,.002,181-7*i,-13,.03)

score.extend([(gateDrop,3,302),(postDrop,3,284),(deckDrop,3,344),(wallDrop,3,317),
              (signDrop,3,238),(spoutDrop,3,277),(strawDrop,3,358),(knotDrop,3,262)])

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(320031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'granary.pcm')
