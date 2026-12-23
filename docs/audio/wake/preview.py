"""One stereo wake audition at a time. Run steps.cjs first to refresh the shared reference."""
from pathlib import Path
import sys, os, json, hashlib, array, math, re, subprocess, tempfile
here=Path(__file__).resolve().parent
os.chdir(here)
sources={int(x['key'][3:]):x for x in json.load(open('sources.json'))}
R=48000
N=9*R
def ff(*args):
    r=subprocess.run(['ffmpeg','-hide_banner','-nostats','-y',*map(str,args)],capture_output=True)
    if r.returncode: raise ValueError(r.stderr.decode()[-1000:])
    return r
def clip(key,t,rate,eq):
    x=sources[key]
    p=Path(x['file'])
    assert x['license']=='CC0' and hashlib.sha256(p.read_bytes()).hexdigest()==x['sha256']
    filter=f'aresample=48000,asetrate={round(R*rate)},aresample=48000,{eq},atrim=end_sample={N}'
    samples=array.array('f',ff('-ss',t,'-t',9*rate+.15,'-i',p,'-af',filter,'-ac',2,'-ar',R,'-f','f32le','-').stdout)
    assert len(samples)==2*N
    return samples
def fade(x):
    x=min(1,max(0,x))
    return x*x*(3-2*x)
def env(t):
    # The short solo is followed by six seconds in motion and a receding wake.
    if t<2.25: return fade(t/.11)*fade((2.19-t)/.20)*.87
    return fade((t-2.25)/.265)*fade((8.95-t)/.70)*(.57+.66*fade((t-3)/4.7))
def line(key,pos,rate,gain,filters):
    return (clip(key,pos,rate,filters),10**(gain/20))
def track(name):
    if name=='A':
        return [
          line(360631,38.7,.96,1.5,'highpass=f=87,lowpass=f=11900,equalizer=f=3100:t=q:w=1.1:g=-2'),
          line(570926,11.2,1.06,-5,'highpass=f=190,lowpass=f=4200')]
    if name=='B':
        return [
          line(570926,25.45,1.13,3.5,'highpass=f=124,lowpass=f=10500,equalizer=f=640:t=q:w=1:g=-2.5'),
          line(551436,4.15,.95,.5,'highpass=f=380,lowpass=f=6500'),
          line(512126,58,1.16,18,'highpass=f=470,lowpass=f=9000')]
    if name=='C':
        return [
          line(360631,51.75,.71,-1.7,'highpass=f=80,lowpass=f=11000,equalizer=f=2900:t=q:w=1:g=-2.4'),
          line(523022,.54,.93,-16.7,'highpass=f=66,lowpass=f=3100')]
    raise ValueError(name)
def meter(f,pre=''):
    log=ff('-i',f,'-af',pre+'ebur128=peak=true','-f','null','-').stderr.decode().split('Summary:')[-1]
    return [float(x) for x in re.findall(r'(?:I:|Peak:)\s+([\d.\-]+)',log)]
def wav(samples,dest):
    raw=dest.with_suffix('.raw')
    raw.write_bytes(samples.tobytes())
    ff('-f','f32le','-ar',R,'-ac',2,'-i',raw,'-c:a','pcm_f32le',dest)
def render(name,tmp):
    layers=track(name)
    flow=array.array('f',[0])*(2*N)
    for i in range(N):
        g=env(i/R)*(1.14 if name=="B" and i<2.25*R else 1)
        for j in (2*i,2*i+1):
            flow[j]=g*sum(samples[j]*gain for samples,gain in layers)
    raw=tmp/'flow.wav'
    wav(flow,raw)
    print('flow',meter(raw),meter(raw,'atrim=end=2.2,'))
    runner=array.array('f',Path('steps.f32').read_bytes())
    assert len(runner)==N
    for j in range(2*N):
        flow[j]+=runner[j//2]
    src=tmp/'mix.wav'
    wav(flow,src)
    print('mix',meter(src))
    dest=Path('preview')/(name+'.wav')
    def stats(r):
        log=r.stderr.decode()
        return json.loads(log[log.rindex('{'):log.rindex('}')+1])
    f='loudnorm=I=-24:LRA=18:TP=-3:print_format=json'
    a=stats(ff('-i',src,'-af',f,'-f','null','-'))
    f+=':linear=true:'+':'.join('measured_'+k+'='+a['input_'+k] for k in ['i','tp','lra','thresh'])+':offset='+a['target_offset']
    b=stats(ff('-i',src,'-af',f,'-ar',48000,'-c:a','pcm_s24le',dest))
    assert b['normalization_type']=='linear'
    print(dest, meter(dest),'mono',meter(dest,'pan=mono|c0=.5*c0+.5*c1,'),'solo',meter(dest,'atrim=end=2.2,'))
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=duration,sample_rate,bits_per_sample,channels','-of','json',dest]))['streams'][0]
    assert info['sample_rate']=='48000' and info['channels']==2 and info['bits_per_sample']==24 and float(info['duration'])==9
if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp:
        render(sys.argv[1],Path(tmp))
