"""Render one seamless mono terrain recording. No game installation."""
from pathlib import Path
import json,subprocess,hashlib,sys
import numpy as np
from master import master
root=Path(__file__).resolve().parent
name=sys.argv[1]
dest=Path(sys.argv[2])
dest.mkdir(exist_ok=True,parents=True)
rate=20000
sources=json.loads((root/'sources.json').read_text())
length,overlap,offset,level,layers=json.loads((root/'cues'/(name+'.json')).read_text())
N=int(rate*length)
F=int(rate*overlap)
signal=np.zeros(N)
for key,start,speed,db,hp,lp in layers:
    source=sources[str(key)]
    file=root.parent/source['file']
    assert source["license"]=="CC0" and hashlib.sha256(file.read_bytes()).hexdigest()==source['sha256']
    filters=f'aresample=48000,highpass=f={hp},lowpass=f={lp},asetrate={round(48000*speed)},aresample={rate}'
    buf=subprocess.check_output(['ffmpeg','-v','error','-ss',str(start),'-t',str((length+overlap)*speed+.1),'-i',str(file),'-ac','1','-af',filters,'-f','f32le','-'])
    x=np.frombuffer(buf,dtype='<f4').astype(float)[:N+F]
    assert len(x)==N+F
    u=np.linspace(0,np.pi/2,F)
    x[:F]=x[:F]*np.sin(u)+x[N:]*np.cos(u)
    signal+=x[:N]*10**(db/20)
def rms(a):return np.sqrt(np.mean(a**2))
# Tame isolated transients with a soft knee, preserve changes in texture.
signal=np.roll(signal,-int(rate*offset))
v=signal*10**(level/20)/rms(signal)
x=.625*np.tanh(v/.625)
y=np.round(x*32767).astype('<i2')
def db(x):return np.round(20*np.log10(1e-9+x),1)
print('RMS',db(rms(x)),'peak',db(max(abs(x))),'seam vs p95 step',db(abs(x[0]-x[-1])/np.quantile(abs(np.diff(x)),.95)))
print('0.25 s windows',db(np.sqrt((x.reshape(-1,rate//4)**2).mean(axis=1))))
print('max frame at',np.argmax(abs(x))/rate,'first 100ms',db(rms(x[:2000])))
print('energy above 500 Hz',round(100*np.sum(abs(np.fft.rfft(x))[int(length*500):]**2)/np.sum(abs(np.fft.rfft(x))**2)))
(dest/(name+'.pcm')).write_bytes(y.tobytes())
demo=np.tile(y/32768,2)[:N+rate]
demo[:600]*=np.linspace(0,1,600)
demo[-6000:]*=np.linspace(1,0,6000)
master(demo,rate,root/'preview'/(name+'.wav'))
