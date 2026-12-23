"""Equal-level source excerpts, then each candidate against the same city run."""
from pathlib import Path
import json, re, subprocess, tempfile
root = Path(__file__).resolve().parent
dest = root / 'preview'
dest.mkdir(exist_ok=True)
video = root.parent / 'preview' / 'pressure.mp4'
def ff(*args):
    return subprocess.check_output(['ffmpeg','-y','-hide_banner','-nostats',*args],
                                   stderr=subprocess.STDOUT,text=True)
def measure(src,mono=False):
    filters=('aformat=channel_layouts=mono,' if mono else '')+'ebur128=peak=true'
    log=ff('-i',src,'-af',filters,'-f','null','-').split('Summary:')[-1]
    return [float(re.search(r'I:\s+([-\d.]+) LUFS',log)[1]),float(re.search(r'Peak:\s+([-\d.]+) dBFS',log)[1])]
def build(label,number,start,tmp):
    src=next((root/'source').glob(f'mk_{number}_*'))
    isolated=dest/f'{label}.wav'
    movie=dest/f'{label}.mp4'
    # Keep each original's pitch and dynamics. Only fade the two cut points.
    cut=tmp/'cut.wav'
    ff('-ss',str(start),'-t','7.2','-i',src,'-af',
       'afade=t=in:d=0.16:curve=hsin,afade=t=out:st=6.8:d=0.4:curve=hsin',
       '-ar','48000','-ac','2','-c:a','pcm_f32le',cut)
    loud,peak=measure(cut)
    gain=min(-20-loud,-3-peak)
    ff('-i',cut,'-af',f'volume={gain}dB','-c:a','pcm_s24le',isolated)
    # The old pressure stem was subtracted from the live mix before this pass.
    # Let the sonic breakthrough lead into the swell from t=0.6.
    temp=tmp/'scene.wav'
    ff('-i',root/'background.wav','-i',isolated,'-filter_complex',
       '[1:a]volume=-6dB,afade=t=in:d=0.5:curve=qsin,adelay=600:all=1[roar];'
       '[0:a][roar]amix=inputs=2:normalize=0:duration=first,afade=t=in:d=0.04,afade=t=out:st=7.91:d=0.09',
       '-c:a','pcm_f32le',temp)
    target='loudnorm=I=-21:TP=-2:LRA=10:print_format=json'
    out=ff('-i',temp,'-af',target,'-f','null','-')
    stats=json.loads(out[out.rfind('{'):out.rfind('}')+1])
    more=''.join(':'+k+'='+stats[v] for k,v in [('measured_I','input_i'),('measured_TP','input_tp'),
        ('measured_LRA','input_lra'),('measured_thresh','input_thresh'),('offset','target_offset')])
    ff('-i',video,'-i',temp,'-map','0:v','-map','1:a','-af',target+more+':linear=true',
       '-c:v','copy','-c:a','aac','-b:a','224k','-ar','48000','-movflags','+faststart',movie)
    report={'source':src.name,'url':f'https://assets.mixkit.co/active_storage/sfx/{number}/{number}.wav',
            'start_seconds':start,'trim_gain_db':round(gain,2),'original':measure(src),
            'excerpt':measure(isolated),'excerpt_mono':measure(isolated,True),'video':measure(movie),'video_mono':measure(movie,True)}
    print(label,report)
    return report
with tempfile.TemporaryDirectory() as folder:
    data={label:build(label,n,s,Path(folder)) for label,n,s in [('A',1715,4.55),('B',1587,6.55),('C',1296,.25)]}
(root/'measurements.json').write_text(json.dumps(data,indent=2)+'\n')
