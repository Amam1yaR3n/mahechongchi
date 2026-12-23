import sys
sys.path.insert(0,'..')
from foley import cut,mix,pack,master,commit
def bump(t,s,r):
    weight=cut(417994,t,265,r,'highpass=f=69,lowpass=f=1450,asoftclip=type=tanh:threshold=0.52',3,78)
    coat=cut(566193,s,250,1.18,'highpass=f=270,lowpass=f=8100',6,85)
    return mix((weight,-3,0),(coat,10,8))
clips=[bump(.392,.002,1.15),bump(.684,6.49,1.02),bump(.399,.85,1.03)]
gains=[-.5,4.1,-.7]
bank=pack(clips,gains)
master(mix(*[(clip,g,160+i*650) for i,(clip,g) in enumerate(zip(clips,gains))]),'person.wav',-26)
commit('person-hits',bank.tobytes())
