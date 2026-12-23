"""Cave bear. Close contact, a warning with paw return, flight and snow landing."""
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

growl,run,snarl,drag,step,snow,hide,thud=map(read,[519599,519600,763026,450847,543385,167080,504626,215162])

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

def pad(m,g,at,db,hz):
    # Two short compressions of the broad pad, with no ringing heel transient.
    t=np.arange(round(.225*sr))/sr
    x=band(g.normal(size=len(t)),76,254)
    pulse=np.sin(2*np.pi*hz*(t+.011*(1-np.exp(-t/.012))))
    y=(.59*pulse+.22*x/x.std())*np.exp(-t/.039)
    put(m,y,at,db,.003,.027)
    put(m,y,at+.031,db-9,.007,.027)

def stop(m,g,i):
    cut(m,thud,0,.174,(.88,.82)[i],0,-6,58,980)
    cut(m,hide,(.4,1.117)[i],.27,1.048,.004,-10,93,3100)
    breath(m,g,.007,.289,-12,241,2610,.03)
    cut(m,growl,(47.174,47.693)[i],.312,1.109,.042,(8,6)[i],84,1801,.011,.091,-.217)

def paw(m,g,i):
    # Soft pad followed by the short, staggered ticks of the claw tips.
    cut(m,run,(8.444,7.765)[i],.182,1.177,0,(-6,2)[i],341,6320)
    for j,at in enumerate([.004,.021,.047,.064,.093]):
        t=np.arange(round(.041*sr))/sr
        hz=(1155,854,1256,961,725)[j]*(1-.13*i)
        x=(.57*np.sin(2*np.pi*hz*t)+.16*g.normal(size=len(t)))*np.exp(-t/.009)
        put(m,x,at,(-10,-12,-12,-15,-18)[j],.0006,.015)
    breath(m,g,.032,.167,-13,780,5680,.031)

def muzzle(m,g,i):
    cut(m,snarl,(2.301,3.631)[i],.257,(1.178,1.139)[i],.035,(9,4)[i],247,3980,.014,.077,-.194)
    breath(m,g,0,.251,-10,913,4890,.028)
    breath(m,g,.067,.169,-12,506,1398,.021)

def plant(m,g,i):
    cut(m,run,(8.098,8.755)[i],.206,(.956,.886)[i],0,(-7,-4)[i],79,2430)
    pad(m,g,.004,(-6.5,-7)[i],(134,121)[i])
    cut(m,step,(1.371,2.776)[i],.299,1.114,.011,-5,182,5070)
    cut(m,snow,0,.136,1.26,.068,-10,667,6670)

def alert(m,g,i):
    # Let the jaw open into the growl before the strongest part of the snarl.
    breath(m,g,0,.266,-12,231,1840,.017)
    cut(m,hide,(1.125,.402)[i],.24,1.13,0,-14,286,2340)
    cut(m,growl,(25.679,9.403)[i],.801,(.927,.879)[i],.013,(-3,-4)[i],84,1210,.043,.213,-.089)
    cut(m,snarl,(2.813,3.229)[i],.732,(1.038,.894)[i],.067,(2,1)[i],159,4630,.079,.202,-.125)
    breath(m,g,.303,.495,-18,382,3011,.106)

def hit(m,g,i):
    cut(m,thud,0,.172,.863,0,-6,62,1164)
    cut(m,hide,(.383,.421)[i],.344,(.95,1.067)[i],.003,-8,83,3120)
    pad(m,g,.008,-12,(87,91)[i])
    cut(m,growl,(11.795,27.907)[i],.522,(1.15,1.017)[i],.044,-3,72,2920,.029,.153,-.201)
    cut(m,snarl,(3.64,3.017)[i],.447,1.14,.069,1,214,3465,.024,.149,-.14)
    breath(m,g,.022,.354,-12,460,3300,.03)

def lift(m,g,i):
    breath(m,g,0,.481,-9,121,843,.037)
    breath(m,g,.011,.435,-13,751,4780,.047)
    cut(m,run,(8.227,8.514)[i],.207,1.02,.002,(-8,-10)[i],133,5160)
    cut(m,growl,(10.571,26.894)[i],.728,(.993,.925)[i],.061,(-7,-5)[i],76,2370,.039,.212,-.245)
    cut(m,snarl,(3.24,2.95)[i],.512,.941,.086,(-2,0)[i],219,4510,.021,.151,-.13)
    breath(m,g,.286,.493,-15,340,2370,.082)

def land(m,g,i,sliding):
    cut(m,run,(8.096,8.747)[i],.222,.92,0,(-8,-4)[i],62,3870)
    cut(m,snow,.001,.179,.955,.004,-8,413,6110)
    pad(m,g,.006,-9,(83,89)[i])
    cut(m,step,(.271,3.897)[i],.329,.957,.041,-5,167,4910)
    cut(m,hide,(.398,1.111)[i],.294,.94,.082,-10,64,1720)
    pad(m,g,.081,-12,106)
    if sliding:
        cut(m,drag,(2.732,.483)[i],.494,1.212,.105,(-8,-6)[i],254,5220,.042,.172,-.61)
        breath(m,g,.13,.473,-16,482,4310,.051)

def render(k,i,ms):
    m=ak.timeline(ms/1000)
    g=np.random.default_rng(16733+i+ms)
    if k in ('land','slide'):land(m,g,i,k=='slide')
    else:
        fn={'stop':stop,'paw':paw,'muzzle':muzzle,'plant':plant,'alert':alert,'hit':hit,'lift':lift}[k]
        fn(m,g,i)
    x=.604*np.tanh(band(m[0],48,7880)/.604)
    x=signal.resample_poly(ak.fade(np.stack([x,x]),.0004,.029)[0],5,12)
    x[0]=x[-1]=0
    assert len(x)==20*ms and abs(x).max()<.66 and abs(x[:800]).max()>.03
    print(k,i,'peak/rms/attack',np.round(20*np.log10([abs(x).max(),x.std(),abs(x[:800]).max()]),2))
    return np.rint(32767*x).astype('<i2')

def pair(k,ms):
    return np.concatenate([render(k,0,ms),render(k,1,ms)])

if __name__=='__main__':
    pair('stop',405).tofile(src/'contacts/caveBear.pcm')
    pair('paw',235).tofile(src/'contacts/bearPaw.pcm')
    pair('muzzle',305).tofile(src/'contacts/bearMuzzle.pcm')
    pair('plant',345).tofile(src/'contacts/bearPawDrop.pcm')
    np.concatenate([pair('hit',625),pair('lift',830),pair('land',455),pair('slide',650),pair('alert',865)]).tofile(src/'wildlife/cave-bear.pcm')
