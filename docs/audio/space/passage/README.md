# 从星环到行星爆碎

[有声实机](preview/passage.mp4) · [游戏原音量](preview/game.wav) · [响度调整版](preview/passage.wav) · [只听撞击段](preview/strike.wav) · [擦边分支](preview/graze.wav)

从宇宙起点按住直飞。前几秒先听钟钵的低音，穿环时冰粒从一侧移到另一侧。临近蓝色行星时才进入大气层。想试擦边，可以在穿环后、云层接管前略微偏航。

## 黑洞

[专属音效实机](black-hole/encounter.mp4) · [混音试听](black-hole/mix.wav) · [五条分轨及同步点](black-hole/README.md)

黑洞的捕获、绕行、收缩、回弹和脱离各用一条独立制作的立体声音效。从吸积盘旁掠过仍会听到原来的钟声。

## 星核爆发前后对比

[新版 7.5 秒实机](preview/strike.mp4) · [新版声音](preview/strike.wav) · [前一版声音](preview/strike-before.wav) · [前一版原音量](originals/pre-core/preview/strike.wav) · [早期留档](originals/pre-charge/preview/strike.wav)

两段声音都从同一帧开始。新版使用游戏增益，旧版仅增加 0.4 dB，综合响度均为 −16.4 LUFS。第 2.57 秒主裂缝出现，受压的岩层随流星推进逐渐升调。第 3.63 秒流星穿出，共振迅速衰减，出口短爆和地壳收紧先后突出。第 4.20 秒星核爆发。星核的重击对准闪光，山间爆破和无雨重雷的低频集中在中央。左、右两道崩裂声分别在 57 和 94 毫秒后传出，接着是两大片岩层分离的声音。

## 逐条试听

时间取自本次 33 秒实机的[播放记录](events.json)，单位为秒。循环音在表中的时间是首次启动，实际音量随游戏变化。录制从宇宙起点开始，省略前一时代的漩涡。前两次相遇固定，此后顺序随航线和随机种子变化。

| 起点 | 声音 | 触发与处理 |
| ---: | --- | --- |
| 0.10 | [轨道底音](preview/orbit.wav) | 钵音余振交叉淡化，停下后退去。太空中关闭地球风声 |
| 4.10 | [转向与引力](preview/bank.wav) | 方向控制与引力偏移共同决定声像、音量和音高 |
| 4.63 | [流星成形](preview/fusion.wav) | 光带合拢至八成，倒放的钟声尾音接入正向余响 |
| 5.87 | [穿过星环](preview/ring.wav) | 根据流星到倾斜环面的距离触发，冰粒横越声场 |
| 9.77 | [大气摩擦](preview/ablaze.wav) | 受热越强，火焰细响越突出，离开热层就收起 |
| 10.03 | [冲开积云](preview/cloud.wav) | 在画面同一份三维云层里左右取样，声音偏向云较厚的一侧 |
| 12.77 | [冲出云底](preview/plunge.wav) | 离地高度降到行星半径的 4.3% 时一次短促的破雾声 |
| 13.23 | [撞击地表](preview/impact.wav) | 实际接触瞬间叠加硬石、碎石与低频冲击 |
| 13.31 | [地表冲击波](preview/wave.wav) | 落点特写出现后 75 毫秒，砂砾随尘浪扩散 |
| 13.90 | [镜头升高](preview/lift.wav) | 镜头离开地表时压暗近处细节 |
| 14.53 | [贯穿岩层](preview/bore.wav) | 地表停留结束，流星开始钻入星体 |
| 14.97 | [主裂缝](preview/fault.wav) | 贯穿 29% 时从入射一侧开裂 |
| 14.97 | [岩层蓄力原声](preview/tension.wav) | 主裂缝开始时进入。游戏按贯穿进度将播放速率从 0.57 倍升至 1.55 倍，流星穿出后迅速淡出 |
| 15.43 | [分支裂缝](preview/branches.wav) | 贯穿 60% 时在另一侧传出细裂声 |
| 16.03 | [出口小爆点](preview/breakout.wav) | 流星穿出时发声，长 316 毫秒，偏向实际出口 |
| 16.03 | [地壳收紧](preview/strain.wav) | 收紧声在主爆前约 136 毫秒退尽，留下低声的轨道底音 |
| 16.60 | [星核爆碎](preview/burst.wav) | 穿出约 0.56 秒后由星核闪光事件触发，重击后由滚雷托住震动，地壳从中心向左右裂开 |
| 16.68 | [球形冲击波](preview/shock.wav) | 主爆后 82 毫秒进入，主要保留中高频 |
| 16.76 | [碎块掠过](preview/fallout.wav) | 主爆后 160 毫秒，碎裂声从出射反侧扫过镜头 |
| 17.57 | [镜头回追](preview/rejoin.wav) | 用成形时的钟钵音色接回自由飞行 |
| 17.57 | [双尾彗星](preview/comet.wav) | 冰裂与细沙擦过玻璃，回追时已能遇到下一颗天体 |
| 19.27 | [掠过黑洞](preview/horizon.wav) | 两层逐渐下沉的大钟余振 |
| 21.50 | [日食](preview/eclipse.wav) | 一束短暂的高频泛音 |
| 23.77 | [熔岩行星](preview/magma.wav) | 降调的气泡叠加燃烧声 |
| 26.93 | [脉冲星](preview/pulsar.wav) | 对应赤道三道波纹的短脉冲 |
| 28.63 | [冷暖双星](preview/binary.wav) | 两声相隔一个五度，声像从主星一侧移向另一侧 |
| 30.40 | [极光冰星](preview/aurora.wav) | 冰湖尾音和两层轻微失谐的钵音 |
| 分支 | [擦边熔沟](preview/graze.wav) | 擦过地壳时只响一次，保留再次撞击的可能 |

## 原件、音量与复现

[来源清单](sources.json)按 Freesound 编号列出 29 份 CC0 素材的作者、页面、原件位置、校验值及用途。新增原件保存在 [originals](originals/)，沿用的项目录音保留在各自原目录。旧合成音库留档，游戏入口已经移除。游戏通过 [PassageSound](../../../../src/passage/sound.js) 播放 24 kHz、16 位 PCM，行星主爆与黑洞专属音效为立体声，其余音效为单声道，按画面动态设置增益和声像，不加载整段试听。

[逐条剪辑参数](recipes/)中的层参数依次是来源编号、录音起点、输出时长、速率、增益 dB、高通和低通频率 Hz、淡入和淡出时长、延时、可选滤镜和可选的左右声道增益。以秒计时。每条单独从浮点中间文件转为游戏 PCM，再从 PCM 解码生成对应声道数的试听。[逐条检测](checks/)保存响度、真峰值和校验值。短于 400 毫秒的片段仅在计量时末端补零。

[混音检测](mix.json)使用 FFmpeg 的 EBU R128。游戏原音量立体声为 −20.9 LUFS、−2.2 dBTP，折为单声道后为 −24.2 LUFS、−2.8 dBTP。7.5 秒撞击节选保留游戏增益，仅在剪切处淡入淡出。整段响度调整版单独限峰、两遍归一化，结尾淡出半秒。WAV 为 −15.7 LUFS、−3.0 dBTP，视频解码后为 −15.7 LUFS、−2.6 dBTP。试听 WAV 均为 48 kHz、24 位。

在项目根目录运行，需 FFmpeg、FFprobe、Python 3、Node、Playwright 与 Chrome。每次指定一条音效，确认独立试听和检测结果后再安装。安装前重新渲染并核对文件与参数。

```sh
A=docs/audio/space/passage
python "$A/craft.py" breakout
ffmpeg -hide_banner -i "$A/preview/breakout.wav" -af apad=whole_dur=0.4,ebur128=peak=true -f null -
python "$A/craft.py" breakout --install
node --test tests/passage-sound.test.js
```

实机录制只在临时副本中固定种子 19 并记录播放时间。Chrome 以每秒 30 帧推进游戏，OfflineAudioContext 同步渲染游戏输出。按该路线直飞可以听到 27 条，擦边单独试听。

```sh
take=$(mktemp -d)
VIDEO=1 node "$A/audition.cjs" "$take"
python "$A/master.py" "$take"
```
