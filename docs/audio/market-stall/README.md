# 摊位 · 三盘水果、掀棚和木架倒塌

[独立交互](preview/solo.wav)和[跑动混音](preview/run.wav)使用[同一场景](scene.js)，实际调用游戏的碰撞、气浪与混音器。跑动版加入古代街道脚步、风声和再起跑声。最后八摊围在一起是试听用的密集触发测试，游戏里仍按原来的街道分布生成摊位。

| 时间（秒） | 场景与听点 |
| --- | --- |
| 0.30 / 0.95 / 1.60 / 2.25 | 54 km/h 依次撞停在果盘、柜台、立柱和斜撑。 |
| 2.90 / 3.55 / 4.20 / 4.85 | 同速擦到纸灯笼、铜端帽、棚边和棚布。 |
| 5.55 | 85 km/h 扯下棚布。听布边两次下摆和最后落地。 |
| 7.80 / 8.45 / 9.10 | 在已经揭掉棚布的摊位上，以 54 km/h 依次碰到柿子、梨和瓜。 |
| 10.00 / 11.50 / 13.00 | 55 km/h 腾空擦落三盘水果，每次停在横梁前。听首次着地和回弹后的滚动。 |
| 14.60 / 16.50 / 18.20 | 180 km/h 撞散空架，95 km/h 横扫另一摊的三盘水果，再以 180 km/h 从相反朝向撞倒完整摊位。 |
| 20.60 / 22.10 / 24.40 | 同一摊先后受到 1.10、1.32、1.65 马赫气浪，先吹落瓜盘，再掀棚，最后吹倒剩余部分。 |
| 26.60 | 开启减弱动态效果，1.65 马赫气浪一次吹倒整摊。 |
| 29.00 / 31.50 | 110 马赫再起跑，先扫到一摊，再同时扫到八摊。 |

## 素材与调音

用 sound 技能检索、试听和逐组制作。[七份原录音](source/)单独保存，另外十三份从已有素材目录读取。[素材清单](sources.json)记录 Freesound 来源、CC0 许可、文件路径和 SHA-256。

- 柿子的闷响用了[雪球撞击](https://freesound.org/people/Olichite/sounds/238895/)和袋面摩擦，梨的触地声短而硬，瓜的低频共鸣更长。将[糖果落地](https://freesound.org/people/TRP/sounds/574883/)放慢、滤去高频，只保留盘内碰撞和滚动底声。水果落地后仍然完整。
- [布面抖动](https://freesound.org/people/IENBA/sounds/701647/)、[厚布摩擦](https://freesound.org/people/_earthbound_/sounds/57280/)和[短拍](https://freesound.org/people/ani_music/sounds/244982/)分别表现布边、布面与绷紧时的拍击。气浪先鼓起布面，正撞先拉紧布边。
- 纸灯笼加入[纸团摩擦](https://freesound.org/people/anamariaoancea/sounds/519517/)，支架用[细枝折断](https://freesound.org/people/kyles/sounds/637746/)叠加木材受力和竹片断裂。八摊同时倒下时，初版低频和木架吱响过重。复听后将两层各压低 2 dB，整摊气浪系数从 1.12 降到 0.83，水果滚动也降低 2 dB。

[制作脚本](prepare.py)以 48 kHz 分层混合，输出 [20 kHz、16 位单声道音库](../../../src/market-stall.pcm)，30 组共 81 条变体，1,034,640 字节。11 个接触部位各两条，正撞与气浪的三个阶段和棚布摆动各三条，另外 12 组用于落地、回弹和滚动。

## 同步与连续触发

- [碰撞](../../../src/market-stall.js)按最先接触的部位选声，同一摊撞停间隔 540 ms，换摊 110 ms。腾空擦落水果后继续撞上横梁，先听果盘散落，再听横梁挡停。已脱落的部件不会随整摊倒塌再次发声。
- [画面与声音](../../../src/market-model.js)共用每组部件的释放时刻、飞行与回弹轨迹。水果二次触地转为滚动。棚布按中央布片的位置在脱离约 0.52、1.22 秒时各拍动一次，1.98 秒落地。
- [混音器](../../../src/effects.js)沿用木材组的 180 ms 间隔。210 ms 内达到 3、5、8 次时，在 60、112、166 ms 追加声部，共用九路。布面摆动、落地和滚动不增加破坏计数。
- 水果使用地面落物声部，果盘与木架共用一对声部，纸灯笼、铜端帽和棚布共用另一对。各组间隔 115 ms，每路恢复 420 ms，同帧优先保留力度最大的落点。同一摊的两个铜端帽共用一次金属响，给纸灯笼留出位置。

## 验证

[音效测试](../../../tests/market-stall-sound.test.js)和[物理测试](../../../tests/market-stall.test.js)覆盖分次拆落、擦过空隙、横梁挡停、两种朝向、减弱动态效果、三档气浪、密集再起跑、静音与重置。重新制作音库的 SHA-256 一致。

两版通过 Chrome OfflineAudioContext 渲染，均为 34 秒、48 kHz、24 位立体声 WAV。只对试听文件匹配响度，复测无削波。

| 版本 | 游戏原混音 | 原混音真峰值 | 试听响度 | 试听真峰值 |
| --- | ---: | ---: | ---: | ---: |
| 独立交互 | −28.24 LUFS | −5.99 dBTP | −25.0 LUFS | −2.2 dBTP |
| 跑动混音 | −24.96 LUFS | −4.98 dBTP | −25.0 LUFS | −4.6 dBTP |

```sh
~/.codex/skill-envs/sound-full-py312/bin/python docs/audio/market-stall/prepare.py
node scripts/preview-interaction.mjs docs/audio/market-stall solo
node scripts/preview-interaction.mjs docs/audio/market-stall run
node --test tests/market-stall*.test.js
```
