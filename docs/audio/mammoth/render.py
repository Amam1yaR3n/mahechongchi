"""Render the four unpitched audition excerpts with FFmpeg."""
import json
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parent
clips = {
    'A': ('fs_819668_', 1.30, 5.95),
    'B': ('fs_35142_', 2.89, 7.65),
    'C': ('fs_492658_', 0, 5.82),
    'D': ('mammoth-hoarse-trumpet.edc5e17f', 0, 3.73),
}


def ffmpeg(src, filters, *output):
    return subprocess.run(
        ['ffmpeg', '-hide_banner', '-nostats', '-y', '-i', src, '-af', filters, *output],
        check=True, capture_output=True, text=True).stderr


(root / 'preview').mkdir(exist_ok=True)
for tag, (prefix, start, end) in clips.items():
    src = next((root / 'source').glob(prefix + '*.mp3'))
    dst = root / 'preview' / (tag + '.wav')
    excerpt = (f'atrim=start={start}:end={end},asetpts=PTS-STARTPTS,'
               'pan=mono|c0=0.5*c0+0.5*c1,afade=t=in:d=0.04,'
               f'afade=t=out:st={end-start-0.14:.3f}:d=0.14')
    norm = excerpt + ',loudnorm=I=-23:TP=-3:LRA=20:print_format=json'
    first = ffmpeg(src, norm, '-f', 'null', '-')
    levels = json.loads(first[first.rfind('{'):first.rfind('}')+1])
    second = norm + (':measured_I={input_i}:measured_LRA={input_lra}:measured_TP={input_tp}'
                     ':measured_thresh={input_thresh}:offset={target_offset}:linear=true').format(**levels)
    # Compensate for residual level differences measured on the decoded WAVs.
    trim = {'A': 0.4, 'B': -0.4, 'C': -0.4, 'D': 0.1}
    log = ffmpeg(src, second + f',volume={trim[tag]}dB', '-ar', '48000', '-c:a', 'pcm_s24le', dst)
    assert json.loads(log[log.rfind('{'):log.rfind('}')+1])['normalization_type'] == 'linear'
    summary = ffmpeg(dst, 'ebur128=peak=true', '-f', 'null', '-').split('Summary:')[-1].split()
    probe = subprocess.check_output(['ffprobe','-v','error','-show_entries',
                                     'stream=sample_rate,channels,duration,bits_per_sample',
                                     '-of','csv=p=0',dst],text=True).strip()
    print(tag, probe, summary[summary.index('I:')+1], 'LUFS-I', summary[summary.index('Peak:')+1], 'dBTP')
