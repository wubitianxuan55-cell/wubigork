# V4 剩余工具 vs 上游工具对比（2026-12-27）

用户令：「我们V4还有工具没有用上，做一轮剩余工具与上游工具的对比」。背景：本轮已把 V4 文件工具族（read_file/edit_file/write_file + bash 瘦版蒸馏 + list_files 新写）移植进造价/方案旁车并屏蔽上游缺陷族（见 progress 顶节），本档做**其余 V4 工具的全量对比**，逐件给出去向判定。

## 一、V4 工具全量（65 件）与 V5 现状

### A. 已随本轮 filetools 进旁车（3 件）
read_file / edit_file / write_file —— V4 移植版能力**超过上游同名件**（三档行匹配兜底+最接近候选行号+replace_all 计数+CRLF 换算+GB18030/UTF-16 编码保持+expected_revision CAS+文件锁+插入/追加模式）。上游 tool-fs 注册 read / read_image / write / edit / apply_patch 五件（read_image 条件注册）：无尾读、无续读游标、无插入模式、无 move。

### B. 上游原生已覆盖（V4 版可弃，14 件）
| V4 工具 | V5 上游对应 |
|---|---|
| grep | 旁车 file_search（结构化行号 + 多文件汇总；`.docx` 转文本、PDF 走文字层、GB18030/UTF-16 解码）+ bash grep（要正则时用）。上游 tool-fs-search 的 grep **2026-12-27 午后补屏蔽**——与 glob 同一个 bundle、无按件开关，屏 glob 必须整行禁；仅造价/方案两预设，code/standard 等仍是上游 grep |
| bash_output / kill_shell / work / wait | tool-jobs 的 job_output / job_kill / 后台语义（V4 bgjobs 族） |
| web_search / web_fetch | 上游 tool-web |
| bing / brave / tavily | 上游 web_search 内置引擎替代（V4 的多搜索引擎 Provider 层，能力覆盖） |
| todo_write | 上游 todo_write |
| read_skill | 上游 skill |
| sidebar_open | 上游 sidebar_open（方案工具面在册） |
| genui_validate | 上游 validate_dsh_ui |
| compact | 上游自带 compaction 机制 |
| complete_step / closure | 上游 todo/goal/workflow 机制替代（V4 多步协议件，V5 无此协议） |
| computer_click / computer_type / computer_key / computer_launch / computer_state / computer_windows / screen_capture | 上游内置「自动电脑操作」ui-cua（cua_run_code 在册，12-14 对齐 ✅） |

### C. 自建旁车/插件已覆盖（V4 版可弃，20 件）
| V4 工具 | V5 对应 |
|---|---|
| ai_feedback / memory_search / remember | gaea-feedback（本轮）+ gaea-memory |
| doc_render / format_convert / md_validate / diagram_gen / chart_gen / site_plan / vision / cad_ask | 造价/方案旁车（md_validate 本轮已超 V4：words/images/headings/index_audit/tone 词界标注/顺移映射/bad_words/required） |
| proposal_save / proposal_read / proposal_update / proposal_delete / proposal_export / proposal_search | 方案旁车全量六件 |
| echart_render | V5 有 chart_gen（matplotlib 统计图）/ diagram_gen（框架图）/ image_gen（效果图）——交互式 echarts 场景低频，记档 |
| read_spill | 本轮 read_file 续读游标替代（V4 spill=读大文件续读） |
| schedule_get / schedule_analyze / schedule_apply | 文学已裁撤进度计划族；code/standard 有上游 tool_schedule |
| stale_refs | browser 族成员（见 D） |

### D. 电脑操控（7 件，12-14 对齐 ✅）
computer_click / computer_type / computer_key / computer_launch / computer_state / computer_windows / screen_capture → 上游内置 ui-cua（cua_run_code 在册）。

### E. 浏览器操控（13 件，12-14 定 ➖ 结论沿用）
browser_navigate / browser_click / browser_type / browser_press / browser_scroll / browser_snapshot / browser_read / browser_tabs / browser_new_tab / browser_close / browser_switch_tab / browser_run_js / stale_refs —— 上游 rc.4 无官方/社区会话件；12-14 定「无现成件不自研，等官方/市场」。

## 二、真缺口（上游也没有、V5 未覆盖——逐件判定）

### ★ move_file（**已移植**，提交 67d7bfc；用户令「move_file移植进来」）
造价 persona 曾明记「move_file 未开通——相关步骤跳过」，实测场景存在（造价/方案文件移动改名、临时名转正）。V4 `movefile.go` 已移植进旁车并注册进造价与方案两旁车。**实际语义**：目标已存在默认拒、`overwrite:true` 才覆盖；覆盖前做占用预检（用户在 WPS/Excel 里开着就点名并给处置提示）；覆盖正式交付面的 Office 件（docx/xlsx/pptx）前把旧文件留快照到工作区 `.gaea/versions/`（过程件豁免）；跨卷自动回退复制+删除；源/目标都过会话件围栏。**没有 confirm 闸、也没有写域限定**——V5 旁车的写域口径是绝对路径直通（与 write_file/edit_file、方案六件同一口径，见 `sidecar/README.md`），本档首版写的「建议带 confirm 闸与写域限定」没有采纳。

### 记档不移植（各带理由）
- quarantine_list：V4 发布边界隔离账本查询——V5 设计不同（confirm 闸+写前硬闸，无隔离账本语义），设计差异记档。
- timeout（pyresolve，Python 解析器定位）：第二轮审计已钉旁车 python 子进程路径与编码，需求消失。
- workflow 模板占位符校验（fbmy4drjla-0 后半）：workflow 是上游根工具，模板校验归派发单纪律（非代码）。

## 三、判定汇总（2026-12-27 午后更新）

- **文件工具族已整体切到旁车七件**（造价/方案两预设）：read_file / edit_file / write_file / list_files / move_file / file_search / bash；上游 read / read_image / write / edit / apply_patch / glob / grep / pwsh 在这两个预设全部屏蔽。V4 的 bash_output / kill_shell 族由旁车 bash 的 Job Object 进程树收尾承接（后台子进程不再残留），不再依赖上游 job_*。
- 其余逐件按上表计：上游原生覆盖 17（B 表）、自建旁车/插件覆盖 23（C 表）、电脑操控 7（D）、浏览器族 13 记档（等官方/市场出专用件，不自研）、设计差异记档 2（quarantine_list / timeout）、上游件 1（apply_patch 差异定位，blocked 随上游）。**不去凑「65 件」的总数**——首版汇总把 D 表 7 件在 B 表又数了一遍、算术不通，已删。
- 当日审计补掉的移植缺口（CAS 比对口径、翻页吞行、编码采样、bash 杀树失效、list_files 两个匹配 bug、file_search 描述先于实现、技能与说明书旧口径等）全文见 `.gaea/progress.md` 2026-12-27 审计节与 `sidecar/README.md`「V5 自有修订（2026-12-27）」。

## 四、V4 测试随码移植（2026-12-27 审计补漏；用户令「V4 的工具测试有没有一起移过来，要一起移植过来方便后续 V5 独立演进使用」）

- **发现**：移植范围内的 V4 测试按函数名只有 7%（82 / 1224）跟到了 V5——workcost 159 / docmd 155 / wenxues 128 等整包零移植。没人发现是因为没有对账量具。
- **量具与守门**：`scripts/v4-test-inventory.mjs`（按测试函数名对账，被移植的 V4 源在 `PORTS` 表登记——新移植一个包先加行；未移植的 V4 宿主封装不在范围，边界依据写在脚本头注）+ `scripts/v4-test-ledger.mjs`（处置台账：主文件 `sidecar/v4-test-ledger.json`，分片 `v4-test-ledger.d/<包>.json` 供并行施工各写各的；`--strict`「缺且无处置」超过 budget 即红，`--self-test` 12 条含负向对照）——两步接进 verify-all（31 步），budget 已下调到 0。
- **结果**（2026-12-27，十二路并行移植后）：V4 测试 1213、已移植 1015（84%）、`na` 199、`blocked` 0、`renamed` 0。按包：workcost 159/159、docmd 155/155、xlsxedit 70/70、costlib·costtools 71/72、officetools 112/129、filetools 97/140、wenxues 69/128、longdocs 36/48、diagtools·proposal·proposaltools·vecindex·retrieval·db·strutil·wspath·docxedit·ooxml·pptxedit·omml·comhelper·ocr·anchor 全量、vision 12/13、fileutil 6/9、characterlib 3/65。`na` 的 199 条是 V4 宿主壳接线（boot / handler / WritePaths 声明面 / 验收账本 / 发布边界）、V5 无对应物（grep 工具、write-scope、aifeedback Go 件、pptx 宿主绑定）或 V5 有意改变（无沙箱、同步批转），逐条理由在分片里。
- **规矩**：V4 测试函数名原样保留（文件名可变）；断言按 V5 现行行为写、与 V4 不同的逐处注明依据；确实移不了的逐条登记，不许静默丢。全文 `.gaea/AGENTS.md`「移植 V4 代码必须把测试一起移」条。
- **随测试移植钉出并修掉的真缺陷**：① bash 的 Job Object——V4 原件结构体布局错（80/160≠64/144），`SetInformationJobObject` 恒报 `ERROR_BAD_LENGTH`，**V4 的进程树收尾从未生效过**；V5 修正并加编译期尺寸断言 + 运行期回归（施工第一版又钉错一次、把 24 误读成「本机被安全软件拦」，经过记在 `jobobject_windows.go` 文件头）。② 文学旁车 `chapter_write` 等四个自由路径写入点对相对 `..` 穿越不拒（`wxResolve` 注释声称的调用方判定从没写）——现收在 `wxResolve`。③ OCR 腿在模型列表配了但没有匹配模型时仍回退默认模型空打端点——改回 V4 口径如实报错。④ 根包 `TestSemanticChainEndToEnd` 整仓并发偶发——索引统计落账晚于向量可查，断言改成轮询等位。
