# 远古地球 · 火山弹

[单独听交互](preview/solo.wav) · [加入火山灰脚步、风声和再起跑声](preview/run.wav) · [专项测试](../../../tests/lava-bomb-sound.test.js)

此前火山弹撞停、撞碎和两种气浪都使用普通岩石声。整弹落地已有硬地和入水音效，碎壳首次弹地缺少声音。本次保留整弹落地和原有碰撞门槛。

| 试听时间 | 触发 | 声音 |
| --- | --- | --- |
| 0.30 秒 | 低于 360 km/h 撞停 | 2 个 200 ms 变体，硬壳短响，留少量火星声。沿用岩石撞停的 220 ms 间隔，不参与连续破坏计数 |
| 1.00 秒 | 达到 360 km/h 正撞 | 3 个 520 ms 变体，低频冲击后沿三道接缝开裂，主声间隔 90 ms |
| 2.40 秒 | 左侧近距气浪，门槛 1.65 马赫 | 3 个 580 ms 变体，泄压起音领先破壳 49 至 62 ms，主声间隔 140 ms |
| 3.80 秒起 | 右侧再起跑冲击，门槛 110 马赫 | 等波前到达弹体后播放气浪破壳，方位和强度取实际位置 |
| 5.20 秒 | 八枚同时受气浪冲击 | 人工密集测试，左右展开，保留游戏调度 |

[场景脚本](scene.js)以游戏生成的火山弹落地姿态做定点复测。前四次单独摆位，末段刻意布置八枚。两段都使用游戏的物理判定、Sound 和 Chrome OfflineAudioContext，不含解锁提示。气浪及直接撞击分设主声和补声，共用同一个火山弹计数窗口。210 ms 内达到 3、5、8 次依次在 60、112、166 ms 后追加一层，与其他材质共享 9 个播放位置。每枚只记一次解体。三瓣岩壳首次触地时按落点播放硬地、软地或水声，使用现有落地声道、90 米范围和同帧最强优先规则，响度权重取同条件整石的 35%。落地不增加破坏数。

## 制作与复测

[制作脚本](prepare.py)保留项目已有的 [B 组石块互撞和崩裂素材](../rock/README.md)，加入 [Halion 的火焰](https://freesound.org/people/Halion/sounds/17786/) 和 [Fission9 的熔岩](https://freesound.org/people/Fission9/sounds/474852/) 录音，原始文件和 CC0 信息见[素材记录](../contacts/sources.json)。另合成衰减腔体、三次不等距断裂、短促气流和余烬。20 kHz 单声道 16 位游戏包为 148,000 字节，独立于试听文件。

从项目根目录执行以下命令。合成使用 sound 技能的 Python 环境，试听使用 Playwright、Chrome 和 FFmpeg。渲染脚本仅调整试听增益，原混音保持游戏内电平。

```sh
export PATH="$HOME/.codex/skill-envs/sound-full-py312/bin:$PATH"
python docs/audio/lava-bomb/prepare.py
node scripts/preview-interaction.mjs docs/audio/lava-bomb solo
node scripts/preview-interaction.mjs docs/audio/lava-bomb run
node --test tests/lava-bomb-sound.test.js tests/lava-bomb.test.js
ffmpeg -i docs/audio/lava-bomb/preview/run.wav -af ebur128=peak=true -f null -
```

试听均为 7 秒、48 kHz、24 位立体声，采用两遍线性响度匹配，复测无削波。

| 版本 | 游戏原混音 | 试听响度 | 试听真峰值 |
| --- | ---: | ---: | ---: |
| 单独交互 | −27.68 LUFS | −25.0 LUFS | −3.9 dBTP |
| 跑动混音 | −24.75 LUFS | −25.0 LUFS | −4.3 dBTP |
