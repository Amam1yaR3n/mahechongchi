"""Render one sulfur deposit's gestures. Run with the sound skill Python."""
from pathlib import Path
import sys
import numpy as np
from scipy import signal
import soundfile as sf
sys.path.insert(0,str(Path.home()/'.codex/skills/procedural-audio/scripts'))
import audio_kit as ak

base=Path(__file__).resolve().parent
sr=ak.SR
assert sr==48000
beat=.5
def recording(number):
    p=next((base.parent/'ancient/source').glob(f'fs_{number}_*'))
    x,fs=sf.read(p,always_2d=True)
    return signal.resample_poly(x.mean(axis=1),sr,fs)

ceramic=recording(623130)
chips=recording(734610)
split=recording(583310)

def band(a,lo,hi):
    return signal.sosfilt(signal.butter(2,[lo,hi],btype='bandpass',fs=sr,output='sos'),a)

def add(mix,x,when,db,attack=.00045,tail=.012):
    a=ak.fade(np.stack([x,x]),attack,tail)
    ak.place(mix,a,when,db)

def sliver(mix,x,start,duration,rate,when,gain,lo=260,hi=7600):
    pos=start*sr+rate*np.arange(int(sr*duration))
    add(mix,band(np.interp(pos,np.arange(len(x)),x),lo,hi),when,gain,tail=duration*.32)

# Non-harmonic, strongly damped resonances for a powdery mineral. Keep a
# short dry centre so a glancing nick cannot be mistaken for a broken window.
def facet(mix,rng,when,freq,db,life=.047):
    life*=.72
    t=np.arange(round(life*sr*4))/sr
    tone=sum(w*np.sin(2*np.pi*t*mult*freq)*np.exp(-t*fall/life)
        for mult,w,fall in [(1,.56,1),(1.76,.31,1.6),(2.86,.27,1.2),(4.21,.14,2.2)])
    attack=band(rng.normal(size=len(t)),900,6500)*np.exp(-t/.003)
    add(mix,tone*.68+attack*.72,when,db,attack=.00026)

def dust(mix,rng,at,length,gain,lo,hi):
    t=np.arange(round(sr*length))/sr
    a=band(rng.normal(size=len(t)),lo,hi)*np.exp(-3.8*t/length)
    add(mix,a,at,gain,attack=.005)

def render(kind,i,ms):
    rng=np.random.default_rng(8044+i*13+ms)
    mix=ak.timeline(beat*ms/500)
    ratio=(1,.927,1.079)[i]
    if kind=='knock':
        facet(mix,rng,0,612*ratio,-6.5,.033)
        facet(mix,rng,.002,289*ratio,-10,.026)
        sliver(mix,ceramic,[4.953,1.702][i],.064,.82,0,-9,170,4800)
    elif kind=='drop':
        sliver(mix,chips,[2.374,1.021][i],.123,[1.08,1.27][i],.001,-9,210,5200)
        facet(mix,rng,.005,991*ratio,-14,.009)
        facet(mix,rng,[.073,.027][i],1570*ratio,-22,.010)
        dust(mix,rng,.001,.127,-14,190,2400)
        for j,at in enumerate(([.019,.026,.045],[.032,.058,.072,.095])[i]):
            dust(mix,rng,at,.029,-18-j,1050,4300)
    elif kind=='side':
        facet(mix,rng,0,915*ratio,-7.2,.031)
        sliver(mix,ceramic,[3.741,2.859,6.37][i],.146,1.29*ratio,.001,-3)
        facet(mix,rng,[.021,.032,.018][i],1540/ratio,-13,.016)
        dust(mix,rng,.01,.155,-15,430,6100)
    elif kind=='spine':
        facet(mix,rng,0,327*ratio,-6,.054)
        sliver(mix,ceramic,[4.951,6.373,1.704][i],.26,.86*ratio,.001,-3,115,6400)
        sliver(mix,split,.018,.24,ratio,.018,-5)
        dust(mix,rng,.004,.15,-7,105,1210)
        for j,at in enumerate((.029,.049,.091,.163,.228)):
            facet(mix,rng,at*rng.uniform(.82,1.16),rng.uniform(650,1620),-11-2.7*j,.024)
    elif kind=='peel':
        dust(mix,rng,0,.113,-7,515,3750)
        for j,at in enumerate(([.012,.044,.084],[.009,.031,.097])[i]):
            facet(mix,rng,at,(1211,736,987)[j]*ratio,-9-2.5*j,.022)
        sliver(mix,chips,[4.154,6.339][i],.177,1.31,.017,-5)
    elif kind=='fan':
        dust(mix,rng,0,.19,-5,190,1820)
        # Let the flow build before the brittle front, clear of the launch transient.
        front=(.074,.059,.067)[i]
        t=np.arange(int(sr*.145))/sr
        rush=band(rng.normal(size=len(t)),1350,5100)
        add(mix,rush*np.exp(-((t-front)/.039)**2),0,-13)
        sliver(mix,split,.009,.33,.84*ratio,front,-1.5)
        sliver(mix,chips,[6.789,4.465,1.023][i],.238,1.03*ratio,front+.053,-5)
        dust(mix,rng,.038,.235,-13,1200,5700)
        for j,at in enumerate((.008,.032,.05,.088,.136,.194,.288)):
            facet(mix,rng,front-.015+at*rng.uniform(.87,1.12),(574,816,493,1311,676,1125,873)[j]*ratio,-11-2*j,.019)
    else:
        raise ValueError(kind)
    a=band(mix[0],86,8450)
    # Round the tallest sub-millisecond clicks before the 20 kHz bank.
    a=.775*np.tanh(a/.775)
    a=ak.fade(np.stack([a,a]),.00033,.042)[0]
    a=signal.resample_poly(a,5,12)
    assert len(a)==ms*20
    a[0]=a[-1]=0
    assert abs(a).max()<.88
    print(kind,i,'peak/rms dB',np.round(20*np.log10([np.max(abs(a)),np.sqrt(np.mean(a*a))]),2))
    return np.rint(a*32767).astype('<i2')

if __name__=='__main__':
    order=[('knock',2,150),('side',3,220),('spine',3,380),
           ('peel',2,250),('fan',3,420),('drop',2,170)]
    pack=[render(kind,i,ms) for kind,count,ms in order for i in range(count)]
    np.concatenate(pack).tofile(base.parents[2]/'src/sulfur.pcm')
