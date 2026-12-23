"""Make short stereo restart cues and matched auditions from the archived A+B mix."""
from pathlib import Path
import json, re, subprocess, sys, tempfile
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt

HERE = Path(__file__).resolve().parent
SR = 48000
B = 60/120
T = np.arange(round(1.08*B*SR))/SR
N = len(T)

def ff(*args):
    return subprocess.run(['ffmpeg','-nostdin','-hide_banner','-y', *map(str,args)],
        capture_output=True, check=True, text=True).stderr

def meter(file,mono=False):
    filt = ('pan=mono|c0=.5*c0+.5*c1,' if mono else '') + 'ebur128=peak=true'
    summary = ff('-i',file,'-af',filt,'-f','null','-').split('Summary:')[-1]
    return [float(re.search(k+r':\s+([-\d.]+)',summary)[1]) for k in ('I','Peak')]

def probe(file):
    return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
        'stream=sample_rate,channels,duration,bits_per_sample','-of','json',file]))['streams'][0]

def match(path,out,target=-19.1):
    filt=f'loudnorm=I={target}:TP=-2.0:LRA=8:print_format=json'
    def stats(s): return json.loads(s[s.rindex('{'):s.rindex('}')+1])
    m=stats(ff('-i',path,'-af',filt,'-f','null','-'))
    measured=':'.join('measured_'+k+'='+m['input_'+k.lower()] for k in ['I','LRA','TP','thresh'])
    second=f"{filt}:{measured}:offset={m['target_offset']}:linear=true"
    report=stats(ff('-i',path,'-af',second,'-ar',SR,'-c:a','pcm_s24le',out))
    # Preserve identical shape even when loudnorm cannot do a linear pass on a one-shot.
    if report['normalization_type']!='linear' or abs(meter(out)[0]-target)>.1:
        gain=target-meter(path)[0]
        ff('-i',path,'-af',f'volume={gain}dB','-ar',SR,'-c:a','pcm_s24le',out)
    level,peak=meter(out)
    assert peak<=-1 and abs(level-target)<.16
    return dict(probe(out),LUFS=level,dBTP=peak,mono_LUFS=meter(out,True)[0])

def band(x,lo,hi):
    return sosfilt(butter(2,[lo,hi],fs=SR,btype='band',output='sos'),x,axis=0)

def env(on,attack,decay):
    u=np.maximum(0,T-on)
    return (1-np.exp(-u/attack))*np.exp(-u/decay)

def drop(on,low,sweep,decay):
    u=np.maximum(0,T-on)
    f=low+sweep*np.exp(-u/.018)+17*np.exp(-u/.105)
    phase=2*np.pi*np.cumsum(f*(T>=on))/SR
    # The upper harmonics survive a small speaker's low-frequency rolloff.
    wave=np.sin(phase)+.34*np.sin(phase*2+.65)+.16*np.sin(phase*3-.7)
    return wave*env(on,.002,decay)

def build(base,wide):
    rng=np.random.default_rng(175 if wide else 813)
    def hiss(lo,hi):
        shared=rng.standard_normal((N,1))
        return band(shared+.63*rng.standard_normal((N,2)),lo,hi)
    # Main impact sits under the 60-95 ms camera recoil, with a much faster initial snap.
    slap = (.167 if wide else .123)*B
    contact=env(0,.00024,.010)
    rebound=env(slap,.00046,.018)
    snap=hiss(1500,9400)*(.30*contact+.28*rebound)[:,None]
    tear=hiss(360,3300)*(.44*env(.001,.0012,.037)+.56*env(slap,.0006,.045))[:,None]
    thud=drop(.001,49,111,.054)*.30+drop(slap-(.017 if wide else .005),38,96,.096)*.48
    rush=hiss(220,2150)*env(.035,.055,.185)[:,None]*.32
    # The Doppler-like tail opens to the sides as the runner leaves the camera.
    sweep=band(base,540,8400)
    for ch in range(2):
        delay=(.085 if wide else .057)+.012*ch
        read=(T-delay)*(.82-.25*T)+.024
        rush[:,ch]+=np.interp(read,T,sweep[:,1-ch],left=0)*np.clip((T-delay)/.086,0,1)*1.18
    if wide:
        # Two narrow pressure jumps, each followed by a diffuse reflection.
        shock=np.zeros(N)
        for start,level in [(0,.58),(slap,.71)]:
            u=(T-start)/.010
            shock+=level*np.where((u>=0)&(u<1),1-2*u,0)
        snap+=band(shock,62,8700)[:,None]
        dry=snap+tear
        for ch in range(2):
            for delay,level in [(.025,.35),(.071,.24),(.175,.17)]:
                n=round((delay+.006*ch)*SR)
                rush[n:,ch]+=level*dry[:-n,1-ch]
    # Keep the original phase of the two recordings, clear space in the low mids.
    air=base*(.70 if wide else .84)
    air-=.30*band(base,210,580)
    mix=air+(1.18 if wide else .66)*snap+tear*(1.08 if wide else .68)
    mix+=thud[:,None]*(1.45 if wide else 1.18)+rush*(1.56 if wide else .96)
    mix+=hiss(40,164)*env(.033,.022,.153)[:,None]*(2.20 if wide else 1.12)
    mix=band(mix,30,10400)
    mix=np.tanh(1.21*mix)
    mix*=np.clip(T/.00032,0,1)[:,None]*np.clip((.536-T)/.204,0,1)[:,None]**2
    return mix

def from_pcm(file,out):
    ff('-f','s16le','-ar',24000,'-ac',2,'-i',file,'-ar',SR,'-c:a','pcm_f32le',out)

def main(tmp):
    original=HERE/'original.pcm'
    if '--stdin' in sys.argv:
        original=tmp/'original.pcm'
        original.write_bytes(sys.stdin.buffer.read())
    from_pcm(original,tmp/'base.wav')
    base,sr=sf.read(tmp/'base.wav')
    assert sr==SR and base.shape==(N,2)
    levels={}
    for name in ['original','weight','double']:
        pcm=original if name=='original' else HERE/(name+'.pcm')
        if name!='original':
            mix=build(base,name=='double')
            sf.write(tmp/'mix.wav',mix,SR,subtype='FLOAT')
            ff('-i',tmp/'mix.wav','-af','adelay=200:all=1,apad=whole_dur=1.75','-c:a','pcm_f32le',tmp/'lead.wav')
            level,peak=meter(tmp/'lead.wav')
            gain=min(-18.6-level,-3.55-peak)
            ff('-i',tmp/'mix.wav','-af',f'volume={gain}dB,aresample=24000,afade=t=in:d=0.00035,afade=t=out:st=0.52:d=0.02','-f','s16le',pcm)
        x=np.fromfile(pcm,dtype='<i2').reshape(-1,2)/32768
        win=np.mean(x.reshape(54,-1)**2,axis=1)
        from_pcm(pcm,tmp/'decoded.wav')
        ff('-i',tmp/'decoded.wav','-af','adelay=200:all=1,apad=whole_dur=1.75','-c:a','pcm_f32le',tmp/'solo.wav')
        levels[name]=dict(match(tmp/'solo.wav',HERE/(name+'.wav')),game=meter(tmp/'solo.wav'),
            peak_ms=10*int(win.argmax())+5,tail_db=round(10*np.log10(win[44:].max()/win.max()),2))
        print(name,levels[name])
    ff(*sum((['-i',HERE/(n+'.wav')] for n in levels),[]),'-filter_complex',
       '[0:a][1:a][2:a]concat=n=3:v=0:a=1','-c:a','pcm_s24le',HERE/'compare.wav')
    (HERE/'levels.json').write_text(json.dumps(levels,indent=2)+'\n')

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as temp: main(Path(temp))
