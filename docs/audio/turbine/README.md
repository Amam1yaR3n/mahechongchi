# 马赫冲驰 · 风力发电机破坏试听

## 已接入 D · 接缝崩开

[9 秒有声实机预览](preview/D-game.mp4) · [游戏混音](preview/D-game.wav) · [单听风机](preview/D-turbine.wav)

前 3 秒正面撞上海上风机，约 1.03 秒塔筒受撞。3 至 6 秒从侧面看气浪掀飞叶片和轮毂、折断塔筒，4.23 秒第一块残件落水。最后 3 秒切到沙丘，7.33 秒开始落地。后两个镜头固定在侧面，便于对照破坏顺序。两段 WAV 从同一组游戏操作导出，单听版只保留风机声部。两版分别匹配试听响度，游戏内相对音量以混音版为准。

### 塔筒调音

[同节奏试听](alternatives/preview/installed.wav) · [第二轮选材](alternatives/README.md) · [旧版 A 音库](archive/A-turbine-hits.pcm) · [旧版实机](preview/A-game.mp4)

两条 880 毫秒塔筒录音去掉了原先的钢梁长滑音。将候选 D 的第一下金属撞击降低 1.5 dB，第二下卡扣在两个变体中分别安排在 154 和 164 毫秒。约 280 毫秒接缝崩开，随后快速收掉碎金属声，给残件落点留出空间。其他五组共十条采样与旧版逐字节一致。两次分别模拟同帧 12 次正撞、12 次气浪破坏，风机声部经游戏总线输出，单声道真峰值 −2.9 dBTP。

### 游戏内的触发与混音

- 低速撞停只响一下空心钢管声。直接撞断时，按首先碰到的塔身、轮毂或叶片选择起音，叠加卡扣松脱与接缝断裂声。
- 气浪按实际脱落的部件触发，各阶段可重叠。塔筒受力后约 0.28 秒响起接缝断裂声。海面奔跑时，踏水声在破坏瞬间短暂降低，约 0.55 秒恢复。
- 残件按接触点地表选落水或落地声，随玩家朝向和距离调整声像与音量。90 个场景单位外不播放。同一帧保留最明显的落点，两次至少相隔 0.16 秒，1.15 秒内最多两声。松手后残件仍能落地发声。

在本目录运行 `python3 -B prepare.py`，从[塔筒录音](alternatives/sources.json)和[其他部件录音](sources.json)重建 [游戏音频](../../../src/turbine-hits.pcm)。[制作脚本](prepare.py)先校验源文件，再分层裁剪、变速、调节增益，略微削减 3.35 kHz 附近的金属尖响，淡化边界。六组各两条变体，顺序为撞击、叶片、轮毂、塔筒、落地、落水，每条依次为 320、540、620、880、680、820 毫秒。输出 24 kHz 单声道 16 位小端 PCM，共 370560 字节。逻辑见[碰撞和落点](../../../src/turbine.js)与[音效播放](../../../src/effects.js)。

### 实机试听检验

在 Chrome 里固定三段现代起点和速度进度，以每秒 30 帧运行游戏和 WebGL 画面，使用 OfflineAudioContext 从游戏总线和风机声部分别导出。剪辑处短暂淡入淡出。使用 FFmpeg 两遍线性 loudnorm 匹配到约 −24 LUFS，再以 ebur128 复测。WAV 为 48 kHz 双声道 24 位，视频为 960 × 540、AAC 双声道。

| 成品 | 综合响度 LUFS-I | 真峰值 dBTP | 单声道 LUFS-I |
| --- | ---: | ---: | ---: |
| 游戏混音 WAV | -23.9 | -6.5 | -27.1 |
| 单听风机 WAV | -23.6 | -7.2 | -26.7 |
| 实机预览 MP4 | -24.0 | -7.0 | -27.1 |

## 初选试听

三版放在相同时间线上，画面取自[项目半速演示](../../speed/turbine.mp4)，将 474 帧按每秒 60 帧还原为 7.9 秒。配音按画面手工标记，保留风机、入水和落地声，省去角色、环境和其他物体的声音。

| 候选 | 10.2 秒试听 | 7.9 秒配画 | 重点 |
| --- | --- | --- | --- |
| A 钢梁扭断 | [WAV](preview/A.wav) | [MP4](preview/A.mp4) | 钢材受力、接缝撕开、空心筒身震动。适合突出先弯后断的动作 |
| B 重型倾覆 | [WAV](preview/B.wav) | [MP4](preview/B.mp4) | 加重扇叶切风、低沉弯折与重物冲击。适合突出高速掀翻整机的力量 |
| C 脆裂飞散 | [WAV](preview/C.wav) | [MP4](preview/C.mp4) | 轮毂带短促金属响，塔筒分离伴随零件散落。适合连续破坏 |

## 动作顺序

WAV 前 2.3 秒专供辨别部件，0.22 秒叶片甩脱，1.25 秒轮毂脱开。随后为视频原速配音，两种文件的动作对应如下。

| 动作 | WAV 起点 | MP4 起点 |
| --- | ---: | ---: |
| 正面撞塔 | 3.77 秒 | 1.47 秒 |
| 气浪拆解海上风机 | 5.15 秒 | 2.85 秒 |
| 残件分批入水 | 5.70 秒 | 3.40 秒 |
| 气浪拆解沙丘风机 | 8.12 秒 | 5.82 秒 |
| 残件砸进沙地 | 8.68 秒 | 6.38 秒 |

[游戏逻辑](../../../src/turbine.js)中，气浪从 1、3、8 马赫起分别可扯下叶片、掀飞轮毂、折断塔筒，实际破坏程度还取决于距离。塔筒先绕底座倾斜 0.28 秒，三段再分离。试听中保留这段受力声，并以靠近观察者的两次落点为主。

## 制作与检验

在本目录用 Python 3.12.16、FFmpeg 7.0 和 ffprobe 运行 `python3 render.py`。脚本核对素材 SHA-256，按事件剪辑、变速、调节增益和声像、滤波、淡入淡出，混合到浮点 WAV。只对总混音做两遍线性响度匹配，目标 −24 LUFS-I。交付 WAV 为 48 kHz、24 位双声道，配画采用 AAC 224 kb/s。以 `ebur128=peak=true` 复测成品，单声道下混取左右各一半。脚本也检查时长、帧数和各动作窗口内的信号。

| 版本 | WAV LUFS-I | WAV dBTP | 单声道 LUFS-I | MP4 LUFS-I | MP4 dBTP |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | -24.1 | -7.7 | -27.2 | -23.5 | -7.7 |
| B | -24.2 | -6.5 | -27.2 | -23.3 | -6.5 |
| C | -24.2 | -7.9 | -27.3 | -23.5 | -7.9 |

## 素材

[检索与测量记录](sources.json)包含 25 条 Freesound CC0 素材的作者、地址、格式、响度与校验值。source 内保留下载的 HQ MP3，试听文件单独放在 preview。使用 Whitelee 风场的实录表现叶片和塔体，以竹材脆断拟音模拟叶片断开，以钢梁、金属门、管件等录音拟制破坏动作。下表为实际采用的素材及检索时的数据。

| 录音 | 作者 | 下载与评分（票数） | 候选 |
| --- | --- | --- | --- |
| [SnappingBamboo.aif](https://freesound.org/people/klakmart/sounds/108274/) | klakmart | ↓1151 ★4.8(11) | A、B、C |
| [windfarm turbine](https://freesound.org/people/Andy_Gardner/sounds/132720/) | Andy_Gardner | ↓631 ★4.4(9) | A、B、C |
| [wind turbine blades](https://freesound.org/people/Andy_Gardner/sounds/132724/) | Andy_Gardner | ↓4183 ★4.5(33) | A、B、C |
| [Door Smash 3](https://freesound.org/people/qubodup/sounds/218888/) | qubodup | ↓2833 ★4.4(27) | A、B、C |
| [ANI Big Pipe Hit](https://freesound.org/people/ani_music/sounds/244983/) | ani_music | ↓7129 ★4.6(61) | A、B、C |
| [Metal_Crash.wav](https://freesound.org/people/Feedbackdesignz/sounds/245714/) | Feedbackdesignz | ↓1592 ★4.6(12) | A、B、C |
| [door metal big heavy close kinda slam thud echo offmic.wav](https://freesound.org/people/kyles/sounds/406197/) | kyles | ↓6084 ★4.7(62) | A |
| [Short Whoosh, 13x](https://freesound.org/people/Kinoton/sounds/427979/) | Kinoton | ↓4454 ★4.8(74) | A、B、C |
| [Big Water Splash](https://freesound.org/people/qubodup/sounds/442773/) | qubodup | ↓16440 ★4.7(199) | A、B、C |
| [Watersplash](https://freesound.org/people/Sheyvan/sounds/469608/) | Sheyvan | ↓4267 ★4.8(50) | A、B、C |
| [Metallic Noise.wav](https://freesound.org/people/RutgerMuller/sounds/51044/) | RutgerMuller | ↓6636 ★4.4(59) | A、B、C |
| [impact-stone-heavy.wav](https://freesound.org/people/kasparsj/sounds/513694/) | kasparsj | ↓1129 ★4.8(21) | A、B、C |
| [Metal Hit](https://freesound.org/people/NachtmahrTV/sounds/556708/) | NachtmahrTV | ↓1426 ★3.7(12) | C |
| [Bending Metal](https://freesound.org/people/NachtmahrTV/sounds/556714/) | NachtmahrTV | ↓3082 ★4.8(42) | B |
| [snd_metal_smash.wav](https://freesound.org/people/gristi/sounds/562198/) | gristi | ↓2218 ★4.9(32) | C |
| [Metal Door Slam Heavy Reverb 1](https://freesound.org/people/Sheyvan/sounds/570004/) | Sheyvan | ↓345 ★4.9(7) | C |
| [Scrap metal dropping / crashing](https://freesound.org/people/SamsterBirdies/sounds/587443/) | SamsterBirdies | ↓7791 ★4.7(141) | B、C |
| [S35-22 Steel girders wrench and tear; creaking metal.wav](https://freesound.org/people/craigsmith/sounds/675486/) | craigsmith | ↓356 ★5.0(10) | A、B |
| [Heavy Whoosh](https://freesound.org/people/SoundBiterSFX/sounds/730959/) | SoundBiterSFX | ↓1324 ★4.8(26) | B |
