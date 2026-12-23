# 远古地球 · 硫磺结晶

[单独听交互](preview/solo.wav) · [加入火山灰脚步、风声和再起跑声](preview/run.wav) · [专项测试](../../../tests/sulfur-sound.test.js)

原先正撞使用普通岩石声，气浪只区分碎石和整石。现在按击中的部位、实际脱落情况和受力方式选声。保留[原速度门槛](../../全物体交互门槛.md)。

| 试听时间 | 触发 | 声音 |
| --- | --- | --- |
| 0.30 秒 | 低速撞停 | 两个 150 ms 变体。短钝的敲击带一点晶面共鸣，沿用 220 ms 撞停间隔 |
| 1.00 秒 | 侧晶折断，门槛 135 km/h | 三个 220 ms 变体。脆响后散出细粉 |
| 2.10 秒 | 正面先碰侧晶再撞碎主晶，主晶门槛 275 km/h | 主晶用三个 380 ms 变体，叠低频断裂和不等距的碎屑声 |
| 3.40 秒 | 左侧气浪剥落迎风侧晶，门槛 1.1 马赫 | 两个 250 ms 变体。先有短促气流，再分次剥落。再次扫过已脱落的一面保持安静 |
| 4.50 秒 | 右侧气浪击碎剩余晶簇，门槛 1.65 马赫 | 三个 420 ms 变体。气流先起，59 至 74 ms 后断裂，碎片散开 |
| 5.70 秒起 | 再起跑冲击，门槛 110 马赫 | 波前到达后响应，外沿只剥落侧晶，内圈击碎整簇。试听取内圈 |
| 7.00 秒 | 4 马赫气浪同时击中八簇 | 人工摆放两排，复测左右声像、连续触发和余响 |
| 各次破碎后 | 晶根和晶尖落地 | 两个 170 ms 变体，按下落速度调节，晶根稍重。入水走原有水声，细粉无独立声音 |

正撞主声间隔 90 ms，气浪主声间隔 140 ms。侧晶和主晶各自统计，同一部位的正撞、持续气浪和再起跑共用计数。沿用 210 ms 内累计 3、5、8 次时在 60、112、166 ms 追加声层的规则，共享全局 9 个播放位置。撞停和碎片落地不参与计数。落地只在 90 米内取同帧最响的一次，使用原有的两个落地播放位置，最短间隔 115 ms，每个播放位置恢复时间 420 ms。

## 制作和复测

[制作脚本](prepare.py)截取项目已有的三份 CC0 录音，包括 [Brsjak 的陶瓷破裂](https://freesound.org/people/Brsjak/sounds/623130/)、[Vrymaa 的陶片碰撞](https://freesound.org/people/Vrymaa/sounds/734610/)和 [Fission9 的瓷砖断裂](https://freesound.org/people/Fission9/sounds/583310/)。[素材记录和原文件](../ancient/sources.json)保留不动。用 sound 技能的音频工具合成短促的非谐波共鸣、粉末和气流，缩短尾音并打散音高，避免密集响起时听成旋律。游戏使用 [20 kHz 单声道 16 位 PCM](../../../src/sulfur.pcm)，共 15 个变体，168,000 字节。

[试听场景](scene.js)使用游戏生成的含五根晶柱的晶簇和实际碰撞、气浪及混音代码。两份录音均由 Chrome OfflineAudioContext 定点离线渲染。跑动版每 10 帧加入一次脚步。响度匹配只应用到试听文件。以下命令在项目根目录执行。

```sh
export PATH="$HOME/.codex/skill-envs/sound-full-py312/bin:$PATH"
python docs/audio/sulfur/prepare.py
node scripts/preview-interaction.mjs docs/audio/sulfur solo
node scripts/preview-interaction.mjs docs/audio/sulfur run
node --test tests/sulfur-sound.test.js tests/sulfur.test.js tests/contacts.test.js
ffmpeg -i docs/audio/sulfur/preview/run.wav -af ebur128=peak=true -f null -
```

两份试听均为 8.5 秒、48 kHz、24 位立体声，无削波。

| 版本 | 原混音响度 | 原混音真峰值 | 试听响度 | 试听真峰值 |
| --- | ---: | ---: | ---: | ---: |
| 单独交互 | −27.62 LUFS | −8.69 dBTP | −25.0 LUFS | −5.5 dBTP |
| 跑动混音 | −24.87 LUFS | −4.03 dBTP | −25.0 LUFS | −3.6 dBTP |
