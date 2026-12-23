# 《马赫冲驰》突破音效试听

优先试听 A。当前「超高速」的提示音在开头 10 毫秒内达到最大能量，约 0.15 秒后已下降 20 dB。镜头在突破前 0.32 秒开始蓄力，突破后约 0.095 秒达到峰值。如果从蓄力开始播放 A，高频先扫过，低频紧接着落下。当前游戏仍使用原有声音。

| 候选 | 适用时机 | 时长 | LUFS-I | dBTP | 来源 |
| --- | --- | ---: | ---: | ---: | --- |
| [A 破空加速](preview/A-quick-zoom.wav) | 进入超高速，兼顾蓄力和爆发 | 1.22 秒 | −19.0 | −8.3 | [Mixkit · Quick zoom impact](https://assets.mixkit.co/active_storage/sfx/772/772-preview.mp3) |
| [B 能量涌升](preview/B-sci-fi-power.wav) | 蓄力更久的科幻变速镜头 | 1.70 秒 | −19.0 | −6.5 | [Mixkit · Sci Fi power](https://assets.mixkit.co/active_storage/sfx/3184/3184-preview.mp3) |
| [C 电能冲击波](preview/C-electric-shockwave.wav) | 跨越光速，低频爆发后留出较长余韵 | 4.20 秒 | −18.8 | −4.8 | [Mixkit · Heavy electric shockwave impact](https://assets.mixkit.co/active_storage/sfx/2599/2599-preview.mp3) |
| [D 瞬间跃迁](preview/D-sci-fi-gateway.wav) | 突破时直接触发，强拍靠前 | 1.13 秒 | −19.0 | −4.1 | [Freesound · Bachsambora · Sci-Fi Gateway](https://freesound.org/people/Bachsambora/sounds/752034/) |

D 的检索缓存标为 CC0，记录下载 1,049 次，评分 4.7/5（43 次）。A、B、C 来自 Mixkit，见 [Mixkit 素材许可](https://mixkit.co/license/)。原始下载文件在 source 目录，D 保存的是高质量 MP3 预览。

在项目根目录用 `sh docs/audio/breakthrough/audition.sh` 重制试听文件，需要 FFmpeg。保留 A、D 全段，B 从 1.70 秒处去除尾部静音，C 略去前 2.45 秒的低电平引子。试听均为 48 kHz、24 位、双声道。以 `ffmpeg -i 文件名 -af ebur128=peak=true -f null -` 复测。另见[下载来源、切点、响度及单声道检查](measurements.json)。选取依据为描述、分频能量和游戏画面时间点，未经人工听审。
