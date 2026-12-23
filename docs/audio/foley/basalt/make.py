import sys
sys.path.insert(0,'..')
from foley import cut,mix,steps
boots=[.084,.681,1.245,1.798,2.386,2.999,1.245,.681]
stone=[.023,1.033,2.198,3.449,4.791,6.111,3.449,.023]
def take(i,b,s):
    sole=cut(521590,b,175,[.97,.91,.94,.92,.93,.95,.88,1.01][i],'highpass=f=90,lowpass=f=8000',2,50)
    rock=cut(813622,s,175,[.93,.88,.92,.98,.91,.89,.90,1.01][i],'highpass=f=52,lowpass=f=3500,asoftclip=type=tanh:threshold=0.52',2,51)
    return mix((sole,-2,0),(rock,0,0))
steps('basalt',[take(i,b,s) for i,(b,s) in enumerate(zip(boots,stone))],[-6.2,-5.3,-6.1,-4.8,-1,-.5,-5.5,-3.4])
