"""Build exactly one named cue. Inspect its audition before installing with --install."""
from pathlib import Path
import json, sys, re, hashlib, subprocess as sp, tempfile, runpy
base = Path(__file__).resolve().parent
root = base.parents[3]
def run(*a):
    return sp.run([str(x) for x in a],capture_output=True,check=True,timeout=45)
def meter(path):
    pad='apad=whole_dur=0.4,' if float(probe(path)['duration'])<.4 else ''
    log=run('ffmpeg','-nostats','-hide_banner','-i',path,'-af',pad+'ebur128=peak=true','-f','null','-').stderr.decode().split('Summary:')[-1]
    return [float(re.search(x+r':\s+(-?[0-9.]+)',log)[1]) for x in ['I','Peak']]
def probe(path):
    return json.loads(run('ffprobe','-v','error','-show_entries','stream=sample_rate,channels,duration','-of','json',path).stdout)['streams'][0]
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def src(key):
    matches=sorted((root/'docs/audio').rglob('fs_'+str(key)+'_*'))
    if not matches: raise ValueError(key)
    return matches[0]
def inspect(key):
    import array,math
    p=src(key)
    data=array.array('f',run('ffmpeg','-v','error','-i',p,'-ac','1','-ar','12000','-f','f32le','-').stdout)
    def db(v):return round(10*math.log10(v+1e-10))
    step=max(600,round(len(data)/52/600)*600)
    a=[db(sum(x*x for x in data[i:i+step])/step) for i in range(0,len(data),step)]
    print(p.name,probe(p),meter(p),'max at', round(max(range(len(data)),key=lambda j:abs(data[j]))/12000,3))
    print(f'{step/12000:.2f}s RMS',*a)
def craft(name,seconds,layers,goal,ceiling=-5,loop=0,post='anull',trim=0,channels=1):
    inputs=[];graph=[];sources={}
    for i,(key,at,span,rate,db,hp,lp,attack,release,offset,*options) in enumerate(layers):
        path=src(key)
        inputs.extend(['-i',path])
        sources[str(key)]={'file':str(path.relative_to(root)), 'sha256':digest(path), **probe(path)}
        if at+span*rate>float(sources[str(key)]['duration'])+.03: raise ValueError((key,at,span,rate))
        filters=options[0]+',' if options else ''
        # Dual mono at the core. Only the widening shell uses independent sides.
        pan=''
        if channels==2:
            left,right=options[1] if len(options)>1 else (1,1)
            pan=f',pan=stereo|c0={left}*c0|c1={right}*c0'
        graph.append(f'[{i}:a]aresample=48000,aformat=sample_fmts=flt:channel_layouts=mono,atrim=start={at}:duration={span*rate},asetpts=PTS-STARTPTS,asetrate={round(48000*rate)},aresample=48000,highpass=f={hp},lowpass=f={lp},{filters}volume={db}dB,afade=t=in:d={attack},afade=t=out:st={span-release}:d={release},adelay={round(offset*48000)}S:all=1{pan}[a{i}]')
    graph.append(''.join(f'[a{i}]' for i in range(len(layers)))+f'amix=inputs={len(layers)}:normalize=0,{post},apad,atrim=duration={seconds+loop}[mix]')
    last='mix'
    if loop:
        graph.append(f'[mix]asplit[x][y];[x]atrim=start={loop},asetpts=PTS-STARTPTS,afade=t=out:st={seconds-loop}:d={loop}:curve=qsin[tail];[y]atrim=end={loop},afade=t=in:d={loop}:curve=qsin,adelay={round((seconds-loop)*48000)}S:all=1[head];[tail][head]amix=inputs=2:normalize=0[out]')
        last='out'
    recipe=base/'recipes'/(name+'.py')
    check=base/'checks'/(name+'.json')
    preview=base/'preview'/(name+'.wav')
    dest=root/'src/passage'/(name+'.pcm')
    with tempfile.TemporaryDirectory() as tmp:
        wav=Path(tmp)/'mix.wav'; pcm=Path(tmp)/'game.pcm'; out=Path(tmp)/'audition.wav'
        run('ffmpeg','-v','error',*inputs,'-filter_complex',';'.join(graph),'-map',f'[{last}]','-c:a','pcm_f32le',wav)
        l,p=meter(wav)
        gain=round(min(goal-l+trim,ceiling-p),2)
        run('ffmpeg','-v','error','-i',wav,'-af',f'volume={gain}dB,aresample=24000,apad,atrim=end_sample={round(seconds*24000)}','-f','s16le',pcm)
        assert pcm.stat().st_size==round(seconds*24000)*2*channels
        run('ffmpeg','-v','error','-f','s16le','-ar','24000','-ac',channels,'-i',pcm,'-ar','48000','-c:a','pcm_s24le',out)
        value,peak=meter(out)
        assert peak<=-1
        result={'name':name,'sources':sources,'raw':[l,p],'gain':gain,'lufs':value,'dBTP':peak,**probe(out),'pcm':digest(pcm),'recipe':digest(recipe)}
        print(name,'raw',l,p,'final',value,peak,'duration',result['duration'])
        if '--install' in sys.argv:
            assert json.loads(check.read_text())==result and digest(preview)==digest(out),'Audition changed, check before installing'
            dest.write_bytes(pcm.read_bytes())
        else:
            preview.write_bytes(out.read_bytes())
            check.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':
    key=sys.argv[1]
    if key.isdigit(): inspect(key)
    else: runpy.run_path(str(base/'recipes'/(key+'.py')),init_globals={'craft':craft})
