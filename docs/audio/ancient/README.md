# 马赫冲驰 · 古代街屋与佛塔破坏试听

## 已接入游戏

对应[排查清单第 08 项](../../交互与破坏音效排查清单.md)。[有声实机演示](preview/mix-game.mp4) · [游戏混音](preview/mix-game.wav) · [古建筑独奏](preview/mix-timber.wav) · [专项试玩](../../../dist-debug/ancient.html)

| 时间 | 游戏动作 | 声音 |
| --- | --- | --- |
| 0–2.4 秒 | 海边佛塔单侧掀檐 | C 飞瓦连落，压低尖锐的瓷砖碰撞，保留屋顶陶瓦的细碎弹跳 |
| 2.4–4.8 秒 | 瓦片飞出，门墙剥离 | C 后接 A 梁柱折裂，木板拉开后露出柱架 |
| 4.8–7.2 秒 | 正面连续撞穿两栋建筑 | A 梁柱折裂，提前撞击起音，让木材断裂紧随接触 |
| 7.2–9.6 秒 | 佛塔在气浪中解体 | C、A 后接 B 重檐垮塌，缩短重物下落的间隔和低频尾音 |
| 9.6–12 秒 | 高速穿过整条街巷 | 两侧建筑交替解体，同类音效在密集触发时减弱 |

每个动作有三段录音组合。擦到低檐只触发瓦片，正撞使用独立声音。气浪按实际到达的破坏阶段播放，跳过的阶段不补响。脚步、风声和踏水在古建筑破坏时短暂收低，约 0.48 秒内恢复。破坏门槛、建筑模型和碎片运动保持原样。

专项试玩默认从街屋前起步，暂停后可在「古建筑试听」切换六个场景，按住直跑触发。录像选了其中五个场景。佛塔镜头用近景和侧面视角，街屋镜头用游戏追尾视角，均隐藏界面。两条音轨取自同一组固定路线的游戏模拟，通过浏览器 Web Audio 离线渲染总混音和古建筑声部。只有试听文件做了整体响度匹配。下方初选配画和原素材均保留。

在本目录运行 `python3 -B prepare.py`，按[游戏配方](prepare.py)从初选的分层录音生成 [12 段游戏音效](../../../src/timber-hits.pcm)。20 kHz、16 位小端、单声道，共 321600 字节。回项目根目录运行 `node build.mjs` 和 `node build.mjs --debug` 构建正式版和调试版，运行 `node --test tests/*.test.js` 检查触发和播放。

试听文件各镜头长 2.4 秒，淡入 17 毫秒、淡出 48 毫秒。用 FFmpeg 7.0 的 `loudnorm=I=-24:LRA=18:TP=-3` 做两遍线性匹配，复测后对混音与独奏分别补偿 0.8 和 0.2 dB。用 `ebur128=peak=true` 复测单声道和双声道。

| 成品 | 综合响度 LUFS | 真峰值 dBTP | 单声道 LUFS |
| --- | ---: | ---: | ---: |
| 游戏混音 WAV，48 kHz，24 位 | -24.0 | -6.1 | -28.0 |
| 古建筑独奏 WAV，48 kHz，24 位 | -24.0 | -6.8 | -27.6 |
| 有声实机 MP4，960 × 540，30 fps | -24.1 | -6.4 | -28.2 |

## 初选试听

| 方案 | 分段试听 | 实机配画 | 连续破坏音轨 | 听感 |
| --- | --- | --- | --- | --- |
| 推荐组合 | [WAV](preview/mix.wav) | [MP4](preview/mix.mp4) | [WAV](preview/mix-run.wav) | C 掀瓦，A 剥门墙和正撞，B 整体垮塌 |
| A 梁柱折裂 | [WAV](preview/A.wav) | [MP4](preview/A.mp4) | [WAV](preview/A-run.wav) | 木材受力、折断和散落的声音靠前，适合近距离撞穿 |
| B 重檐垮塌 | [WAV](preview/B.wav) | [MP4](preview/B.mp4) | [WAV](preview/B-run.wav) | 木棚倒塌声托住梁柱撞击，尾声最厚，适合塔楼群 |
| C 飞瓦连落 | [WAV](preview/C.wav) | [MP4](preview/C.mp4) | [WAV](preview/C-run.wav) | 陶瓦短促碰撞，木板碎裂后仍能听到几片碎瓦弹落 |

### 两种试听顺序

分段版每项占 1.65 秒，起音依次在 0.14、1.79、3.44、5.09 秒。前三项之后特意留白，方便区分音色。

1. 掀檐飞瓦。1 马赫起，临街的坡面掀开，瓦片相互碰撞。
2. 门墙剥离。1.6 马赫起，木板拉裂，门墙飞离框架。
3. 正面撞穿。角色直接撞开完整街屋，短促的撞击紧接木料迸裂。
4. 木架垮塌。2.6 至 3.4 马赫之间，朱柱和横梁倾倒，多层塔檐散落。

配画版沿用[原项目的半速无声录像](../../speed/ancient-timber.mp4)，保留全部 360 帧，恢复到 60 帧每秒。前 1.5 秒两次撞穿街屋，1.5–4 秒沿街先掀瓦再剥门墙，随后梁柱解体，最后 2 秒穿过夜间塔楼群。声音按画面手工编排，密集处只取前景与少量远景，未叠加脚步、风声和音爆。正撞和气浪属于两种触发方式，见[木结构破坏](../../../src/timber.js)和[气浪判定](../../../src/pressure.js)。

### 制作与复测

在本目录运行 `python3 -B render.py`，使用 Python 3.12.16 和 FFmpeg 7.0。脚本读取[素材清单](sources.json)，核对 SHA-256 和许可标记，按[分层配方](render.py)选段、变速、滤波、淡入淡出和定位，用浮点 WAV 混合。每份成品分别以 `loudnorm=I=-24:LRA=16:TP=-3` 两遍线性匹配响度，保留各阶段轻重。WAV 为 48 kHz、24 位双声道，MP4 为 1024 × 576、H.264、AAC 224 kb/s。脚本复核时长、帧数、动作窗口和分段间的静音。

下表由 `ffmpeg -i 文件 -af ebur128=peak=true -f null -` 复测，单声道按左右各半相加。单位依次为综合响度 LUFS、真峰值 dBTP、单声道响度 LUFS。

| 方案 | 分段 WAV | 连续 WAV | MP4 解码后 |
| --- | --- | --- | --- |
| A | -24.0 / -7.1 / -27.1 | -24.1 / -8.2 / -27.3 | -24.2 / -8.4 / -27.4 |
| B | -24.0 / -7.4 / -27.1 | -23.8 / -8.5 / -27.0 | -23.8 / -8.5 / -27.0 |
| C | -23.8 / -8.0 / -26.9 | -23.7 / -7.9 / -27.0 | -23.8 / -7.9 / -27.1 |
| 组合 | -24.0 / -8.7 / -27.1 | -24.0 / -9.4 / -27.2 | -24.1 / -9.6 / -27.3 |

## 录音来源

保留了 28 条 [Freesound 高质量 MP3 预览](source/)，下列 16 条用于制作。授权均标记为 CC0。下载量与评分取自检索时的页面。主瓦声选用 Brsjak 用 Sony PCM-D100 录制的屋顶陶瓦，Nox_Sound 的瓷砖声只在 C 版短暂点缀。塔楼用倒棚实录和木构件坍落录音，避开有工程机械背景声的拆房素材。

| 素材 | 作者 | 下载与评分 | 方案 |
| --- | --- | --- | --- |
| [Clatter wood_11.wav](https://freesound.org/people/deleted_user_2104797/sounds/349273/) | deleted_user_2104797 | ↓901 ★5.0(23) | A、B |
| [Breaking Pieces of Wood Sound Effect Free High Quality Sound FX](https://freesound.org/people/deleted_user_7146007/sounds/383347/) | deleted_user_7146007 | ↓2904 ★5.0(40) | C |
| [Wood panel board cracking snapping long](https://freesound.org/people/LampEight/sounds/400645/) | LampEight | ↓446 ★4.9(10) | A、B、C |
| [Wood-break-stress.wav](https://freesound.org/people/audioninja001/sounds/467014/) | audioninja001 | ↓2069 ★4.9(39) | A、B |
| [R29-04-Crashing Collapse of Wood Building.wav](https://freesound.org/people/craigsmith/sounds/487142/) | craigsmith | ↓1269 ★4.4(18) | B |
| [Wood Creak Single V3](https://freesound.org/people/Rudmer_Rotteveel/sounds/502511/) | Rudmer_Rotteveel | ↓3484 ★4.9(58) | A、B、C |
| [Foley_Impact_Smash_Tiles_Stereo.wav](https://freesound.org/people/Nox_Sound/sounds/554367/) | Nox_Sound | ↓5147 ★4.6(55) | C |
| [Wooden Planks Dropping on Concrete, Breaking Wood](https://freesound.org/people/TheLittleCrow/sounds/589866/) | TheLittleCrow | ↓956 ★4.9(25) | A、C |
| [Planks Dropped.wav](https://freesound.org/people/EugeneEverett/sounds/596484/) | EugeneEverett | ↓470 ★5.0(6) | B |
| [Ceramic_Break.wav](https://freesound.org/people/Brsjak/sounds/623130/) | Brsjak | ↓780 ★4.8(16) | A、B、C |
| [shed_falling_over.wav](https://freesound.org/people/Bibbly10/sounds/652709/) | Bibbly10 | ↓482 ★5.0(11) | A、B |
| [Wooden Impacts.aiff](https://freesound.org/people/obbus/sounds/676730/) | obbus | ↓265 ★4.6(8) | A、B、C |
| [Wooden Door breaks](https://freesound.org/people/Saladsounds/sounds/723974/) | Saladsounds | ↓1858 ★4.9(31) | B |
| [Debris - Jar & clay tiles](https://freesound.org/people/Vrymaa/sounds/734610/) | Vrymaa | ↓193 ★5.0(7) | A、B、C |
| [crate_break4](https://freesound.org/people/K-Forces/sounds/856631/) | K-Forces | ↓88 ★- | A、B、C |
| [WOODBrk_Layered Cracking Thin Plywood Board Splinters x 7](https://freesound.org/people/harrisonlace/sounds/873248/) | harrisonlace | ↓281 ★4.6(7) | A、C |
