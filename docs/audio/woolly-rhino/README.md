# 冰河时代 · 披毛犀

[独立交互](preview/solo.wav) · [跑动混音](preview/run.wav) · [音效专项测试](../../../tests/woolly-rhino-sound.test.js) · [姿态与碰撞测试](../../../tests/woolly-rhino.test.js)

披毛犀原来已有正撞离地、气浪掀飞和落地事件，缺少对应的声音。现在共八组声音，每组两个变体。撞停、抬角、跺蹄、受力和落地都能单独听辨，角碰撞与滑行会根据接触部位和落地速度变化。

## 试听时间

[试听场景](scene.js)取地图 (−71.27, −101.49) 附近的个体，调整方向和低头姿态以便比较。体型倍率约 1.171，实际正撞离地门槛为 1071 km/h，气浪离地门槛约 2.261 马赫。标准体型仍为 990 km/h 和 2.09 马赫，保留[体型修正与速度配置](../../全物体交互门槛.md)。

| 时间 | 交互 | 听辨重点 |
| --- | --- | --- |
| 0.07 秒 | 从上方掠过 | 不触发接触声 |
| 0.33 和 1.68 秒 | 1070 km/h 先后撞上身体和低垂的角 | 撞停有 455 ms 的闷撞和短促喷鼻。第二次还带 205 ms 的硬质敲击。前蹄收回时有一次较轻的跺蹄 |
| 3.10 和 4.70 秒 | 1071 km/h 侧撞和迎头撞飞 | 正撞声长 685 ms。只有最先接触到角时才加上硬质敲击，随后听到重落和滑雪声 |
| 6.35 秒 | 1.1 马赫气浪经过 | 抬角警戒声长 735 ms。前蹄踩回雪地后才响 355 ms 的跺蹄声 |
| 7.98 秒 | 气浪刚达到离地门槛，使用低动态模式 | 掀飞声长 845 ms，短距离回落声长 565 ms。离地与落地有独立播放位置 |
| 9.47 和 9.68 秒 | 从另一侧以 1.1 马赫惊动，随即加速至 4 马赫 | 喷鼻声淡出，蹄子未着地就被掀飞，取消待发的跺蹄。回落带有 735 ms 的压雪与滑行声 |
| 11.75 秒起 | 110 马赫再起跑，冲击半径 23 米，距离 15 米 | 波前抵达时按听者当时的位置和朝向播放，触地后重新计算距离与声像 |
| 14.02 秒 | 10 马赫同时掀起八只 | 人工密集场景。七只落地后明显滑行，一只滑行很短，两种落地声共用原有连续触发规则 |

## 接入与调音

- [扫掠碰撞](../../../src/animal-contact.js)记录最近接触的模型部件。碰到双角时，短敲击和原撞击同步播放，受力只计一次。抬头、低头、从角旁擦过和从背上方掠过均有测试。撞停沿用同一个体 540 ms、不同个体 110 ms 的间隔。
- [蹄部动作](../../../src/woolly-rhino.js)和画面共用同一段步态计算。受惊后约 320 ms 放下前蹄，如果前蹄仍在正常步态的摆动阶段，就等它实际踩下去。按蹄子落点定位，沿用 90 米内同帧最强优先、间隔至少 115 ms、两路交替且各自恢复 420 ms 的规则。警戒间隔 220 ms。撞停、警戒和跺蹄不累计破坏。
- [受力与回落](../../../src/wildlife.js)沿用原抛飞轨迹和滑行衰减。根据着地瞬间的水平速度估算滑行距离，超过约 40 厘米时选带雪面摩擦尾音的版本。该分界只用于选音。
- [混音](../../../src/effects.js)沿用正撞 160 ms、掀飞 190 ms、落地 230 ms 主声间隔。正撞与掀飞合计，两种落地声另计。210 ms 内达到 3、5、8 次时，在 60、112、166 ms 分别追加一层，共用全局 9 个追加声道。多只同时落地时降低追加声部增益，保留第一下落雪的重量。八只密集场景中掀飞和落地各播放五个声部。

## 素材与复测

用现代犀牛录音设计披毛犀的喷鼻和喉音。选用 Breviceps 的 [Indian rhinoceros](https://freesound.org/people/Breviceps/sounds/535810/)（检索时 1,334 次下载）和 geoffvt 的 [white Rhino fighting](https://freesound.org/people/geoffvt/sounds/792852/)（142 次下载），两者均为 CC0。另一段偏长的号叫保留在原素材目录，未混入游戏。[素材记录](sources.json)保存来源、授权、路径和 SHA-256。另用项目已有的积雪塌落、雪橇拖动、破开雪壳、雪地重步和两种撞击录音。

[制作脚本](prepare.py)使用 sound 技能的工具合成风压、低频压雪和角的短共鸣。试听后缩短硬角余音，收敛鼻音，加强滑行与短落地的区别。四份 20 kHz、16 位单声道 PCM 共 366,400 字节，分别为[撞停](../../../src/contacts/woollyRhino.pcm)、[角敲击](../../../src/contacts/rhinoHorn.pcm)、[跺蹄](../../../src/contacts/rhinoStampDrop.pcm)和[受力、落地与警戒](../../../src/wildlife/woolly-rhino.pcm)。

```sh
export PATH="$HOME/.codex/skill-envs/sound-full-py312/bin:$PATH"
python docs/audio/woolly-rhino/prepare.py
node scripts/preview-interaction.mjs docs/audio/woolly-rhino solo
node scripts/preview-interaction.mjs docs/audio/woolly-rhino run
node --test tests/woolly-rhino*.test.js tests/wildlife-sounds.test.js tests/contacts.test.js
ffmpeg -i docs/audio/woolly-rhino/preview/run.wav -af ebur128=peak=true -f null -
```

通过 Chrome OfflineAudioContext 调用游戏物理和混音代码。两版均有两次撞停、两次正撞离地、两次气浪警戒、三次跺蹄、十一次气浪离地、两次短距离落地和十一次落地滑行。跑动版每 10 帧触发一次雪地脚步，保留风声和再起跑声。两版均为 16.5 秒、48 kHz、24 位立体声，无削波。响度匹配只用于试听文件。

| 版本 | 游戏原混音 | 原混音真峰值 | 试听响度 | 试听真峰值 |
| --- | ---: | ---: | ---: | ---: |
| 独立交互 | −22.09 LUFS | −4.68 dBTP | −25.0 LUFS | −7.2 dBTP |
| 跑动混音 | −22.48 LUFS | −5.57 dBTP | −25.0 LUFS | −7.8 dBTP |
