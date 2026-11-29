package feedback

// legacy.go — 旧库一次性导入。
//
// 旧形态是 <userDir>\ai-feedback.jsonl（2026-11-20 至 11-29，JSONL 追加）。新库
// 第一次打开时把它整份搬进来：旧文件原样留着（只搬不删），库目录里落一个标记
// 文件防止重复导入——否则用户在新库里删掉一条旧反馈后，下次打开它又「复活」。

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// LegacyFile 是旧库文件名（在用户目录下）。
const LegacyFile = "ai-feedback.jsonl"

// legacyMarker 是导入标记文件名（在反馈根目录下）。
const legacyMarker = "_legacy-imported.json"

// LegacyPath 返回旧库路径。
func LegacyPath(userDir string) string { return filepath.Join(userDir, LegacyFile) }

// RootUnder 返回反馈根目录：<userDir>\feedback（与记忆根 memory\ 平级，互不包含）。
func RootUnder(userDir string) string { return filepath.Join(userDir, "feedback") }

// OpenAt 在用户目录下打开反馈库，并把旧库一次性导入。
func OpenAt(userDir string) (*Store, error) {
	st, err := Open(RootUnder(userDir))
	if err != nil {
		return nil, err
	}
	if _, err := st.ImportLegacy(LegacyPath(userDir)); err != nil {
		return nil, err
	}
	return st, nil
}

type legacyMarkerData struct {
	Imported int    `json:"imported"`
	At       string `json:"at"`
	From     string `json:"from"`
}

// legacyItem 是旧库的一行。
type legacyItem struct {
	ID        string `json:"id"`
	Board     string `json:"board"`
	Category  string `json:"category"`
	Severity  string `json:"severity"`
	Title     string `json:"title"`
	Detail    string `json:"detail"`
	CreatedAt string `json:"createdAt"`
}

// ImportLegacy 把旧库导入本库（幂等：有标记就不再导；同一 ID 已存在则跳过）。
// 旧库不存在时什么都不做、也不落标记。返回新导入的条数。
func (s *Store) ImportLegacy(path string) (int, error) {
	if _, err := os.Stat(filepath.Join(s.root, legacyMarker)); err == nil {
		return 0, nil
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return 0, nil
		}
		return 0, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	n := 0
	for _, line := range strings.Split(string(raw), "\n") {
		line = strings.TrimRight(strings.TrimSpace(line), "\r")
		if line == "" {
			continue
		}
		var old legacyItem
		if json.Unmarshal([]byte(line), &old) != nil || strings.TrimSpace(old.ID) == "" || !validID(old.ID) {
			continue // 坏行跳过
		}
		if _, err := s.read(old.ID); err == nil {
			continue // 已存在
		}
		created := toUTC(old.CreatedAt)
		it := Item{
			ID:        old.ID,
			Title:     strings.TrimSpace(old.Title),
			Detail:    old.Detail,
			Category:  old.Category,
			Severity:  old.Severity,
			Status:    StatusNew,
			Origin:    "legacy",
			Context:   Context{Source: ContextSourceModel, Board: old.Board},
			CreatedAt: created,
			UpdatedAt: created,
		}
		if !ValidCategory(it.Category) {
			it.Category = ""
		}
		if !ValidSeverity(it.Severity) {
			it.Severity = ""
		}
		if err := s.write(it); err != nil {
			return n, err
		}
		n++
	}
	m, _ := json.Marshal(legacyMarkerData{Imported: n, At: stamp(), From: path})
	if err := os.WriteFile(filepath.Join(s.root, legacyMarker), append(m, '\n'), 0o644); err != nil {
		return n, err
	}
	return n, nil
}

// toUTC 把时间串归一成 UTC RFC3339（旧数据带 +08:00 偏移，字符串排序会乱）；
// 解析不了的给当前时间。
func toUTC(s string) string {
	if t, err := time.Parse(time.RFC3339, strings.TrimSpace(s)); err == nil {
		return t.UTC().Format(time.RFC3339)
	}
	return stamp()
}
