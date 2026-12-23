# 巨物撞击、掀飞和回落

[象群连续触发试听](preview/herd.wav) 使用 Chrome 的 OfflineAudioContext 运行游戏物理与混音。现代场景从 x = −4、z = −330 沿负 Z 方向直跑 28 帧，进度固定为 550 秒，每秒 60 帧。保留风声和象群，旁边的其他破坏声单独静音。0.35 秒四头象在同一帧被气压掀起，2.13 到 2.33 秒先后落地，左右声像随落点变化。试听长 4 秒，立体声，真峰值 −9.4 dBTP。

## 单独试听

每段 5 秒，依次在 0.18、1.75、3.32 秒播放正撞、掀飞和回落的第一条录音。正撞和气压掀飞是两种独立起飞方式。游戏中一次起飞只选其一，回落由物理事件决定。每种动作有两条变化音，主声和补声交替选取。下表和象群示例均为 48 kHz、24 位 WAV，整段响度统一为 −25 LUFS，游戏保留原有距离和力度差异。

| 试听 | 正撞 | 气压掀飞 | 落地或落水 | 真峰值 dBTP |
|---|---|---|---|---:|
| [蓝鲸](preview/whale.wav) | 闷击与短水花 | 破水后低鸣 | 宽水浪与回涌 | −7.1 |
| [巨型章鱼](preview/octopus.wav) | 湿拍、吸盘气泡 | 吸水声转气流 | 触腕分次拍水 | −5.6 |
| [大象群](preview/elephant.wav) | 厚重撞击与短鸣 | 完整象鸣 | 身体先着地，随后扬起尘土 | −5.7 |
| [大型客机](preview/airliner.wav) | 外壳挤压 | 发动机掠过 | 机体砸地后部件滚动 | −7.9 |
| [摩天轮](preview/wheel.wav) | 轮架与链条震响 | 轮轴扭动 | 座舱先后碰撞 | −10.5 |
| [集装箱货轮](preview/freighter.wav) | 空腔钢板重响 | 船壳低鸣与破水 | 排水浪中夹有箱体晃动 | −8.5 |
| [蒸汽火车](preview/train.wav) | 钢轮与车钩 | 蒸汽泄压 | 车厢逐节触地 | −10.1 |
| [巨型飞艇](preview/airship.wav) | 蒙皮绷裂 | 气流和泄压 | 吊舱碰地、框架颤动 | −7.0 |
| [巨型铜钟](preview/bell.wav) | 钟身长鸣 | 悬挂件晃动与掠风 | 钟口二次磕碰，余响加快衰减 | −8.7 |
| [巨型石像](preview/statue.wav) | 硬石崩裂 | 底座刮擦 | 重砸后碎石滚落 | −6.5 |
| [巨型龙舟](preview/dragonboat.wav) | 木板断裂 | 船桨散开 | 船身与桨先后拍水 | −6.8 |
| [巨型甲龙](preview/ankylosaur.wav) | 甲片短响 | 低吼与翻身 | 身体落地后尾锤补撞 | −5.2 |
| [巨型沧龙](preview/mosasaur.wav) | 水下闷击、短嘶 | 破水长嘶 | 躯干和尾部两次入水 | −7.1 |
| [巨型三角龙](preview/triceratops.wav) | 角盾刮撞 | 低沉鼻鸣 | 硬角擦地、砂石翻滚 | −6.9 |
| [坠落中的陨石](preview/meteor.wav) | 岩壳爆裂 | 气流偏转 | 重击、碎块溅落，自然坠地也触发 | −6.5 |
| [霸王龙](preview/rex.wav) | 短促喉音 | 掠风后完整咆哮 | 躯干重砸与低吼余音 | −9.2 |

[千年巨榕](../banyan/README.md) 沿用原有的根部撕裂和树冠砸地音效。

## 触发与验证

- [飞行逻辑](../../../src/giants/motion.js) 记录起飞前的距离和方向，回落时按实际落点和玩家当前朝向重新定位。已离开活动区域的巨物若错过落地超过 0.25 秒，不在折返时补播。海上五种巨物落水，其他十一种落地。
- [连续破坏混音](../../../src/effects.js) 为正撞、气压和回落各留主声与补声。同种巨物的正撞与气压合计密度，回落单独计数。210 毫秒内达到 3、5、8 次时依次增加一层，用当前时段最强事件的音色。多种材质共用 9 个额外播放位置。
- [回归测试](../../../tests/giant-sounds.test.js) 覆盖试玩清单、每种触发路径、减少动态效果、同帧密集触发、混合触发、静音清理和陨石自然坠落。项目根目录执行 `node --test tests/giant-sounds.test.js`。

## 素材与单项复核

[素材清单](sources.json) 记录 42 段 Freesound [CC0](https://creativecommons.org/publicdomain/zero/1.0/) 录音的作者、链接、检索时下载量、评分、原始预览文件路径与 SHA-256。文件路径相对 `docs/audio`，保留下载的 MP3，复用项目已有的素材。水浪采用 [Big Water Splash](https://freesound.org/people/qubodup/sounds/442773/)（16,442 次下载），象鸣采用 [Elephant Trumpets Growls](https://freesound.org/people/D.jones/sounds/527845/)（10,097 次下载），铜钟叠加 [TollBell](https://freesound.org/people/daytripper/sounds/73678/)（6,667 次下载）与[大德寺钟声](https://freesound.org/people/nahmandub/sounds/131348/)（11,816 次下载）。

[配方](cues/) 每个动作先写时长（毫秒）和目标电平（dB），随后每层依次为素材编号、起点（秒）、播放速率、相对增益（dB）、延迟（毫秒）、低通频率（Hz）和尾部淡出（毫秒）。成对数值对应两条变化音。每次仅复核一种，输出到单独目录，不覆盖游戏资源。以铜钟为例，在项目根目录使用 Python 3 和 FFmpeg 执行

```sh
review=$(mktemp -d)
python3 docs/audio/giants/mix.py bell "$review"
cmp "$review/bell.pcm" src/giants/audio/bell.pcm
ffmpeg -nostats -i docs/audio/giants/preview/bell.wav -af ebur128=peak=true -f null -
```

复核目录中的 A、B 为混音电平的浮点 WAV。听过两条、确认起音和衰减之后再接入。游戏用 [PCM](../../../src/giants/audio/) 为 20 kHz 单声道有符号 16 位小端，按正撞、掀飞、回落各两条顺序拼接。[注册表](../../../src/giants/sounds.js) 记录每条的时长与连续触发材质。
