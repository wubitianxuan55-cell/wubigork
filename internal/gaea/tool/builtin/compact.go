// Package builtin provides gaea's compile-time built-in tools. Each tool
// self-registers via init(); main blank-imports this package to wire them in.
package builtin

import "encoding/json"

var compactDesc = map[string]string{
	"read_file":          "读取文件内容(可选行范围/分页;负 offset 从文件末尾倒数,默认输出绝对行号;md 文档 section=按标题整节精确读取,未命中回显标题大纲)",
	"write_file":         "写入/覆盖文件(自动建父目录;expected_revision=CAS防陈旧写,read_file尾标取值;失败信封effect_state=unknown时先核实再重试)",
	"edit_file":          "精确替换文件内容(old_string→new_string,new_string空串=删除;expected_revision=CAS;失败信封effect_state=unknown时先核实再重试)",
	"move_file":          "移动/重命名文件(跨卷回退复制,overwrite覆盖目标)",
	"grep":               "正则搜索文件内容(path:line: content,跳过二进制/噪声目录/凭据围栏;头行scan=完备性,cursor=自校验续读游标,树变即冲突)",
	"ls":                 "列出目录条目(子目录带/)",
	"bash":               "执行shell命令(5分超时,output_format=json得结构化输出;失败信封带exit_code,effect_state=unknown时先核实再重试)",
	"read_spill":         "取回泄洪全文(工具结果过大时按locator分页读回,offset字节偏移)",
	"bash_output":        "读取后台任务增量输出",
	"kill_shell":         "终止后台任务",
	"wait":               "阻塞等待后台任务结束（any=任一完成即返）",
	"web_fetch":          "抓取URL文本(mode=auto正文主提取nav/footer降噪,full整页;SSRF安全,重试退避)",
	"web_search":         "搜索公开网页，返回结构化JSON(title/url/snippet/source)，支持引用追踪；传url直接抓取该页整页文本",
	"todo_write":         "更新任务清单(全量替换,最多一个进行中)",
	"complete_step":      "完成计划步骤(step/result/evidence;kind=verification|diff|files|manual,禁止纯manual)",
	"memory_search":      "记忆检索与读取(query=关键词检索,返回名称+摘要;name=按名读全文;只含本板块、本工作区与板块级、当前运行模式与通用的记忆)",
	"read_skill":         "读取指定技能(skill)的完整内容",
	"format_convert":     "文档格式转换(docx/xlsx/pptx/pdf→Markdown;PDF优先经本机WPS:文字型出真表格/扫描件走WPS在线OCR(174页约1分钟);WPS不可用退本地提取与OCR(限30页,用pages分段);preserve_images保留内嵌图片sidecar;回执带标题/表格/图片计数;to=xlsx=PDF/图片/图片目录→Excel真表格(必须给output;清单定额报价单取数用;扫描件走WPS在线识别默认ai_fix;回执列疑似缺格行须对照原件抽检);to=docx=PDF→Word(录库PDF源必经;转md自动表格重建))",
	"chart_gen":          "matplotlib统计图表兜底位(优先用echart_render;无桌面壳或要SVG时用;bar/line/pie/scatter/hbar/area/donut;series多系列→grouped_bar/stacked_bar;文档图按落纸宽度出图width_in≈6.3)",
	"echart_render":      "ECharts option→静态PNG文档图(全图表族:heatmap/sunburst/treemap/sankey/radar等;词汇同对话内echart组件;壳内离屏渲染,无桌面壳立即报错→回退chart_gen;画布605px=16cm版心、字号px×0.75=印刷pt,产出给docx图槽/insert_image)",
	"diagram_gen":        "框架图/流程图生成(matplotlib,中文清晰,量字定框;Sugiyama全四阶段:拓扑分层+交叉消减+坐标精排,连线通道布线不压节点;flow支持分支/汇合/回边,S形折排;drawio=true可同时导出.drawio精修)",
	"site_plan":          "平面布置图绘制(在项目底图上叠绘:分区多边形/动线折线/点位标记+图例+指北针,坐标用底图相对0~1;动线穿分区回执告警;drawio=true可同时导出.drawio精修;先vision读底图定参照)",
	"proposal_save":      "方案入库(标题1~4级;outline按源文件切正文,可append分批;本地图片复制为托管资产;或直给sections;action=status查进度;dry_run演练不写库)",
	"proposal_search":    "检索方案库(全文+本地语义召回+精排;scope=title查标题树;可按层级/类型/年度/方案过滤)",
	"proposal_read":      "读方案库小节(整节自动分页;query只取相关段落;scope=subtree连子节)",
	"proposal_update":    "改方案库方案(标题/类型/年度/摘要;或section_id+section_title/body增量修正某一节)",
	"proposal_delete":    "删方案库方案(节点与语义索引一并清除,不可恢复;仅用户明确要求时)",
	"proposal_export":    "方案库方案导出为Markdown(按标题层级;托管图片落到同名-assets目录)",
	"screen_capture":     "捕获屏幕截图保存为PNG,返回文件路径(可指定region局部截图)",
	"vision":             "用本地视觉模型识别图片内容(文字/布局/细节),配合screen_capture理解截图",
	"cad_ask":            "读取CAD图纸(DWG/DXF/PDF)并让视觉模型回答图纸问题(自动选质量最好图框高清渲染;PDF按页),发来图纸问内容/尺寸/数量时用",
	"doc_render":         "把文档渲染成页PNG(只读,docx/pptx/xlsx/pdf→LibreOffice+poppler,供vision/视觉验收)",
	"md_validate":        "md/txt/docx 机检(只读:题注撞号/跳号+引用对账+表格列数+source_pdf 内容保真对账;多代理并行编制后必跑;硬伤/提示分级;baseline=旧版只报新增)",
	"ai_feedback":        "提交产品反馈(遇工具反复报错/行为不对/缺能力/流程摩擦时主动提,不用问用户,系统提醒时优先处理;一条一事,写清工具名+报错首行+期望;只供开发迭代,不进上下文)",
	"browser_navigate":   "受控Edge打开URL(仅http/https,独立临时profile,不碰用户浏览器)",
	"browser_read":       "读取受控浏览器页面文本(全文或selector局部,可截断,frame可选iframe内)",
	"browser_snapshot":   "列出页面可交互元素([#ref] <tag> 文本),click/type前必须先snapshot拿ref",
	"browser_click":      "点击页面元素(snapshot的ref或CSS selector,跳转后ref失效,frame可选iframe内)",
	"browser_type":       "输入文本到输入框(ref或selector,React兼容,submit提交表单,frame可选iframe内)",
	"browser_press":      "发送键盘级按键(Enter/Tab/Escape/字符等,可带ctrl/alt/shift/meta组合,text真实输入)",
	"browser_scroll":     "滚动页面(up/down,amount像素,可选容器selector)",
	"browser_tabs":       "列出受控浏览器全部标签页([active]标记当前页,含标题/URL)",
	"browser_new_tab":    "新建标签页并切换为当前页(url必填,原页refs失效)",
	"browser_switch_tab": "切换当前标签页(tab_id必填,切换后refs失效需重新snapshot)",
	"browser_close":      "关闭受控浏览器(缺省关页+杀Edge+清临时profile;tab_id只关指定标签)",
	"browser_run_js":     "一次执行范式:单次往返执行JS多步操作(帮手$read/$snapshot/$click/$fill/$wait/$waitFor/$log;$snapshot的ref可直接给browser_click/type;勿在代码内跳转)",
	"sidebar_open":       "把工作区内文件/目录推到右面板打开(纯UI动作,不读内容不落盘;kind缺省按path推断)",
	"schedule_get":       "读计划文件(CPM任务表es/ef/ls/lf/tf/关键+搭接+日历+总工期+成本汇总;任务行含askFinish要求完成;含执行期治理execution:检视期数/最新完成量偏差/预警红灯数与档位)",
	"schedule_apply":     "写进度计划(project整计划或ops增量,二选一;ops含任务/搭接/基线与资源upsert_resource/patch_resource/remove_resource/set_assignments/patch_task.fixedCost与durationUnit工期口径;引擎校验+CPM环检测fail-closed,回执带新总工期(工作日)与总成本;project通道须经用户diff确认卡批准才落盘且逐条确认不记忆,被拒=未写入,禁原样重发;ops在ask级别也弹确认卡)",
	"schedule_analyze":   "分析进度计划(关键链/近关键/里程碑+质检发现:孤立任务/空分组/缺里程碑+日历天任务清单cdTasks;含成本叙事:总成本/Top任务/按资源汇总/已分配未定价发现;含执行期治理execution:检视期数/最新完成量vs计划偏差/预警红灯数与档位明细)",
}

var compactSchema = map[string]json.RawMessage{
	"ai_feedback": json.RawMessage(
		`{"type":"object","properties":{"title":{"type":"string"},"detail":{"type":"string"},"tool":{"type":"string","description":"出问题的工具名;对得上最近一次失败时报错首行自动附上"},"category":{"type":"string","enum":["tool-friction","bug","missing-capability","workflow","other"]},"severity":{"type":"string","enum":["low","medium","high"]}},"required":["title","detail"]}`),
	"md_validate": json.RawMessage(
		`{"type":"object","properties":{"path":{"type":"string"},"paths":{"type":"array","items":{"type":"string"},"description":"多文件全册模式(可单独给):跨章引用闭合即过,撞号跨文件检出"},"checks":{"type":"array","items":{"type":"string","enum":["numbering","orphans","table_columns"]}}},"required":[]}`),
	"read_file": json.RawMessage(
		`{"type":"object","properties":{"path":{"type":"string"},"offset":{"type":"integer","description":"向前分页用非负 offset；负值表示从 EOF 倒数，如 -30 读末尾 30 行窗口"},"limit":{"type":"integer"},"line_numbers":{"type":"boolean"},"section":{"type":"string","description":"md 标题选择子（编号或文本子串，如 3.2/风险评估）：整节返回，offset 非负时在节内翻页"},"byte_offset":{"type":"integer","description":"字节窗口起点(单行超长内容按字节分页;与offset互斥)"},"max_bytes":{"type":"integer","description":"字节窗口长度(默认16K)"}},"required":["path"]}`),
	"write_file": json.RawMessage(
		`{"type":"object","properties":{"path":{"type":"string"},"content":{"type":"string"},"expected_revision":{"type":"string","description":"可选 CAS：read_file 尾标 sha256，或 absent=仅新建"},"overwrite":{"type":"boolean","description":"同回合已写过/被改过的文件要整篇重写时传 true"}},"required":["path","content"]}`),
	"edit_file": json.RawMessage(
		`{"type":"object","properties":{"path":{"type":"string"},"old_string":{"type":"string"},"new_string":{"type":"string"},"replace_all":{"type":"boolean"},"expected_revision":{"type":"string","description":"可选 CAS：read_file 尾标 sha256"}},"required":["path","old_string","new_string"]}`),
	"move_file": json.RawMessage(
		`{"type":"object","properties":{"source":{"type":"string"},"destination":{"type":"string"},"overwrite":{"type":"boolean"}},"required":["source","destination"]}`),
	"grep": json.RawMessage(
		`{"type":"object","properties":{"pattern":{"type":"string"},"path":{"type":"string"},"include":{"type":"string"},"max_results":{"type":"integer"},"offset":{"type":"integer","description":"跳过前 N 条命中（续页游标）"}},"required":["pattern"]}`),
	"ls": json.RawMessage(
		`{"type":"object","properties":{"path":{"type":"string"}}}`),
	"bash": json.RawMessage(
		`{"type":"object","properties":{"command":{"type":"string"},"run_in_background":{"type":"boolean"},"output_format":{"type":"string","enum":["plain","json"]}},"required":["command"]}`),
	"read_spill": json.RawMessage(
		`{"type":"object","properties":{"id":{"type":"string"},"offset":{"type":"integer"},"max_bytes":{"type":"integer"}},"required":["id"]}`),
	"bash_output": json.RawMessage(
		`{"type":"object","properties":{"job_id":{"type":"string"},"filter":{"type":"string"}},"required":["job_id"]}`),
	"kill_shell": json.RawMessage(
		`{"type":"object","properties":{"job_id":{"type":"string"}},"required":["job_id"]}`),
	"wait": json.RawMessage(
		`{"type":"object","properties":{"job_ids":{"type":"array","items":{"type":"string"}},"timeout_seconds":{"type":"integer"},"any":{"type":"boolean"}}}`),
	"web_fetch": json.RawMessage(
		`{"type":"object","properties":{"url":{"type":"string"},"mode":{"type":"string","enum":["auto","full"]},"retries":{"type":"integer"}},"required":["url"]}`),
	"web_search": json.RawMessage(
		`{"type":"object","properties":{"query":{"type":"string"},"url":{"type":"string"},"topK":{"type":"integer"}}}`),
	"todo_write": json.RawMessage(
		`{"type":"object","properties":{"todos":{"type":"array","items":{"type":"object","properties":{"content":{"type":"string"},"status":{"type":"string"},"activeForm":{"type":"string"},"level":{"type":"integer"}},"required":["content","status"]}}},"required":["todos"]}`),
	"complete_step": json.RawMessage(
		`{"type":"object","properties":{"step":{"type":"string"},"step_index":{"type":"integer","minimum":1},"result":{"type":"string"},"evidence":{"type":"array","minItems":1,"items":{"type":"object","properties":{"kind":{"type":"string","enum":["verification","diff","files","manual"]},"summary":{"type":"string"},"command":{"type":"string"},"paths":{"type":"array","items":{"type":"string"}}},"required":["kind","summary"]}}},"required":["result","evidence"]}`),
	"memory_search": json.RawMessage(
		`{"type":"object","properties":{"query":{"type":"string","description":"关键词或一句问话；与 name 二选一"},"name":{"type":"string","description":"按名称读一条全文"}}}`),
	"read_skill": json.RawMessage(
		`{"type":"object","properties":{"name":{"type":"string"}},"required":["name"]}`),
	"format_convert": json.RawMessage(
		`{"type":"object","properties":{"path":{"type":"string"},"output":{"type":"string","description":"to=xlsx/docx 时必填"},"pages":{"type":"string","description":"PDF 页码区间(任意区间,单次≤500页;to=xlsx 只收一段连续页)"},"all_pages":{"type":"boolean","description":"PDF 超 500 页自动分段转完并拼接(须给 output,与 pages 互斥)"},"preserve_images":{"type":"boolean"},"to":{"type":"string","enum":["md","xlsx","docx"],"description":"xlsx=PDF/图片/图片目录转 Excel 真表格（清单、定额、报价单取数用；需本机 WPS 会员）；docx=PDF→Word"},"scanned":{"type":"string","enum":["auto","true","false"],"description":"仅输入是 PDF：true=按扫描件走 WPS 在线识别(md/xlsx/docx 都认,md 没认出扫描件时用它强制),false=按文字型走本地引擎(仅 xlsx/docx)"},"ai_fix":{"type":"boolean","description":"仅 to=xlsx 的在线识别：默认开（数字零丢改，约 14 秒/页，一次最多 20 页）；false 快 8 倍但约 5% 数字格会丢改"},"per_page_sheet":{"type":"boolean","description":"仅 to=xlsx：一页一个工作表"}},"required":["path"]}`),
	"chart_gen": json.RawMessage(
		`{"type":"object","properties":{"labels":{"type":"array","items":{"type":"string"}},"values":{"type":"array","items":{"type":"number"}},"series":{"type":"array","items":{"type":"object","properties":{"name":{"type":"string"},"values":{"type":"array","items":{"type":"number"}}},"required":["values"]}},"chart_type":{"type":"string","enum":["bar","line","pie","scatter","hbar","area","donut","grouped_bar","stacked_bar"]},"title":{"type":"string"},"output":{"type":"string"},"width_in":{"type":"number","description":"图宽英寸,缺省10;文档图(16cm版心)取6.3,字号落纸不缩"},"height_in":{"type":"number","description":"图高英寸,缺省6;版心图取3.5"},"dpi":{"type":"integer","description":"72..300,缺省150"}},"required":["labels"]}`),
	"diagram_gen": json.RawMessage(
		`{"type":"object","properties":{"title":{"type":"string"},"kind":{"type":"string","enum":["framework","flow"]},"layout":{"type":"string","enum":["vertical","horizontal"]},"nodes":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string"},"label":{"type":"string"},"level":{"type":"integer"},"group":{"type":"string"}},"required":["id","label"]}},"edges":{"type":"array","items":{"type":"object","properties":{"from":{"type":"string"},"to":{"type":"string"},"label":{"type":"string"}},"required":["from","to"]}},"drawio":{"type":"boolean"},"drawio_output":{"type":"string"},"output":{"type":"string"}},"required":["nodes"]}`),
	"echart_render": json.RawMessage(
		`{"type":"object","properties":{"option":{"type":["object","string"],"description":"ECharts option 对象或JSON字符串"},"output":{"type":"string"},"width":{"type":"integer","description":"画布宽px,按96dpi一比一落纸,缺省605=16cm版心"},"height":{"type":"integer","description":"缺省340"},"pixel_ratio":{"type":"integer","description":"1..3,缺省3≈288dpi"},"background":{"type":"string"}},"required":["option"]}`),
	"site_plan": json.RawMessage(
		`{"type":"object","properties":{"base_image":{"type":"string"},"title":{"type":"string"},"items":{"type":"array"},"legend":{"type":"boolean"},"north_arrow":{"type":"boolean"},"grid":{"type":"boolean"},"drawio":{"type":"boolean"},"drawio_output":{"type":"string"},"scale_note":{"type":"string"},"output":{"type":"string"}},"required":["base_image","items"]}`),
	"proposal_save": json.RawMessage(
		`{"type":"object","properties":{"title":{"type":"string"},"project_type":{"type":"string"},"year":{"type":"string"},"summary":{"type":"string"},"mode":{"type":"string","enum":["replace","append"]},"overwrite":{"type":"boolean"},"source_file":{"type":"string"},"outline":{"type":"array"},"sections":{"type":"array"},"finalize":{"type":"boolean"},"action":{"type":"string","enum":["status"]},"dry_run":{"type":"boolean"}}}`),
	"proposal_search": json.RawMessage(
		`{"type":"object","properties":{"query":{"type":"string"},"scope":{"type":"string","enum":["title"]},"level":{"type":"integer"},"project_type":{"type":"string"},"year":{"type":"string"},"proposal":{"type":"string"},"limit":{"type":"integer"}}}`),
	"proposal_read": json.RawMessage(
		`{"type":"object","properties":{"section_id":{"type":"integer"},"scope":{"type":"string","enum":["subtree"]},"query":{"type":"string"},"offset":{"type":"integer"},"limit":{"type":"integer"}},"required":["section_id"]}`),
	"proposal_update": json.RawMessage(
		`{"type":"object","properties":{"proposal":{"type":"string"},"title":{"type":"string"},"project_type":{"type":"string"},"year":{"type":"string"},"summary":{"type":"string"},"workspace":{"type":"string"},"section_id":{"type":"integer"},"section_title":{"type":"string"},"body":{"type":"string"}},"required":["proposal"]}`),
	"proposal_delete": json.RawMessage(
		`{"type":"object","properties":{"proposal":{"type":"string"},"reason":{"type":"string"}},"required":["proposal"]}`),
	"proposal_export": json.RawMessage(
		`{"type":"object","properties":{"proposal":{"type":"string"},"output":{"type":"string"}},"required":["proposal","output"]}`),
	"screen_capture": json.RawMessage(
		`{"type":"object","properties":{"region":{"type":"object","properties":{"x":{"type":"integer"},"y":{"type":"integer"},"width":{"type":"integer"},"height":{"type":"integer"}}}}}`),
	"vision": json.RawMessage(
		`{"type":"object","properties":{"image_path":{"type":"string"},"prompt":{"type":"string"}},"required":["image_path"]}`),
	"cad_ask": json.RawMessage(
		`{"type":"object","properties":{"path":{"type":"string"},"question":{"type":"string"},"sheet":{"type":"integer"}},"required":["path","question"]}`),
	"doc_render": json.RawMessage(
		`{"type":"object","properties":{"path":{"type":"string"},"pages":{"type":"string"},"dpi":{"type":"integer"}},"required":["path"]}`),
	"browser_navigate": json.RawMessage(
		`{"type":"object","properties":{"url":{"type":"string"},"timeout_secs":{"type":"integer"}},"required":["url"]}`),
	"browser_read": json.RawMessage(
		`{"type":"object","properties":{"selector":{"type":"string"},"max_chars":{"type":"integer"},"frame":{"type":"string"}}}`),
	"browser_snapshot": json.RawMessage(
		`{"type":"object"}`),
	"browser_click": json.RawMessage(
		`{"type":"object","properties":{"ref":{"type":"integer"},"selector":{"type":"string"},"frame":{"type":"string"}}}`),
	"browser_type": json.RawMessage(
		`{"type":"object","properties":{"ref":{"type":"integer"},"selector":{"type":"string"},"text":{"type":"string"},"submit":{"type":"boolean"},"frame":{"type":"string"}},"required":["text"]}`),
	"browser_press": json.RawMessage(
		`{"type":"object","properties":{"key":{"type":"string"},"modifiers":{"type":"array","items":{"type":"string"}},"text":{"type":"string"}},"required":["key"]}`),
	"browser_scroll": json.RawMessage(
		`{"type":"object","properties":{"direction":{"type":"string"},"amount":{"type":"integer"},"selector":{"type":"string"}}}`),
	"browser_tabs": json.RawMessage(
		`{"type":"object"}`),
	"browser_new_tab": json.RawMessage(
		`{"type":"object","properties":{"url":{"type":"string"}},"required":["url"]}`),
	"browser_switch_tab": json.RawMessage(
		`{"type":"object","properties":{"tab_id":{"type":"string"}},"required":["tab_id"]}`),
	"browser_close": json.RawMessage(
		`{"type":"object","properties":{"tab_id":{"type":"string"}}}`),
	"browser_run_js": json.RawMessage(
		`{"type":"object","properties":{"code":{"type":"string"},"max_chars":{"type":"integer"}},"required":["code"]}`),
	"sidebar_open": json.RawMessage(
		`{"type":"object","properties":{"path":{"type":"string"},"kind":{"type":"string","enum":["file","directory"]}},"required":["path"]}`),
	"schedule_get": json.RawMessage(
		`{"type":"object","properties":{"path":{"type":"string"}}}`),
	"schedule_apply": json.RawMessage(
		`{"type":"object","properties":{"path":{"type":"string"},"project":{"type":"object"},"ops":{"type":"array"},"summary":{"type":"string"}}}`),
	"schedule_analyze": json.RawMessage(
		`{"type":"object","properties":{"path":{"type":"string"}}}`),
}
