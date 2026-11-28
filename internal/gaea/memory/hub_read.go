package memory

// hub_read.go — 记忆中枢的跨项目只读浏览面（2026-11-28 记忆中枢重构·包1）。
//
// 中枢要跨工作区看记忆：一条库（一个 Hephaestus.db）里所有项目桶的事实一起列。
// 既有读路径都按 project=? 收窄（Store.List 等），而中枢此前用 cwd="" 另造一个
// Store 去读图文脑——读到的是「gaea 进程目录」那个桶，引擎实际写在书的工作区
// 桶里，中枢图文库因此常年读空（memory_hub.go hubWenxueBrainStore）。
//
// 本文件只加读，不改任何既有读路径与注入面：
//   - ListAllProjects：全库活跃事实，带所属 project 桶；
//   - ProjectFactCounts：各项目桶的活跃条数（工作区切换器的计数）；
//   - ProjectSlug：工作区路径 → project 桶键（与 SQLiteStoreFor 同一算法），
//     供上层把桶键对回已知工作区。
//
// 经可选接口断言挂到 sqliteBackend 上：fileBackend / spaceView / modeView 都不
// 实现，Store 零值与文件后端返回空——中枢按「无数据」诚实展示，不报错。

// ProjectMemory 是「所属项目桶 + 事实」。Memory 本身不带 project（既有读写路径
// 都按单个项目桶收窄，用不着），跨项目浏览必须把它带出来才能对回工作区。
type ProjectMemory struct {
	Project string
	Memory  Memory
}

// allProjectsLister 是 SQLite 后端的跨项目只读能力。
type allProjectsLister interface {
	ListAllProjects() []ProjectMemory
	ListArchivedAll() []ProjectMemory
	ProjectFactCounts() map[string]int
}

// ListAllProjects 列出本库全部项目桶的活跃事实（archived=0），按 project、name
// 升序。失效条目（invalid_at 非空）照常带出——状态判定归调用方。非 SQLite 后端
// 返回 nil。
func (s Store) ListAllProjects() []ProjectMemory {
	l, ok := s.engine().(allProjectsLister)
	if !ok {
		return nil
	}
	return l.ListAllProjects()
}

// ProjectFactCounts 返回各项目桶的活跃事实条数；非 SQLite 后端返回空表。
func (s Store) ProjectFactCounts() map[string]int {
	l, ok := s.engine().(allProjectsLister)
	if !ok {
		return map[string]int{}
	}
	return l.ProjectFactCounts()
}

// ProjectSlug 把工作区路径换算成 facts.project 桶键——与 SQLiteStoreFor 同一
// 算法（slugify(absOf(cwd))），供上层把库里的桶键对回已知工作区。
func ProjectSlug(cwd string) string { return slugify(absOf(cwd)) }

func (b *sqliteBackend) ListAllProjects() []ProjectMemory {
	return b.listAll(false)
}

func (b *sqliteBackend) ListArchivedAll() []ProjectMemory {
	return b.listAll(true)
}

func (b *sqliteBackend) listAll(archived bool) []ProjectMemory {
	// 列集与 listInSpace 逐列一致（space_id / mode_id / invalid_at 一并回填），
	// 区别只在 WHERE 不按 project 收窄。
	query := `SELECT project, name, title, description, type, kind, tags, body, space_id, created_at, updated_at, last_used_at, source_session, source_message, pinned, subject_key, COALESCE(invalid_at,''), COALESCE(mode_id,'')
		 FROM facts WHERE archived=` + archivedFlag(archived) + ` ORDER BY project, name`
	rows, err := b.db.Query(query)
	if err != nil {
		return nil
	}
	defer func() { _ = rows.Close() }()
	var out []ProjectMemory
	for rows.Next() {
		var m Memory
		var project, typ, kind, tags, created, updated, lastUsed, srcSession, srcMessage, invalidAt, mode string
		var pinned int
		if err := rows.Scan(&project, &m.Name, &m.Title, &m.Description, &typ, &kind, &tags, &m.Body, &m.Space,
			&created, &updated, &lastUsed, &srcSession, &srcMessage, &pinned, &m.SubjectKey, &invalidAt, &mode); err != nil {
			continue
		}
		m.Mode = mode
		m.Pinned = pinned != 0
		m.Type = NormalizeType(typ)
		m.Kind = NormalizeKind(kind)
		m.Tags = parseTags(tags)
		m.SourceSession = srcSession
		m.SourceMessage = srcMessage
		m.CreatedAt = parseRFC3339(created)
		m.UpdatedAt = parseRFC3339(updated)
		m.LastUsedAt = parseRFC3339(lastUsed)
		m.InvalidAt = parseRFC3339(invalidAt)
		out = append(out, ProjectMemory{Project: project, Memory: m})
	}
	return out
}

// ListArchivedAll 与 ListAllProjects 同列集，只是取 archived=1（归档浏览用）：
// 全库、不按 project 收窄，按 project、updated_at 倒序。非 SQLite 后端返回 nil。
func (s Store) ListArchivedAll() []ProjectMemory {
	l, ok := s.engine().(allProjectsLister)
	if !ok {
		return nil
	}
	return l.ListArchivedAll()
}

func archivedFlag(archived bool) string {
	if archived {
		return "1"
	}
	return "0"
}

func (b *sqliteBackend) ProjectFactCounts() map[string]int {
	rows, err := b.db.Query(`SELECT project, COUNT(*) FROM facts WHERE archived=0 GROUP BY project`)
	if err != nil {
		return map[string]int{}
	}
	defer func() { _ = rows.Close() }()
	out := map[string]int{}
	for rows.Next() {
		var project string
		var n int
		if err := rows.Scan(&project, &n); err != nil {
			continue
		}
		out[project] = n
	}
	return out
}
