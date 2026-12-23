# 分海水墙

[单独听水墙](walls.wav) · [与踏水、风声一起听](mix.wav)

两段都来自 Chrome 的 OfflineAudioContext，使用游戏的移动模拟、海岸采样、水墙和音频代码。24 倍速直行，截取实际运行第 15.37 到 19.47 秒。片内 0.13 秒落水、0.18 秒触发分海、0.36 秒开始连续踏水，共 19 步，3.38 秒踏上海滩。两段均保留同一时间轴，首尾分别淡入 80 毫秒、淡出 200 毫秒。

## 素材和制作

原件位于 [power/sources](../power/sources/)，沿用 [Mixkit 音效许可](https://mixkit.co/license/)。

| 素材 | 原始 LUFS-I | dBTP | 用途 |
| --- | ---: | ---: | --- |
| [781 Cinematic impact waves](https://assets.mixkit.co/active_storage/sfx/781/781-preview.mp3) | −16.7 | −0.2 | 前 1.6 秒取低频冲击，收窄声场，保留居中的重心 |
| [1194 Rough sea waves loop](https://assets.mixkit.co/active_storage/sfx/1194/1194-preview.mp3) | −15.3 | 0.0 | 分别从 1.30 秒和 9.16 秒取两道浪，降到原速的 69% 和 64%，分置左右 |

[制作脚本](../../../../scripts/prepare-sea-walls.py) 在混合时去除极低频，压低 310 Hz 附近的浑浊感，给高频踏水声留出空间。游戏内为 16 kHz 双声道 PCM，400,000 字节。前 2.25 秒只播一次，后 4 秒循环，末尾与循环点前的 650 毫秒等功率交叉淡化。左右音量跟随水墙的高度，近岸时两侧可以分别退去。

## 测量

试听为双声道 48 kHz、24 位 WAV。使用两遍 loudnorm，目标 −23 LUFS-I、−2 dBTP、LRA 9，第二遍采用线性增益，复测后单独修正 −0.7 和 −0.5 dB。试听的响度调整不写回游戏。

| 片段 | 导出前 LUFS-I / dBTP | 试听 LUFS-I / dBTP | 试听合并单声道 LUFS-I / dBTP |
| --- | ---: | ---: | ---: |
| 分海水墙 | −22.6 / −9.1 | −23.0 / −9.5 | −27.5 / −12.3 |
| 游戏混音 | −20.4 / −4.2 | −23.0 / −6.8 | −26.6 / −6.9 |

在项目根目录重建游戏素材、验证并测量试听文件。

```sh
export PATH="/Users/huxiaoyu/.codex/skill-envs/sound-full-py312/bin:$PATH"
python -B scripts/prepare-sea-walls.py
node --test tests/*.test.js
node build.mjs
python -B docs/audio/sea/power/met.py docs/audio/sea/walls/*.wav
```
