package app

// whisper_memory_hub.go — 聊天（轻语）人格记忆的中枢只读浏览面。
//
// 2026-11-29 记忆体系从零重建：本文件是从旧 memory_hub.go 里原样摘出来的聊天
// 部分——聊天板块的旧人格记忆（hermes.db）按计划在包 2 退役并并入新系统
// （mnemo 的 chat 板块）。在那之前这三件绑定保持可用，依赖清单只有
// internal/whisper 与 whisperdb.LoadFactsFromDB，不碰办公 / 图文记忆。
//
// 另收两个全局小工具（nonNilStrings / nonNilSlice），它们的调用方分布在别的
// 绑定文件里。

import (
	"fmt"
	"sort"
	"time"

	"github.com/gaea/gaea/internal/whisper"
	whisperdb "github.com/gaea/gaea/internal/whisper/db/repos"
)

// WhisperMemoryView 轻语记忆事实只读视图。
type WhisperMemoryView struct {
	ID          string    `json:"id"`
	Domain      string    `json:"domain"`
	Subcategory string    `json:"subcategory"`
	Subject     string    `json:"subject"`
	Summary     string    `json:"summary"`
	Weight      float64   `json:"weight"`
	Confidence  float64   `json:"confidence"`
	Tier        string    `json:"tier"`
	Status      string    `json:"status"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

// WhisperEpisodeView 轻语情节记忆只读视图（时间倒序展示）。
type WhisperEpisodeView struct {
	ID                 string    `json:"id"`
	Summary            string    `json:"summary"`
	DominantEmotion    string    `json:"dominantEmotion"`
	EmotionalIntensity float64   `json:"emotionalIntensity"`
	Keywords           []string  `json:"keywords"`
	StartTurn          int       `json:"startTurn"`
	EndTurn            int       `json:"endTurn"`
	CreatedAt          time.Time `json:"createdAt"`
	SourceSessionID    string    `json:"sourceSessionId"`
}

// whisperDataRootSafe 返回轻语数据根目录；whisperState 未初始化（测试/异常
// 状态）时返回空串，调用方按“无轻语数据”处理，避免 nil 提升字段崩溃。
func (a *App) whisperDataRootSafe() string {
	if a.whisperState == nil {
		return ""
	}
	return a.whisperDataRoot
}

// hubWhisperFacts 是中枢透镜下可见的聊天（轻语）事实：滤掉 privacy_level 为
// intimate / explicit 的条目（判据与引擎 FactStore.PrivacyFilter 同款）。中枢是
// 工位面板上的只读透镜，恒按 adult 模式关闭处理——2026-11-28 前中枢各面（库页、
// 3D 图谱、总览计数）都不过滤，所有人格的全部事实一览无余。
func (a *App) hubWhisperFacts() []whisper.MemoryFact {
	root := a.whisperDataRootSafe()
	if root == "" {
		return nil
	}
	all := whisperdb.LoadFactsFromDB(root)
	out := make([]whisper.MemoryFact, 0, len(all))
	for _, f := range all {
		if f.PrivacyLevel == "intimate" || f.PrivacyLevel == "explicit" {
			continue
		}
		out = append(out, f)
	}
	return out
}

// nonNilStrings 把 nil 切片归一化为空切片，避免序列化成 JSON null
// 导致前端 `arr.length` 崩溃（如记忆中枢画像 tags）。
func nonNilStrings(s []string) []string {
	if s == nil {
		return []string{}
	}
	return s
}

// nonNilSlice 是 nonNilStrings 的泛型版：绑定面无 error 出口的列表返回值
// 构造即非 nil——Wails 把 nil 切片序列化成 JSON null，前端裸读 .length/.map
// 即崩（v4.467.1 造价清单弹窗、v4.469.2 知识库面板两次真机发作后的
// 造价族按契约扫收敛）。
func nonNilSlice[T any](s []T) []T {
	if s == nil {
		return []T{}
	}
	return s
}

// GaeaWhisperMemories 返回轻语（hermes.db）记忆事实只读列表。
// 轻语记忆由 gaea 自己管理，记忆中枢只读浏览，不提供写入。
func (a *App) GaeaWhisperMemories() []WhisperMemoryView {
	facts := a.hubWhisperFacts()
	out := make([]WhisperMemoryView, 0, len(facts))
	for _, f := range facts {
		out = append(out, WhisperMemoryView{
			ID: f.ID, Domain: f.Domain, Subcategory: f.Subcategory,
			Subject: f.Subject, Summary: f.Summary, Weight: f.Weight,
			Confidence: f.Confidence, Tier: f.Tier, Status: f.Status,
			UpdatedAt: f.UpdatedAt,
		})
	}
	return out
}

// GaeaWhisperEpisodes 返回轻语（hermes.db）情节记忆只读列表（时间倒序）。
func (a *App) GaeaWhisperEpisodes() []WhisperEpisodeView {
	eps, err := whisperdb.LoadEpisodesFromDB(a.whisperDataRoot)
	if err != nil {
		return []WhisperEpisodeView{}
	}
	out := make([]WhisperEpisodeView, 0, len(eps))
	for _, ep := range eps {
		out = append(out, WhisperEpisodeView{
			ID: ep.ID, Summary: ep.Summary,
			DominantEmotion: ep.DominantEmotion, EmotionalIntensity: ep.EmotionalIntensity,
			Keywords: ep.Keywords, StartTurn: ep.StartTurn, EndTurn: ep.EndTurn,
			CreatedAt: ep.CreatedAt, SourceSessionID: ep.SourceSessionID,
		})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].CreatedAt.After(out[j].CreatedAt) })
	return out
}

// GaeaWhisperExportArchive 导出轻语记忆归档（hermes.db → Markdown 按领域/子类分目录）。
// 对齐 ackem archiveExporter：生成 README 索引 + 每个领域/子类一个 .md 文件。
func (a *App) GaeaWhisperExportArchive(dir string) (int, error) {
	facts := whisperdb.LoadFactsFromDB(a.whisperDataRoot)
	if len(facts) == 0 {
		return 0, nil
	}
	wrapped := make([]*whisper.Fact, 0, len(facts))
	for i := range facts {
		wrapped = append(wrapped, &whisper.Fact{MemoryFact: facts[i], Active: true})
	}
	n, err := whisper.WriteArchiveFromFacts(wrapped, nil, dir)
	if err != nil {
		return 0, fmt.Errorf("archive export: %w", err)
	}
	return n, nil
}
