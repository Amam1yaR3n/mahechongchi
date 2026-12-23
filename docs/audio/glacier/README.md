# 马赫冲驰 · 冰川破裂试听

## 已接入 A · 清脆碎裂

[游戏版三阶段试听](preview/A-game.wav) · [正撞和高速连破混音](preview/A-run.wav) · [原始 A](preview/A.wav)

2026-12-15 · 冰川正撞与气浪均使用 A 的五份原始录音。每个阶段保留 A 的第一组切点，再从同一批录音各剪两组，共九段。开裂 280 毫秒、削顶 440 毫秒、崩解 620 毫秒。压低 4.15 kHz 附近 1.8 dB，略加强削顶和崩解的低中频，缩短尾音。按前 150 毫秒的均方根电平比较，同阶段各变体相差小于 1 dB。

气浪保留距离和左右方位，三个阶段共用一条主声和一条较轻的后续声。主声最短间隔 200 毫秒，后续声之间至少相隔 100 毫秒。正撞独立播放稍低的完整崩解。普通石块、脚下冰面和冰块二次落地不受这次修改影响。

| 文件 | 试听内容 | LUFS-I | dBTP |
|---|---|---:|---:|
| [A-game](preview/A-game.wav) | 与原 A 同节奏，用游戏实际播放器触发，单声道 | −26.7 | −7.9 |
| [A-run](preview/A-run.wav) | 含风声、脚步和沿途其他声响。前段近身正撞，约 3.6 秒切到高速掠过，双声道 | −23.7 | −7.6 |

混音从冰河时代起点开始，24 倍成长、每秒 60 帧、16∶9，记录游戏移动、步态与气浪事件，用 Chrome OfflineAudioContext 离线回放。取 4.60–8.22 秒和 13.82–17.95 秒两段，交叉淡化 100 毫秒。混音合并为单声道后为 −26.8 LUFS、−8.0 dBTP。完整 25 秒路线有 4 次冰川正撞，调整播放间隔后冰川音源启动总数由 209 降至 177 次，完整混音原电平 −21.1 LUFS、−4.7 dBTP。试听响度调整只作用于导出的 WAV。

运行以下命令可从项目根目录重制 [游戏音频包](../../../src/ice-hits.pcm)。常规构建直接读取该文件，无需 FFmpeg。

```sh
export PATH="/Users/huxiaoyu/.codex/skill-envs/sound-full-py312/bin:$PATH"
python -B docs/audio/glacier/prepare.py
node --test tests/*.test.js
node build.mjs
```

## 首轮选音存档

[旧版碎石对照](preview/current.wav)　[方案 A](preview/A.wav)　[方案 B](preview/B.wav)　[方案 C](preview/C.wav)

时间点全部相同。0.20 秒冰壁开裂，1.15 秒顶部断开，2.40 秒冰体崩解。4.30、4.46、4.71 秒按相同顺序连播，压短前两声的尾巴，模拟高速掠过同一冰壁。试听省去风声与其他环境音。

| 版本 | 用途和差别 | LUFS-I | dBTP |
|---|---|---:|---:|
| 旧版 | 从游戏岩石库取三个变体，按旧版气浪三阶段的音高和力度播放 | −26.7 | −3.4 |
| A · 清脆碎裂 | 近距离干裂，尖细冰粒更突出，适合密集小冰峰 | −26.7 | −7.4 |
| B · 厚冰断层 | 先短裂，继而厚冰断开，最后叠入低沉冰川声和碎冰 | −26.5 | −5.5 |
| C · 冰崖崩落 | 冰岛碎冰与阿拉斯加冰川声保留较长尾音，适合孤立大冰崖或正撞主声 | −26.5 | −7.0 |

这些是按动作节奏编排的离线试听。对照使用 [原版气浪参数](render.py)，不模拟游戏的随机抽取、距离与声像、同类事件合并或音效抢占。连播时固定轻微变调。只比较冰川首次破坏的三个阶段，尚未添加断块落地声。

## 录音来源

所有入选片段来自 Freesound，素材页标注 CC0。保留的是平台提供的高质量 MP3 预览。下载量和评分为检索时数据。全部 13 份候选和音频信息见 [sources.json](sources.json)，未经编辑的文件在 [source](source/)。

| 素材 | 用于 | 下载量 | 评分与人数 |
|---|---|---:|---|
| [timbreknight · Ice cracking](https://freesound.org/people/timbreknight/sounds/342546/) | A、B 近距离冰裂 | 6,050 | 4.8 / 66 |
| [kyles · Ice grinding cracking freezing](https://freesound.org/people/kyles/sounds/452645/) | A、B 冰层摩擦细节，原作者加工过的声音 | 5,922 | 4.9 / 96 |
| [Nox_Sound · Ice Breaking in Iceland](https://freesound.org/people/Nox_Sound/sounds/625740/) | A、B、C 冰层折断 | 663 | 4.7 / 14 |
| [Euphrosyyn · Destruction Ice](https://freesound.org/people/Euphrosyyn/sounds/380493/) | A、B 冰块撞碎 | 8,040 | 4.8 / 128 |
| [AugustSandberg · Breaking icicles 4](https://freesound.org/people/AugustSandberg/sounds/677718/) | A、C 散落的冰粒 | 536 | 4.8 / 19 |
| [northern87 · Ice cracking](https://freesound.org/people/northern87/sounds/369982/) | B、C 冰裂纹理 | 4,024 | 4.9 / 62 |
| [CCCanary · Glacier Bay, Alaska](https://freesound.org/people/CCCanary/sounds/271008/) | B、C 冰川崩落的低响 | 2,039 | 4.8 / 24 |
| [wwstudioswastaken · Ice Bending](https://freesound.org/people/wwstudioswastaken/sounds/621138/) | C 冰层受力 | 273 | 4.5 / 11 |

## 复测

在本目录运行以下命令可按 [剪辑与混音参数](render.py) 重新生成 4 段试听。中间文件为浮点 WAV。每个动作按游戏单声道 24 kHz 的带宽预听，整段经过两遍线性 loudnorm，最后输出 6.25 秒、48 kHz、24 位单声道 WAV。响度仅用于试听对比。

```sh
export PATH="/Users/huxiaoyu/.codex/skill-envs/sound-full-py312/bin:$PATH"
python -B render.py
for f in preview/*.wav; do
  ffmpeg -hide_banner -nostats -i "$f" -af ebur128=peak=true -f null - 2>&1 | tail -16
done
```
