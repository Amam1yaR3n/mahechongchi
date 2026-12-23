"""One solar transit. Frame 486 is beat zero in the 30 fps eclipse recording."""
import sys
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal
sys.path.insert(0,str(Path.home()/'.codex/skills/procedural-audio/scripts'))
import audio_kit as ak

SR=ak.SR
B=60/150
rng=np.random.default_rng(440671)
mix=ak.timeline(B*13)
t=np.arange(mix.shape[1])/SR
b=t/B
TAU=2*np.pi
sin=np.sin

def step(x):
    x=np.clip(x,0,1)
    return x*x*(3-2*x)

def window(x,lo,on,off,hi):
    return step((x-lo)/(on-lo))*step((hi-x)/(hi-off))

def flare(x,at,rise,fall):
    return np.exp(-np.abs(x-at)/np.where(x<at,rise,fall))

def angle(hz):
    return np.cumsum(hz)*TAU/SR

def stereo(x,pan=0):
    return np.array([x*np.sqrt(1-pan),x*np.sqrt(1+pan)])

def band(x,lo,hi,n=3):
    sos=signal.butter(n,(lo,hi),btype='bandpass',fs=SR,output='sos')
    return signal.sosfilt(sos,x)

def gas(lo,hi,size=len(b)):
    x=band(rng.normal(size=size),lo,hi)
    return x/np.std(x)

def wander(rate):
    return np.tanh(gas(.5,rate)*.73)

def stem(name,x,db):
    if len(sys.argv)>2:
        sf.write(Path(sys.argv[2])/(name+'.wav'),x.T,SR,subtype='FLOAT')
    ak.place(mix,x,0,gain_db=db)

entry=4
exit=10.5
depth=window(b,3.69,4.28,9.63,10.57)
pulse=flare(b,entry,.071,.74)
lead=step(b/3.75)*(1-step((b-3.57)/.31))
arc=flare(b,9.85,.58,.28)
# Cooler pockets separate two bright sheets in the plasma.
fold=.42*flare(b,6.34,.44,.33)+.28*flare(b,8.43,.32,.47)
heat=depth*(.8+.22*wander(3.5)-fold)+.36*lead+.42*pulse+.38*arc

# The orbital A is progressively destabilised under pressure.
freq=55*(1.03+.42*lead-.12*depth+.049*wander(8)+.04*wander(18))
phi=angle(freq)
core=sin(phi+.23*sin(phi*2.04))+.34*sin(2*phi+.16*wander(6))+.17*sin(3*phi)
pressure=np.tanh(core*.92+gas(38,122)*.52+gas(70,185)*.29)
stem('pressure',stereo(pressure*(.36*lead+depth+.35*arc)), -17)
q=np.maximum(0,t-entry*B)
kick=sin(angle(39+84*np.exp(-q*17)+14*np.exp(-q*4))+.48*sin(phi))*np.exp(-q*5.4)
shock=(kick+.34*gas(55,180)*np.exp(-q*7))*step(q/.009)
stem('surface',stereo(shock),-13.1)

# Correlated, saturating combustion in the centre with slower independent banks.
eddy=.62*gas(78,295)+.24*gas(224,530)+.18*gas(450,850)
fire=stereo(np.tanh(eddy*(1.25+.48*wander(21))+.14*pressure))
for side in (-1,1):
    g=gas(140,480)*.45+.24*gas(400,940)+.09*gas(750,1750)
    surge=.68+.24*wander(9)+.14*wander(31)
    fire+=stereo(np.tanh(g*1.65)*surge,side*.97)
stem('convection',fire*heat,-20.8)

# Narrow tongues rush past in staggered layers. Their upper edges fray into hiss.
jets=ak.timeline(13*B)
for pos,span,direction,level in [(2.64,1.15,1,.28),(3.99,1.64,-1,1.18),
        (4.33,1.12,1,.83),(5.62,1.28,1,.87),(6.75,.92,-1,.65),
        (7.53,1.33,1,.92),(8.73,1.36,-1,1.07),(9.94,1.37,1,1.22)]:
    x=(b-pos)/span
    v=step((x+.16)*2.6)
    env=flare(x,0,.124,.255)*window(x,-.85,-.4,.46,.94)
    pan=direction*(.9-1.75*v)
    body=.34*gas(185,540)+.26*gas(591,1130)+.082*gas(960,3600)
    hiss=.102*gas(2200,5700)+.044*gas(5300,9800)
    tongue=(body*(.7+.34*v)+hiss*(1.29-v))*(.75+.35*wander(57))
    jets+=stereo(tongue*env*level,pan)
stem('tongues',jets,-14.6)

# Ionisation: irregular, spatially clustered micro-discharges, never a clocked train.
ion=ak.timeline(13*B)
for at,weight in [(2.6,.24),(3.42,.41),(4.04,1.),(4.46,.73),(5.27,.52),
    (6.02,.72),(6.95,.63),(7.68,.87),(8.04,.72),(9.12,.88),(9.98,.96),(10.32,.57)]:
    for _ in range(round(100*weight)):
        start=at+rng.normal(0,.28)
        duration=B*rng.uniform(.014,.158)
        n=round(duration*SR)
        u=np.arange(n)/n
        env=step(u/.056)*np.exp(-u*rng.uniform(3.,9.))*step((1-u)/.26)
        f0=rng.uniform(720,4100)
        g=gas(f0*.58,f0*1.81,n)
        grain=.58*g+.42*sin(angle(f0*(1.22-.71*u+.1*g)))
        pan=rng.uniform(-.98,.98)
        ak.place(ion,stereo(env*grain*weight,pan),B*start,rng.uniform(-14,-2))
stem('ion',ion*window(b,1.2,2,10.18,10.75),-18.5)

# A swept harmonic edge leads the front, then melts away into the orbital bed.
filament=ak.timeline(13*B)
for i,r in enumerate([3,4.01,5.97,8.05,11.94,16.11,21.7]):
    bend=1.03+.71*step((b-.5)/3.6)-.8*step((b-3.93)/.64)
    f=55*r*bend*(1+.012*wander(13))*(1+.18*step((b-8)/2))
    z=sin(angle(f)+.8*wander(32)+.37*sin(phi*1.52))
    env=(.71*lead+.31*depth+.55*arc)*(.9+.27*wander(4))
    filament+=stereo(z*env,(-1)**i*.67)/(1+.34*i)
stem('filament',filament,-29.7)
# The last rim shears off sharply. A quiet open fifth lingers in vacuum.
wake=ak.timeline(13*B)
for i,hz in enumerate([110.,164.85,330.3,439.,659.7,884.1]):
    w=sin(angle(hz*(1+.14*step((exit-b)/.72)+.002*wander(6)))+.07*wander(23))
    shape=flare(b,exit-.19,.19,.84)*step((13-b)/.95)
    wake+=stereo(w*shape,.63*(-1)**i)/(1+i*.56)
stem('afterglow',wake,-25)

# Magnetic filaments fold around the listener, with a darker low-mid
# resonance at the core and a brief bright edge as the pressure releases.
ribbons=ak.timeline(13*B)
for pos,side,rate in [(4.12,1,1.2),(5.74,-1,.63),(7.84,1,.84),(9.96,-1,1.12)]:
    local=b-pos
    tilt=step((local+.55)/1.16)
    env=flare(local,.0,.27,.42)*window(local,-1.05,-.65,.8,1.31)
    sweep=angle(rate*(548-395*tilt)*(1+.044*wander(49)+.015*gas(37,160)))
    ridge=sin(sweep+1.26*sin(sweep*1.03)+.44*gas(39,86))
    edge=sin(2.89*sweep+.73*gas(63,117))
    ribbons+=stereo((ridge+.31*edge)*env,.93*side*(1.-2.*tilt))
stem('plasma',ribbons,-22)
mix=band(mix,31,10200,2)
mix=ak.fade(mix,.18,.21)
sf.write(sys.argv[1],mix.T,SR,subtype='FLOAT')
