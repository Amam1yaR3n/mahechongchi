"""Audition three sand wakes over the silent game capture. Python 3 and FFmpeg."""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess, json, re, os, math

ROOT = Path(__file__).resolve().parent
DURATION = 12.8
# Time markers from the lower panel of sand-waves.mp4. The cut is at 6 s.
waves = [(0,0),(.19,0),(.44,.30),(.95,.46),(1.42,.43),(1.87,.30),
         (2.27,.39),(2.72,.26),(3.25,.49),(3.74,.54),(4.22,.35),
         (4.68,.26),(5.13,.4),(5.68,.49),(5.90,.34),(6,0),
         (6.36,0),(6.58,.88),(6.82,.72),(7.29,.43),(7.78,.69),
         (8.29,.53),(8.7,.80),(9.08,.54),(9.43,.64),(9.77,.96),
         (10.12,.68),(10.53,1),(10.61,.95),(10.82,.59),(11.15,.35),
         (11.6,.12),(12.09,0),(DURATION,0)]
# Source id, source seconds, playback rate, dB, pan, HP / LP, start, length,
# fade in/out. Left and right are separate grains/takes, without phase tricks.
def grains(weight, rate):
    rows=[]
    for at,pos,dur,speed,pan,db in [
        (.23,13.6,2.62,.81,-.53,-2),(.52,27.62,2.42,.94,.48,-3),
        (2.52,15.12,2.32,.88,.52,-2),(2.91,23.89,2.05,.68,-.63,-4),
        (4.49,27.8,1.51,.97,.36,-2),(4.75,19.04,1.25,.74,-.54,-3),
        (6.39,11.35,2.8,.84,-.48,-5),(6.44,13.92,2.91,.9,.56,-1),
        (8.28,27.85,2.93,.74,.48,-1),(8.71,14.12,3.28,.75,-.56,-1),
        (10.28,45.94,1.78,.77,.45,-2)]:
        rows.append((627070,pos,speed*rate,weight+db,pan,135,9450,at,dur,.16,.42))
    for at,pos,pan,speed in [(.2,.16,.39,.82),(1.85,1.41,-.53,.88),
           (3.09,.19,.52,.73),(4.72,1.43,-.4,.91),(6.37,1.42,.43,.79),
           (7.6,.21,-.58,.86),(8.38,1.52,.63,.78),(9.48,.16,-.64,.84),
           (10.49,1.49,.42,.75)]:
        dur=min((1.33 if pos<1 else 2.72)-pos,(6 if at<6 else 12.06)-at)
        rows.append((467301,pos,speed,weight+11,pan,450,9800,at,dur,.09,.21))
    return rows

def drift(db,rate):
    return [(326304,pos,speed*rate,db,pan,240,8000,t,d,.31,.39)
            for pos,speed,pan,t,d in [
             (.29,.55,-.58,.24,5.75),(.77,.51,.61,.42,5.58),
             (.56,.52,.61,6.37,5.7),(.37,.57,-.6,6.41,5.6)]]

def dunes(db,rate):
    return [(825860,pos,speed*rate,db,pan,52,7100,t,d,.28,.33)
            for pos,speed,pan,t,d in [
             (29.14,.82,-.44,.19,5.81),(44.6,.72,.53,.22,5.78),
             (96.8,.82,-.56,6.36,5.72),(83.2,.95,.48,6.36,5.72)]]

def storm(db,rate):
    return [(627055,pos,speed*rate,db,pan,42,340,t,d,.29,.45)
            for pos,speed,pan,t,d in [
             (32.56,.81,-.17,.21,5.79),(105.9,.92,.23,.28,5.72),
             (91.13,.89,.18,6.36,5.7),(107.5,.84,-.22,6.37,5.69)]]

def gusts(db):
    return [(438877,pos,.67,db,pan,130,3600,t,d,.32,.39)
            for pos,pan,t,d in [(12,-.6,.19,5.81),(21,.62,.22,5.78),
                               (37,.54,6.36,5.7),(48,-.59,6.36,5.7)]]

sets = {
    'A':grains(5,1.03)+drift(1,1.04)+dunes(-14,.86)+storm(-12,1),
    'B':grains(2,.92)+drift(-2,.86)+dunes(-5,.87)+storm(-3,.91),
    'C':grains(0,.79)+drift(-6,.73)+gusts(-9)+storm(4,.84)+dunes(-12,.73),
}

def ff(*args):
    r=subprocess.run(['ffmpeg','-hide_banner','-nostats','-y',*map(str,args)],
                     stderr=subprocess.PIPE,stdout=subprocess.DEVNULL,text=True)
    if r.returncode: raise RuntimeError(r.stderr[-1800:])
    return r.stderr

def build(rows,dest,envelope=waves):
    args=[]; graph=[]
    for i,(k,pos,speed,db,p,hp,lp,t,d,fi,fo) in enumerate(rows):
        args.extend(['-ss',pos,'-t',d*speed+.05,'-i',next(Path('source').glob(f'fs_{k}_*'))])
        left,right=math.cos((1+p)*math.pi/4),math.sin((1+p)*math.pi/4)
        # Soften isolated close-mic hits in the long sand pour before varispeed.
        trim=''
        if k==627070:
            for center,width in [(13.20,.045),(13.395,.025),(28.98,.065),(29.37,.035)]:
                if pos<center<pos+d*speed:
                    trim+=f"asetnsamples=n=120,volume='0.16+0.84*clip((abs(t-{center-pos})-{width})/0.04,0,1)':eval=frame,"
        graph.append(f'[{i}:a]aformat=sample_fmts=fltp:channel_layouts=mono,aresample=48000,asetpts=N/SR/TB,{trim}'
                     f'asetrate={round(speed*48000)},aresample=48000,atrim=duration={d},asetpts=PTS-STARTPTS,'
                     f'highpass=f={hp},lowpass=f={lp},afade=t=in:d={fi},afade=t=out:st={d-fo}:d={fo},'
                     f'volume={db}dB,pan=stereo|c0={left:.6f}*c0|c1={right:.6f}*c0,adelay={round(t*1000)}:all=1,apad=whole_dur={DURATION},atrim=duration={DURATION},asetpts=N/SR/TB[a{i}]')
    env='0'
    for (t,v),(end,w) in reversed(list(zip(envelope,envelope[1:]))):
        env=f'if(lt(t,{end}),{v}+({w-v:.5f})*(t-{t})/{end-t:.5f},{env})'
    graph.append(''.join(f'[a{i}]' for i in range(len(rows)))+
                 f'amix=inputs={len(rows)}:normalize=0:duration=first,asetpts=N/SR/TB,'
                 f"asetnsamples=n=240,volume='{env}':eval=frame[mix]")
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
    assert all(rms(i/10)>.00015 for i in range(3,116,2) if i<59 or i>=65), path
    assert rms(6.08)<.00001 and rms(12.3)<.00001, path
    assert rms(10.45)>rms(11.12)>rms(11.6),path

def master(mix,dest):
    def stats(log):return json.loads(log[log.rindex('{'):log.rindex('}')+1])
    filt='loudnorm=I=-22:LRA=16:TP=-3:print_format=json'
    first=stats(ff('-i',mix,'-af',filt,'-f','null','-'))
    filt+=':linear=true:'+':'.join('measured_'+k+'='+first['input_'+k] for k in ['i','tp','lra','thresh'])+':offset='+first['target_offset']
    result=stats(ff('-i',mix,'-af',filt,'-ar',48000,'-c:a','pcm_s24le',dest))
    print(dest,result['normalization_type'],meter(dest),'mono',meter(dest,'pan=mono|c0=0.5*c0+0.5*c1,'),
          'run',meter(dest,'atrim=end=6,'),'sprint',meter(dest,'atrim=start=6,'))

if __name__=='__main__':
    os.chdir(ROOT)
    Path('preview').mkdir(exist_ok=True)
    with TemporaryDirectory() as tmp:
        tmp=Path(tmp)
        picture=tmp/'picture.mp4'
        ff('-i','../../terrain/sand-waves.mp4','-vf','crop=960:540:0:540','-an','-c:v','libx264','-preset','fast','-crf',20,picture)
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
