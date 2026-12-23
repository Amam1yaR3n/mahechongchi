# 《马赫冲驰》宇宙声音设计试听

三版均按[原实机录像](../../../speed/space-meteor.mp4)的 20 秒时间线合成。保留当时的原录像及静音方案，试听从宇宙起跑开始，省略穿越前的风声和漩涡声。第 9 秒光带合拢，第 16 秒到达远景。末尾淡出只用于试听。

- [A 星海余辉](A.wav) · [配画试听](A-game.mp4)　近处温和的双脉冲逐渐加密，在合拢时化成一束和声，随后向左右散开。
- [B 光速脉冲](B.wav)　逐渐上行的电子音叠加交错脉冲，强调速度变化。远景仍能听到节拍。
- [C 银河微光](C.wav)　从录像中按节拍挑选亮点。纵坐标决定五声音阶中的音高，横坐标决定左右位置，亮度影响力度。缓慢变化的和声衬在后面。此处按屏幕像素取样，游戏中可直接使用亮星坐标。

## 复现

[生成脚本](render.py)使用 Python、NumPy、SciPy、SoundFile、pyloudnorm 与 FFmpeg。三版均为合成声音，未使用其他游戏的录音。120 BPM，20 秒共 40 拍。各版仅统一整体增益至 −25 LUFS，保留段落内的强弱变化。输出为 48 kHz、24 位立体声 WAV。可在本目录执行以下命令重制并检查。

```sh
python render.py
ffmpeg -y -i ../../../speed/space-meteor.mp4 -i A.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 224k -movflags +faststart A-game.mp4
for file in A.wav B.wav C.wav A-game.mp4; do
  ffmpeg -hide_banner -i "$file" -af ebur128=peak=true -f null -
done
```
