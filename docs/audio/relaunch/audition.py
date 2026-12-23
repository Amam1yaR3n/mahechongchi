"""Run using Python 3 with ffmpeg and ffprobe on PATH. No game assets are overwritten."""
import json, pathlib, re, subprocess, tempfile
root = pathlib.Path(__file__).resolve().parent
preview = root / 'preview'
preview.mkdir(exist_ok=True)
# Short lead-in for desktop players. 1.75 s in every file. Only trim and gain-match.
choices = [
    ('A-blast', 2186, .022, 1.29, .22),
    ('B-laser', 1467, .248, .71, .11),
    ('C-snap', 1694, 0, .68, .1),
    ('D-space', 774, .045, 1.48, .29),
]
def ff(*args):
    return subprocess.run(['ffmpeg','-nostdin','-hide_banner','-y',*args], check=True,
                          capture_output=True,text=True).stderr

def readout(file,mono=False):
    af = ('pan=mono|c0=.5*c0+.5*c1,' if mono else '')+'ebur128=peak=true'
    s = ff('-i',file,'-af',af,'-f','null','-').split('Summary:')[-1]
    return [float(re.search(k+r':\s+([-\d.]+)',s)[1]) for k in ('I','Peak')]

def props(file):
    return json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','a:0',
        '-show_entries','stream=sample_rate,channels,duration,bits_per_sample','-of','json',file]))['streams'][0]

def matched():
    readings = {}
    with tempfile.TemporaryDirectory() as tmp:
        for name,key,start,duration,fade in choices:
            src = next((root/'source').glob('mk_'+str(key)+'_*.wav'))
            raw = pathlib.Path(tmp)/(name+'.wav')
            af = (f'atrim=start={start}:duration={duration},asetpts=PTS-STARTPTS,aresample=48000,'
                  f'afade=t=in:d=0.004,afade=t=out:st={duration-fade:.4f}:d={fade},'
                  'adelay=200:all=1,apad=whole_dur=1.75')
            ff('-i',src,'-af',af,'-ac','2','-c:a','pcm_f32le',raw)
            level,peak = readout(raw)
            readings[name] = dict(original=src.name,source=props(src),start=start,cut_duration=duration,
                fade=fade,preview_url=f'https://assets.mixkit.co/active_storage/sfx/{key}/{key}-preview.mp3',
                level=level,peak=peak)
        target = min([-19.] + [r['level']-r['peak']-4 for r in readings.values()])
        for name,r in readings.items():
            dest = preview/(name+'.wav')
            gain=round(target-r['level'],2)
            ff('-i',pathlib.Path(tmp)/(name+'.wav'),'-af',f'volume={gain}dB','-c:a','pcm_s24le',dest)
            level,peak = readout(dest)
            r.update(preview=props(dest),gain=gain,LUFS_I=level,dBTP=peak,mono_LUFS_I=readout(dest,True)[0])
            print(name,level,peak,r['mono_LUFS_I'])
    (root/'measurements.json').write_text(json.dumps(readings,indent=2)+'\n')

def comparison():
    # 60 fps. The second shot starts at frame 129 and push-off is at 197.
    # Remove the WAV player lead-in, then place all attacks on frame 68.
    font = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
    filters = ['[0:v]trim=start_frame=129:end_frame=258,setpts=PTS-STARTPTS,split=4[v0][v1][v2][v3]']
    args = ['-i',root.parent.parent/'speed'/'relaunch.mp4']
    for i,(name,*_) in enumerate(choices):
        args += ['-i',preview/(name+'.wav')]
        filters += [
          f"[v{i}]drawtext=fontfile='{font}':text='{name[0]}':x=46:y=40:fontsize=38:"
          f"fontcolor=white:box=1:boxborderw=14:boxcolor=0x0b1028@0.75[shot{i}]",
          f'[{i+1}:a]atrim=start_sample=9600,asetpts=PTS-STARTPTS,adelay=54400S:all=1,'
          f'atrim=end_sample=103200,afade=t=out:st=2.02:d=0.13[sound{i}]']
    filters.append(''.join(f'[shot{i}][sound{i}]' for i in range(4))+'concat=n=4:v=1:a=1[v][a]')
    dest = root/'compare.mp4'
    ff(*args,'-filter_complex',';'.join(filters),'-map','[v]','-map','[a]','-r','60','-pix_fmt','yuv420p',
       '-c:v','libx264','-crf','18','-preset','fast','-c:a','aac','-b:a','256k','-movflags','+faststart',dest)
    print(dest.name,props(dest),readout(dest))

if __name__=='__main__':
    matched()
    comparison()
