package app

// AI 反馈库：进程级单例与绑定（2026-11-20 立项；2026-11-29 记忆中枢包 1b 加强）。
//
// 反馈是开发台账，不是记忆（2026-11-29 用户令）：
//
//   - 独立成库 %APPDATA%\gaea\feedback\（与记忆根 memory\ 平级），一条一个文件；
//     任何反馈内容都不进模型上下文——不进前缀、不进召回、memory_search 查不到、
//     批次文件不自动注入。
//   - 写入不问用户：模型经 ai_feedback 工具直写，提不提由模型判断；系统只在循环
//     守卫触发时提醒它。旧库 <userDir>\ai-feedback.jsonl 开库时一次性导入。
//
// 这里的绑定是分诊面：看、改状态与去向、并重复、生成批次、删除。批次文档由前端
// 经 saveExportBlob 落盘（不新增后端写任意路径的面）。

import (
	"fmt"
	"path/filepath"
	"strings"
	"sync"

	gaeaConfig "github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/feedback"
)

func init() { feedback.SetAppVersion(AppVersion) }

var (
	feedbackMu       sync.Mutex
	feedbackInstance *feedback.Store
	// feedbackOverride 是测试注入的隔离反馈库（不碰真实用户目录）。
	feedbackOverride *feedback.Store
)

// SetFeedbackStoreForTest 注入隔离的反馈库（测试用）；nil = 恢复按真实环境装配。
func SetFeedbackStoreForTest(st *feedback.Store) {
	feedbackMu.Lock()
	defer feedbackMu.Unlock()
	feedbackInstance = nil
	feedbackOverride = st
}

// ResetFeedbackStoreForTest 清掉注入与缓存的单例（测试收尾用）。
func ResetFeedbackStoreForTest() { SetFeedbackStoreForTest(nil) }

// feedbackStore 返回进程级反馈库。第一次调用时按当前环境开库（顺带把旧 JSONL 库
// 一次性导入），之后复用；根目录变了就按新根重开。用户目录解析不了或开不了库
// 时返回 nil（各绑定如实报不可用，不落野目录）。
func (a *App) feedbackStore() *feedback.Store {
	feedbackMu.Lock()
	defer feedbackMu.Unlock()
	if feedbackOverride != nil {
		return feedbackOverride
	}
	userDir := strings.TrimSpace(gaeaConfig.MemoryUserDir())
	if userDir == "" {
		return nil
	}
	root := feedback.RootUnder(userDir)
	if feedbackInstance != nil && !strings.EqualFold(feedbackInstance.Root(), filepath.Clean(root)) {
		feedbackInstance = nil
	}
	if feedbackInstance != nil {
		return feedbackInstance
	}
	st, err := feedback.OpenAt(userDir)
	if err != nil {
		return nil
	}
	feedbackInstance = st
	return st
}

var errFeedbackUnavailable = fmt.Errorf("用户目录解析不了，AI 反馈库不可用")

// GaeaAIFeedbackList 返回全部未并入的反馈（出现多的在前，其次新的在前）。库是
// 全局的（跨板块收集），不做空间过滤。
func (a *App) GaeaAIFeedbackList() []feedback.Item {
	st := a.feedbackStore()
	if st == nil {
		return []feedback.Item{}
	}
	return st.List()
}

// GaeaAIFeedbackSuggestions 返回未结反馈里的疑似重复配对（面板一键并入用）。
func (a *App) GaeaAIFeedbackSuggestions() []feedback.Pair {
	st := a.feedbackStore()
	if st == nil {
		return []feedback.Pair{}
	}
	return st.Suggestions(0, 0)
}

// GaeaAIFeedbackUpdate 改一条反馈：状态与去向（提交号 / 说明）、分类、严重度、
// 标题、正文。空串 = 不改。
func (a *App) GaeaAIFeedbackUpdate(id string, p feedback.Patch) (feedback.Item, error) {
	st := a.feedbackStore()
	if st == nil {
		return feedback.Item{}, errFeedbackUnavailable
	}
	return st.Update(id, p)
}

// GaeaAIFeedbackMerge 把 ids 并入 target（出现次数累加，被并入的标 duplicate）。
func (a *App) GaeaAIFeedbackMerge(target string, ids []string) (feedback.Item, error) {
	st := a.feedbackStore()
	if st == nil {
		return feedback.Item{}, errFeedbackUnavailable
	}
	return st.Merge(target, ids)
}

// GaeaAIFeedbackDelete 按 ID 删除一条反馈。
func (a *App) GaeaAIFeedbackDelete(id string) error {
	st := a.feedbackStore()
	if st == nil {
		return errFeedbackUnavailable
	}
	err := st.Delete(id)
	if err == nil || err != feedback.ErrNotFound {
		return err
	}
	return fmt.Errorf("反馈条目 %s 不存在（可能已被删除）", id)
}

// GaeaAIFeedbackBatch 把勾选的反馈登记成一个批次，返回交接文档（Markdown，前端
// 另存）。待分诊的改成处理中并记下批次号。
func (a *App) GaeaAIFeedbackBatch(ids []string) (feedback.Batch, error) {
	st := a.feedbackStore()
	if st == nil {
		return feedback.Batch{}, errFeedbackUnavailable
	}
	return st.Batch(ids)
}
