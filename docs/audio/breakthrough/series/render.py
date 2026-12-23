"""Build matched auditions from one independent Mixkit source per series."""
import json
import re
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parent
preview = root / 'preview'
preview.mkdir(exist_ok=True)
clips = [('A', 2908, .925), ('B', 1484, .565), ('C', 171, .29)]
stages = [('sonic', .40, 0, .66), ('hyper', .32, .6, .81),
          ('light', .55, 1.2, 1.02), ('space', .55, 1.8, 1.32)]
rate = 48000
duration = 2.4
hit = .84

def run(*args):
    return subprocess.check_output(['ffmpeg', '-hide_banner', '-nostats', '-y', *args],
                                   stderr=subprocess.STDOUT, text=True)

def measure(path):
    log = run('-i',path,'-af','ebur128=peak=true','-f','null','-').split('Summary:')[-1]
    return {'LUFS':float(re.search(r'I:\s+([-\d.]+) LUFS',log)[1]),
            'dBTP':float(re.search(r'Peak:\s+([-\d.]+) dBFS',log)[1])}

def make(src, fx, path, fmt='pcm_f32le'):
    run('-i',src,'-af',fx,'-ar',str(rate),'-ac','2','-c:a',fmt,path)

def match(src, dest):
    norm='loudnorm=I=-19:LRA=7:TP=-2:print_format=json'
    out=run('-i',src,'-af',norm,'-f','null','-')
    m=json.loads(out[out.rfind('{'):out.rfind('}')+1])
    settings=(f":measured_I={m['input_i']}:measured_TP={m['input_tp']}"
              f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}"
              f":offset={m['target_offset']}:linear=true")
    make(src,norm+settings,dest,'pcm_s24le')
    stats=measure(dest)
    if abs(stats['LUFS'] + 19) > .25 or stats['dBTP'] > -1.8:
        raw=measure(src)
        gain=min(-19-raw['LUFS'],-2-raw['dBTP'])
        make(src,f'volume={gain}dB',dest,'pcm_s24le')
        stats=measure(dest)
    return stats

def series(letter, number, marker, tmp):
    src=next((root/'source').glob(f'mk_{number}_*.wav'))
    props=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
        'stream=sample_rate,channels,duration','-of','json',src]))['streams'][0]
    report={'source':src.name, 'preview_url':f'https://assets.mixkit.co/active_storage/sfx/{number}/{number}-preview.mp3',
            'input':{**props,**measure(src)},'anchor':marker,'stages':[]}
    files=[]
    for i,(name,lead,semitones,tail) in enumerate(stages):
        hz=round(rate * 2**(semitones/12))
        speed=hz/rate
        start=max(0, marker-(lead+.04)*speed)
        attack=(marker-start)/speed
        dur=attack+tail
        # Keep the same attack, increase the pitch slightly, and let the
        # original decay ring longer. Any reflection comes from this clip.
        fx=[f'atrim=start={start:.6f}','asetpts=PTS-STARTPTS','aresample=48000',
            f'asetrate={hz}','aresample=48000',f'afade=t=in:d={min(.12,attack*.27):.5f}:curve=qsin']
        if i>0:
            fx.append('aecho=1:0.98:64|113|181:'+['','0.045|0.026|0.012','0.083|0.057|0.03','0.12|0.087|0.052'][i])
        fade=min(.31,tail*.38)
        fx.extend([f'volume={i*.25}dB',f'atrim=end={dur:.5f}',f'afade=t=out:st={dur-fade:.5f}:d={fade:.5f}:curve=hsin',
                   f'adelay={round((hit-attack)*rate)}S:all=1',f'apad=whole_len={round(duration*rate)}',
                   f'atrim=end_sample={round(duration*rate)}'])
        path=tmp/f'{name}.wav'
        make(src,','.join(fx),path)
        files.append(path)
        report['stages'].append({'name':name,'pitch_semitones':semitones,'start_s':round(start,4),
                                 'tail_limit_s':tail,'preview_anchor_s':round(duration*i+hit,3)})
    joined=tmp/'joined.wav'
    run(*[arg for f in files for arg in ('-i',f)],'-filter_complex','concat=n=4:v=0:a=1','-c:a','pcm_f32le',joined)
    dest=preview/f'{letter}.wav'
    report['output']=match(joined,dest)
    mono=tmp/'mono.wav'
    run('-i',dest,'-ac','1','-c:a','pcm_f32le',mono)
    report['mono']=measure(mono)
    print(letter,src.name,report['output'],report['mono'])
    return report

with tempfile.TemporaryDirectory() as d:
    results={a:series(a,b,c,Path(d)) for a,b,c in clips}
(root/'measurements.json').write_text(json.dumps(results,indent=2)+'\n')
