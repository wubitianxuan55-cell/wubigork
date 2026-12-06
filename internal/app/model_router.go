package app

import (
	"encoding/json"
	"log/slog"
	"strconv"
	"sync"

	"github.com/gaea/gaea/internal/config"
	"github.com/gaea/gaea/internal/modelengine"
)

// routeModel 解析功能域生效的 (engine, model, source)。
// 降级链：功能绑定 → 全局活跃 → 首个可用引擎。
// source: feature | global | fallback（供前端与诊断展示）。
// 全局离线模式（v4.8，offline_mode）开启时只允许本地引擎
// （EngineType.IsLocal：herdsman/breeze/strata/llama）——云端引擎在各步一律
// 跳过；无本地可用则返回空（调用方按「模型不可用」既有降级路径处理）。
// TTS-only 引擎（breeze）对 routeModel 的全部 feature 无能力（语音
// 消费走 TTS 专用链，不经此处），三步一律跳过——breeze 接入时实测暴露：
// 离线 fallback「首个启用引擎」曾把 chat 误路由到语音引擎（当时 cosyvoice
// 靠注册序排在 herdsman 之后侥幸未触发；cosyvoice 引擎已于 2026-11-04 退役）。
func (c *core) routeModel(feature string) (engine, model, source string) {
	offline := c.cfg != nil && c.cfg.GetOfflineMode()
	// 1. 功能绑定（功能启用 + 引擎必须存在且启用；FeatureModelBar 停用后回退全局）
	if eng, m := c.cfg.GetFeatureModel(feature); c.cfg.GetFeatureModelEnabled(feature) && eng != "" && m != "" {
		if e, ok := c.engineMgr.GetEngine(eng); ok && engineRoutable(e, offline) {
			c.emitModelRoute(feature, eng, m, "feature")
			return eng, m, "feature"
		}
	}
	// 2. 全局活跃引擎（存在且启用）
	if eng := c.GetActiveEngine(); eng != "" {
		if e, ok := c.engineMgr.GetEngine(eng); ok && engineRoutable(e, offline) {
			model = c.GetActiveModel()
			if model == "" {
				if dm, err := c.engineMgr.GetDefaultModel(eng); err == nil {
					model = dm
				}
			}
			if model == "" && eng == "xai" {
				model = config.GetModelMem(c.cfg)
			}
			c.emitModelRoute(feature, eng, model, "global")
			return eng, model, "global"
		}
	}
	// 3. 首个启用引擎兜底
	for _, e := range c.engineMgr.GetEngines() {
		if !engineRoutable(&e, offline) {
			continue
		}
		m, _ := c.engineMgr.GetDefaultModel(e.ID)
		c.emitModelRoute(feature, e.ID, m, "fallback")
		return e.ID, m, "fallback"
	}
	c.emitModelRoute(feature, "", "", "")
	return "", "", ""
}

// engineRoutable 引擎可否作为功能域的路由目标：已启用、非 TTS-only、
// 离线模式下必须本地（EngineType.IsLocal，数据不出本机总闸）。routeModel
// 三步与聊天 / 图文预检共用单源——2026-12 审计 AP1-03：这个四子句判断此前
// 手抄四处（预检那处漏改即「离线模式下聊天主链路仍可走云端」的隐私回归）。
func engineRoutable(e *modelengine.EngineConfig, offline bool) bool {
	return e.Enabled && !isTTSOnlyEngine(e.Type) && !(offline && !e.Type.IsLocal())
}

// isTTSOnlyEngine TTS-only 引擎（只能合成语音，不能当 LLM/视觉等路由目标）。
func isTTSOnlyEngine(t modelengine.EngineType) bool {
	return t == modelengine.EngineBreeze
}

// emitModelRoute 发布路由决策（ctx 未启动时跳过，测试安全）。
// 附带量化红线检查（阶段十 10.1）：本地引擎 + 已识别量化档 <Q4 → 发一次
// model.quant.warn 警告（per feature+model 去重——routeModel 每次采样都跑，
// 警告不能刷屏；换模型/换 feature 会重新评估一次）。
func (c *core) emitModelRoute(feature, engine, model, source string) {
	if c.ctx == nil {
		return
	}
	c.emit("model.route", map[string]interface{}{
		"feature": feature, "engine": engine, "model": model, "source": source,
	})
	if w := c.quantToolCallWarnOnce(feature, engine, model); w != "" {
		c.emit("model.quant.warn", map[string]interface{}{
			"feature": feature, "engine": engine, "model": model, "message": w,
		})
	}
}

// quantWarnOnce 已警告过的 feature+model 组合（进程生命周期内一次——重启后
// 重评一次无妨，会话中途不刷屏）。
var quantWarnOnce sync.Map

// quantToolCallWarnOnce 工具调用低比特红线（10.1）：本地引擎 + 量化 <Q4 →
// 返回警告文案（每 feature+model 一次）；其余返回空。
func (c *core) quantToolCallWarnOnce(feature, engine, model string) string {
	if c.engineMgr == nil || model == "" {
		return ""
	}
	e, ok := c.engineMgr.GetEngine(engine)
	if !ok {
		return ""
	}
	w := modelengine.ToolCallQuantWarning(e.Type, model)
	if w == "" {
		return ""
	}
	key := feature + "\x00" + engine + "\x00" + model
	if _, loaded := quantWarnOnce.LoadOrStore(key, true); loaded {
		return ""
	}
	slog.Warn("工具调用低比特量化警告", "feature", feature, "engine", engine, "model", model)
	return w
}

// QuantSuitability 返回模型的任务面适用面标注（Wails 绑定，阶段十 10.2 推荐
// 位/绑定卡展示用；survey §5.3 量化共识：文风容忍低量化、知识/agent 建议 ≥Q4）。
// 无量化标记返回空串（宁缺勿误）。零状态纯函数，直调 modelengine。
func (a *App) QuantSuitability(model string) (string, error) {
	return modelengine.QuantSuitability(model), nil
}

// GetModelRoute 返回功能域当前生效路由（Wails 绑定，前端模型中心展示用）。
func (a *App) GetModelRoute(feature string) (string, error) {
	eng, model, source := a.routeModel(feature)
	b, _ := json.Marshal(map[string]string{
		"feature": feature, "engine": eng, "model": model, "source": source,
		"quantWarn": a.quantToolCallWarnOnce(feature, eng, model),
	})
	return string(b), nil
}

// routeSensitiveLocal 敏感域（成本/报价）AI 路由（S2-4/D8）：
// 敏感域本地化开关开启时，成本/报价类 AI 操作强制路由本地 Herdsman
// （商务数据不出本机）；herdsman 引擎不可用/停用时回退常规路由
// （功能绑定 → 全局 → 兜底），保证功能可用性。source 标记
// "sensitive-local" 供前端与诊断展示。
func (c *core) routeSensitiveLocal(feature string) (engine, model, source string) {
	if !c.cfg.GetSensitiveLocal() {
		return c.routeModel(feature)
	}
	return c.routeHerdsmanLocal(feature, "sensitive-local")
}

// routeOfficeLocal 办公板块功能级 AI 路由（2026-08-28，本地优先强化）：
// 办公本地优先开关开启时，Word/Excel AI 编辑、资料摘要、知识导入、记忆整理
// 等功能级调用优先路由本地 Herdsman（数据不出本机、省 token）；
// herdsman 不可用/停用时回退常规路由，保证功能可用性。source 标记
// "office-local" 供前端与诊断展示。聊天主 agent（统筹规划）仍按用户绑定的
// 模型走，不受本策略影响——本地小模型不足以承担复杂工具编排。
func (c *core) routeOfficeLocal(feature string) (engine, model, source string) {
	if !c.cfg.GetOfficeLocal() {
		return c.routeModel(feature)
	}
	return c.routeHerdsmanLocal(feature, "office-local")
}

// routeHerdsmanLocal 公共实现：开关已开时，若本地 Herdsman 引擎可用则强制
// 路由本地，否则回退常规路由。source 由调用方指定（sensitive-local /
// office-local），前端与诊断据此区分策略来源。
//
// 2026-09-27 实证修复：引擎记录里的 DefaultModel 是持久化值，模型卸载/换库
// 后不跟着清——直发 Herdsman 必 400 model_not_installed（用户实锤：选中文本
// AI 编辑路由到已卸载的陈旧模型）。现对显式默认模型校验「已安装清单」，不在
// 即回退常规路由（= 办公当前模型，用户期望口径）；从未设默认时保留既有
// 「首个已安装」兜底（清单本身来自安装集，无陈旧风险）。
func (c *core) routeHerdsmanLocal(feature, source string) (engine, model, sourceOut string) {
	if c.engineMgr != nil {
		if eng, ok := c.engineMgr.GetEngine("herdsman"); ok && eng.Enabled && eng.BaseURL != "" {
			installed := make(map[string]bool, len(eng.Models))
			for _, m := range eng.Models {
				installed[m.ID] = true
			}
			m := eng.DefaultModel
			switch {
			case m == "" && len(eng.Models) > 0:
				m = eng.Models[0].ID
			case m != "" && !installed[m]:
				slog.Warn("herdsman 默认模型未安装，本地优先回退常规路由（办公当前模型）",
					"feature", feature, "stale_model", m, "installed", len(installed))
				c.emitModelRoute(feature, "herdsman", m, source+"-stale-model")
				return c.routeModel(feature)
			}
			if m == "" {
				return c.routeModel(feature)
			}
			c.emitModelRoute(feature, "herdsman", m, source)
			return "herdsman", m, source
		}
	}
	return c.routeModel(feature)
}

// GetOfficeLocal 读取办公本地优先开关（Wails 绑定，默认开启）。
func (a *App) GetOfficeLocal() bool {
	return a.cfg.GetOfficeLocal()
}

// SetOfficeLocal 设置办公本地优先开关并持久化（true=办公功能级 AI 调用优先
// 本地 Herdsman；false=按常规路由可回云端）。
func (a *App) SetOfficeLocal(enabled bool) error {
	a.cfg.SetOfficeLocal(enabled)
	if err := config.Save(config.KeyOfficeLocal, strconv.FormatBool(enabled)); err != nil {
		slog.Warn("保存办公本地优先开关失败", "error", err)
		return err
	}
	slog.Info("办公本地优先开关已更新", "enabled", enabled)
	return nil
}

// GetSensitiveLocal 读取敏感域本地化开关（Wails 绑定，默认开启）。
func (a *App) GetSensitiveLocal() bool {
	return a.cfg.GetSensitiveLocal()
}

// GetOfflineMode 读取全局离线模式开关（Wails 绑定，默认关闭；true=所有 AI
// 路由只允许本地引擎，云端一律跳过）。
func (a *App) GetOfflineMode() bool {
	return a.cfg.GetOfflineMode()
}

// SetOfflineMode 设置全局离线模式开关并持久化（true=数据不出本机总闸：
// 功能绑定/全局活跃/兜底三步全滤云端引擎，无本地可用走「模型不可用」降级）。
func (a *App) SetOfflineMode(enabled bool) error {
	a.cfg.SetOfflineMode(enabled)
	if err := config.Save(config.KeyOfflineMode, strconv.FormatBool(enabled)); err != nil {
		slog.Warn("保存全局离线模式开关失败", "error", err)
		return err
	}
	slog.Info("全局离线模式开关已更新", "enabled", enabled)
	return nil
}

// GetEngineFailover 读取引擎故障转移开关（Wails 绑定，默认关闭；true=聊天
// 请求链首请求网络类失败或 HTTP 408/429/5xx 时换候选引擎重试一次）。
func (a *App) GetEngineFailover() bool {
	return a.cfg.GetEngineFailover()
}

// SetEngineFailover 设置引擎故障转移开关并持久化（~/.gaea_config.json
// engine_failover_enabled；关闭即现状，请求路径零改动）。
func (a *App) SetEngineFailover(enabled bool) error {
	a.cfg.SetEngineFailover(enabled)
	if err := config.Save(config.KeyEngineFailover, strconv.FormatBool(enabled)); err != nil {
		slog.Warn("保存引擎故障转移开关失败", "error", err)
		return err
	}
	slog.Info("引擎故障转移开关已更新", "enabled", enabled)
	return nil
}

// SetSensitiveLocal 设置敏感域本地化开关并持久化（true=成本/报价 AI 走本地
// Herdsman；false=按常规路由可回云端）。
func (a *App) SetSensitiveLocal(enabled bool) error {
	a.cfg.SetSensitiveLocal(enabled)
	if err := config.Save(config.KeySensitiveLocal, strconv.FormatBool(enabled)); err != nil {
		slog.Warn("保存敏感域本地化开关失败", "error", err)
		return err
	}
	slog.Info("敏感域本地化开关已更新", "enabled", enabled)
	return nil
}
