# 《马赫冲驰》虫洞音效试听

## 游戏采用 A 引力漩涡

[调音版单独试听](preview/A-vortex-tuned.wav) · [游戏混音](preview/A-game.wav) · [有声转场](A-game.mp4) · [响度与真峰值](A-levels.json)

七次换景均使用 Qvantor 的 [Magic Vortex Swirl](https://freesound.org/people/Qvantor/sounds/880777/)（CC0）。保留立体声旋转和原声的音高变化，收柔 4.1 kHz 以上的高频，略提 1.7 kHz。取同一段录音最强处的 200 毫秒，放慢到八分之一速，居中低混，补充低中频。两个声部都在换景前 0.8 秒起音，换景时到达峰值，随后渐隐 0.8 秒。

旋入时压低风声和脚步。前六次穿越后恢复，最后一次进入宇宙后只保留漩涡余音。[最新宇宙转场试听](../space/after.wav) · [旧版对照](../space/before.wav)。换代提示音和最后进入宇宙的掠风声已由漩涡替代。松手会中断尚未完成的旋入，再次按下从对应进度继续。已经穿越时松手会保留余音。静音和重新开始均会中止音效。

游戏使用 24 kHz 双声道 16 位 PCM。单独试听与原始 A 对齐，均为 −22 LUFS-I。游戏混音保留游戏内增益和环境声，在 Chrome 中用 OfflineAudioContext 按每秒 60 帧跑完默认模式，截取第 35、60、185 秒前后各一段共 9 秒。每段开头淡入 45 毫秒，结尾淡出 120 毫秒。画面沿用原有的 60 帧演示。已检查单声道折叠及真峰值，未经人工听审。

在项目根目录用 FFmpeg 和 Node.js 重制[游戏音效](../../../scripts/prepare-vortex.mjs)和单文件游戏。

```sh
node scripts/prepare-vortex.mjs
node build.mjs
ffmpeg -hide_banner -i docs/audio/time-rift/A-game.mp4 -af ebur128=peak=true -f null -
```

## 初选试听

[同镜头对比 A、B、C、D](compare.mp4) 使用[现有虫洞演示](../../speed/time-rift.mp4)开头从现代去往工业时代的 3 秒画面，原速 60 帧/秒。只播放候选，未混入游戏风声、脚步和提示音，也未改动游戏。

每段第 1.183 秒对应穿越中心，前 0.8 秒开始旋入，之后约 0.65 秒展开新景。根据素材作者描述、声道移动、频谱和 10 毫秒能量窗口筛选，未经人工听审。优先比较 A 的频率变化和 B 的左右移动。手机外放时也可以比较 C 的短促声尾。

| 片中起点 | 单独试听 | 对应画面 | Freesound 来源，均标为 CC0 | 检索时下载量 | 真峰值 |
|---|---|---|---|---:|---:|
| 0 秒 | [A 引力漩涡](preview/A-vortex.wav) | 风旋转加快，音高弯曲，覆盖旋入与穿出 | [Qvantor · Magic Vortex Swirl](https://freesound.org/people/Qvantor/sounds/880777/) | 99 | −6.6 dBTP |
| 3 秒 | [B 环绕风切](preview/B-spin.wav) | 左右移动幅度明显，对应光带绕行 | [Qvantor · Whoosh Swirl Spinning](https://freesound.org/people/Qvantor/sounds/877983/) | 507 | −7.0 dBTP |
| 6 秒 | [C 金属跃迁](preview/C-warp.wav) | 短促低鸣和金属余响，突出中心亮起的瞬间 | [GammaGool · Fast Warp In](https://freesound.org/people/GammaGool/sounds/735062/) | 2,081 | −10.6 dBTP |
| 9 秒 | [D 双段相移](preview/D-phase.wav) | 两次能量峰分别在约 0.47 秒和 1.18 秒，适合旋入与换代各一拍 | [Vic5555 · Portal Phase Jump](https://freesound.org/people/Vic5555/sounds/494484/) | 4,784 | −7.4 dBTP |

[source](source/) 保留了 Freesound 下载的高质量 MP3 预览文件，未经修改。[preview](preview/) 是另存的 48 kHz、24 位双声道 WAV，均为 −22.0 LUFS-I。保留原速和音高，仅对齐、剪去窗口外的部分、淡化边缘并匹配响度。D 的原始录音为单声道。详见[源文件信息、偏移量、响度及单声道检查](measurements.json)。

在项目根目录运行以下命令可重制试听和对比视频。需要 Python 3、带 drawtext 的 FFmpeg、ffprobe 以及 macOS 黑体字体。

```sh
python3 docs/audio/time-rift/audition.py
ffmpeg -hide_banner -i docs/audio/time-rift/compare.mp4 -af ebur128=peak=true -f null -
```
