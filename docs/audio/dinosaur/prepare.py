"""Prepare one C call for every dinosaur. Preview the decoded game PCM."""
from tempfile import TemporaryDirectory
from pathlib import Path
from render import root, out, export, ff, meter

source = root/'source/sauropod-trumpet-bellow.5393659c.mp3'
bank = root.parents[2]/'src/dinosaur.pcm'


def prepare(tmp):
    dry = tmp/'call.wav'
    # Clean sub-bass before adding a small amount of harmonic content to the
    # same voice. Keep a parallel dry path and the original pitch and timing.
    graph = (
        '[0:a]pan=mono|c0=.5*c0+.5*c1,aresample=48000,highpass=f=48,'
        'equalizer=f=84:t=q:w=1.15:g=-1.8,asplit[body][harm];'
        "[harm]aeval='tanh(3.4*val(0)+0.32)-tanh(0.32)-1.9*val(0)',"
        'aformat=channel_layouts=mono,highpass=f=270,lowpass=f=1550,volume=0.36[edge];'
        '[body][edge]amix=inputs=2:normalize=0,highpass=f=55,equalizer=f=340:t=q:w=0.85:g=1.8,'
        'volume=-6dB,afade=t=in:d=0.15:curve=hsin,'
        'afade=t=out:st=2.53:d=0.42:curve=qsin,atrim=end=2.96[call]')
    ff('-i',source,'-filter_complex',graph,'-map','[call]','-c:a','pcm_f32le',dry)
    pcm = tmp/'call.pcm'
    decoded = tmp/'decoded.wav'
    gain = -23 - meter(dry)[0]
    ff('-i',dry,'-af',f'volume={gain}dB','-ar','24000','-f','s16le',pcm)
    assert pcm.stat().st_size == 2960*48
    ff('-f','s16le','-ar','24000','-ac','1','-i',pcm,'-ar','48000','-c:a','pcm_f32le',decoded)
    level, peak = meter(decoded)
    print('24 kHz game PCM', level, peak)
    assert abs(level+23) < .25 and peak < -6
    export(decoded,out/'C-game.wav')
    bank.write_bytes(pcm.read_bytes())


if __name__ == '__main__':
    with TemporaryDirectory() as folder:
        prepare(Path(folder))
