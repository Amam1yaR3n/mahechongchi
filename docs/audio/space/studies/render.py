"""20 s original space sound studies for space-meteor.mp4. No game data is modified.
Run with numpy, scipy, soundfile, pyloudnorm and ffmpeg on PATH.
"""
from pathlib import Path
import subprocess
import numpy as np
from scipy import signal, ndimage
import soundfile as sf
import pyloudnorm as pyln
D=Path(__file__).resolve().parent
SR=48000
B=60/120
N=int(40*B*SR)
T=np.arange(N)/SR
tau=2*np.pi
def smooth(a,b,x):
    y=np.clip((x-a)/(b-a),0,1)
    return y*y*(3-2*y)
def hz(n):
    return 440*2**((n-69)/12)
def osc(f,t,phase=0):
    return np.sin(tau*(np.cumsum(f)/SR if np.ndim(f) else f*t)+phase)
def add(start,x,pan=0,send=.4):
    p=int(start*SR)
    if p>=N: return
    v=x[:N-p,None]*np.sqrt(np.array([1-pan,1+pan])*.5)
    dry[p:p+len(v)]+=v
    wet[p:p+len(v)]+=v*send

# Swells built from small detuned choirs. Keep the lowest register centred.
def bow(note,beat,duration,level,attack=3,tail=4,colour=.3,drift=.0009):
    t=T[:int(duration*B*SR)]
    env=smooth(0,attack*B,t)*(1-smooth((duration-tail)*B,duration*B,t))
    f=hz(note)
    for i,pan in enumerate([0,-.75,.75,-.4,.4]):
        width=.25 if f<105 else 1
        pitch=f*(1+width*drift*((i-2)*.6+np.sin(tau*rng.uniform(.08,.21)*t+rng.random()*tau)))
        phase=tau*np.cumsum(pitch)/SR+rng.random()*tau
        d=.75+.24*osc(rng.uniform(.11,.26),t,rng.random()*tau)
        x=np.sin(phase)+colour*d*(np.sin(2*phase)+.5*np.sin(3*phase)+.21*np.sin(5*phase)+.09*np.sin(8*phase))
        add(beat*B,level*env*d*x/np.sqrt(5),pan*width,.23 if f<120 else .7)

# Glass partials with different decay times. The reversed envelope catches light.
def glass(note,beat,level,pan,decay=1.3,rise=.024,reverse=False):
    t=T[:int(min(4*decay,6)*SR)]
    y=0
    for ratio,amp,life in [(1,1,1),(2.005,.31,.67),(2.994,.15,.55),(4.17,.057,.24),(6.38,.024,.16)]:
        bend=np.exp(-t*14)*.09
        y+=amp*np.sin(tau*hz(note)*ratio*t+bend)*np.exp(-t/(life*decay))
    y*=level*smooth(0,rise,t)*(1-smooth(t[-1]-.16,t[-1],t))
    if reverse:
        n=min(len(y),int(beat*B*SR))
        add(beat*B-n/SR,y[:n][::-1]*smooth(0,.33,t[:n]),pan,1.05)
    else:
        add(beat*B,y,pan,.96)
        for i in range(1,4):
            add((beat+i*.75)*B,y*(.30**i),pan*(-1)**i,.83)

def bloom(root,level):
    # Two reverse harmonics resolve at fusion, followed by a deep, rounded attack.
    for k,d in enumerate([19,26]):
        glass(root+d,18,level*.35,(-1)**k*.45,.52,.04,True)
    t=T[:3*SR]
    v=osc(hz(root-12)*(1+.67*np.exp(-t/.082)),t)
    add(18*B,level*1.25*v*smooth(0,.035,t)*np.exp(-t/.6),0,.14)
    for k,d in enumerate([12,19,26,31]):
        glass(root+d,18+k*.085,level*.62*(.72**k),(-1)**k*.18,1.55,.045)

def pulse(note,beat,amp,pan=0,life=.125):
    t=T[:int(1.5*SR)]
    p=tau*hz(note)*(t+.0038*(1-np.exp(-t*32)))
    env=smooth(0,.014,t)*np.exp(-t/life)
    add(beat*B,amp*env*(np.sin(p)+np.exp(-9*t)*(.56*np.sin(2*p)+.31*np.sin(3*p))),pan,.24)

def arc():
    # A. The close pulse gradually gives way to a wide Dadd9 over a low D.
    bow(38,0,24,.30,2,9)
    bow(45,0,20,.22,3,5)
    bow(52,1,18,.14,5,3)
    bow(57,4,16,.09,7,3)
    bow(62,12,8,.095,5,2)
    for i,b in enumerate([1.5,3.5,5.375,7.125,8.75,10.25,11.6,12.85,14,15,15.875,16.625]):
        pulse(38,b,.44-.017*i,0,.175)
        pulse(50,b+.29,.18-.009*i,.14,.09)
    for n,b,a,p in [(69,3,.10,-.48),(76,6.75,.069,.62),(74,11,.08,.23),(81,15,.058,-.42)]:
        glass(n,b,a,p,1.2,.085)
    bloom(50,.375)
    for n,a,s in [(38,.23,16),(45,.14,17),(54,.185,17.25),(57,.146,17),(64,.116,17.5),(69,.063,18)]:
        bow(n,s,41-s,a,2.5,15,.22)
    bow(47,26,18,.16,5,8,.19)
    bow(62,26,16,.075,6,7,.16)
    for n,b,a,p in [(81,20,.055,.61),(78,21.5,.087,-.58),(73,25.5,.074,.16),(76,30,.062,-.45),(69,35,.099,.52),(81,36,.047,-.38)]:
        glass(n,b,a,p,1.55,.1)

def drive():
    # B. Alternating octave impulses and an ascending bank with octave crossfades.
    bow(36,0,24,.18,2,6,.38)
    bow(43,0,22,.12,3,6,.35)
    bow(48,15,29,.147,5,11,.23)
    bow(55,18,25,.09,4,10,.13)
    beat=1
    i=0
    while beat<17:
        u=beat/17
        pulse(36,beat,.71-.12*u,0,.134-.044*u)
        pulse([55,60,62,67][i%4],beat+.21,.135,.43*(-1)**i,.09)
        beat+=1.8-1.22*u
        i+=1
    for i in range(-2,4):
        octaves=i+.118*T+.002*T*T
        freq=hz(36)*2**octaves
        env=np.exp(-((octaves-1.38)/1.2)**2)*smooth(0,3,T)*(1-smooth(8.4,9.4,T))
        add(0,.134*osc(freq,T)*env,(-1)**i*.31,.54)
    bloom(48,.355)
    for i,b in enumerate(np.arange(18,40,1.5)):
        pulse([36,48,43,55][i%4],b,.29 if i%2==0 else .18,.24*(-1)**i,.16)
        if i%3==1: glass([79,72,74,79,67][i//3],b+.5,.062,(-1)**i*.58,.95,.06)
    for b in [23,31,36]:
        glass(67,b,.08,.41,.7,.09,True)

def sky():
    # C. Scan the actual frame at each cue for a compact point in the sky.
    # Reject the HUD, planets, runner and the central wake. Elevation selects
    # a pentatonic pitch. Longitude determines pan, luminance sets amplitude.
    bow(35,0,31,.185,4,10,.15)
    bow(47,0,25,.15,3,9,.12)
    bow(54,2,39,.136,8,12,.182)
    bow(61,5,30,.08,11,14,.11)
    bow(42,16,29,.14,6,12,.16)
    bow(59,18,26,.11,9,13,.13)
    bow(66,24,19,.06,7,6,.11)
    video=D/'../../../speed/space-meteor.mp4'
    frames=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(video),'-vf','fps=2','-pix_fmt','gray','-f','rawvideo','-'])
    frames=np.frombuffer(frames,'u1').reshape(40,720,1280)
    for i,b in enumerate([2,5,6,10,14,17,18,21,25,29,31,35,38]):
        x0=[90,890,240,740][i%4]
        im=frames[b,100:537,x0:x0+245].astype(float)
        avg=ndimage.uniform_filter(im,17)
        score=np.where(avg<23,im-avg,0)
        y,x=np.unravel_index(np.argmax(score),im.shape)
        pan=((x0+x)/640-1)*.88
        note=[59,61,66,68,71,73,78,80,83][int((436-y)*9/437)]
        level=(.05+.079*im[y,x]/255)*(.91 if note>75 else 1.25)
        glass(note,b,level,pan,1.65,.06)
    glass(66,18,.18,.21,2.2,.13)
    glass(78,18,.072,-.45,.97,.08,True)

def render(name,compose):
    global dry,wet,rng
    rng=np.random.default_rng(753)
    dry=np.zeros((N,2))
    wet=dry.copy()
    compose()
    # Diffuse stereo tail with predelay, lower damping time for high frequencies.
    w=np.zeros_like(dry)
    t=T[:6*SR]
    for c in range(2):
        h=rng.normal(size=t.size)*smooth(.038,.111,t)*np.exp(-1.18*t)
        h=signal.sosfilt(signal.butter(2,[190,4800],fs=SR,btype='bandpass',output='sos'),h)
        h=h/np.linalg.norm(h)
        w[:,c]=signal.oaconvolve(.68*wet[:,c]+.32*wet[:,1-c],h)[:N]
    m=dry+w*.34
    m=signal.sosfilt(signal.butter(2,36,fs=SR,btype='highpass',output='sos'),m,axis=0)
    m*=((1-smooth(18.75,20,T))*smooth(0,.18,T))[:,None]
    target=-25
    m*=10**((target-pyln.Meter(SR).integrated_loudness(m))/20)
    assert np.max(np.abs(m))<.87
    sf.write(D/(name+'.wav'),m,SR,subtype='PCM_24')
    print(name,'mono',round(pyln.Meter(SR).integrated_loudness(m.mean(1)),2),'peak',20*np.log10(abs(m).max()))
if __name__=='__main__':
    for k,fn in zip(['A','B','C'],[arc,drive,sky]):
        render(k,fn)
