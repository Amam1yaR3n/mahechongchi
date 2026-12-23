# 《马赫冲驰》冰河时代 · 猛犸象环境叫声
## 第二轮 · 近处日常活动与远景长鸣

[15 秒风声场景](preview/C-D-scene.wav) 从 0.65 秒开始播放远处的 C，6.69 秒左侧响起 D 的常规叫声，11.58 秒右侧响起短哼。背景沿用[项目风声](../sea/power/sources/wind.wav)，没有脚步与撞击。这是离线试听，未接入游戏，演示间隔不代表游戏触发频率。

| 试听 | 用途 | 秒 | 声道 | LUFS-I | dBTP |
|---|---|---:|---|---:|---:|
| [D1 · 日常低鸣](preview/D-near.wav) | 缓行、抬头 | 2.57 | 单 | −23.0 | −10.5 |
| [D2 · 短哼](preview/D-short.wav) | 低头、短暂停步 | 1.77 | 单 | −23.0 | −8.9 |
| [C · 远景长鸣](preview/C-far.wav) | 画面外的象群 | 7.65 | 双 | −23.0 | −13.9 |
| [场景](preview/C-D-scene.wav) | 比较远近与风声的平衡 | 15.00 | 双 | −23.0 | −8.0 |

D1、D2 均来自首轮 [D](preview/D.wav)（Casper）。两段保留低沉起音，交叉淡化衔接原尾音，分别降调约 1.8 和 2.5 个半音，收住高频和局部峰值。D2 去掉大部分持续号声。两段保留单声道，方便按动物位置设置声像。

C 来自首轮 [C](preview/C.wav)。原作 [Mammoth Noising / Roaring / Yelling](https://freesound.org/people/TheVeoMammoth11/sounds/492658/) 由 TheVeoMammoth11 发布于 Freesound，采用 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。截取前 5.82 秒，保留原音高，渐入 0.78 秒，削减高频，加入立体声卷积混响和衰减尾声，并调整响度。使用 C 或场景版时保留上述署名、来源、许可及修改说明。

单独试听与首轮统一响度。场景中 C、D1、D2 分别衰减 9、3、5 dB 后再统一调整整段响度。双声道取左右均值折为单声道后，C 为 −26.4 LUFS、−15.4 dBTP，场景为 −26.2 LUFS、−9.7 dBTP。所有文件均为 48 kHz、24 位 WAV。已检查时长、频谱、电平和单声道合并，未做听感复核。

从本目录运行[调整脚本](tune.py)，只重制这四份试听。

```sh
export PATH="/Users/huxiaoyu/.codex/skill-envs/sound-full-py312/bin:$PATH"
python -B tune.py
```

## 首轮候选存档

2026-12-15 初选。可先试 A，在象群缓行时偶尔响一次。B 适合从近处经过。C 和 D 的长鸣用于提示画外还有象群。四段均为独立试听，未接入游戏。

| 候选 | 来源和许可 | 下载量、评分（人数） | 原片区间（秒） | 时长（秒） | LUFS-I | dBTP |
|---|---|---|---|---:|---:|---:|
| [A · 象群低鸣](preview/A.wav) | [ikbenraar · Elephant sound](https://freesound.org/people/ikbenraar/sounds/819668/) · [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | 816，4.8（23） | 1.30–5.95 | 4.65 | −23.0 | −7.2 |
| [B · 近处喉鸣](preview/B.wav) | [roubignolle · Elephant-Grognement.aif](https://freesound.org/people/roubignolle/sounds/35142/) · G de Courtivron 录制 · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 5,566，4.3（92） | 2.89–7.65 | 4.76 | −23.0 | −5.7 |
| [C · 猛犸长鸣](preview/C.wav) | [TheVeoMammoth11 · Mammoth Noising / Roaring / Yelling](https://freesound.org/people/TheVeoMammoth11/sounds/492658/) · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | 786，4.6（12） | 0–5.82 | 5.82 | −23.0 | −13.6 |
| [D · 沙哑号声](preview/D.wav) | [Casper · Mammoth Hoarse Trumpet](https://www.casper.tw/sound-effects/elephant/) · [站点许可](https://www.casper.tw/sound-effects/license/) | 未提供 | 0–3.73 | 3.73 | −23.0 | −8.5 |

A 取自动物园实录，避开开头的尖声和末尾的另一声，主要能量集中在 130–145 Hz。B 取自坦桑尼亚野外录音，选了从弱到强、再慢慢收尾的一声。C 是作者标注为猛犸象的声音设计，取开头第一声。D 由 Casper 使用 Stable Audio 生成，文件标识为 edc5e17f。A、D 用于游戏无需署名。B、C 使用时保留表内作者、来源、许可链接并说明改动。

[下载素材](source/) 包含 9 份 Freesound 高质量 MP3 预览和 4 份 Casper MP3。[全部来源和测量](sources.json) 中的下载数和评分取自检索时。筛选依据为作者说明、频谱与电平变化，未做听感复核。

在本目录重制试听。仅截取、合为单声道、淡入淡出、匹配响度和转换格式。保留原速、原调，未加混响。脚本用 FFmpeg 两遍线性 loudnorm 和小幅增益校正，输出 48 kHz、24 位 WAV，再对每份 WAV 测量响度和真峰值。

```sh
export PATH="/Users/huxiaoyu/.codex/skill-envs/sound-full-py312/bin:$PATH"
python -B render.py
```
