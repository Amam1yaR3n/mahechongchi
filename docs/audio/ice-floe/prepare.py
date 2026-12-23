"""Floating ice. Foot pressure, release, heaving banks, skidding and fracture."""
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

water,skate,heel,grain,slow,tension,grind,bend,crush,shard,lake,crack,slam=map(read,[342448,420392,418545,213579,268862,369982,452645,621138,625740,677230,737896,342546,380493])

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

def plate(m,at,f,db,decay):
    # A flexural knock. The sharp upper partials die before the low hollow body.
    t=np.arange(round(5*sr*decay))/sr
    phase=2*np.pi*f*(t+.0041*(1-np.exp(-t/.012)))
    x=sum(a*np.sin(phase*k)*np.exp(-t*b/decay) for a,k,b in
          [(.64,1,1),(.28,1.78,1.15),(.19,3.12,2.1),(.12,5.34,3.5)])
    put(m,x,at,db,.001,.019)

def boot(m,i,db):
    cut(m,heel,(4.965,5.515,6.065,6.605,8.255,8.555)[i],.148,1.01,0,db,76,3970,.002,.054)

def deck(m,g,i):
    boot(m,i,7)
    plate(m,.009,(156,145,152,139,166,154)[i],-14,.035)
    cut(m,grain,(22.212,22.869,23.529,41.514,42.819,43.574)[i],.121,1.09,.014,-3,1280,7800)
    cut(m,grind,(.41,1.31,2.79,4.01,5.002,5.94)[i],.117,.88,.03,-7,701,4830)

def pond(m,g,i):
    boot(m,i,6)
    plate(m,.009,(121,130,124,127,119,133)[i],-16,.035)
    cut(m,water,(1.27,1.64,1.94,2.77,3.467,5.07)[i],.174,1.52,.012,7,456,6610,.003,.088)
    cut(m,grain,(44.922,48.557,42.819,22.212,41.514,23.529)[i],.102,1.16,.018,-6,1540,6410)

def flex(m,g,i):
    plate(m,.005,(93,107)[i],-15,.109)
    cut(m,tension,(6.815,13.821)[i],.26,.67,0,-9,102,2659)
    cut(m,water,(.714,1.895)[i],.384,.762,.02,4,107,3218,.027,.106)
    cut(m,grind,(.42,2.517)[i],.31,.57,.074,-7,173,3524,.019,.128)

def unload(m,g,i):
    cut(m,water,(1.236,2.45)[i],.343,1.073,0,5,164,4314,.025,.144,.21)
    cut(m,bend,.032,.219,(.82,1.07)[i],.022,-10,270,3660)
    plate(m,.031,(156,137)[i],-18,.066)

def seam(m,i,at,db,rate):
    cut(m,crack,(1.313,.54,4.809)[i],.262,rate,at,db,121,5140,.002,.085,-.12)
    cut(m,tension,(9.175,6.823,43.34)[i],.214,rate*.95,at+.021,db-6,105,4042)

def sheet(m,i,at,db):
    # A brief low-frequency travelling stress wave under the fractured pack.
    cut(m,lake,(11.0,18.051,23.28)[i],.427,(.74,.68,.76)[i],at,db,61,559,.013,.183,-.14)

def plunge(m,i,at,db):
    cut(m,water,(1.245,2.46,.825)[i],.29,1.28,at,db,132,3550,.017,.095,-.389)

def piece(m,g,i):
    boot(m,2*i,4)
    plate(m,.01,(116,132,121)[i],-12,.051)
    seam(m,i,0,-3,(.946,1.057,.849)[i])
    cut(m,bend,.028,.215,.853,.042,-8,242,4934)
    plunge(m,i,.054,5)

def whole(m,g,i):
    cut(m,slam,(.052,3.50,6.91)[i],.337,.914,0,-15,62,2450,.003,.121)
    cut(m,crush,(.107,24.74,31.16)[i],.302,.797,.009,-9,150,4760)
    seam(m,2-i,.034,-5,.716)
    plunge(m,i,.111,6)
    sheet(m,i,.045,-18)

def peel(m,g,i):
    breath(m,g,0,.26,-11,214,2261,.044)
    cut(m,grind,(1.72,3.163,5.58)[i],.239,.673,0,-4,641,5182)
    seam(m,i,.04,-2,(.732,.78,.68)[i])
    cut(m,slow,(13,19.266,9.281)[i],.247,1.047,.123,-6,456,6217)
    sheet(m,i,.053,-22)

def burst(m,g,i):
    breath(m,g,0,.366,-10,106,2512,.061)
    seam(m,i,.006,-1,.797)
    cut(m,crush,(38.041,27.342,24.733)[i],.356,.792,.061,-10,85,3760)
    cut(m,slow,(10.14,24.545,19.258)[i],.372,.739,.137,(-14,-13,-7)[i],460,5860,.009,.121,-.134)
    sheet(m,i,.128,-17)

def rebound(m,g,i):
    cut(m,bend,.029,.256,(.855,.643,.925)[i],0,-8,210,4410)
    cut(m,water,(1.611,.81,2.762)[i],.374,.891,.012,(6,9,6)[i],248,4920,.019,.164,.337)
    breath(m,g,0,.283,-14,332,4180,.052)
    cut(m,grind,(.53,2.59,4.656)[i],.216,1.172,.083,-3,518,5902,.019,.104)

def touch(m,g,i):
    # A corner hits, then the broad face grinds against the sheet.
    cut(m,shard,(5.813,7.016,8.001)[i],.264,.63,0,-7,95,3410)
    plate(m,.007,(98,103,87)[i],-10,.062)
    cut(m,crush,(31.163,25.84,24.747)[i],.215,.834,.024,-9,174,4922)
    cut(m,skate,(2.128,4.615,8.191)[i],.418,.92,.026,0,133,5280,.013,.124,-.353)
    cut(m,grind,(.44,1.24,3.17)[i],.302,.891,.126,-4,306,6334,.016,.088)

def finish(m,g,i):
    cut(m,tension,(43.35,9.175,13.834)[i],.18,.835,0,-6)
    cut(m,shard,(.173,1.1,4.093)[i],.392,(.886,.732,.811)[i],.011,-6,89,5793)
    cut(m,slow,(10.155,24.582,12.983)[i],.28,1.134,.048,(-12,-11,-4)[i],378,6320,.004,.09)
    cut(m,grind,(1.736,3.928,5.54)[i],.261,1.035,.14,-3,526,7381)

def flake(m,g,i):
    cut(m,shard,(6.44,2.04,10.966)[i],.229,(1.225,1.17,1.19)[i],0,(-4,-6,-7)[i],341,7311)
    cut(m,grain,(41.514,23.529,22.869)[i],.178,1.051,.063,-4,758,7250)

def core(m,g,i):
    cut(m,crush,(25.843,31.162,27.341)[i],.201,.714,0,-7,98,3117)
    cut(m,shard,(2.04,6.44,5.816)[i],.254,.932,.026,-8,216,6371)
    plate(m,.012,(171,198,161)[i],-14,.039)

score=[(deck,6,180),(pond,6,195),(flex,2,410),(unload,2,350),
       (piece,3,350),(whole,3,475),(peel,3,485),(burst,3,565),
       (rebound,3,390),(touch,3,450),(finish,3,405),(flake,3,245),(core,3,285)]

def render(fn,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(190031+ms*5+i)
    fn(m,g,i)
    x=.578*np.tanh(band(m[0],54,8040)/.578)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.00036,.024)[0],5,12)
    x[0]=x[-1]=0
    print(fn.__name__,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),1))
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    return np.rint(32767*x).astype('<i2')

if __name__=='__main__':
    np.concatenate([render(fn,i,ms) for fn,count,ms in score for i in range(count)]).tofile(src/'ice-floe.pcm')
