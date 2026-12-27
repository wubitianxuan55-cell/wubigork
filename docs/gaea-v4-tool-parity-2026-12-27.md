# V4 剩余工具 vs 上游工具对比（2026-12-27）

用户令：「我们V4还有工具没有用上，做一轮剩余工具与上游工具的对比」。背景：本轮已把 V4 文件工具族（read_file/edit_file/write_file + bash 瘦版蒸馏 + list_files 新写）移植进造价/方案旁车并屏蔽上游缺陷族（见 progress 顶节），本档做**其余 V4 工具的全量对比**，逐件给出去向判定。

## 一、V4 工具全量（65 件）与 V5 现状

### A. 已随本轮 filetools 进旁车（3 件）
read_file / edit_file / write_file —— V4 移植版能力**超过上游同名件**（三档行匹配兜底+最接近候选行号+replace_all 计数+CRLF 换算+GB18030/UTF-16 编码保持+expected_revision CAS+文件锁+插入/追加模式）。上游 tool-fs 只有 apply_patch/edit/read/write 四件：无尾读、无续读游标、无插入模式、无 move。

### B. 上游原生已覆盖（V4 版可弃，14 件）
| V4 工具 | V5 上游对应 |
|---|---|
| grep | tool-fs-search（grep；本轮未发现中文路径问题，保留上游） |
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

### ★ move_file（建议移植，唯一带真实需求场景的剩余件）
造价 persona 明记「move_file 未开通——相关步骤跳过」，实测场景存在（造价/方案文件移动改名）。V4 movefile.go（含跨卷回退复制 + Windows 文件占用处理，occupy_windows 专项测试齐全）移植成本小；建议带 confirm 闸与写域限定（同 filetools 家族纪律）。**状态：待用户点头即移植。**

### 记档不移植（各带理由）
- quarantine_list：V4 发布边界隔离账本查询——V5 设计不同（confirm 闸+写前硬闸，无隔离账本语义），设计差异记档。
- timeout（pyresolve，Python 解析器定位）：第二轮审计已钉旁车 python 子进程路径与编码，需求消失。
- workflow 模板占位符校验（fbmy4drjla-0 后半）：workflow 是上游根工具，模板校验归派发单纪律（非代码）。

## 三、判定汇总

- V4 65 件 = 已覆盖 58（上游 14 + 自建 20 + 电脑 7 + 本轮 filetools 3 + 文档/方案/反馈等 14）+ 浏览器族记档 13 + 真缺口 1（move_file ★）+ 设计差异记档 2（quarantine_list / timeout）+ 上游件 1（apply_patch 差异定位，blocked 随上游 issue 批）。
- 唯一建议动作：**move_file 移植**（等用户点头）。
- 浏览器 13 件维持 12-14 结论：官方/市场出了专用件就装，不自研。
