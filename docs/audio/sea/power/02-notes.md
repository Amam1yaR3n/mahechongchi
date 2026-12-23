# 02 · 重石踏水

仅使用 Fission9 的 [Rock Splash](https://freesound.org/people/Fission9/sounds/583348/)，原录音保存在本目录的 sources 内。截取原录音的 0–24、242–296、960–1148 毫秒三段，缩短水花之间的空隙，交叉淡化后单次有效声音长 237 毫秒。没有变调、风声或其他录音。

[单步](preview/02-contact.wav) 保留了头尾静音，方便播放器播放短音效。[奔跑](preview/02-run.wav) 参考游戏角色的步频曲线，从每秒 3.64 步逐渐加速至 5.34 步，共 28 步。左右脚有轻微的声像和力度变化。

| 文件 | 时长 | 综合响度 | 真峰值 |
|---|---:|---:|---:|
| 02-contact.wav | 0.72 秒 | −24.4 LUFS | −2.0 dBTP |
| 02-run.wav | 6.40 秒 | −21.2 LUFS | −2.3 dBTP |

在本目录运行以下命令，可重建并复测 48 kHz、24 位立体声 WAV。

```sh
export PATH="/Users/huxiaoyu/.codex/skill-envs/sound-full-py312/bin:$PATH"
python -B rock-run.py
python -B met.py preview/02-*.wav
```

## 游戏内版本

游戏从同一条原录音切出 8 个 181 毫秒的单步样本，左右脚各 4 个。每次落脚时抽取对应一侧的样本，同一侧不会连续重复。实际速度决定步频。高速密集连踩时提前淡出水花尾音，重落水时按力度加重并拉长单次冲击。海面、河流和湖泊共用这套声音。脚踩水面时，风声音量平滑降至原幅度的四分之一，约降低 12 dB。

从项目根目录运行以下命令，可从原录音重建水花并更新离线试玩文件。只构建游戏时无需 FFmpeg。

```sh
export PATH="/Users/huxiaoyu/.codex/skill-envs/sound-full-py312/bin:$PATH"
node scripts/prepare-sea-steps.mjs
node --test tests/*.test.js
node build.mjs
```

以下试听由浏览器离线渲染，按 60 Hz 推进游戏模拟，输出 48 kHz、24 位立体声。仅为试听统一响度，游戏中的增益由动作与速度决定。

| 试听 | 内容 | 综合响度 | 真峰值 |
|---|---|---:|---:|
| [纯水花](preview/02-game-dry.wav) | 保留极速体验的重落水与随后 19 次踏水，去掉其余音轨 | −23.0 LUFS | −4.1 dBTP |
| [普通模式](preview/02-game-normal.wav) | 从湿沙跑入浅水，保留脚步、落地与风声 | −23.0 LUFS | −5.6 dBTP |
| [极速体验](preview/02-game-full.wav) | 完整混音，包含提速声、风声、重落水、连续踏水和上岸 | −23.0 LUFS | −5.3 dBTP |
