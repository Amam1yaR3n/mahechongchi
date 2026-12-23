"""Single cue preparation. Run the chosen directory's recipe from that directory.
By default only the monitor WAV is written. --install copies the checked PCM."""
from pathlib import Path
import array, hashlib, json, math, re, subprocess as sp, sys, tempfile

ROOT=Path(__file__).resolve().parents[3]
RATE=24000

def ff(*args):
    r=sp.run(['ffmpeg','-hide_banner','-nostats','-y',*map(str,args)],capture_output=True)
    if r.returncode: raise ValueError(r.stderr.decode()[-1000:])
    return r

def source(key):
    item=next(x for x in json.loads(Path('sources.json').read_text()) if x['key']==f'fs:{key}')
    path=Path(item['file'])
    assert item['license']=='CC0' and hashlib.sha256(path.read_bytes()).hexdigest()==item['sha256']
    return path

def cut(key,pos,ms,rate=1,eq='anull',attack=2,tail=42):
    n=ms*24
    filters=f'aformat=sample_fmts=fltp:channel_layouts=mono,aresample=48000,asetrate={round(rate*48000)},aresample={RATE},{eq},atrim=end_sample={n},afade=t=in:ns={attack*24},afade=t=out:ss={n-tail*24}:ns={tail*24-1}:curve=qsin'
    raw=ff('-ss',pos,'-t',ms*rate/1000+.08,'-i',source(key),'-af',filters,'-f','f32le','-').stdout
    a=array.array('f',raw)
    assert len(a)==n,(key,pos,len(a),n)
    return a

def mix(*layers):
    result=array.array('f',[0])*max(len(a)+ms*24 for a,db,ms in layers)
    for data,db,ms in layers:
        fac=10**(db/20)
        for j,v in enumerate(data,ms*24): result[j]+=v*fac
    return result

def rms(a):
    return 10*math.log10(sum(v*v for v in a)/len(a)+1e-14)

def master(data,path,target=-28):
    with tempfile.TemporaryDirectory() as tmp:
        raw=Path(tmp)/'float.wav'
        src=Path(tmp)/'raw'
        src.write_bytes(data.tobytes())
        ff('-f','f32le','-ar',RATE,'-ac',1,'-i',src,'-c:a','pcm_f32le',raw)
        def stats(r):
            log=r.stderr.decode()
            return json.loads(log[log.rindex('{'):log.rindex('}')+1])
        f=f'loudnorm=I={target}:LRA=18:TP=-3:print_format=json'
        a=stats(ff('-i',raw,'-af',f,'-f','null','-'))
        f+=':linear=true:'+':'.join('measured_'+k+'='+a['input_'+k] for k in ['i','tp','lra','thresh'])+':offset='+a['target_offset']
        b=stats(ff('-i',raw,'-af',f,'-ar',48000,'-c:a','pcm_s24le',path))
        assert b['normalization_type']=='linear'
        log=ff('-i',path,'-af','ebur128=peak=true','-f','null','-').stderr.decode().split('Summary:')[-1]
        i,peak=map(float,re.findall(r'(?:I:|Peak:)\s+([\d.\-]+)',log))
        print(path,'LUFS',i,'dBTP',peak)
        assert abs(i-target)<.7 and peak<-3
        info=json.loads(sp.check_output(['ffprobe','-v','error','-show_entries','stream=channels,sample_rate,duration,bits_per_sample','-of','json',path]))['streams'][0]
        assert info['channels']==1 and info['sample_rate']=='48000' and info['bits_per_sample']==24
        assert abs(float(info['duration'])-len(data)/RATE)<.001

def commit(name,pcm):
    p=ROOT/'src'/(name+'.pcm')
    if sys.argv[1:]==['--install']:
        p.write_bytes(pcm)
        print('installed',p.name,len(pcm))

def pack(clips,gains):
    pcm=array.array('h')
    for i,(a,g) in enumerate(zip(clips,gains,strict=True)):
        level=10**(g/20)
        peak=max(map(abs,a))*level
        print(i, round(peak,3),round(rms(a)+g,1),next((j//24 for j,x in enumerate(a) if abs(x)*level>.018),-1))
        assert peak<.94 and abs(a[0])+abs(a[-1])<.0001
        pcm.extend(round(x*level*32767) for x in a)
    return pcm

def steps(name,clips,gains):
    assert len(clips)==8 and len(set(map(len,clips)))==1
    bank=pack(clips,gains)
    n=len(bank)//8
    preview=array.array('f',[0])*(RATE*32//10)
    for i,k in enumerate([1,4,7,0,3,6,5,2,3,0,7,6]):
        for j,x in enumerate(bank[k*n:(k+1)*n],4800+5760*i):
            preview[j]+=x/32768
    master(preview,'steps.wav')
    commit(name+'-steps',bank.tobytes())
