"""Market stall. Bamboo, produce, paper lanterns, cloth and a braced wooden counter."""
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

oak,blocks,clatter,creak,split,plank,snap,lid=map(read,[676730,202104,349273,502511,467014,589866,569694,596484])
bag,belt,flag,thud,cane=map(read,[435534,234863,870601,215162,108274])
soft,paper,twig,cloth,candy,flap,sheet=map(read,[238895,519517,637746,701647,574883,244982,57280])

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

def plankHit(m,i,at,db,rate):
    cut(m,plank,(.659,2.887,5.373,8.46,10.77)[i],.208,rate,at,db,108,4360,.001,.086)

def twigHit(m,i,at,db,rate):
    cut(m,twig,(.269,2.305,4.346)[i],.112,rate,at,db,283,6428,.001,.049)

# Damped skin and a short low mode. The produce bounces intact.
def fruit(m,g,i,kind,at,db):
    pitch=(186,247,118)[kind]*(.96,.998,1.078,.921)[i]
    knock(m,at,pitch,db-9,(.019,.022,.038)[kind])
    knock(m,at+.003,pitch*(1.76,2.1,1.46)[kind],db-15,.019)
    if kind==0:
        cut(m,soft,0,.148,.824+.067*i,at,db-12,117,1937,.001,.055)
        cut(m,bag,(.925,6.671,12.011,.917)[i],.152,1.239,at+.006,db+21,178,2474)
    elif kind==1:
        cut(m,blocks,(.624,1.078,1.958,.623)[i],.098,.852+.043*i,at,db-10,161,2496)
        cut(m,soft,.007,.11,1.28,at+.004,db-16,103,3612)
    else:
        cut(m,soft,.002,.187,.649+.042*i,at,db-10,81,1839)
        cut(m,lid,(.722,1.043,1.342,.728)[i],.138,.894,at+.006,db-10,131,2457)
    breath(m,g,at,.119,db-19,393,3282,.008)

def tray(m,g,i):
    cut(m,blocks,(.624,1.079)[i],.131,1.127,0,-7,243,4728)
    knock(m,.004,(362,393)[i],-8,.018)
    cut(m,lid,(1.043,.723)[i],.179,1.084,.022,-5,216,4472)
    twigHit(m,i,.032,-16,.733)

def persimmon(m,g,i):
    fruit(m,g,i,0,0,0)
    fruit(m,g,1-i,0,.064,-7)

def pear(m,g,i):
    fruit(m,g,i,1,0,-1)
    fruit(m,g,1-i,1,.052,-7)

def melon(m,g,i):
    fruit(m,g,i,2,0,-1)
    cut(m,bag,(12.012,.928)[i],.192,.934,.015,20,93,2804)

def silk(m,g,i):
    cut(m,sheet,(2.489,9.578)[i],.245,1.043,0,(-7,-9)[i],78,2514)
    cut(m,cloth,(3.983,9.925)[i],.294,.987,.006,0,156,5207)
    breath(m,g,.012,.269,-13,279,3485,.021)

def hem(m,g,i):
    cut(m,flag,(1.624,3.7)[i],.247,1.29,0,-4,156,4249)
    cut(m,belt,(8.177,2.423)[i],.193,1.18,.009,20,361,5753)
    cut(m,flap,.096,.143,1.278,.006,-10,85,2534)

def lantern(m,i,at,db):
    cut(m,paper,(1.201,5.84,1.601)[i],.218,.946,at,db-5,253,6098)
    knock(m,at+.002,241+18*i,db-13,.031)
    ring(m,at+.017,979-61*i,db-17,.066)
    ring(m,at+.075,1324-57*i,db-23,.035)

def lamp(m,g,i):
    lantern(m,i,0,1)
    cut(m,flag,(4.986,3.672)[i],.207,1.226,.024,-9,198,3381)

def cap(m,g,i):
    cut(m,blocks,(1.081,.625)[i],.107,1.168,0,-8,233,4347)
    knock(m,.002,328+28*i,-13,.021)
    ring(m,.004,752+62*i,-13,.062)

def counter(m,g,i):
    cut(m,oak,(3.011,8.01)[i],.239,.93,0,-7,84,3726)
    knock(m,.002,131+18*i,-11,.041)
    cut(m,clatter,.43,.163,.831,.026,-16,211,3272)

def post(m,g,i):
    plankHit(m,(0,2)[i],0,-6,.65)
    knock(m,.005,175+21*i,-10,.039)
    cut(m,creak,(.026,.224)[i],.263,.817,.018,1,287,3948)

def brace(m,g,i):
    plankHit(m,(3,1)[i],0,-9,1.145)
    knock(m,.004,294-33*i,-11,.024)
    cut(m,cane,(.341,6.663)[i],.169,1.054,.009,-13,314,6314)

# Catch the lip and scrape past it, or let a broad gust lift the tray.
def rattle(m,i,at,db,rate):
    cut(m,lid,(.718,1.044,1.341)[i],.188,1.11*rate,at,db-4,119,4184)
    cut(m,candy,(.334,12.386,.335)[i],.271,.491*rate,at+.023,db-16,167,3418,.003,.097,-.084)
    cut(m,blocks,(1.077,.626,1.958)[i],.127,rate,at+.047,db-12,138,3152)
    cut(m,bag,(6.663,12.01,.927)[i],.204,rate,at+.096,db+22,84,2367)
    knock(m,at+.087,263+23*i,db-12,.016)
    knock(m,at+.148,204-14*i,db-14,.021)
    knock(m,at+.227,228+15*i,db-17,.014)

def rake(m,g,i):
    rattle(m,i,0,0,(1.106,.949,1.243)[i])
    twigHit(m,i,.008,-8,1.032)
    cut(m,clatter,.413,.199,1.14,.068,-14,211,4365)

def gust(m,g,i):
    breath(m,g,0,.339,-10,112,1264,.039)
    cut(m,creak,(.017,.243,.32)[i],.254,1.168,0,3,231,3562)
    rattle(m,2-i,.048,0,(.894,.974,.822)[i])
    breath(m,g,.107,.269,-16,708,3619,.018)

def unhook(m,i,at,db):
    cut(m,snap,(.607,1.168,.61)[i],.161,.923+.114*i,at,db-6,174,5831)
    cut(m,belt,(8.181,15.203,2.423)[i],.214,1.284,at+.031,db+24,314,5184)
    twigHit(m,i,at+.078,db-9,1.074)

def tug(m,g,i):
    unhook(m,i,0,0)
    cut(m,flap,.064,.223,1.113,.023,-8,85,3169)
    cut(m,cloth,(9.927,4.003,12.264)[i],.371,1.073,.045,2,132,5684,.005,.137,-.19)
    breath(m,g,.014,.254,-14,618,4721,.039)

def peel(m,g,i):
    breath(m,g,0,.426,-8,113,1382,.063)
    cut(m,flag,(1.592,3.688,5.831)[i],.404,.939,0,-5,124,3876)
    unhook(m,2-i,.056,-1)
    cut(m,sheet,(2.491,8.029,9.577)[i],.362,.927,.094,-9,76,2861,.008,.153)

def billow(m,g,i):
    # A loose seam tenses and relaxes between the two passes of the hem.
    cut(m,cloth,(6.438,9.867,3.984)[i],.512,.831,0,3,113,4486,.009,.147,.283)
    cut(m,sheet,(8.044,9.565,2.465)[i],.293,.776,0,(-7,-12,-9)[i],78,2503,.013,.127)
    cut(m,flag,(5.827,3.631,1.552)[i],.271,1.184,.241,-6,132,3674)
    breath(m,g,0,.514,-13,261,2416,.102)

def crack(m,i,at,db,rate):
    cut(m,split,(12.827,13.122,12.841)[i],.307,rate,at,db-6,97,4982,.001,.095)
    cut(m,cane,(.34,6.657,.342)[i],.172,.932*rate,at+.046,db-11,217,5184)
    cut(m,clatter,(.417,.588,.438)[i],.298,.806*rate,at+.102,db-13,114,4413)
    plankHit(m,(1,4,3)[i],at+.123,db-10,.889*rate)

def collapse(m,g,i):
    cut(m,thud,0,.171,.916,0,-8,62,1561)
    crack(m,i,.009,0,(.973,1.067,1.132)[i])
    cut(m,creak,(.014,.284,.317)[i],.301,.829,.141,3,196,3573,.016,.128,-.199)

def blast(m,g,i):
    breath(m,g,0,.395,-11,102,1042,.063)
    cut(m,creak,(.038,.216,.085)[i],.279,1.103,0,2,193,3950)
    crack(m,2-i,.055,0,(.823,.987,.893)[i])
    cut(m,oak,(1.037,6.519,13.046)[i],.271,.773,.182,-12,70,3167)

def softDrop(m,g,i):
    fruit(m,g,i,0,0,0)
    cut(m,paper,(1.2,5.843,1.56,5.82)[i],.124,.688,.012,-16,341,3092)

def pearDrop(m,g,i):
    fruit(m,g,i,1,0,0)
    twigHit(m,i%3,.007,-16,.65+.11*i)

def melonDrop(m,g,i):
    fruit(m,g,i,2,0,0)
    cut(m,thud,0,.176,.819,0,-13,92,952)

# A second contact leads straight into rolling. Slow and soften the
# irregular texture as the fruit loses speed, without adding more jumps.
def coast(m,g,i,kind):
    fruit(m,g,i,kind,0,-1)
    duration=(.312,.414,.506)[kind]
    cut(m,candy,(.771,12.65,13.275)[i],duration,.57+.11*i,.035,-8,158,1531,.016,.136,-.27)
    t=np.arange(round(duration*sr))/sr
    speed=np.exp(-1.77*t)
    phase=(1-speed)*(19,26,14)[kind]/1.77
    v=band(g.normal(size=len(t)),91,548+83*kind)
    texture=v/v.std()*.095*(.18+.82*np.cos(phase*np.pi)**6)*speed
    put(m,texture,.046,-6,.009,.12)

def softRoll(m,g,i):
    coast(m,g,i,0)

def pearRoll(m,g,i):
    coast(m,g,i,1)

def melonRoll(m,g,i):
    coast(m,g,i,2)

def trayDrop(m,g,i):
    cut(m,blocks,(.622,1.079,1.956)[i],.163,.938,0,(-6,-8,-11)[i],182,4282)
    knock(m,.004,293+28*i,-11,.026)
    cut(m,lid,(1.04,.721,1.339)[i],.184,1.148,.031,-4,176,5236)
    plankHit(m,i,.047,-12,1.275)

def woodDrop(m,g,i):
    plankHit(m,i,0,-8,(.843,.932,1.064,.754)[i])
    knock(m,.005,167+19*i,-12,.032)
    cut(m,clatter,(.441,.613,.418,.566)[i],.201,1.041,.032,-14,113,3871)

def postDrop(m,g,i):
    cut(m,oak,(1.033,6.519,13.046)[i],.27,.873,0,(-7,-10,-7)[i],79,3317)
    knock(m,.003,134-11*i,-12,.042)
    cut(m,blocks,(1.08,1.957,.623)[i],.163,.681,.046,-11,96,2381)

def lampDrop(m,g,i):
    lantern(m,2-i,0,0)
    cut(m,paper,(1.992,5.939,1.237)[i],.246,1.103,.037,-6,218,5142)
    breath(m,g,.011,.221,-16,118,1579,.019)

def capDrop(m,g,i):
    cut(m,blocks,(1.078,1.956)[i],.128,1.187,0,-10,258,4266)
    ring(m,.003,1130+122*i,-12,.036)
    ring(m,.016,857+45*i,-19,.053)

def clothDrop(m,g,i):
    cut(m,flap,.084,.235,.765+.09*i,0,-12,69,2173)
    cut(m,cloth,(9.949,3.986)[i],.351,1.22,.016,1,213,4510,.008,.144,-.243)
    breath(m,g,0,.336,-12,291,2403,.038)

score=[(tray,2,224),(persimmon,2,233),(pear,2,195),(melon,2,238),
       (silk,2,305),(hem,2,251),(lamp,2,306),(cap,2,310),
       (counter,2,255),(post,2,285),(brace,2,220),
       (rake,3,319),(gust,3,381),(tug,3,428),(peel,3,465),
       (billow,3,525),(collapse,3,452),(blast,3,475),
       (softDrop,4,165),(pearDrop,4,135),(melonDrop,4,240),
       (softRoll,3,365),(pearRoll,3,470),(melonRoll,3,560),
       (trayDrop,3,262),(woodDrop,4,244),(postDrop,3,280),
       (lampDrop,3,312),(capDrop,2,226),(clothDrop,2,376)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(290031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'market-stall.pcm')
