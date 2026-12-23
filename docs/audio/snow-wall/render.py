"""Snow-wall auditions for the silent 12 s gameplay clip. Python 3 + FFmpeg 7."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json, math, os, re, subprocess

ROOT = Path(__file__).resolve().parent
DURATION = 12
# Amplitude and stereo emphasis. The banks first lift at Mach 1, fall
# within 530 ms after release, then rise again. At 8 s the camera cuts.
waves = [(0,0),(.19,0),(.31,.29),(.6,.44),(1.06,.59),(1.48,.54),
         (1.9,.65),(2.26,.75),(2.55,.62),(2.95,.72),(3.27,.63),(3.68,.74),
         (4.07,.77),(4.2,.50),(4.41,.13),(4.6,0),(5.58,0),(5.72,.76),
         (5.94,.62),(6.45,.76),(6.92,.67),(7.44,.81),(7.88,.75),
         (8.1,.87),(8.53,.94),(9.02,.79),(9.5,.96),(10.1,.82),(10.68,1),
         (11.2,.9),(11.83,.99),(12,0)]
turn = [(0,0),(1.5,0),(1.95,.10),(2.31,.19),(2.75,-.03),(3.21,-.15),
        (3.78,0),(5.6,0),(6.22,-.15),(6.83,.1),(7.7,0),(12,0)]

# ID, source second, playback speed, gain (dB), stereo position,
# high/low cutoff (Hz), offset, duration, fades (seconds).
def powder(db, speed):
    return [(567839,pos,speed*rate,db+gain,pan,185,9200,t,d,.12,.24)
            for pos,rate,gain,pan,t,d in [
             (50.27,.91,0,-.6,.18,4.42),(63.4,.95,1,.63,.19,4.41),
             (84.6,.91,-2,.58,5.55,2.70),(52.65,.86,0,-.64,5.54,2.80),
             (54.70,.89,0,-.52,7.79,4.21),(85.03,.97,-3,.65,7.82,4.18)]]

def snowbank(db, speed):
    return [(676926,pos,speed*rate,db+gain,pan,110,7200,t,d,.15,.26)
            for pos,rate,gain,pan,t,d in [
             (15.54,.88,2,-.52,.16,4.44),(22.2,.93,-1,.56,.18,4.42),
             (36.38,.9,-2,-.63,5.5,2.91),(17.77,1,1,.55,5.49,2.95),
             (22.39,.88,-1,-.55,7.7,4.30),(37.41,.96,1,.51,7.75,4.25)]]

def spray(db):
    return [(592379,pos,rate,db+gain,pan,225,9400,t,d,.09,.19)
            for pos,rate,gain,pan,t,d in [
             (.29,.83,-5,-.57,.18,1.49),(3.53,.85,0,.56,.24,1.64),
             (3.62,.77,-1,.76,1.78,1.68),(.33,.74,-6,-.68,2.73,1.81),
             (.48,.79,-5,.65,5.57,1.48),(3.84,.82,0,-.69,5.56,1.57),
             (3.6,.75,0,.63,6.98,1.78),(.29,.77,-6,-.66,7.82,1.72),
             (3.67,.8,0,.68,9.02,1.78),(.22,.86,-6,-.55,10.28,1.65)]]

def push(db):
    return [(450847,pos,rate,db+gain,pan,86,3950,t,d,.14,.28)
            for pos,rate,gain,pan,t,d in [
             (2.51,.62,-2,.41,.19,2.93),(5.29,.55,0,-.46,1.92,2.66),
             (5.26,.58,0,.52,5.53,2.66),(2.53,.7,-2,-.49,5.8,2.52),
             (2.63,.61,-2,.43,7.81,2.78),(5.3,.63,0,-.48,9.65,2.35)]]

def air(db):
    return [(454213,pos,rate,db,pan,64,3300,0,12,.16,.15)
            for pos,rate,pan in [(77.83,1.12,-.4),(91.64,.95,.42)]]

def roll(db, cutoff):
    return [(775014,pos,rate,db+gain,pan,52,cutoff,t,d,.22,.35)
            for pos,rate,gain,pan,t,d in [
             (29.72,.41,-4,-.23,.18,3.83),(39.57,.52,0,.34,1.89,2.68),
             (49.78,.47,3,-.36,5.48,3.01),(29.69,.44,-4,.28,5.47,3.64),
             (39.58,.43,0,-.25,7.77,3.12),(29.75,.43,-4,.25,8.56,3.44),
             (49.77,.55,2,-.41,9.57,2.43)]]

sets = {
    'A':powder(-6,1.02)+spray(-10)+air(16),
    'B':powder(-10,.83)+snowbank(-1,.84)+spray(-7)+push(-7)+roll(-13,460),
    'C':snowbank(-6,.74)+push(-8)+roll(-9,1700)+air(17)+spray(-14),
}

def curve(points):
    expr='0'
    for (t,v),(end,w) in reversed(list(zip(points,points[1:]))):
        expr=f'if(lt(t,{end}),{v}+({w-v:.5f})*(t-{t})/{end-t:.5f},{expr})'
    return expr

def ff(*args):
    r=subprocess.run(['ffmpeg','-hide_banner','-nostats','-y',*map(str,args)],
                     stderr=subprocess.PIPE,stdout=subprocess.DEVNULL,text=True)
    if r.returncode: raise RuntimeError(r.stderr[-1800:])
    return r.stderr

def build(rows,dest,levels=waves,balance=turn):
    args=[]; graph=[]
    for i,(k,pos,speed,db,p,hp,lp,t,d,fi,fo) in enumerate(rows):
        args.extend(['-ss',pos,'-t',d*speed+.05,'-i',next(Path('source').glob(f'fs_{k}_*'))])
        left,right=math.cos((1+p)*math.pi/4),math.sin((1+p)*math.pi/4)
        # Tame the close ski recording without dulling the air above the crest.
        edge = 'equalizer=f=5900:t=q:w=1.1:g=-2.4,' if k == 567839 else ''
        graph.append(f'[{i}:a]aformat=sample_fmts=fltp:channel_layouts=mono,aresample=48000,asetpts=N/SR/TB,'
                     f'asetrate={round(speed*48000)},aresample=48000,atrim=duration={d},asetpts=PTS-STARTPTS,'
                     f'highpass=f={hp},lowpass=f={lp},{edge}afade=t=in:d={fi},afade=t=out:st={d-fo}:d={fo},'
                     f'volume={db}dB,pan=stereo|c0={left:.6f}*c0|c1={right:.6f}*c0,adelay={round(t*1000)}:all=1,apad=whole_dur={DURATION},atrim=duration={DURATION},asetpts=N/SR/TB[a{i}]')
    graph.append(''.join(f'[a{i}]' for i in range(len(rows)))+
                 f'amix=inputs={len(rows)}:normalize=0:duration=first,asetpts=N/SR/TB,'
                 "equalizer=f=3200:t=q:w=1.3:g=-2,asetnsamples=n=240,"
                 f"volume='{curve(levels)}':eval=frame,channelsplit=channel_layout=stereo[left][right]")
    for side,sign in [('left','-'),('right','+')]:
        graph.append(f"[{side}]volume='1{sign}({curve(balance)})':eval=frame[{side}out]")
    graph.append('[leftout][rightout]join=inputs=2:channel_layout=stereo[mix]')
    ff(*args,'-filter_complex',';'.join(graph),'-map','[mix]','-ar',48000,'-c:a','pcm_f32le',dest)

def meter(file,prefix=''):
    summary=ff('-i',file,'-vn','-af',prefix+'ebur128=peak=true','-f','null','-').split('Summary:')[-1]
    return re.findall(r'(?:I:|Peak:)\s+([\d.\-]+)',summary)

def check(path):
    # Check timing and signal across the whole cue, including the release.
    import array
    from math import sqrt
    data=array.array('f',subprocess.check_output(['ffmpeg','-v','error','-i',str(path),
                       '-vn','-ac','1','-ar','12000','-f','f32le','-']))
    assert abs(len(data)/12000-DURATION)<.025, path
    def rms(t):
        part=data[round(t*12000):round((t+.18)*12000)]
        return sqrt(sum(x*x for x in part)/len(part))
    assert all(rms(i/10)>.00015 for i in range(4,119,2) if i<=40 or i>=58), path
    assert rms(4.7)<.00001 and rms(5.26)<.00001, path
    assert rms(4.02)>rms(4.39)>rms(4.72),path

def master(mix,dest):
    def stats(log):return json.loads(log[log.rindex('{'):log.rindex('}')+1])
    # Small compensation for the decoded file's integrated loudness.
    target = -22.3 if dest.stem == 'A' else -22
    filt=f'loudnorm=I={target}:LRA=16:TP=-3:print_format=json'
    first=stats(ff('-i',mix,'-af',filt,'-f','null','-'))
    filt+=':linear=true:'+':'.join('measured_'+k+'='+first['input_'+k] for k in ['i','tp','lra','thresh'])+':offset='+first['target_offset']
    result=stats(ff('-i',mix,'-af',filt,'-ar',48000,'-c:a','pcm_s24le',dest))
    print(dest,result['normalization_type'],meter(dest),'mono',meter(dest,'pan=mono|c0=0.5*c0+0.5*c1,'),
          'run',meter(dest,'atrim=end=8,'),'sprint',meter(dest,'atrim=start=8,'))

if __name__=='__main__':
    os.chdir(ROOT)
    Path('preview').mkdir(exist_ok=True)
    with TemporaryDirectory() as tmp:
        tmp=Path(tmp)
        picture=Path('../../terrain/snow-wave.mp4')
        for name,rows in sets.items():
            raw=tmp/'mix.wav'
            build(rows,raw)
            dest=Path('preview')/(name+'.wav')
            check(raw)
            master(raw,dest)
            check(dest)
            video=dest.with_suffix('.mp4')
            ff('-i',picture,'-i',dest,'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','224k','-movflags','+faststart',video)
            check(video)
            print(video,meter(video))
