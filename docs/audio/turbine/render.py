"""Audition wind turbine destruction. Python 3.12 and FFmpeg 7, no game edits."""
from pathlib import Path
from tempfile import TemporaryDirectory
import array, hashlib, json, math, os, re, subprocess

ROOT = Path(__file__).resolve().parent
INTRO = 2.3
DURATION = INTRO + 7.9

def ff(*args):
    r = subprocess.run(['ffmpeg','-hide_banner','-nostats','-y',*map(str,args)],
                       stderr=subprocess.PIPE,stdout=subprocess.DEVNULL,text=True)
    if r.returncode: raise RuntimeError(r.stderr[-2000:])
    return r.stderr

def score(name):
    rows = []
    a, b, c = (name == k for k in 'ABC')
    def put(t, source, pos, rate, db, pan, duration, hp=50, lp=12000, attack=.003, release=.09):
        rows.append((t,source,pos,rate,db,pan,duration,hp,lp,attack,release))

    def blade(t,p,g):
        # Fiber snap, then the detached blade sweeps out to the side.
        rate = .62 if a else .48 if b else .87
        put(t-.011/rate,108274,.339,rate,g-7,p,.29,135,10400)
        put(t+.016,51044,.148,.91 if c else .72,g-(7 if c else 14),p,.27,155,8100)
        put(t+.01,427979,3.414,.41 if a else .33 if b else .54,g-4,p*.55,.48,60,7700,.023,.16)
        put(t+.075,132724,9.86,1.31,g+4,p,.59,75,8600,.11,.22)
        if b: put(t+.04,730959,12.43,.86,g-11,p,.8,50,5800,.14,.3)

    def hub(t,p,g):
        put(t,244983,0,.71 if a else .53 if b else .9,g-(12 if c else 11),p,.81,40,6800,.001,.24)
        put(t+.025,51044,.175,.65 if a else .5 if b else .96,g-6,p,.41,130,8600)
        if a: put(t+.048,675486,40.21,1.09,g-7,p+.15,.35,120,5700,.02,.11)
        if b: put(t-.035,218888,1.003,.61,g-7,p,.82,32,1900,.007,.32)
        if c: put(t+.022,562198,.039,.67,g-16,p+.17,.42,230,8900)
        put(t+.055,427979,10.18,.43,g-10,p+.18,.66,60,5700,.055,.22)

    def tower(t,p,g,head_on=False):
        # The sections hinge for 280 ms before the joints fail.
        if head_on:
            put(t,244983,0,.42,g-9,p,.88,34,2800,.001,.47)
            put(t-.015,245714,.19,.53,g-5,p,.55,90,7900)
        if a:
            put(t-.005,675486,2.209,.86,g-1,p,.68,84,4900,.012,.23)
            put(t+.24,406197,.292,.66,g-6,p,.85,35,5100,.01,.33)
            put(t+.31,245714,.194,.64,g-8,p+.16,.46,260,7800)
        if b:
            put(t-.012,556714,.85,.72,g+13,p,.74,55,4100,.04,.23)
            put(t+.025,675486,41.22,.68,g-7,p,.54,110,4400,.04,.21)
            put(t+.24,218888,1.0,.59,g-3,p,.96,29,3900,.012,.27)
            put(t+.27,587443,.045,.43,g-13,p+.2,.7,125,6400,.013,.25)
        if c:
            put(t,556708,.58,.78,g-11,p,.46,69,4100)
            put(t+.225,570004,.02,.78,g-2,p,.69,45,4600,.01,.32)
            put(t+.267,587443,.04,.7,g-11,p+.15,.39,150,9800)
            put(t+.37,51044,.19,.79,g-9,p-.12,.28,110,6100)
        put(t+.23,132720,12.96,1.17,g-3,p,.7,38,1400,.035,.31)

    blade(.22,-.48,.7 if a else -.6 if b else 0)
    hub(1.25,.32,-1.9 if c else 0)
    # The three shots are numbered in frames in the project's half-speed film.
    at = lambda frame: INTRO + frame/60
    direct = at(88)
    put(direct-1.18,132724,9.11,1.08,7,0,1.24,70,8400,.41,.08)
    tower(direct,0,0,True)
    put(direct+.06,469608,0,1.05,-13,-.24,.69,105,6700,.002,.3)
    for offset,water in [(0,True),(178,False)]:
        p = -.12 if water else -.24
        start = len(rows)
        blade(at(171+offset),p-.17,-3)
        hub(at(175+offset),p,-3)
        tower(at(178+offset),p,-1)
        if not water:
            for i in range(start,len(rows)):
                t,k,pos,rate,db,pan,d,hp,lp,fi,fo=rows[i]
                rows[i]=(t,k,pos,rate*.91,db,pan,d,hp,lp,fi,fo)
        if water:
            put(at(204),469608,0,.68,-6,.16,1.13,42,9800,.002,.37)
            put(at(218),442773,0,.84,-10,.45,1.32,54,7900,.014,.58)
            put(at(217),244983,0,.38,-17,.37,.52,55,1450,.002,.26)
        else:
            for frame,rate,db,pan in [(383,.76,-4,.02),(404,.54,0,.33)]:
                put(at(frame)-.024,218888,1.01,rate,db-6,pan,.83,34,1250,.009,.33)
                put(at(frame)-.022,513694,.121,rate,db-2,pan,.61,82,7900,.006,.21)
            put(at(405),244983,0,.51 if a else .39 if b else .59,-17,.33,.76,52,2100,.004,.39)
            put(at(409),51044,.15,.57,-9,.53,.54,103,5400,.016,.28)
    return rows

def build(rows, dest):
    args,graph=[],[]
    for i,(t,k,pos,rate,db,p,d,hp,lp,fi,fo) in enumerate(rows):
        args.extend(['-ss',pos,'-t',d*rate+.1,'-i',next(Path('source').glob(f'fs_{k}_*'))])
        left,right=math.cos((1+p)*math.pi/4),math.sin((1+p)*math.pi/4)
        graph.append(f'[{i}:a]aformat=sample_fmts=fltp:channel_layouts=mono,aresample=48000,asetpts=N/SR/TB,'
                     f'asetrate={round(rate*48000)},aresample=48000,atrim=duration={d},asetpts=N/SR/TB,'
                     f'highpass=f={hp},lowpass=f={lp},afade=t=in:d={fi},afade=t=out:st={d-fo}:d={fo},'
                     f'volume={db}dB,pan=stereo|c0={left:.6f}*c0|c1={right:.6f}*c0,adelay={round(t*1000)}:all=1[a{i}]')
    graph.append(''.join(f'[a{i}]' for i in range(len(rows)))+
                 f'amix=inputs={len(rows)}:normalize=0,volume=-6dB,apad=whole_dur={DURATION},atrim=duration={DURATION}[mix]')
    ff(*args,'-filter_complex',';'.join(graph),'-map','[mix]','-ar',48000,'-c:a','pcm_f32le',dest)

def meter(file,prefix=''):
    summary=ff('-i',file,'-vn','-af',prefix+'ebur128=peak=true','-f','null','-').split('Summary:')[-1]
    return [float(n) for n in re.findall(r'(?:I:|Peak:)\s+([\d.\-]+)',summary)]

def master(mix,dest):
    def stats(log): return json.loads(log[log.rindex('{'):log.rindex('}')+1])
    filt='loudnorm=I=-24:LRA=16:TP=-3:print_format=json'
    first=stats(ff('-i',mix,'-af',filt,'-f','null','-'))
    filt+=':linear=true:'+':'.join('measured_'+k+'='+first['input_'+k] for k in ['i','tp','lra','thresh'])+':offset='+first['target_offset']
    result=stats(ff('-i',mix,'-af',filt,'-ar',48000,'-c:a','pcm_s24le',dest))
    assert result['normalization_type'] == 'linear'
    print(dest,first['input_i'],first['input_tp'],result['normalization_type'],meter(dest),'mono',meter(dest,'pan=mono|c0=0.5*c0+0.5*c1,'))
    print('blade, hub, hit, sea, land', [meter(dest,f'atrim=start={s}:end={e},') for s,e in [(0,1),(1,2.3),(2.3,5),(5,8),(8,10.2)]])

def verify(path, seconds):
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
        'stream=codec_type,sample_rate,channels,duration,nb_frames','-of','json',path]))['streams']
    for stream in info:
        assert abs(float(stream['duration'])-seconds)<.025, (path,stream)
        if stream['codec_type']=='audio':
            assert stream['channels']==2 and stream['sample_rate']=='48000'
        else:
            assert int(stream['nb_frames'])==474
    loud, peak=meter(path)
    assert peak <= -3 and abs(loud+24)<1, (path,loud,peak)
    mono=meter(path,'pan=mono|c0=0.5*c0+0.5*c1,')[0]
    assert abs(mono-loud)<4
    data=array.array('f',subprocess.check_output(['ffmpeg','-v','error','-i',path,'-vn','-ar','12000','-ac','1','-f','f32le','-']))
    for t in ([.22,1.25] if seconds==DURATION else []) + [seconds-7.9+n/60 for n in [88,175,195,205,220,353,373,384,405]]:
        assert max(map(abs,data[round(t*12000):round((t+.14)*12000)]))>.015, (path,t)
    print(path,loud,peak,mono)

if __name__=='__main__':
    os.chdir(ROOT)
    Path('preview').mkdir(exist_ok=True)
    with TemporaryDirectory() as tmp:
        tmp=Path(tmp)
        for item in json.loads(Path('sources.json').read_text()):
            assert item['license']=='CC0' and hashlib.sha256(Path(item['file']).read_bytes()).hexdigest()==item['sha256']
        picture=tmp/'game.mp4'
        ff('-i','../../speed/turbine.mp4','-an','-vf','settb=1/60,setpts=N','-r',60,
           '-c:v','libx264','-crf',18,'-preset','fast','-pix_fmt','yuv420p',picture)
        for name in 'ABC':
            raw=tmp/'mix.wav'
            build(score(name),raw)
            dest=Path('preview')/(name+'.wav')
            master(raw,dest)

            video=dest.with_suffix('.mp4')
            ff('-i',picture,'-ss',INTRO,'-i',dest,'-map','0:v','-map','1:a','-c:v','copy',
               '-c:a','aac','-b:a','224k','-movflags','+faststart',video)
            verify(dest,DURATION)
            verify(video,7.9)
