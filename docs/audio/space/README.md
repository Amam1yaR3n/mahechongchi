# 宇宙音效

[当前游戏音效与分轨试听](passage/README.md) · [33 秒有声实机](passage/preview/passage.mp4) · [游戏原音量](passage/preview/game.wav)

## 最后一次穿越的风声对比（历史版本）

[新版 · 漩涡散去后安静](after.wav) · [旧版 · 风声回升](before.wav)

Chrome OfflineAudioContext 按每秒 60 帧运行游戏的速度、镜头和声音逻辑。两段均取 21 秒测试的前 5 秒，使用同一随机种子，保留游戏增益，只演示风声和漩涡声。第 2 秒从原始地球进入宇宙，前两秒的样本完全相同。两段均在文件末尾 50 毫秒淡出。旧版综合响度为 −18.8 LUFS，新版为 −19.0 LUFS，真峰值均为 −6.1 dBTP。文件为 48 kHz、24 位立体声 WAV。

在完整测试中，第 19 秒松手，0.6 秒后重新起跑。新版从第 2.8 秒到测试结束，双声道样本全部为零。以下命令可在本目录复测试听文件。

```sh
for file in before.wav after.wav; do
  ffmpeg -hide_banner -i "$file" -af ebur128=peak=true -f null -
done
ffmpeg -hide_banner -ss 2.8 -i after.wav -af astats=reset=0 -f null -
```
