# 《马赫冲驰》恐龙通用叫声试听

## 已接入 C · 长颈龙低鸣

[原候选 C](preview/C.wav) 和[游戏版 C](preview/C-game.wav) 均为 −23.0 LUFS-I，保留原调。游戏版取自 Casper 的 [Sauropod Bellow](https://www.casper.tw/sound-effects/dinosaur/#sauropod-trumpet-bellow)，使用原下载文件 5393659c。起音渐入 150 毫秒，尾声从 2.53 秒开始淡出。抑制超低频和 84 Hz 附近的隆起，混入同一声音的少量泛音，保留低鸣的下行音型。游戏内使用一条 24 kHz、16 位单声道 [PCM](../../../src/dinosaur.pcm)，长 2.96 秒，真峰值 −11.4 dBTP。

[播放器](../../../src/dinosaur-sound.js)只在恐龙时代首次起跑后工作。约 0.65 秒后从 82 个场景单位内挑选个体，优先选择近处、前方且上次没有发声的动物。跳过正在被抛飞、受气浪影响的个体和潜水的长颈海龙。两次起音至少间隔 7 秒，通常为 7 到 11 秒，没有合适个体时等待。所有个体共用一个缓冲区，播放速率为 1。按玩家方向移动声像，按距离、跑速和突破前的收声调整音量。静音、重开和离开时代会清除当前叫声。

### 游戏混音试听

从恐龙时代起点直跑 15 秒，按每秒 60 帧模拟，用 Chrome OfflineAudioContext 运行游戏的 Web Audio 节点。两段都有实际的脚步、风声和沿途其他音效，首尾做短淡化，整体匹配到 −26 LUFS-I。下表时间仅对应这两次试听。均为 48 kHz、24 位 WAV。

| 试听 | 起音时间（秒） | 原混音 LUFS-I | 试听 dBTP | 单声道合并 LUFS-I |
|---|---|---:|---:|---:|
| [普通进度](preview/C-run.wav) | 0.65，11.47 | −29.3 | −5.2 | −29.3 |
| [24 倍进度](preview/C-fast.wav) | 0.65，9.47 | −23.4 | −6.8 | −29.4 |

在本目录执行下列命令可重制游戏 PCM 和单声试听。常规游戏构建直接读取 PCM。已检查频谱、响度、真峰值、声像与播放时序，未人工听审。

```sh
export PATH="/Users/huxiaoyu/.codex/skill-envs/sound-full-py312/bin:$PATH"
python -B prepare.py
for f in preview/C-{game,run,fast}.wav; do
  ffmpeg -hide_banner -nostats -i "$f" -af ebur128=peak=true -f null - 2>&1 | tail -15
done
```

## 首轮候选存档

每个群体试听只用该方案的一个片段，不按体型或种类变调。

| 方案 | 用途 | 单声时长 | 单声 dBTP | 13 秒场景 | 场景 dBTP |
|---|---|---:|---:|---|---:|
| [A · 山谷呼唤](preview/A.wav) | 主要能量在 180–190 Hz，适合先试日常呼唤 | 3.28 秒 | −10.9 | [A 群体](preview/A-herd.wav) | −9.1 |
| [B · 腕龙短鸣](preview/B.wav) | 起音渐强，随后减弱，适合路过时听到 | 2.57 秒 | −5.2 | [B 群体](preview/B-herd.wav) | −4.0 |
| [C · 长颈龙低鸣](preview/C.wav) | 由约 200 Hz 落至 100 Hz 以下，强调体量 | 3.00 秒 | −10.9 | [C 群体](preview/C-herd.wav) | −9.5 |
| [D · 食草兽号声](preview/D.wav) | 约 670–890 Hz 较突出，适合需要更醒目叫声的场景 | 3.41 秒 | −11.2 | [D 群体](preview/D-herd.wav) | −9.7 |

每段群体试听以[项目风声](../sea/power/sources/wind.wav)铺底。0.50 秒左远处、4.75 秒近处略偏右、9.00 秒右远处，三次分别降低 7、2、9 dB。只调整音量和声像，间隔仅用于比较重复感。单声与场景均实测 −23.0 LUFS-I，场景取左右均值折为单声道后均为 −26.1 LUFS-I。筛选依据为创作者说明、频谱和电平，未做听感复核。

## 素材来源

- [A · Dinosaur Valley Calls v2](https://www.casper.tw/sound-effects/dinosaur/#dino-herd-valley-calls--v2) 和 [C · Sauropod Bellow](https://www.casper.tw/sound-effects/dinosaur/#sauropod-trumpet-bellow) 来自 Casper，使用 Stable Audio 生成。[站点许可](https://www.casper.tw/sound-effects/license/)允许用于游戏，无需署名。
- [B · brachiosaurus breying](https://freesound.org/people/Nerdwizard78/sounds/643924/) 来自 Nerdwizard78，CC0，检索时 208 次下载，4.7 分（6 人）。
- [D · grazer_call.wav](https://freesound.org/people/slugzilla/sounds/157818/) 来自 slugzilla，CC0，检索时 1,630 次下载，4.7 分（20 人）。作者用金属椅摩擦水泥地拟音，取开头第一声。
- [16 份下载素材](source/) 和[来源、许可与测量记录](sources.json) 单独留存。Freesound 采用平台的高质量 MP3 预览。未入选的素材中有需要署名的条目。

## 重制试听

在本目录运行[脚本](render.py)。保留原速和音高，截取单声，首尾短淡化。FFmpeg 使用浮点中间文件、两遍线性 loudnorm 和小幅增益校正，导出 48 kHz、24 位 WAV，再复测响度、峰值和时长。

```sh
export PATH="/Users/huxiaoyu/.codex/skill-envs/sound-full-py312/bin:$PATH"
python -B render.py
```
