"""Build four isolated, level-matched auditions against the same 60 fps clip."""
from pathlib import Path
import json, re, subprocess, tempfile

root = Path(__file__).resolve().parent
preview = root / 'preview'
preview.mkdir(exist_ok=True)
cue = 71 / 60  # the first crossing in docs/speed/time-rift.mp4
# The final number marks the centre of the strongest 10 ms window in the HQ MP3.
choices = [
    ('A-vortex', '引力漩涡', 880777, 1.055),
    ('B-spin', '环绕风切', 877983, .965),
    ('C-warp', '金属跃迁', 735062, .445),
    ('D-phase', '双段相移', 494484, 1.355),
]

def ff(*args):
    result = subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-y', *args], capture_output=True, text=True)
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stderr

def meter(path, mono=False):
    mix = 'pan=mono|c0=.5*c0+.5*c1,' if mono else ''
    text = ff('-i', path, '-af', mix+'ebur128=peak=true', '-f', 'null', '-').split('Summary:')[-1]
    return {label: float(re.search(key+r':\s+([-\d.]+)', text)[1])
            for label,key in [('LUFS-I','I'), ('dBTP','Peak')]}

def info(path):
    return json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','a:0',
        '-show_entries','stream=duration,sample_rate,channels,bits_per_sample','-of','json',path]))['streams'][0]

def auditions():
    report = {}
    with tempfile.TemporaryDirectory() as tmp:
        for name,label,key,peak in choices:
            src = next((root/'source').glob(f'fs_{key}_*.mp3'))
            out = preview/(name+'.wav')
            offset = round((cue-peak)*48000)
            raw = Path(tmp)/(name+'.wav')
            # Preserve pitch, stereo movement and decay. Fade at the cut edges.
            filters = ['aresample=48000', 'aformat=channel_layouts=stereo',
                       f'atrim=start_sample={max(0,-offset)}', 'asetpts=PTS-STARTPTS',
                       'afade=t=in:d=0.018', f'adelay={max(0,offset)}S:all=1',
                       'apad=whole_dur=3', 'atrim=duration=3', 'afade=t=out:st=2.78:d=0.22']
            ff('-i',src,'-af',','.join(filters),'-c:a','pcm_f32le',raw)
            norm = 'loudnorm=I=-22:TP=-2:LRA=11:print_format=json'
            log = ff('-i',raw,'-af',norm,'-f','null','-')
            m = json.loads(log[log.rindex('{'):log.rindex('}')+1])
            second = norm+(':measured_I={input_i}:measured_LRA={input_lra}:measured_TP={input_tp}'
                           ':measured_thresh={input_thresh}:offset={target_offset}:linear=true').format(**m)
            log = ff('-i',raw,'-af',second+',aresample=48000,apad=whole_dur=3,atrim=duration=3',
                     '-c:a','pcm_s24le',out)
            report[name] = dict(source=src.name, source_format=info(src), source_meter=meter(src),
                peak_s=peak, offset_samples=offset, output_format=info(out), stereo=meter(out),
                mono=meter(out,True), normalization=json.loads(log[log.rindex('{'):log.rindex('}')+1])['normalization_type'])
    return report

def comparison():
    movie = root.parents[1]/'speed'/'time-rift.mp4'
    inputs = ['-i',movie]
    labels = []
    for idx,(name,label,_,_) in enumerate(choices):
        inputs += ['-i',preview/(name+'.wav')]
        labels.append("drawtext=fontfile=/System/Library/Fonts/STHeiti Medium.ttc:"
                      f"text='{name[0]}   {label}':fontsize=28:fontcolor=white:x=(w-tw)/2:y=46:"
                      f"box=1:boxcolor=0x101827@0.70:boxborderw=12:enable='between(n,{idx*180},{idx*180+179})'")
    vf = '[0:v]trim=end_frame=180,setpts=PTS-STARTPTS,loop=loop=3:size=180:start=0,setpts=N/(60*TB),'
    af = '[1:a][2:a][3:a][4:a]concat=n=4:v=0:a=1[a]'
    ff(*inputs,'-filter_complex',vf+','.join(labels)+'[v];'+af,'-map','[v]','-map','[a]',
       '-r','60','-c:v','libx264','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','256k',
       '-movflags','+faststart',root/'compare.mp4')

if __name__ == '__main__':
    report = auditions()
    (root/'measurements.json').write_text(json.dumps(report,indent=2)+'\n')
    comparison()
