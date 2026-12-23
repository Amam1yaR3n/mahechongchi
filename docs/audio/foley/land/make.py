import sys
sys.path.insert(0,'..')
from foley import cut,mix,pack,master,commit,ROOT,array
body=[
    cut(422869,.308,345,.96,'highpass=f=42,lowpass=f=510',3,126),
    cut(583064,4.933,345,.82,'highpass=f=48,lowpass=f=325,lowpass=f=460',2,141),
    cut(583064,8.018,345,.78,'highpass=f=48,lowpass=f=325,lowpass=f=460',2,141)
]
wood,heavy,light=body
bank=pack([mix((wood,11,0),(heavy,8,0)),mix((heavy,15,0),(wood,6,0)),
           mix((light,13,0),(wood,7,0))],[0,0,0])
def select(a,i,n):
    return [v/32768 for v in a[i*len(a)//n:(i+1)*len(a)//n]]
layers=[]
for i,name in enumerate(('city','grass','snow','ice','basalt','ash')):
    surface=array.array('h',(ROOT/'src'/(name+'-steps.pcm')).read_bytes())
    layers.extend([(select(surface,i,8),0,120+700*i),(select(bank,i%3,3),0,120+700*i)])
master(mix(*layers),'land.wav',-28)
commit('land',bank.tobytes())
