"""Audition the same four ancient-building cues separately and against captured gameplay."""
from pathlib import Path
from tempfile import TemporaryDirectory
import array, hashlib, json, math, os, re, subprocess

ROOT=Path(__file__).resolve().parent
DURATION=6.6
def score(name,film=False,*,event=None,take=0):
    choices='CAAB' if name=='mix' else name*4
    rows=[]
    stages=('tiles','doors','hit','collapse')
    def cue(event,t,pan=0,gain=0,variant=0):
        choice=choices[stages.index(event)]
        a,b,c=(choice==v for v in 'ABC')
        gain+=trims[choice][stages.index(event)]
        if name=='mix': gain+=(-1.04,-.25,-.23,.24)[stages.index(event)]
        # foreground cue followed by stereo detail, measured from the first broken frame
        x=variant%2
        distant=film and event=='collapse' and variant in (1,2,4,6)
        if event=='collapse': x=1-x
        pitch=(1,.93,1.11,.97,1.06,.89,1.16,1.03)[variant]
        def put(dt,k,pos,rate,db,side,d,hp=55,lp=9800,fi=.003,fo=.105):
            dt/=pitch
            if distant: lp=min(lp,4300)
            rate*=pitch
            duration=min(d/pitch,DURATION-t-dt-.015)
            if duration<.085:return
            assert 0<=t+dt and abs(pan+side)<1
            rows.append((t+dt,k,pos,rate,db+gain,pan+side,duration,hp,lp,fi,min(fo,duration*.48)))
        def clay(dt,alt,g,side):
            # The four attacks in Brsjak's recording are actual rooftop ceramics.
            pos=(1.688,3.731,6.338,4.935)[alt%4]
            put(dt,623130,pos,(.76 if a else .62 if b else .91)+.045*(alt%3),g,side,
                .69 if not c else .51,124,8800 if not c else 11200,fo=.18)
        if event=='tiles':
            put(0,400645,68.16 if not x else 70.064,.85 if a else .66 if b else 1.03,2 if not b else 3,0,.36)
            put(.038,734610,8.827 if not x else 4.105,.69 if a else .56 if b else .89,
                -4 if not c else -2,-.21,.52,170,7600,fo=.16)
            clay(.074,x,1 if not b else -1,.25)
            if b:
                put(.003,502511,.067,.68,10,0,.68,50,3900,fo=.26)
                put(.21,596484,.685,.66,1,.18,.72,63,5800)
            if c:
                put(.15,554367,1.598,.8,-8,.01,.31,192,6500,fo=.14)
                clay(.255,3,-6,-.24)
            else: clay(.29,2+x,-6,-.18)
        if event=='doors':
            put(0,856631,.266,.76 if a else .6 if b else .95,2,0,.61,48,8400)
            put(.048,400645,70.055 if not x else 68.15,.94 if not b else .7,1,-.16,.55,88)
            if a:
                put(.015,873248,4.725,.79,1,.12,.54)
                put(.14,349273,.435,.94,-4,.31,.54)
            elif b:
                put(.01,723974,.048,.83,-11,0,.73,38,4100,fo=.28)
                put(.17,349273,.431,.7,-2,.21,.74,52)
            else:
                put(.008,383347,44.498,1.03,-12,.08,.39)
                put(.145,589866,2.867,.97,-3,.23,.46)
                clay(.21,3,-6,-.23)
        if event in ('hit','collapse'):
            hit=event=='hit'
            # Short post impact and shear, then a separate load on the next beam.
            if hit:
                put(0,676730,6.498 if not x else 11.523,.8 if a else .62 if b else .99,
                    -4 if not c else -6,0,.44,39,7100)
            else:
                put(0,502511,.078,.77 if not c else 1.07,5 if not c else 1,-.20,.62,60,5100)
            lead=.022 if hit else .094
            if distant:
                put(0,400645,68.153 if x else 72.149,.75,0,.08,.46)
                put(.035,856631,.278,.77,-1,-.16,.46)
                if b: put(.06,652709,2.495,.89,-15,0,.65,48,3900,.045,.31)
                if a: put(.095,467014,15.542,.76,-1,.14,.52,69)
                clay(.135,variant,0 if c else -4,.21)
                return
            if a:
                put(lead,467014,12.815 if not x else 27.02,.78 if hit else .67,1,.045,.73,46)
                put(lead+.044,873248,6.926 if not x else 4.726,.87,-1,-.12,.57,79)
                put(lead+.14,400645,72.16,.75,-2,.15,.47,55,6500)
                put(lead+.207,349273,.432,.77,-3,-.26,.74,59,7100,fo=.23)
                if not hit:
                    put(.152,652709,2.318,1.09,-15,0,1.06,47,4600,.053,.45)
                    put(.353,676730,16.001,.74,-7,-.14,.49,46,4800)
                    put(.53,589866,8.445,.64,-3,.34,.81)
                clay(.123 if hit else .234,1+x,-2,.27)
                clay(.34 if hit else .54,3-x,-5,-.23)
            if b:
                put(lead,723974,.052,.79 if not x else .85,-9,0,.85,32,5100,fo=.29)
                put(lead+.026,467014,45.33 if not x else 100.592,.72,-3,-.17,.68,52,6600)
                put(lead+.096,652709,2.327 if not x else 2.47,.94 if hit else .89,
                    -15 if hit else -12,.06,.84 if hit else 1.24,39,4700,.046,.42)
                if not hit:
                    put(.266,487142,3.26,.8,0,-.07,1.05,36,1150,.11,.45)
                    put(.472,676730,16.001,.61,-7,.25,.56,38,4500)
                clay(.195,2+x,-4,.29)
                put(.33,734610,8.818,.64,-9,-.19,.74,122,6500,fo=.33)
            if c:
                put(lead,383347,2.788 if not x else 44.491,.88,-10,0,.53,64,9500)
                put(lead+.025,873248,6.92 if not x else 11.397,1.02,0,-.1,.475)
                put(lead+.074,734610,8.823 if not x else 4.08,.88,-4,.23,.59,146)
                clay(.093,2+x,-1,-.21)
                clay(.246,1-x,-3,.25)
                if not hit:
                    put(.253,856631,.251,.84,1,-.13,.49)
                    put(.368,589866,2.874,.76,-2,.095,.52)
                    clay(.533,3,-3,-.24)
                    put(.64,734610,10.365,.77,-6,.29,.54,169,9000)
    trims={'A':(.8,-.4,-1.3,.4),'B':(0,-.55,.55,0),'C':(-.33,1, .75,-.15)}
    if event is not None:
        cue(event,0,variant=take)
        return rows
    for i,event in enumerate(stages):
        if not film: cue(event,.14+1.65*i,0)
    if film:
        # Same 360 frames as the 30 fps half-speed capture, played here at 60.
        for i,events in enumerate((
            [(104,-.35,-2),(117,.31,-3),(129,-.14,-6)],
            [(136,.24,-1),(151,-.35,-3),(166,.24,-6)],
            [(29,0,0),(59,.08,-1)],
            [(181,-.35,-2),(197,.34,-3),(214,-.14,-5),
             (241,.14,-2),(255,-.34,-4),(279,.33,-3),(295,-.21,-5),(318,.15,-5)])):
            for j,(frame,pan,gain) in enumerate(events):
                cue(stages[i],frame/60,pan,gain,j)
    return rows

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
                 f'amix=inputs={len(rows)}:normalize=0:duration=first,volume=-12dB,asetpts=N/SR/TB,atrim=end_sample={round(48000*DURATION)}[mix]')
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
    if DURATION>6:
        print('events', [meter(dest,f'atrim=start={i*1.65}:end={(i+1)*1.65},')[0] for i in range(4)])

def verify(path):
    streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
        'stream=codec_type,sample_rate,channels,duration,nb_frames,bits_per_sample','-of','json',path]))['streams']
    for stream in streams:
        assert abs(float(stream['duration'])-DURATION)<.025
        if stream['codec_type']=='audio':
            assert stream['channels']==2 and stream['sample_rate']=='48000'
            if path.suffix=='.wav': assert stream['bits_per_sample']==24
        else: assert int(stream['nb_frames'])==360
    data=array.array('f',subprocess.check_output(['ffmpeg','-v','error','-i',path,'-vn','-ar','12000','-ac','1','-f','f32le','-']))
    shots=[.14+i*1.65 for i in range(4)] if DURATION>6 else [f/60 for f in (29,59,104,136,181,241,281,321)]
    for s in shots:
        pos=round(12000*s)
        assert max(map(abs,data[pos:pos+2160]))>.01,(path,s)
    if DURATION>6:
        for s in shots:
            pos=round(12000*s)
            assert max(map(abs,data[pos-800:pos-40]))<.001
    loud,peak=meter(path)
    mono=meter(path,'pan=mono|c0=0.5*c0+0.5*c1,')[0]
    print('check',path,loud,peak,mono)
    assert abs(loud+24)<.55 and peak<-3 and abs(mono-loud)<4
    return loud

if __name__=='__main__':
    os.chdir(ROOT)
    Path('preview').mkdir(exist_ok=True)
    manifest=json.loads(Path('sources.json').read_text())
    for item in manifest:
        assert item['license']=='CC0' and hashlib.sha256(Path(item['file']).read_bytes()).hexdigest()==item['sha256']
    with TemporaryDirectory() as tmp:
        movie=Path(tmp)/'film.mp4'
        ff('-i','../../speed/ancient-timber.mp4','-an','-vf','settb=1/60,setpts=N','-r',60,
           '-c:v','libx264','-crf',17,'-pix_fmt','yuv420p','-preset','fast',movie)
        for film in (False,True):
            DURATION=6 if film else 6.6
            levels=[]
            for n in ['A','B','C','mix']:
                raw=Path(tmp)/'raw.wav'
                build(score(n,film),raw)
                dest=Path('preview')/(n+('-run' if film else '')+'.wav')
                master(raw,dest)
                levels.append(verify(dest))
                if film:
                    video=Path('preview')/(n+'.mp4')
                    ff('-i',movie,'-i',dest,'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','224k','-movflags','+faststart',video)
                    verify(video)
            assert round(max(levels)-min(levels),2)<=.4
