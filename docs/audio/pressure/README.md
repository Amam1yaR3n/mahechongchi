# 气浪与尘浪

## 隔空破坏

### 连续破坏与分阶段破坏

Chrome 通过 OfflineAudioContext 按每秒 60 帧渲染。对比段固定碰撞时刻和气浪目标，保留风声。0.35 秒起撞飞两辆车，1.30 秒起撞碎两块石头，2.25 秒起穿过两栋楼，3.30 秒起气浪接连掀车。4.20 秒折断仙人掌，4.80 秒起砂岩削顶、崩解，5.95 秒起风机失去叶片、轮毂和塔筒，7.40 秒起冰峰开裂、削顶和崩解。

| 试听 | 有声音的破坏事件 | 响度 | 真峰值 | 单声道响度 |
|---|---:|---:|---:|---:|
| [修复前](preview/damage-before.wav) | 5 / 17 | −27.5 LUFS | −6.4 dBTP | −30.6 LUFS |
| [修复后](preview/damage-after.wav) | 17 / 17 | −27.5 LUFS | −7.7 dBTP | −30.5 LUFS |

按事件核对音源启动记录，同一栋楼的墙体和玻璃只计一次。密集场景下仍会合并同类破坏。每种破坏声使用一个主声和一个较轻的后续声，撞停单独播放。水面浮叶、单纯掉叶与船身摇晃保持静音。冰峰、风机和帆布等复用现有碎石、金属和断枝录音，按破坏程度调整音调和音量。

两段对比以 48 kHz 双声道浮点 WAV 为中间文件。FFmpeg 两遍线性匹配 `loudnorm=I=-27.5:LRA=12:TP=-5`，第二遍带入第一遍测量结果，再分别微调 −0.8、−0.7 dB。导出 48 kHz、24 位双声道 WAV，用 `ffmpeg -nostats -i 文件.wav -af ebur128=peak=true -f null -` 复测。

[极速体验直跑 14 秒](preview/damage-run.wav) 按每秒 30 帧运行游戏逻辑。保留脚步、风声和突破音，以游戏原电平导出，最后 120 毫秒淡出。该路线共记录 150 次气浪破坏事件，完整混音 −24.9 LUFS，真峰值 −5.5 dBTP。

### 连续折树对比

气浪折树以 125 毫秒为主声的最短间隔，间隔内的折断合成较轻的断枝声。主声之后至少 32 毫秒再放断枝声，连续的断枝声至少相隔 65 毫秒。矮小苏铁掀翻时使用更轻、更高的变体。

Chrome 通过 OfflineAudioContext 按每秒 60 帧渲染相同节奏的 10 次直接撞断、14 次气浪折树和 1 次矮小苏铁掀翻。保留游戏内风声，省略脚步与提示音。播放次数只统计折断音源启动，成组折断可共用一次播放。

| 试听 | 播放次数 | 响度 | 真峰值 | 单声道响度 |
|---|---:|---:|---:|---:|
| [优化前](../tree/preview/tree-burst-before.wav) | 9 | −26.0 LUFS | −6.0 dBTP | −29.0 LUFS |
| [优化后](../tree/preview/tree-burst-after.wav) | 20 | −26.0 LUFS | −7.1 dBTP | −29.1 LUFS |

试听以 48 kHz 双声道浮点 WAV 为中间文件，FFmpeg 两遍线性匹配 `loudnorm=I=-26:LRA=12:TP=-5`，第二遍传入第一遍测量结果，优化前后分别微调 −0.8 和 −1.0 dB。导出 48 kHz、24 位双声道 WAV，用 `ffmpeg -nostats -i 文件.wav -af ebur128=peak=true -f null -` 复测。试听响度调整不影响游戏内音量。

### 原版气浪混音

Chrome 在每秒 30 帧下运行游戏逻辑，通过 OfflineAudioContext 渲染。下表的三段试听均使用 48 kHz、24 位、双声道 WAV。试听响度统一至 −24.3 LUFS，游戏内保留原电平。单声道检查按左右各 50% 相加。

| 文件 | 试听条件 | 游戏原电平 LUFS | 试听真峰值 dBTP | 单声道 LUFS / dBTP |
|---|---|---:|---:|---:|
| [六种破坏声](preview/breaks-solo.wav) | 单独放置物体，0.30 秒起每隔 0.90 秒依次掀车、折树、折灯杆、震碎玻璃、剥落外墙、楼体倒塌 | −31.3 | −5.8 | −27.6 / −7.6 |
| [街道转林地](preview/breaks-run.wav) | 默认模式直跑，截取 4.4 至 12.4 秒，保留风声、脚步与突破音 | −24.3 | −6.4 | −27.7 / −6.9 |
| [高速穿城](preview/breaks-city.wav) | 在起始街区从成长时间 350 秒开始，以 12 倍成长直跑 5.5 秒，约 0.83 秒跨过 100 马赫 | −21.5 | −7.0 | −27.6 / −7.8 |

车辆和树木使用直接撞击的撞飞、折断录音，灯杆使用车身短金属敲击的 1.36 倍速版本。破窗单独播放玻璃层，外墙剥落和整楼倒塌分别用 1.2 倍速和 0.85 倍速的混凝土破拆录音。均复用现有解码数据。每类声音有独立的最短播放间隔，依次为 120、125、140、140、170、240 毫秒。直接撞击不受这些间隔限制。

试听用 FFmpeg 对完整混音做两遍线性响度匹配，目标为 `loudnorm=I=-24.3:LRA=22:TP=-4`，第二遍带入首遍的测量值。按顺序分别微调 +0.5、−0.7、−0.7 dB 后导出。复测命令为 `ffmpeg -nostats -i 文件.wav -af ebur128=peak=true -f null -`。

[此前的直跑混音](preview/run.wav) 保留作存档。气浪本身与尘浪仍无独立音轨。

## 旧版试听

[实机画面](preview/pressure.mp4) · [完整混音](preview/mix.wav) · [仅气浪与尘浪](preview/solo.wav)

默认模式按住空格直跑，用 Chrome 在每秒 30 帧下同步运行游戏和 OfflineAudioContext。两条音轨来自同一次运行，截取第 4.4 至 12.4 秒，开头和结尾短淡化，保留游戏内电平。视频隐藏界面。音障在试听的 0.6 秒处，随后经过街道、林地和山坡。

| 48 kHz 双声道 24 位 WAV | 综合响度 | 真峰值 | 单声道响度 | 单声道真峰值 |
|---|---:|---:|---:|---:|
| 完整混音 | −22.7 LUFS | −6.9 dBTP | −23.4 LUFS | −4.2 dBTP |
| 仅气浪与尘浪 | −25.8 LUFS | −12.4 dBTP | −26.8 LUFS | −11.1 dBTP |

## 素材和处理

原始下载保存在 source。用 sfx-sources 获取音频，通过频段、包络与游戏帧对齐检查，未经人工听审。

- [Nox_Sound · Explosion Debris Short Stereo](https://freesound.org/people/Nox_Sound/sounds/560510/)（CC0）。分别从 0、3、8 秒取低频冲击，削弱尖锐的起音。
- [Mixkit · Short wind swoosh](https://assets.mixkit.co/active_storage/sfx/1461/1461-preview.mp3) 降速，叠入低频冲击和尘浪。
- [Mixkit · Sand swish](https://assets.mixkit.co/active_storage/sfx/1494/1494-preview.mp3) 用于沙粒扩散。[Mixkit · Stone debris falling](https://assets.mixkit.co/active_storage/sfx/403/403-preview.mp3) 用于碎石落下。沙漠扬尘省去碎石层。[Mixkit 素材许可](https://mixkit.co/license/)
