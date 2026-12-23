# 高速踏水试听

四段均为 5.10 秒。第 1.25 秒重落水，第 1.48 至 4.33 秒踩水 19 次，第 4.50 秒上岸。风声和上岸后的脚步使用同一段极速模式的离线渲染，去掉了碰撞和提示音。请保持播放音量不变。

| 试听 | 用途与素材 | 综合响度 | 真峰值 | 踏水时低频 RMS |
|---|---|---:|---:|---:|
| [C 现版](preview/C.wav) | 当前游戏的水中奔跑录音 | −23.0 LUFS | −5.9 dBTP | −34 dBFS |
| [E 重踏破水](preview/E.wav) | 强调每步的落点。用跳水的低频叠加重石入水时的飞溅 | −23.0 LUFS | −4.1 dBTP | −27 dBFS |
| [F 劈浪冲刺](preview/F.wav) | 适合连续高速奔跑。每步有短促的拍击，后面接连贯的水幕，离开海面时收尾 | −23.0 LUFS | −6.6 dBTP | −28 dBFS |
| [G 震浪](preview/G.wav) | 适合重落水或短暂爆发。入水时加入电影冲击声，随后每隔一步加重一次低频 | −23.0 LUFS | −3.0 dBTP | −27 dBFS |

低频值取 1.50 至 4.30 秒的单声道信号，经 160 Hz 低通后计算均方根电平并取整。试听独立于游戏，未改动正式音效。

## 录音来源

Freesound 使用作者标记为 CC0 的高品质 MP3 预览。下载量是搜索时页面显示的约数。

- [5 meters dive · bruno.auzet](https://freesound.org/people/bruno.auzet/sounds/529794/)　约 4,700 次下载。五米跳台入水，取开头的重击。
- [Rock Splash · Fission9](https://freesound.org/people/Fission9/sounds/583348/)　约 1,800 次下载。3 至 5 公斤石块落入溪水。
- [Splash · egomassive](https://freesound.org/people/egomassive/sounds/536740/)　约 1,200 次下载。原录音来自 Blaukreuz。
- [Swimmer Diving · craigsmith](https://freesound.org/people/craigsmith/sounds/438844/)　约 417 次下载。取开头的入水声。
- [C 现版素材与剪辑点](../cues.json)

F 和 G 还使用了 Mixkit 的[水花](https://mixkit.co/free-sound-effects/discover/splash/)和[海浪](https://mixkit.co/free-sound-effects/discover/wave/)素材，适用 [Mixkit Sound Effects Free License](https://mixkit.co/license/)。原件留作项目内剪辑，下列链接供单独试听。

[1180 跳入水中](https://assets.mixkit.co/active_storage/sfx/1180/1180-preview.mp3) · [1194 汹涌海浪](https://assets.mixkit.co/active_storage/sfx/1194/1194-preview.mp3) · [1198 海水飞溅](https://assets.mixkit.co/active_storage/sfx/1198/1198-preview.mp3) · [1202 浪声](https://assets.mixkit.co/active_storage/sfx/1202/1202-preview.mp3) · [1311 水花](https://assets.mixkit.co/active_storage/sfx/1311/1311-preview.mp3) · [781 电影冲击](https://assets.mixkit.co/active_storage/sfx/781/781-preview.mp3)

## 重建与测量

在此目录中运行。sources/original.wav 是现版离线渲染，sources/wind.wav 只静音了踏水和落水声。脚本保留原件，使用浮点中间文件，按同一节奏剪辑、变调和叠加，经过两遍响度处理后复测，输出 48 kHz、24 位单声道 WAV。

```sh
export PATH="/Users/huxiaoyu/.codex/skill-envs/sound-full-py312/bin:$PATH"
python -B audition.py
python -B met.py preview/*.wav
```
