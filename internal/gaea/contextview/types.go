// Package contextview 从会话事件日志折叠出「逐请求上下文构成」快照——
// dsh-context 的 Go 移植：当前七分类组成、逐请求趋势、上下文事件、命令执行、
// 模型可见 surface 节点。折叠是纯函数（无 I/O），可黄金测试。
package contextview

// DefaultRetention 是快照中保留的最近请求数（对齐 dsh-context
// maxRequestSteps=1500；记录是细粒度数字+brief，1500 条约 1MB 桥载荷）。
const DefaultRetention = 1500

// RetainAllRequests 是 FoldTimeline 的 retention 取值：请求记录全保留。给不出桥
// 的聚合类消费方（跨会话洞察）用——它们的 KPI 从 Requests 逐条累加，裁到最近
// N 条就少算。
const RetainAllRequests = -1

// Category 是一次模型请求的七分类 token 构成（对齐 dsh-context 七分类：
// skill 单列——run_skill 装载的技能内容不藏在 tool 里，隐蔽占用可见）。
type Category struct {
	System    int64 `json:"system"`
	Tools     int64 `json:"tools"`
	User      int64 `json:"user"`
	Inject    int64 `json:"inject"`
	Skill     int64 `json:"skill"`
	Assistant int64 `json:"assistant"`
	Tool      int64 `json:"tool"`
}

// Total 返回七分类合计（含 Skill：skill 节点是模型可见上下文的一部分，
// 漏计会让按实际 promptTokens 等比缩放后的分类之和偏大）。
func (c Category) Total() int64 {
	return c.System + c.Tools + c.User + c.Inject + c.Skill + c.Assistant + c.Tool
}

// Stats 是会话级上下文统计（效果图「上下文统计」卡）。
type Stats struct {
	Turns           int     `json:"turns"`
	Steps           int     `json:"steps"`
	Injects         int     `json:"injects"`
	Compacts        int     `json:"compacts"`
	Prunes          int     `json:"prunes"`
	ToolCalls       int     `json:"toolCalls"`
	Images          int     `json:"images"`
	Skills          int     `json:"skills,omitempty"`
	CacheHitPercent float64 `json:"cacheHitPercent,omitempty"`
	CostEstimate    float64 `json:"costEstimate,omitempty"`
	// Assistant 三拆（对齐 dsh-context assistantReasoning/AnswerTokens/
	// CallTokens）：思考/正文/工具调用参数三子计数，会话级合计。
	AssistantReasoning    int64 `json:"assistantReasoning,omitempty"`
	AssistantAnswerTokens int64 `json:"assistantAnswerTokens,omitempty"`
	AssistantCallTokens   int64 `json:"assistantCallTokens,omitempty"`

	// 父子分流（2026-12-11）：Steps/Injects/Compacts/Prunes/Skills/
	// CacheHitPercent/CostEstimate 与 Assistant 三拆只算主代理自己的请求；
	// ToolCalls/Images 是会话级活动面，含子代理行。
	//
	// Subagent* 是子代理用量（单列，不混进上面的主代理口径）：子代理 token
	// 是本会话的派生开销，从这里读。无子代理用量时整体省略。
	SubagentRequests       int64   `json:"subagentRequests,omitempty"`
	SubagentPromptTokens   int64   `json:"subagentPromptTokens,omitempty"`
	SubagentOutputTokens   int64   `json:"subagentOutputTokens,omitempty"`
	SubagentCacheHitTokens int64   `json:"subagentCacheHitTokens,omitempty"`
	SubagentCostEstimate   float64 `json:"subagentCostEstimate,omitempty"`
}

// RequestRecord 是日志中的一次模型请求（一根趋势柱）。
type RequestRecord struct {
	Seq       int64    `json:"seq"`
	Ts        int64    `json:"ts"`
	Turn      int      `json:"turn"`
	Step      int      `json:"step"`
	Category  Category `json:"category"`
	BriefUser string   `json:"briefUser,omitempty"`
	BriefIn   []string `json:"briefIn,omitempty"`
	BriefResp string   `json:"briefResp,omitempty"`
	// Cost 是该请求的估算成本（usage 事件带价格时按该事件单价计得；估算
	// 关闭的请求无成本——洞察页逐日成本归因的数据源）。
	Cost float64 `json:"cost,omitempty"`
	// ActiveMs 是该请求的活跃耗时（usage 关闭 − header 发出，秒级粒度诚实
	// 近似；1:1 上游趋势 Duration 耗时曲线的数据源。旧日志无 header 退化为
	// usage 即创建，跨度 0 缺省）。
	ActiveMs int64 `json:"activeMs,omitempty"`
	// BriefUserSeq / BriefRespSeq 是 brief 行在浏览器里的跳转锚点（对应
	// SurfaceNode.Seq；2.5d 趋势→浏览器联动）。0=无锚点（brief 来自无节点
	// 的事件或尚无同类消息），前端不渲染跳转。
	BriefUserSeq    int64 `json:"briefUserSeq,omitempty"`
	BriefRespSeq    int64 `json:"briefRespSeq,omitempty"`
	PromptTokens    int64 `json:"promptTokens,omitempty"`
	OutputTokens    int64 `json:"outputTokens,omitempty"`
	CacheHitTokens  int64 `json:"cacheHitTokens,omitempty"`
	CacheMissTokens int64 `json:"cacheMissTokens,omitempty"`
	// Estimated 标记该请求在回合结束时未见 usage 事件，按当前估算分类关闭
	// （旧日志/无 usage 提供方；诚实标注「估算」，不伪造用量数字）。
	Estimated bool `json:"estimated,omitempty"`
	// ResponseSeq 是该请求的响应消息行（message / assistant_message）序号，
	// 0 = 该请求没有响应消息行。Seq 是 request_header 行序号；上游
	// dsh-context 的请求记录以响应消息序号为准（请求头序号 < 请求序号，
	// 据此给每一步配上它自己的请求头、并按序号取该步之前的 surface），两个
	// 语义不能混用一个字段。
	ResponseSeq int64 `json:"responseSeq,omitempty"`
	// Provider / Model 是该请求的供应商实例名与模型 id（request_header 戳；
	// 旧日志、或提供方条目没配 model 时为空）。成本按「厂商 / 模型」归桶的依据。
	Provider string `json:"provider,omitempty"`
	Model    string `json:"model,omitempty"`

	// Delta 是「对比上一步」（dsh-context 同名能力的 Go 折叠版）：该请求相对
	// 上一次请求的模型可见 surface 净变化；首个请求 First=true（基线=空）。
	// 快照点与 Category 同拍（request_header 组装时；旧日志退化在 usage 关闭
	// 时），保证 delta 与分类构成永远自洽。
	Delta *RequestDelta `json:"delta,omitempty"`

	// Prefix 是相邻请求的前缀稳定判定（v4.212，5.2 出口判据「相邻两轮请求
	// 前缀字节级稳定（缓存命中可证）」）：nil=未计算（首请求/旧日志）。
	// 与 CacheHitTokens（本记录已有字段）配对即完整证据链。
	Prefix *PrefixVerdict `json:"prefix,omitempty"`
}

// PrefixVerdict 是一次相邻请求的前缀稳定判定（request_header 编译摘要折叠）。
type PrefixVerdict struct {
	Stable       bool   `json:"stable"`
	PrefixBytes  int64  `json:"prefixBytes,omitempty"`
	AppendCount  int    `json:"appendCount,omitempty"`
	RewriteCount int    `json:"rewriteCount,omitempty"` // >0=前缀被改写（压缩/rewind/重排），缓存必然失效
	Hash         string `json:"hash,omitempty"`         // 本请求消息序列整体摘要
	PrevHash     string `json:"prevHash,omitempty"`
}

// CatDelta 是单个分类在「对比上一步」中的净变化（有变化才进 ByCat）。
type CatDelta struct {
	Cat    string `json:"cat"`
	Items  int64  `json:"items,omitempty"`
	Tokens int64  `json:"tokens"`
}

// RequestDelta 是请求间 surface 差分。Signed：+=新增/膨胀，−=移除/瘦身。
// 口径：system/tools 取最新 request_header 的整体估算（节点只在变化时入列，
// 旧头不回收，逐条聚合会重计历史头）；user/inject/assistant/tool 取活节点
// 逐条聚合。两次快照之间发生过压缩（compact）时 Approx=true——差分基线被
// 结构性改写，前端标注「近似」（对齐 dsh 压缩后步骤的诚实标注）。
type RequestDelta struct {
	Items  int64      `json:"items"`            // 净项数变化（+N/−N 条）
	Tokens int64      `json:"tokens"`           // 净 token 变化
	ByCat  []CatDelta `json:"byCat,omitempty"`  // 有变化的分类，按 |tokens| 降序（并列按名称稳定排序）
	Approx bool       `json:"approx,omitempty"` // 跨压缩：基线结构性变化，近似
	First  bool       `json:"first,omitempty"`  // 首个请求：基线=空，差值即全量构成
}

// ContextEvent 是一次上下文变化（注入/压缩/剪枝/切换/模式/派生代理/询问）。
type ContextEvent struct {
	Kind   string `json:"kind"` // inject | compact | prune | switch | mode | agent | ask
	Seq    int64  `json:"seq"`
	Delta  int64  `json:"delta"`
	Source string `json:"source,omitempty"`
	// Sub 是事件子类机器键（对齐上游 ContextEventRecord.sub：inject 事件
	// sub=skill 表示技能指令装载，区别于引用块注入）。
	Sub string `json:"sub,omitempty"`
	// Name 是事件主体名（对齐上游 name：技能名、派生代理的任务摘要、ask 的题面）。
	Name string `json:"name,omitempty"`
	// Count 是事件涉及的条数（压缩 = 归档的节点数；对齐上游 count）。
	Count int `json:"count,omitempty"`
	// Items 是事件涉及的条目名（ask 事件的选项等）。
	Items []string `json:"items,omitempty"`
	// Detail 是事件明细（ask 事件的补充说明等）。
	Detail string `json:"detail,omitempty"`
	// Agent 是事件所属的子代理引用（kind=agent 专有）。
	Agent string `json:"agent,omitempty"`
	// Form 是 inject 专有的源形态机器键（刀13，对齐上游 inject 事件 form
	// 细分）：file|dir|image|session|resource|mixed——由引用块标签解析得出，
	// 无标签的旧格式注入留空（前端不渲染分类 chip）。Source 相应为定位名串。
	Form string `json:"form,omitempty"`
	Turn int    `json:"turn"`
	Step int    `json:"step"`
	Ts   int64  `json:"ts"`
	// From/To 是模型切换事件的供应商实例名（kind=switch 专有；对齐 dsh
	// ContextEventRecord.from/to）。
	From string `json:"from,omitempty"`
	To   string `json:"to,omitempty"`
}

// SurfaceNode 是一条模型可见的上下文元素（浏览器/归档重建的基础）。
type SurfaceNode struct {
	Seq    int64  `json:"seq"`
	Ts     int64  `json:"ts,omitempty"` // 事件时间戳（洞察页逐日归因/DNA 模式；旧日志零值）
	Cat    string `json:"cat"`          // system|tools|user|inject|skill|assistant|tool
	Tokens int64  `json:"tokens"`
	Text   string `json:"text,omitempty"` // 截断预览
	Gone   *int64 `json:"gone,omitempty"` // 被压缩/剪枝取代的事件 seq

	// Tool 是产生该结果的工具名（cat=tool/skill 专有；浏览器「来源」chip）。
	Tool string `json:"tool,omitempty"`
	// Err 标记该工具结果为错误返回（浏览器行 error 语义点，诚实传达）。
	Err bool `json:"err,omitempty"`
	// Name 是 skill 节点的技能名（cat=skill 专有，来自 run_skill 参数）。
	Name string `json:"name,omitempty"`

	// assistant 三拆子计数（cat=assistant 专有；Tokens=三者合计）。对齐
	// dsh-context SurfaceNode.reasoning/answerTokens/callTokens——思考内容
	// 与工具调用参数都是模型产出、都进上下文，此前只算正文是漏账。
	Reasoning    int64 `json:"reasoning,omitempty"`
	AnswerTokens int64 `json:"answerTokens,omitempty"`
	CallTokens   int64 `json:"callTokens,omitempty"`
}

// NodeDetail 是浏览器节点「完整调用」详情（v4.80 懒加载：前端按 seq 经
// GaeaContextNodeDetail 回读当前会话日志，不随列表整包下发）。
type NodeDetail struct {
	Seq  int64  `json:"seq"`
	Kind string `json:"kind"` // tool_result | user_message | assistant_message | header
	Ts   int64  `json:"ts,omitempty"`

	// tool_result 专有：工具名 + 从配对 tool_dispatch 回读的参数 + 完整输出。
	Tool   string `json:"tool,omitempty"`
	Args   string `json:"args,omitempty"`
	Output string `json:"output,omitempty"`
	Err    string `json:"err,omitempty"`
	// Truncated 是日志写入端即已截断（详情无法恢复全文，诚实继承标记）。
	Truncated bool `json:"truncated,omitempty"`

	// user_message / assistant_message 专有：完整正文。
	Text string `json:"text,omitempty"`
	// header 专有：request_header 中模型实际收到的工具 schema。system/tools
	// 两个 SurfaceNode 共用 request_header Seq，因此同一次读取返回两份内容。
	Tools []NodeToolDetail `json:"tools,omitempty"`

	// ImageRefs 是详情文本/参数里确定性提取的图片文件引用（2.5b 后半；
	// 纯函数提取，上限 4、去重保序）。空=无图片引用。
	ImageRefs []string `json:"imageRefs,omitempty"`
	// Images 是 ImageRefs 的解析结果（App 绑定层 I/O：绝对路径解析 + 尺寸
	// 解码 + 官方 patch 口径 token 估算；纯函数层不填）。与 ImageRefs 一一
	// 对应；文件缺失 Exists=false、解码失败尺寸留零（诚实缺失，不猜）。
	Images []NodeImage `json:"images,omitempty"`
	// AttachmentRefs 是非图片持久化附件引用（仅 .gaea/uploads|attachments 下的
	// 文件）。App 层补名称/MIME/大小；正文里的普通路径提及不算附件。
	AttachmentRefs []string         `json:"attachmentRefs,omitempty"`
	Attachments    []NodeAttachment `json:"attachments,omitempty"`

	Lines   int  `json:"lines,omitempty"`   // 正文行数（Output/Text）
	Clamped bool `json:"clamped,omitempty"` // 详情超返回上限被截断（诚实标注）
}

// NodeAttachment 是一条非图片附件卡数据。Name 取存储文件名（上传时已安全化），
// Size 来自当前磁盘状态；文件缺失时 Exists=false，不伪造大小。
type NodeAttachment struct {
	Ref      string `json:"ref"`
	Path     string `json:"path"`
	Name     string `json:"name"`
	MimeType string `json:"mimeType,omitempty"`
	Size     int64  `json:"size,omitempty"`
	Exists   bool   `json:"exists,omitempty"`
}

// NodeToolDetail 是 request_header 中的一条工具定义。Tokens 为同一固定密度
// 口径的展示估算，不是供应商逐工具计费值。
type NodeToolDetail struct {
	Name   string `json:"name"`
	Schema string `json:"schema,omitempty"`
	Tokens int64  `json:"tokens,omitempty"`
	Source string `json:"source,omitempty"`
}

// NodeImage 是一张图片引用的缩略卡数据（尺寸/token 只在文件存在且可解码
// 时有效；真实计费因供应商而异，估算为展示层统一近似）。
type NodeImage struct {
	Ref    string `json:"ref"`              // 日志中出现的原始引用
	Path   string `json:"path"`             // 解析后的绝对路径（供前端 AttachmentDataURL 加载）
	RefCwd string `json:"refCwd,omitempty"` // 相对引用所依据的 cwd（绝对引用为空）
	Exists bool   `json:"exists,omitempty"` // 文件不存在=false（前端灰态）

	Width  int `json:"width,omitempty"` // 像素；0=解码失败（尺寸未知）
	Height int `json:"height,omitempty"`
	// 标准档缩放后尺寸 + 双档估算（⌈w/28⌉×⌈h/28⌉，先缩放再封顶）。
	ScaledW    int   `json:"scaledW,omitempty"`
	ScaledH    int   `json:"scaledH,omitempty"`
	StdTokens  int64 `json:"stdTokens,omitempty"`
	HighTokens int64 `json:"highTokens,omitempty"` // 高分辨率档（悬停详情）
}

// MaxDetailBytes 是单节点详情的返回上限（懒加载单点，防超大输出拖垮桥）。
const MaxDetailBytes = 1 << 20 // 1MB

// FileActivity 是一次工具调用对工作区文件的接触（「文件活动」时间线的最小
// 单位：读/写/移动/列目录）。Path 取工具参数里的路径键，纯函数确定性提取；
// 提取不到（如 bash 里的路径）诚实不造数。
type FileActivity struct {
	Seq    int64  `json:"seq"`
	Ts     int64  `json:"ts"`
	Turn   int    `json:"turn"`
	Step   int    `json:"step"`
	Tool   string `json:"tool"`
	Action string `json:"action"` // read | write | move | dir
	Path   string `json:"path"`

	// v4.81 行级增量（dsh ±added/−removed 同款语义）：写类工具从参数确定性
	// 提取（write_file content=+行；edit_file old/new_string=−/+行；
	// multi_edit 逐条求和；edit_lines new_content=+行、被替换区间=−行）。
	// 取不到诚实留零，不猜。同行合并刷新时以最新一次调用为准。
	Added   int64 `json:"added,omitempty"`
	Removed int64 `json:"removed,omitempty"`
	// Hits 是 grep 结果的命中行数近似（结果行数；写入端截断时为下界）。
	Hits int64 `json:"hits,omitempty"`
}

// ContextTiming 是会话级耗时统计（对齐 dsh-context TimelineState.timing 的
// 诚实近似版）。日志时间戳为秒级（time.Now().Unix()），所有 ms 值是秒粒度
// 近似（差值 ×1000）；日志无法支撑的指标保持零值并整体省略（omitempty），
// 不伪造数字。口径：
//   - WallMs：各轮次（turn_started→turn_done）活跃时长合计，末轮未闭合时
//     以最后一条日志收尾；
//   - TTFTMs：模型等待——步骤起点（request_header，旧日志退化为前一事件
//     ts）→ 该步首条 reasoning/text 增量；无增量的纯工具步以 message 充当
//     首 token（此时 gen 为 0）；
//   - GenMs：生成——首 token → assistant 消息（message/assistant_message）收尾；
//   - Calls：模型调用次数 = message/assistant_message 条数（子代理文本增量
//     wire-only 不落盘，故天然只计主回合调用）；
//   - ToolsMs/ToolCalls：tool_dispatch→tool_result 按 id 配对，ms=收发差值，
//     并行调用重复计（与 dsh 同口径）；子代理工具调用经转发同样入账（与其
//     父 task 工具的挂钟时长重复计，同一并行口径）；未配对（中断轮）不计数；
//   - Tools：每工具名 {calls, ms} 排行——数组按 ms 降序（并列按名称稳定
//     排序）截断 20；wire 用有序数组而非 map：Go map 序列化按键名字典序，
//     无法承载「按 ms 降序」的排行语义。
type ContextTiming struct {
	WallMs    int64        `json:"wallMs,omitempty"`
	TTFTMs    int64        `json:"ttftMs,omitempty"`
	GenMs     int64        `json:"genMs,omitempty"`
	Calls     int          `json:"calls,omitempty"`
	ToolsMs   int64        `json:"toolsMs,omitempty"`
	ToolCalls int          `json:"toolCalls,omitempty"`
	Tools     []ToolTiming `json:"tools,omitempty"`
	// 1:1 上游 Timing Stats 六行拆分（v4.542）：模型思考/模型回复分段时长
	// 与内容块数（reasoning/text 增量首末差，秒级粒度诚实近似）；OutputTokens
	// 供输出速度（TPS）行。工具参数段：gaea 日志只落完整 dispatch（无流式
	// 参数增量），无法推导——诚实缺席不伪造。
	ReasoningMs     int64 `json:"reasoningMs,omitempty"`
	ReasoningBlocks int   `json:"reasoningBlocks,omitempty"`
	TextMs          int64 `json:"textMs,omitempty"`
	TextBlocks      int   `json:"textBlocks,omitempty"`
	OutputTokens    int64 `json:"outputTokens,omitempty"`
}

// ToolTiming 是单个工具名的调用次数与执行时长合计（Tools 排行条目）。
type ToolTiming struct {
	Name  string `json:"name"`
	Calls int    `json:"calls"`
	Ms    int64  `json:"ms"`
}

// CommandStatus 是一次命令执行的终态（running=已派发未收结果，仅内存态
// 不落快照；killed=回合中断未收结果）。
type CommandStatus string

const (
	CommandCompleted CommandStatus = "completed"
	CommandFailed    CommandStatus = "failed"
	CommandKilled    CommandStatus = "killed"
)

// CommandRecord 是一次 shell 命令执行的生命周期（对齐 dsh-context
// CommandRecord 的诚实子集：日志支撑不了的字段不造数）。
type CommandRecord struct {
	Seq       int64         `json:"seq"`
	ResultSeq int64         `json:"resultSeq,omitempty"`
	Time      int64         `json:"time"`
	Tool      string        `json:"tool"`
	Cmd       string        `json:"cmd,omitempty"` // 截断预览（全文在日志 tool_dispatch）
	Turn      int           `json:"turn"`
	Step      int           `json:"step"`
	Start     int64         `json:"start"`
	End       int64         `json:"end,omitempty"`
	Status    CommandStatus `json:"status"`
	// Err 标记失败返回（failed 的证据面；与 Status 冗余是为前端着色免判断）。
	Err bool `json:"err,omitempty"`
	// Exit 是命令退出码：仅当结果输出为 bash JSON 信封（output_format=json，
	// 携带 exit_code 字段）时可提取；plain 输出无退出码，留零不猜。
	Exit      int64  `json:"exit,omitempty"`
	Signal    string `json:"signal,omitempty"`
	OutChars  int64  `json:"outChars,omitempty"`
	Truncated bool   `json:"truncated,omitempty"`
	// Background 标记 run_in_background 派发（返回 job id 即结束，输出异步）。
	Background bool `json:"background,omitempty"`
	// Derived 恒 true：命令折叠是从 bash 工具调用推导的视图（dsh 同名语义）。
	Derived bool `json:"derived,omitempty"`
}

// CommandStats 是会话级命令执行摘要（runs/failed/ms/bg）。
type CommandStats struct {
	Runs   int   `json:"runs"`
	Failed int   `json:"failed"`
	Ms     int64 `json:"ms,omitempty"`
	Bg     int   `json:"bg,omitempty"`
}

// CommandPage 是命令执行历史的向前分页（按 Seq 升序返回，前端与最新窗口
// 合并）。AtStart 表示已到日志起点；Total 是整个会话的命令总数。
type CommandPage struct {
	Commands []CommandRecord `json:"commands"`
	AtStart  bool            `json:"atStart"`
	Total    int             `json:"total"`
}

// CompactTiers 是三层压缩水位（窗口占比 0~1）——内核 [agent]
// compaction_soft_ratio/compaction_ratio/compaction_force_ratio 解析后的生效值
// （0/非法整组回落内置缺省 0.5/0.8/0.9）：Soft=一次性增长提醒水位、Ratio=
// 触发摘要压缩水位、Force=强制压缩水位。窗口未知或内核未初始化时整体为
// nil——前端退回静态阈值呈现（对齐上游 ContextWindowRing 的 compact 水位线）。
type CompactTiers struct {
	Soft  float64 `json:"soft"`
	Ratio float64 `json:"ratio"`
	Force float64 `json:"force"`
}

// ContextTimeline 是 context-view 的整值快照（GaeaContextView 返回值）。
type ContextTimeline struct {
	Ok       bool            `json:"ok"`
	Window   int64           `json:"window"`
	Current  Category        `json:"current"`
	Stats    Stats           `json:"stats"`
	Requests []RequestRecord `json:"requests"`
	// SubRequests 是子代理用量行折成的请求记录（日志序；仅 FoldSessionTimeline
	// 填充，视图侧省略不出桥）。Requests 恒为主代理自己的请求。
	SubRequests []RequestRecord `json:"subRequests,omitempty"`
	// SubNodes 是子代理的工具/技能活动点（仅带 Seq/Ts/分类/工具名/技能名，
	// 不是模型可见 surface；仅 FoldSessionTimeline 填充）——洞察按事件日
	// 归因与排 Top 用，与 Nodes 同一口径合计=会话全部工具活动。
	SubNodes []SurfaceNode  `json:"subNodes,omitempty"`
	Events   []ContextEvent `json:"events"`
	// Nodes/Archive 是主代理模型可见的 surface 节点与其归档（不含子代理
	// 的工具结果——那是子代理自己的上下文，见 GaeaSubagentContextView）。
	Nodes   []SurfaceNode  `json:"nodes"`
	Archive []SurfaceNode  `json:"archive"`
	Files   []FileActivity `json:"files"`
	// Commands 是 shell 命令执行时间线（bash 工具推导；上限 400 条）。
	Commands []CommandRecord `json:"commands"`
	// CommandStats 是命令执行摘要（无命令时 nil 整体省略）。
	CommandStats *CommandStats `json:"commandStats,omitempty"`
	// NodesDropped/NodesFloor 是浏览器节点保真边界（上限截断的诚实标注）：
	// NodesDropped=因上限丢弃的最早节点数，NodesFloor=幸存节点的最小 seq
	// （更早的 seq 已不在列表，浏览器按 seq 跳转时据此判界）。
	NodesDropped int   `json:"nodesDropped,omitempty"`
	NodesFloor   int64 `json:"nodesFloor,omitempty"`
	// Timing 是耗时统计卡（会话无任何可测时长时为 nil，整体省略——例如
	// 迁移日志全部条目同一秒，差值处处为零，诚实留空）。
	Timing *ContextTiming `json:"timing,omitempty"`
	// Rate 是成本费率快照（2.5e 成本 hover）：最近一次 usage 事件上报的
	// 单价（每 1M tokens，供应商口径）。无任何费率上报时为 nil——前端
	// 显示「费用未估算」，不伪造费率。
	Rate *CostRate `json:"rate,omitempty"`
	// Compact 是压缩水位块（窗口未知/内核未初始化时 nil；见 CompactTiers）。
	Compact *CompactTiers `json:"compact,omitempty"`

	// ── 头信息（对齐上游 Snapshot 头部）──
	// Model / Provider 是最新一次请求的模型 id 与供应商实例名（request_header
	// 戳；没戳的旧日志为空）。上游同处的 maxOutputTokens 办公引擎没有对应
	// 配置，不设字段（留空比编一个数诚实）。
	Model    string `json:"model,omitempty"`
	Provider string `json:"provider,omitempty"`

	// ── 会话级计数（对齐上游 Snapshot 标量；折叠层看得到全部事件，不受
	// 浏览器节点窗口截断影响）──
	// ToolTally / ProgramTally 是逐工具名 / 逐命令程序名的调用次数。
	ToolTally    map[string]int `json:"toolTally,omitempty"`
	ProgramTally map[string]int `json:"programTally,omitempty"`
	// HumanInputs 是用户消息条数（不含引用块注入）；Answers 是带正文的助手
	// 消息条数；LastUser 是最近一条用户消息的开头（≤200 字）。
	HumanInputs int    `json:"humanInputs,omitempty"`
	Answers     int    `json:"answers,omitempty"`
	LastUser    string `json:"lastUser,omitempty"`
	// Spans 是逐步计时段（步详情时间轴条带的数据源；日志秒级，段端点是
	// unix 秒，不伪造毫秒）。
	Spans []TimingSpan `json:"spans,omitempty"`
	// CurrentAssistant 是当前仍在上下文里的助手消息的三拆（对齐上游
	// current.assistantReasoning / assistantAnswerTokens / assistantCallTokens：
	// Token 圆环按它把「助手」拆成思考 / 回复 / 工具调用参数三段）。没有活的
	// 助手节点时为 nil。
	CurrentAssistant *AssistantSplit `json:"currentAssistant,omitempty"`
}

// AssistantSplit 是助手消息 token 的三拆：思考 / 正文 / 工具调用参数。
type AssistantSplit struct {
	Reasoning    int64 `json:"reasoning"`
	AnswerTokens int64 `json:"answerTokens"`
	CallTokens   int64 `json:"callTokens"`
}

// TimingSpan 是一段计时区间（对齐上游 TimingSpan）。Kind ∈ ttft | reasoning |
// text | tools：等待首 token / 模型思考 / 模型回复 / 工具执行。Start、End 是
// unix 秒（含首不含尾的区间端点；日志时间戳本身是秒级）。
type TimingSpan struct {
	Kind  string `json:"kind"`
	Start int64  `json:"start"`
	End   int64  `json:"end"`
}

// SurfaceSnapshot 是历史请求时点模型实际可见的 surface（浏览器按需求值）。
// Seq 对应该次 request_header；Nodes/Archive 由日志前缀确定性重折叠，不把
// 当前 live surface 冒充成历史步骤内容。
type SurfaceSnapshot struct {
	Ok           bool          `json:"ok"`
	Seq          int64         `json:"seq"`
	Nodes        []SurfaceNode `json:"nodes"`
	Archive      []SurfaceNode `json:"archive"`
	NodesDropped int           `json:"nodesDropped,omitempty"`
	NodesFloor   int64         `json:"nodesFloor,omitempty"`
}

// DnaBand 是趋势 DNA 模式中的一段模型读取序内容。system 聚合为一段；
// request_header 中每个工具 schema 各自成段；其余 surface 节点逐段保留。
type DnaBand struct {
	Key     string `json:"key"`
	Cat     string `json:"cat"`
	Tokens  int64  `json:"tokens"`
	NodeSeq int64  `json:"nodeSeq,omitempty"`
	Label   string `json:"label,omitempty"`
}

// DnaSample 是单个历史请求时点的趋势 DNA 带。
type DnaSample struct {
	Ok    bool      `json:"ok"`
	Seq   int64     `json:"seq"`
	Bands []DnaBand `json:"bands"`
}

// CostRate 是当前生效的模型单价快照（每 1M tokens）。
type CostRate struct {
	InputPer1M    float64 `json:"inputPer1M,omitempty"`
	OutputPer1M   float64 `json:"outputPer1M,omitempty"`
	CacheHitPer1M float64 `json:"cacheHitPer1M,omitempty"`
	Currency      string  `json:"currency,omitempty"`
}

// EmptyTimeline 返回全空快照（会话/日志不存在时绑定层的早退返回值）。
// 切片一律非 nil：Go 的 nil 切片会序列化成 JSON null，前端按数组消费会崩。
func EmptyTimeline() ContextTimeline {
	return ContextTimeline{
		Ok:       true,
		Requests: []RequestRecord{},
		Events:   []ContextEvent{},
		Nodes:    []SurfaceNode{},
		Archive:  []SurfaceNode{},
		Files:    []FileActivity{},
		Commands: []CommandRecord{},
		Spans:    []TimingSpan{},
	}
}
