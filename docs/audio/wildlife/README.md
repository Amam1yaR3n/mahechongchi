# 猛犸象、长颈恐龙、海龙与翼龙

[湖区连续触发试听](preview/lake.wav)（6 秒，立体声，真峰值 −9.8 dBTP）。Chrome 离线运行游戏的物理与 Web Audio 混音，保留风声、翼龙和海龙，关闭脚步、其他破坏声和环境叫声，便于听清动作。恐龙时代从 x = 0、z = −14620 出发，固定进度 325 秒，沿负 Z 方向移动 107 帧后停下，每秒 60 帧。10 只翼龙和 2 条海龙共触发 24 次事件。

- 0.35 秒，四只翼龙同时受力。0.53 秒和 1.48 秒，两条海龙先后破水。
- 2.17 秒开始有翼龙恢复飞行。2.43 秒第一条海龙头部入水。2.77 秒近处翼龙展翼。3.47 秒第二条海龙腹部拍水。

## 单项试听

每段按 0.18、1.75、3.32 秒排列第一条变化音，依次为正撞、气压掀飞和回落或恢复飞行。正撞和掀飞是两种不同的受力方式。实际回落时间取决于飞行轨迹。所有试听均为 48 kHz、24 位 WAV，整段响度统一为 −25 LUFS。游戏内按实际距离和体型混音。

| 试听 | 正撞 | 气压 | 回落或恢复 | 真峰值 dBTP |
|---|---|---|---|---:|
| [猛犸象](preview/mammoth.wav) | 闷击、鼻腔短哼 | 雪粉与象鸣 | 压实积雪后滑动 | −6.5 |
| [长颈恐龙](preview/sauropod.wav) | 低沉喉音与撞击 | 长鸣与枝叶摩擦 | 躯干先落，头尾随后触地 | −6.2 |
| [海龙](preview/marine.wav) | 湿拍与短嘶 | 水花后掠与嘶鸣 | 腹部拍水 | −6.3 |
| [翼龙](preview/pterosaur.wav) | 翼膜受击与短叫 | 翻滚时急促拍翼 | 展翼拉起、第二次振翅 | −4.3 |

海龙试听的后 5 秒还收录了 5.18 秒的头部入水、6.75 秒的侧身入水和 8.32 秒的低速避让下潜。海中和湖中的同种海龙共用录音。高速时头部或鳍可能先于身体中心接触水面，声音和水花共用首次入水事件。翼龙在偏航结束、开始恢复飞行时展翼，亚音速避让只保留较轻的恢复声。

[剑齿虎的撞停、警戒、掀飞和落地](../saber-cat/README.md)另有独立制作记录和试听。

## 接入与复核

- [注册表](../../../src/wildlife/sounds.js) 中这四种动物共 15 组动作，每组两条变化音。游戏使用 20 kHz、单声道、小端有符号 16 位 PCM。前 3 组按正撞、掀飞、回落排列，翼龙第 3 组为恢复飞行，海龙另有头部入水、侧身入水和下潜。
- [连续触发](../../../src/effects.js) 按物种分别计数，正撞和气压共用密度，回落或恢复另计。同一物种 210 毫秒内出现 3、5、8 次时依次增加一层。海龙的各类入水共用两个基础播放位置，额外声部随最强事件选音。体型影响力度，位置影响方向和距离。原有[环境叫声](../dinosaur/README.md)保持独立。
- [素材记录](sources.json) 记载 28 份实际使用的 Freesound CC0 素材以及 1 份未采用的候选。文件路径相对 docs/audio。原始 MP3 与试听分开保存，已有素材原地复用。下载量取自检索时的记录，包括[象鸣](https://freesound.org/people/bkyte/sounds/510490/)（2,277）、[身体落地](https://freesound.org/people/leonelmail/sounds/504626/)（16,964）、[入水](https://freesound.org/people/kyles/sounds/637823/)（3,064）和[展翼](https://freesound.org/people/_stubb/sounds/389634/)（12,395）。
- [配方](cues/) 按动作分别记录时长、目标电平和各层参数，成对数值对应两条变化音。[复核脚本](../giants/mix.py) 每次只接受一种动物，校验素材哈希后输出独立的 A、B 浮点试听与 PCM。以下命令从项目根目录运行。

```sh
review=$(mktemp -d)
python3 -B docs/audio/giants/mix.py --library wildlife marine "$review"
cmp "$review/marine.pcm" src/wildlife/marine.pcm
ffmpeg -nostats -i docs/audio/wildlife/preview/marine.wav -af ebur128=peak=true -f null -
node --test tests/wildlife-sounds.test.js
```
