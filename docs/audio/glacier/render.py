"""Rebuild the isolated comparison from saved previews. Requires FFmpeg 7."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json, subprocess, re, os
# Each layer specifies Freesound ID, start in recording, length AFTER speed
# change, playback rate, gain dB, offset ms, high/low cut Hz, fades in ms.
# Three gestures per set: split, top comes off, full break.
A = [
 [(342546,.546,.36,.72,-2,0,100,10600,3,85),(452645,.54,.36,.96,-7,14,700,10800,9,130)],
 [(625740,.103,.59,.87,-7,0,65,9100,4,150),(342546,2.48,.34,.69,-6,37,350,10500,4,78),(677718,7.85,.51,.94,-5,80,750,10800,5,170)],
 [(380493,6.915,.85,.91,-11,0,57,9800,3,260),(625740,24.76,.68,.68,-8,43,54,4800,4,230),(452645,5.36,.62,.86,-7,86,700,10800,12,225)]
]
B = [
 [(369982,6.823,.39,.69,-2,0,76,10400,4,110),(342546,.551,.34,.56,-6,36,200,9800,2,105),(452645,2.59,.36,.74,-5,27,700,10500,15,120)],
 [(625740,1.535,.69,.61,-7,0,43,7000,3,245),(380493,3.506,.51,.77,-16,37,35,650,3,170),(452645,5.47,.55,.74,-8,97,460,10900,12,240)],
 [(380493,3.503,.91,.76,-12,0,39,8100,4,300),(625740,38.05,.78,.57,-8,32,40,7400,4,240),(271008,13.29,1.14,.95,-11,40,38,1850,70,610),(380493,7.04,.72,.79,-9,155,470,9900,15,290)]
]
C = [
 [(621138,.03,.44,.75,-3,0,69,10400,3,97),(369982,43.31,.46,.82,-6,12,86,10400,15,115)],
 [(369982,57.49,.74,.67,-10,0,65,10500,8,160),(625740,31.173,.59,.77,-7,52,48,8600,6,174),(271008,12.44,.72,1.05,-11,24,53,2700,54,330)],
 [(625740,42.017,.94,.72,-7,0,46,9400,4,240),(271008,13.21,1.38,1.12,-6,0,34,3700,58,660),(625740,.105,.7,.6,-11,140,56,6500,5,350),(677718,7.845,.92,.67,-5,271,530,10000,10,330)]
]
def ff(*args):
    return subprocess.run(['ffmpeg','-hide_banner','-nostats','-y',*map(str,args)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,text=True).stderr
def out(args,graph,file):
    ff(*args,'-filter_complex',';'.join(graph),'-map','[mix]','-ar',48000,'-c:a','pcm_f32le',file)
def build(layers,file):
    args=[]; graph=[]; refs=''
    for i,(k,start,dur,rate,db,delay,hp,lp,fi,fo) in enumerate(layers):
        args.extend(['-i',next(Path('source').glob('fs_%s_*.mp3'%k))])
        graph.append(f'[{i}:a]aformat=sample_fmts=fltp:channel_layouts=mono,aresample=48000,atrim=start={start},asetpts=PTS-STARTPTS,asetrate={round(rate*48000)},aresample=48000,atrim=duration={dur},highpass=f={hp},lowpass=f={lp},afade=t=in:d={fi/1000},afade=t=out:st={dur-fo/1000}:d={fo/1000}:curve=qsin,volume={db}dB,adelay={delay}[a{i}]')
        refs+=f'[a{i}]'
    graph.append(f'{refs}amix=inputs={len(layers)}:normalize=0,aresample=24000,aresample=48000[mix]')
    out(args,graph,file)
def reference(i,file):
    rate=[1.52,1.3,1.12][i]
    start=8640+10560*i
    ff('-f','s16le','-ar',24000,'-ch_layout','mono','-i','../../../src/rock-hits.pcm','-af',f'atrim=start_sample={start}:end_sample={start+10560},asetpts=PTS-STARTPTS,asetrate={round(24000*rate)},aresample=48000','-c:a','pcm_f32le',file)
def render(name,clips,tmp):
    args=[];graph=[];refs=''
    for j,offset in enumerate([200,1150,2400,4300,4460,4710]):
        i=j%3
        rate=[1,1,1,1.045,.952,1.028][j]
        level=[.32,.5,.65][i]*(1 if j<3 else .89)
        args+=['-i',clips[i]]
        # Keep the starts distinct in the rapid pass by releasing preceding tails.
        release=['','','',',afade=t=out:st=0.13:d=0.08',',afade=t=out:st=0.22:d=0.09',''][j]
        graph.append(f'[{j}:a]asetrate={round(48000*rate)},aresample=48000,volume={level}{release},adelay={offset}[a{j}]')
        refs+=f'[a{j}]'
    graph.append(refs+'amix=inputs=6:normalize=0,apad=whole_dur=6.25,atrim=duration=6.25[mix]')
    mix=tmp/'mix.wav'
    out(args,graph,mix)
    def stats(log):return json.loads(log[log.rindex('{'):log.rindex('}')+1])
    filt='loudnorm=I=-26.5:LRA=12:TP=-3:print_format=json'
    first=stats(ff('-i',mix,'-af',filt,'-f','null','-'))
    filt+=':linear=true:'+':'.join('measured_'+k+'='+first['input_'+k] for k in ['i','tp','lra','thresh'])+':offset='+first['target_offset']
    dest=Path('preview')/(name+'.wav')
    result=stats(ff('-i',mix,'-af',filt,'-ar',48000,'-c:a','pcm_s24le',dest))
    report=ff('-i',dest,'-af','ebur128=peak=true','-f','null','-').split('Summary:')[-1]
    print(name,result['normalization_type'],re.findall(r'(?:I:|Peak:)\s+([\d.\-]+)',report))
if __name__ == '__main__':
    os.chdir(Path(__file__).resolve().parent)
    with TemporaryDirectory() as path:
        tmp=Path(path)
        clips=[tmp/(str(i)+'.wav') for i in range(3)]
        for name,layers in [('A',A),('B',B),('C',C),('current',None)]:
            for i,file in enumerate(clips):
                if layers:build(layers[i],file)
                else:reference(i,file)
            render(name,clips,tmp)
