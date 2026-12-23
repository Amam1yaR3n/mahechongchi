"""Render one gameplay capture and its separately levelled listening copy."""
import json,subprocess as sp,sys,shutil,re
from pathlib import Path
take=Path(sys.argv[1])
base=Path(__file__).resolve().parent
out=base/'preview'
def run(*args):
    return sp.run([str(x) for x in args],stdout=sp.PIPE,stderr=sp.PIPE,check=True)
def ff(*args):
    return run('ffmpeg','-hide_banner','-y','-nostats',*args).stderr.decode()
game=out/'game.wav'
master=out/'passage.wav'
movie=out/'passage.mp4'
shutil.copyfile(take/'events.json',base/'events.json')
ff('-f','f32le','-ar',48000,'-ac',2,'-i',take/'game.f32','-c:a','pcm_s24le',game)
targets='I=-16:TP=-1.6:LRA=31'
# Trim a few isolated peaks on the listening copy so normalization stays linear.
pre='afade=t=out:st=32.5:d=0.5,aresample=192000,volume=9.5dB,alimiter=limit=.81:attack=4:release=68:level=false:latency=true,'
def loud(*extra,measured=''):
    log=ff('-i',game,'-af',pre+'loudnorm='+targets+measured+':print_format=json','-ar',48000,*extra)
    return json.loads(log[log.rindex('{'):log.rindex('}')+1])
first=loud('-f','null','-')
values=''.join(':measured_'+k+'='+first['input_'+k] for k in ['i','tp','lra','thresh'])
second=loud('-c:a','pcm_s24le',master,measured=values+':offset='+first['target_offset']+':linear=true')
print(first,second,flush=True)
assert second['normalization_type']=='linear'
def check(p,mono=False):
    fmt=json.loads(run('ffprobe','-v','error','-select_streams','a:0','-show_entries','stream=channels,sample_rate,duration,codec_name','-of','json',p).stdout)['streams'][0]
    summary=ff('-i',p,'-vn','-af',('pan=mono|c0=0.5*c0+0.5*c1,' if mono else '')+'ebur128=peak=true','-f','null','-').split('Summary:')[-1]
    values=[float(re.search(k+r':\s+(-?[0-9.]+)',summary)[1]) for k in ['I','LRA','Peak']]
    result=dict(zip(['LUFS','LU','dBTP'],values))
    if not mono: result.update(fmt)
    print(p.name,mono,result,flush=True)
    assert values[2]<=-1
    return result
measure={'first':first,'second':second,'game':check(game),'mono':check(game,True),'preview':check(master)}
strike=out/'strike.wav'
ff('-i',game,'-af','atrim=start=12.4:end=19.9,asetpts=PTS-STARTPTS,afade=t=in:d=0.1,afade=t=out:st=7:d=0.5','-c:a','pcm_s24le',strike)
measure['strike']=check(strike)
if (take/'frames/0.jpg').exists():
    ff('-framerate',30,'-i',take/'frames/%d.jpg','-i',master,'-t',33,'-c:v','libx264','-preset','fast','-crf',18,'-pix_fmt','yuv420p','-c:a','aac','-b:a','224k','-movflags','+faststart',movie)
    measure['movie']=check(movie)

# Keep the game gain on the new cut. Match the archived cut by gain alone.
old=base/'originals/pre-charge/preview/strike.wav'
previous=out/'strike-before.wav'
gain=measure['strike']['LUFS']-check(old)['LUFS']
ff('-i',old,'-af',f'volume={gain:.2f}dB','-c:a','pcm_s24le',previous)
measure['previous']=check(previous)
if (take/'frames/372.jpg').exists():
    close=out/'strike.mp4'
    ff('-framerate',30,'-start_number',372,'-i',take/'frames/%d.jpg','-i',strike,
       '-t',7.5,'-c:v','libx264','-preset','fast','-crf',17,'-pix_fmt','yuv420p',
       '-c:a','aac','-b:a','256k','-movflags','+faststart',close)
    measure['close']=check(close)
(base/'mix.json').write_text(json.dumps(measure,indent=2)+'\n')
