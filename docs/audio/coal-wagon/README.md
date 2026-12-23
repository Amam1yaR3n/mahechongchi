# 煤车 · 卸煤、回锁与脱轨

[独立交互](preview/solo.wav)与[跑动混音](preview/run.wav)使用相同的[时间线和游戏逻辑](scene.js)。跑动版加入工业时代街道脚步、风声和再起跑。场景移除了其他物体，最后在两侧各放四辆车以验证密集触发，实际游戏的街区生成规则保持原样。

| 时间（秒） | 动作与听点 |
| --- | --- |
| 0.30 / 1.05 / 1.80 / 2.55 | 219 km/h，分别撞到缓冲梁、转轴支架、满斗侧板和煤料。听钢梁的低响、支架的短鸣、被煤压住的车斗和碎块的区别。 |
| 3.40 | 220 km/h 正撞，车架挡停，斗翻向一侧。先听到转轴，再听到煤块越过斗沿、落地、弹跳和车斗回锁。 |
| 5.60 | 659 km/h 再撞卸空的侧板。空斗的尾音比满斗长，不再倒煤。 |
| 6.50 | 220 km/h 从 2.24 米高处只擦过煤层，继续向前，无车架挡停声。 |
| 8.90 | 660 km/h 撞翻满车，车体脱轨，随后重落和回弹。 |
| 11.40 / 11.87 | 先扫掉煤，再在卸煤中途撞翻车架。已释放的煤继续原来的轨迹，车斗不会回锁。 |
| 14.30 / 16.60 | 1.65 马赫气浪卸煤，3.3 马赫气浪掀翻另一辆车。两次从不同侧经过。 |
| 18.90 / 20.90 | 110 马赫再起跑，先扫过一辆移动中的煤车，再扫过八辆车。 |

## 取材与复听

[来源清单](sources.json)记录九份 Freesound CC0 预览原件的作者、下载数、原页、文件路径和 SHA-256。新取的三份保留在 [source](source/)，其余六份从已有音效目录读取。

- [铁匠铺铲煤](https://freesound.org/people/jokallset/sounds/395876/)取钢铲刮擦、撞炉和煤料滚动。避开背景说话声。原预览有过载，选段降增益并限制叠加峰值。[石块撞金属笼](https://freesound.org/people/rabbydaw/sounds/504156/)提供短促的钢件回响。
- [单块落石](https://freesound.org/people/OutbreakProtocol/sounds/746473/)刻画硬边与回弹，[连续落石](https://freesound.org/people/iwanPlays/sounds/567251/)表现撒煤。第二轮收掉滚动层的低中频，突出煤块之间的撞击。
- [钢板](https://freesound.org/people/NachtmahrTV/sounds/556708/)、[重门](https://freesound.org/people/Sheyvan/sounds/570004/)和[金属刮撞](https://freesound.org/people/Feedbackdesignz/sounds/245714/)叠加短促的车架共鸣。[曲柄](https://freesound.org/people/kyles/sounds/453333/)与[链条](https://freesound.org/people/nettimato/sounds/387240/)随翻斗启动。复听后将曲柄压低 3 dB，改为降调，并在转动处补入刮擦。

## 时序和连续触发

- [车辆逻辑](../../../src/coal-wagon.js)按最先命中的碰撞面选择声音。第一块煤越过斗沿时只开始一次倾倒。43 块煤复用各自的释放、飞行和回弹时间。二次撞击只改变仍在车内的煤块，空斗再次脱轨不会重复卸煤。
- 车斗回正时刻为 1.76 秒。脱轨后车架按抛物线的两个触地点，在 0.77 和 1.003 秒发声。落点按当时的车身位置和玩家朝向计算，90 米外静音。切换时代或重置会清理待播记录。
- [混音器](../../../src/effects.js)保留撞停 220 毫秒、车辆正撞 85 毫秒、车辆气浪 120 毫秒、碎石气浪 140 毫秒的间隔。卸煤沿用碎石组，脱轨沿用车辆组。每组在 210 毫秒内累计 3、5、8 次时，分别在 60、112、166 毫秒开启附加层，全局共用九个声部。倾倒、落点和回锁均不增加破坏次数。
- 煤块沿用地面双声部，间隔 115 毫秒、恢复 420 毫秒。车斗和车架共用车辆双声部，间隔 110 毫秒、恢复 440 毫秒。同帧保留最强落点。[专项测试](../../../tests/coal-wagon-sound.test.js)覆盖八辆同时脱轨、卸煤途中再撞、静音、远距离、减少动态效果和重置。

游戏音效为 16 组、40 条变化，20 kHz 单声道 16 位 PCM。两版试听均为 23.75 秒、48 kHz、24 位立体声。游戏输出在匹配前分别为 −22.99 和 −22.18 LUFS。仅对试听副本线性调整响度，FFmpeg 实测均为 −25.0 LUFS，真峰值均为 −6.3 dBTP，无削波。两版各核对了 15 次卸煤、645 个初次落点和 645 个回弹落点。

在已配置 sound 环境的项目根目录复现。

```sh
~/.codex/skill-envs/sound-full-py312/bin/python docs/audio/coal-wagon/prepare.py
node scripts/preview-interaction.mjs docs/audio/coal-wagon solo
node scripts/preview-interaction.mjs docs/audio/coal-wagon run
node --test tests/coal-wagon*.test.js tests/contacts.test.js tests/motorcar*.test.js tests/footsteps.test.js tests/horse-coach-sound.test.js tests/impact-speed.test.js
```
