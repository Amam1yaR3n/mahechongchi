# 冰河时代 · 剑齿虎

[独立交互](preview/solo.wav) · [跑动混音](preview/run.wav) · [音效专项测试](../../../tests/saber-cat-sound.test.js) · [姿态和运动测试](../../../tests/saber-cat.test.js)

正撞、气浪掀飞和落地原来已有物理事件，缺少对应的声音。现在补入这三组声音和低速撞停声，为气浪引起的伏低张口增加一次警戒低吼。每组两个变体。用现代虎声创作剑齿虎的叫声，保留[体型修正和速度门槛](../../全物体交互门槛.md)。

## 试听时间

两段都以地图 (−86.77, −3.95) 附近的剑齿虎为样本。它的体型倍率约为 0.9953，正撞和气浪离地门槛分别为 329 km/h 和约 1.317 马赫。标准体型为 330 km/h 和 1.32 马赫。

| 时间 | 接触情况 | 听辨重点 |
| --- | --- | --- |
| 0.07、0.37 秒 | 从上方掠过，随后 328 km/h 撞停 | 掠过无接触声。撞停是 415 ms 的闷撞、压雪和短促鼻息 |
| 1.65 秒 | 329 km/h 直接撞飞 | 575 ms 的撞击和短吼。实际落地时播放独立的 490 ms 爪垫压雪声，后爪比前爪晚约 57 或 71 ms |
| 3.32 秒 | 1.1 马赫气浪使它压低肩膀、张口 | 885 ms 警戒声。先听到脚下雪粉被推开，约 62 ms 后喉音随张口出现 |
| 4.88 秒 | 达到该个体的气浪离地门槛 | 835 ms 的气流、雪粉和拉长的虎声，随后是落地和滑雪声 |
| 6.65、6.87 秒 | 从另一侧以 1.1 马赫惊动，随即以 2.4 马赫掀飞 | 同一只虎的低吼快速淡出。其他个体离地不会打断这声警戒 |
| 8.73 秒起 | 110 马赫再起跑，距离 12 米，冲击半径 23 米 | 冲击波从落脚位置出发。触及时按听者当时的位置和朝向计算声像，落地再按实际落点重算 |
| 11.15 秒 | 10 马赫同时掀起八只 | 人工密集摆放，检查掀飞和落地两次连续触发。正常地图中剑齿虎独居 |

## 接入和调音

[低速接触](../../../src/contacts/sounds.js)沿用同一个体 540 ms、不同个体 110 ms 的间隔。气浪使剑齿虎进入新的警戒动作时才触发低吼，警戒声间隔 220 ms。撞停和警戒均不累计破坏。警戒期间同一只虎撞上玩家或离地会让低吼淡出。高处擦过、尚在空中、落地恢复期的无效气浪不会额外触发。

[动物声库](../../../src/wildlife/sounds.js)沿用正撞 160 ms、气浪 190 ms 和落地 230 ms 的主声间隔。正撞与气浪合计，落地单列。210 ms 内达到 3、5、8 次，分别在 60、112、166 ms 追加一层，全局共用 9 个追加声道。压低附加虎声的增益，收窄音高变化范围，减轻多声叠加的低频。八只密集场景中，掀飞与落地各记录八次、各播放五个声部。常规和低动态模式都验证了落地不会截掉起飞声。

[制作脚本](prepare.py)使用 sound 技能的音频工具合成风压和滑雪摩擦，分层混合虎声、积雪和撞击声。[素材记录](sources.json)保留原始文件路径、作者、授权和 SHA-256。两段 CC0 虎声为 schots 的 [Angry tiger.wav](https://freesound.org/people/schots/sounds/439280/)（检索时 8,830 次下载）和 lauramellis 的 [Tiger Roar](https://freesound.org/people/lauramellis/sounds/263115/)（3,885 次下载）。截取喷鼻、低吼和呼气，收短原始录音的空间混响，减弱掀飞声中持续的低音。项目已有的四份 CC0 素材保留原位。游戏的[低速接触 PCM](../../../src/contacts/saberCat.pcm) 和[动物 PCM](../../../src/wildlife/saber-cat.pcm) 均为 20 kHz、16 位单声道，共 256,000 字节。

## 复测

[试听场景](scene.js)按时间重置起跑点和动物位置，调用游戏的移动、姿态、气浪和混音代码，通过 Chrome OfflineAudioContext 渲染。两版各有一次撞停、一次正撞离地、两次警戒、十一次气浪离地和十二次触地。跑动版每 10 帧触发一次雪地脚步，加入风声和再起跑声。两版均为 14 秒、48 kHz、24 位立体声，无削波。响度匹配只用于试听。

```sh
export PATH="$HOME/.codex/skill-envs/sound-full-py312/bin:$PATH"
python docs/audio/saber-cat/prepare.py
node scripts/preview-interaction.mjs docs/audio/saber-cat solo
node scripts/preview-interaction.mjs docs/audio/saber-cat run
node --test tests/saber-cat*.test.js tests/wildlife-sounds.test.js tests/contacts.test.js
ffmpeg -i docs/audio/saber-cat/preview/run.wav -af ebur128=peak=true -f null -
```

| 版本 | 游戏原混音 | 原混音真峰值 | 试听响度 | 试听真峰值 |
| --- | ---: | ---: | ---: | ---: |
| 独立交互 | −23.15 LUFS | −6.61 dBTP | −25.0 LUFS | −7.9 dBTP |
| 跑动混音 | −23.45 LUFS | −5.11 dBTP | −25.0 LUFS | −6.5 dBTP |

复测时两份 PCM 逐字节一致。两次浏览器渲染的 24 位试听文件每个采样点最多相差两个量化单位，事件数、响度和真峰值一致。
