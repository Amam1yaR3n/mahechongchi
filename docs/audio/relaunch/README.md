# 《马赫冲驰》高速再起跑音效试听

## 游戏采用 A 气浪重击与 B 电光破空的混合版

[单独试听](preview/AB-push-off.wav) · [城市原版与新版对比](preview/AB-before-after.wav) · [12 秒游戏演示](AB-game.mp4) · [实测响度](AB-levels.json)

同一段城市画面先放原版，再放加入爆发声的版本。两段各长 2.4 秒，起跑均在第 1.133 秒。视频随后依次展示城市超音速、海面超光速和宇宙。画面按 60 fps 生成，使用 Chrome 的 OfflineAudioContext 按相同时间步长渲染游戏声音，保留风声、水墙和环境撞击。对比沿用同一套游戏输出增益。切换镜头时淡出片尾，隐藏了界面。

A 从原录音第 29 毫秒起保留 540 毫秒，略增强低频，削弱 345 Hz 附近的堆积，从第 105 毫秒起加快衰减。B 从第 248 毫秒起保留 460 毫秒，滤去部分低频，轻提 3.3 kHz 附近的破空声。按双声道 10 毫秒能量窗口测量，合成后最强一拍在第 75 毫秒，约第 350 毫秒降至峰值以下 20 dB。单声道折叠和真峰值已复测，未做人工听审。

游戏只在高速停步后重新迈出时触发，播放速度和音量随冲击强度变化。静音或重开会淡出，正常松手保留短尾音。原素材不变，合成片段以 24 kHz 双声道 16 位 PCM 打包。使用[混音脚本](../../../scripts/prepare-relaunch.mjs)重制游戏素材和独立试听。

```sh
node scripts/prepare-relaunch.mjs
ffmpeg -y -f s16le -ar 24000 -ac 2 -i src/relaunch.pcm -af 'aresample=48000,adelay=200:all=1,apad=whole_dur=1.75' -c:a pcm_s24le docs/audio/relaunch/preview/AB-push-off.wav
```

## 存档试听 · 重击和双爆（未启用）

[原版、重击、双爆连听](sonic/compare.wav) · [城市和海面实机对比](sonic/game.mp4) · [只听实机声音](sonic/game.wav) · [独立试听测量](sonic/levels.json) · [场景测量](sonic/game-levels.json)

| 版本 | 适用场景 | 10 毫秒窗口能量峰值 | 试听真峰值 |
|---|---|---:|---:|
| [原版 A+B](sonic/original.wav) | 旧版对照 | 75 ms | −4.4 dBTP |
| [重击](sonic/weight.wav) | 100 马赫至光速以下 | 65 ms | −7.1 dBTP |
| [双爆](sonic/double.wav) | 光速及以上的地表蹬地 | 85 ms | −9.3 dBTP |

三段独立试听均为 48 kHz、24 位双声道 WAV，每段 1.75 秒，起步点在段内 0.20 秒，匹配到 −19.1 LUFS-I。实机对比每段 2.4 秒，起步点在段内 1.133 秒。依次是城市 110 马赫、城市 1.30 倍光速、海面 110 马赫，每组先原版后新版。同组复用相同画面。声音由 Chrome OfflineAudioContext 渲染，保留风声、撞击和场景破坏。试听用整段增益匹配到 −20 LUFS-I，游戏保留速度和冲击强度控制。完整视频复测 −20.0 LUFS-I、−3.7 dBTP。

两版都复用原 A+B 的录音，叠加合成的短促气压声、下滑低频和有左右时间差的破空尾声。重击在镜头后撤时达到峰值。双爆的第二次冲击在第 83.5 毫秒附近，配合光速起步的第二次折射。两个脉冲在同一采样内，松手不截断，静音和重开可以一起停止。两版均长 540 毫秒，按重击、双爆的顺序打包为 24 kHz 双声道 16 位 PCM。

[渲染脚本](sonic/render.py) 使用 Python 3、NumPy、SciPy、SoundFile、FFmpeg 和 FFprobe。可在项目根目录用 `python3 docs/audio/relaunch/sonic/render.py` 重新生成试听。两版均只保留在存档，游戏已恢复原 A+B。另有[实机对比剪辑脚本](sonic/scenes.py)，输入为前后两份临时录制目录。

## 原始候选

[同一镜头依次试听 A、B、C、D](compare.mp4)。每段 2.15 秒，正常速度。用城市超光速起跑的第一帧作为触发点，保留原有镜头和冲击波，关闭其他声音。此处为选音阶段的四个单独候选。

| 候选 | 建议用途 | 最高能量时刻 | 主要声尾结束 | 真峰值 | Mixkit 原素材试听 |
|---|---|---:|---:|---:|---|
| [A 气浪重击](preview/A-blast.wav) | 强调冲击波向外推开的持续感 | 295 ms | 740 ms | −8.4 dBTP | [Blast hit with echo](https://assets.mixkit.co/active_storage/sfx/2186/2186-preview.mp3) |
| [B 电光破空](preview/B-laser.wav) | 配合镜头后撤与光环外扩 | 75 ms | 270 ms | −5.4 dBTP | [Cinematic laser swoosh](https://assets.mixkit.co/active_storage/sfx/1467/1467-preview.mp3) |
| [C 短促爆裂](preview/C-snap.wav) | 强调脚下蹬出的瞬间 | 55 ms | 160 ms | −4.0 dBTP | [Short explosion](https://assets.mixkit.co/active_storage/sfx/1694/1694-preview.mp3) |
| [D 深空震荡](preview/D-space.wav) | 宇宙阶段的低频冲击和长尾 | 35 ms | 1230 ms | −4.9 dBTP | [Space impact](https://assets.mixkit.co/active_storage/sfx/774/774-preview.mp3) |

试听文件统一为 48 kHz、24 位、双声道 WAV，响度 −20.0 LUFS-I。独立试听在触发前留了 200 毫秒，表中时间从触发起算。能量按双声道 10 毫秒窗口计算，主要声尾取最后一个距离最大能量不超过 20 dB 的窗口末端。镜头后撤在 65 至 95 毫秒达到最大，约 440 毫秒回稳。视频为便于切换，在每个片段末尾 130 毫秒淡出。选择依据为素材描述、频段和能量曲线，未做人工听审。

[原始 WAV](source/)与[试听副本](preview/)分开保存。仅做截取、切口淡化和电平匹配。视频为 60 fps、48 kHz AAC，复测 −19.6 LUFS-I、−4.2 dBTP。[测量数据](measurements.json) · [Mixkit 许可页面](https://mixkit.co/license/)

在项目根目录配置 FFmpeg、FFprobe 和 Python 3 后执行 `python3 docs/audio/relaunch/audition.py` 可重建试听和对比视频。视频使用 macOS 的 Arial Bold 字体和 [再起跑原画面](../../speed/relaunch.mp4)。
