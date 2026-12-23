# 日冕熔流

[游戏内录音](live/audition.wav) · [实机原音量](live/game.wav) · [穿越画面与实机原声](live/game.mp4) · [播放记录](live/events.json)

正式版和调试版都已接入。在[日食行星试玩页](../../../../../dist-debug/eclipse.html)绕过暗面的行星，朝背后的恒星飞行。接近光球时热浪渐强，穿入时播放重音，穿越期间循环中段。镜头跟着流星离开热气后播放尾音。擦边未进入光球时只播放接近段。静音或停下后若仍在恒星内部，恢复时从中段继续。

同一航线的浏览器 Web Audio 离线录音中，接近、穿入与冲出的触发时刻分别是片内 3.23、4.80、7.43 秒。画面沿用同一随机种子和操作的 30 帧录像。游戏录音测得 −25.9 LUFS、−11.3 dBTP，视频解码后为 −25.9 LUFS、−11.4 dBTP。单独的实机试听使用两遍 loudnorm 线性增益，实测 −18.1 LUFS、−3.6 dBTP，折为单声道后为 −21.4 LUFS、−4.3 dBTP。

## 最初的设计试听

[独立试听](preview/plasma.wav) · [有声画面](preview/flight.mp4) · [游戏原声与音效合听](preview/flight.wav) · [制作母版](plasma.wav)

原创双声道音效，用于流星穿越日食行星背后的恒星。低频围绕轨道底音的 55 Hz 和 110 Hz 展开，离子放电和翻卷的热浪掠向两侧，出口只留下短促的谐音。单条时长 5.2 秒。

| 动作 | 单条音效 | 画面中的时间 |
| --- | ---: | ---: |
| 接近光球 | 0 秒 | 3.20 秒 |
| 穿入发光气体 | 1.60 秒 | 4.80 秒 |
| 接近最深处 | 2.96 秒 | 6.16 秒 |
| 冲出光球 | 4.20 秒 | 7.40 秒 |
| 余音结束 | 5.20 秒 | 8.40 秒 |

试听沿用[原始画面](../../../../speed/encounters/eclipse-star-pass.mp4)，使用同一飞行路线和种子 19 在浏览器离线音频上下文中重录[游戏原声](originals/flight-f32.wav)。视频第 0 帧对应游戏录制的第 390 帧，帧率为 30 fps。将[浮点原声效](originals/plasma-f32.wav)衰减 5 dB 后延迟 3200 毫秒叠加。试听时点仅适用于这次飞行。实际游戏根据流星和镜头与恒星的距离控制播放。

## 测量

WAV 母版和试听均为 48 kHz、24 位双声道。两份试听分别使用 FFmpeg 两遍 loudnorm 线性增益，响度范围目标 10 LU，真峰值上限 −1.8 dBTP。单条目标 −16 LUFS，合听目标 −17.5 LUFS。母版保留合成电平。

| 文件 | 综合响度 | 真峰值 |
| --- | ---: | ---: |
| 单条母版 | −18.4 LUFS | −5.4 dBTP |
| 单条试听 | −16.0 LUFS | −3.0 dBTP |
| 合听 WAV | −17.9 LUFS | −2.2 dBTP |
| 视频解码后 | −18.0 LUFS | −2.2 dBTP |
| 视频折为单声道 | −21.3 LUFS | −2.6 dBTP |

## 复现

从项目根目录运行。合成脚本可单独输出浮点 WAV，第二个参数是可选的临时分轨目录。试听脚本使用 originals 中的两份原始录音和项目中已有的视频，重新导出母版与试听文件。

```sh
export PATH="$HOME/.codex/skill-envs/sound-full-py312/bin:$PATH"
dir=docs/audio/space/passage/solar
work=$(mktemp -d)
python "$dir/design.py" "$work/plasma.wav" "$work"
python "$HOME/.codex/skills/procedural-audio/scripts/audio_kit.py" check "$work/plasma.wav" --bpm 150 --png "$work/plasma.png"
python "$dir/preview.py"
# 从保留的母版生成 24 kHz 双声道游戏资源，两个循环点各交叉淡化 40 毫秒。
python "$dir/prepare.py"
node --test tests/passage-sound.test.js
ffmpeg -hide_banner -i "$dir/live/game.wav" -af ebur128=peak=true -f null -
ffmpeg -hide_banner -i "$dir/preview/flight.mp4" -vn -af ebur128=peak=true -f null -
```
