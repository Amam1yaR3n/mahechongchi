import array, subprocess as sp, math, re,sys,os
def check(x):
 return sp.check_output(x,stderr=sp.STDOUT)
def stats(f):
 return check(['ffprobe','-v','error','-show_entries','stream=sample_rate,channels,duration','-of','csv=p=0',f]).decode().strip()
def met(f):
 return ' '.join(re.findall('(?:I:|Peak:)\\s*([-.0-9]+) ',check(['ffmpeg','-nostats','-i',f,'-af','ebur128=peak=true','-f','null','-']).decode().split('Summary:')[-1]))
def data(f,af='anull'):
 return array.array('f',check(['ffmpeg','-v','error','-i',f,'-af',af,'-ar','24000','-ac','1','-f','f32le','-']))
def db(s):
 return round(10*math.log10(sum(i*i for i in s)/len(s)+1e-12))
if __name__=='__main__':
 for f in sys.argv[1:]:
  a=data(f)
  print(f,stats(f),met(f),'rms',db(a), 'lo<160',db(data(f,'lowpass=f=160')), 'hi>3k',db(data(f,'highpass=f=3000')))
  n=2400 if len(a)<240000 else 4800
  d=[db(a[i:i+n]) for i in range(0,len(a),n)]
  print('peak',round(max(range(len(a)),key=lambda i:abs(a[i]))/24000,3),'strong at', round(d.index(max(d))*n/24000,2),'first region',*d[:32])
