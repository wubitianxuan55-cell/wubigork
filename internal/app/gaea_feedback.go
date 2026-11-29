package app

// AI 反馈库绑定（2026-11-20 立项：ai_feedback 工具收集模型侧反馈 →
// <userDir>/ai-feedback.jsonl；记忆面板「AI 反馈」区经此两绑定查看/删除，
// 导出 md 由前端组文本走 saveFileAs（不新增后端导出面））。
//
// 2026-11-29 记忆体系重建：库路径改从配置取（此前挂在旧记忆包的快照上，旧体系
// 一拆就断）；文件位置不变，迁进新记忆根的 _feedback 是包 1b 的事。

import (
	"fmt"

	gaeaConfig "github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/feedback"
)

// aiFeedbackDir 返回 AI 反馈库所在的用户目录；解析不了返回空串。
func aiFeedbackDir() string {
	return gaeaConfig.MemoryUserDir()
}

// GaeaAIFeedbackList 返回全部 AI 反馈（新→旧）。库是全局的（跨板块收集），
// 不做空间过滤——工具入参 board 已记录板块，面板按需筛选。
func (a *App) GaeaAIFeedbackList() []feedback.Item {
	dir := aiFeedbackDir()
	if dir == "" {
		return []feedback.Item{}
	}
	return feedback.List(dir)
}

// GaeaAIFeedbackDelete 按 ID 删除一条反馈（面板逐条清理）。
func (a *App) GaeaAIFeedbackDelete(id string) error {
	dir := aiFeedbackDir()
	if dir == "" {
		return fmt.Errorf("用户目录解析不了，AI 反馈库不可用")
	}
	ok, err := feedback.Delete(dir, id)
	if err != nil {
		return err
	}
	if !ok {
		return fmt.Errorf("反馈条目 %s 不存在（可能已被删除）", id)
	}
	return nil
}
