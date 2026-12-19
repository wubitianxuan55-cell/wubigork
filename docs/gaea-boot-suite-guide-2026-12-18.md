# Gaea 开机动画：dsh-boot-suite 设置与更换手册

> 适用日期：2026-12-18
> 当前插件：`dsh-boot-suite@2.16.19`（当日 npm `latest`）
> 当前 Gaea 片头：`Gaea · 初醒`，8.04 秒 / 16:9 / 1920×1088 / H.264 / 24 fps / AAC 48kHz 立体声
> 当前成片来源：Gaea 本机 RPC → xAI `grok-imagine-video-1.5` 画面 + 本机 Breeze-TTS-2 `char_artistic` 沉稳叙事男声
> 手机竖屏片：同一条通道出的 9:16 版，随鸿蒙壳打包（`tools/gaea-mobile-shell/boot/boot-film.mp4`），来历见 §8.5

这份文档是以后升级插件、重生成片头、只换视频或回退时的操作底稿。先看「当前状态」和「文件在哪」，真正动手时按「更换片头」八步走。

---

## 1. 当前结论

- 开机动画已经从旧 `dsh-boot-video` 切到 **`dsh-boot-suite@2.16.19`**。依赖与 `dsh.profile.bundles` 只保留新版，两套不得并存。
- 新版仍按上游包原样使用：**不改 `home/profiles/web/node_modules/dsh-boot-suite/`，也不并进 `gaea-desktop`**。
- 当前 Gaea 的两幕默认值已覆盖成单幕：第一幕 `custom-mxt3h8mr`（设置页显示名 `Gaea · 初醒 · 本地`），第二幕置空。默认「暖白档案」与「鲸鱼娘」都不会再播。
- 当前视频内嵌本机 Breeze-TTS-2 的沉稳叙事男声 `char_artistic`，按“宣言—品牌—主张”三段式念品牌启动词，`act1VideoSound=true`；套件自己的浏览器 TTS、界面音效、底噪和自备 BGM 仍关闭。保留 `SKIP` / `Esc` 跳过。
- 片头文件已经由插件自己的导入接口复制进数据家 `home/startup-templates/`，因此以后升级或重装 npm 包不会冲掉它。
- 成片不是手写网页动画。画面由 **Gaea 调用本机 xAI 订阅**生成；Gaea 只负责提交、轮询、下载、落盘，套件只负责首屏注入与播放。

---

## 2. 当前片头与证据

| 项目 | 当前值 |
|---|---|
| 展示名 | `Gaea · 初醒` |
| 用户模板 id | `custom-mxt3h8mr` |
| 模板文件 | `home/startup-templates/custom-mxt3h8mr/template.json` |
| 当前播放的品牌男声成片 | `home/startup-templates/custom-mxt3h8mr/assets/import-mxt3h8mr-brand-voice.mp4` |
| 上一版明亮女声成片 | `home/startup-templates/custom-mxt3h8mr/assets/import-mxt3h8mr-breeze-voice.mp4` |
| xAI orion 有声成片 | `home/startup-templates/custom-mxt3h8mr/assets/import-mxt3h8mr-voice.mp4` |
| 静音画面母版 | `home/startup-templates/custom-mxt3h8mr/assets/import-mxt3h8mr.mp4` |
| Gaea 原始落盘 | `home/storages/gaea-dream/videos/video-20261218-223404-zqdx4w.mp4` |
| Gaea 视频索引 | `home/storages/gaea-dream/videos.json` |
| Gaea 当前原始品牌旁白 | `home/storages/gaea-dream/audio/speech-20261218-230043-vgsfaa.wav` |
| 上一版明亮女声原始旁白 | `home/storages/gaea-dream/audio/speech-20261218-225602-02vhzs.wav` |
| xAI 原始旁白 | `home/storages/gaea-dream/audio/speech-20261218-225054-yf8xo3.mp3` |
| 旁白来源索引 | `home/storages/gaea-dream/speech.json` |
| 当前混音后的 8.04 秒音轨 | `home/storages/gaea-boot-suite/voice/gaea-awakening-breeze-brand-male-20261218.wav` |
| xAI 模型 | `grok-imagine-video-1.5` |
| xAI request id | `00f35b91-dc29-9eb9-b0cd-599e42a0b229` |
| 生成耗时 | 约 50 秒轮询到 `done`，Gaea 随后自动下载落盘 |
| 文件大小 | 有声成片 12,598,083 bytes（约 12.0 MiB）；静音母版 12,484,170 bytes |
| 画面规格 | H.264、1920×1088、24 fps、8.041667 秒；有声版只取主画面流，去掉 MJPEG 辅流 |
| 音频规格 | AAC、48kHz、双声道、约 181kbps；本机沉稳叙事男声，最终综合响度约 −18.6 LUFS |
| 静音母版 SHA-256 | `250958b6e960f5a13ff466df62a16c2daad83f3dd3430702961c7c24b7659064` |
| 有声成片 SHA-256 | `5837a7ade4cb92154d0ede8e9259d7ebf76de5888ef99a9532b316aa628d467f` |
| 派生关系 | 画面流 `-c:v copy` 原样复制；补入 Gaea 调本机 Breeze-TTS-2 `char_artistic` 得到的品牌旁白，不重画一帧 |

故事：深海近黑底中，一枚琥珀色光种聚起钴蓝与海玻璃青的液态光，凝成透明玻璃质感的螺旋 G 与微光星轨；中段化成晨光、水平线与静水倒影，最后完整落成居中的 `GAEA` 字标。全片只有这四个字母，没有乱码、字幕或额外商标。

品牌启动词：`每一个世界都始于一个念头。盖亚。让想象成为世界。` 第一句于约 0.66 秒进入、3.44 秒收住；留白后品牌名在约 4.28 秒出现；最后的主张沿着字标成形段推进，约 7.63 秒沉稳收束。原始声音为 Gaea 调本机 Breeze-TTS-2、`char_artistic`、24kHz/16bit 单声道 WAV，共 7.04 秒；只轻修剪约 0.06 秒边缘静默，整体延后 0.65 秒。混音做 55Hz 高通、−1.6dB 电平和 48kHz 双声道 AAC 封装，不变速、不变调、不改写语音内容。

真机证据在 `.gaea/work/boot-review/`：

- `live-early.png`：首屏实际播放中的玻璃 G；
- `live-glass.png`：G 向晨光水面过渡；
- `live-orbit.png`：最终 GAEA 字标；
- `live-main.png`：片头退场后的 Gaea 主界面；
- `candidate-1-contact.png`、`candidate-1-end.png`：成片抽帧复核。

---

## 3. 文件地图：哪些会随升级丢，哪些不会

| 路径 | 用途 | 升级 npm 包会覆盖吗 |
|---|---|---|
| `home/profiles/web/package.json` | 精确钉 `dsh-boot-suite: 2.16.19`，并列入 `dsh.profile.bundles` | 仓库配置，故意升级时才改 |
| `home/profiles/web/pnpm-lock.yaml` | 锁版本与完整性 | 由 pnpm 改 |
| `home/profiles/web/node_modules/dsh-boot-suite/` | 上游代码、内置模板、素材 | **会，视为只读，不在这里放 Gaea 素材** |
| `home/profiles/web/cordis.patch.yml` | 插件行/profile 级覆盖；当前不写 boot-suite 启用行 | 仓库配置 |
| `home/dsh-startup.json` | 套件实际设置（完整归一化快照） | **不会**；在 DSH_HOME 数据家 |
| `home/startup-templates/<id>/` | 用户导入动画/自建模板，优先于同 id 内置模板 | **不会** |
| `home/startup-music/` | 用户自备 BGM（当前不用） | **不会** |
| `home/storages/gaea-dream/videos/` | Gaea 调 xAI 得到的原始成片 | **不会** |
| `home/storages/gaea-dream/videos.json` | 原始成片提示词、模型、request id、参数 | **不会** |
| `home/chat-wallpaper.json` | 同一个套件的聊天背景半边（当前明确关闭底图） | **不会** |
| `home/boot-suite-diag.log` | 上游插件首屏/壁纸诊断 | 运行日志，可轮转 |
| `home/storages/gaea-boot-suite/backups/20261218-gaea-awakening/` | 本文落盘时保存的设置与模板快照 | 手工备份 |

当前 profile 位置：

```text
home/profiles/web/node_modules/dsh-boot-suite/
  lib/host-startup.js    宿主管：/dsh-startup/*、首屏注入、配置与导入
  lib/host-wallpaper.js  聊天背景宿主管：/chat-wallpaper/*
  lib/client.js          设置页、聊天背景 UI、客户端自举
  lib/splash.js          开机动画运行时：v1 分幕、v2 时间线、iframe 模板
  lib/splash.css         运行时与时间线样式
  templates/<id>/        内置模板
  tools/                 上游急救/回滚/备份脚本
```

---

## 4. 当前开机设置（已保存）

完整原文在 `home/dsh-startup.json`。下表只分组说明实际值；未列出的休眠默认项仍会被该文件完整保存。

### 4.1 当前生效

| 组 | 字段 | 当前值 | 含义 |
|---|---|---:|---|
| 播放 | `enabled` | `true` | 启用首屏接管 |
| 播放 | `mode` | `session` | 每个浏览器会话一次；其他选项 `daily`、`always` |
| 播放 | `speed` | `1` | 原速；范围 0.35–3 |
| 视觉 | `theme` | `dark` | 深色根底，避免视频加载前闪白 |
| 模板 | `template` | `custom-mxt3h8mr` | 第一幕：`Gaea · 初醒` |
| 模板 | `act2` | `""` | 第一幕结束直接退场，不播第二幕 |
| 视频声 | `act1VideoSound` | `true` | 播放内嵌的 Breeze `char_artistic` 品牌启动旁白 |
| 视频声 | `act2VideoSound` | `false` | 第二幕未启用，保留关闭 |
| 交互 | `requireInteraction` | `false` | 不等待点击；此字段主要服务 v1 分幕模板 |
| 交互 | `allowSkip` | `true` | 保留跳过入口与 `Esc` 跳过 |
| 交互 | `sound` | `false` | 不生成 WebAudio 界面音效 |
| 交互 | `bedNoise` | `false` | 不铺硬盘嗡鸣底噪 |
| 语音 | `voice` | `false` | 不启用浏览器 TTS |
| 语音 | `voiceCue` | `false` | 不播报前提示音 |
| BGM | `bgmEnabled` | `false` | 不播自备音乐 |
| BGM | `bgmFile` / `bgmFile2` | `""` / `""` | 没有选曲 |
| 转场 | `transitionIn` | `dissolve` | 黑幕到第一幕交叉进入；当前片源本身也从近黑起，不会先闪亮 |
| 转场 | `transitionJoin` | `dissolve` | 无第二幕，不参与当前播放 |
| 转场 | `transitionOut` | `dissolve` | 8.04 秒后与 Gaea 主界面叠化 |
| 转场 | `transitionMs` | `600` | 200–2000ms |
| 转场 | `transitionDir` | `left` | 只影响扫描线/推移，当前不生效 |
| 分类 | `hiddenTemplates` | `[]` | 没隐藏内置模板 |
| 分类 | `testTemplates` / `promotedTemplates` | `[]` / `[]` | 用户导入模板默认就在正式列表 |

### 4.2 休眠的默认值

这些字段仍在 `home/dsh-startup.json` 中，因为套件保存的是完整归一化快照；当前自定义视频模板不显示/不使用对应的档案暖白、语音和 BGM 控件。恢复另一套档案暖白模板前不要以为它们会自动变成理想值。

```text
soundVolume 0.5, voiceLang en, voiceName "", voiceRate 0.88, voicePitch 0.85,
voiceVolume 0.9, sfx audio, voiceSource asset, voicePack f, voiceFx robot,
voiceLead 240, welcomeDelay 550,
bigfishUsername "", bigfishTitle "", bigfishDesc "", bigfishForceEgg false,
bigfishVoiceFx none, bigfishVoiceVolume 50,
identity "JOYCE MOORE", identityId "0087", accessLevel "3",
brand1 DEEPSEEK, brand2 SYNTHESIZE INTELLIGENCE, brand3a HARNESS, brand3b OS,
orgZh 深度求索, orgEn DEEPSEEK, orgSub DEEPSEEK HARNESS,
welcomeBox DEEPSEEK HARNESS, footer POWERED BY DEEPSEEK,
accent #ff7500, glitchA #ff3b30, glitchB #2971b8,
bgmLoop true, bgm2Loop false, bgmDuck true, bgmVolume 0.5, bgmBpm 100,
bgmBeats1 16, bgmBeats2 32, bgm1Start 0, bgm2Start 0,
bgm1FadeIn 1, bgm1FadeOut 1, bgm2FadeIn 1, bgm2FadeOut 2,
bgmCrossfade 1200
```

---

## 5. `dsh-startup.json` 全字段字典

实际默认值来自 `lib/host-startup.js` 的 `DEFAULTS`；界面范围与宿主夹取范围不完全相同，表中以代码为准。

### 5.1 播放、模板与交互

| 字段 | 默认 | 合法值 / 范围 | 备注 |
|---|---:|---|---|
| `enabled` | `true` | bool | 总开关 |
| `mode` | `session` | `always` / `session` / `daily` | 每次打开 / 每浏览器会话一次 / 每天一次 |
| `theme` | `light` | `light` / `dark` | 模板可给自身配色；用户设置值优先规则见运行时 |
| `speed` | `1` | 0.35–3 | 上游参考片的时长提示约 27 秒，默认整套约 16 秒；当前导入片以原速最顺 |
| `requireInteraction` | `true` | bool | v1 分幕第 1、2 步是否等人确认；v2/视频通常不涉及 |
| `allowSkip` | `true` | bool | 跳过按钮与 Esc |
| `template` | `archive-warm` | 合法模板 id | **没有“不播放第一幕”**；空值归一化回内置档案暖白 |
| `act2` | `whale-girl-scan` | `""` 或模板 id | 空串才是不播第二幕；旧配置若完全缺该键，读取时特意按单幕处理 |
| `act1VideoSound` | `false` | bool | 第一幕视频原声；Gaea 当前覆盖为 `true`。自动播放受浏览器策略限制，被拦会回退静音 |
| `act2VideoSound` | `false` | bool | 第二幕视频原声 |
| `transitionIn` | `dissolve` | `dissolve/flash/glitch/scanline/slide/iris/black/none` | 第一幕入场 |
| `transitionJoin` | `dissolve` | 同上 | 两幕衔接 |
| `transitionOut` | `dissolve` | 同上 | 第二幕或单幕结束后退场 |
| `transitionMs` | `600` | 200–2000 | 三段共用 |
| `transitionDir` | `left` | `left/right/up/down` | 只给 `scanline` / `slide` |
| `hiddenTemplates` | `[]` | 合法 id 数组，最多 60 | 设置页“隐藏内置模板”的哨兵，不删安装包 |
| `testTemplates` | `[]` | 合法 id 数组，最多 200 | 归到“测试类模板”的 id |
| `promotedTemplates` | `[]` | 合法 id 数组，最多 200 | 从测试类放回正式列表的 id |

模板 id 规则：`^[a-z0-9][a-z0-9-]{0,39}$`。用户目录与内置目录同 id 时，用户目录优先。

### 5.2 声音、配音与音效

| 字段 | 默认 | 合法值 / 范围 | 备注 |
|---|---:|---|---|
| `sound` | `true` | bool | 代码实际默认；界面提示文案写“默认关闭”，以实际配置为准 |
| `soundVolume` | `0.5` | 0–1 | WebAudio 音效音量 |
| `bedNoise` | `false` | bool | 低频底噪 |
| `voice` | `true` | bool | 分幕/TTS 配音播报开关 |
| `voiceLang` | `en` | `en/zh/both` | 读屏回退语言 |
| `voiceName` | `""` | 字符串（最多 64） | 空 = 自动挑选 |
| `voiceRate` | `0.88` | 0.5–2 | 语速 |
| `voicePitch` | `0.85` | 0–2 | 音高 |
| `voiceVolume` | `0.9` | 0–1 | 配音音量 |
| `voiceCue` | `true` | bool | 播报前提示音 |
| `sfx` | `audio` | `audio/synth` | 真素材或现场合成 |
| `voiceSource` | `asset` | `asset/tts` | 优先素材或全 TTS |
| `voicePack` | `f` | 上游语音包 `f..k` | F=英文，其余为日文音色包；最终以 `/dsh-startup/voices` 清单为准 |
| `voiceFx` | `robot` | `none/ai-mech/robot/radio/oldtv/dark` | 叠加音色 |
| `voiceLead` | `240` | 宿主 0–1200；界面 0–800 | 提示音后留白 |
| `welcomeDelay` | `550` | 0–3000 | v1 终幕欢迎语延迟 |

### 5.3 档案暖白 / 大肥鱼专属（当前模板隐藏）

| 字段 | 默认 | 备注 |
|---|---:|---|
| `identity` / `identityId` / `accessLevel` | `JOYCE MOORE` / `0087` / `3` | 终端身份资料 / 欢迎语 |
| `brand1` / `brand2` | `DEEPSEEK` / `SYNTHESIZE INTELLIGENCE` | 左上主标题与副标题 |
| `brand3a` / `brand3b` | `HARNESS` / `OS` | 产品行 |
| `orgZh` / `orgEn` / `orgSub` | `深度求索` / `DEEPSEEK` / `DEEPSEEK HARNESS` | 黑幕字组 |
| `welcomeBox` / `footer` | `DEEPSEEK HARNESS` / `POWERED BY DEEPSEEK` | 终幕黑框与页脚 |
| `accent` / `glitchA` / `glitchB` | `#ff7500` / `#ff3b30` / `#2971b8` | 强调色与故障双色；必须 3/4/6/8 位十六进制 |
| `bigfishUsername` | `""` | iframe 大肥鱼连接用户名，最多 20 字符并过滤路径/Windows 非法字符 |
| `bigfishTitle` / `bigfishDesc` | `""` / `""` | 大肥鱼提示条文案 |
| `bigfishForceEgg` | `false` | 测试掉线彩蛋；别常开 |
| `bigfishVoiceFx` | `none` | `none/ai-mech/robot/radio/oldtv/dark` |
| `bigfishVoiceVolume` | `50` | 0–100，只作用模板自带配音 |

### 5.4 自备 BGM（当前关闭）

| 字段 | 默认 | 范围 / 含义 |
|---|---:|---|
| `bgmEnabled` | `false` | 总开关 |
| `bgmLoop` | `true` | 整首循环；关闭后 BPM/拍数/选段隐藏，整首只播一遍 |
| `bgmFile` / `bgmFile2` | `""` / `""` | 主曲 / 第二段换曲；第二段留空可沿用主曲 |
| `bgmVolume` | `0.5` | 0–1 |
| `bgmBpm` | `100` | 宿主 40–220；界面常用 60–180 |
| `bgmBeats1` / `bgmBeats2` | `16` / `32` | 宿主 4–128；时长 = 拍数 × 60 / BPM |
| `bgm1Start` / `bgm2Start` | `0` / `0` | 起点秒，宿主 0–7200 |
| `bgm1FadeIn` / `bgm1FadeOut` | `1` / `1` | 0–10 秒 |
| `bgm2FadeIn` / `bgm2FadeOut` | `1` / `2` | 0–10 秒 |
| `bgmCrossfade` | `1200` | 0–5000ms |
| `bgm2Loop` | `false` | 第二段是否循环 |
| `bgmDuck` | `true` | 配音时降低音乐 |

支持导入 mp3 / wav / ogg / m4a / aac / flac，单文件上限 100MB，只存本机 `home/startup-music/`。

---

## 6. 模板体系与导入行为

套件有三类启动模板：

1. **v1 分幕数据模板**：如 `archive-warm`、`deep-sonar`。`steps[]` 是文案/按钮/进度；运行时仍由 `splash.js` 画骨架。可含 1–24 幕。
2. **v2 时间线模板**：有 `layers[]` + `keyframes[]`；1280×720 逻辑舞台等比缩放。图层类型含文字、线、面板、进度、计数、地球、线描、字符粒子、视频、图片等，最多 60 层；关键帧每层最多 64 个。内置测试类模板多属这一类。
3. **iframe 模板**：`engine: "iframe"` + `entry`，由模板内部自己演。用户 iframe 会被加 sandbox；这与本次无关，本文片头是正常视频图层，不是 iframe。

导入动画由上游的 `POST /dsh-startup/import-animation?name=...&duration=...&width=...&height=...` 处理：

- 支持 mp4 / webm / gif / png / jpg / jpeg / webp；
- 宿主收原始二进制，单文件上限 **64MB**；
- 视频真实时长被客户端探测后以毫秒传入，范围夹在 1–60 秒；
- 宿主自动生成 `custom-<stamp>` 模板：黑底 panel + 视频 media 两层，**无需手写 JSON**；
- 文件落到 `home/startup-templates/<id>/assets/`，模板落到同目录 `template.json`；
- 用户模板默认归“正式模板”，设置页显示 `· 本地`；
- 在设置页删用户模板会删目录（不可恢复）；删内置模板只是写入 `hiddenTemplates`，可从“恢复已隐藏的内置模板”找回。

本次 `custom-mxt3h8mr` 就是上游导入接口生成后，仅补充了作者、许可、描述与 tags 的来源元数据；播放层本身未改。

---

## 7. 同一个包里的聊天背景半边

聊天背景与开机动画独立，配置文件是 `home/chat-wallpaper.json`。本次没有改它；当前明确关闭底图。

| 字段 | 当前值 | 含义 |
|---|---:|---|
| `image` | `__none__` | `__none__` 不要底图；`__default__` 内置默认；`__snowgirl__` 第二张内置；绝对路径为指定图 |
| `imageFit` | `cover` | `cover/contain` |
| `banner` | `""` | 矢量大字横幅，空为无 |
| `bannerOpacity` | `0.12` | 建议 0.08–0.25 |
| `veilLightA/B` | `rgba(253,250,254,.80)` / `rgba(250,247,253,.68)` | 浅色主题两层纱 |
| `sidebarLight` | `rgba(255,255,255,.78)` | 浅色侧栏填充 |
| `fallbackLight` | `#f7f1f8` | 浅色回落底 |
| `veilDarkA/B` | `rgba(8,10,16,.74)` / `rgba(6,8,14,.62)` | 深色主题两层纱 |
| `sidebarDark` | `rgba(22,24,32,.74)` | 深色侧栏填充 |
| `fallbackDark` | `#0b0d12` | 深色回落底 |
| `veilBlur` | `0` | 0–100，只模糊背景，不模糊文字 |
| `textShadow` | `false` | 只留单层 1px 阴影；长文性能优先时保持关闭 |
| `bgMode` | `image` | `image/video` |
| `videoMode` | `single` | `single/shuffle` |
| `videoId` | `""` | 当前循环视频 |
| `videoRoots` | `[]` | 额外视频目录 |
| `videoShuffleMinutes` | `0` | 0=每次启动随机；正数=每 N 分钟换 |
| `colorMode` | `color` | `color/mono` |

---

## 8. Gaea 本机 xAI 视频通道

### 8.1 为什么有这层

`grok-imagine-video-1.5` 不是普通聊天模型。Gaea 模型中心目录里早就能发现它，但绘梦原先只实现 `/images/generations`。本次在 `gaea-dream` 新增视频宿主通道，没有把 xAI 令牌交给外部脚本或写进配置：

- `plugins/gaea-dream/lib/video-gen.js`：官方异步协议、状态轮询、视频下载与容器判型；
- `plugins/gaea-dream/lib/video-runtime.js`：单槽作业、凭据解析、失败收场、落盘与 `videos.json`；
- `plugins/gaea-dream/lib/index.js`：`startVideoGeneration`、`getVideoProgress` 两个 RPC 端点；
- `plugins/gaea-dream/lib/binding.js`：`resolveEngineById` 显式解析 xAI 引擎，不改生图能力绑定。

凭据仍走既有 `resolveCredential(ctx, 'xai')`：本机 `home/xai-oauth.json` 的订阅访问令牌优先，其次凭据缝；**文档、日志、videos.json 均不存令牌**。

### 8.2 提交形状

```json
{
  "endpoint": "startVideoGeneration",
  "payload": {
    "engine": "xai",
    "model": "grok-imagine-video-1.5",
    "prompt": "完整视觉提示词",
    "duration": 8,
    "aspectRatio": "16:9",
    "resolution": "1080p",
    "generateAudio": false
  }
}
```

可选 `image`：公网 URL 或 png/jpeg/webp data URI，最多 20MB；带 `image` 时走首帧图生视频，不发送 `aspect_ratio`，画幅跟首帧。`getVideoProgress` 返回 `queued/submitting/pending/done/failed`、`requestId`、轮询次数、最终 `file/bytes` 与错误；默认每 5 秒查询、总预算 15 分钟。成片下载上限 512MB。

官方协议（2026-12-16 文档）：`POST /v1/videos/generations` → `request_id`，`GET /v1/videos/{request_id}` → `status`，`done` 后下载临时 `video.url`。模型 1.5 支持 1–15 秒、480p/720p/1080p 与 16:9 等画幅；本机目录旧的 `api.x.ai` 若明确 404/405，只在视频请求内回退官方新基址 `api.grok.com/v1`，不改全局引擎地址。

### 8.3 本次提示词的不可变来源

`home/storages/gaea-dream/videos.json` 已完整保存英文提示词与参数。关键约束：

- 原创、无人物/机器人/HUD/赛博堆砌；
- 近黑深海 → 琥珀光种 → 钴蓝/海玻璃青液态光 → 玻璃螺旋 G 与有机粒子星轨；
- 中段收成晨光水平线，展开为静水；
- 最后两秒规整为唯一屏上文字 `GAEA`，四字母必须精确；
- 8 秒、16:9、原生 1080p、无音轨。

以后要“换一版但保持同一品牌”，优先改故事、镜头与材质词，保留“唯一屏上文字精确为 GAEA”“无额外文字/水印/人物/HUD”“16:9 静音 8 秒”三条硬约束。xAI 偶尔会生成错字或重叠过渡，成片必须抽帧验收，不能只凭任务 `done`。

### 8.4 Gaea 配音通道与当前旁白

`speech-gen.js` / `speech-runtime.js` 给 Gaea 增加同步 `generateSpeech` RPC。`engine` 留空即跟随模型中心的 `capabilities.tts`；当前绑定是本地 `breeze/breeze-tts-2`：

```json
{
  "endpoint": "generateSpeech",
  "payload": {
    "text": "每一个世界都始于一个念头。盖亚。让想象成为世界。",
    "voiceId": "char_artistic",
    "language": "zh",
    "instructions": "国际科技品牌发布片旁白：低沉、沉稳、克制、从容而可信；有叙事分量，不像广告推销，不像动漫角色，不夸张；品牌名盖亚清晰、坚定、平静，句间留白。"
  }
}
```

本机 Breeze 实例为 `breeze-server.exe v0.1.6` + `breeze-tts-2-q8_0.gguf`，监听 8012；`GET /v1/voices` 当前有 36 条本地/克隆声线。当前选中的 `char_artistic` 描述“沉稳清晰的青年男性声线”，参考文本“旧物会说话，只是你们从来不听。坐吧，今天讲个长长的故事。”，天然偏叙事而不是广告叫卖。`gaea_bright_v1`（明亮青年女声）保留为上一版回退，但不再作为品牌启动声。

Breeze 请求走 `POST /v1/audio/speech`：`model=breeze-tts-2`、`input=文案`、`voice=音色 id`、`response_format=wav`；带 `instructions` 时以 `cfg_scale=2.5` 做语气执导。它没有数值语速参数，节奏由书面标点、语气执导和后期静默压缩控制。原始 WAV 与 `speech.json` 落 `home/storages/gaea-dream/`。

当前混音：Breeze 原声 7.04 秒，只轻剪约 0.06 秒边缘静默，+55Hz 高通、电平 −1.6dB、整体延后 0.65 秒，48kHz 双声道 WAV，尾部淡出；再以 `-c:v copy` 封入静音母版并编码 AAC 192k，最终综合响度约 −18.6 LUFS。当前模板 `media.src` 为 `import-mxt3h8mr-brand-voice.mp4`，`home/dsh-startup.json` 的 `act1VideoSound=true`。

`grok-tts` 没有删除：作为显式 `engine=xai` 的备用云端分支保留，旧版 `import-mxt3h8mr-voice.mp4` 与 orion 混合音轨也在备份中；当前不使用它，因为本机既有更强的 Gaea 专属声线。

浏览器注意：全新无痕环境若从无用户手势，Chromium 会拦未静音自动播；上游套件会安全降级静音保画面不卡。实测同一浏览器对 Gaea 地址点击一次后，下一次开机重放为 `muted=false`、音频流正常解码。日常已使用过的浏览器不受首次限制；全新环境首开若无声，是浏览器策略，不是音轨丢失。

### 8.5 手机竖屏片（2026-12-20 入库，壳 1.2.0 起随包）

手机壳不复用这部 16:9 的片（竖屏上只能居中缩放、上下大片黑边），单独出了一部
9:16 的竖屏片——同一条通道、同一个品牌故事：

| 项目 | 值 |
|---|---|
| 入库成片 | `tools/gaea-mobile-shell/boot/boot-film.mp4`（5,108,011 B，sha256 `f96e6e5ed87ccd3e0e62caeb31ed65131cf7efe5db4c259263979a9ee6e53ceb`） |
| 规格 | 8.04 秒 / 9:16 / 1088×1920 / H.264 约 4.9Mbps / 24 fps / AAC 48kHz 立体声 |
| 提示词 | `tools/gaea-mobile-shell/boot/prompt.txt`（与桌面片同一故事：近黑深海 → 琥珀光种 → 液态光凝成玻璃螺旋 G → 晨光水平线 → 唯一屏上文字 `GAEA`；改动是竖构图，主体收在画面中央三分之二，上下留暗） |
| 绘梦作业 | `id video-20261219-235739-lk7p45`，`requestId 51655c4c-9930-9932-8cbf-f082c154dc6e`，`grok-imagine-video-1.5`，8 秒 / `9:16` / `1080p` / 无音轨，提交后 55 秒 `done` |
| Gaea 原始落盘 | `home/storages/gaea-dream/videos/video-20261219-235837-zej106.mp4`（13,272,318 B，sha256 `a2be4d83dcdf04841678e4a0a4f059fb62f557a5a7438d921880ad97534c5184`，H.264 约 13.1Mbps + 一路封面用的 mjpeg 流） |
| 旁白 | 不另配：直接取桌面成片 `import-mxt3h8mr-brand-voice.mp4` 的音轨流拷贝（成片里的 AAC 流与它逐字节相同）——两部片同为 8.04 秒，那句品牌启动词对得上 |
| 转码 | 视频重编 H.264 CRF 23（约 13.1Mbps → 4.9Mbps；CRF 21 的 6.8MB 版抽帧对比后没取），只留第一路视频流，音轨 `-c:a copy` |

提交形状同 §8.2，只是 `"aspectRatio": "9:16"`。换竖屏片：绘梦出新片 → 转码压到 5MB
上下 → 覆盖 `boot\boot-film.mp4` → 递增壳的 `versionCode` →
`scripts\build-mobile-shell.ps1 -Publish -Install`（手机片随壳走，没有独立热更；播法、
线传量、验收记录见 `docs/gaea-mobile-shell-build.md`「开机片」与「真机验收」）。

---

## 9. 下次怎么换片头：八步清单

### 第 1 步：先留退路

至少备份：

```text
home/dsh-startup.json
home/startup-templates/<当前模板 id>/template.json
home/storages/gaea-dream/videos.json
```

`home/storages/gaea-boot-suite/backups/` 已分层保存快照：`20261218-gaea-awakening` 是静音母版设置，`20261218-gaea-awakening-voice` 是 xAI orion 版，`20261218-gaea-awakening-breeze-voice` 是明亮女声版，`20261218-gaea-awakening-brand-male` 是当前沉稳品牌男声版。若当前正在用的用户模板目录被删，必须从备份或原始 Gaea 成片恢复。

### 第 2 步：确认 xAI 与 Gaea 在线

- `home/xai-oauth.json` 由 `dsh-xai-oauth` 自动续期，不要手改、不要贴到聊天/文档；
- 3094 是 Gaea V5；重启用 `scripts/start-v5-app.ps1`，不要裸起官方 home；
- 改了 `plugins/gaea-dream/lib/*` 后必须重启宿主，单纯 touch 不够。

### 第 3 步：让 Gaea 生成新片

向 Gaea 的 `/api/gaea-dream` 提交 `startVideoGeneration`，再轮询 `getVideoProgress`。成功结果的 `file` 在 `home/storages/gaea-dream/videos/`。**不要绕过 Gaea 直接拿令牌 curl xAI**；否则违反“用 Gaea 生成”的维护口径。

### 第 4 步：成片体检

```powershell
ffprobe -v error -show_entries format=duration,size:stream=codec_name,codec_type,width,height,r_frame_rate -of json <新片>
ffmpeg -hide_banner -loglevel error -y -i <新片> -vf "fps=1,scale=640:-1,tile=4x2" -frames:v 1 <contact.png>
```

逐项看：容器可播、H.264/兼容编码、目标分辨率与时长、无音轨（若仍计划静音自动播）、字标无错字、结尾有稳定停留、没有随机水印/UI/额外文字。再进真实浏览器验证，不以 ffprobe 代替观感。

### 第 5 步：用套件自己的导入接口

在 Gaea 设置 → 启动动画 → 自定义动画里点「导入动画」，或向已认证的 Gaea 会话发：

```text
POST /dsh-startup/import-animation?name=<显示名.mp4>&duration=<毫秒>&width=<宽>&height=<高>
Content-Type: application/octet-stream
body: 成片原始字节
```

接口会返回新的 `id`、`file`、`duration`。文件必须 ≤64MB，时长 1–60 秒。不要手动改 `node_modules/dsh-boot-suite/templates/`。

### 第 6 步：只改需要改的设置

用设置页保存，或向 `/dsh-startup/config` POST：

```json
{
  "patch": {
    "enabled": true,
    "template": "<第 5 步 id>",
    "act2": "",
    "theme": "dark",
    "speed": 1,
    "requireInteraction": false,
    "allowSkip": true,
    "sound": false,
    "bedNoise": false,
    "voice": false,
    "voiceCue": false,
    "act1VideoSound": false,
    "act2VideoSound": false,
    "bgmEnabled": false,
    "transitionIn": "dissolve",
    "transitionOut": "dissolve",
    "transitionMs": 600
  }
}
```

若新片自带授权配乐，才考虑 `generateAudio:true` + `act1VideoSound:true`；若像当前 Gaea 片头一样另补旁白，可先保持 `act1VideoSound:false` 导入，混入独立音轨后再改 `true`。全新浏览器无手势时仍可能被策略降级静音。

### 第 7 步：文件、接口、真机三层验收

- `GET /dsh-startup/config`：`version=2.16.19`、`template.id` 等于新 id、`template.name` 正确、`act2=""`；
- `GET /dsh-startup/templates`：新模板 `source=user`；
- `home/boot-suite-diag.log`：出现 `client: [run] run enter timeline=v2 ... tpl=<新 id> ... tpl2=none` 或对应 iframe 行，视频 `meta 1920x... dur=...`，随后 `finish`；带声版在允许自动播的上下文不应出现 `video audio blocked, fallback muted`；
- 新开无痕/全新浏览器上下文，实际看到画面、可跳过、自然退场后标题为 `Gaea`；
- 浏览器控制台零启动错误。弹窗若来自别的插件（如 wubi 须知）要按来源单独处理，不能误判成开机动画失败。

### 第 8 步：更新记录与守卫

- 更新本文顶部“当前片头”、文件表、哈希、来源；
- 保留上一版 `home/startup-templates/` 目录，直到新版通过真机；以后想换回只需让 `template` 指回旧 id；
- 若要删旧用户模板，先确认不是当前/备份链；删除会永久删文件；
- 更新插件版本时同步改 `scripts/check-patch-yaml.mjs` 的 `wantVersion`；
- 提交前看 `home/profiles/web/package.json` 和 `cordis.patch.yml` 的 diff：插件页/市场常会回写启停行，不能把意外写入夹带进提交。

---

## 10. 升级 `dsh-boot-suite` 的标准动作

1. `npm view dsh-boot-suite version dist-tags repository --json` 确认 registry `latest`；
2. 在独立临时树或先备份 profile 后，把 `home/profiles/web/package.json` 的精确版本改到新号；
3. 在 `home/profiles/web/` 走仓库既有 pnpm 流程更新 lock 与 `node_modules`，不要手改安装包；
4. 核对 `dsh.profile.bundles` 仍只有 `dsh-boot-suite`，旧 `dsh-boot-video` 不回来；
5. 同步改 `check-patch-yaml` 版本钉；
6. 用 `scripts/start-v5-app.ps1` 完整重启（profile bundles 变化不能只靠热重载）；
7. 跑套件自带测试与 Gaea 的 `scripts/verify-all.mjs` 相应检查；
8. 做一次全新上下文真机首绘；
9. 更新本文。用户模板与 `home/dsh-startup.json` 不在安装包目录，正常升级不应丢。

上游包自带的 `tools/emergency-uninstall.cmd` / `rollback.cmd` 面向它的桌面安装形态；Gaea V5 是隔离 web profile，故障时优先恢复 `home/profiles/web/{package.json,pnpm-lock.yaml,cordis.patch.yml}` 并用 V5 启动器重启，别直接在 `node_modules` 里改源码救火。

---

## 11. 故障分流

| 现象 | 先查什么 | 常见原因 |
|---|---|---|
| 完全没片头，直接主界面 | `/dsh-startup/config` 的 `enabled`、`mode`；当前浏览器会话是否已播 | `session` 已播过、插件被停用、旧/新两插件冲突 |
| 一片黑但主界面在下面 | `home/boot-suite-diag.log`、浏览器控制台 | 模板文件/视频损坏、导入超过限制、首屏运行时异常；先用 `enabled:false` 或恢复备份配置 |
| 播了旧暖白/鲸鱼娘 | `config.template` 与 `act2` | 配置没读到（DSH_HOME 错）、被“恢复默认”、模板 id 不存在回落 |
| 没声音 | 先看 `act1VideoSound=true`、诊断里有无 `video audio blocked, fallback muted`，再确认视频确为 `import-mxt3h8mr-brand-voice.mp4` | 当前设计有声；全新无痕/无手势上下文会被浏览器策略降级静音，点击过该地址后的正常开机应自动出声 |
| 字标扭曲/多余文字 | 看原始 mp4，不先怪播放器 | xAI 成片本身问题，重新生成并抽帧 |
| 换插件后片没了 | `home/startup-templates` 是否还在、package/node_modules 是否误换 home | 用户模板在 DSH_HOME，不应随 npm 包消失；“恢复默认”只会换配置，不删用户模板 |
| gaea-dream 视频 RPC 不存在 | 3094 是否在本次宿主代码启动后重启 | 只改 JS 文件未重启，仍加载旧宿主半边 |
| xAI 提交 401/400 | Gaea 模型中心 xAI 状态、OAuth 续期 | 令牌过期/未登录；不要靠改视频代码绕鉴权 |

---

## 12. 本次验证账本

- `npm view dsh-boot-suite`：`latest = 2.16.19`。
- Gaea 新视频链：`dream-video.test.mjs` **18 passed, 0 failed**；新配音链 `dream-speech.test.mjs` **10 passed, 0 failed**（含 xAI 显式分支与本地 Breeze 自动绑定）；既有 `dream-runtime.test.mjs` **23 passed, 0 failed**。
- Gaea `scripts/host-smoke/all.mjs`：升级后再跑应覆盖 **12 份**（新增配音链，其余见当次输出）。
- 静态语法：`video-gen.js`、`video-runtime.js`、`binding.js`、`index.js`、新测试均通过 `node --check`。
- 上游 npm 包的 17 份 smoke 逐份执行：**16 份通过**；仅 `smoke-security.mjs` 因 npm 发布包遗漏其测试要读的 `install-online.ps1` 报 ENOENT。该文件不属于运行所需模块，属于上游打包测试清单缺口；记录在案，不为测试向 `node_modules` 手补文件。
- Gaea RPC：任务 `video-20261218-223303-e0olxh` 提交成功，8 次轮询后 `done`，自动落地 12.48MB MP4。
- 套件配置接口：`version 2.16.19`，`template.id=custom-mxt3h8mr`，展示名 `Gaea · 初醒`，`act2=""`，用户模板来源 `user`。
- 真机 Edge/Chromium 无痕上下文：`dsu-tl` 首屏直接接管；视频 `readyState 4`、1920×1088、8.04 秒、自然播完；根节点清干净；标题 `Gaea`；启动控制台错误 0。
- 带声播放：全新无手势上下文实测被策略降级静音；对 Gaea 地址点击一次后调用套件 `replay()`，实测 `muted=false`、`defaultMuted=false`、音频字节正在解码。说明内嵌音轨与 `act1VideoSound=true` 接线有效，限制来自浏览器首次自动播策略。
- 本地品牌配音响应：模型中心绑定 `breeze/breeze-tts-2`，`char_artistic` 返回 7.040 秒、24kHz/16bit PCM 单声道 WAV；混入后成片 8.041667 秒、H.264 + AAC 48kHz 双声道，品牌启动词约 0.66 秒进入、品牌名约 4.28 秒出现、7.63 秒收住，最终综合响度约 −18.6 LUFS。
- 当前有声成片 SHA-256 `5837a7ade4cb92154d0ede8e9259d7ebf76de5888ef99a9532b316aa628d467f`；静音母版与上一版回退均保留。
- 开机专项静态核验：精确版本、已安装版本、bundle、旧件退场、启用、模板 id、单幕、有声接线、跳过、资产类型、H.264、AAC 音轨均须为真（以当次工具输出为准）。
- `scripts/check-patch-yaml.mjs` 的整仓终检本次停在既有的 `dsh-ops` 尾部重复行（`disabled:false` 覆盖前面的挂起 `disabled:true`）；这是工作树原有、与本片头无关的配置问题，本次未擅自删除。boot-suite 段已按同一条件单独核验通过。

> 维护原则：**成片由 Gaea + xAI 生成，播放由上游 dsh-boot-suite 负责；Gaea 仓库只记录来源、设置与维护流程，不手搓第二套动画。**
