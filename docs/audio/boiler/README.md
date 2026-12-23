# 锅炉 · 手轮、泄压与炉筒脱座

[独立交互](preview/solo.wav)与[跑动混音](preview/run.wav)共用[演示场景](scene.js)。两版都由游戏内碰撞、气浪、物理和 Web Audio 播放代码驱动，跑动版加入街道脚步、风声和再起跑。为了比较同一动作，场景会重新摆放锅炉。最后八台围成一圈只用于测试，地图分布保持原样。

| 时间（秒） | 动作与听点 |
| --- | --- |
| 0.30 / 1.00 / 1.70 | 134 km/h 依次撞停在手轮、炉筒与端盖。手轮有小幅颤动，炉筒低沉，端盖能听见门闩声。 |
| 2.40 / 3.10 / 3.80 / 4.50 | 撞烟囱、泄压阀、压力表和铜管。烟囱余音最长，压力表的短鸣最高。 |
| 5.25 | 135 km/h 擦掉手轮后穿过，手轮落地两次，蒸汽逐渐变弱。 |
| 8.10 / 10.65 | 770 km/h 先撞空炉筒，再从端盖撞满压锅炉。对比喷汽、炉筒第一次落地的时刻和滚动尾声。 |
| 13.35 / 14.65 | 正撞手轮后被露出的铜管挡住，1.30 秒后再撞飞。此时约剩一半压力，手轮已落地。 |
| 17.30 / 18.30 / 20.95 | 1.65 马赫气浪打开阀门，4.4 马赫气浪接着掀飞炉筒。最后一次直接掀飞满压锅炉。 |
| 23.50 / 26.00 | 110 马赫再起跑，先冲击一台，再连续扫过八台。 |

## 分层与调音

[原件](source/)保留这次取用的四份 Freesound CC0 预览，另外七份来自项目已保存的原始录音。[来源清单](sources.json)含许可、作者、原页、路径和 SHA-256。

- [泄压](https://freesound.org/people/brunoboselli/sounds/457294/)按炉压衰减，先退高频，再收低频。[短喷汽](https://freesound.org/people/wubitog/sounds/234782/)负责阀口的气流声和脱座瞬间的冲击。游戏内复听后把脱座喷汽的亮声推后 12 毫秒、降低 3 dB，让炉座先断开。泄压完毕后，脱座气流只保留满压增益的 13%。
- [铁桶滚动](https://freesound.org/people/Mateusz_Chenc/sounds/512215/)和[桶沿叩击](https://freesound.org/people/caquet/sounds/432217/)与低频炉筒共鸣叠加。滚动时逐渐降速，第二条改用不同的桶沿敲击节奏，避免反复出现相同尾音。
- [金属敲击](https://freesound.org/people/gristi/sounds/562198/)、[空腔撞击](https://freesound.org/people/NachtmahrTV/sounds/556708/)、[松动金属](https://freesound.org/people/RutgerMuller/sounds/51044/)、[重门](https://freesound.org/people/kyles/sounds/406197/)与[金属杆](https://freesound.org/people/SpliceSound/sounds/188206/)分配给各部位，分别调整共鸣频率与衰减。手轮落地的杆声和共鸣各降低 2 dB。
- [碎陶](https://freesound.org/people/Brsjak/sounds/623130/)和[碎砖](https://freesound.org/people/Nox_Sound/sounds/554367/)用于砖座断裂、砖块着地和回弹。碎砖共用地面碎片声部，给更重的炉筒留出空间。

## 接入与连续触发

[物理](../../../src/boiler.js)和[画面](../../../src/boiler-model.js)共用砖块轨迹、弹跳时间和部件落地时刻。手轮在 0.574 和 0.854 秒触地，提前泄压后再次受击也只走一次。端盖、烟囱、压力表分别在脱座后 0.862、0.929 和 0.970 秒落地。炉压决定炉筒抛起高度，前两次着地单独发声，第三次接入减速滚动。泄压持续 2.55 秒，炉筒提前脱座时停止。喷汽和滚动分别跟随最响的一台，90 米外静音，返回时从当前进度续播。

[混音器](../../../src/effects.js)沿用轻碰同物体 540 毫秒、不同物体 110 毫秒的间隔。开阀走金属杆声部，间隔 140 毫秒，整炉脱座走倒塌声部，间隔 240 毫秒。210 毫秒内第 3、5、8 次触发 60、112、166 毫秒的附加层，全局共用九个声部。喷汽、滚动、砖块和零件均不追加破坏计数。手轮和炉筒落地分别沿用双声部规则，同帧取最强，间隔 115 毫秒，恢复 420 毫秒。端盖、烟囱、压力表共用一组主声和跟随声。

[专项测试](../../../tests/boiler-sound.test.js)覆盖两种朝向、低速撞停、擦过、泄压中再撞、减少动态效果、远离后返回、气浪升级、再起跑、静音、重置和时代切换。八台锅炉分相邻两帧受击，产生 288 个砖块落点，最多播放五次碎砖声。

游戏音效共 20 组、47 条变化，20 kHz 单声道 16 位 PCM。试听各 29 秒，48 kHz、24 位立体声。原混音分别为 −21.67 和 −21.62 LUFS。只调整试听副本的整体增益，实测均为 −25.0 LUFS，真峰值分别为 −6.3 和 −6.7 dBTP，无削波。

在项目根目录使用已配置的 sound 环境复现。

```sh
~/.codex/skill-envs/sound-full-py312/bin/python docs/audio/boiler/prepare.py
node scripts/preview-interaction.mjs docs/audio/boiler solo
node scripts/preview-interaction.mjs docs/audio/boiler run
node --test tests/boiler.test.js tests/boiler-sound.test.js
```
