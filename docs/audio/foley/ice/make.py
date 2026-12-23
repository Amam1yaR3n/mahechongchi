import sys
sys.path.insert(0,'..')
from foley import cut,mix,steps
heels=[4.965,5.515,6.065,6.605,8.255,8.555,9.085,9.365]
ice=[22.212,22.869,23.529,41.514,42.819,43.574,44.922,48.557]
def step(h,t):
    foot=cut(418545,h,155,1.01,'highpass=f=76,lowpass=f=4000,volume=7dB,asoftclip=type=tanh:threshold=0.34',2,54)
    chip=cut(213579,t,109,1.05,'highpass=f=1900,lowpass=f=9300',2,50)
    return mix((foot,0,0),(chip,-6,15))
steps('ice',[step(h,t) for h,t in zip(heels,ice)],[1.6,1,.5,1.7,2.4,2.4,2.6,1.9])
