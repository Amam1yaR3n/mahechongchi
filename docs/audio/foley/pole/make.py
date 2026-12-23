import sys
sys.path.insert(0,'..')
from foley import cut,mix,pack,master,commit
def knock(t,r):
    body=cut(244983,0,325,r,'highpass=f=76,lowpass=f=1820',6,149)
    ring=cut(188206,t,314,.77,'highpass=f=390,lowpass=f=5900',2,158)
    return mix((body,-8,0),(ring,0,11))
a,b=knock(12.143,1.11),knock(13.047,1.19)
bank=pack([a,b],[0,-.5])
master(mix((a,0,160),(b,-.5,840)),'pole.wav',-26)
commit('pole-hits',bank.tobytes())
