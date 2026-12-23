# 楼体撞穿试听 · 第二轮

[游戏实际混音 · B 加原破窗声](preview/city-tower-B-game.wav) 已接入。第 0.70 秒单撞，2.30、2.72、3.15 秒连撞。整段 4.5 秒，−25.9 LUFS，真峰值 −8.1 dBTP。试听文件首尾淡入淡出，使用双遍 loudnorm 调整整体响度。

墙体使用 [B 的三段破拆声](pcm/B.pcm)。保留[原有两段玻璃录音](../cues.json)，混音增益由 −14 dB 调至 −15.5 dB。两段玻璃的起音分别晚约 38 和 53 毫秒。撞停声保持原样。

## 选音时的对比存档

以下对比只替换墙体撞穿的三个变体，玻璃层仍为调整前的音量。所有候选保留原始下载的 MP3 预览、[切点、增益和响度记录](cues.json)以及供游戏读取的 24 kHz 单声道 PCM。

[墙体对比](preview/body-old-ABC.wav) 在第 0.2、1.6、3.0、4.4 秒依次播放旧版、A、B、C 的第一个变体。没有叠加独立的玻璃层。旧版本身的墙体录音里也有少量玻璃碎裂声。

[城市单撞对比](preview/city-old-ABC.wav) 采用相同顺序。下面的完整场景使用游戏的碰撞判定与 Web Audio 混音，固定楼距、步速和随机种子。第 0.70 秒撞穿单栋楼，2.30、2.72、3.15 秒连穿三栋楼。省去提示音。四段使用相同的试听增益，单声道 48 kHz WAV。

| 版本 | 撞击与尾声 | 首次撞击前 100 毫秒的 35–120 Hz 电平 | 场景响度 | 真峰值 |
|---|---|---:|---:|---:|
| [旧版](preview/old.wav) | 混凝土与碎渣 | −30.9 dBFS | −25.6 LUFS | −6.3 dBTP |
| [A](preview/A.wav) | 混凝土近距离碎裂，接石块弹跳 | −23.6 dBFS | −25.9 LUFS | −4.5 dBTP |
| [B](preview/B.wav) | 挖掘机撞击混凝土，接石屑与施工碎料 | −20.6 dBFS | −25.8 LUFS | −7.3 dBTP |
| [C](preview/C.wav) | 重物砸击混凝土，叠加较长的坠落碎料 | −20.9 dBFS | −26.1 LUFS | −4.8 dBTP |

低频电平取每版第一段墙体样本开头 100 毫秒，依次用 35 Hz 高通与 120 Hz 低通后计算均方根。它反映这一瞬间的低频能量。最终听感还取决于设备。

## 录音来源

所有新录音均标为 CC0。A 与 C 使用 magnuswaker 的 [Concrete SMASH](https://freesound.org/people/magnuswaker/sounds/522098/) 和 [Concrete SMASH 2](https://freesound.org/people/magnuswaker/sounds/522099/)。B 使用 peridactyloptrix 的[挖掘机破拆混凝土](https://freesound.org/people/peridactyloptrix/sounds/222884/)。C 使用 AugustSandberg 的[重物砸击混凝土](https://freesound.org/people/AugustSandberg/sounds/270300/)，只取 149 毫秒并低通。三版用 Nox_Sound 的[石块撞击](https://freesound.org/people/Nox_Sound/sounds/567701/)，B 和 C 还用 xkeril 的[施工碎料落地](https://freesound.org/people/xkeril/sounds/703248/)。
