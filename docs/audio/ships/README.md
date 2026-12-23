# 马赫冲驰 · 船只破坏试听

## 已接入游戏

[有声实机演示](preview/BAC-game.mp4) · [游戏混音](preview/BAC-game.wav) · [船声独奏](preview/BAC-ships.wav) · [专项试玩](../../../dist-debug/ships.html)

| 时间 | 船型与选音 | 每个镜头长 2.4 秒 |
| --- | --- | --- |
| 0–4.8 秒 | 02 蒸汽船 · B 重船倾覆 | 烟囱折断、整船解体。收低金属刮擦，保留船壳的低沉共鸣 |
| 4.8–12 秒 | 03 双桅红帆船 · A 船壳扭裂 | 撕帆、断桅、整船解体。减轻撕布的尖声，突出桅杆折裂和船板散开的先后 |
| 12–14.4 秒 | 10 普通小船 · C 脆裂飞散 | 船身断成两截。缩短木板碎裂和水花尾音 |

专项试玩默认从蒸汽船附近出发。暂停后在「船只试听」里选场景，按住直跑即可复现。九个场景包括三种船的正撞与气浪解体，以及单独折烟囱、撕帆和断桅。巨型集装箱货轮和龙舟沿用巨物系统。

正撞和气浪都根据船上剩余的部件发声。之前掉落的烟囱、撕开的帆和折断的桅杆不会重响。断件按实际落点和距离播放入水或落地声。破坏时稍微压低角色踏水和水墙的声音，随后平滑恢复。每种声音有两个版本，密集碰撞时限制同时播放的数量。

在本目录运行 `python3 -B prepare.py`，从[保留的录音](source/)校验授权和 SHA-256，复用[初选分层](render.py)，按[游戏音效配方](prepare.py)生成 [13 组共 26 段音效](../../../src/ship-hits.pcm)。格式为 20 kHz 单声道 16 位小端 PCM。游戏里由 Web Audio 控制声像和速度。重建音效后在项目根目录运行 `node build.mjs`。

实机演示使用固定路线和侧面镜头，隐藏界面。两份 WAV 来自同一次游戏模拟，分别录取总输出和船只声部。镜头切换处淡入 17 毫秒、淡出 48 毫秒。用 FFmpeg 7.0 的 `loudnorm=I=-24:LRA=18:TP=-3` 两遍线性匹配响度，导出 48 kHz 双声道 24 位 WAV。独奏相对混音多补偿约 3.3 dB，仅用于试听。用 `ebur128=peak=true` 复测，单声道各取左右声道一半。

| 文件 | 综合响度 LUFS | 真峰值 dBTP | 单声道 LUFS |
| --- | ---: | ---: | ---: |
| 游戏混音 WAV | -23.9 | -7.5 | -27.7 |
| 船声独奏 WAV | -23.7 | -5.6 | -27.6 |
| 游戏混音 MP4，960 × 540，30 fps | -24.0 | -7.9 | -27.8 |

## 初选试听

| 候选 | 试听 | 配画 | 选音方向 |
| --- | --- | --- | --- |
| A 船壳扭裂 | [WAV](preview/A.wav) | [MP4](preview/A.mp4) | 舷梯的受力声接船壳摩擦，厚布撕开后有余帆拍动，长桅和木板先后裂开 |
| B 重船倾覆 | [WAV](preview/B.wav) | [MP4](preview/B.mp4) | 更低的船身共鸣，叠加木船撞击拟音和入水气泡，强调大船重量 |
| C 脆裂飞散 | [WAV](preview/C.wav) | [MP4](preview/C.mp4) | 保留金属短响和木板碎裂的起音，缩短撕布和折桅的尾音 |

按船型连续比较 A、B、C，可分别听[蒸汽船](preview/steamer-ABC.wav)、[双桅红帆船](preview/red-sails-ABC.wav)、[普通小船](preview/boat-ABC.wav)。每版分别占 4.9、6.4、1.8 秒，保留成品中相同的音量和时间关系。

### 初选动作时间

剪自[蒸汽船](../../speed/steamer.mp4)、[双桅红帆船](../../speed/red-sails.mp4)和[物体交互](../../speed/interactions.mp4)的无声半速录像。逐帧选取六个镜头，恢复到游戏原速，按画面手工配音。只呈现船只破坏和断件触水，省去脚步、风声、音爆和角色水墙。

| 时间 | 画面和声音 |
| --- | --- |
| 0–2.4 秒 | 烟囱分两段脱落，两次入水由近到远 |
| 2.4–4.9 秒 | 蒸汽船解体，船壳扭曲后两半拍进水里 |
| 4.9–6.4 秒 | 双帆局部撕开，余布拍动 |
| 6.4–8.8 秒 | 双桅折断，长杆拍水溅开 |
| 8.8–11.3 秒 | 红帆船从中段破裂，木板和断桅入水 |
| 11.3–13.1 秒 | 小船前后分开，较轻的两次水花 |

三个帆船镜头是独立示例，每次从完整帆面开始。按[破坏逻辑](../../../src/ship.js)，已破的帆不会再撕一次，普通小船的桅杆随半船翻转。轻摇不触发破坏声。

### 初选制作与检验

在本目录运行 `python3 -B render.py`。使用 Python 3.12.16 与 FFmpeg 7.0，按[制作脚本](render.py)分层裁切、变速、滤波和调节声像，用浮点混音保留余量。只对三份完整混音做两遍线性 loudnorm 响度匹配。导出 48 kHz 双声道 24 位 WAV 和 960 × 540、60 fps、AAC 双声道的 MP4。以 `ebur128=peak=true` 复测，单声道各取左右声道一半。脚本核对源文件校验值、帧数、成品时长、镜头切点和各动作窗口内的信号。

| 版本 | WAV LUFS-I | WAV dBTP | 单声道 LUFS-I | MP4 LUFS-I | MP4 dBTP | MP4 单声道 LUFS-I |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A | -23.8 | -7.5 | -26.8 | -23.8 | -7.5 | -26.8 |
| B | -23.7 | -6.0 | -26.8 | -23.7 | -6.0 | -26.9 |
| C | -23.7 | -4.2 | -26.8 | -23.7 | -4.3 | -26.9 |

## 音源

[检索与测量记录](sources.json)包含 27 段标为 CC0 的 Freesound HQ MP3，保留在 source，试听文件单独放在 preview。下列 20 段用于配音，包含实录与拟音。下载量和评分为检索时数据。

| 素材 | 作者 | 下载与评分（票数） | 采用版本 |
| --- | --- | --- | --- |
| [cloth_ripping.wav](https://freesound.org/people/reg7783/sounds/133440/) | reg7783 | ↓7644 ★4.8(99) | A、B、C |
| [Crushed Can.wav](https://freesound.org/people/husky70/sounds/157300/) | husky70 | ↓1885 ★4.8(17) | A、C |
| [waterFLOSH.wav](https://freesound.org/people/PPWEISS/sounds/161717/) | PPWEISS | ↓2012 ★4.7(31) | A、B、C |
| [Wooden Ship Break](https://freesound.org/people/Kodack/sounds/257752/) | Kodack | ↓5386 ★4.4(38) | B |
| [jump into water splash sound.wav](https://freesound.org/people/NIkhill%20Kumar/sounds/320330/) | NIkhill Kumar | ↓14379 ★4.7(123) | A、B、C |
| [Wood crack](https://freesound.org/people/Diramus/sounds/351422/) | Diramus | ↓2424 ★4.6(35) | A、B、C |
| [Metal creaking.WAV](https://freesound.org/people/DDT197/sounds/445778/) | DDT197 | ↓437 ★5.0(3) | C |
| [Wood-break-stress.wav](https://freesound.org/people/audioninja001/sounds/467014/) | audioninja001 | ↓2069 ★4.9(39) | A、B、C |
| [Foley_Impact_Stone_Water_01.wav](https://freesound.org/people/Nox_Sound/sounds/479071/) | Nox_Sound | ↓634 ★5.0(15) | A、B、C |
| [liner gangplank groaning.WAV](https://freesound.org/people/phonoflora/sounds/500008/) | phonoflora | ↓488 ★5.0(12) | A、B |
| [265.wav](https://freesound.org/people/fiezewarthog/sounds/504921/) | fiezewarthog | ↓434 ★4.3(3) | A、C |
| [Water Impact](https://freesound.org/people/Kastenfrosch/sounds/521950/) | Kastenfrosch | ↓536 ★4.4(14) | A、B、C |
| [5 meters dive.wav](https://freesound.org/people/bruno.auzet/sounds/529794/) | bruno.auzet | ↓4851 ★4.8(76) | A、B、C |
| [Deep Metal Hull Scrape.mp3](https://freesound.org/people/belanhud/sounds/543627/) | belanhud | ↓631 ★5.0(14) | A、B |
| [Wood, banging, breaking (2012).wav](https://freesound.org/people/TRP/sounds/616858/) | TRP | ↓832 ★4.8(15) | A、B、C |
| [Destruction_misc1.wav](https://freesound.org/people/AirwaveXV/sounds/705629/) | AirwaveXV | ↓1145 ★4.7(30) | B |
| [Loud Bang Crashing Metal Chunk Dropped in Metal Dumpster](https://freesound.org/people/qubodup/sounds/859154/) | qubodup | ↓582 ★4.5(13) | A、B、C |
| [Flag Rustle 1, Foley, Close, Active](https://freesound.org/people/CHallSmith/sounds/870601/) | CHallSmith | ↓56 ★- | A、B、C |
| [WOODBrk_Layered Cracking Thin Plywood Board Splinters x 7](https://freesound.org/people/harrisonlace/sounds/873248/) | harrisonlace | ↓281 ★4.6(7) | A、C |
| [Fabric Rip.wav](https://freesound.org/people/fotoshop/sounds/93346/) | fotoshop | ↓4054 ★4.5(52) | A、B、C |
