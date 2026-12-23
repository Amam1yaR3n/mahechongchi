"""Build the stereo ocean-wall cue. Only the swell after 2.25 s loops."""
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
sources = root / 'docs/audio/sea/power/sources'
output = root / 'src/sea-walls.pcm'

# Two different breakers spread out from one low, centered impact. Pitch the
# waves down independently to leave the upper register for the foot splashes.
mix = """
[0:a]atrim=end=1.6,aresample=48000,highpass=f=34,lowpass=f=840,
pan=stereo|c0=0.78*c0+.22*c1|c1=0.22*c0+.78*c1,
afade=t=out:st=0.46:d=1.12,volume=-9dB[impact];
[1:a]asplit=2[a][b];
[a]atrim=start=1.30:end=6.5,asetpts=PTS-STARTPTS,asetrate=30429,aresample=48000,
pan=stereo|c0=0.82*c0|c1=0.18*c0,afade=t=in:d=0.31[l];
[b]atrim=start=9.16:end=14,asetpts=PTS-STARTPTS,asetrate=28224,aresample=48000,
pan=stereo|c0=0.18*c1|c1=0.82*c1,afade=t=in:d=0.47[r];
[l][r]amix=inputs=2:normalize=0,highpass=f=48,lowpass=f=4500,
equalizer=f=310:t=q:w=1.4:g=-2,volume=-7dB[water];
[impact][water]amix=inputs=2:normalize=0:duration=longest,aresample=16000
"""
seam = """
[0:a]atrim=end_sample=100000[head];
[1:a]atrim=start_sample=25600:end_sample=36000,asetpts=PTS-STARTPTS[lead];
[head][lead]acrossfade=d=0.65:c1=qsin:c2=qsin
"""

def render(*args):
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', *args], check=True)

with TemporaryDirectory() as folder:
    clip = Path(folder) / 'walls.wav'
    render('-i', sources / 'mk_781_Cinematic-impact-waves.wav',
           '-i', sources / 'mk_1194_Rough-sea-waves-loop.wav',
           '-filter_complex', mix, '-c:a', 'pcm_f32le', clip)
    # Crossfade the end into the 650 ms immediately before the loop point.
    render('-i', clip, '-i', clip, '-filter_complex', seam, '-f', 's16le', output)
    assert output.stat().st_size == 100000 * 4
