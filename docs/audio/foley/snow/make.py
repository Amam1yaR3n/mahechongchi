import sys
sys.path.insert(0,'..')
from foley import cut,steps
starts=[.022,1.055,1.91,2.78,3.668,4.515,5.528,6.397]
snow=[cut(613849,t,193,1.09,'highpass=f=87,lowpass=f=9200,equalizer=f=3300:t=q:w=1.1:g=-1.5',3,61) for t in starts]
steps('snow',snow,[5.6,6,4.7,4.3,7,7.5,7.8,6.5])
