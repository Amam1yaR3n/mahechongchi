"""Render just one named cue. Use the sound skill's audio_kit on PYTHONPATH."""
import argparse
from pathlib import Path
import numpy as np
from scipy import signal
import soundfile as sf
import audio_kit as ak

SR=ak.SR
B=60/150   # 0.4 s, the fast sixth revolution. The recoil lands on beat 20.4.
TAU=2*np.pi
sin=np.sin

def clock(beats):
    return np.arange(round(SR*B*beats))/SR

def ramp(x):
    s=np.clip(x,0,1)
    return s*s*(3-2*s)

def gate(t,start,attack,end,release):
    return ramp((t-start)/attack)*ramp((end-t)/release)

def phase(hz):
    return np.cumsum(hz)*(TAU/SR)

def filter_band(x,lo,hi):
    return signal.sosfilt(signal.butter(3,(lo,hi),btype='bandpass',fs=SR,output='sos'),x)

def grain(t,lo,hi,seed):
    y=filter_band(np.random.default_rng(seed).normal(size=len(t)),lo,hi)
    return y/y.std()

def stereo(x,pan=0):
    return np.array([x*np.sqrt(1-pan),x*np.sqrt(1+pan)])

def bus(t,*layers):
    audio=ak.timeline(len(t)/SR)
    for stem,gain in layers:
        ak.place(audio,stem,0,gain)
    return audio

def capture():
    """The horizon bends the 110 Hz orbital bed down to a low E."""
    t=clock(7.5)
    flex=ramp((t-.04)/.98)
    ring=phase(110*2**(-1.416*flex)+.64*sin(8*t)+.29*grain(t,3,13,1))
    body=np.tanh(1.4*sin(ring)+.33*sin(2*ring+1)+.17*sin(3*ring+.6))
    body*=gate(t,0,.73,3,1.96)*(.77+.23*sin(9*t))
    pull=phase(55+34*ramp((1.34-t)/.62)+45*np.exp(-((t-.58)/.22)**2))
    flexion=sin(pull+.94*sin(1.49*pull))*gate(t,0,.66,1.94,1.21)
    # Independently drifting modes produce a bowed, narrowing metallic chord.
    glass=ak.timeline(7.5*B)
    for i,ratio in enumerate((2.01,3.013,4.1,6.04,8.16,10.75)):
        tone=sin(ratio*ring+1.6*sin(t*(3.1+.87*i))+.21*grain(t,6,23,45+i))
        env=gate(t,i*.048,.76-.04*i,2.94-i*.12,1.49)
        glass+=stereo(tone*env,(-1)**i*.73)/(i+1)**.72
    pressure=grain(t,49,166,2)*gate(t,.12,.61,2.55,1.7)
    # Several stretched, reverse bell partials arrive together, but decay
    # into two offset images of the original orbital tone.
    lens=ak.timeline(7.5*B)
    for i,f in enumerate((329,494,656,881,1320,1688,2036)):
        q=t-.79-.028*i
        env=np.exp(-abs(q)*np.where(q<0,5.,3.6))
        tone=sin(phase(f*(1-.066*ramp((q+.1)/.46)))+.48*grain(t,5,31,58+i))
        lens+=stereo(tone*env*gate(t,0,.41,2.91,.36),(-1)**i*.86*ramp((1.46-t)/.77))/(1+i*.43)
    shimmer=stereo(grain(t,460,1630,81),-.69)+stereo(grain(t,320,1190,84),.7)
    lens+=.23*shimmer*gate(t,0,.74,1.73,.92)
    return bus(t,(stereo(body),-18),(stereo(flexion,.37*sin(4*t)),-28),
               (glass,-31),(stereo(pressure),-31),(lens,-31))

def spiral():
    """Start two beats after capture. Pitch and pulse follow azimuth, not fps."""
    t=clock(16)
    x=t+2*B
    u=np.clip(x/6.8,0,1)
    a=x*(.64+x*(.46+.089*x))+.00006*x**6-.081*(1-np.exp(-x/.30))
    turn=ramp((x-2.35)/.94)
    pulse=(.5+.5*np.cos(a))**3
    pan=.71*turn*sin(a+.93)
    rise=.29+.71*u**1.84
    env=gate(t,0,1.02,16*B,.48)*rise
    # Complementary octave bands hand off across a continuous acceleration.
    bend=(x-.8)*.22+.058*(x-.8)**2
    drive=ak.timeline(16*B)
    for octave in range(-4,3):
        pos=octave+bend
        freq=110*2**pos*(1+.009*turn*sin(a+.45))
        f=phase(freq)
        weight=np.exp(-((pos-.24)/1.18)**2)
        wave=sin(f+.35*sin(2*f+.48*sin(a)))+.17*sin(3*f+.5)
        motion=sin(f*1.503+.42*sin(4*t+octave)+.19*grain(t,2,9,76+octave))
        drive+=stereo((wave+.49*motion)*weight,.36*sin(a+octave)*turn)
    drive*=env*(.8+.2*pulse)
    chest=sin(phase(41.2+13.8*u+1.7*turn*sin(a)))
    sub=np.tanh(1.32*chest)*env*(.45+.55*pulse)
    # Hot strands overtaking the camera on the near half of every turn.
    grains=ak.timeline(16*B)
    for k,center in enumerate((164,326,495,981,1468)):
        wave=grain(t,center*.84,center*1.22,83+k)
        arc=(.5+.5*np.cos(a+.31*k))**(3+k*.63)
        grains+=stereo(wave*arc,pan)/(1+k*.64)
    grains*=env*(1-.51*u)
    glint=ak.timeline(16*B)
    for i,base in enumerate((330,490,659,994,1317,1974)):
        tone=sin(phase(base*(.75+.39*u**1.65+.007*turn*sin(a+i*.24)))+.27*grain(t,8,52,94+i))
        narrow=(.5+.5*np.cos(a+.58*i-.32))**(9+i)
        glint+=stereo(tone*narrow,pan*(-1)**i)/(1+i*.64)
    glint*=env
    # Narrow splinters torn from the hot lanes, softening as the turns merge.
    spray=ak.timeline(16*B)
    rng=np.random.default_rng(125)
    for pos in np.arange(len(t))[::1181]:
        if rng.random()>.23+.67*pulse[pos]: continue
        z=t[pos:pos+5700]-t[pos]
        f=rng.uniform(880,3960)*(1-.33*u[pos])
        chip=sin(TAU*f*z+1.1*rng.normal(size=len(z)))*ramp(z/.0016)*np.exp(-z*83)
        ak.place(spray,stereo(chip,rng.uniform(-.95,.95)),t[pos],rng.uniform(-13,0))
    spray*=gate(t,.2,.39,16*B,.54)*(.46+.54*u)
    echo=np.roll(glint[::-1],int(SR*.124),axis=1)*gate(t,.22,.25,16*B,.48)
    return bus(t,(drive,-22),(stereo(sub),-16),(grains,-36),(glint,-29),(echo,-35),(spray,-37))


def pinch():
    """Start on beat 15. At beat 19.7 the photon ring is a point."""
    t=clock(5)
    lock=ramp((t-.43)/1.30)
    env=gate(t,0,1.54,1.87,.21)
    # Two detuned images converge to one tone in the centre.
    strands=ak.timeline(5*B)
    for i,f in enumerate((82.4,165,247,415,662,930,1478)):
        for hand in (-1,1):
            weight=(1-lock**2)*hand
            bend=f*(.72+.59*lock+.093*weight)+2.9*weight*sin(21*t)
            p=phase(bend)
            tone=sin(p+.42*(1-lock)*grain(t,18,67,i+65+hand*30))
            strands+=stereo(tone*env,.98*weight)/((1+.66*i)*2)
    falling=phase(32+61*(1-lock)**1.9)
    floor=np.tanh(1.48*sin(falling)+.4*sin(2*falling))
    floor*=gate(t,.16,1.14,1.85,.26)
    pull=ak.timeline(5*B)
    for i,(lo,hi) in enumerate(((71,162),(165,335),(428,921),(1150,2647))):
        flicker=.68+.32*sin(23*t+31*t*t-.63*i)
        wave=flicker*grain(t,lo,hi,302+i)
        pull+=stereo(wave,(1-lock)*sin(24*t))*(.64**i)
    pull*=env**1.3
    pin=sin(TAU*1318.5*t+.3*sin(73*t))*gate(t,1.64,.13,1.94,.166)
    return bus(t,(strands,-19),(stereo(floor),-15),(pull,-26),(stereo(pin),-36))


def recoil():
    """The flash is sample zero. A short central crack then a much larger wave."""
    t=clock(9)
    p=phase(37.6+34*np.exp(-t/.39)+74*np.exp(-t/.036)+98*np.exp(-t/.004))
    core=np.tanh(1.4*sin(p)+.59*sin(2*p-.31)+.31*sin(3*p+.6))
    core*=gate(t,0,.009,2.5,.83)*np.exp(-t/1.03)
    # A broadband rip, followed by a lower, slower pressure front.
    snap=grain(t,525,5700,228)*np.exp(-t/.046)
    snap+=1.52*grain(t,200,1250,235)*np.exp(-t/.112)
    snap=np.tanh(snap)*gate(t,0,.004,.56,.18)
    mass=grain(t,52,159,76)+.66*grain(t,168,342,179)+.26*grain(t,302,711,44)
    mass=np.tanh(mass*1.27)*gate(t,0,.033,2.54,.69)*np.exp(-t/.71)
    air=ak.timeline(9*B)
    for j,hand in enumerate((-1,1)):
        dt=t-(.045+j*.043)
        # Bright, dispersive outer fronts. Width grows after the centre hits.
        rip=grain(t,169,760,125+j)*np.exp(-dt/.63)
        rip+=.57*grain(t,775,3271,159+j)*np.exp(-dt/.31)
        rip+=.85*grain(t,79,227,139+j)*np.exp(-dt/.91)
        env=gate(dt,0,.091,2.85,1.16)
        air+=stereo(np.tanh(rip)*env,hand*(.15+.81*ramp(t/.37)))
    # A low open fifth rings through the decaying wave.
    bell=ak.timeline(9*B)
    for i,f in enumerate((82.5,110,165,220,329.6,494.1,658.4)):
        for hand in (-1,1):
            b=phase(f*(1+.22*np.exp(-t/.36))+.57*hand)
            tone=sin(b+.72*grain(t,3,18,147+i+hand)*np.exp(-t))
            tone*=gate(t,.045,.33,3.58,1.72)*np.exp(-t/2.32)
            bell+=stereo(tone,hand*.88)/(2+i*.58)
    # Short, pitch-stretched lens images open in opposite directions
    # above the sub, leaving the centre clear for the escaping meteor.
    bow=ak.timeline(9*B)
    for hand in (-1,1):
        x=t-.078-.036*hand
        line=phase((167+hand*24)*(1+1.9*np.exp(-x/.23))+.74*sin(26*t))
        overtone=sin(line+.55*sin(2.5*line)+.52*grain(t,14,37,77+hand))
        bow+=stereo(overtone*gate(x,0,.17,1.56,1.33),hand*.94)
    return bus(t,(stereo(core),-9.5),(stereo(snap),-17),(stereo(mass),-13),
               (air,-20),(bell,-22),(bow,-26))


def escape():
    """Begin 0.4 s after the flash, as the split arms reveal the head."""
    t=clock(6.5)
    line=110*2**(ramp(t/.84))
    env=gate(t,0,.48,2.59,1.64)
    plume=ak.timeline(6.5*B)
    for i,h in enumerate((1,1.5,2,3.004,4.01)):
        f=phase(h*line+.66*sin(6*t+.9*i))
        x=sin(f+.36*grain(t,3,22,88+i))
        x*=env*gate(t,i*.055,.63,2.55-.15*i,1.1)
        plume+=stereo(x,(-1)**i*.65*sin(t*2.45))/(1+.47*i)
    shine=ak.timeline(6.5*B)
    for i,f in enumerate((440,658,880,1318)):
        q=t-.14-i*.089
        tail=gate(q,0,.26,1.92,1.59)
        shine+=stereo(sin(TAU*f*q+.57*sin(18*t))*tail,.78*(-1)**i)/(1+i*.51)
    return bus(t,(plume,-29),(shine,-29.5))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cue",choices=designs)
    parser.add_argument("output",type=Path)
    parser.add_argument("--pcm",type=Path,help="optional in-game 24 kHz interleaved stereo")
    args=parser.parse_args()
    data=designs[args.cue]().astype(float)
    hp=signal.butter(2,24,fs=SR,btype='highpass',output='sos')
    data=signal.sosfilt(hp,data)
    data=ak.fade(data,.006,.032)
    if not np.isfinite(data).all() or np.max(abs(data))>=.99:
        raise ValueError("check signal and headroom")
    sf.write(args.output,data.T,SR,subtype="FLOAT")
    if args.pcm:
        game=signal.resample_poly(data,1,2,axis=1)
        game[:,[0,-1]]=0
        np.rint(game.T*32767).astype('<i2').tofile(args.pcm)
        print("game peak",20*np.log10(abs(game).max()))

designs={"escape":escape,"recoil":recoil,"pinch":pinch,"spiral":spiral,"capture":capture}
if __name__=="__main__":
    main()
