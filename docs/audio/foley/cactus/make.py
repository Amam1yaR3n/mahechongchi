import sys
sys.path.insert(0,'..')
from foley import cut,mix,pack,master,commit,ROOT,ff,array
def knock(i,t):
    body=array.array('f',ff('-f','s16le','-ac',1,'-ar',24000,'-i',ROOT/'src/tree-hits.pcm',
        '-af',f'atrim=start_sample={5040*i}:end_sample={5040*(i+1)},asetpts=PTS-STARTPTS,lowpass=f=715,afade=t=out:ss=3800:ns=1239',
        '-f','f32le','-').stdout)
    brush=cut(734627,t,198,.84,'highpass=f=730,lowpass=f=5200,asoftclip=type=tanh:threshold=0.085',6,90)
    return mix((body,-1,0),(brush,5,12))
a,b=knock(0,3.846),knock(1,4.378)
bank=pack([a,b],[0,0])
master(mix((a,0,140),(b,0,820)),'cactus.wav',-28)
commit('cactus-hits',bank.tobytes())
