# 气浪与尘浪的持续轰鸣试听

三个 [Mixkit](https://mixkit.co/license/) 候选均截取单段原声，保留原速和原调，首尾淡化，统一为 −20.0 LUFS。原版文件保存在 source。试听文件为 48 kHz 双声道 24 位 WAV。推荐基于频段和强度随时间的变化，未经人工听审。

| 方案 | 原素材 | 原声起点 | 7.2 秒试听 | 8 秒配画面 |
|---|---|---:|---|---|
| A 推进轰鸣 | [Rocket engine ignition rumble](https://assets.mixkit.co/active_storage/sfx/1715/1715-preview.mp3) | 4.55 秒 | [原声片段](preview/A.wav) | [画面](preview/A.mp4) |
| B 低空掠过 | [Jet plane flying rumble](https://assets.mixkit.co/active_storage/sfx/1587/1587-preview.mp3) | 6.55 秒 | [原声片段](preview/B.wav) | [画面](preview/B.mp4) |
| C 沉闷滚雷 | [Thunder deep rumble](https://assets.mixkit.co/active_storage/sfx/1296/1296-preview.mp3) | 0.25 秒 | [原声片段](preview/C.wav) | [画面](preview/C.mp4) |

视频沿用上次从街道跑入林地的画面。background.wav 来自同一次游戏混音扣除原气浪和尘浪分轨，保留突破、风声和脚步等声音。第 0.6 秒开始加入候选，连续播放一次，便于对比。此次未修改游戏。

在此目录使用 Python 3 和 FFmpeg 执行 `python3 render.py` 可重制试听。[测量表](measurements.json) 的每组读数依次为综合响度 LUFS 与真峰值 dBTP。可执行 `ffmpeg -i preview/A.wav -af ebur128=peak=true -f null -` 复查。
