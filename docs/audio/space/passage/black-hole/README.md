# 黑洞的五个声音

[60 帧实机原音量](encounter.mp4) · [双声道混音试听](mix.wav) · [同路线的旧版声音](../../../../speed/encounters/black-hole-vortex.mp4) · [实机触发记录](events.json)

按住直飞穿过星环即可在 [黑洞试玩页](../../../../../dist-debug/black-hole.html) 听到完整演出。视频和混音从实机时间 8.50 秒开始，回弹闪光在片内约 9.67 秒。视频沿用同一种子、同一帧率的九圈演出画面，声音来自新版游戏的独立录制。表中按捕获瞬间计时，实际触发落在到达该时刻的首帧。

| 起点 | 单独试听 | 同步动作 | 游戏增益 |
| --- | --- | --- | --- |
| 0.00 秒 | [引力捕获](capture.wav) | 110 Hz 的共振下沉，两侧的金属泛音收拢 | 0.88 |
| 0.80 秒 | [九圈加速](spiral.wav) | 按流星的绕行角度调制脉冲，游戏根据镜头中的横向位置调整声像 | 0.92 |
| 6.00 秒 | [视界收缩](pinch.wav) | 两组音高向中间靠拢，最后只留一声微弱高音 | 0.91 |
| 8.16 秒 | [引力回弹](recoil.wav) | 中央低频先起，两侧光流的声音分别延迟 45 和 88 毫秒展开 | 0.90 |
| 8.56 秒 | [流星脱离](escape.wav) | 上行泛音接回原有宇宙环境声 | 1.00 |

五条音效均为原创合成，依次制作和调音。各条试听保留源电平。游戏使用 24 kHz、16 位双声道交错 PCM，独立试听和混音为 48 kHz、24 位 WAV。开启减少动态效果后命中时只播放一次回弹，增益为 0.62。静音跨过的瞬态不会在恢复时补播。

## 电平与复现

视频解码后为 −20.1 LUFS、−4.0 dBTP。混音试听保留额外 0.3 秒尾音，单独使用两遍 loudnorm，目标 I=-16、LRA=7、TP=-1.2。实测为 −15.8 LUFS、−1.9 dBTP。左右各取一半折为单声道后为 −19.2 LUFS、−2.0 dBTP。试听增益不会写回游戏。

[单条生成脚本](design.py) 使用 Sound Skills 的 audio_kit、NumPy、SciPy 和 SoundFile，无需音源插件。在项目根目录选择表中的一个英文文件名，以下命令仅生成一条临时试听和对应的游戏文件。

```sh
export PATH="$HOME/.codex/skill-envs/sound-full-py312/bin:$PATH"
export PYTHONPATH="$HOME/.codex/skills/procedural-audio/scripts"
work=$(mktemp -d)
cue=spiral
python docs/audio/space/passage/black-hole/design.py "$cue" "$work/$cue.wav" --pcm "$work/$cue.pcm"
python "$PYTHONPATH/audio_kit.py" check "$work/$cue.wav" --bpm 150 --png "$work/$cue.png"
ffmpeg -i "$work/$cue.wav" -c:a pcm_s24le "$work/$cue-preview.wav"
ffmpeg -i "$work/$cue-preview.wav" -af ebur128=peak=true -f null -
cmp "$work/$cue.pcm" "src/passage/$cue.pcm"
node --test tests/passage-sound.test.js
```

绕行声的脉冲取自 [黑洞轨道](../../../../../src/black-hole.js) 的 azimuth 曲线。如果改变轨道或时长，需要重新核对这条声音与 [播放逻辑](../../../../../src/passage/sound.js) 的同步。
