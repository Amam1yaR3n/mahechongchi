"""Matched ship auditions, based on the project's half-speed footage. Python 3 + FFmpeg."""
from pathlib import Path
from tempfile import TemporaryDirectory
import array, hashlib, json, math, os, re, subprocess

ROOT = Path(__file__).resolve().parent
# Ranges are [first frame, end frame). Restore gameplay timing at 60 Hz.
SHOTS = [('steamer',246,390),('steamer',390,540),('red-sails',120,210),
         ('red-sails',246,390),('red-sails',390,540),('interactions',162,270)]
DURATION=sum(b-a for _,a,b in SHOTS)/60
def time(shot,frame):
    return (sum(b-a for _,a,b in SHOTS[:shot])+frame-SHOTS[shot][1])/60

def recipes(name):
    rows=[]
    a,b,c=(name==v for v in 'ABC')
    def put(t,k,pos,rate,db,pan,d,hp=48,lp=10500,fi=.003,fo=.13):
        assert 0 <= t and 0 < fi+fo < d and t+d <= DURATION+.001
        rows.append((t,k,pos,rate,db,pan,d,hp,lp,fi,fo))
    def entry(t,pan,g,part):
        # Air displaced on contact, the breaking wave, then a short bubbling tail.
        if part=='hull':
            put(t,529794,.165,.68 if b else .82,g+1,pan,.99,34,7800,.004,.32)
            put(t+.065,320330,6.365 if pan>0 else 2.329,.86 if b else 1.02,g-5,pan*.6,.88,86,9600,.026,.38)
            if b: put(t+.205,161717,5.98,.83,g-8,pan,.82,48,3300,.095,.35)
        elif part=='funnel':
            if pan > .5:
                put(t,479071,.246,.62 if b else .79,g+4,pan,.69,80,8100,.005,.27)
                put(t+.045,161717,17.515,1.02,g-10,pan,.57,79,3800,.038,.24)
            else:
                put(t,529794,.165,.83 if b else 1.05,g+1,pan,.78,41,8300,.003,.28)
                put(t+.069,320330,6.408,1.12,g-7,pan-.09,.77,118,8900,.024,.32)
        elif part=='mast':
            put(t,479071,.259,.83 if pan < .4 else 1.18,g+5,pan,.63,110,10500,.003,.29)
            if pan < .4:
                put(t+.018,616858,1.286,1.22,g-10,pan,.26,139,5100,.002,.12)
                put(t+.019,320330,2.31,.88 if b else 1.01,g-4,pan+.16,.79,132,10600,.024,.32)
            else:
                put(t+.06,320330,6.4,1.28,g-6,pan,.56,178,11400,.04,.25)
        else:
            put(t,479071,.244,.69 if b else .87 if a else 1.07,g+5,pan,.68,88,11700,.004,.25)
            put(t+.005,521950,.034,.66 if b else .82,g+1,pan,.51,46,3400,.006,.24)
            put(t+.04,320330,2.354,1.12 if c else .96,g-9,pan*.78,.58,145,9200,.03,.28)
    def stack(t,g):
        if a:
            put(t,504921,.059,.62,g+1,-.12,.76,80,7800)
            put(t+.024,500008,28.76,.96,g-6,.08,.56,90,3800,.034,.21)
        elif b:
            put(t,859154,0,.69,g-6,-.06,.71,42,3700)
            put(t-.015,500008,27.68,.7,g-6,.09,.78,68,3600,.075,.28)
        else:
            put(t,157300,.696,.45,g-6,.05,.46,125,7900)
            put(t+.009,445778,2.678,.79,g+6,-.17,.55,100,6800,.013,.18)
        put(t+.088,859154,.01,.89 if c else .64,g-9,.22,.51,61,5200,.005,.24)
    def steel(t):
        put(t,859154,0,.51 if b else .81 if c else .63,-4,0,.82,33,5300,.002,.29)
        if a:
            put(t+.015,157300,.693,.34,-8,-.2,.67,95,6400)
            put(t+.036,543627,67.833,.77,-6,.14,.79,47,3000,.045,.31)
            put(t+.14,504921,.067,.69,-2,.25,.64,98,7700)
        elif b:
            put(t-.1,543627,67.01,.69,-5,0,1.15,31,2100,.11,.41)
            put(t+.03,705629,.71,.53,-12,.2,.76,85,5600,.018,.35)
            put(t+.19,859154,0,.42,-7,-.25,.79,35,4100,.002,.28)
        else:
            put(t+.018,504921,.064,.89,0,-.11,.6,76,9500)
            put(t+.065,157300,.84,.59,-7,.27,.42,210,8800)
            put(t+.202,859154,0,1.13,-9,-.28,.38,120,7000)
    def cloth(t,g):
        cut = .419 if g==0 else 2.258 if g==-6 else 3.424
        if a:
            put(t,133440,cut,1.16,g-4,-.21,.54,180,8800,.005,.135)
            put(t+.059,93346,.596,.93,g-4,.3,.47,210,8300)
        if b:
            put(t,133440,2.258 if g==0 else cut-.013,.75,g-3,-.18,.65,130,7900,.009,.21)
            put(t+.105,93346,.6,.68,g-4,.26,.57,120,6900)
        if c:
            put(t,133440,cut,1.52,g-5,-.17,.38,171,9900)
            put(t+.086,93346,.62,1.33,g-3,.3,.38,190,9700)
        put(t+.032,870601,(3.15 if a else 5.51) if g==0 else 1.29,.85 if b else 1.22 if c else 1,g+1,.34,.84,66,8400,.045,.32)
    def mast(t,g):
        put(t,351422,.207,.5 if b else .72,g-4,-.17,.27,78,8900,.003,.09)
        if a:
            put(t+.01,467014,26.768,.63,g+1,.04,.74,56,7800)
            put(t+.115,873248,6.928,.84,g-6,.31,.52,150,8700)
        elif b:
            put(t+.018,467014,45.182,.49,g,.1,.84,39,6300,.008,.25)
            put(t+.073,616858,38.863,.56,g-6,-.06,.62,35,4800)
        else:
            put(t+.025,873248,12.846,1.12,g-2,.17,.48,110,9800)
            put(t+.122,467014,18.049,.89,g-1,-.16,.4,98,9100)
        put(t+.1,870601,3.38,.88,g-3,.36,.64,65,6500,.06,.28)
    def hull(t,small=False):
        g=-3 if small else 0
        r=1.23 if small else 1
        put(t,616858,9.639 if small else 38.864,r*(.48 if b else .64 if a else .78),g-4,-.05,.55,42,5600,.003,.24)
        if a:
            put(t+.018,873248,10.066,r*.7,g-1,-.25,.74,78,8500)
            put(t+.093,467014,100.201,r*.68,g,.2,.77,60,7500,.004,.3)
        elif b:
            put(t+.016,257752,.024 if not small else 1.08,r*.76,g-11,.1,.79,46,6000,.009,.32)
            put(t+.15,467014,45.2,.62*r,g-3,-.22,.67,42,5000)
        else:
            put(t+.008,351422,.21,r*.91,g-3,.09,.24,132,10300,.004,.09)
            put(t+.032,873248,6.926,r*.92,g-2,-.18,.55,95,10600)
            put(t+.11,467014,97.126,r*1.03,g+1,.31,.48,90,9300)
        if not small:
            put(t+.19,616858,9.643,.71,-6,.33,.45,68,7600)
    return rows,stack,steel,cloth,mast,hull,entry

def score(name):
    rows,stack,steel,cloth,mast,hull,entry=recipes(name)
    stack(time(0,282),-1)
    entry(time(0,334),.46,-3,'funnel')
    entry(time(0,345),.62,-6,'funnel')
    stack(time(1,424),-6)
    steel(time(1,437))
    entry(time(1,453),-.17,-5,'hull')
    entry(time(1,463),.24,-5,'hull')
    entry(time(1,480),.44,-7,'funnel')
    cloth(time(2,137),0)
    cloth(time(3,282),-6)
    mast(time(3,290),0)
    entry(time(3,338),.31,-3,'mast')
    entry(time(3,346),.55,-5,'mast')
    cloth(time(4,421),-9)
    mast(time(4,430),-5)
    hull(time(4,441))
    entry(time(4,454),-.13,-5,'hull')
    entry(time(4,465),.35,-6,'hull')
    hull(time(5,187),True)
    entry(time(5,204),-.24,-3,'boat')
    entry(time(5,219),.39,-4,'boat')
    # Small offsets by shot keep quiet details comparable across takes.
    trims={'A':(.5,-.8,.25,0,-.3,0), 'B':(0,-1.55,.6,-.1,.86,1.5), 'C':(-1.3,-.1,.54,0,0,-.2)}
    return [(t,k,pos,rate,db+trims[name][sum(t>=s for s in (2.4,4.9,6.4,8.8,11.3))],*rest)
            for t,k,pos,rate,db,*rest in rows]
def ff(*args):
    r = subprocess.run(['ffmpeg','-hide_banner','-nostats','-y',*map(str,args)],
                       stderr=subprocess.PIPE,stdout=subprocess.DEVNULL,text=True)
    if r.returncode: raise RuntimeError(r.stderr[-2000:])
    return r.stderr

def build(rows, dest):
    args,graph=[],[]
    for i,(t,k,pos,rate,db,p,d,hp,lp,fi,fo) in enumerate(rows):
        args.extend(['-ss',pos,'-t',d*rate+.1,'-i',next(Path('source').glob(f'fs_{k}_*'))])
        left,right=math.cos((1+p)*math.pi/4),math.sin((1+p)*math.pi/4)
        graph.append(f'[{i}:a]aformat=sample_fmts=fltp:channel_layouts=mono,aresample=48000,asetpts=N/SR/TB,'
                     f'asetrate={round(rate*48000)},aresample=48000,atrim=duration={d},asetpts=N/SR/TB,'
                     f'highpass=f={hp},lowpass=f={lp},afade=t=in:d={fi},afade=t=out:st={d-fo}:d={fo},'
                     f'volume={db}dB,pan=stereo|c0={left:.6f}*c0|c1={right:.6f}*c0,adelay={round(t*1000)}:all=1,apad=whole_len={round(48000*DURATION)}[a{i}]')
    graph.append(''.join(f'[a{i}]' for i in range(len(rows)))+
                 f'amix=inputs={len(rows)}:normalize=0:duration=first,volume=-6dB,asetpts=N/SR/TB,atrim=end_sample={round(48000*DURATION)}[mix]')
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
    print('events', [meter(dest,f'atrim=start={s}:end={e},')[0] for s,e in zip([0,2.4,4.9,6.4,8.8,11.3],[2.4,4.9,6.4,8.8,11.3,DURATION])])

def picture(path):
    args,graph=[],[]
    for i,(file,first,last) in enumerate(SHOTS):
        args.extend(['-i',Path('../../speed')/(file+'.mp4')])
        graph.append(f'[{i}:v]trim=start_frame={first}:end_frame={last},setpts=PTS-STARTPTS[v{i}]')
    graph.append(''.join(f'[v{i}]' for i in range(len(SHOTS)))+
                 f'concat=n={len(SHOTS)}:v=1:a=0,settb=1/60,setpts=N,scale=960:540:flags=lanczos[film]')
    ff(*args,'-filter_complex',';'.join(graph),'-map','[film]','-r',60,'-c:v','libx264','-crf',18,
       '-pix_fmt','yuv420p','-preset','fast',path)

def verify(path):
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
        'stream=codec_type,sample_rate,channels,duration,nb_frames,bits_per_sample','-of','json',path]))['streams']
    for stream in info:
        assert abs(float(stream['duration'])-DURATION)<.025, (path,stream)
        if stream['codec_type']=='audio':
            assert stream['channels']==2 and stream['sample_rate']=='48000'
            if path.suffix=='.wav': assert stream['bits_per_sample']==24
        else:
            assert int(stream['nb_frames'])==round(DURATION*60)
    data=array.array('f',subprocess.check_output(['ffmpeg','-v','error','-i',path,'-vn','-ar','12000','-ac','1','-f','f32le','-']))
    for i,frames in enumerate([[282,334],[424,437,453],[137],[282,290,338],[421,430,441,454],[187,204,219]]):
        for frame in frames:
            pos=round(time(i,frame)*12000)
            assert max(map(abs,data[pos:pos+1920]))>.009,(path,frame)
    for i,(_,first,_) in enumerate(SHOTS):
        cut=round(time(i,first)*12000)
        assert max(map(abs,data[max(0,cut-100):cut+100]))<.001,(path,i)
    loud,peak=meter(path)
    mono=meter(path,'pan=mono|c0=0.5*c0+0.5*c1,')[0]
    assert abs(loud+24)<.65 and peak<-3 and abs(mono-loud)<4
    print(path,loud,peak,mono)
    return loud

if __name__=='__main__':
    os.chdir(ROOT)
    Path('preview').mkdir(exist_ok=True)
    manifest=json.loads(Path('sources.json').read_text())
    for item in manifest:
        assert item['license']=='CC0' and hashlib.sha256(Path(item['file']).read_bytes()).hexdigest()==item['sha256']
    with TemporaryDirectory() as tmp:
        movie=Path(tmp)/'film.mp4'
        picture(movie)
        levels=[]
        for n in 'ABC':
            raw=Path(tmp)/'mix.wav'
            build(score(n),raw)
            dest=Path('preview')/(n+'.wav')
            master(raw,dest)
            levels.append(verify(dest))
            video=dest.with_suffix('.mp4')
            ff('-i',movie,'-i',dest,'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','224k','-movflags','+faststart',video)
            verify(video)
        assert max(levels)-min(levels)<.31

    # Compare one vessel at a time, keeping each take's mastered levels.
    for vessel,start,end in [('steamer',0,4.9),('red-sails',4.9,11.3),('boat',11.3,DURATION)]:
        files=[Path('preview')/(n+'.wav') for n in 'ABC']
        args=[arg for path in files for arg in ('-i',path)]
        parts=[f'[{i}:a]atrim=start={start}:end={end},asetpts=PTS-STARTPTS[v{i}]' for i in range(3)]
        dest=Path('preview')/(vessel+'-ABC.wav')
        ff(*args,'-filter_complex',';'.join(parts+['[v0][v1][v2]concat=n=3:v=0:a=1[out]']),
           '-map','[out]','-ar',48000,'-c:a','pcm_s24le',dest)
        info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
             'stream=duration,channels,sample_rate,bits_per_sample','-of','json',dest]))['streams'][0]
        assert abs(float(info['duration'])-3*(end-start))<.001
        assert info['channels']==2 and info['sample_rate']=='48000' and info['bits_per_sample']==24
        print(dest,meter(dest),meter(dest,'pan=mono|c0=0.5*c0+0.5*c1,'))
