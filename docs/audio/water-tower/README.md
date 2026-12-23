# 水塔 · 断管、折腿与储罐解体

[独立交互](preview/solo.wav)和[跑动混音](preview/run.wav)使用同一份[演示场景](scene.js)，通过游戏的碰撞、气浪和 Web Audio 混音代码录制。跑动版加入工业时代街道脚步、风声与再起跑。演示移除了无关街景，最后一段特意把八座塔放到冲击范围内，游戏地图的生成规则保持原样。

| 时间（秒） | 动作与听点 |
| --- | --- |
| 0.30 / 1.05 / 1.80 / 2.55 | 依次撞停在铜管、支腿、罐身和锥顶。铜管短鸣，支腿厚重，罐身带水声，顶盖更薄。 |
| 3.35 | 110 km/h 撞断管道。先听到喷流，随后管件落地，水柱拍向街面，最后留下几滴水。 |
| 8.45 | 排水后以 880 km/h 撞击罐身。水量约剩 33%，底座的撞击比涌水声突出。 |
| 11.30 / 12.55 | 440 km/h 先后撞断两根不同支腿。第一根倒向街边，第二根失效后整塔倒下。此时水罐仍满，可与上一次对比。 |
| 15.60 / 16.90 / 18.05 | 1.1、2.75、5.5 马赫气浪依次断管、折腿、压倒整塔。支腿折断时水仍在流，倒塔时喷流中断。 |
| 21.05 | 从另一侧用 5.5 马赫气浪直接冲倒满水的塔。 |
| 23.90 / 26.40 | 110 马赫再起跑，先击中单塔，再让同一冲击波扫过八座塔。 |

## 分层与取材

[原始素材目录](source/)保留新取的两份 Freesound CC0 预览原件，另外十二份从项目已留存的原件读取。[来源清单](sources.json)记录各自的文件路径、作者、下载数、许可、原页和 SHA-256。

- [管内水流](https://freesound.org/people/Nox_Sound/sounds/648946/)分成高频喷流和稍迟抵达的街面水声。[管口滴水](https://freesound.org/people/frenkfurth/sounds/776548/)只放在轻碰与收尾。复听时压低了末尾的水滴，保留泄压过程。
- [铜管敲击](https://freesound.org/people/Alternicity/sounds/133101/)、[杆件掉落](https://freesound.org/people/SpliceSound/sounds/188206/)、[大管撞击](https://freesound.org/people/ani_music/sounds/244983/)分别表现阀门、细构件和支腿。各部位叠入不同频率与衰减时间的金属共鸣。
- [弯折](https://freesound.org/people/NachtmahrTV/sounds/556714/)、[松动金属](https://freesound.org/people/RutgerMuller/sounds/51044/)、[重门](https://freesound.org/people/qubodup/sounds/218888/)、[破裂](https://freesound.org/people/moxobna/sounds/40158/)和[金属块坠地](https://freesound.org/people/qubodup/sounds/859154/)用于钢架与底座。第二轮减轻了下坠时的长鸣，在中段加一声支架脱开。气浪倒塔先出现风压，正撞先出现命中部位的声音。
- [翻水](https://freesound.org/people/PPWEISS/sounds/161717/)、[大水花](https://freesound.org/people/qubodup/sounds/442773/)、[水面冲击](https://freesound.org/people/Sheyvan/sounds/469608/)和[近处飞溅](https://freesound.org/people/roboroo/sounds/436792/)用于罐体闷响、涌水和湿罐壁落地。底座先撞地，主水花错开 24 毫秒。最后一轮压低底座和顶盖，让满罐与漏水后的差异更清晰。

## 接入与连续触发

- [物理和声音时序](../../../src/water-tower.js)与[画面](../../../src/tower-model.js)共用抛物线、分片时间、折腿终点和落地时刻。铜管翻倒用时 0.535 秒，首股水落地约 0.607 秒。连续出水 4.1 秒后，最后一股水继续下落。每帧仅跟随最响的一股喷流，随水柱和听者相对位置调整声像和音量。超过 90 米静音，返回后从当前进度续播。
- 支腿在 0.73 秒触地。整塔倒塌后 0.982 秒底座触地，涌水量按剩余水量的平方根调节。十二块罐壁依次翻开、着地和回弹。顶盖在底座触地后 0.948 秒落地。单独折断的支腿在二次受击后保留原有落点。
- [混音器](../../../src/effects.js)沿用同物体 540 毫秒、不同物体 110 毫秒的轻碰间隔。管道和支腿共用原来的金属杆声部，间隔 140 毫秒。整塔破坏沿用倒塌声部，间隔 240 毫秒。210 毫秒内第 3、5、8 次触发 60、112、166 毫秒的附加层，全局共用九个声部。喷流、涌水和落点均不增加破坏次数。
- 管件、支腿与罐壁共用地面碎片声部。底座与顶盖另用同规则的双声部，避免十二块罐壁抢掉顶盖声。两者均在同帧取最强，间隔 115 毫秒，恢复 420 毫秒。[专项测试](../../../tests/water-tower-sound.test.js)覆盖离开后返回、减少动态效果、单次穿过两腿、气浪升级、再起跑、八塔同时倒下、静音与时代切换。

游戏文件包含 17 组、42 条变化，20 kHz 单声道 16 位 PCM。两版试听各 29 秒、48 kHz、24 位立体声。匹配前分别为 −21.95 和 −21.05 LUFS，仅对试听副本进行线性响度调整。FFmpeg 实测均为 −25.0 LUFS，独立版真峰值 −6.7 dBTP，跑动版 −7.3 dBTP，无削波。

在项目根目录使用已配置的 sound 环境复现。

```sh
~/.codex/skill-envs/sound-full-py312/bin/python docs/audio/water-tower/prepare.py
node scripts/preview-interaction.mjs docs/audio/water-tower solo
node scripts/preview-interaction.mjs docs/audio/water-tower run
node --test tests/water-tower*.test.js tests/contacts.test.js tests/footsteps.test.js
```
