# 千年巨榕

[正面撞倒](preview/banyan-direct.wav)与[气浪掀翻](preview/banyan-wave.wav)均从 0.35 秒开始拔根。正撞的力度随速度变化。气浪按巨榕原位置确定左右方向和距离，落地时再按角色当前朝向和实际落点计算。巨榕拔根与砸地各自参与连续破坏混音，不占普通折树的主声。飞离活动区域后，已结束的落地声不会在玩家折返时补播。

## 素材

三段均为 Freesound 的 [CC0](https://creativecommons.org/publicdomain/zero/1.0/) 素材。下载次数取自检索时的记录。游戏用录音分别截取和叠加，没有使用整段倒树录音作为固定时长的动画配音。

| 录音 | 作者 | 下载次数 | 用途 |
|---|---|---:|---|
| [Big Tree Fall in Forest](https://freesound.org/people/Kinoton/sounds/494071/) | Kinoton | 13,896 | 根部连续撕裂、树干受力、落地低响 |
| [timber tree falling 1](https://freesound.org/people/matt_beer/sounds/515313/) | matt_beer | 6,588 | 粗枝折断与树冠扫落 |
| [timber tree falling 2](https://freesound.org/people/matt_beer/sounds/515312/) | matt_beer | 2,581 | 第二种折断起音与落地后的枝叶声 |

[原始下载文件](source/)另收录了两段未采用的 CC0 候选，分别是 ecfike 的 [A Tree Falling Down](https://freesound.org/people/ecfike/sounds/139952/) 和 SoundCollectah 的 [wood breaking](https://freesound.org/people/SoundCollectah/sounds/109359/)。前者的开场杂音和后者的近距离短脆声不适合这次的巨榕。

## 制作与复测

在项目根目录执行 `node scripts/prepare-banyan-hits.mjs`，需要 FFmpeg。脚本读取保留的源文件，经剪辑、变速、滤波和混合生成 `src/banyan-hits.pcm`。按顺序存储两段 1.22 秒的拔根声、两段 1.12 秒的落地声。单声道 24 kHz、16 位小端，共 224,640 字节。

两段试听用 Chrome OfflineAudioContext 以每秒 60 帧运行古代场景中位于 (0, −480) 的巨榕。正撞采用进度 70 秒，气浪采用进度 145 秒，初始时巨榕在角色右前方。保留风声和巨榕声，过滤沿途其他物体。角色继续直跑，游戏按实际飞行时长触发落地。

| 试听 | 拔根 | 落地 | 游戏原电平 | 试听响度 | 试听真峰值 |
|---|---:|---:|---:|---:|---:|
| 正撞 | 0.352 秒 | 1.685 秒 | −23.5 LUFS | −25.0 LUFS | −4.5 dBTP |
| 气浪 | 0.352 秒 | 2.085 秒 | −27.7 LUFS | −25.0 LUFS | −4.0 dBTP |

试听从双声道浮点 WAV 经 FFmpeg 两遍线性响度匹配后导出，均为 4 秒、48 kHz、24 位立体声。试听响度调整只用于对比。可用 `ffmpeg -i docs/audio/banyan/preview/banyan-direct.wav -af ebur128=peak=true -f null -` 复测。
