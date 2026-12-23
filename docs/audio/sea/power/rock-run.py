"""Render the isolated rock contact and a running audition from one recording.
Run: python -B rock-run.py with the sound skill's ffmpeg and ffprobe on PATH.
"""
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from met import met, stats

root = Path(__file__).resolve().parent
src = root / 'sources/fs_583348_Rock-Splash.mp3'
dest = root / 'preview'
sr = 48000

def ff(*args):
    proc = subprocess.run(['ffmpeg','-y','-nostdin','-hide_banner','-nostats',*map(str,args)],
                          stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,text=True)
    if proc.returncode:
        raise RuntimeError(proc.stderr[-1200:])
    return proc.stderr

def export(mix, name):
    # Shared short-effect audition target. Two-pass, preserving dynamics.
    out = dest / name
    ln = 'loudnorm=I=-21:TP=-2:LRA=9:print_format=json'
    log = ff('-i',mix,'-af',ln,'-f','null','-')
    measurements = json.JSONDecoder().raw_decode(log[log.rindex('{'):])[0]
    measured = ':measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:measured_thresh={input_thresh}:offset={target_offset}:linear=true'.format(**measurements)
    log = ff('-i',mix,'-af',ln+measured,'-ar',sr,'-c:a','pcm_s24le',out)
    print(name,stats(out),met(out),json.JSONDecoder().raw_decode(log[log.rindex('{'):])[0]['normalization_type'])

def render():
    print(src.name,stats(src),met(src))
    with TemporaryDirectory() as td:
        hit = Path(td)/'hit.wav'
        # Keep the leading slap, shorten the delay before the low splash,
        # then crossfade to falling spray. No external ambience or extra layers.
        cut = (
            'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,highpass=f=40,asplit=3[h][b][s];'
            '[h]atrim=end=0.024,asetpts=PTS-STARTPTS,afade=t=in:d=0.0007[h1];'
            '[b]atrim=start=0.242:end=0.296,asetpts=PTS-STARTPTS[b1];'
            '[s]atrim=start=0.960:end=1.148,asetpts=PTS-STARTPTS,volume=-4.8dB[s1];'
            '[h1][b1]acrossfade=d=0.011:c1=qsin:c2=qsin[hb];'
            '[hb][s1]acrossfade=d=0.018:c1=qsin:c2=qsin,afade=t=out:st=0.074:d=0.163:curve=tri,volume=-6dB'
        )
        ff('-i',src,'-filter_complex',cut,'-c:a','pcm_f32le',hit)
        single = Path(td)/'single.wav'
        ff('-i',hit,'-af','adelay=75:all=1,apad=whole_dur=0.72','-c:a','pcm_f32le',single)
        export(single,'02-contact.wav')
        # Integrate the same two-foot gait as src/runner.js. From a steady jog
        # into a sprint, below the game's ultra-fast demo range.
        steps = []
        phase = 0
        for tick in range(6000):
            u = min(1,tick/5200)
            v = 7.8 + (55-7.8)*u*u*(3-2*u)
            cadence = 2*(1.32+.46+.36*v/70+5*max(0,(v-8)/(396-8)))
            if phase >= len(steps):
                steps.append(tick+95)
            phase += cadence/1000
        accents = [0,-1.2,-.5,-1.7,.25,-.9,-.3,-1.25,-.15,-1.5]
        # Use the same pitch throughout. Alternate subtle left and right gain.
        chain = ['[0:a]asplit='+str(len(steps))+''.join(f'[in{i}]' for i in range(len(steps)))]
        for i,ms in enumerate(steps):
            l,r=(1,.88) if i%2==0 else (.88,1)
            gain = accents[i%len(accents)]-1.8*(1-min(1,ms/5200))
            chain.append(f'[in{i}]volume={gain}dB,pan=stereo|c0={l}*c0|c1={r}*c1,adelay={ms}:all=1[x{i}]')
        chain.append(''.join(f'[x{i}]' for i in range(len(steps)))+
                     f'amix=inputs={len(steps)}:duration=longest:normalize=0,apad=pad_dur=0.18')
        run = Path(td)/'run.wav'
        ff('-i',hit,'-filter_complex',';'.join(chain),'-c:a','pcm_f32le',run)
        print(len(steps), steps)
        export(run,'02-run.wav')

if __name__=='__main__':
    render()
