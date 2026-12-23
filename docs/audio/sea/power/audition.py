"""Run with the sound skill Python with ffmpeg and ffprobe on PATH.
Existing dry track and game ambience are frozen so every comparison uses
exactly the same contact times, wind and footsteps after leaving the sea.
"""
from pathlib import Path
import json, subprocess, tempfile, os
from met import met, stats
os.chdir(Path(__file__).parent)
S=Path('sources')
P=Path('preview')
events=[1.48,1.65,1.80,1.97,2.13,2.28,2.45,2.60,2.77,2.93,3.08,3.23,3.40,3.55,3.72,3.87,4.03,4.18,4.33]
rates=[1,.93,1.05,.96,1.02,.98,.92,1.04,1.01,.95,1.06,.97,1.01,.94,1.03,.95,1.02,.97,1.04]
accents=[0,-2,-1,-2.5,1,-1.5,-.5,-2,0,-1.5,.5,-2.5,1,-1,-.5,-2,.5,-1.5,0]
def ff(*args):
    return subprocess.run(['ffmpeg','-nostdin','-nostats','-y','-hide_banner',*map(str,args)],capture_output=True,check=True,text=True).stderr
def wave(name,streams):
    inputs=['-i',S/'wind.wav']
    chain=['[0:a]aformat=sample_fmts=fltp:channel_layouts=mono[a0]']
    def add(k,t,start,length,speed,db,eq='',fade=.065,attack=.003):
        f=next(S.glob(f'*_{k}_*'))
        i=len(chain)
        inputs.extend(['-i',f])
        chain.append(f'[{i}:a]atrim=start={start}:duration={length*speed+.01},asetpts=PTS-STARTPTS,'
                     f'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,asetrate={round(48000*speed)},'
                     f'aresample=48000,atrim=duration={length},highpass=f=38{eq},volume={db}dB,'
                     f'afade=t=in:d={attack},afade=t=out:st={length-fade}:d={fade}:curve=qsin,'
                     f'adelay={round(48000*t)}S:all=1[a{i}]')
    # A heavier first impact, then nineteen separate shoe contacts.
    if name=='E':
        add(529794,1.25,.195,.89,.8,-3,fade=.45)
        add(583348,1.25,.912,.46,1,-7,fade=.23)
        add(536740,1.25,.27,.48,.83,-5,fade=.25)
    elif name=='F':
        add(1180,1.25,.337,.69,.76,-6,fade=.36)
        add(529794,1.25,.19,.86,.77,-4,fade=.42)
        add(1202,1.265,.116,1.16,.66,-13,',lowpass=f=6800',.62,.021)
        add(1194,1.25,.48,3.46,.82,-14,',highpass=f=120',.285,.068)
    elif name=='G':
        add(781,1.25,.097,.83,1,-8,',lowpass=f=240',.63)
        add(438844,1.25,.112,.61,.79,-6,fade=.25)
        add(1311,1.25,.34,.96,.61,-7,fade=.43)
        add(1194,1.28,7.4,3.35,.74,-16,',highpass=f=140',.21,.065)
    for i,t in enumerate(events):
        rate,g=rates[i],accents[i]
        if name=='E':
            # Short distinct, entirely recorded hits. Alternate the body and spray separately.
            k,pos,level=[(529794,.205,-6),(536740,.29,-6),(438844,.18,-9),(529794,.469,-6.5)][i%4]
            add(k,t,pos,.176,rate*.95,level+g,fade=.084)
            j,cut,level=[(583348,.915,-11),(583348,.238,-6),(536740,.097,-6),
                         (583348,.765,-9),(583348,.418,-8)][i%5]
            add(j,t,cut,.145,rate,level+g,',highpass=f=170',.073)
        elif name=='F':
            # Keep the low slap at the front, with a wider wash behind the steps.
            k,pos,level=[(1180,.341,-12),(529794,.507,-5),(536740,.288,-6),(438844,.177,-8)][i%4]
            add(k,t,pos,.182,rate*.78,level+g+1.5,',lowpass=f=2800',.115)
            add(529794,t,.519,.103,rate*.77,-10+g,',lowpass=f=230',.068)
            j,cut,level=[(1311,.353,-10),(1198,.514,-8),(583348,.916,-9),
                         (1311,.391,-11),(1198,.575,-9)][i%5]
            add(j,t+.004,cut,.244,rate*.79,level+.72*g,',highpass=f=190',.162)
        elif name=='G':
            # A cinematic sub-impact on alternate downbeats, shorter high transients between.
            if not i%2:add(781,t,.102,.208,rate*1.2,-12.5+g,',lowpass=f=220',.15)
            k,pos,level=[(438844,.111,-6),(529794,.196,-5),(1180,.343,-13),
                         (536740,.284,-5),(438844,.182,-8)][i%5]
            add(k,t,pos,.19,rate*.71,level+g,fade=.103)
            j,cut,level=[(1198,.51,-9),(1311,.368,-11),(583348,.914,-9),(536740,.099,-9)][i%4]
            add(j,t,cut,.207,rate*.91,level+g,',highpass=f=330',.125)
    chain.append(''.join(f'[a{i}]' for i in range(len(chain)))+f'amix=inputs={len(chain)}:duration=first:normalize=0,volume=-6dB[out]')
    ff(*inputs,'-filter_complex',';'.join(chain),'-map','[out]','-c:a','pcm_f32le',streams)
def deliver(f,dest):
    target='loudnorm=I=-23:TP=-1.5:LRA=9:print_format=json'
    def report(s):return json.loads(s[s.rindex('{'):s.rindex('}')+1])
    a=report(ff('-i',f,'-af',target,'-f','null','-'))
    ln=target+':measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:measured_thresh={input_thresh}:offset={target_offset}:linear=true'.format(**a)
    b=report(ff('-i',f,'-af',ln,'-ar',48000,'-c:a','pcm_s24le',dest))
    # The final 48 kHz EBU meter can differ slightly from loudnorm's internal meter.
    delta=round(-23.0-float(met(dest).split()[0]),1)
    if delta:
        ff('-i',f,'-af',ln+f',volume={delta}dB','-ar',48000,'-c:a','pcm_s24le',dest)
    print(dest,stats(dest),met(dest),b['normalization_type'],a['input_tp'])
with tempfile.TemporaryDirectory() as td:
    deliver(S/'original.wav',P/'C.wav')
    for name in 'EFG':
        f=Path(td)/(name+'.wav')
        wave(name,f)
        deliver(f,P/(name+'.wav'))
