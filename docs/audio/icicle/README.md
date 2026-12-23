# 冰柱 · 悬挂、折断与落地

[独立交互](preview/solo.wav) 和 [跑动混音](preview/run.wav) 采用同一个[场景脚本](scene.js)，分别在冰封海面和内陆雪地复现动作。跑动版加入原有的脚步、风声和再起跑冲击。脚本保留实际碰撞、碎片旋转、地形采样与混音器，隔离周围的无关障碍。仅演示冰墙连带脱落时放回支撑冰墙。

| 时间（秒） | 动作与听点 |
| --- | --- |
| 0.30 / 1.05 / 1.80 | 依次撞停在短柱、长柱和冰檐。撞停有敲击和短共鸣，没有碎裂尾音。 |
| 2.55 / 3.65 / 4.75 | 在冰面上撞断细短柱、长柱，最后直接撞断冰檐。冰屑在硬地上弹散。 |
| 6.30 / 7.40 / 8.50 | 在雪地上以相同节奏重复三次。雪压实的声音靠前，碎冰尾音更短。 |
| 10.20 | 横向穿过九根冰柱，七根短柱和两根长柱共用一组连续破坏声。 |
| 11.10 / 12.60 | 1.1 马赫吹落两根长柱，1.65 马赫让另一整排脱落。 |
| 14.40 | 从背面撞破冰墙，随之脱落的冰檐带一层较轻的撕裂声。 |
| 16.70 / 18.90 | 110 马赫再起跑，分别演示气浪边缘只够到低垂尖端、气浪继续扩散掀下整排。 |

## 制作与调音

[素材清单](sources.json)记录了 11 份 CC0 录音的作者、来源页、下载地址、文件位置和 SHA-256。新下载的五份录音原样留在 [source](source/)，已有冰川、积雪和撞击素材从原位置读取。使用 sound 技能里的素材检索、程序音频和混音工具，逐段切取录音、试听，按下列动作分层。

- 撞停取 [cribbler 的冰柱敲击](https://freesound.org/people/cribbler/sounds/368620/) 和 [AugustSandberg 的悬冰录音](https://freesound.org/people/AugustSandberg/sounds/677717/)，叠加迅速衰减的非整数倍频。短柱共鸣衰减时间从 46 ms 缩到 29 ms，降低提示音感。
- 折断采用 [GodofPH 的干脆断响](https://freesound.org/people/GodofPH/sounds/114253/) 和 [冰层裂纹](https://freesound.org/people/timbreknight/sounds/342546/)。正撞先出实击，气浪先出短促风压，随后才听到根部崩断。长柱气浪的共鸣比初版降低 7 dB。
- 冰面碎裂采用 [RMSound 的冰柱落地录音](https://freesound.org/people/RMSound/sounds/264420/)，细柱散落层比初版提高 3 dB。雪地用 [积雪撞击](https://freesound.org/people/Julien_Matthey/sounds/167080/) 加冰粒擦动。冰檐保留低频重量，削弱雪地重落的低频峰值。

[制作脚本](prepare.py)在 48 kHz 下分层并检查采样，以 20 kHz 单声道 16 位 PCM 写入[游戏音库](../../../src/icicle.pcm)。18 组共 47 条变体，包含三种撞停、三种正撞、三种气浪、支撑断裂、逐根脱落、冰檐脱离和六种材质落地。每组轮换 2 至 3 条。重新生成后哈希一致。

## 接入与连续触发

- [正撞](../../../src/movement.js)按实际碰到的部位选择声音，单根 110 km/h，冰檐 440 km/h。撞停同一排间隔 540 ms，不同物体间隔 110 ms。穿过空隙无声。
- [气浪与断裂](../../../src/icicle.js)沿用真实脱离延迟。整排解体时沿冲击方向依次裂开，冰檐延迟 190 ms。逐根撞到最后一根时冰檐立即脱离。[冰墙削顶](../../../src/glacier.js)只触发一次连带脱离。[再起跑](../../../src/launch-wave.js)按波前实际到达的部件和玩家当时位置定位。
- [落地](../../../src/pressure.js)按旋转后最先触地的顶点选择冰面或积雪。原先宽度不足 0.75 的细柱也有落地声，只有地面裂纹特效仍受宽度限制。90 米内同帧取最强，间隔 115 ms，两路交替，各自恢复 420 ms。初版整排脱落时两路均被冰柱占用，冰檐落地被吞。现将整排的柱体合为一次落地，真正播出才消耗名额，给冰檐保留第二次落地机会。单根折断仍独立处理。
- [混音器](../../../src/effects.js)正撞主声间隔 120 ms，气浪 200 ms，沿排开裂 140 ms。连续单根破坏共用计数，冰檐单独计数。210 ms 内达到 3、5、8 次，分别在 60、112、166 ms 追加声部，沿用全局九路。整排的逐根松脱、冰檐脱离和落地不重复计数。

## 复核

两版均由 Chrome OfflineAudioContext 调用游戏代码渲染，长 22 秒，48 kHz、24 位立体声。响度匹配只用于试听。重新读取成品测量，无削波。

| 版本 | 游戏原混音 | 原混音真峰值 | 试听响度 | 试听真峰值 |
| --- | ---: | ---: | ---: | ---: |
| 独立交互 | −27.44 LUFS | −8.21 dBTP | −24.9 LUFS | −5.8 dBTP |
| 跑动混音 | −25.48 LUFS | −4.49 dBTP | −24.9 LUFS | −4.0 dBTP |

[专项测试](../../../tests/icicle-sound.test.js)覆盖细柱落地、两类地面、减弱动态效果、支撑破坏、空隙、声像、再起跑、连续触发与静音清理。

```sh
~/.codex/skill-envs/sound-full-py312/bin/python docs/audio/icicle/prepare.py
node scripts/preview-interaction.mjs docs/audio/icicle solo
node scripts/preview-interaction.mjs docs/audio/icicle run
node --test tests/icicle*.test.js tests/contacts.test.js
ffmpeg -i docs/audio/icicle/preview/run.wav -af ebur128=peak=true -f null -
```
