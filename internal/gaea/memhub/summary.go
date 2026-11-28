package memhub

import (
	"sort"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/gaea/memory"
)

// SummaryView 是确定性汇总：计数、跨来源重叠、同库重复、画像冲突、新建时间线。
// 全部由现有条目算出，零 LLM、零写入。
type SummaryView struct {
	Total      int              `json:"total"`
	BySource   map[string]int   `json:"bySource"`
	ByStatus   map[string]int   `json:"byStatus"`
	ByMode     map[string]int   `json:"byMode"`  // 按模式中文名；只计办公 / 图文
	BySpace    map[string]int   `json:"bySpace"` // work / play / shared
	Workspaces []WorkspaceCount `json:"workspaces"`
	Overlaps   []Overlap        `json:"overlaps"`
	Merges     []MergePair      `json:"merges"`
	Conflicts  []Conflict       `json:"conflicts"`
	Timeline   []TimelinePoint  `json:"timeline"`
	Notes      []string         `json:"notes,omitempty"`
}

// WorkspaceCount 是一个工作区（或一个对不回工作区的桶）的条目数。
type WorkspaceCount struct {
	Path    string `json:"path,omitempty"`
	Name    string `json:"name,omitempty"`
	Current bool   `json:"current,omitempty"`
	Unknown bool   `json:"unknown,omitempty"` // 库里有桶但对不回已知工作区；Path 为桶键
	Count   int    `json:"count"`
}

// EntryRef 是汇总里指向一条记忆的引用。
type EntryRef struct {
	Source        string `json:"source"`
	ID            string `json:"id"`
	Title         string `json:"title"`
	WorkspaceName string `json:"workspaceName,omitempty"`
}

// Overlap 是一组同题条目：同一个标题出现在不同的「来源 × 工作区」下。
type Overlap struct {
	Title   string     `json:"title"`
	Entries []EntryRef `json:"entries"`
}

// MergePair 是一条同库确定性重复（memory.DistillMergeCandidates：保留较新的，
// 归档较旧的）。只算办公当前工作区。
type MergePair struct {
	Keep    string `json:"keep"`
	Archive string `json:"archive"`
	Reason  string `json:"reason"`
}

// Conflict 是一条画像与办公事实的冲突：同名但描述不一致。Name 供一键裁决
// （ProfileResolveConflict 按名寻址），Detail 是人可读的双方说法。
type Conflict struct {
	Name   string `json:"name"`
	Detail string `json:"detail,omitempty"`
}

// TimelinePoint 是一周内新建的条目数。
type TimelinePoint struct {
	Week  string `json:"week"` // 周一日期
	Count int    `json:"count"`
}

const (
	overlapCap    = 50
	overlapRefCap = 8
	timelineWeeks = 12
)

// Summary 按 Filter 的范围出确定性汇总（不看分页）。
func (s *Service) Summary(f Filter) (SummaryView, error) {
	if !s.knownWorkspace(f.Workspace) {
		return SummaryView{}, ErrUnknownWorkspace
	}
	entries, notes := s.collect(f)
	v := SummaryView{
		Total:    len(entries),
		BySource: map[string]int{}, ByStatus: map[string]int{}, ByMode: map[string]int{}, BySpace: map[string]int{},
		Workspaces: []WorkspaceCount{}, Overlaps: []Overlap{}, Merges: []MergePair{}, Conflicts: []Conflict{},
		Timeline: newTimeline(s.now()),
		Notes:    notes,
	}
	type wsKey struct{ path, bucket string }
	wsCounts := map[wsKey]int{}
	wsMeta := map[wsKey]WorkspaceCount{}
	groups := map[string][]Entry{}
	for _, e := range entries {
		v.BySource[e.Source]++
		v.ByStatus[e.Status]++
		v.BySpace[e.Space]++
		if e.Source == SourceOffice || e.Source == SourceWenxue {
			v.ByMode[e.ModeLabel]++
			k := wsKey{}
			switch {
			case e.Workspace != "":
				k.path = e.Workspace
			case e.WorkspaceBucket != "":
				k.bucket = e.WorkspaceBucket
			default:
				continue
			}
			wsCounts[k]++
			wsMeta[k] = WorkspaceCount{
				Path: e.Workspace, Name: e.WorkspaceName, Current: e.WorkspaceCurrent,
				Unknown: e.WorkspaceUnknown,
			}
		}
		// 聊天事实的 subject 高度重复（同一主语几十条），进同题组只有噪声。
		if e.Source == SourceWhisper || e.Source == SourceDocs {
			continue
		}
		if t := normTitle(e.Title); t != "" {
			groups[t] = append(groups[t], e)
		}
	}
	for k, n := range wsCounts {
		wc := wsMeta[k]
		wc.Count = n
		v.Workspaces = append(v.Workspaces, wc)
	}
	sort.Slice(v.Workspaces, func(i, j int) bool {
		a, b := v.Workspaces[i], v.Workspaces[j]
		if a.Current != b.Current {
			return a.Current
		}
		if a.Unknown != b.Unknown {
			return b.Unknown
		}
		if a.Name != b.Name {
			return a.Name < b.Name
		}
		return a.Path < b.Path
	})

	v.Overlaps = overlaps(groups)

	for _, e := range entries {
		t, err := time.Parse(time.RFC3339, e.CreatedAt)
		if err != nil {
			continue
		}
		if idx := timelineIndex(t, v.Timeline[0].Week); idx >= 0 {
			v.Timeline[idx].Count++
		}
	}

	sources := map[string]bool{}
	for _, k := range s.activeSources(f.Sources) {
		sources[k] = true
	}
	if sources[SourceOffice] && s.officeReady() {
		st := memory.SQLiteStoreFor(s.deps.Office.DB(), s.deps.Office.UserDir, s.deps.Office.CurrentWorkspace)
		facts := st.List()
		for _, c := range memory.DistillMergeCandidates(facts) {
			v.Merges = append(v.Merges, MergePair{Keep: c.Keep, Archive: c.Archive, Reason: c.Reason})
		}
		if s.profileDB() != nil {
			for _, line := range memory.NewProfileStore(s.profileDB()).DetectConflicts(facts) {
				v.Conflicts = append(v.Conflicts, conflictFromLine(line))
			}
		}
	}
	return v, nil
}

// conflictFromLine 把 ProfileStore.DetectConflicts 的人可读行拆成「名字 + 说明」。
// 行形如「name: 画像「A」 vs facts「B」」；名字是 slug，不会含「: 」。
func conflictFromLine(line string) Conflict {
	name, detail := line, ""
	if i := strings.Index(line, ": "); i >= 0 {
		name, detail = line[:i], line[i+2:]
	}
	return Conflict{Name: strings.TrimSpace(name), Detail: detail}
}

// overlaps 取「同题且跨来源或跨工作区」的组，按组大小降序。
func overlaps(groups map[string][]Entry) []Overlap {
	out := []Overlap{}
	for title, es := range groups {
		distinct := map[string]bool{}
		for _, e := range es {
			distinct[e.Source+"\x00"+e.Workspace] = true
		}
		if len(distinct) < 2 {
			continue
		}
		refs := make([]EntryRef, 0, len(es))
		for _, e := range es {
			if len(refs) >= overlapRefCap {
				break
			}
			refs = append(refs, EntryRef{Source: e.Source, ID: e.ID, Title: e.Title, WorkspaceName: e.WorkspaceName})
		}
		out = append(out, Overlap{Title: title, Entries: refs})
	}
	sort.Slice(out, func(i, j int) bool {
		if len(out[i].Entries) != len(out[j].Entries) {
			return len(out[i].Entries) > len(out[j].Entries)
		}
		return out[i].Title < out[j].Title
	})
	if len(out) > overlapCap {
		out = out[:overlapCap]
	}
	return out
}

// normTitle 同题判定口径：小写、折叠空白。
func normTitle(t string) string {
	return strings.Join(strings.Fields(strings.ToLower(t)), " ")
}

// newTimeline 生成截至 now 的 12 周（旧 → 新）。
func newTimeline(now time.Time) []TimelinePoint {
	start := weekStart(now).AddDate(0, 0, -7*(timelineWeeks-1))
	out := make([]TimelinePoint, timelineWeeks)
	for i := range out {
		out[i] = TimelinePoint{Week: start.AddDate(0, 0, 7*i).Format("2006-01-02")}
	}
	return out
}

// timelineIndex 返回 t 落在时间线的第几周；越界返回 -1。
func timelineIndex(t time.Time, first string) int {
	start, err := time.Parse("2006-01-02", first)
	if err != nil {
		return -1
	}
	ws := weekStart(t)
	idx := int(ws.Sub(start).Hours() / (24 * 7))
	if idx < 0 || idx >= timelineWeeks {
		return -1
	}
	return idx
}

// weekStart 返回 t 所在周的周一零点（UTC）。
func weekStart(t time.Time) time.Time {
	u := t.UTC()
	monday := u.AddDate(0, 0, -(int(u.Weekday())+6)%7)
	return time.Date(monday.Year(), monday.Month(), monday.Day(), 0, 0, 0, 0, time.UTC)
}
