# 路边煤堆 · 削坡、散煤与铁铲

[独立交互](preview/solo.wav)和[跑动混音](preview/run.wav)使用同一份[演示场景](scene.js)。游戏内的碰撞、气浪和再起跑逻辑触发 Web Audio 混音，跑动版加入工业时代街道脚步、风声和再起跑。最后一段特意把八堆煤移入冲击范围，游戏内的分布、速度门槛与运动参数保持原样。

| 时间（秒） | 动作与听点 |
| --- | --- |
| 0.30 / 1.00 / 1.70 | 低于相应门槛，依次撞停在散煤、铁铲、堆顶。铁铲带有薄钢板的短鸣。 |
| 2.40 / 3.10 / 3.80 | 219 km/h 撞主体煤块、木挡板、金属包角。主体更闷，木板有短促的木纹开裂声。 |
| 4.65 / 6.05 | 55 km/h 分两次踢开左、右散煤。只有右侧带出铁铲，能听到刮擦、落地与回弹。 |
| 7.65 / 9.25 | 110 km/h 掠掉堆顶，220 km/h 撞散剩余主体。先前脱落的铁铲不会再响。 |
| 11.25 | 220 km/h 从另一朝向一步穿过散煤和挡板。较强的撞板声先响，随后还能听到松散煤粒的声音。 |
| 13.20 / 13.95 | 140 km/h 扫掉一侧后被挡板挡住，再以 220 km/h 冲破主体。两次受击的碎片继续沿各自的路线运动。 |
| 16.05 / 17.45 / 19.00 | 1.1、1.32、1.76 马赫气浪依次刮走右侧、削掉堆顶、冲散主体。 |
| 21.20 | 1.76 马赫气浪直接冲散完整煤堆，和上一段的残余主体对比。 |
| 23.40 / 25.55 | 110 马赫再起跑，先命中单堆，再连续冲散八堆。 |

## 取材与复听

从项目留存的 15 份 Freesound CC0 预览原件中剪取片段。[来源清单](sources.json)记录原始路径、作者、原页、下载数与 SHA-256。[制作脚本](prepare.py)先校验原件，再以 48 kHz 分层处理。

- [铁匠铺铲煤](https://freesound.org/people/jokallset/sounds/395876/)中选取刮擦和钢铲磕碰，避开人声。配合[铁铲切入](https://freesound.org/people/jobel0092/sounds/268056/)、[碎石撞金属](https://freesound.org/people/rabbydaw/sounds/504156/)与[金属杆落地](https://freesound.org/people/SpliceSound/sounds/188206/)，区分铲面、铲柄和包角。第二轮把铲面落地的金属笼录音降低 6 dB，缩短共鸣，保留铲刃擦地的尾声。
- [单颗碎石](https://freesound.org/people/OutbreakProtocol/sounds/746473/)、[石片轻碰](https://freesound.org/people/aerror/sounds/350750/)、[连续落石](https://freesound.org/people/iwanPlays/sounds/567251/)、[碎石倾泻](https://freesound.org/people/iwanPlays/sounds/567249/)和[细沙滑落](https://freesound.org/people/XfiXy8/sounds/467301/)表现煤块的大小与松紧。复听后将回弹起音降低 5 dB，加入短促的碎粒摩擦，收掉最后一声过尖的敲击。
- [大石对撞](https://freesound.org/people/jobel0092/sounds/268055/)、[碎裂](https://freesound.org/people/SoundCollectah/sounds/109360/)和[重撞](https://freesound.org/people/NeoSpica/sounds/512243/)构成主体。正撞先出命中材质，气浪先出风压。主体失稳后补一次较低的重块相撞，与削掉堆顶的滚落声区分。部分原始录音真峰值超过 0 dBTP，剪辑时以浮点读取并降低相应增益。
- [木料撞击](https://freesound.org/people/obbus/sounds/676730/)、[木纹开裂](https://freesound.org/people/audioninja001/sounds/467014/)和[木板落在水泥地](https://freesound.org/people/TheLittleCrow/sounds/589866/)表现支撑木架受撞和散开。

## 接入与连续触发

[碰撞与分组](../../../src/coal-pile.js)以最先碰到的部位选声。散煤、堆顶和主体各有不同的正撞与气浪音效。每少一侧散煤或堆顶，主体撞击增益减少满堆增益的 8%。铁铲跟随右侧，只有在它实际脱离时才有刮擦。多次受击不会重复释放部件。

[模型和落点](../../../src/coal-pile-model.js)共用每个部件的抛出延迟、飞行时间、路沿高度与回弹轨迹。74 块煤、12 件木构件、12 件金属配件和一把铁铲各有两次触地。大块落地时带细碎声，减少动态效果时与画面同步移除碎屑层。按听者距离和朝向调整音量及声像，90 米以外静音。

[混音器](../../../src/effects.js)沿用同物体 540 毫秒、不同物体 110 毫秒的撞停间隔。局部破坏与主体共用原有的 140 毫秒岩石声部，分别累计碎石与岩石连击。210 毫秒内第 3、5、8 次触发分别在 60、112、166 毫秒加入附加声，全局共用九个声部。修复同帧较响的碰撞覆盖跟随声材质的问题。铁铲刮擦和落点不增加破坏次数。煤块共用地面碎片声部，木架与包角共用一组，铁铲独立一组，都沿用同帧取最强、间隔 115 毫秒、恢复 420 毫秒的双声部规则。

[专项测试](../../../tests/coal-pile-sound.test.js)逐个核对两种动态模式下的 198 个落点，覆盖两种朝向、连续穿过两层、再起跑是否够到残堆、八堆同时冲散、远离、静音、重置与时代切换。每版演示共核对 1,036 次煤块首次落地、1,036 次煤块回弹及 14 把铁铲的脱离和两次触地。

游戏音效共 21 组、57 条变化，20 kHz 单声道 16 位 PCM，753,800 字节。两版试听各 28 秒，48 kHz、24 位立体声。原混音分别为 −23.91 和 −22.86 LUFS。仅对试听副本线性调整整体增益，FFmpeg 解码复测均为 −25.0 LUFS，真峰值分别为 −4.8 和 −5.2 dBTP，无削波。

在项目根目录使用已配置的 sound 环境复现。

```sh
~/.codex/skill-envs/sound-full-py312/bin/python docs/audio/coal-pile/prepare.py
node scripts/preview-interaction.mjs docs/audio/coal-pile solo
node scripts/preview-interaction.mjs docs/audio/coal-pile run
node --test tests/coal-pile*.test.js tests/contacts.test.js tests/footsteps.test.js
```
