# 随包中文字体（手机壳阅读用）

鸿蒙系统只带一种中文字体（HarmonyOS Sans）：宋 / 楷 / 仿宋在手机上全部回落成它，
文学阅读室的字体选择形同虚设。壳因此随包带两款开源中文字体，页面经壳的拦截入口取用
（页面请求 `${origin}/__gaea_fonts/<key>.woff2`，壳从 rawfile 供给，零网络）。

| key | 字体 | 来源 | 成品 |
|---|---|---|---|
| `kai` | 霞鹜文楷（楷体） | `lxgw/LxgwWenKai` v1.530 的 `LXGWWenKai-Regular.ttf`（25,928,940 B，sha256 `2d73eea94ad808999d90c0000c239a84a33b09d4bc6ab6c5b8bbf1eda8a7fc8b`） | 1,632,152 B，8168 个字形，sha256 `d49ffb54d4a656f13ff46f63e92c76cdcc4e7d6dbaa84e0166b86b75d2946e54` |
| `song` | 思源宋体（宋体） | `notofonts/noto-cjk` main 的 `Serif/OTF/SimplifiedChinese/NotoSerifCJKsc-Regular.otf`（24,543,080 B，sha256 `2a2eae2628df83556c54018c41e20fa532c1b862c5256ae8b3f23feb918d12ca`） | 2,760,360 B，13862 个字形，sha256 `b14eebdea77bb858b731201d6263aa7e38d36c439afea89dd8e27eea0ba46f9d` |

两款都是 SIL Open Font License 1.1，许可原文在旁边两个 LICENSE 文件里。子集化属于
「修改版」，按 OFL 的要求改了字体族名：`Gaea Kai` / `Gaea Song`（不用各自保留的名称）。

**子集口径**（`subset_fonts.py`）：GB2312 全部码位（6763 个汉字 + 符号区），加中文书页
会用到的拉丁、通用标点、CJK 符号、全角字符、带圈数字与几何图形块，共约 8000 码位；
去掉 TrueType 指令；保留 `locl`（思源宋体靠它从默认的日文字形切到简体字形）等排版
特性。生僻字不在子集里，由系统字体逐字兜底。

**重建 / 升级 / 加字体**：

1. 下载源字体，放进一个新的空目录；
2. `python -I subset_fonts.py <源文件> <输出.woff2> "Gaea <Name>" "Gaea<Name>-Regular"`
   （要本机有 fontTools 与 brotli）；
3. 覆盖本目录的 `<key>.woff2`；
4. 新增 key 时在 `entry/src/main/ets/common/GaeaAssets.ets` 的 `FONT_KEYS` 里登记
   ——构建脚本以它为准把字体拷进 rawfile，缺哪个报错终止；
5. 递增 `AppScope/app.json5` 的 `versionCode`，跑 `scripts\publish-mobile-shell.ps1`
   （手机上的壳自己更新；调试包走数据线时是 `scripts\build-mobile-shell.ps1 -Install`）。

生成件 `resources\rawfile\fonts\` 不入库。
