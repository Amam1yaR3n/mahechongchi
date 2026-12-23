import sys
sys.path.insert(0,'..')
from foley import cut,mix,steps,ff,ROOT,array
# Keep only the boot's low weight from the project's Nox_Sound wet-sand steps.
def step(i,t,g):
    heel=array.array('f',ff('-f','s16le','-ac',1,'-ar',24000,'-i',ROOT/'src/beach-steps.pcm',
        '-af',f'atrim=start_sample={4440*i}:end_sample={4440*i+3960},asetpts=PTS-STARTPTS,highpass=f=80,lowpass=f=500,lowpass=f=620,afade=t=out:ss=1920:ns=2039',
        '-f','f32le','-').stdout)
    brush=cut(627070,t,157,.91,'highpass=f=510,lowpass=f=7250,equalizer=f=3900:t=q:w=1:g=-3',19,84)
    tread=cut(244590,g,118,.94,'highpass=f=530,lowpass=f=4500,volume=21dB,asoftclip=type=tanh:threshold=0.095',6,57)
    return mix((heel,1.5,0),(brush,2.3,8),(tread,-4,6))
brushes=[11.46,11.76,12.04,13.39,23.81,24.57,29.285,29.9]
contacts=[2.307,7.104,14.815,20.838,21.77,24.95,28.327,29.072]
steps('desert',[step(i,t,g) for i,(t,g) in enumerate(zip(brushes,contacts))],[3,2.5,2.5,3.2,3.3,5.1,4.3,3])
