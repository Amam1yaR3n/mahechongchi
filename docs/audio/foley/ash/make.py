import sys
sys.path.insert(0,'..')
from foley import cut,mix,steps
soles=[1.05,1.577,2.129,2.633,3.162,3.71,4.221,5.254]
powder=[1.505,2.617,3.74,4.852,6.976,10.015,13.199,14.046]
def take(s,p):
    boot=cut(419181,s,184,1.025,'highpass=f=90,lowpass=f=1950,asoftclip=type=tanh:threshold=0.125',3,70)
    dust=cut(480668,p,179,1.21,'highpass=f=300,lowpass=f=5400,equalizer=f=1150:t=q:w=1:g=-4',8,86)
    return mix((boot,5,0),(dust,-5,5))
steps('ash',[take(s,p) for s,p in zip(soles,powder)],[3,2.5,3,7,5.5,4,4.2,5.8])
