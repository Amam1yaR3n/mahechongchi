import sys
sys.path.insert(0,'..')
from foley import cut,mix,master,math,array,rms,ff
# Overlap the end with the beginning; the wrap is inside continuous audio.
def loop(data,fade):
    n=fade*24
    overlap=array.array('f')
    for i,(a,b) in enumerate(zip(data[-n:],data[:n])):
        phi=math.pi*.5*i/(n-1)
        overlap.append(a*math.cos(phi)+b*math.sin(phi))
    return data[n:-n]+overlap
def level(data):
    return [round(rms(data[j:j+12000]),1) for j in range(0,len(data),12000)]
air=cut(319212,10.31,6350,1,'highpass=f=400,lowpass=f=4800',10,12)
# Replace little ticks with nearby air using 25 ms equal-power fades.
for center in [1130,2145,2260,3080,3855]:
    for j in range(-1200,1200):
        i=center*24+j
        phi=math.pi*.5*min(1,(1200-abs(j))/600)
        air[i]=air[i]*math.cos(phi)+air[i+6480]*math.sin(phi)
air=loop(air,1150)
low=loop(cut(637566,34.8,11900,1,'highpass=f=143,lowpass=f=575,lowpass=f=710',10,12),1500)
wind=mix((air*2,45,0),(low,32,0))
print(level(wind),max(map(abs,wind)))
master(wind+wind[:24000],'loop.wav')
# 16 kHz preserves the useful band with room for the game's speed filter.
import tempfile
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    f=Path(tmp)/'wind.raw'
    f.write_bytes((wind[-2400:]+wind+wind[:2400]).tobytes())
    pcm=array.array('h',ff('-f','f32le','-ar',24000,'-ac',1,'-i',f,'-ar',16000,'-f','s16le','-').stdout)[1600:-1600]
    start=min(range(1,1600),key=lambda i: abs(pcm[i])+abs(pcm[i-1]))
    pcm=pcm[start:]+pcm[:start]
    print('seam',abs(pcm[-1]-pcm[0])/32768)
    assert max(map(abs,pcm))<30000 and len(pcm)==166400
    # Archived audition only. The game generates running wind in Sound.init().
    Path('run-wind.pcm').write_bytes(pcm.tobytes())
