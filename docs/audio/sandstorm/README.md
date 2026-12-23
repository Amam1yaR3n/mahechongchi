# 马赫冲驰 · 沙漠扬沙试听

## B 双侧沙浪 · 游戏版

[22 秒有声画面对比](preview/B-comparison.mp4) · [游戏混音](preview/B-game.wav) · [单独听沙暴](preview/B-wake.wav)

对比上方为调整前，下方为调整后，声音对应下方画面。用同一段沙漠地形分别从五个速度起跑，每段松手停步。0 秒普通奔跑，7 秒高速越过沙脊，12 秒接近光速，16 秒进入时间逆转段，19 秒顶速冲刺。后三段改走较平缓的沙谷，便于观察高速贴地的浪尖。各段采用指定初始进度，按每秒 30 帧运行游戏。两条音轨通过浏览器 OfflineAudioContext 按同一时间线渲染，保留游戏电平。混音实测 -23.0 LUFS-I、-6.8 dBTP，沙暴声部 -26.1 LUFS-I、-12.6 dBTP。

在项目根目录运行 `python3 scripts/prepare-sandstorm.py`，从下列 B 配方的冲刺段重新生成 [sandstorm.pcm](../../../src/sandstorm.pcm)。原始素材和初选试听保留。两段 20 kHz 双声道录音分别是 4.2 秒细沙和 4.5 秒翻卷风沙，首尾交叠 0.7 秒。细沙削弱 5.8 kHz 附近的尖锐声，风沙滤掉 56 Hz 以下的低频。独立控制两层播放速度和音量，短暂跳跃复用已有声源。

干沙扬尘和声音共用贴地判定。速度提高后，低频风沙占比增加，普通奔跑风声相应降低。松手时风压先退，余沙在约 1.5 秒内消散。静音和重新开始会立即短淡出并回收声源。

## 初选试听

三组均为沙面扬沙的独立声层，未混入跑步风声、脚步和音乐。对齐[沙浪对比录像](../../terrain/sand-waves.mp4)下半画面。0 至 6 秒为普通模式，6 秒切到极速体验，约 6.36 秒冲上干沙，10.6 秒左右松手，余尘约 1.48 秒散尽。音量包络按录像手工标记，不能当作运行时循环直接使用。

| 候选 | 侧重 | 声音 | 配画 |
| --- | --- | --- | --- |
| A 贴地流沙 | 近录落沙和滑沙靠前，突出沙粒擦过地表的细节 | [WAV](preview/A.wav) | [MP4](preview/A.mp4) |
| B 双侧沙浪 | 左右两股沙丘阵风托起落沙，适合普通到极速的过渡 | [WAV](preview/B.wav) | [MP4](preview/B.mp4) |
| C 厚重沙暴 | 放慢风压层，保留低沉的风啸，适合极速时的高沙墙 | [WAV](preview/C.wav) | [MP4](preview/C.mp4) |

## 素材与处理

保留从 Freesound 获取的未修改 HQ MP3 试听源，均标注 CC0。下载量和评分为检索时的记录。[素材清单](sources.json)含作者、来源、校验值和实测音频数据。

| 声源 | 下载量 | 评分（票数） | 用途 |
| --- | ---: | ---: | --- |
| [Wagna · sandfall5](https://freesound.org/people/Wagna/sounds/326304/) | 3338 | 4.6（24） | 持续细沙 |
| [nicoproson · SAND POUR](https://freesound.org/people/nicoproson/sounds/627070/) | 3016 | 4.8（46） | 近录落沙，局部降低尖锐碰击 |
| [samwd · dust storm](https://freesound.org/people/samwd/sounds/627055/) | 1846 | 4.5（29） | 沙尘暴实录，取低频 |
| [Vrymaa · Desert sand](https://freesound.org/people/Vrymaa/sounds/825860/) | 1834 | 4.6（49） | 沙丘阵风，左右使用不同段落 |
| [XfiXy8 · Sand slidding out of shovel slowly](https://freesound.org/people/XfiXy8/sounds/467301/) | 1293 | 4.8（20） | 短促滑沙 |
| [craigsmith · G56-22-Sandstorm](https://freesound.org/people/craigsmith/sounds/438877/) | 525 | 4.9（9） | C 版中层风声 |
| [martinimeniscus · sand slide on glass](https://freesound.org/people/martinimeniscus/sounds/199395/) | 265 | 无 | 有明显硬物敲声，保留备查，未使用 |

## 复现与校验

在本目录使用 Python 3 和 FFmpeg 7 运行 `python3 render.py`。每层独立变速、调声像、滤波、淡入淡出，按同一组时间点控制整体强弱。以浮点 WAV 混音，两遍 loudnorm 线性匹配后输出 48 kHz、24 位、双声道 WAV。视频使用相同音轨转 AAC。脚本对混音和成品检查时长、转场、两段跑动与尾音，再用 ebur128 复测。

| 版本 | WAV 响度 LUFS-I | 真峰值 dBTP | 单声道均值下混 LUFS-I | 普通 / 极速 LUFS-I | MP4 响度 LUFS-I | MP4 真峰值 dBTP |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A | -22.1 | -9.6 | -26.1 | -24.5 / -20.4 | -22.3 | -9.8 |
| B | -22.3 | -8.7 | -26.3 | -25.7 / -20.3 | -22.5 | -9.1 |
| C | -22.3 | -8.4 | -26.1 | -25.5 / -20.3 | -22.4 | -8.5 |
