// model.ts — ModelBindings（AppBindings 分域接口之一，Go ModelB 门面）：
// 模型/供应商设置/权限/本地模型调度（保活/预载/换模预估）域。
import type {
  ModelInfo,
  ModelSwitchEstimate,
  SettingsView,
} from "../types";
// W3 FE1-03 legacy 转正：引擎管理族的 FE 类型单源在 api/engines（type-only，
// 随编译擦除；与 http.ts → api/httpToken 同向依赖）。
import type {
  BenchmarkRequest,
  BenchmarkRunSummary,
  EngineConfig,
  EngineStatus,
  EngineUpdateCheckResult,
  HerdsmanCatalog,
  HerdsmanLaunchPreset,
  HerdsmanModelStats,
  HerdsmanOpResult,
  ManagedEngineStartResult,
  ManagedEngineStatusResult,
  ManagedEngineStopResult,
  ModelStatsSummary,
  StreamProbeResult,
  UsageOverview,
} from "../../../api/engines";

export interface ModelBindings {
  Models(): Promise<ModelInfo[]>;
  SetModel(name: string): Promise<void>;
  // Settings panel: read the resolved config; the whole-view write path is
  // SaveSettings, plus two single-field setters that still have callers
  // (SetDefaultModel; SetAgentParams drives the temperature slider). The other
  // per-field setters and the provider-panel bindings were removed 2026-12-06
  // (audit AP1-01/AP4-05): no caller on either side. Secrets go through the
  // model centre (SetDeepseekKey / SetGlmKey / AddCustomEngine).
  Settings(): Promise<SettingsView>;
  SetDefaultModel(ref: string): Promise<void>;
  SetAgentParams(temperature: number, maxSteps: number, systemPrompt: string): Promise<void>;
  // SetPermLevel controls permission strictness: "ask" (default, prompt before writes),
  // "auto" (allow writes without asking), or "yolo" (skip all prompts).
  SetPermLevel(level: string): Promise<void>;
  // 办公运行模式（2026-11-21 众神殿 pan_1795202763988 终案，Gaea 前缀同名直调）：
  // SetOfficeRunMode 只登记默认档（standard|cost|proposal，立即返回不重建）——
  // 当前会话保持现有档，GaeaNewSession 发现配置档≠引擎档时先重建再建会话
  // （「新会话生效」）。OfficeRunMode 返回 {configured, active, hide, extras}。
  GaeaSetOfficeRunMode(mode: string): Promise<void>;
  GaeaOfficeRunMode(): Promise<OfficeRunModeViewB>;
  // 能力面板「工具」tab 装配面（2026-11-21 面板缝）：从引擎主注册表活取
  // （含模式藏面 hidden 灰显）；引擎未初始化时 tools 空——前端落静态清单兜底。
  GaeaToolSurface(): Promise<ToolSurfaceViewB>;
  WenxueToolSurface(): Promise<ToolSurfaceViewB>;
  // 工具面双轴（2026-11-21 众神殿 pan_1795224680124 终案）：GaeaToolFace 返回
  // {face, mode, groups[{id,label,count,enabled,overridable,note}], overrides}；
  // 三个写口只登记默认值（新会话生效，不重建）。
  GaeaToolFace(): Promise<ToolFaceViewB>;
  GaeaSetToolFace(face: string): Promise<void>;
  GaeaSetToolGroup(group: string, enabled: boolean): Promise<void>;
  GaeaResetToolGroups(): Promise<void>;
  // 电脑操控注册闸（2026-11-21 用户问询后补 UI）：开关写 [computer_use].enabled，
  // 新会话重建后整族注册（boot 期注册闸）。
  GaeaSetComputerUseEnabled(enabled: boolean): Promise<void>;
  // ── 阶段 5 T5-3 本地模型调度纵深 ──
  // KeepWarmGet/KeepWarmSet 保活开关：空闲时定期轻量探测，防止本地模型被卸载
  // （~/.gaea_config.json 持久化，重启后仍生效）。
  KeepWarmGet(): Promise<boolean>;
  KeepWarmSet(enabled: boolean): Promise<void>;
  // PreloadPlanGet/PreloadPlanSet 启动自动预载开关：启动时后台预载常用本地模型，
  // 减少首次对话等待。
  PreloadPlanGet(): Promise<boolean>;
  PreloadPlanSet(enabled: boolean): Promise<void>;
  // ModelSwitchEstimate 换模预估：目标本地模型 hot/cold/download/unknown，
  // 前端在非 hot 时提示预计等待并让用户确认是否继续切换。v4.126 刀2 起
  // 按目标模型口径覆盖全部本地引擎（herdsman/strata/llama）；model 省略
  // 时后端回退引擎默认模型。
  ModelSwitchEstimate(engineID: string, model?: string): Promise<ModelSwitchEstimate>;
  // Feature Model 功能级模型绑定（写侧，Go ModelB.SetFeatureModel 3 参 /
  // SetFeatureModelEnabled 2 参，wailsjsCompat 直调转正；useBindState 消费，
  // feature 取值 chat/whisper/office/gaea/wenxue/characterlib）。
  SetFeatureModel(feature: string, engineID: string, modelName: string): Promise<void>;
  SetFeatureModelEnabled(feature: string, enabled: boolean): Promise<void>;
  // GetActiveModel 当前活跃模型名（空=无可用引擎，Go ModelB.GetActiveModel，
  // 同批转正；api/settings.ts getActiveModel / 模型中心 / MainLayout 消费）。
  GetActiveModel(): Promise<string>;
  // ── 路由学习四名（阶段七 7.1-2，Go ModelB 同名；模型中心「成本归因」tab
  // 经 api/engines.ts App() 兼容通道消费）。视图形状局部重述对齐
  // api/engines.ts 的 RouteLedgerView/RouteSuggestionsView（api 层 import 会成
  // api→gaea→api 环，字段漂移由 mock-contract-route 契约测试兜底——herdsman 先例）。──
  GaeaRouteLedger(): Promise<RouteLedgerViewB>;
  GaeaRouteSuggestions(): Promise<RouteSuggestionsViewB>;
  GaeaRouteSuggestionApply(id: string): Promise<void>;
  GaeaRouteSuggestionIgnore(id: string): Promise<void>;
  // GaeaLocalServiceModels 本机内嵌/直连服务模型卡（模型中心本地服务五卡
  // 212b34a0；api/engines.ts App() 兼容通道消费，此处认领过 drift 方向二——
  // 视图形状局部重述同 RouteLedger 先例，字段漂移由消费方测试兜底）。
  GaeaLocalServiceModels(): Promise<LocalServiceModelB[]>;
  // ── W3 FE1-03 legacy 转正（2026-12-08）：模型中心引擎管理族 46 名 ──
  // 曾只走 window.go.app.App 兼容代理（不进 invoke：无 BridgeError 归一、
  // 无 gaea.log 留痕、绕过空间门控、无 mock 回退），api/engines 的 App()
  // 帮手现在统一走 bridge app。签名与 wailsjs 生成件逐名对齐，FE 类型
  // 单源 api/engines（SetDeepseekKey 等密钥面在 model.ts 的去处是本文件
  // 既有注释早已预告的）。
  StrataEngineStatus(): Promise<ManagedEngineStatusResult>;
  StrataEngineStart(profile: string): Promise<ManagedEngineStartResult>;
  StrataEngineStop(): Promise<ManagedEngineStopResult>;
  WhirlEngineStatus(): Promise<ManagedEngineStatusResult>;
  WhirlEngineStop(): Promise<ManagedEngineStopResult>;
  GetEngines(): Promise<EngineConfig[]>;
  SaveEngine(cfg: EngineConfig): Promise<void>;
  AddCustomEngine(name: string, baseURL: string, apiKey: string): Promise<string>;
  UpdateCustomEngine(engineID: string, name: string, baseURL: string, apiKey: string): Promise<void>;
  RemoveCustomEngine(engineID: string): Promise<void>;
  TestEngineConnection(engineID: string): Promise<EngineStatus>;
  // Go 返回 modelengine.EngineModelRow（ref/provider/model/current…），
  // 与前端目录 ModelInfo（id/owned_by）不同形——消费方按需收窄。
  RefreshEngineModels(engineID: string): Promise<Array<{ ref: string; provider: string; model: string; current: boolean; local?: boolean; status?: string; label?: string }>>;
  SetActiveEngine(engineID: string): Promise<void>;
  GetActiveEngine(): Promise<string>;
  SetEngineDefaultModel(engineID: string, modelName: string): Promise<void>;
  GetEngineFailover(): Promise<boolean>;
  SetEngineFailover(enabled: boolean): Promise<void>;
  EngineUpdateCheck(engineID: string): Promise<EngineUpdateCheckResult>;
  QuantSuitability(model: string): Promise<string>;
  GetModelMonitor(): Promise<unknown>;
  RuntimeMonitor(): Promise<unknown>;
  GetModelCallStats(): Promise<ModelStatsSummary>;
  ResetModelCallStats(): Promise<void>;
  GetActiveOCRModel(): Promise<{ engine: string; model: string }>;
  SetActiveOCRModel(engineID: string, modelID: string): Promise<void>;
  SetDeepseekKey(apiKey: string): Promise<void>;
  GetDeepseekKeyStatus(): Promise<{ configured: boolean; masked: string }>;
  SetGlmKey(apiKey: string): Promise<void>;
  SetGlmEndpoint(family: string): Promise<void>;
  GetGlmKeyStatus(): Promise<{ configured: boolean; masked: string }>;
  SetOpencodeGoKey(apiKey: string): Promise<void>;
  GetOpencodeGoKeyStatus(): Promise<{ configured: boolean; masked: string }>;
  GaeaGetUsdCnyRate(): Promise<number>;
  GaeaSetUsdCnyRate(rate: number): Promise<void>;
  HerdsmanModelCatalog(): Promise<HerdsmanCatalog>;
  HerdsmanLaunchPresets(): Promise<HerdsmanLaunchPreset[]>;
  HerdsmanModelStats(): Promise<HerdsmanModelStats>;
  HerdsmanModelStart(model: string): Promise<HerdsmanOpResult>;
  HerdsmanModelStop(model: string): Promise<HerdsmanOpResult>;
  HerdsmanModelDownload(model: string): Promise<HerdsmanOpResult>;
  HerdsmanModelUninstall(model: string): Promise<HerdsmanOpResult>;
  GaeaUsageOverview(): Promise<UsageOverview>;
  GaeaBenchmarkList(): Promise<BenchmarkRunSummary[]>;
  GaeaBenchmarkStart(req: BenchmarkRequest): Promise<string>;
  GaeaBenchmarkExport(id: string, dir: string): Promise<string>;
  GaeaBenchmarkStreamProbe(model: string): Promise<StreamProbeResult>;
  // 安全开关三对（SecurityPanel 消费；审计 FE1-03 的 7 名安全面之六，
  // 第 seven 名 GetLanExposure 走的是探针接口不在此列）。
  GetSensitiveLocal(): Promise<boolean>;
  SetSensitiveLocal(v: boolean): Promise<void>;
  GetOfficeLocal(): Promise<boolean>;
  SetOfficeLocal(v: boolean): Promise<void>;
  GetOfflineMode(): Promise<boolean>;
  SetOfflineMode(v: boolean): Promise<void>;
  // 模型路由面（useBindState 消费）：GetModelRoute 按功能键回 JSON 串
  // （chat/office/gaea/wenxue/vision/characterlib/routine），VisionRoute 回
  // 识图实际生效路由（跟随聊天模型压过 func_vision 绑定）。
  GetModelRoute(feature: string): Promise<string>;
  VisionRoute(): Promise<string>;
  // Herdsman LAN 暴露检测（H0-4；SecurityBanner / SecurityPanel 消费，
  // mock/HTTP 环境缺席——调用方可选链降级）。
  HerdsmanSecurityCheck(): Promise<{
    config_path: string;
    exposed: boolean;
    port: number;
    config_missing: boolean;
    parse_error?: string;
    guidance?: string;
  }>;
  // xAI 登录三件（appStore 消费；与 GetActiveModel 同族归模型域）。
  Login(): Promise<void>;
  GetLoginStatus(): Promise<boolean>;
  Logout(): Promise<void>;
}

// LocalServiceModelB 与 api/engines.ts LocalServiceModel 同形（环规避先例）。
export interface LocalServiceModelB {
  engineId: string;
  modelId: string;
  name: string;
  kind: string;
  detail: string;
  ready: boolean;
}

// OfficeRunModeViewB 与 Go app.OfficeRunModeView 同形（「查看配置」诚实面：
// configured=默认档，active=引擎实际档；hide=该档隐藏的专用工具，extras=该档
// 追加的内嵌技能）。
export interface OfficeRunModeViewB {
  configured: string;
  active: string;
  hide: string[];
  extras: string[];
}

// ToolSurfaceViewB 与 Go app.ToolSurfaceView 同形：board=gaea|wenxue；
// mode=引擎实际运行模式（wenxue 恒空）；tools=主注册表全量装配面（含 hidden）。
export interface ToolSurfaceViewB {
  board: string;
  mode: string;
  tools: ToolSurfaceEntryB[];
}

// ToolSurfaceEntryB 与 Go control.ToolSurfaceEntry 同形：description=模型可见
// 口径（CompactDescriptor 工具给紧凑描述）；hidden=模式藏面（协议层按名可调）；
// group=功能组 id（""=core，组开关数据源）。
export interface ToolSurfaceEntryB {
  name: string;
  description: string;
  source: string;
  group: string;
  hidden: boolean;
}

// ToolFaceViewB 与 Go app.ToolFaceView 同形（工具面双轴视图）。
export interface ToolFaceViewB {
  face: string;
  mode: string;
  groups: ToolFaceGroupViewB[];
  overrides: Record<string, boolean>;
}

export interface ToolFaceGroupViewB {
  id: string;
  label: string;
  count: number;
  enabled: boolean;
  overridable: boolean;
  // gate=true=注册闸组（computer）：开关走 GaeaSetComputerUseEnabled。
  gate: boolean;
  note: string;
}

// RouteLedgerTotalB 账本总计（与 api/engines.ts RouteLedgerTotal 同形）。
export interface RouteLedgerTotalB {
  calls: number;
  tokens_in: number;
  tokens_out: number;
  cost_cny: number;
  avg_ms: number;
  success_rate: number; // 0-1；无调用时 0
}

// FeatureUsageSummaryB 单个 feature×engine×model 桶账目行。
export interface FeatureUsageSummaryB {
  feature: string; // 功能绑定键；空串=历史/未标记
  engine_id: string;
  model: string;
  calls: number;
  tokens_in: number;
  tokens_out: number;
  cost_cny: number;
  avg_ms: number;
  success_rate: number; // 0-1
}

// RouteLedgerViewB 路由账本（GaeaRouteLedger 返回形状）。
export interface RouteLedgerViewB {
  generated_at: string;
  total: RouteLedgerTotalB;
  features: FeatureUsageSummaryB[]; // feature="" 桶=未标记，排序最后
}

// RouteEndpointB 建议绑定端点。
export interface RouteEndpointB {
  engine_id: string;
  model: string;
}

// RouteSuggestionTargetB 建议目标（含质量/成本供展示）。
export interface RouteSuggestionTargetB {
  engine_id: string;
  model: string;
  is_local: boolean;
  success_rate?: number; // 无样本时缺省
  cost_cny: number;
}

// RouteSuggestionB 一条改绑建议。
export interface RouteSuggestionB {
  id: string;
  feature: string;
  reason: string;
  evidence: string;
  from: RouteEndpointB;
  to: RouteSuggestionTargetB;
  score_gap: number;
}

// RouteSuggestionsViewB 建议视图（GaeaRouteSuggestions 返回形状）。
export interface RouteSuggestionsViewB {
  generated_at: string;
  suggestions: RouteSuggestionB[];
}
