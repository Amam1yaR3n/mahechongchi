"""One unpitched dinosaur call per option. Repeat it exactly in each spatial demo."""
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parent
out = root / 'preview'
out.mkdir(exist_ok=True)
wind = root.parent / 'sea/power/sources/wind.wav'
clips = {'A': ('71234ebd', 3.276), 'B': ('643924', 2.572),
         'C': ('5393659c', 2.997), 'D': ('157818', 3.41)}


def ff(*args):
    cmd = ['ffmpeg', '-nostats', '-hide_banner', '-y', *args]
    return subprocess.run(cmd, capture_output=True, check=True, text=True).stderr


def meter(path, mono=False):
    filters = ('pan=mono|c0=.5*c0+.5*c1,' if mono else '') + 'ebur128=peak=true'
    log = ff('-i', path, '-af', filters, '-f', 'null', '-').split('Summary:')[-1].split()
    return float(log[log.index('I:')+1]), float(log[log.index('Peak:')+1])


def stats(log):
    return json.loads(log[log.rfind('{'):log.rfind('}')+1])


def export(src, dst, target=-23):
    norm = f'loudnorm=I={target}:TP=-3:LRA=20:print_format=json'
    levels = stats(ff('-i',src,'-af',norm,'-f','null','-'))
    norm += (':linear=true:measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}'
             ':measured_thresh={input_thresh}:offset={target_offset}').format(**levels)
    trim = 0
    for _ in range(3):
        log = ff('-i',src,'-af',f'{norm},volume={trim:.2f}dB','-ar','48000','-c:a','pcm_s24le',dst)
        assert stats(log)['normalization_type']=='linear'
        level, peak = meter(dst)
        if abs(level-target)<.09:
            break
        trim += target-level
    assert abs(level-target)<.16 and peak<-3
    stream = json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
        'stream=sample_rate,channels,duration,bits_per_sample','-of','json',dst]))['streams'][0]
    print(dst.name,stream,level,peak,meter(dst,True) if stream['channels']==2 else '')


def audition(tmp):
    work = Path(tmp)/'work.wav'
    for tag, (key, end) in clips.items():
        src = next((root/'source').glob(f'*{key}*.mp3'))
        solo = out/f'{tag}.wav'
        ff('-i',src,'-af',f'atrim=end={end},afade=t=in:d=0.025,afade=t=out:st={end-.15}:d=0.145',
           '-ac','1','-ar','48000','-c:a','pcm_f32le',work)
        export(work,solo)
        # Three placements, one sample. Keep the bed and timing identical for every option.
        graph = (
            '[0:a]asplit=3[a][b][c];'
            '[a]pan=stereo|c0=0.90*c0|c1=0.436*c0,volume=-7dB,adelay=500:all=1[left];'
            '[b]pan=stereo|c0=0.66*c0|c1=0.751*c0,volume=-2dB,adelay=4750:all=1[near];'
            '[c]pan=stereo|c0=0.4*c0|c1=0.9165*c0,volume=-9dB,adelay=9000:all=1[right];'
            '[1:a]asplit=3[x][y][z];'
            '[x]afade=t=out:st=4:d=1.1:curve=qsin[x1];'
            '[y]afade=t=in:d=1.1:curve=qsin,afade=t=out:st=4:d=1.1:curve=qsin,adelay=4000[y1];'
            '[z]afade=t=in:d=1.1:curve=qsin,adelay=8000[z1];'
            '[x1][y1][z1]amix=inputs=3:normalize=0,atrim=end=13,afade=t=in:d=0.35,'
            'afade=t=out:st=12:d=1,pan=stereo|c0=0.707*c0|c1=0.707*c0[bed];'
            '[bed][left][near][right]amix=inputs=4:normalize=0:duration=first[mix]')
        ff('-i',solo,'-i',wind,'-filter_complex',graph,'-map','[mix]','-c:a','pcm_f32le',work)
        export(work,out/f'{tag}-herd.wav')


if __name__ == '__main__':
    with TemporaryDirectory() as tmp:
        audition(tmp)
