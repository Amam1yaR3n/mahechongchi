# 《马赫冲驰》四阶段同源音效试听

游戏已采用 **B 掠风**。[游戏混音](preview/B-game.wav) · [配画面试听](preview/B-game.mp4)。按默认模式直跑，用 Chrome 的 OfflineAudioContext 离线渲染游戏声音，每次从突破前 0.84 秒截取 2.4 秒，首尾短淡化，保留游戏音量。四段合计 −19.8 LUFS，真峰值 −5.7 dBTP。视频沿用选型时的画面。

四个阶段共用一份 48 kHz 双声道录音。游戏根据剩余时间从相应位置开始播放，把原声第 565 毫秒对准突破时刻。播放速率、短回声和尾音由 `src/swoosh.js` 控制。项目根目录下执行以下命令可以重新提取素材并构建单文件。

```sh
ffmpeg -y -i docs/audio/breakthrough/series/source/mk_1484_Speeding-swoosh.wav -t 2.04 -ar 48000 -ac 2 -f s16le src/swoosh.pcm
node build.mjs
```

## 选型试听

三套备选各自只使用一份 Mixkit 素材。每组的声音和画面都按突破音障、超高速、超越光速、进入宇宙排列，每次占 2.4 秒。视频来自当前单文件游戏的默认直跑，截取四次突破前后的画面，隐藏界面，单独配上候选音效。这三段视频保留选型时的独立试听。

| 候选及用途 | 连续试听 | 画面试听 | 原始素材 | LUFS-I | dBTP |
|---|---|---|---|---:|---:|
| A 破界，低频冲击 | [WAV](preview/A.wav) | [视频](preview/A.mp4) | [Movie trailer epic impact](https://assets.mixkit.co/active_storage/sfx/2908/2908-preview.mp3) | −18.9 | −5.9 |
| B 掠风，气流加速 | [WAV](preview/B.wav) | [视频](preview/B.mp4) | [Speeding swoosh](https://assets.mixkit.co/active_storage/sfx/1484/1484-preview.mp3) | −18.9 | −5.8 |
| C 脉冲，科幻短促提示 | [WAV](preview/C.wav) | [视频](preview/C.mp4) | [Futuristic robotic fast sweep](https://assets.mixkit.co/active_storage/sfx/171/171-preview.mp3) | −19.1 | −5.1 |

各阶段共用同一段起音和冲击主体，音高依次为原调、+0.6、+1.2、+1.8 半音。尾音上限依次为 0.66、0.81、1.02、1.32 秒。后三段只加了原声自身的短回声和轻微增益补偿。按每组整体匹配响度。四次主冲击的对齐点分别在 0.84、3.24、5.64、8.04 秒。

原始下载保存在 source。试听为 48 kHz 双声道 24 位 WAV，另附 720p 的 H.264/AAC 视频。用 Python 3 和 FFmpeg 执行 `python3 render.py` 可重制三组 WAV。用 `ffmpeg -i preview/A.wav -af ebur128=peak=true -f null -` 复测。[详细测量和原始切点](measurements.json) · [Mixkit 素材许可](https://mixkit.co/license/)

推荐依据为相对低频能量、冲击节奏、单声道折叠和画面对位，未经人工听审。
