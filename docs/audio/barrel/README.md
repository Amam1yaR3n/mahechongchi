# 木桶 · 倾倒、减速滚动与散架

[独立交互](preview/solo.wav)和[跑动混音](preview/run.wav)使用相同的[演示场景](scene.js)，由游戏碰撞、气浪、动作和 Web Audio 代码驱动。跑动版加入工业街道脚步、风声和再起跑。场景去掉了其他障碍，在最后一次再起跑时将八个木桶排在一起，便于比较连续触发。地图生成规则和速度门槛均保持原样。

| 时间（秒） | 动作与听点 |
| --- | --- |
| 0.30 / 1.00 | 69 km/h 撞直立桶的铁箍，再擦到铁箍上方的木沿。第一下带短促金属余音，第二下声音更干。 |
| 1.70 | 70 km/h 偏心撞倒。先听见桶板受力，再听到侧面落地和 11 次逐渐放慢的敲击。 |
| 4.05 / 4.80 / 5.50 | 在木桶滚停的新位置以 164 km/h 撞桶盖、撞侧箍，然后以 165 km/h 撞散。 |
| 7.45 / 9.35 / 9.67 | 直接撞散直立木桶，再撞倒另一只并在 0.32 秒后撞散。第二只来不及滚动。 |
| 11.55 / 12.48 / 14.55 | 1.1 马赫掀倒木桶，1.32 马赫在滚动中冲散它，然后以同样气浪冲散直立桶。 |
| 16.55 | 减少动态效果时，1.1 马赫掀倒后只滚过 6 个面。 |
| 19.05 / 20.05 | 直接撞倒后再起跑，冲击波追上移动中的木桶。 |
| 22.10 | 110 马赫再起跑，八桶连续解体。注意主撞击后稀疏的木板声和铁箍回弹。 |

## 素材与调音

本次在线素材检索未能取得可用结果，改用项目已保留的 13 份 Freesound CC0 原件。原始文件保持不变。[清单](sources.json)记录作者、原页、下载量、路径和 SHA-256。[制作脚本](prepare.py)校验原件后，在 48 kHz 下分层合成。

- [木料撞击](https://freesound.org/people/obbus/sounds/676730/)、[木块移动](https://freesound.org/people/spookymodem/sounds/202104/)、[木片碰撞](https://freesound.org/people/deleted_user_2104797/sounds/349273/)与[木头吱响](https://freesound.org/people/Rudmer_Rotteveel/sounds/502511/)用于受力、翻倒和滚动。桶盖叠加低频空腔声，木沿使用更短的衰减。
- [木料受力](https://freesound.org/people/audioninja001/sounds/467014/)、[劈裂](https://freesound.org/people/deleted_user_7146007/sounds/383347/)、[短折响](https://freesound.org/people/Sheyvan/sounds/569694/)、[木箱破裂](https://freesound.org/people/kevinkace/sounds/66780/)与[散落](https://freesound.org/people/K-Forces/sounds/856631/)组成解体声。直立时有桶盖松开的空响，翻倒后重击更贴地，气浪先有一小段风压。
- [木板落水泥地](https://freesound.org/people/TheLittleCrow/sounds/589866/)和[厚木板掉落](https://freesound.org/people/EugeneEverett/sounds/596484/)分别表现桶板与桶盖。[金属松动](https://freesound.org/people/RutgerMuller/sounds/51044/)和[杆件掉落](https://freesound.org/people/SpliceSound/sounds/188206/)提供箍圈声。首轮降低解体时的金属声，复听跑动版后单独增强滚动时的短鸣，并收轻铁箍回弹，避免和脚步混在一起。

## 游戏接入

[运动模型](../../../src/barrel.js)在约 0.24 秒经过最高点，0.54 秒倒在侧面，接下来滚动 1.46 秒。第 n 面着地相对撞倒的时间为 `0.54 + 1.46 × (1 − √(1 − n / 总面数))` 秒。两种滚动录音分别按 11 面和 6 面制作，固定播放速率，声像和音量跟随最响的一只桶。90 米外停声，重新靠近时从当下进度接入，撞散时立即淡出。

[落点计算](../../../src/barrel-model.js)与绘制共用同一组碎片及墙面限位。14 块桶板、4 道铁箍和 2 个桶盖各有一次落地和一次回弹。画面外也能计算落点，回弹权重为首次落地的 37%。

[混音器](../../../src/effects.js)沿用同物体 540 毫秒、不同物体 110 毫秒的轻碰间隔。正撞使用木材撞击声部，间隔 110 毫秒，气浪和再起跑使用木材破坏声部，间隔 180 毫秒。210 毫秒内第 3、5、8 次触发 60、112、166 毫秒的附加层，全局共用九个声部。滚动和落点不增加连击。桶板共用地面碎片声部，铁箍和桶盖分别沿用同帧取最强、间隔 115 毫秒、恢复 420 毫秒的双声部规则。

[专项测试](../../../tests/barrel-sound.test.js)逐面检查滚动起音，覆盖滚动中的二次撞击、气浪升级、再起跑、静音、重置、两种动态效果及八桶连续触发。八个桶共产生 320 个落点，主破坏声仍只有主声、跟随声和三层追加声。

游戏使用 13 组、34 条变化，共 745,400 字节的 20 kHz 单声道 16 位 PCM。试听各 24.5 秒，48 kHz、24 位立体声。原混音分别为 −22.14 和 −21.93 LUFS。仅对试听副本调整整体增益，解码复测均为 −25.0 LUFS，独立版真峰值 −4.3 dBTP，跑动版 −5.1 dBTP，无削波。

在项目根目录使用已配置的 sound 环境复现。

```sh
~/.codex/skill-envs/sound-full-py312/bin/python docs/audio/barrel/prepare.py
node scripts/preview-interaction.mjs docs/audio/barrel solo
node scripts/preview-interaction.mjs docs/audio/barrel run
node --test tests/barrel.test.js tests/barrel-sound.test.js
```
