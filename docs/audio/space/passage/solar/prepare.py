"""Pack one stereo take. Soften both loop seams without changing the master."""
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

here=Path(__file__).resolve().parent
samples,rate=sf.read(here/'originals/plasma-f32.wav',always_2d=True)
assert rate==48000 and samples.shape==(249600,2)
x=resample_poly(samples,1,2,window=('kaiser',10.0),axis=0)
# Match the approach and interior loops in PassageSound. Crossfade the
# material immediately preceding each loop start into its last 40 ms.
for start,end in [(1.04,1.48),(2.08,4.12)]:
    a,b=round(start*24000),round(end*24000)
    n=960
    theta=np.linspace(0,np.pi/2,n)[:,None]
    x[b-n:b]=x[b-n:b]*np.cos(theta)+x[a-n:a]*np.sin(theta)
assert np.abs(x).max()<.95
np.rint(x*32768).astype('<i2').tofile(here.parents[4]/'src/passage/plasma.pcm')
