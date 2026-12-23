"""Render D (two close calls), C (distant call), and a wind-bed audition."""
from array import array
import json
import math
from pathlib import Path
import random
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parent
PRE = ROOT / 'preview'
SR = 48000
WIND = ROOT.parent / 'sea/power/sources/wind.wav'


def run(*args, data=None):
    p = subprocess.run(['ffmpeg', '-y', '-nostdin', '-hide_banner', '-nostats', *args],
                       input=data, capture_output=True)
    if p.returncode:
        raise RuntimeError(p.stderr.decode())
    return p.stderr.decode()


def mix(dst, files, graph):
    args = [a for path in files for a in ('-i', path)]
    run(*args, '-filter_complex', graph + '[result]', '-map', '[result]',
        '-ar', str(SR), '-c:a', 'pcm_f32le', dst)


def meter(f, mono=False):
    filters = ('pan=mono|c0=0.5*c0+0.5*c1,' if mono else '') + 'ebur128=peak=true'
    s = run('-i', f, '-af', filters, '-f', 'null', '-').split('Summary:')[-1].split()
    return float(s[s.index('I:')+1]), float(s[s.index('Peak:')+1])


def stats(log):
    return json.loads(log[log.rfind('{'):log.rfind('}')+1])


def deliver(src, name, target=-23):
    dst = PRE / name
    flt = f'loudnorm=I={target}:TP=-3:LRA=20:print_format=json'
    m = stats(run('-i', src, '-af', flt, '-f', 'null', '-'))
    flt += (':linear=true:measured_I={input_i}:measured_LRA={input_lra}'
            ':measured_TP={input_tp}:measured_thresh={input_thresh}:offset={target_offset}').format(**m)
    trim = 0
    for _ in range(3):
        out = run('-i', src, '-af', f'{flt},volume={trim:.2f}dB', '-ar', str(SR), '-c:a', 'pcm_s24le', dst)
        assert stats(out)['normalization_type'] == 'linear'
        level, peak = meter(dst)
        if abs(level-target) < .09:
            break
        trim += target-level
    assert abs(level-target) < .16 and peak < -3
    info = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries',
        'stream=sample_rate,channels,bits_per_sample,duration', '-of', 'json', dst]))['streams'][0]
    if name == 'C-D-scene.wav':
        assert abs(float(info['duration'])-15) < .001
    print(name, info, level, peak, 'mono', meter(dst, True) if info['channels']==2 else '')
    return dst


def nearby(tmp, short):
    # Crossfade matching parts of D's rising and falling call. Leave the low onset intact.
    if short:
        end, start, overlap, rate = .836, 2.091, .109, 41600
        eq = 'lowpass=f=1220,equalizer=f=590:t=q:w=1.25:g=-2.8'
        contour = '1+0.40/(1+exp(30*(t-0.75)))-0.28*exp(-pow((t-0.899)/0.067,2))'
    else:
        end, start, overlap, rate = 1.286, 1.748, .128, 43200
        eq = 'lowpass=f=2550,equalizer=f=805:t=q:w=1.65:g=-2.6'
        # Reduce a very brief surge at 1.97 s in the original call.
        contour = '1+0.64/(1+exp(24*(t-0.82)))-0.55*exp(-pow((t-1.536)/0.043,2))'
    f = tmp / 'near.wav'
    mix(f, [PRE/'D.wav'],
        '[0:a]asplit[a][b];'
        f'[a]atrim=end={end}[rise];[b]atrim=start={start}:end=2.9,asetpts=PTS-STARTPTS[fall];'
        f'[rise][fall]acrossfade=d={overlap}:c1=qsin:c2=qsin,asetrate={rate},aresample={SR},'
        f"aeval=exprs='val(0)*({contour})',aformat=channel_layouts=mono,"
        f'highpass=f=46,{eq},afade=t=in:d=0.09,afade=t=out:st={(end+2.9-start-overlap)*SR/rate-.32}:d=0.30')
    return deliver(f, 'D-short.wav' if short else 'D-near.wav')


def valley_ir(dst):
    # Stereo impulse response. Early reflections share a direction. Late returns
    # are denser, partly decorrelated, and have a slower decay. No direct impulse.
    rng = random.Random(5107)
    ir = array('f', [0.0]) * (SR * 3 * 2)
    for time, gain, offset in ((.081,.14,16),(.139,.105,-21),(.226,.087,11),(.357,.062,-18)):
        i = round(time*SR)
        ir[2*i] += gain
        ir[2*(i+offset)+1] += gain*.96
    for i in range(int(.091*SR), 3*SR):
        t = i/SR-.091
        env = (1-math.exp(-t/.105))*math.exp(-t*2.12)
        mid = rng.gauss(0, .0050)*env
        side = rng.gauss(0, .0034)*env
        ir[2*i], ir[2*i+1] = mid+side, mid-side
    run('-f','f32le','-ac','2','-ar',str(SR),'-i','pipe:0','-c:a','pcm_f32le',dst,data=ir.tobytes())


def distant(tmp):
    ir, f = tmp/'ir.wav', tmp/'far.wav'
    valley_ir(ir)
    mix(f, [PRE/'C.wav',ir],
        '[0:a]highpass=f=76,equalizer=f=412:t=q:w=1.8:g=-1.8,'
        'highshelf=f=1280:g=-4.5,lowpass=f=2320,afade=t=in:d=0.78:curve=hsin,'
        'pan=stereo|c0=c0|c1=c0,apad=pad_dur=2.6,asplit[d][r];'
        '[d]volume=0.56[direct];'
        '[r][1:a]afir=irnorm=-1:minp=512:maxp=4096:wet=0.5,'
        'highpass=f=110,lowpass=f=1370,volume=1.26[return];'
        '[direct][return]amix=inputs=2:normalize=0,atrim=end=7.65,afade=t=out:st=6.88:d=0.75')
    return deliver(f,'C-far.wav')


def scene(tmp, far, near, short):
    f = tmp/'scene.wav'
    mix(f, [WIND, far, near, short],
        '[0:a]asplit=4[w0][w1][w2][w3];'
        '[w0]afade=t=out:st=4:d=1.1:curve=qsin[b0];'
        '[w1]afade=t=in:d=1.1:curve=qsin,afade=t=out:st=4:d=1.1:curve=qsin,adelay=4000[b1];'
        '[w2]afade=t=in:d=1.1:curve=qsin,afade=t=out:st=4:d=1.1:curve=qsin,adelay=8000[b2];'
        '[w3]afade=t=in:d=1.1:curve=qsin,adelay=12000[b3];'
        '[b0][b1][b2][b3]amix=inputs=4:normalize=0,atrim=end=15,'
        'afade=t=in:d=0.40,afade=t=out:st=13.8:d=1.2,pan=stereo|c0=0.707*c0|c1=0.707*c0[w];'
        '[1:a]volume=-9dB,adelay=650:all=1[far];'
        '[2:a]pan=stereo|c0=0.86*c0|c1=0.51*c0,volume=-3dB,adelay=6690:all=1[near];'
        '[3:a]pan=stereo|c0=0.46*c0|c1=0.888*c0,volume=-5dB,adelay=11580:all=1[short];'
        '[w][far][near][short]amix=inputs=4:normalize=0:duration=first')
    deliver(f,'C-D-scene.wav')


if __name__ == '__main__':
    with TemporaryDirectory() as d:
        tmp = Path(d)
        scene(tmp, distant(tmp), nearby(tmp,False), nearby(tmp,True))
