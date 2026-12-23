# 马赫冲驰 · 冰河时代雪墙试听

## 已接入 A · 贴地粉雪

[有声实机预览](preview/A-game.mp4) · [游戏混音](preview/A-game.wav) · [单听雪墙](preview/A-powder.wav)

在浏览器里用同一组操作记录游戏画面，并用 OfflineAudioContext 分别导出总混音和雪墙声部。约 0.75 秒突破音障，1.8 至 2.7 秒转向，4.4 秒松手，5.6 秒重新起跑，8 秒切到高速雪原。单听版为方便辨认细节提升了约 2.8 dB，实际音量比例以游戏混音为准。

保留 A 的近录滑雪、掠过声和冬风，收轻左侧突出的刮擦声，去掉初选样片预设的转向和停顿。左右两侧各自循环，长度为 6.90 和 7.45 秒，接缝交叉淡化 640 毫秒。[播放逻辑](../../../src/snow-sound.js)按两侧实际浪高分别调节音量，播放速度随跑速在 0.94 至 1.06 倍间平滑变化。浪头升高时适当降低通用风声，停步后随旧浪回落。

在项目根目录运行 `python3 scripts/prepare-snow-wall.py` 可从保留的试听源重建 `src/snow-wall.pcm`。文件按左、右顺序拼接两段 20 kHz 单声道 16 位小端 PCM。两段综合响度分别为 −21.9 和 −22.4 LUFS，真峰值为 −5.2 和 −7.5 dBTP。

两份 12 秒试听采用两遍线性响度调整，输出 48 kHz 双声道 24 位 WAV。用 FFmpeg 的 `ebur128=peak=true` 复测，单声道以左右声道各 50% 下混。

| 试听 | 综合响度 LUFS-I | 真峰值 dBTP | 单声道下混 LUFS-I |
| --- | ---: | ---: | ---: |
| 游戏混音 WAV | -21.9 | -6.1 | -26.0 |
| 单听雪墙 WAV | -22.4 | -7.5 | -27.2 |
| 有声实机 MP4 | -22.1 | -6.0 | — |

## 初选试听

三版都对齐[项目雪浪录像](../../terrain/snow-wave.mp4)，仅提供雪墙声部。画面直接复用原视频流。为便于听清转向和雪浪回落，没有叠加脚步、音爆、冰川破裂声或再起跑音效。音量和左右声道变化按画面手工标记。

| 版本 | 声音 | 配画 | 主要区别 |
| --- | --- | --- | --- |
| A 贴地粉雪 | [WAV](preview/A.wav) | [MP4](preview/A.mp4) | 滑雪近录与少量冬风，细雪掠过的沙沙声最清晰 |
| B 双侧雪浪 | [WAV](preview/B.wav) | [MP4](preview/B.mp4) | 雪橇推雪托住底部，左右滑雪掠过声表现浪尖，低频雪塌声补厚度 |
| C 雪崩推涌 | [WAV](preview/C.wav) | [MP4](preview/C.mp4) | 放慢雪塌声并保留更多中低频，着重表现极速段的重量 |

## 对齐与检验

约 0.2 秒突破音障，2 至 3 秒左右两侧轮流加强。约 4.1 秒松手，4.6 秒收净，5.58 秒再起跑，8 秒切到高速雪原。末尾淡出为剪辑处理。游戏的雪浪在贴地达到 1 马赫后卷起，腾空或进入冰面时停止产生新雪浪，旧浪寿命 0.53 秒。见 [SnowWave](../../../src/snow-wave.js)。

使用 Python 3 与 FFmpeg 7，在本目录运行 `python3 render.py`。按各层分段变速及调声像，近录滑雪层削减 5.9 kHz 附近的刮擦声。采用浮点混音及两遍线性响度匹配，输出 48 kHz 双声道 24 位 WAV。脚本验证时长、滑行段、松手静音与回落，并以 ebur128 复测解码结果。

| 版本 | WAV 综合响度 LUFS-I | 真峰值 dBTP | 单声道下混 LUFS-I | MP4 综合响度 LUFS-I | MP4 真峰值 dBTP |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | -22.2 | -6.0 | -26.1 | -22.4 | -6.2 |
| B | -22.2 | -6.1 | -26.0 | -22.3 | -6.2 |
| C | -22.3 | -7.9 | -25.8 | -22.3 | -7.8 |

## 声源

在 Freesound 取得 12 段标注 CC0 的 HQ MP3 试听源，原样保存在 source 文件夹。[检索与测量记录](sources.json)含作者、下载地址、校验值及各版使用情况。以下 6 段用于混音，下载量与评分为检索时记录。

| 素材 | 下载量 | 评分（票数） | 使用版本 |
| --- | ---: | ---: | --- |
| [kyles · Swirling winter wind](https://freesound.org/people/kyles/sounds/454213/) | 4355 | 4.6（60） | A、C |
| [cribbler · Ski passby](https://freesound.org/people/cribbler/sounds/592379/) | 2947 | 4.7（30） | A、B、C |
| [Lydmakeren · Alpine ski POV](https://freesound.org/people/Lydmakeren/sounds/567839/) | 1483 | 4.8（26） | A、B |
| [kyles · Sled inuit drag across snow](https://freesound.org/people/kyles/sounds/450847/) | 1078 | 4.8（13） | B、C |
| [Vrymaa · Snow — Collapse and fall](https://freesound.org/people/Vrymaa/sounds/775014/) | 679 | 4.6（13） | B、C |
| [Walking.With.Microphones · Alpine skis](https://freesound.org/people/Walking.With.Microphones/sounds/676926/) | 268 | 4.8（5） | B、C |
