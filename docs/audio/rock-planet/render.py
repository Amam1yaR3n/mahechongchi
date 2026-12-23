"""Render the three original 24 kHz game cues and their 48 kHz audition."""
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

out = Path(__file__).resolve().parent
rate = 48000
rng = np.random.default_rng(443)
def band(t, lo, hi):
    y = sosfilt(butter(3, [lo,hi], fs=rate, btype='band', output='sos'), rng.standard_normal(t.size))
    return y/(np.std(y)+1e-8)
def envelope(t, attack, decay):
    return (1-np.exp(-t/attack))*np.exp(-t/decay)
def tone(t, start, end, fall):
    return np.sin(2*np.pi*(end*t+(start-end)*fall*(1-np.exp(-t/fall))))
def layer(y, at, clip):
    i = round(at*rate)
    size = min(len(clip),len(y)-i)
    if size>0: y[i:i+size] += clip[:size]
def cue(kind, duration):
    t = np.arange(round(duration*rate))/rate
    split = kind=='split'
    skim = kind=='graze'
    base = 37 if split else 52
    y = .48*tone(t,185,base,.034)*envelope(t,.002,.56 if split else .28)
    y += .22*tone(t,305,base*2.06,.016)*envelope(t,.001,.28)
    y += .22*band(t,49,146)*envelope(t,.004,.78 if split else .26)
    y += .17*band(t,134,420)*envelope(t,.001,.32 if split else .16)
    y += .13*band(t,530,4400)*envelope(t,.0005,.028)
    if split:
        y += .21*band(t,35,78)*envelope(t,.10,1.24)
        y += .24*tone(t,99,29,.36)*envelope(t,.057,.86)
        y += .064*band(t,180,610)*envelope(t,.09,.66)
    if skim:
        y *= .52
        y += .105*tone(t,520,144,.26)*envelope(t,.066,.33)
        y += .089*band(t,600,2800)*envelope(t,.043,.29)
    # Faults open in uneven clusters, with fewer high transients as the shell cools.
    for at, gain in ([(.024,.4),(.18,.56),(.33,.52),(.49,.27)] if skim else
                     [(.04,.7),(.24,.6),(.47,.5),(.89,.44),(1.39,.31),(1.9,.17)] if split else
                     [(.0,.75),(.14,.68),(.31,.74),(.55,.57),(.74,.3)]):
        for _ in range(9):
            f = rng.uniform(1,5)
            z = t[:12000]
            clip = band(z,76*f,318*f)*envelope(z,.0007,.066/f)
            clip += .42*band(z,470*f,1410*f)*envelope(z,.0004,.018/f)
            clip += 1.4*tone(z,160*f,69*f,.017)*envelope(z,.001,.084/f)
            layer(y, at+rng.exponential(.042), gain*.121*clip)
    # Short diffuse reflections and a quiet descending resonance.
    impulse = band(t,100,1600)*envelope(t,.015,.29 if split else .17)
    y += .0022*fftconvolve(y,impulse)[:len(y)]
    y = sosfilt(butter(2,30,fs=rate,btype='highpass',output='sos'),y)
    y *= np.clip((duration-t)/.17,0,1)**2
    return np.tanh(1.7*y)*(.73 if split else .53 if skim else .68)

entry, split, skim = cue('entry',1.5),cue('split',3.2),cue('graze',1.4)
pcm = resample_poly(np.concatenate([entry,split,skim]),1,2)
(out.parents[2]/'src/rock-planet.pcm').write_bytes(np.round(pcm*32767).astype('<i2').tobytes())
for filename, cues in [('pierce',[(.24,entry),(1.54,split)]),('graze',[(.24,skim)])]:
    y = np.zeros(round((cues[-1][0]+len(cues[-1][1])/rate+.08)*rate))
    for at, sound in cues: layer(y,at,sound)
    sf.write(out/(filename+'.wav'),y,rate,subtype='PCM_24')
