# 岩石撞碎试听

## 已接入的 B 方案

[试听山路撞石](preview/ridge-rock-B-game.wav)。在固定位置摆放岩石，用游戏的碰撞判定、脚步、风声和 Web Audio 混音离线渲染，省略提示音。0.67 秒撞停，2.00 秒撞碎一块，3.02、3.35、3.62 和 3.83 秒连撞四块。原混音为 −28.5 LUFS、−5.8 dBTP。试听文件经双遍 loudnorm 线性调整至 −26.1 LUFS、−3.4 dBTP，48 kHz 单声道 24 位 WAV。

撞停取 B 中两段 180 毫秒的石块互撞声。撞碎沿用 B 的三个变体，主撞击增益提高 0.6 dB，碎石相对主体降低 1.5 dB，延迟从 36 毫秒改为 43 毫秒，整段从 490 毫秒缩至 440 毫秒。大块岩石音调更低，速度越高撞击越响。90 毫秒内的密集破碎只响一次，后续撞击淡出上一声的尾音，避免叠加。

在项目根目录执行 `node scripts/prepare-rock-hits.mjs` 可从原始录音重制游戏音频包，再运行 `node build.mjs` 更新单文件。

## 选音存档

每组有三个 24 kHz 单声道小端 16 位 PCM 变体。[无背景对比](preview/rock-ABC.wav) 在 0.20、1.40、2.60 秒依次播放各组第一个变体，共 −25.9 LUFS，真峰值 −3.8 dBTP。

| 方向 | 单次长度 | 第一声前 100 毫秒的 35–120 Hz 均方根电平 | 情境试听响度 | 真峰值 |
|---|---:|---:|---:|---:|
| [A 干脆碎裂](preview/A.wav) | 420 ms | −33.6 dBFS | −25.8 LUFS | −2.6 dBTP |
| [B 重击崩裂](preview/B.wav) | 490 ms | −23.2 dBFS | −25.9 LUFS | −4.0 dBTP |
| [C 大块滚落](preview/C.wav) | 580 ms | −29.3 dBFS | −25.9 LUFS | −3.6 dBTP |

三段情境试听都用项目的 Sound 和 ImpactPlayer 在 OfflineAudioContext 中离线混音，固定游戏速度 34、山路脚步、风声和随机种子。每 11 帧一步，每秒 60 帧。第 42、120、145、167 帧依次触发变体 1、2、3、1，碰撞增益 0.86，最小间隔 0.09 秒，恢复时间 0.31 秒。只模拟音频触发。统一以双遍 loudnorm 线性调整试听总响度，导出 48 kHz 单声道 24 位 WAV。低频测量用 35 Hz 高通与 120 Hz 低通，取第一声起始 100 毫秒。

## 录音

[切点、增益、来源及测量值](cues.json) 对应 raw 下保留的 Freesound 高质量 MP3 预览，来源均标为 CC0。下载量为检索时数据。

- A 使用 [SoundCollectah 的落石碎裂](https://freesound.org/people/SoundCollectah/sounds/109360/)（9,273 次下载），加上 [aerror 的石头互撞](https://freesound.org/people/aerror/sounds/350750/) 和 [iwanPlays 的落石](https://freesound.org/people/iwanPlays/sounds/567251/)。
- B 主体是 [NeoSpica 的砸石录音](https://freesound.org/people/NeoSpica/sounds/512243/)（8,659 次下载），用 aerror 的互撞补起音，叠加 [iwanPlays 的砖石碎料](https://freesound.org/people/iwanPlays/sounds/567249/)。
- C 使用 [jobel0092 的大石块互撞](https://freesound.org/people/jobel0092/sounds/268055/)、[AlanCat 的石块滚落](https://freesound.org/people/AlanCat/sounds/381645/)（7,206 次下载）和 iwanPlays 的落石。AlanCat 标注有轻微风声，选取撞击附近的半秒并做高通与淡出。未进行人工听辨。

## 复核

安装 FFmpeg 后从项目根目录运行以下命令，可核对三个音频包及试听响度。试听增益只作用于导出的 WAV。

```sh
node --input-type=module <<'JS'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {renderImpact} from './scripts/render-impact.mjs'
const base = pathToFileURL(process.cwd() + '/docs/audio/rock/')
const data = JSON.parse(fs.readFileSync(new URL('cues.json', base)))
for (const label of 'ABC') {
  const clips = data.variants.filter(v => v.label === label)
  const bank = Buffer.concat(clips.map(v => renderImpact({...data, base}, v.layers, v.seconds, v.levelDb)))
  assert.ok(bank.equals(fs.readFileSync(new URL('pcm/' + label + '.pcm', base))))
}
JS
for f in docs/audio/rock/preview/*.wav; do
  ffprobe -v error -show_entries stream=codec_name,sample_rate,channels,duration "$f"
  ffmpeg -nostats -hide_banner -i "$f" -af ebur128=peak=true -f null - 2>&1 | tail -16
done
```
