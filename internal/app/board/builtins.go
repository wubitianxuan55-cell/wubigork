package board

// builtins 注册 canonical 板块（§3.1 清单 + 决策 D7 + 众神殿）。
//
// canonical 集合 = §3.1 的 9 业务板块 + 成本库（cost，2026-08-19 从记忆中枢
// 二级分类提升为一级板块）。knowledge 板块已退役（2026-11-23），见 git 史。
// 最小 manifest 试点）+ pantheon（本机异构 Agent 议事台）。2026-11-08 用户恢复
// “编程”独立一级入口：仅承载 DeepSeek Harness Web 安装、隔离边界与 dsh-wubi
// 适配说明，不恢复旧进程管理绑定。
// home 是壳（启动器，不进 manifest 业务清单，见 §3.1 注；前端 manifests.ts 的
// 静态清单含 home 属壳层数据）。
//
// Page 字段 = 前端 PageRegistry 的页面组件 key（与 frontend/src/boards/
// pageRegistry.ts 的 registerPage key 一致，如 'ChatPage'）。weixin 无前端
// 页面（§3.1 beta 服务板块），Page 留空。
//
// 每个板块的 Bindings 对齐 §3.1 绑定门面列；Intents 声明主脑模块意图
// （Handler = App 方法名，gen_bindings manifest 覆盖层 + 启动自检共用）。

// builtinManifests canonical 板块 manifest（顺序即菜单顺序；GetBoardManifests
// 直接返回其拷贝，前端 MainLayout/ModuleLauncher 数据驱动）。
var builtinManifests = []Manifest{
	{
		ID: "chat", Label: "聊天", Icon: "GaeaChat",
		Page: "ChatPage", Lazy: true,
		KeepAlive: Bool(true), Layout: "full", Shortcut: "ctrl+1",
		MenuOrder: 1, InMenu: Bool(true),
		Space:        SpacePlay, // §10.3 对话降为对话流：工位对话在办公工作台内，乐园=会客厅沉浸对话（P1）
		FeatureModel: "chat",
		Bindings:     []string{"VoiceB", "ChatB"}, // §3.1：ChatB + VoiceB(whisper 部分)
		Intents:      []IntentDecl{{ID: "chat", Handler: "WhisperChat"}},
	},
	{
		ID: "imagegen", Label: "绘梦", Icon: "GaeaDream",
		Page: "ImageGenPage", Lazy: true,
		KeepAlive: Bool(true), Layout: "padded", Shortcut: "ctrl+3",
		MenuOrder: 3, InMenu: Bool(true),
		Space:        SpacePlay, // 乐园·绘梦
		FeatureModel: "imagegen",
		Bindings:     []string{"ImageB"},
		Intents:      []IntentDecl{{ID: "generate", Handler: "GenerateFreeImage"}},
	},
	{
		ID: "gaea", Label: "办公", Icon: "GaeaOffice",
		Page: "GaeaPage", Lazy: true,
		KeepAlive: Bool(true), Layout: "full", Shortcut: "ctrl+4",
		MenuOrder: 4, InMenu: Bool(true),
		Space:        SpaceWork, // 工位主体（任务制工作台）
		FeatureModel: "gaea",
		Bindings:     []string{"OfficeB", "MemoryB", "CostB"}, // §3.1：OfficeB + MemoryB + CostB
		Intents: []IntentDecl{
			{ID: "chat", Handler: "ChatGeneral"}, // 主脑 gaea 域
			{ID: "create", Handler: "GaeaSend"},  // D8：office.create→GaeaSend（office 模块保留）
		},
	},
	{
		ID: "cost", Label: "造价数据库", Icon: "GaeaCost",
		Page: "CostLibraryPage", Lazy: true, // 2026-08-19：成本库从记忆中枢二级分类提升为一级板块
		KeepAlive: Bool(true), Layout: "padded",
		MenuOrder: 5, InMenu: Bool(true),
		Space: SpaceWork, // 工位·造价领域包
		// 2026-11-25 推倒重建：三级造价数据 清单 → 定额 → 工料机（与前端 COST_NAV 同步）。
		Nav: &NavSpec{Children: []NavChild{
			{ID: "bill", Label: "清单"}, {ID: "quotas", Label: "定额"}, {ID: "resources", Label: "工料机"},
		}},
		FeatureModel: "cost",
		Bindings:     []string{"CostB"},
	},
	{
		// 方案库（2026-11-24）：与造价数据库并列的工位资产。历史方案按标题 1~4 级
		// 存取，服务办公板块的「方案」运行模式（录入在方案模式里由模型完成，板块
		// 本身只管浏览与检索）。MenuOrder 与 code/pantheon 同为 6，靠稳定排序紧邻
		// 造价库之后。与前端 manifests.ts 同步翻，防 normalizeManifests 后端字段
		// 优先导致真机/浏览器分裂。
		ID: "proposal", Label: "方案库", Icon: "GaeaProposal",
		Page: "ProposalLibraryPage", Lazy: true,
		KeepAlive: Bool(true), Layout: "padded",
		MenuOrder: 6, InMenu: Bool(true),
		Space:    SpaceWork, // 工位·方案库
		Bindings: []string{"ProposalB"},
	},
	{
		ID: "code", Label: "编程", Icon: "GaeaCode",
		Page: "ProgrammingPage", Lazy: true,
		KeepAlive: Bool(true), Layout: "padded",
		MenuOrder: 6, InMenu: Bool(true),
		Space: SpaceIndependent, // 独立入口：不并入工位/乐园，也不共享工具面
	},
	{
		ID: "pantheon", Label: "众神殿", Icon: "GaeaPantheon",
		Page: "PantheonPage", Lazy: true,
		KeepAlive: Bool(true), Layout: "full",
		MenuOrder: 7, InMenu: Bool(true),
		Space:    SpaceShared, // 议题可来自任一空间，但材料范围由每场议事显式选择
		Bindings: []string{"PantheonB"},
	},
	{
		ID: "memoryhub", Label: "记忆中枢", Icon: "GaeaMemory",
		Page: "MemoryHubPage", Lazy: true,
		KeepAlive: Bool(true), Layout: "padded",
		MenuOrder: 8, InMenu: Bool(true),
		Space: SpaceWork, // 工位·记忆中枢
		// 2026-11-28 记忆中枢重构：左轨 = 星图（默认）/ 全部记忆 / 各来源 / 探索 / 汇总。
		// 与前端 boards/manifests.ts 的 MEMORYHUB_NAV 同步。
		Nav: &NavSpec{Children: []NavChild{
			{ID: "atlas", Label: "星图"}, {ID: "all", Label: "全部记忆"},
			{ID: "office", Label: "办公记忆"}, {ID: "profile", Label: "用户画像"},
			{ID: "wenxue", Label: "图文记忆"}, {ID: "whisper", Label: "聊天记忆"},
			{ID: "graph", Label: "记忆图谱"}, {ID: "materials", Label: "项目资料"},
			{ID: "digitallife", Label: "数字生命"}, {ID: "database", Label: "数据库"},
			{ID: "summary", Label: "汇总"},
		}},
		Bindings: []string{"MemoryB", "CostB"}, // 记忆库聚合（成本库已独立为一级板块）
	},
	{
		ID: "modelcenter", Label: "模型中心", Icon: "GaeaModel",
		Page: "ModelCenterPage", Lazy: true,
		KeepAlive: Bool(true), Layout: "padded",
		MenuOrder: 9, InMenu: Bool(true),
		Space:    SpaceShared, // 模型设置共用
		Bindings: []string{"ModelB"},
	},
	{
		ID: "characterlib", Label: "角色库", Icon: "GaeaCharacter",
		Page: "CharacterLibraryPage", Lazy: true,
		KeepAlive: Bool(true), Layout: "padded",
		MenuOrder: 10, InMenu: Bool(true),
		Space:        SpacePlay, // 乐园·角色资产
		FeatureModel: "characterlib",
		Bindings:     []string{"CharlibB"},
	},
	{
		ID: "settings", Label: "设置", Icon: "SettingOutlined",
		Page: "SettingsPage", Lazy: true,
		KeepAlive: Bool(true), Layout: "padded",
		MenuOrder: 11, InMenu: Bool(false), // 附 B #12：不进菜单，右上角按钮入口
		Space: SpaceShared, // 全局设置
		Nav: &NavSpec{Children: []NavChild{
			{ID: "general", Label: "通用"}, {ID: "chat", Label: "聊天"},
			{ID: "novel", Label: "小说"}, {ID: "imagegen", Label: "绘梦"},
			{ID: "office", Label: "办公"}, {ID: "model", Label: "模型"},
			{ID: "security", Label: "安全"}, {ID: "data", Label: "数据"},
			{ID: "about", Label: "关于"},
		}},
		Bindings: []string{"CoreB"}, // §3.1：CoreB(部分)
	},
	{
		ID: "weixin", Label: "微信助手", Icon: "WechatOutlined",
		Page:      "WeixinPage", // v4.4 触点落地（扫码绑定 + 离线代办提醒）
		Lazy:      true,
		KeepAlive: Bool(true), Layout: "padded",
		MenuOrder: 12, InMenu: Bool(true), // v4.4：进 rail + 首页左翼书房格
		Space: SpaceWork, // 书房触点（微信远程任务入口，§10.3/§10.4）
	},
	{
		ID: "schedule", Label: "进度计划", Icon: "GaeaSchedule",
		Page: "SchedulePage", Lazy: true, // v4.110.0：工程进度计划（横道图/单代号/双代号三视图，前端自治）
		KeepAlive: Bool(true), Layout: "padded",
		// 2026-11-14 用户拍板：进度板块从办公板块分离为一级板块（撤 v4.168.0 瘦身刀1 的
		// InMenu:false 合并语义）。办公侧承接入口保留：文件面 .gsched 摘要卡、命令面板项、
		// 右栏一级 Tab（ScheduleTool）。与前端 manifests.ts 同步翻，防 normalizeManifests
		// 后端字段优先导致真机/浏览器分裂。
		MenuOrder: 13, InMenu: Bool(true),
		Space:        SpaceWork, // 工位·进度计划
		FeatureModel: "schedule",
	},
	{
		// 文学板块（2026-11-15 二次改造）：办公板块的完整前端拷贝（frontend/src/wenxue/），
		// 文件面已隔离=WenxueB（工作空间限定 C:\AI\tuwen，每部小说一个子目录）；
		// 会话/聊天引擎独立装配（案A，feature=wenxue 绑定）。2026-11-15 小说板块
		// 退役后接替其一级导航位（menuOrder 2 + GaeaLiterature + ctrl+2，用户拍板
		// 「一级图标给文学板块」）。与前端 manifests.ts 同步翻，防 normalizeManifests
		// 后端字段优先导致真机/浏览器分裂。
		ID: "wenxue", Label: "文学", Icon: "GaeaLiterature",
		Page: "WenxuePage", Lazy: true,
		KeepAlive: Bool(true), Layout: "full", Shortcut: "ctrl+2",
		MenuOrder: 2, InMenu: Bool(true),
		Space:        SpaceWork, // 工位·文学工作台（图文，工作空间限 tuwen 根）
		FeatureModel: "wenxue",
		// 绑定门面声明（2026-11-17 审查批5 刀3 修正）：MemoryB/CostB 在 wenxue
		// UI 零消费（调查实证 130 短名里 0 调用），摘出纸面口径。注意本字段
		// 运行时无消费者（bindings_manifest 生成物无条件挂 11 门面，前端代理
		// 按方法名扫全门面）——桥面真实边界=mappings.ts 的映射目标；办公域
		// 专属件在 wenxue UI 的真实消费为零（45/234 全为共享底座+导出链）。
		Bindings: []string{"WenxueB", "OfficeB"},
	},
	{
		// 运行监测（2026-10-19，参照 Strata Monitor 仪表盘）：本机系统资源 +
		// 引擎状态 + Strata 系引擎 /metrics 遥测 + gaea 侧最近调用记账的
		// 聚合仪表盘。数据源 App.RuntimeMonitor（runtime_monitor.go）。
		ID: "runtime", Label: "运行监测", Icon: "GaeaRuntime",
		Page: "RuntimePage", Lazy: true,
		KeepAlive: Bool(true), Layout: "padded",
		MenuOrder: 15, InMenu: Bool(true),
		Space:    SpaceShared, // 两空间共用（监测的是同一台机器）
		Bindings: []string{"ModelB"},
	},
}

// BuiltinManifests 返回 canonical 板块 manifest 清单（拷贝，调用方可安全修改）。
// 供 GetBoardManifests（前端/审计）与启动自检使用。
func BuiltinManifests() []Manifest {
	out := make([]Manifest, len(builtinManifests))
	copy(out, builtinManifests)
	return out
}

// Builtins 返回 canonical 板块实例清单（模块注册表 manifest 驱动装配用）。
// 每个实例都以 builtinManifests 为单一数据源；Init 为声明式空装配。
func Builtins() []Board {
	manifests := BuiltinManifests()
	out := make([]Board, 0, len(manifests))
	for i := range manifests {
		m := manifests[i] // 拷贝，避免闭包捕获循环变量
		out = append(out, boardFromManifest(m))
	}
	return out
}

// CanonicalIDs 返回 canonical 业务板块的 id（验收断言用）。sin 与 knowledge
// 均已退役并整体删除
// （2026-10-27 撤导航、2026-11-15 拍板全删：SinB 门面/功能绑定/前端同步拆除）。
// novel 同日退役（板块+NovelB 门面+功能绑定全拆），文学板块接替其一级导航位。
func CanonicalIDs() []string {
	return []string{"chat", "imagegen", "gaea", "cost", "proposal", "code", "pantheon", "memoryhub", "modelcenter", "characterlib", "settings", "weixin", "schedule", "wenxue", "runtime"}
}
