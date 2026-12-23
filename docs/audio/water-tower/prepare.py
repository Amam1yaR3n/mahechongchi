"""Industrial water tower. Copper feed pipe, braced steel, tank rupture and discharge."""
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

stream,drips,pipe,rod,bell,bend,rattle,body,crash,slab,flush,wave,surge,splash=map(read,[648946,776548,133101,188206,244983,556714,51044,218888,40158,859154,161717,442773,469608,436792])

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

def clang(m,i,at,db,rate):
    cut(m,rod,[28.135,29.248,31.737][i],.234,rate,at,db,183,5210,tail=.103)
    ring(m,at+.009,[460,548,517][i],db-4,.085)

def copper(m,g,i):
    cut(m,pipe,[1.534,2.121][i],.246,.79+.1*i,0,-4,322,4910)
    knock(m,.003,183+23*i,-10,.028)
    ring(m,.004,726-75*i,-12,.066)
    cut(m,drips,[.231,4.067][i],.166,1.07,.042,11,234,3470)

def upright(m,g,i):
    cut(m,bell,0,.235,.91+.06*i,0,-10,134,4800,tail=.112)
    knock(m,.001,108-9*i,-9,.041)
    ring(m,.008,325+31*i,-13,.078)
    cut(m,rattle,.881,.155,.79,.037,-8,325,3800)

def shell(m,g,i):
    cut(m,body,1.038,.313,.74+.09*i,0,-10,72,2830,tail=.154)
    knock(m,.007,91-8*i,-9,.054)
    ring(m,.002,201+25*i,-16,.069)
    cut(m,flush,[3.78,6.07][i],.285,.88,.036,-7,105,2580,.029,.143,-.24)

def roof(m,g,i):
    clang(m,i,.001,-6,1.04+.08*i)
    cut(m,rattle,[.05,.295][i],.215,.96,.006,-10,332,4500,tail=.094)
    knock(m,.002,159+23*i,-12,.024)
    ring(m,.011,819-69*i,-16,.073)

def split(m,g,i):
    cut(m,pipe,[1.534,1.729,2.121][i],.22,.92+.07*i,0,-4,280,6030)
    cut(m,rattle,[.05,.288,2.271][i],.235,1.13,.006,-8,194,5980)
    knock(m,.003,131-7*i,-8,.029)
    ring(m,.011,581+53*i,-14,.075)
    breath(m,g,.009,.273,-7,825,5920,.033)

def snap(m,g,i):
    cut(m,bell,0,.253,.79+.09*i,0,-7,120,4360)
    knock(m,.003,99-8*i,-7,.043)
    clang(m,i,.018,-9,.82-.05*i)
    cut(m,bend,.337+.11*i,.413,1.18,.045,12,237,3260,.053,.194,-.41)
    cut(m,rattle,.228,.235,.78,.032,-10,158,4850)

def pipeWind(m,g,i):
    breath(m,g,.001,.31,-4,208,2060,.036)
    ring(m,.016,667-68*i,-14,.054)
    cut(m,pipe,[1.534,2.121][i],.193,1.01,.041,-3,231,5510)
    cut(m,rattle,[.052,2.28][i],.26,1.18,.04,-8,238,3950,tail=.136)

def legWind(m,g,i):
    breath(m,g,0,.349,-4,131,1320,.038)
    cut(m,bend,.364+.2*i,.419,1.33,.009,12,162,4250,.026,.14,-.55)
    clang(m,i+1,.048,-6,.87+.1*i)
    cut(m,bell,0,.221,.97,.064,-9,129,3230)
    knock(m,.051,103-9*i,-9,.048)

# Pressure at the break, then the leading water strikes the street after
# a 2.26 metre fall. Keep the final falling slug after the shutoff at 4.1 s.
def jet(m,g,i):
    flight=(1.74+np.sqrt(1.74**2+36*2.26))/18
    cut(m,stream,2.1+5.3*i,4.1,1.29,0,-9,1112,6830,.018,1.125,-.32)
    breath(m,g,0,.378,-6,456,5370,.014)
    cut(m,splash,.015,.447,.95,flight,-11,141,5630,.009,.274)
    cut(m,stream,.45+6.3*i,4.1,1.05+.089*i,flight,-3,191,4380,.056,.83,-.19)
    cut(m,flush,3.417+1.41*i,3.57,.94,flight+.023,-16,174,1580,.134,1.86,-.33)
    for k,t in enumerate([3.64,3.911,4.184,4.39,4.57]):
        cut(m,drips,[.219,4.07][(k+i)%2],.181,.8+g.random()*.44,t,10-.91*k,211,4200)

def pipeFall(m,g,i):
    cut(m,pipe,[1.535,1.73][i],.333,.74+.09*i,0,0,325,5320,tail=.136)
    cut(m,rod,[31.738,28.131][i],.233,.94,.007,-9,306,4820)
    knock(m,.002,152+16*i,-10,.033)
    ring(m,.09,553+65*i,-14,.05)

def legFall(m,g,i):
    cut(m,slab,0,.317,.91+.08*i,0,-11,78,2260,tail=.161)
    clang(m,i,.026,-8,.71+.05*i)
    knock(m,.003,93-9*i,-8,.045)
    cut(m,bell,0,.183,.98,.103,-12,146,4190)
    ring(m,.092,282+35*i,-14,.077)

# The attack and the falling frame end before the deck strikes the street.
def fold(m,i,at,db):
    cut(m,bend,.274+.119*i,.726,1.45-.085*i,at,db+14,104,3920,.071,.228,-.67)
    clang(m,(i+1)%3,at+.321+.061*i,db-7,.83+.07*i)
    cut(m,rattle,[.012,.238,2.243][i],.374,.74,at+.034,db-5,192,5160,.029,.132,-.25)
    cut(m,crash,.71+.117*i,.459,.71,at+.272,db-11,112,3300,.089,.156,-.16)
    cut(m,flush,5.765+.145*i,.584,.84,at+.147,db-5,123,2140,.121,.274,-.29)

def hit(m,g,i):
    cut(m,body,1.034,.373,.85+.07*i,0,-6,69,2840,tail=.164)
    clang(m,i,.005,-8,.7+.084*i)
    knock(m,.004,91-i*5,-6,.062)
    fold(m,i,.053,-3)
    breath(m,g,.173,.721,-8,83,937,.42)

def blast(m,g,i):
    breath(m,g,0,.546,-3,96,1730,.074)
    cut(m,bell,0,.269,.72+.05*i,.095,-10,94,3620)
    knock(m,.097,79+5*i,-7,.059)
    cut(m,crash,.474,.262,.88,.086,-13,152,4670,.02,.161)
    fold(m,2-i,.117,-5)
    breath(m,g,.201,.694,-7,120,896,.427)

def deck(m,g,i):
    cut(m,slab,0,.535,.74+.084*i,0,-11,66,2810,tail=.273)
    knock(m,.003,69+4*i,-5,.072)
    cut(m,crash,[.471,1.21,1.49][i],.357,.83,.014,-13,123,4210,.011,.159)
    cut(m,body,1.041,.311,.84,.102+.022*i,-11,87,3060)
    clang(m,i,.085,-12,.77)

def deluge(m,g,i):
    cut(m,wave,.052,.989,.87+.054*i,.024,-6,87,4530,.012,.352,-.13)
    cut(m,surge,.024,.932,.93-.069*i,.065,-9,77,3790,.011,.401)
    cut(m,stream,2.43+3.4*i,.951,.82+.045*i,.319,-3,259,6310,.139,.631)
    breath(m,g,.031,.857,-7,118,947,.182)
    cut(m,flush,3.682+.44*i,.629,1.12,.623,-15,135,4390,.093,.348)

def stave(m,g,i):
    cut(m,rattle,[.042,.304,.895,2.275][i],.244,.89+.1*i,0,[-9,-8,-3,-6][i],122,4600,tail=.105)
    knock(m,.002,121+7*i,-9,.031)
    cut(m,splash,.011,.299,1.05+.05*i,.015,-9,167,5710,.011,.127)
    ring(m,.005,392+53*i,-17,.047)

def cap(m,g,i):
    cut(m,bell,0,.295,.72+.1*i,0,-11,134,3900)
    cut(m,rod,[28.136,31.74][i],.339,.57,.023,-11,210,4530,tail=.169)
    knock(m,.002,129-15*i,-10,.035)
    ring(m,.008,291+19*i,-14,.095)
    cut(m,surge,.112,.316,1.2,.039,-8,198,4760,.015,.162)

score=[(copper,2,270),(upright,2,295),(shell,2,360),(roof,2,305),
       (split,3,320),(snap,3,480),(pipeWind,2,335),(legWind,2,450),
       (jet,2,4750),(pipeFall,2,355),(legFall,2,415),(hit,3,915),(blast,3,940),
       (deck,3,570),(deluge,3,1320),(stave,4,330),(cap,2,470)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(230031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'water-tower.pcm')
