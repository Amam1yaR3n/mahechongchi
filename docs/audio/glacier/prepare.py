"""Build the 24 kHz in-game glacier bank from the selected A layers."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
from render import A, build, ff

# Keep A as take one. For each alternate, change the cuts within the
# same five recordings. The attack, body and spray vary independently.
takes = [
    # duration ms, fade ms, extra low-mid weight dB, layer starts per take
    (280, 100, 0, [(1.312, 2.58), (4.827, 4.85)]),
    (440, 140, 1, [(31.18, 1.31, 5.13), (24.764, .541, 9.5)]),
    (620, 210, 2, [(.05, 1.533, 2.54), (10.414, 38.04, .49)]),
]


# Align the first audible attack and balance each group over the first 150 ms.
trim_ms = [(9, 4, 10), (15, 3, 3), (15, 8, 14)]
gain_db = [(1, 1.8, .8), (-1, 1.8, 1.3), (-1.6, -2.6, .3)]


def prepare(folder):
    bank = bytearray()
    for stage, (ms, fade, weight, starts) in enumerate(takes):
        for i, cuts in enumerate([None, *starts]):
            layers = A[stage]
            if cuts:
                layers = [(key, pos, *params) for (key, _, *params), pos in zip(layers, cuts, strict=True)]
            raw = folder / 'layers.wav'
            build(layers, raw)
            # Shorten the tail before quantizing. Avoid a piercing buildup
            # when the front crosses several peaks in rapid succession.
            filters = [
                'equalizer=f=4150:t=q:w=1.15:g=-1.8',
                f'equalizer=f=175:t=q:w=0.85:g={weight}',
                *(['bass=f=220:g=-3', 'treble=f=2800:g=2'] if stage == 2 and i == 1 else []),
                f'volume={gain_db[stage][i]}dB', 'aresample=24000',
                f'atrim=start_sample={24*trim_ms[stage][i]}', 'asetpts=PTS-STARTPTS',
                f'atrim=end_sample={24*ms}', 'afade=t=in:ns=60',
                f'afade=t=out:ss={24*(ms-fade)}:ns={24*fade-1}:curve=qsin',
            ]
            clip = folder / 'clip.pcm'
            ff('-i', raw, '-af', ','.join(filters), '-f', 's16le', clip)
            samples = clip.read_bytes()
            if len(samples) != ms * 48:
                raise ValueError(f'Bad glacier clip size for {stage}:{i}')
            bank.extend(samples)
    return bank


if __name__ == '__main__':
    os.chdir(Path(__file__).resolve().parent)
    with TemporaryDirectory() as path:
        Path('../../../src/ice-hits.pcm').write_bytes(prepare(Path(path)))
