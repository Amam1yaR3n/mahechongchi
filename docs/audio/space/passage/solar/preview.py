"""Produce the isolated and in-context auditions for the eclipse fly-through."""
import json,subprocess as sp
from pathlib import Path

root=Path(__file__).resolve().parent
raw=root/'originals'
preview=root/'preview'
video=root.parents[3]/'speed/encounters/eclipse-star-pass.mp4'
preview.mkdir(exist_ok=True)

def ff(*args):
    return sp.run(['ffmpeg','-nostdin','-hide_banner','-nostats','-y',*args],stderr=sp.PIPE,text=True,check=True).stderr

def report(log):
    return json.loads(log[log.rindex('{'):log.rindex('}')+1])

def normalize(source,dest,target):
    settings=f'loudnorm=I={target}:LRA=10:TP=-1.8'
    stats=report(ff('-i',source,'-af',settings+':print_format=json','-f','null','-'))
    values=':'.join(f'measured_{k}='+stats['input_'+k] for k in ['i','lra','tp','thresh'])
    chain=settings+':'+values+':offset='+stats['target_offset']+':linear=true:print_format=json'
    result=report(ff('-i',source,'-af',chain,'-ar','48000','-c:a','pcm_s24le',dest))
    print(dest.name,result['normalization_type'],result['output_i'],result['output_tp'])

source=raw/'plasma-f32.wav'
ff('-i',source,'-c:a','pcm_s24le',root/'plasma.wav')
normalize(source,preview/'plasma.wav',-16)
import tempfile
with tempfile.TemporaryDirectory() as tmp:
    mix=Path(tmp)/'mix.wav'
    ff('-i',raw/'flight-f32.wav','-i',source,'-filter_complex',
       '[1:a]volume=-5dB,adelay=3200:all=1[hot];[0:a][hot]amix=inputs=2:duration=first:normalize=0[out]',
       '-map','[out]','-c:a','pcm_f32le',mix)
    normalize(mix,preview/'flight.wav',-17.5)
ff('-i',video,'-i',preview/'flight.wav','-map','0:v:0','-map','1:a:0','-c:v','copy',
   '-c:a','aac','-b:a','256k','-movflags','+faststart',preview/'flight.mp4')
