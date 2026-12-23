"""Assemble paired 60 fps captures. Arguments are the two Chrome capture directories."""
from pathlib import Path
import sys, json, tempfile
from render import HERE, SR, ff, meter, match, probe

def assemble(old,new,tmp):
    wavs, shots, graphs, streams = [], [], [], []
    levels={}
    for name,title,version in [('above','城市   /   110 马赫','重击'),('light','城市   /   1.30 倍光速','双爆'),
                               ('waterhi','海面   /   110 马赫','重击')]:
        for source,caption,color in [(old,'原版','white'),(new,version,'0xffde92')]:
            i=len(streams)
            label=f'{title}    ·    {caption}'
            path=tmp/f'{i}.wav'
            ff('-f','f32le','-ar',SR,'-ac',2,'-i',source/(name+'.f32'),'-af',
               'afade=t=in:d=0.012,afade=t=out:st=2.28:d=0.12','-c:a','pcm_f32le',path)
            dest=tmp/f'{i}-matched.wav'
            levels[label]=dict(raw=meter(path),preview=match(path,dest,-20))
            wavs+=['-i',dest]
            # Reuse exactly the same frames on both takes.
            shots+=['-framerate','60','-i',new/(name+'%d.jpg')]
            graphs.append(f"[{i}:v]drawtext=fontfile='/System/Library/Fonts/STHeiti Medium.ttc':text='{label}':"
                          f"x=34:y=32:fontsize=27:fontcolor={color}:box=1:boxborderw=12:boxcolor=0x091325@0.83[v{i}]")
            streams.append(f'[v{i}]')
    wav=HERE/'game.wav'
    ff(*wavs,'-filter_complex',''.join(f'[{i}:a]' for i in range(6))+'concat=n=6:v=0:a=1','-c:a','pcm_s24le',wav)
    video=HERE/'game.mp4'
    graphs.append(''.join(streams)+'concat=n=6:v=1:a=0[v]')
    ff(*shots,'-i',wav,'-filter_complex',';'.join(graphs),'-map','[v]','-map','6:a','-pix_fmt','yuv420p',
       '-c:v','libx264','-preset','fast','-crf',20,'-c:a','aac','-b:a','256k','-movflags','+faststart',video)
    for file in [wav,video]:
        levels[file.name]=dict(probe(file),levels=meter(file),mono=meter(file,True))
    (HERE/'game-levels.json').write_text(json.dumps(levels,indent=2,ensure_ascii=False)+'\n')

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        assemble(Path(sys.argv[1]), Path(sys.argv[2]), Path(tmp))
