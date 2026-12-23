# 早期汽车 · 车壳、轮胎与布篷

[独立交互](preview/solo.wav)与[跑动混音](preview/run.wav)共用[同一个演示场景](scene.js)，通过游戏的运动、气浪、落地与 Web Audio 混音逻辑录制。演示移除了无关街景，最后特意集中放置八辆车验证密集触发。游戏仍按原有街区规则生成车辆。

| 时间（秒） | 动作与听点 |
| --- | --- |
| 0.30 / 1.05 / 1.80 | 54 km/h，依次碰到前保险杠、车尾备胎和布篷。听门闩的脆响、轮胎的闷响和布面拍击。 |
| 2.55 | 55 km/h，车身轻移，原来的材质声上叠入悬挂回摆。 |
| 3.60 / 5.00 | 110 km/h 横滑，165 km/h 侧翻。后者在车侧实际触地时多一次短擦撞。 |
| 6.30 / 7.75 | 275 km/h 再撞已经翻倒的车，随后 550 km/h 重抛另一辆车。听两次落地的间隔和回弹。 |
| 9.40 / 10.70 | 0.85 马赫带动车篷和悬挂，1.1 马赫掀飞另一辆车。两次气浪来自不同方向。 |
| 12.30 / 14.20 | 110 马赫再起跑，先扫过一辆移动车，再扫过八辆车。跑动版加入起跑冲击、风声和街道脚步。 |

## 取材与调音

[原始素材](source/)保留新取的两份 Freesound CC0 预览文件。其余六份直接读取项目中已保留的 CC0 原件。[来源清单](sources.json)记录作者、下载数、原页、文件路径与 SHA-256。

- [coltures 的车门](https://freesound.org/people/coltures/sounds/262325/)取三次关门和锁舌，转轴段单独用于悬挂。[jerry.berumen 的旧车](https://freesound.org/people/jerry.berumen/sounds/511766/)只取 13 至 14.82 秒内的运转声，避开首尾说话声。掀飞时转速下滑，重抛时下滑幅度更大。
- [重门](https://freesound.org/people/kyles/sounds/406197/)、[金属碎件](https://freesound.org/people/SamsterBirdies/sounds/587443/)和[金属敲击](https://freesound.org/people/gristi/sounds/562198/)分开承担底盘重量、松动零件和轮圈。复听后压低了起飞时的金属尖响，落地的第二次撞击分别延迟 145、97、184 毫秒。
- [布料](https://freesound.org/people/CHallSmith/sounds/870601/)表现车篷，[路面摩擦](https://freesound.org/people/Magdaadga/sounds/420392/)与[手刹转向](https://freesound.org/people/audible-edge/sounds/76804/)表现短滑。调整了滑动尾音，给侧翻落点留出空间。补入合成的低频车架共鸣和短风压。

## 接入与验证

共 13 组、32 条变化，游戏使用 20 kHz 单声道 16 位 PCM。轻碰与轻推共享 220 毫秒间隔，轮胎横滑沿用 210 毫秒间隔。已翻倒的车不会重复触发轮胎滑动和车侧落地声。减少动态效果时跟随实际滑动姿态。低于掀飞速度的气浪从 0.33 马赫以上开始带动车身，持续经过只响一次，离开 420 毫秒后可以再次触发。

正撞和气浪沿用车辆的 85 / 120 毫秒间隔。侧翻档及以上的正撞与气浪掀飞共用车辆连续触发计数，210 毫秒内的第 3、5、8 次分别开启 60、112、166 毫秒的附加层，全局共用九个声部。车身摇晃、滑动与落点均不额外计数。车侧与整车落地共用车辆双声部，同帧取最强，间隔 110 毫秒，恢复 440 毫秒，90 米外静音。落水沿用水面入水声。

两版均为 16.5 秒、48 kHz、24 位立体声。FFmpeg 实测均为 −25.0 LUFS，独立版真峰值 −7.2 dBTP，跑动版 −5.9 dBTP。仅对试听副本匹配响度。游戏混音输出在匹配前分别为 −22.62 和 −22.05 LUFS。

在项目根目录使用已配置的 sound 环境复现。脚本会先核对原始文件散列值。

```sh
~/.codex/skill-envs/sound-full-py312/bin/python docs/audio/motorcar/prepare.py
node scripts/preview-interaction.mjs docs/audio/motorcar solo
node scripts/preview-interaction.mjs docs/audio/motorcar run
node --test tests/motorcar.test.js tests/motorcar-sound.test.js tests/contacts.test.js tests/footsteps.test.js
```
