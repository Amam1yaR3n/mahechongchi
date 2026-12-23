"""Rebuild only the lava bomb. Use the sound skill's Python environment."""
import sys
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal
sys.path.insert(0, str(Path.home()/'.codex/skills/procedural-audio/scripts'))
import audio_kit as ak

base = Path(__file__).resolve().parent
src = base.parents[2]/'src'
sr = ak.SR
assert sr == 48000
# The stone transients are the game's existing B takes. Keep those unmodified.
stone = np.fromfile(src/'rock-hits.pcm', '<i2').astype(float)/32768
knocks = stone[:8640].reshape(2,-1)
cracks = stone[8640:].reshape(3,-1)

def source(k):
    x, rate = sf.read(next((base.parent/'contacts/source').glob(f'fs_{k}_*')))
    return signal.resample_poly(x.mean(axis=1), sr, rate)
fire, lava = source(17786), source(474852)
def band(x, lo, hi):
    return signal.sosfilt(signal.butter(2,(lo,hi),'bandpass',fs=sr,output='sos'),x)
def play(x, pitch):
    return np.interp(np.arange(0,len(x),pitch),np.arange(len(x)),x)
def put(mix, a, sec, db, attack=.0005, tail=.015):
    ak.place(mix,ak.fade(np.tile(a,(2,1)),fade_in=attack,fade_out=tail),sec,db)

# 120 bpm. The first sample of each clip is the point of contact.
beat = 60/120
def bomb(kind, i):
    rng=np.random.default_rng(570+i*73+{'stop':0,'hit':11,'wake':22}[kind])
    gust = kind=='wake'
    duration = dict(stop=.4, hit=1.04, wake=1.16)[kind]*beat
    mix = ak.timeline(duration)
    t = np.arange(mix.shape[1])/sr
    s = [1,.922,1.067][i]
    # Dry shell: keep a ceramic upper knock over a short damped cavity.
    knock = play(knocks[i%2], .5*s*(.92 if kind=='stop' else .78))
    put(mix,band(knock,90,7300),0,-2 if kind=='stop' else -17 if gust else -5)
    body = sum(g*np.sin(2*np.pi*f*s*t)*np.exp(-t/tau) for f,g,tau in
               [(181,.145,.039),(366,.074,.024),(853,.045,.018),(1431,.042,.009)])
    put(mix,body,0,-2 if kind=='stop' else -8)
    if kind!='stop':
        # A pressure rupture vents just before the seams unzip. No long explosion tail.
        delay = [.049,.062,.054][i] if gust else [.002,.005,.001][i]
        crack = band(play(cracks[i],s*(.544 if gust else .467)),80,8250)
        put(mix,crack*np.exp(-np.arange(len(crack))/(sr*.28)),delay,-6 if gust else -1.5)
        low = np.sin(2*np.pi*s*(72*t+3.2*(1-np.exp(-t/.024))))*np.exp(-t/.061)
        put(mix,low,delay+.003,-21 if gust else -15,.002)
        # Three short unpitched fractures, not three game events.
        for k,at in enumerate(([.031,.064,.109],[.023,.054,.083],[.018,.038,.093])[i]):
            noise=band(rng.normal(size=len(t)),890,6500)
            put(mix,noise*np.exp(-t/.006),delay+at,-16-k*2)
        gas = band(rng.normal(size=len(t)),180,1570 if gust else 940)
        put(mix,gas*np.exp(-t/(.081 if gust else .056)),.001 if gust else .012,-10 if gust else -15,.004)
        # Breath through an opening seam, with cooling grains trailing the blast.
        hiss = band(rng.normal(size=len(t)),1300,5750)
        slit = np.exp(-t/(.139 if gust else .103))*(1-np.exp(-t/.018))
        put(mix,hiss*slit,.003 if gust else .034,-15 if gust else -19)
        for pos in (.11,.17,.233,.27,.315,.389):
            at=pos+rng.uniform(-.016,.016)
            spall=band(rng.normal(size=len(t)),550,5200)*np.exp(-t/rng.uniform(.002,.007))
            put(mix,spall,at,-21-pos*20+rng.uniform(-2,2))
        # Real lava bubbles and small fire ticks from the original CC0 files.
        start=int(sr*([8.624,34.729,3.518] if gust else [18.914,33.557,25.808])[i])
        liquid=band(lava[start:start+len(t)],145,4350)
        put(mix,liquid,.014 if gust else .045,-8 if gust else -9,.006,.06)
    pos=int(sr*([6.203,14.023,11.17][i]+(.085 if gust else 0)))
    flame=band(fire[pos:pos+len(t)],1100,7800)
    put(mix,flame*np.exp(-t/(.068 if kind=='stop' else .16)),.018 if kind=='stop' else .009,
        -7 if kind=='stop' else 2 if gust else -1,.006,.035)
    a=band(mix[0],48,9100)
    # Leave dynamics between gestures intact, fade out before the PCM seam.
    a=ak.fade(np.tile(a,(2,1)),.0003,.033 if kind=='stop' else .094)[0]
    a=signal.resample_poly(a,5,12)
    a[0]=a[-1]=0
    print(kind,i,len(a),'peak / rms',np.round(20*np.log10([abs(a).max(),np.sqrt(np.mean(a*a))]),2))
    assert abs(a).max()<.94
    return np.round(a*32767).astype('<i2')

if __name__=='__main__':
    takes=[bomb('stop',0),bomb('stop',1)]
    takes.extend(bomb('hit',i) for i in range(3))
    takes.extend(bomb('wake',i) for i in range(3))
    np.concatenate(takes).tofile(src/'lava-bomb.pcm')
