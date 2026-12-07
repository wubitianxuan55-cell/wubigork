package pantheon

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

const (
	defaultManualRounds    = 2
	maxManualRounds        = 20
	defaultConsensusLimit  = 12
	maxConsensusRoundLimit = 20
	maxAttachments         = 4
	maxAttachmentBytes     = 20 << 20
)

var consensusMarker = regexp.MustCompile(`(?im)^\s*(?:[-*>]\s*)*(?:共识状态|consensus)\s*[:：]\s*(一致|同意|仍有分歧|不同意|yes|no)`)

// contributionIDPattern 识别发言正文里的贡献 ID 引用（翻转举证的证据句柄）：
// 形如 pan_xxx-<seat>-r<N>-<ts> 或 pan_xxx-user-<ts>。
var contributionIDPattern = regexp.MustCompile(`pan_[A-Za-z0-9_-]+-[a-z]+-r?\d*-?\d*`)

var (
	errAgentSkipped = errors.New("agent skipped")
	errAgentRetry   = errors.New("agent retry requested")
)

var attachmentMIME = map[string]string{
	".png":  "image/png",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".gif":  "image/gif",
	".bmp":  "image/bmp",
}

// NormalizeAttachments validates the small, image-only attachment surface used
// by council discussions. It is safe to call more than once.
func NormalizeAttachments(items []Attachment) ([]Attachment, error) {
	if len(items) > maxAttachments {
		return nil, fmt.Errorf("最多添加 %d 张图片", maxAttachments)
	}
	out := make([]Attachment, 0, len(items))
	seen := map[string]bool{}
	for _, item := range items {
		path := strings.TrimSpace(item.Path)
		if path == "" {
			return nil, errors.New("图片附件路径不能为空")
		}
		abs, err := filepath.Abs(path)
		if err != nil {
			return nil, fmt.Errorf("解析图片路径失败: %w", err)
		}
		abs = filepath.Clean(abs)
		key := abs
		if filepath.Separator == '\\' {
			key = strings.ToLower(key)
		}
		if seen[key] {
			continue
		}
		info, err := os.Stat(abs)
		if err != nil {
			return nil, fmt.Errorf("图片不可访问 %s: %w", filepath.Base(abs), err)
		}
		if !info.Mode().IsRegular() {
			return nil, fmt.Errorf("图片附件不是普通文件: %s", filepath.Base(abs))
		}
		if info.Size() <= 0 {
			return nil, fmt.Errorf("图片为空: %s", filepath.Base(abs))
		}
		if info.Size() > maxAttachmentBytes {
			return nil, fmt.Errorf("图片 %s 超过 %dMB", filepath.Base(abs), maxAttachmentBytes>>20)
		}
		mime := attachmentMIME[strings.ToLower(filepath.Ext(abs))]
		if mime == "" {
			return nil, fmt.Errorf("仅支持 PNG/JPG/WEBP/GIF/BMP 图片: %s", filepath.Base(abs))
		}
		name := strings.TrimSpace(item.Name)
		if name == "" {
			name = filepath.Base(abs)
		}
		seen[key] = true
		out = append(out, Attachment{Name: name, Path: abs, MIME: mime, Size: info.Size()})
	}
	return out, nil
}

func attachmentPaths(items []Attachment) []string {
	out := make([]string, 0, len(items))
	for _, item := range items {
		if strings.TrimSpace(item.Path) != "" {
			out = append(out, item.Path)
		}
	}
	return out
}

func supportsImageAttachment(status AgentStatus) bool {
	for _, capability := range status.Capabilities {
		switch strings.ToLower(strings.TrimSpace(capability)) {
		case "image-input", "image-path-tools", "shared-image-summary":
			return true
		}
	}
	return false
}

type Manager struct {
	root    string
	workDir string

	mu        sync.Mutex
	store     *sessionStore
	runner    commandRunner
	overrides map[string]string
	dshKey    string
	adapters  map[string]agentAdapter
	grok      GrokBackend
	// roles / roleBackend 是文件席位（codex 蒸馏 T15）：角色文件经
	// SetRoleSeats 注入，后端缺省时文件席位不出现。由 mu 保护。
	roles       []RoleFile
	roleBackend RoleSeatBackend
	cancels     map[string]context.CancelFunc
	// agentCalls 会话×席位双键槽：独立开场第 1 轮并行时多席同时持有活动调用，
	// skip/retry/中止判定按 (sessionID, agentID) 定位（2026-11-03 并行刀）。
	agentCalls map[string]map[string]*activeAgentCall
	runs       map[string]*Session
	wg         sync.WaitGroup
	emit       func(Event)
	deltaSeq   int64
	// toolSaveAt 是工具事件落盘的节流时间戳（会话 ID → 上次落盘毫秒）。
	// 一次 4 轮会议实测 209 次工具调用 = 418 次「整份 session.json 序列化 +
	// fsync」，而且每次都在 m.mu 里做：锁被占住时取消按钮、插话、拉快照全部
	// 排在后面，界面就像卡住了。终态事件（输出/失败/完成）仍然逐次落盘，
	// 这里只牺牲工具心跳的最坏 1 秒持久性。
	toolSaveAt map[string]int64
	// authorityID 每次进程启动重生成：席位观测的序号只在同一 authority 内可比，
	// 换进程后必须从头计数（§2.2）。
	authorityID string
	// budgetElapsed 是 B4 预算阶梯的时钟缝：nil = 开议起墙钟（生产）；测试
	// 注入固定用时，阶梯判定不靠 sleep。
	budgetElapsed func(*Session) time.Duration
	// seatAutoRetries 记每席每场的自动重试次数（key=sessionID\x00agentID），
	// 上限 maxSeatAutoRetries——坏席每轮必崩时最多多烧三次，之后失败照常落账。
	seatAutoRetries map[string]int
}

type activeAgentCall struct {
	sessionID string
	CallRef
	agentID string
	cancel  context.CancelFunc
	skipped bool
	retry   bool
}

func NewManager(root string, runner commandRunner, emit func(Event)) (*Manager, error) {
	store, err := newSessionStore(root)
	if err != nil {
		return nil, err
	}
	overrides, err := store.loadOverrides()
	if err != nil {
		return nil, err
	}
	if runner == nil {
		runner = osCommandRunner{}
	}
	return &Manager{
		root:        root,
		workDir:     root,
		store:       store,
		runner:      runner,
		overrides:   overrides,
		adapters:    buildAdapters(overrides, nil, "", nil, nil),
		cancels:     map[string]context.CancelFunc{},
		agentCalls:  map[string]map[string]*activeAgentCall{},
		runs:        map[string]*Session{},
		emit:        emit,
		toolSaveAt:  map[string]int64{},
		authorityID: fmt.Sprintf("pantheon:%d:%d", os.Getpid(), time.Now().UnixNano()),
	}, nil
}

// RecoverInterrupted closes sessions left in the running state by a previous
// process. A council goroutine cannot survive an app restart, so presenting
// those records as active would leave "cancel" buttons that can never succeed.
// Partial contributions and events remain intact for later review.
func (m *Manager) RecoverInterrupted() (int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	summaries, err := m.store.list()
	if err != nil {
		return 0, err
	}
	recovered := 0
	for _, summary := range summaries {
		if summary.Status != StatusRunning {
			// waiting_input 是"停着等人"，不是"被中断"：重启不替人解开未答的
			// 问题或没处理的决策门（M14），所以它原样保持阻塞，等显式处理。
			continue
		}
		session, err := m.store.get(summary.ID)
		if err != nil {
			return recovered, err
		}
		now := time.Now().UnixMilli()
		reason := "上次运行被应用中断，已保留此前产生的发言与事件"
		// 重启不是失败：没有人说过这场议事输了，只是没人看见收声（O-D / M3）。
		// 于是会话落 interrupted、在跑的席位落 finished_unverified，
		// 而不是伪造一个 failed 让用户以为模型给了否定结论。
		session.Status = StatusInterrupted
		session.Error = reason
		session.UpdatedAt = now
		for i := range session.Participants {
			p := &session.Participants[i]
			if p.Status != SeatRunning {
				continue
			}
			if err := m.observeSeatLocked(session, p.AgentID, seatObservation{
				Origin:   OriginRecovery,
				Status:   SeatFinishedUnverified,
				Evidence: "应用重启，未观测到收声",
				At:       now,
			}); err != nil {
				session.Warnings = append(session.Warnings, fmt.Sprintf("%s 状态未能更新：%s", p.Name, err.Error()))
			}
			p.FinishedAt = now
			p.Error = "应用重启，本次调用被中断"
		}
		session.Warnings = append(session.Warnings, reason)
		m.appendEventLocked(session, Event{
			Phase: session.Phase,
			Kind:  EventError,
			Text:  "议事因应用重启而中断：未观测到收声的席位标为未验证，可从断点续跑",
			Error: reason,
			At:    now,
		})
		if err := m.store.save(session); err != nil {
			return recovered, err
		}
		recovered++
	}
	return recovered, nil
}

// SetGrokBackend 注入 Grok 模型席位后端（app 层装配时调用一次；传 nil 移除）。
func (m *Manager) SetGrokBackend(backend GrokBackend) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.grok = backend
	m.adapters = buildAdapters(m.overrides, backend, m.dshKey, m.roles, m.roleBackend)
}

// SetRoleSeats 注入文件席位（codex 蒸馏 T15，app 层加载角色目录后调用；
// roles 为空 = 清空文件席位）。重建适配器表与 SetGrokBackend 同纪律。
func (m *Manager) SetRoleSeats(roles []RoleFile, backend RoleSeatBackend) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.roles = roles
	m.roleBackend = backend
	m.adapters = buildAdapters(m.overrides, m.grok, m.dshKey, m.roles, m.roleBackend)
}

// SetDSHAPIKey 注入 DeepSeek 凭据给 dsh 席位（DEEPSEEK_API_KEY 走 DSH 官方
// 环境变量通道；其凭据服务无存档时陈词会 MISSING_CREDENTIAL，实弹逮住）。
func (m *Manager) SetDSHAPIKey(key string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.dshKey = key
	m.adapters = buildAdapters(m.overrides, m.grok, key, m.roles, m.roleBackend)
}

func (m *Manager) DataRoot() string { return m.root }

// SetWorkDir changes the read-only directory exposed to external harnesses.
// Gaea uses its active office workspace so agent-native project configuration
// and credential lookup keep working without Gaea reading secret files.
func (m *Manager) SetWorkDir(dir string) {
	dir = strings.TrimSpace(dir)
	if dir == "" {
		return
	}
	m.mu.Lock()
	m.workDir = dir
	m.mu.Unlock()
}

func (m *Manager) Agents(ctx context.Context) []AgentStatus {
	m.mu.Lock()
	adapters := make([]agentAdapter, 0, len(m.adapters))
	ids := make([]string, 0, len(m.adapters))
	for id := range m.adapters {
		ids = append(ids, id)
	}
	sort.Slice(ids, func(i, j int) bool {
		priority := func(id string) int {
			switch id {
			case "gaea":
				return 0
			case "codex":
				return 1
			case "zcode":
				return 2
			case "dsh":
				return 3
			default:
				return 10
			}
		}
		pi, pj := priority(ids[i]), priority(ids[j])
		if pi == pj {
			return ids[i] < ids[j]
		}
		return pi < pj
	})
	for _, id := range ids {
		adapters = append(adapters, m.adapters[id])
	}
	m.mu.Unlock()

	out := make([]AgentStatus, 0, len(adapters))
	for _, adapter := range adapters {
		probeCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
		status := adapter.probe(probeCtx)
		cancel()
		out = append(out, status)
	}
	return out
}

func (m *Manager) SetExecutable(id, path string) ([]AgentStatus, error) {
	id = strings.ToLower(strings.TrimSpace(id))
	path = strings.TrimSpace(path)
	m.mu.Lock()
	if _, ok := m.adapters[id]; !ok {
		m.mu.Unlock()
		return nil, fmt.Errorf("未知 Agent %q", id)
	}
	if m.adapters[id].invoke != nil {
		m.mu.Unlock()
		return nil, errors.New("该席位由 Gaea 办公 AgentRunner 驱动，无需配置可执行路径")
	}
	if path != "" {
		if !filepath.IsAbs(path) {
			m.mu.Unlock()
			return nil, errors.New("Agent 路径必须是绝对路径")
		}
		if !executableExists(path) {
			m.mu.Unlock()
			return nil, errors.New("Agent 路径不存在")
		}
		m.overrides[id] = path
	} else {
		delete(m.overrides, id)
	}
	overrides := cloneStringMap(m.overrides)
	if err := m.store.saveOverrides(overrides); err != nil {
		m.mu.Unlock()
		return nil, err
	}
	m.adapters = buildAdapters(overrides, m.grok, m.dshKey, m.roles, m.roleBackend)
	m.mu.Unlock()
	return m.Agents(context.Background()), nil
}

func (m *Manager) List() ([]SessionSummary, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.store.list()
}

func (m *Manager) Get(id string) (*Session, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.store.get(id)
}

func (m *Manager) Start(req StartRequest) (*Session, error) {
	req.Topic = strings.TrimSpace(req.Topic)
	if req.Topic == "" {
		return nil, errors.New("议题不能为空")
	}
	normalizeLegacySeatIDs(&req)
	workspace, err := m.resolveWorkspace(req.Workspace)
	if err != nil {
		return nil, err
	}
	req.Workspace = workspace
	attachments, err := NormalizeAttachments(req.Attachments)
	if err != nil {
		return nil, err
	}
	req.Attachments = attachments
	preset, err := NormalizePreset(req.Preset)
	if err != nil {
		return nil, err
	}
	req.Preset = preset
	protocol, err := NormalizeProtocol(req.Protocol)
	if err != nil {
		return nil, err
	}
	if isDirectedPreset(preset) {
		// 定向质询必须从各席独立主张开始，否则首位发言会锚定后续质疑对象。
		protocol = ProtocolIndependent
	}
	req.Protocol = protocol
	req.ParentSessionID = strings.TrimSpace(req.ParentSessionID)
	normalizeRoundSettings(&req)
	// 材料快照先于历史论点注入：快照只钉用户设题材料，续议立场卡是派生
	// 内容（全文已随父会话落盘），不入 manifest。
	inputManifest := buildInputManifest(req)
	// parent 保持作用域供席位构建时继承引擎会话（续议会话承接，2026-11-16）。
	var parent *Session
	if req.ParentSessionID != "" {
		loaded, err := m.store.get(req.ParentSessionID)
		if err != nil {
			return nil, fmt.Errorf("续议的父会话不可用：%w", err)
		}
		parent = loaded
		req.Evidence = append(req.Evidence, parentStanceEvidence(parent)...)
	}
	// ReadOnly 是会话级声明性标记（无逻辑消费，真实机制见 agentAdapter.runMode
	// 逐席入档）。2026-11-03 起 codex 单席沙箱放宽 workspace-write+network
	// （用户拍板全员联网查资料），写面由陈词纪律约束不写盘——本标记不再等于
	// 「全部席位硬只读」，对外展示以 runMode 为准。
	req.ReadOnly = true
	if strings.TrimSpace(req.Title) == "" {
		req.Title = titleFromTopic(req.Topic)
	}

	probeCtx, cancelProbe := context.WithTimeout(context.Background(), 15*time.Second)
	statuses := m.Agents(probeCtx)
	cancelProbe()
	byID := map[string]AgentStatus{}
	for _, status := range statuses {
		byID[status.ID] = status
	}

	selectedIDs := uniqueNonEmpty(req.AgentIDs)
	if len(selectedIDs) == 0 {
		for _, id := range []string{"gaea", "codex", "zcode", "dsh"} {
			if status, ok := byID[id]; ok && status.Available {
				selectedIDs = append(selectedIDs, id)
			}
		}
	}
	// 圆桌接力仍要求至少两席；独立开场允许单席深答（对照基线之一，
	// 裁决第二刀：单 Agent 路径此前既跑不出来也无法打标签）。
	if len(selectedIDs) < 2 && req.Protocol != ProtocolIndependent {
		return nil, errors.New("众神殿至少需要选择两个 Agent")
	}
	if isDirectedPreset(preset) && len(selectedIDs) < 2 {
		return nil, fmt.Errorf("%s至少需要选择两个 Agent", PresetLabel(preset))
	}
	for _, id := range selectedIDs {
		if _, ok := byID[id]; !ok {
			return nil, fmt.Errorf("未知 Agent %q", id)
		}
	}

	participants := make([]Participant, 0, len(selectedIDs))
	available := map[string]AgentStatus{}
	for _, id := range selectedIDs {
		status := byID[id]
		p := Participant{
			AgentID: id, Name: status.Name, Role: "participant", Status: "waiting",
			Version: status.Version, Model: status.Model,
		}
		// 续议会话承接（2026-11-16）：同席继承父场登记的引擎侧会话 ID——
		// buildResume 席位（codex/DSH/zcode）首调即 resume 父场会话，引擎侧
		// 上下文跨场保真，防丢上下文。会话过期/损坏走既有降级链：错误+零
		// 输出即 dropEngineSessionWithoutOutput 丢弃，重试回落新建；grok 等
		// 模型席无引擎会话，照旧立场卡承接。仅继承父场真实登记过的 ID——
		// 换席、父场未上报都不虚构。
		if parent != nil {
			p.EngineSessionID = parentEngineSessionFor(parent, id)
		}
		if !status.Available {
			p.Status = "unavailable"
			p.Error = status.Reason
		} else {
			available[id] = status
		}
		participants = append(participants, p)
	}
	if len(available) < 2 && req.Protocol != ProtocolIndependent {
		return nil, errors.New("可用 Agent 少于两个，无法开始讨论")
	}
	if isDirectedPreset(preset) && len(available) < 2 {
		return nil, fmt.Errorf("%s至少需要两个可用 Agent", PresetLabel(preset))
	}
	if len(attachments) > 0 {
		for _, id := range selectedIDs {
			status := byID[id]
			if status.Available && !supportsImageAttachment(status) {
				return nil, fmt.Errorf("%s 不支持图片附件，请移除图片或取消该席", status.Name)
			}
		}
	}

	chairman := strings.TrimSpace(req.ChairmanAgentID)
	if chairman == "" {
		chairman = pickChairman(selectedIDs, available)
	}
	if _, ok := available[chairman]; !ok {
		chairman = pickChairman(selectedIDs, available)
	}
	req.ChairmanAgentID = chairman

	now := time.Now().UnixMilli()
	session := &Session{
		ID:            newSessionID(now),
		Title:         req.Title,
		Status:        StatusRunning,
		Phase:         PhasePreparing,
		CreatedAt:     now,
		UpdatedAt:     now,
		Request:       req,
		Participants:  participants,
		Events:        []Event{},
		Contributions: []Contribution{},
		InputManifest: inputManifest,
	}
	for _, p := range participants {
		if p.Status == "unavailable" {
			session.Warnings = append(session.Warnings, fmt.Sprintf("%s 不可用：%s", p.Name, p.Error))
		}
	}
	if err := m.store.save(session); err != nil {
		return nil, err
	}
	m.emitEvent(session, Event{Phase: PhasePreparing, Kind: EventSessionStart, Text: "众神殿圆桌讨论开始"})

	runCtx, cancel := context.WithCancel(context.Background())
	m.mu.Lock()
	m.cancels[session.ID] = cancel
	m.runs[session.ID] = session
	m.wg.Add(1)
	m.mu.Unlock()
	// 返回前先克隆：run 协程一起来就改活对象，克隆再读它就是数据竞争
	// （2026-12-06 审计 PN1-02 取证时 -race 实锤，每场议事启动都中）。
	started := cloneSession(session)
	go func() {
		defer m.wg.Done()
		defer func() {
			m.mu.Lock()
			delete(m.cancels, session.ID)
			delete(m.runs, session.ID)
			m.mu.Unlock()
			cancel()
		}()
		m.run(runCtx, session, available, chairman, 1, nil)
	}()
	return started, nil
}

// Deliberation path labels (2026-10-31 裁决第二刀)：对照实验可表达——
// 每场议事必须记录自己走的是哪条路径，比较才有对象。
const (
	// ProtocolCouncil 圆桌接力：同轮前序发言对后位可见（原始协议，可显式选用）。
	ProtocolCouncil = "council"
	// ProtocolIndependent 独立开场（2026-10-31 用户拍板升为默认）：首轮各抒己见，
	// 不注入同轮前序，避免首位发言框定范围；第 2 轮起共享前轮信息开始议论。
	// 配合单轮即得「独立多答」基线。用户指定顺序与首位轮换保留。
	ProtocolIndependent = "independent"
	// ProtocolBlindRebuttal 互盲驳论（2026-11-08 M2，蒸馏自 aidebate 驳论阶段）：
	// 全部轮次并行作答且同轮互盲——席位只看往轮全文，看不到同轮他席发言。
	// 同轮从众的来源（先答者锚定后答者）因此消失，总耗时≈每轮最慢席之和；
	// 代价是失去轮内接力吸收。第 2 轮起提示词带逐席覆盖义务（对每位参与者
	// 的上一轮立场各给一段回应）。作为第三种对照协议存在，默认仍是独立开场。
	ProtocolBlindRebuttal = "blind_rebuttal"
)

func NormalizeProtocol(raw string) (string, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		// 默认独立开场：首位锚定是实弹观察到的真问题，新会话默认各抒己见。
		// 历史存档无 protocol 字段，展示层按圆桌接力渲染，不篡改史实。
		return ProtocolIndependent, nil
	}
	switch trimmed {
	case ProtocolCouncil, ProtocolIndependent, ProtocolBlindRebuttal:
		return trimmed, nil
	}
	return "", fmt.Errorf("未知议事路径 %q", trimmed)
}

func ProtocolLabel(protocol string) string {
	if protocol == ProtocolIndependent {
		return "独立开场"
	}
	if protocol == ProtocolBlindRebuttal {
		return "互盲驳论"
	}
	return "圆桌接力"
}

func normalizeRoundSettings(req *StartRequest) {
	if req == nil {
		return
	}
	if req.UntilConsensus {
		if req.MaxRounds < 2 {
			req.MaxRounds = defaultConsensusLimit
		}
		if req.MaxRounds > maxConsensusRoundLimit {
			req.MaxRounds = maxConsensusRoundLimit
		}
		req.Rounds = req.MaxRounds
		return
	}
	req.MaxRounds = 0
	// 单轮放行（裁决第二刀：允许单轮）；0 仍取默认两轮。
	if req.Rounds < 1 {
		req.Rounds = defaultManualRounds
	}
	if req.Rounds > maxManualRounds {
		req.Rounds = maxManualRounds
	}
	if isDirectedPreset(req.Preset) && req.Rounds < 2 {
		req.Rounds = 2
	}
}

func (m *Manager) resolveWorkspace(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		m.mu.Lock()
		raw = m.workDir
		m.mu.Unlock()
	}
	if raw == "" {
		raw = m.root
	}
	abs, err := filepath.Abs(raw)
	if err != nil {
		return "", fmt.Errorf("解析议事工作空间失败: %w", err)
	}
	info, err := os.Stat(abs)
	if err != nil {
		return "", fmt.Errorf("议事工作空间不可访问: %w", err)
	}
	if !info.IsDir() {
		return "", fmt.Errorf("议事工作空间不是目录: %s", abs)
	}
	return filepath.Clean(abs), nil
}

func (m *Manager) Cancel(id string) error {
	m.mu.Lock()
	cancel, ok := m.cancels[id]
	m.mu.Unlock()
	if !ok {
		return fmt.Errorf("议事 %s 未在运行", id)
	}
	cancel()
	return nil
}

// beginAgentCall 登记一次席位调用。prompt 是本次真正发出的任务书：输入侧
// 对账锚（sha256 + 字数）在这里就写进 CallRef——调用对象一经登记就会被
// SkipAgent / RetryAgent 在锁内读，之后再改它的字段就是数据竞争
// （2026-12-06 审计 PN1-02 取证时 -race 实锤）。
func (m *Manager) beginAgentCall(
	ctx context.Context,
	session *Session,
	status AgentStatus,
	phase string,
	round int,
	prompt string,
) (context.Context, *activeAgentCall) {
	callCtx, cancel := context.WithCancel(ctx)
	callID := seatCallID(session.ID, status.ID, phase, round)
	attempt := 1
	retryOf := ""
	m.mu.Lock()
	for _, event := range session.Events {
		if event.CallID != callID {
			continue
		}
		if event.Kind == EventAgentStart && event.AttemptID != "" {
			attempt++
		}
		if event.Kind == EventAgentRetry && event.AttemptID != "" {
			retryOf = event.AttemptID
		}
	}
	m.mu.Unlock()
	promptSha, promptRunes := seatPromptSnapshot(prompt)
	call := &activeAgentCall{
		sessionID: session.ID,
		CallRef: CallRef{
			CallID:         callID,
			AttemptID:      newAttemptID(time.Now().UnixMilli()),
			RetryOfAttempt: retryOf,
			Attempt:        attempt,
			PromptSha256:   promptSha,
			PromptRunes:    promptRunes,
		},
		agentID: status.ID,
		cancel:  cancel,
	}
	m.recordAgentStarted(session, status, phase, round, call)
	return callCtx, call
}

func (m *Manager) endAgentCall(sessionID string, call *activeAgentCall) {
	if call == nil {
		return
	}
	m.mu.Lock()
	if slot := m.agentCalls[call.sessionID]; slot[call.agentID] == call {
		delete(slot, call.agentID)
		if len(slot) == 0 {
			delete(m.agentCalls, call.sessionID)
		}
	}
	m.mu.Unlock()
	call.cancel()
}

func (m *Manager) agentCallSkipped(call *activeAgentCall) bool {
	if call == nil {
		return false
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	return call.skipped
}

func (m *Manager) agentCallRetry(call *activeAgentCall) bool {
	if call == nil {
		return false
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	return call.retry
}

// agentCallAborted 报告该次调用是否已被跳过、要求重试或不再是当前 Attempt。
// 取消只杀进程，管道里已缓冲的输出仍会继续流入；这些残影必须在发射前丢弃。
func (m *Manager) agentCallAborted(call *activeAgentCall) bool {
	if call == nil {
		return false
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	return call.skipped || call.retry || m.agentCalls[call.sessionID][call.agentID] != call
}

// SkipAgent cancels only the active model/CLI call. The council loop continues
// with the next participant, preserving all prior contributions.
func (m *Manager) SkipAgent(id, agentID string) error {
	id = strings.TrimSpace(id)
	agentID = strings.ToLower(strings.TrimSpace(agentID))
	m.mu.Lock()
	// 并行开场下多席同时活动（2026-11-03）：按席位定位槽，不再假设全场单调用。
	call := m.agentCalls[id][agentID]
	if call == nil {
		m.mu.Unlock()
		return fmt.Errorf("%s 当前没有可跳过的调用", agentID)
	}
	if call.skipped {
		m.mu.Unlock()
		return nil
	}
	session := m.runs[id]
	if session == nil {
		m.mu.Unlock()
		call.cancel()
		return errors.New("议事运行状态不可用")
	}
	if session.Status != StatusRunning {
		m.mu.Unlock()
		return errors.New("议事已不在运行")
	}
	call.skipped = true
	now := time.Now().UnixMilli()
	name := agentID
	for i := range session.Participants {
		participant := &session.Participants[i]
		if participant.AgentID != agentID {
			continue
		}
		name = participant.Name
		if err := m.observeSeatLocked(session, agentID, seatObservation{
			Origin:   OriginUser,
			Status:   SeatSkipped,
			Evidence: "用户跳过当前调用",
			CallRef:  call.CallRef,
			At:       now,
		}); err != nil {
			session.Warnings = append(session.Warnings, fmt.Sprintf("%s 无法标记为已跳过：%s", name, err.Error()))
			continue
		}
		participant.FinishedAt = now
		if participant.StartedAt > 0 && now > participant.StartedAt {
			participant.DurationMs += now - participant.StartedAt
		}
		participant.Error = "用户跳过当前调用"
	}
	session.UpdatedAt = now
	event := m.appendEventLocked(session, Event{
		CallRef: call.CallRef,
		Phase:   session.Phase,
		Round:   session.CurrentRound,
		AgentID: agentID,
		Kind:    EventAgentSkipped,
		Text:    name + " 当前调用已跳过，继续下一位 Agent",
		At:      now,
	})
	saveErr := m.store.save(session)
	m.mu.Unlock()
	call.cancel()
	m.emitSafe(event)
	return saveErr
}

// RetryAgent aborts only the current call and lets the council loop invoke the
// same participant again with the existing history and round position.
func (m *Manager) RetryAgent(id, agentID string) error {
	id = strings.TrimSpace(id)
	agentID = strings.ToLower(strings.TrimSpace(agentID))
	m.mu.Lock()
	call := m.agentCalls[id][agentID]
	if call == nil {
		m.mu.Unlock()
		return fmt.Errorf("%s 当前没有可重试的调用", agentID)
	}
	if call.skipped {
		m.mu.Unlock()
		return errors.New("当前 Agent 已跳过")
	}
	if call.retry {
		m.mu.Unlock()
		return nil
	}
	session := m.runs[id]
	if session == nil {
		m.mu.Unlock()
		call.cancel()
		return errors.New("议事运行状态不可用")
	}
	if session.Status != StatusRunning {
		m.mu.Unlock()
		return errors.New("议事已不在运行")
	}
	// 重试要自己声明运行方式（M17）：沿用上一次等于假设它没变，可它可能已经换了
	// 只读机制。声明不出来就拒绝，让人看见，而不是拿旧口径悄悄再跑一遍。
	runMode := strings.TrimSpace(m.adapters[agentID].runMode)
	if runMode == "" {
		m.mu.Unlock()
		return fmt.Errorf("%s 没有声明运行方式，重试不能沿用上一次的口径", agentID)
	}
	call.retry = true
	now := time.Now().UnixMilli()
	name := agentID
	for i := range session.Participants {
		participant := &session.Participants[i]
		if participant.AgentID != agentID {
			continue
		}
		name = participant.Name
		// 重试给席位发一个新的 attempt，旧 attempt 的终态不参与转移判定。
		m.rebindSeatLocked(session, agentID, SeatRetrying, "用户重试当前调用，保留此前发言")
		participant.FinishedAt = 0
		participant.Error = ""
	}
	placement := "运行方式：" + runMode
	if workspace := strings.TrimSpace(session.Request.Workspace); workspace != "" {
		placement = fmt.Sprintf("运行方式：%s；工作空间：%s", runMode, workspace)
	}
	session.UpdatedAt = now
	event := m.appendEventLocked(session, Event{
		CallRef: call.CallRef,
		Phase:   session.Phase,
		Round:   session.CurrentRound,
		AgentID: agentID,
		Kind:    EventAgentRetry,
		Text:    name + " 正在重新调用，保留此前发言（" + placement + "）",
		At:      now,
	})
	saveErr := m.store.save(session)
	m.mu.Unlock()
	call.cancel()
	m.emitSafe(event)
	return saveErr
}

// Restart starts a fresh run from an existing council brief. A live run is
// cancelled first, but Restart does not wait for it to unwind: the UI needs a
// recovery path even when an external harness ignores cancellation until its
// own hard timeout. The old record remains available for audit.
func (m *Manager) Restart(id string) (*Session, error) {
	m.mu.Lock()
	session, err := m.store.get(id)
	cancel := m.cancels[id]
	m.mu.Unlock()
	if err != nil {
		return nil, err
	}
	if cancel != nil {
		cancel()
	}
	req := session.Request
	req.AgentIDs = append([]string(nil), req.AgentIDs...)
	req.Evidence = append([]EvidenceItem(nil), req.Evidence...)
	req.Attachments = append([]Attachment(nil), req.Attachments...)
	return m.Start(req)
}

func (m *Manager) Delete(id string) error {
	m.mu.Lock()
	_, running := m.cancels[id]
	m.mu.Unlock()
	if running {
		return errors.New("议事仍在运行，请先终止")
	}
	return m.store.delete(id)
}

func (m *Manager) Export(id string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	session, err := m.store.get(id)
	if err != nil {
		return "", err
	}
	return ExportMarkdown(session), nil
}

// ResultPath returns the chair's final Markdown deliverable, generating it on
// demand for completed sessions created before automatic result documents.
func (m *Manager) ResultPath(id string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	session, err := m.store.get(id)
	if err != nil {
		return "", err
	}
	if session.Status != StatusCompleted && session.Status != StatusCancelled && session.Status != StatusInterrupted {
		return "", errors.New("讨论尚未结束，暂无结果文档")
	}
	if session.ResultPath != "" {
		if info, err := os.Stat(session.ResultPath); err == nil && info.Mode().IsRegular() {
			return session.ResultPath, nil
		}
	}
	path, err := m.store.writeResult(session)
	if err != nil {
		return "", err
	}
	session.ResultPath = path
	if err := m.store.save(session); err != nil {
		return "", err
	}
	return path, nil
}

func (m *Manager) SignOff(id, decision, note string) (*Session, error) {
	decision = strings.TrimSpace(strings.ToLower(decision))
	switch decision {
	case "accepted", "needs_revision", "rejected":
	default:
		return nil, errors.New("讨论小结状态仅支持 accepted / needs_revision / rejected")
	}
	m.mu.Lock()
	session, err := m.store.get(id)
	if err != nil {
		m.mu.Unlock()
		return nil, err
	}
	if session.Status == StatusRunning {
		m.mu.Unlock()
		return nil, errors.New("讨论仍在进行，暂不能确认小结")
	}
	now := time.Now().UnixMilli()
	session.SignOff = &SignOff{
		Decision: decision,
		Note:     strings.TrimSpace(note),
		At:       now,
		// 缺口也进哈希：同样的小结，三席齐全与两席缺一不该签出同一个指纹
		// （M15 把"谁没交出结论"算作结案事实的一部分）。
		VerdictSHA256: signoffFingerprint(session.Verdict, session.Gaps, session.Attestations, session.VerdictRevisions),
		Gaps:          append([]string(nil), session.Gaps...),
	}
	session.UpdatedAt = now
	label := map[string]string{
		"accepted": "确认讨论小结", "needs_revision": "标记为需继续讨论", "rejected": "暂不采纳讨论小结",
	}[decision]
	event := m.appendEventLocked(session, Event{
		Phase: session.Phase, Kind: EventSignOff, Text: label, At: now,
	})
	// 重渲染对外交付物：签注后 results 文档必须携带用户确认与其绑定的小结
	// 版本，否则签注（session.json）与转发件是两份真相（2026-10-31 裁决第三刀）。
	if session.Status == StatusCompleted {
		if path, err := m.store.writeResult(session); err == nil {
			session.ResultPath = path
		} else {
			session.Warnings = append(session.Warnings, "最终结果文档重渲染失败："+err.Error())
		}
	}
	if err := m.store.save(session); err != nil {
		m.mu.Unlock()
		return nil, err
	}
	out := cloneSession(session)
	m.mu.Unlock()
	m.emitSafe(event)
	return out, nil
}

// Resume 继续一场被中断（失败/终止）的议事：已有贡献原样保留，从中断处的
// 下一轮接着跑，最后照常汇总。中途保存随时可续（2026-10-31 实弹反馈）；
// 崩溃后启动恢复把 running 标为 failed，本方法就是它的「恢复讨论」入口。
func (m *Manager) Resume(id string) (*Session, error) {
	m.mu.Lock()
	session, err := m.store.get(id)
	if err != nil {
		m.mu.Unlock()
		return nil, err
	}
	if session.Status == StatusRunning {
		m.mu.Unlock()
		return nil, errors.New("讨论仍在进行，无需恢复")
	}
	if session.Status == StatusCompleted {
		m.mu.Unlock()
		return nil, errors.New("讨论已完成；续议请使用「基于小结续议」")
	}
	if len(session.Contributions) == 0 {
		m.mu.Unlock()
		return nil, errors.New("该场没有可续的历史发言；请使用「重开整场」")
	}
	// 未答的问题和没处理的决策门不是"中断"，是"在等人"：续跑不会替人解开，
	// 直接拒绝比让 run 立刻又停回去更诚实（M14）。
	if pending := pendingQuestionsLocked(session); len(pending) > 0 {
		m.mu.Unlock()
		return nil, fmt.Errorf("还有 %d 个问题没有回答，请先回答再继续议事", len(pending))
	}
	if hasOpenGateLocked(session) {
		m.mu.Unlock()
		return nil, errors.New("有一道决策门没被处理，请先放行或放弃")
	}
	request := session.Request
	// 旧存档席位 ID 归一（2026-12-07 grok→gaea）：探针求交与主席回落先按现名。
	normalizeLegacySeatIDs(&request)
	resumeRound := session.CurrentRound + 1
	history := contributionsForResume(session)
	m.mu.Unlock()

	probeCtx, cancelProbe := context.WithTimeout(context.Background(), 15*time.Second)
	statuses := m.Agents(probeCtx)
	cancelProbe()
	byID := map[string]AgentStatus{}
	for _, status := range statuses {
		byID[status.ID] = status
	}
	available := map[string]AgentStatus{}
	for _, agentID := range uniqueNonEmpty(request.AgentIDs) {
		if status, ok := byID[agentID]; ok && status.Available {
			available[agentID] = status
		}
	}
	if len(available) == 0 {
		return nil, errors.New("没有可用 Agent，无法恢复讨论")
	}
	chairman := strings.TrimSpace(request.ChairmanAgentID)
	if _, ok := available[chairman]; !ok {
		chairman = pickChairman(request.AgentIDs, available)
	}

	m.mu.Lock()
	session, err = m.store.get(id)
	if err != nil {
		m.mu.Unlock()
		return nil, err
	}
	if session.Status == StatusRunning {
		m.mu.Unlock()
		return nil, errors.New("讨论已在进行中")
	}
	if resumeRound < 1 {
		resumeRound = 1
	}
	// 继续运行同一会话对象：request 与 participants 一起迁旧 ID（不迁则
	// run 循环按旧 ID 找不到适配器、前端按双 ID 聚合出双席位）。
	normalizeLegacySeatIDs(&session.Request)
	migrateLegacyParticipants(session)
	// 重开是新的 run，不是会话状态转移：终态会话允许被用户续跑，
	// 所以这里不走 sessionTransitions，而按"新建 attempt"处理（M12 具名例外）。
	session.Status = StatusRunning
	session.Phase = PhasePreparing
	session.Error = ""
	session.UpdatedAt = time.Now().UnixMilli()
	for i := range session.Participants {
		p := &session.Participants[i]
		switch p.Status {
		case SeatFailed, SeatFinishedUnverified, SeatSkipped, SeatCancelled, SeatUnavailable, SeatNeedsInput:
			// 旧 attempt 的终态不拦住新 attempt 的起步：抬 incarnation 后回到待发言。
			m.rebindSeatLocked(session, p.AgentID, SeatWaiting, "整场重开，席位回到待发言")
			p.Error = ""
			p.FinishedAt = 0
		}
	}
	event := m.appendEventLocked(session, Event{
		Phase: PhasePreparing,
		Kind:  EventPhase,
		Text: fmt.Sprintf(
			"从中断处恢复：保留 %d 条已有发言，从第 %d 轮继续",
			len(history), resumeRound,
		),
		At: session.UpdatedAt,
	})
	if err := m.store.save(session); err != nil {
		m.mu.Unlock()
		return nil, err
	}
	runCtx, cancel := context.WithCancel(context.Background())
	m.cancels[session.ID] = cancel
	m.runs[session.ID] = session
	m.wg.Add(1)
	out := cloneSession(session) // 持锁克隆：run 协程一起来就改活对象（同 Start）
	m.mu.Unlock()
	go func() {
		defer m.wg.Done()
		defer func() {
			m.mu.Lock()
			delete(m.cancels, session.ID)
			delete(m.runs, session.ID)
			m.mu.Unlock()
			cancel()
		}()
		m.run(runCtx, session, available, chairman, resumeRound, history)
	}()
	m.emitSafe(event)
	return out, nil
}

func (m *Manager) Close() {
	m.mu.Lock()
	for _, cancel := range m.cancels {
		cancel()
	}
	m.mu.Unlock()
	m.wg.Wait()
}

// run 执行议事循环。startRound/history 支持中断恢复：恢复时保留既有贡献、
// 从中断处的下一轮继续（2026-10-31 实弹反馈「中途保存、临时变故的保存」）。
func (m *Manager) run(
	ctx context.Context,
	session *Session,
	available map[string]AgentStatus,
	chairman string,
	startRound int,
	history []Contribution,
) {
	order := orderedAgentIDs(session.Request.AgentIDs, available)
	if history == nil {
		history = make([]Contribution, 0, len(order)*session.Request.Rounds)
	}
	successful := map[string]AgentStatus{}
	for _, item := range history {
		if status, ok := available[item.AgentID]; ok {
			successful[item.AgentID] = status
		}
	}
	actualRounds := startRound - 1
	if actualRounds < 0 {
		actualRounds = 0
	}
	consensusRound := 0
	clippedInputs := make([]string, 0)
	m.mu.Lock()
	eventSnapshot := append([]Event(nil), session.Events...)
	m.mu.Unlock()
	didSeen := didSeenFromEvents(eventSnapshot)

	for round := startRound; round <= session.Request.Rounds; round++ {
		// 停车点一：轮次之间。门没解、问题没答之前不进新一轮，宁可停着，
		// 也不让界面看起来还在推进（Orca 把这条叫"别伪造活性"）。
		if m.paused(session) {
			m.notePaused(session)
			return
		}
		actualRounds = round
		phase := PhaseDiscussion
		phaseText := fmt.Sprintf("第 %d 轮补充论证：承接前文，补充证据并澄清分歧", round)
		if round == 1 {
			phase = PhaseOpening
			phaseText = "按既定顺序开始开场陈述"
		}
		m.updateRoundPhase(session, phase, round, phaseText)
		roundOrder := rotateAgentIDs(order, round-1)
		roundContributions := make([]Contribution, 0, len(roundOrder))
		// 独立开场第 1 轮并行（2026-11-03 用户拍板）：每位视同首位发言、输入互
		// 不依赖（openingHistory=nil），串行纯属等待不存在的依赖；并行=最慢一席
		// 的时间，单场省 40%~70%。圆桌接力第 1 轮与所有协议的第 2 轮起保持串行
		// ——后位要看前位发言，接力与吸收是轮内语义。
		// M2 互盲驳论（2026-11-08）：全部轮次并行；并行轮期间 history 由
		// 父协程独占（WG.Wait 后才追加），各席在提示词里看到的都是轮基
		// 历史（严格往轮）——同轮互盲由这一结构保证，不靠自觉。
		parallelRound := len(roundOrder) > 1 &&
			(session.Request.Protocol == ProtocolBlindRebuttal ||
				(round == 1 && session.Request.Protocol == ProtocolIndependent))

		// runSeat 执行一席并入库：返回 (贡献, prompt 是否超限, 是否成功)。
		// 入库（appendContribution）自带锁，并行下安全；clipped 记账由调用方
		// 单线程收集，避免闭包写共享切片。
		// pendingLiveNotes 找出活对象上外部新增、还没进本地 history 的用户插话
		// （AddUserNote 直接改活 session；按 ID 对账，幂等）。它只读不写：
		// history 归父协程独占——并行轮里各席 goroutine 同时对账，此前各自
		// 追加一份，无锁并发写同一个切片，插话可能丢、切片头可能撕裂
		// （2026-12-06 审计 PN1-02，-race 实锤）。
		pendingLiveNotes := func() []Contribution {
			m.mu.Lock()
			defer m.mu.Unlock()
			seen := make(map[string]bool, len(history))
			for _, item := range history {
				seen[item.ID] = true
			}
			var pending []Contribution
			for _, item := range session.Contributions {
				if seen[item.ID] {
					continue
				}
				if item.Phase == PhaseUserNote || item.AgentID == "user" {
					pending = append(pending, item)
				}
			}
			return pending
		}

		runSeat := func(agentID string, position int) (Contribution, bool, bool) {
			if !parallelRound {
				// 串行轮里 runSeat 由父协程直接调用：对账与追加都在这里。
				// 并行轮的对账在起协程之前由父协程做过一次（轮内各席不写）。
				history = append(history, pendingLiveNotes()...)
			}
			status := available[agentID]
			files := m.transcriptFor(session)
			m.mu.Lock()
			openIssues := openIssuesLocked(session)
			// 主席定向派工读 Contributions：并行轮里别的席位正往里追加，同锁读。
			chairInstruction := chairInstructionFor(session, status.ID, round)
			m.mu.Unlock()
			var prompt string
			if round == 1 {
				openingHistory := history
				if session.Request.Protocol == ProtocolIndependent || session.Request.Protocol == ProtocolBlindRebuttal {
					// 独立开场/互盲驳论基线：第 1 轮不注入同轮前序，每位视同首位发言。
					openingHistory = nil
				}
				prompt = openingPrompt(session.Request, status, openingHistory, position+1, len(roundOrder), files)
			} else {
				mode := historyGradient
				switch {
				case m.seatHistorySeeded(status.ID):
					mode = historySeeded
				case m.adapter(status.ID).invoke != nil:
					// 模型席位默认全量窗口（A5③ Seed 实弹证伪后的回退形态，
					// 对方白名单外引擎同款）：往轮全文内联，无引擎侧会话。
					mode = historyFullWindow
				case m.seatDeltaCapable(session, status.ID):
					// A5① 增量投递：引擎侧会话活跃（本轮将以 resume 续接）时，
					// 提示词只带「自你上次发言以来的新增」——往轮梯度不再重发。
					mode = historyDelta
				}
				// B4 预算阶梯第一档：高水位时往轮全文形态（seeded/全量窗口）
				// 退回梯度——每席提示词从这一席起立即瘦身。
				mode = budgetDowngradeMode(mode, m.sessionBudgetTier(session))
				// A1 主席定向派工：上一轮小结信封里对本席的指令随提示词注入
				// （chairInstruction 已在锁内取好，见上）。
				prompt = discussionPromptMode(session.Request, status, history, round, position+1, len(roundOrder), files, openIssues, mode, chairInstruction)
			}
			clipped := promptExceedsBudget(prompt)
			result, err := m.runAgentWithRetry(ctx, session, status, prompt, phase, round)
			if err != nil {
				return Contribution{}, clipped, false
			}
			out := result.Text
			act := extractDiscussionActDetails(out)
			out = act.Text
			signal := extractConsensusSignalDetails(out)
			out = signal.Text
			consensus := signal.Consensus
			residual := signal.Residual
			// 翻转举证审计（2026-11-03 V2 P1）：同席从 no 翻到 yes，正文必须带
			// 证据句柄（贡献 ID 引用）——外部研究实证多 agent 翻转多是从众而非
			// 被说服；未举证的翻转不阻塞议事但必须留痕，供汇总与用户鉴别。
			if consensus == "yes" {
				for i := len(history) - 1; i >= 0; i-- {
					seat := history[i]
					if seat.AgentID == status.ID && seat.Consensus == "no" {
						evidence := evidenceHandleSummary(out, signal.ResidualEvidence, history)
						if !strings.Contains(out, "贡献 ID") && !contributionIDPattern.MatchString(out) && evidence == "" {
							m.mu.Lock()
							session.Warnings = append(session.Warnings, fmt.Sprintf(
								"%s 第 %d 轮从「仍有分歧」翻转为「一致」，但正文未引用说服它的证据（贡献 ID）——按从众嫌疑记录",
								status.Name, round))
							m.mu.Unlock()
						}
						break
					}
				}
			}
			contribution := Contribution{
				CallRef:               result.CallRef,
				ID:                    fmt.Sprintf("%s-%s-r%d-%d", session.ID, status.ID, round, time.Now().UnixNano()),
				Phase:                 phase,
				Round:                 round,
				AgentID:               status.ID,
				AgentName:             status.Name,
				Content:               out,
				Consensus:             consensus,
				Residual:              residual,
				ResidualEvidence:      signal.ResidualEvidence,
				ResidualFlipCondition: signal.ResidualFlipCondition,
				ResidualVerification:  signal.ResidualVerification,
				ResidualAgainst:       signal.ResidualAgainst,
				DiscussionAct:         act.DiscussionAct,
				TargetContributionID:  act.TargetContributionID,
				TargetIssueID:         act.TargetIssueID,
				ChallengedClaim:       act.ChallengedClaim,
				EvidenceHandle:        act.EvidenceHandle,
				ResponseVerdict:       act.ResponseVerdict,
				RunMode:               m.adapter(status.ID).runMode,
				CreatedAt:             time.Now().UnixMilli(),
				DurationMs:            result.Duration.Milliseconds(),
				Usage:                 result.Usage,
				ToolEvidence:          m.buildToolEvidence(session, result.CallRef, hasCapability(status, "tool-trajectory")),
			}
			ledgerWarnings := m.recordIssueLedger(session, contribution, act.RawAction)
			m.appendContribution(session, contribution)
			// E4：陈词末尾的 NEEDS INPUT 登记为问题；本轮剩余席位继续发言，
			// 轮末统一停车（见 run 的 pauseForSeatQuestions 检查点）。
			if question, ok := seatNeedsInputQuestion(contribution.Content); ok {
				m.recordSeatQuestion(session, status, contribution, question)
			}
			for _, warning := range ledgerWarnings {
				m.addWarning(session, warning)
			}
			return contribution, clipped, true
		}

		if parallelRound {
			if ctx.Err() != nil {
				m.finishCancelled(session)
				return
			}
			if m.paused(session) {
				m.notePaused(session)
				return
			}
			type seatOutcome struct {
				contribution Contribution
				clipped      bool
				ok           bool
			}
			outcomes := make([]seatOutcome, len(roundOrder))
			// 并行轮开始前由父协程对账一次用户插话；轮内各席只读 history。
			history = append(history, pendingLiveNotes()...)
			var openingWG sync.WaitGroup
			for position, agentID := range roundOrder {
				if ctx.Err() != nil {
					break
				}
				openingWG.Add(1)
				go func(position int, seatID string) {
					defer openingWG.Done()
					contribution, clipped, ok := runSeat(seatID, position)
					outcomes[position] = seatOutcome{contribution, clipped, ok}
				}(position, agentID)
			}
			openingWG.Wait()
			for position, outcome := range outcomes {
				if outcome.clipped {
					clippedInputs = append(
						clippedInputs,
						fmt.Sprintf("第%d轮·%s", round, roundOrder[position]),
					)
				}
				if !outcome.ok {
					continue
				}
				history = append(history, outcome.contribution)
				roundContributions = append(roundContributions, outcome.contribution)
				successful[roundOrder[position]] = available[roundOrder[position]]
			}
		} else {
			for position, agentID := range roundOrder {
				if ctx.Err() != nil {
					m.finishCancelled(session)
					return
				}
				// 停车点二：席位之间。已经在跑的那一席不打断（外部进程没法拦腰
				// 插话），但下一个席位绝不启动。
				if m.paused(session) {
					m.notePaused(session)
					return
				}
				contribution, clipped, ok := runSeat(agentID, position)
				if clipped {
					clippedInputs = append(
						clippedInputs,
						fmt.Sprintf("第%d轮·%s", round, agentID),
					)
				}
				if !ok {
					continue
				}
				history = append(history, contribution)
				roundContributions = append(roundContributions, contribution)
				successful[agentID] = available[agentID]
			}
		}
		// E4 停车点三：轮末。席位提问不打断正在跑的席位，也不跳过本轮
		// 剩余席位；本轮收声后统一停车，答案在 Resume 后的下一轮进入。
		if m.pauseForSeatQuestions(session) {
			return
		}
		if session.Request.UntilConsensus &&
			round >= 2 &&
			roundReachedConsensus(roundContributions, len(order)) {
			consensusRound = round
			m.recordConsensus(session, round)
			break
		}
		if session.Request.UntilConsensus &&
			round >= 2 &&
			round < session.Request.Rounds &&
			!m.didAllowsNextRound(session, round, didSeen) {
			break
		}
		// B4 预算阶梯第二档（2026-11-07）：确认还有下一轮才评估——自然末轮
		// 不产生收口警示。触发即跳过轮间小结直接汇总；与决策门不同，预算
		// 收口不需要用户放行（用户设了预算就是预授权了这个停车动作）。
		if m.budgetStopsAfterRound(session, round) {
			break
		}
		// 主席轮间小结（2026-11-03 拍板）：非最后一轮时，主席先于下一轮提炼
		// 真分歧+裁决建议+下轮必答（300 字内轻调用），全文注入后续全员提示词。
		// 失败不阻塞议事（警告可见）；小结席=汇总席（chairman 优先 successful）。
		if round < session.Request.Rounds && len(roundContributions) > 0 && ctx.Err() == nil {
			moderator := chairman
			if _, ok := successful[moderator]; !ok {
				for _, id := range order {
					if _, exists := successful[id]; exists {
						moderator = id
						break
					}
				}
			}
			if status, ok := successful[moderator]; ok {
				m.mu.Lock()
				openIssues := openIssuesLocked(session)
				receipts := chairAssignmentReceiptsForRound(session, round-1)
				m.mu.Unlock()
				prompt := moderationPrompt(session.Request, status, roundContributions, round, session.Request.Rounds-round, openIssues, receipts)
				res, err := m.runAgentWithRetry(ctx, session, status, prompt, PhaseModeration, round)
				if err == nil && strings.TrimSpace(res.Text) != "" {
					// A1 私有信封：解析定向派工，可见文本剥除信封原文后入档；
					// 解析失败降级留痕，派工只认参会席位。
					assignments, visible, malformed := parseChairEnvelope(res.Text)
					assignments, dropped := filterChairAssignments(assignments, order)
					decision, decisionMalformed := parseChairDecision(res.Text)
					alignment, alignmentMalformed := parseChairAlignment(res.Text)
					if malformed {
						m.addWarning(session, fmt.Sprintf("第 %d 轮主席信封解析失败，已降级为普通小结（原文见事件流）", round))
					} else if decisionMalformed {
						m.addWarning(session, fmt.Sprintf("第 %d 轮主席终局信号无法识别，按「继续」处理", round))
					} else if alignmentMalformed {
						m.addWarning(session, fmt.Sprintf("第 %d 轮主席议题对齐度无法识别，按「未判定」处理", round))
					}
					// 议题对齐刀（2026-11-16）：连续两轮 drift 即在主席小结末尾
					// 追加宿主拉回指令——小结全文是下一轮全员议程，追加即达全员。
					// 判定词持久化在贡献上，重启/续跑口径一致。
					if alignment.Status == chairAlignmentDrift {
						streak := consecutiveDriftRounds(session.Contributions) + 1
						if streak >= chairDriftPullBackThreshold {
							visible += chairPullBackNotice(round, streak, alignment.Note)
							m.addWarning(session, fmt.Sprintf("第 %d 轮主席连续 %d 轮判定议题漂移，已向全员注入宿主拉回指令", round, streak))
						}
					}
					if dropped > 0 {
						m.addWarning(session, fmt.Sprintf("第 %d 轮主席信封有 %d 条派工指向非参会席位，已丢弃", round, dropped))
					}
					if decision.Status != chairDecisionContinue && len(assignments) > 0 {
						m.addWarning(session, fmt.Sprintf("第 %d 轮主席终局为 %s，同时带了 %d 条派工，已忽略派工", round, decision.Status, len(assignments)))
						assignments = nil
					}
					var decisionPtr *ChairDecision
					if decision.Status != chairDecisionContinue {
						decisionCopy := decision
						decisionPtr = &decisionCopy
					}
					// 小结必须同时进本地 history：下一轮 prompt 从这里构建议程。
					moderation := Contribution{
						CallRef:          res.CallRef,
						ID:               fmt.Sprintf("%s-%s-mod-r%d-%d", session.ID, status.ID, round, time.Now().UnixNano()),
						Phase:            PhaseModeration,
						Round:            round,
						AgentID:          status.ID,
						AgentName:        status.Name + "（主持）",
						Content:          visible,
						ChairAssignments: assignments,
						ChairDecision:    decisionPtr,
						ChairAlignment:   alignment.Status,
						ChairDriftNote:   alignment.Note,
						ToolEvidence:     m.buildToolEvidence(session, res.CallRef, hasCapability(status, "tool-trajectory")),
						RunMode:          m.adapter(status.ID).runMode,
						CreatedAt:        time.Now().UnixMilli(),
						Usage:            res.Usage,
					}
					m.appendContribution(session, moderation)
					history = append(history, moderation)
					// A2c 重复派工守卫：同一派工 ≥3 次即告警（一次一条）。
					if warning := duplicatedAssignmentWarning(session); warning != "" {
						m.addWarning(session, warning)
					}
					// E3 主席终局：blocked / needs-input 只停车；completed 不越权。
					switch decision.Status {
					case chairDecisionBlocked:
						if m.openGateInSession(session, "主席判定阻塞："+decision.Detail) {
							return
						}
						m.addWarning(session, fmt.Sprintf("第 %d 轮主席判定阻塞，但当前已有门/状态不允许再开，未停车", round))
					case chairDecisionNeedsInput:
						if m.askHost(session, "主席请求你回答："+decision.Detail) {
							return
						}
						m.addWarning(session, fmt.Sprintf("第 %d 轮主席请求回答，但当前已有门/状态不允许登记，未停车", round))
					case chairDecisionCompleted:
						if session.Request.UntilConsensus && !roundReachedConsensus(roundContributions, len(order)) {
							m.addWarning(session, fmt.Sprintf("第 %d 轮主席建议收口，但本轮未满足全员一致，未提前停止", round))
						}
					}
				} else if err != nil && ctx.Err() == nil {
					m.addWarning(session, fmt.Sprintf("第 %d 轮主席小结失败（不阻塞议事）：%v", round, err))
				}
			}
		}
		// 用户要求每轮之间停一次：本轮已收声，就在此处开门，等人放行。
		if session.Request.GateEachRound && round < session.Request.Rounds {
			if m.openGateInSession(session, fmt.Sprintf("第 %d 轮结束，按设置停下等你确认", round)) {
				return
			}
		}
	}
	if ctx.Err() != nil {
		m.finishCancelled(session)
		return
	}
	if len(history) == 0 {
		m.finishFailed(session, "所有参与者均未返回有效发言")
		return
	}
	if len(successful) < 2 {
		m.addWarning(session, "形成有效发言的参与者少于两个，讨论小结仅供单人参考")
	}
	if session.Request.UntilConsensus &&
		consensusRound == 0 &&
		actualRounds >= session.Request.Rounds {
		m.addWarning(session, consensusShortfallWarning(
			session.Request.Rounds, order, history, actualRounds, clippedInputs,
		))
	}

	m.updateRoundPhase(session, PhaseSynthesis, actualRounds, "汇总人正在整理共识、分歧与开放问题")
	summarizerStatus, ok := successful[chairman]
	if !ok {
		for _, id := range order {
			if status, exists := successful[id]; exists {
				summarizerStatus = status
				ok = true
				break
			}
		}
	}
	var verdict *Verdict
	if ok {
		// M6：名册在锁内快照（席位观测会并发改 Participants），缺席按贡献派生。
		m.mu.Lock()
		participants := append([]Participant(nil), session.Participants...)
		m.mu.Unlock()
		res, err := m.runAgentWithRetry(
			ctx,
			session,
			summarizerStatus,
			synthesisPromptMode(session.Request, summarizerStatus, history, m.transcriptFor(session), sessionIssuesSnapshot(session), m.seatSynthesisMode(summarizerStatus.ID), absentParticipantNames(participants, history)),
			PhaseSynthesis,
			0,
		)
		if err == nil && strings.TrimSpace(res.Text) != "" {
			verdict = parseVerdict(res.Text, summarizerStatus.Name, res.Duration)
			normalizedReviews, reviewWarnings := validateIssueReviews(verdict.IssueReviews, session.Issues)
			verdict.IssueReviews = normalizedReviews
			for _, warning := range reviewWarnings {
				m.addWarning(session, warning)
			}
			m.appendContribution(session, Contribution{
				CallRef:    res.CallRef,
				ID:         fmt.Sprintf("%s-%s-synthesis-%d", session.ID, summarizerStatus.ID, time.Now().UnixNano()),
				Phase:      PhaseSynthesis,
				AgentID:    summarizerStatus.ID,
				AgentName:  summarizerStatus.Name,
				AnonLabel:  "协作汇总",
				Content:    res.Text,
				RunMode:    m.adapter(summarizerStatus.ID).runMode,
				CreatedAt:  time.Now().UnixMilli(),
				DurationMs: res.Duration.Milliseconds(),
				Usage:      res.Usage,
			})
		} else if err != nil && ctx.Err() == nil {
			m.addWarning(session, fmt.Sprintf("%s 协作汇总失败：%v", summarizerStatus.Name, err))
		}
	}
	if ctx.Err() != nil {
		m.finishCancelled(session)
		return
	}
	if verdict == nil {
		verdict = fallbackVerdict(history)
		m.addWarning(session, "未能形成自动小结，已保留原始发言供人工整理")
	}
	// 2026-11-03 V2 P0 事件投影：Partial 与签注缺口读末轮事件重放——累计
	// successful（「这席曾经说过话」）会把末轮缺席谎报成全员在场；席位
	// Status 在多轮场是冻结的（终态自环），同样不可读。
	finalCoverage := seatRoundCoverage(session, actualRounds)
	succeededLastRound := 0
	for _, state := range finalCoverage {
		if state == "succeeded" {
			succeededLastRound++
		}
	}
	verdict.Partial = verdict.Partial || succeededLastRound < len(uniqueNonEmpty(session.Request.AgentIDs))

	m.mu.Lock()
	gaps := append(append([]string(nil), seatGaps(session)...), coverageGaps(session, actualRounds)...)
	issueSnapshot := append([]Issue(nil), session.Issues...)
	m.mu.Unlock()

	var attestations []Attestation
	var revisions []VerdictRevision
	if session.Request.Preset == PresetRedTeam && ctx.Err() == nil {
		statuses := make([]AgentStatus, 0, len(order))
		for _, id := range order {
			if status, ok := successful[id]; ok {
				statuses = append(statuses, status)
			}
		}
		if len(statuses) == 0 {
			m.addWarning(session, "红队评审没有可用的独立确认席位，保留原小结并交用户复核")
		}
		m.updateRoundPhase(session, PhaseAttestation, actualRounds, "所有有效席位正在独立确认待签注小结")
		attestations = m.runIndependentAttestations(ctx, session, statuses, verdict, issueSnapshot, gaps)
		for _, attestation := range attestations {
			if attestation.Error != "" {
				m.addWarning(session, fmt.Sprintf("%s 独立确认未完成：%s", attestation.AgentName, attestation.Error))
			}
		}
		if ok {
			revised, revisionHistory := m.reviseAfterAttestations(
				ctx, session, summarizerStatus, verdict, attestations, issueSnapshot, gaps,
			)
			if revised != nil {
				verdict = revised
				revisions = revisionHistory
			}
		}
		verdict = mergeAttestationFindings(verdict, attestations)
	}
	if ctx.Err() != nil {
		m.finishCancelled(session)
		return
	}

	m.mu.Lock()
	session.Verdict = verdict
	session.Gaps = gaps
	session.Attestations = attestations
	session.VerdictRevisions = revisions
	// 台账终态（2026-11-03 V2 P1）：结案仍 open 的分歧转 dissent——收口不等于
	// 消灭分歧，消灭的是「没人记得它」；dissent 条目随文档导出永久在档。
	for i := range session.Issues {
		if session.Issues[i].Status == "open" {
			session.Issues[i].Status = "dissent"
			session.Issues[i].Blocking = true
			session.Issues[i].Disposition = "讨论结束仍保留"
		}
	}
	session.Phase = PhaseCompleted
	session.Status = StatusCompleted
	session.UpdatedAt = time.Now().UnixMilli()
	m.appendEventLocked(session, Event{
		Phase: PhaseCompleted, Kind: EventVerdict, Text: verdict.Recommendation,
		At: time.Now().UnixMilli(),
	})
	completeText := "讨论小结已形成，等待用户确认"
	if len(session.Gaps) > 0 {
		completeText = fmt.Sprintf("讨论小结已形成，但有 %d 席没交出可用结论：%s",
			len(session.Gaps), strings.Join(session.Gaps, "、"))
	}
	m.appendEventLocked(session, Event{
		Phase: PhaseCompleted, Kind: EventComplete, Text: completeText,
		At: time.Now().UnixMilli(),
	})
	if path, err := m.store.writeResult(session); err == nil {
		session.ResultPath = path
	} else {
		session.Warnings = append(session.Warnings, "最终结果文档生成失败："+err.Error())
	}
	_ = m.persistLocked(session)
	events := cloneEvents(m.lastEventsLocked(session, 2))
	m.mu.Unlock()
	for _, event := range events {
		m.emitSafe(event)
	}
}

// seatResult 是一次席位调用的完整结果。Usage 是引擎自报的账目（目前 DSH
// headless 会上报步数/缓存命中/token）；nil = 该引擎不上报，不是零调用。
type seatResult struct {
	Text     string
	Duration time.Duration
	CallRef  CallRef
	Usage    *SeatUsage
}

func (m *Manager) runAgentWithRetry(
	ctx context.Context,
	session *Session,
	status AgentStatus,
	prompt string,
	phase string,
	round int,
) (seatResult, error) {
	autoRetried := false
	for {
		result, err := m.runOne(ctx, session, status, prompt, phase, round)
		if errors.Is(err, errAgentRetry) && ctx.Err() == nil {
			continue
		}
		// 瞬时失败同轮自动重试一次（2026-11-03 空结果起步；2026-11-08 断档治理
		// 扩面，12 场 197 调用实弹普查驱动）：空结果之外，进程非零退出、传输/
		// 流式断链这类「快速失败」大概率是端口/鉴权预热类瞬态，同轮立刻再试；
		// 烧满时间预算的超时/看门狗、取消、凭据缺失、CLI 用法错不试——同条件
		// 同结果（这类失败下一轮仍会照常重入，roundOrder 每轮含全部席位）。
		// 每次调用至多一次、每席每场至多 maxSeatAutoRetries 次，防坏席烧额度；
		// 事件可见不静默。
		if err != nil && !autoRetried && ctx.Err() == nil &&
			!errors.Is(err, errAgentSkipped) && !errors.Is(err, errAgentRetry) &&
			isTransientSeatFailure(err, result.Duration) &&
			m.allowSeatAutoRetry(session.ID, status.ID) {
			autoRetried = true
			m.recordAutoRetry(session, status, phase, round, err)
			continue
		}
		return result, err
	}
}

// maxSeatAutoRetries 是每席每场的自动重试上限：坏席（每轮必崩）最多多烧三次，
// 之后失败照常落账、下一轮仍按 roundOrder 重入。
const maxSeatAutoRetries = 3

// transientRetryWindow 是「快速失败」的时长上限：超过它的失败多半已烧满看门狗
// 或调用上限，同条件重跑大概率再撞同一面墙，交给下一轮重入。
const transientRetryWindow = 90 * time.Second

func isEmptyResultErr(err error) bool {
	if err == nil {
		return false
	}
	return strings.Contains(err.Error(), "返回空结果")
}

// isTransientSeatFailure 判定一次席位失败是否值得同轮立刻再试。黑名单先行——
// 永久性失败（凭据/用法/运行方式声明）与已烧满预算的失败（超时/看门狗/工具
// 预算）一律不试；余下的快速失败（进程崩溃、传输断链、空结果）才试。
func isTransientSeatFailure(err error, duration time.Duration) bool {
	if err == nil {
		return false
	}
	msg := err.Error()
	for _, permanent := range []string{
		"agent skipped", "agent retry requested",
		"context canceled", "context deadline exceeded", "调用超时",
		"MISSING_CREDENTIAL", "凭据",
		"unexpected argument", "Usage:", "没有声明运行方式", "未找到",
		"工具调用超出议事预算", "没有任何进展", "开局", "已终止本轮",
	} {
		if strings.Contains(msg, permanent) {
			return false
		}
	}
	if isEmptyResultErr(err) {
		return true
	}
	return duration <= transientRetryWindow
}

// allowSeatAutoRetry 记账并判定该席本场是否还有自动重试额度。
func (m *Manager) allowSeatAutoRetry(sessionID, agentID string) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.seatAutoRetries == nil {
		m.seatAutoRetries = map[string]int{}
	}
	key := sessionID + "\x00" + agentID
	if m.seatAutoRetries[key] >= maxSeatAutoRetries {
		return false
	}
	m.seatAutoRetries[key]++
	return true
}

// recordAutoRetry 自动重试留痕：复用 EventAgentRetry（前端 closedStreams 台账
// 已按 retry 解封直播流，兼容现成），用户在流里看得见「自动重试」，不静默换跑。
func (m *Manager) recordAutoRetry(session *Session, status AgentStatus, phase string, round int, cause error) {
	m.mu.Lock()
	event := m.appendEventLocked(session, Event{
		Phase:   phase,
		Round:   round,
		AgentID: status.ID,
		Kind:    EventAgentRetry,
		Text:    fmt.Sprintf("%s 瞬时失败，自动重试一次（%v）", status.Name, cause),
		At:      time.Now().UnixMilli(),
	})
	saveErr := m.store.save(session)
	m.mu.Unlock()
	m.emitSafe(event)
	if saveErr != nil {
		slog.Warn("自动重试事件落盘失败", "session", session.ID, "error", saveErr)
	}
}

func (m *Manager) runOne(ctx context.Context, session *Session, status AgentStatus, prompt, phase string, round int) (seatResult, error) {
	adapter := m.adapter(status.ID)
	if adapter.id == "" {
		return seatResult{}, fmt.Errorf("未找到 Agent Adapter %s", status.ID)
	}
	images := attachmentPaths(session.Request.Attachments)
	if adapter.invoke != nil {
		callCtx, call := m.beginAgentCall(ctx, session, status, phase, round, prompt)
		defer m.endAgentCall(session.ID, call)
		// M1 输入侧对账锚：哈希与字数锚 clampPrompt 后真正发出的任务书，
		// 随 CallRef 流入贡献与定稿（retries 共用同一份任务书）——在
		// beginAgentCall 里随 CallRef 一次写定。
		text, duration, usage, err := m.runModelSeat(
			callCtx,
			session,
			status,
			call,
			adapter.invoke,
			adapter.stream,
			adapter.streamWithTools,
			adapter.streamWithToolsSession,
			prompt,
			images,
			phase,
			round,
		)
		return seatResult{Text: text, Duration: duration, CallRef: call.CallRef, Usage: usage}, err
	}
	m.mu.Lock()
	workDir := session.Request.Workspace
	if workDir == "" {
		workDir = m.workDir
	}
	m.mu.Unlock()
	if workDir == "" {
		workDir = m.root
	}
	// 2026-11-08 众神殿结论第三步（写面拆分）：workspace-write 型沙箱的可写
	// 范围跟着子进程 cwd 走，声明 seatWorkDir 的席位（codex）cwd 换成每场
	// 专属 seatwork 目录——共享工作区落出可写范围（越界写被沙箱拒绝），
	// 读取不限，归档路径照常可达。目录创建失败如实失败，不静默回落共享区。
	if adapter.seatWorkDir {
		dir, err := m.seatWorkDirFor(session, status.ID)
		if err != nil {
			return seatResult{}, fmt.Errorf("创建 %s 专属工作目录失败：%v", status.ID, err)
		}
		workDir = dir
	}
	callCtx, call := m.beginAgentCall(ctx, session, status, phase, round, prompt)
	defer m.endAgentCall(session.ID, call)
	// 引擎会话续接：只有声明了 buildResume 的席位（DSH）才带 --session-id。
	// 首次调用 resumeID 为空 = 新建会话，引擎返回的 sessionId 落回 Participant，
	// 下一轮同席续接——前缀缓存命中率由此从「只有固定 system 前缀」抬到
	// 「system+全部历史步」。
	resumeID := ""
	if adapter.buildResume != nil {
		resumeID = m.seatEngineSession(session, status.ID)
	}
	spec, err := adapter.commandSpec(prompt, workDir, images, resumeID)
	if err != nil {
		m.recordAgentError(session, status, phase, round, call, err)
		return seatResult{CallRef: call.CallRef}, err
	}
	runCtx, cancel := context.WithTimeout(callCtx, defaultAgentLimit)
	guard := newSeatGuard(cancel, seatToolBudget, seatStallLimit, seatFirstTextLimit)
	defer func() {
		guard.Close()
		cancel()
	}()
	// 事件行（thinking/status/usage）也喂看门狗：长推理不是卡死。
	spec.Activity = guard.NoteActivity
	start := time.Now()
	onDelta := func(chunk string) {
		if m.agentCallAborted(call) {
			return
		}
		guard.NoteText()
		m.recordAgentDelta(session, status, phase, round, call, chunk)
	}
	onTool := func(trace ToolTrace) {
		if m.agentCallAborted(call) {
			return
		}
		guard.NoteTool(trace.ID)
		m.recordToolTrace(session, status, phase, round, call, trace)
	}
	var raw string
	if runner, ok := m.runner.(toolStreamingCommandRunner); ok {
		raw, err = runner.RunStreamWithTools(runCtx, spec, onDelta, onTool)
	} else if runner, ok := m.runner.(streamingCommandRunner); ok {
		raw, err = runner.RunStream(runCtx, spec, onDelta)
	} else {
		raw, err = m.runner.Run(runCtx, spec)
	}
	duration := time.Since(start)
	// 护栏先于引擎失败判读：预算/活性失败也是通过 cancel 生效的，先看 ctx 会
	// 把它们误报成「用户取消」。护栏杀掉的是本次调用，引擎会话本身没坏，
	// 保留续接资格。
	if guardErr := guard.Err(); guardErr != nil {
		m.recordAgentError(session, status, phase, round, call, guardErr)
		return seatResult{Duration: duration, CallRef: call.CallRef}, guardErr
	}
	if m.agentCallSkipped(call) {
		return seatResult{Duration: duration, CallRef: call.CallRef}, errAgentSkipped
	}
	if m.agentCallRetry(call) {
		return seatResult{Duration: duration, CallRef: call.CallRef}, errAgentRetry
	}
	// 模型/会话账目先于成败判读：被看门狗杀掉的调用，流内 modelId 照样
	// 出现（2026-12-07 zcode 三连超时的场子，模型显示不该陪着一起哑）。
	usage := parseSeatRunStats(raw)
	if usage.ModelID != "" {
		m.setSeatModel(session, status.ID, usage.ModelID)
	}
	if err != nil {
		err = annotateSeatError(status.ID, err)
		// 引擎自己失败且一个字都没产出来：这个会话可能已经损坏/被占用，
		// 下一轮继续拿它续接会一轮接一轮地撞同一面墙，丢掉换新的。
		m.dropEngineSessionWithoutOutput(session, status.ID, resumeID, parseAgentOutput(raw))
		m.recordAgentError(session, status, phase, round, call, err)
		return seatResult{Duration: duration, CallRef: call.CallRef}, err
	}
	if usage.EngineSessionID != "" && adapter.buildResume != nil {
		m.setSeatEngineSession(session, status.ID, usage.EngineSessionID)
	}
	text := strings.TrimSpace(parseAgentOutput(raw))
	if m.agentCallSkipped(call) {
		return seatResult{Duration: duration, CallRef: call.CallRef}, errAgentSkipped
	}
	if m.agentCallRetry(call) {
		return seatResult{Duration: duration, CallRef: call.CallRef}, errAgentRetry
	}
	if text == "" {
		err = errors.New("Agent 返回空结果")
		m.recordAgentError(session, status, phase, round, call, err)
		return seatResult{Duration: duration, CallRef: call.CallRef}, err
	}
	text = trimRunes(text, maxAgentOutput)
	m.recordAgentOutput(session, status, phase, round, call, text, duration)
	result := seatResult{Text: text, Duration: duration, CallRef: call.CallRef}
	if usage.EngineSessionID != "" || usage.Steps > 0 {
		result.Usage = &usage
	}
	return result, nil
}

// seatEngineSession 读该席当前 attempt 续接的引擎会话 ID（空 = 还没建过）。
func (m *Manager) seatEngineSession(session *Session, agentID string) string {
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := range session.Participants {
		if session.Participants[i].AgentID == agentID {
			return strings.TrimSpace(session.Participants[i].EngineSessionID)
		}
	}
	return ""
}

// parentEngineSessionFor 按席位 ID 查父会话登记的引擎侧会话 ID（续议承接，
// 2026-11-16）。只认真实登记过的值：父场没上报（模型席/引擎不报）或续议
// 换了席位，返回空＝照旧新建会话，不虚构承接。
func parentEngineSessionFor(parent *Session, agentID string) string {
	if parent == nil {
		return ""
	}
	for i := range parent.Participants {
		if parent.Participants[i].AgentID == agentID {
			return strings.TrimSpace(parent.Participants[i].EngineSessionID)
		}
	}
	return ""
}

func (m *Manager) setSeatEngineSession(session *Session, agentID, engineSessionID string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := range session.Participants {
		if session.Participants[i].AgentID == agentID {
			session.Participants[i].EngineSessionID = strings.TrimSpace(engineSessionID)
			return
		}
	}
}

// setSeatModel 回填该席实际使用的大模型名（席位卡显示，2026-12-07 用户令）。
// CLI 席由流内 modelId 驱动、模型席由宿主盖章，每次调用后见覆盖前见——
// 模型随引擎配置可变，最后跑的模型才是卡片该说的。
func (m *Manager) setSeatModel(session *Session, agentID, model string) {
	model = strings.TrimSpace(model)
	if model == "" {
		return
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := range session.Participants {
		if session.Participants[i].AgentID == agentID {
			session.Participants[i].Model = model
			return
		}
	}
}

func (m *Manager) clearSeatEngineSession(session *Session, agentID string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := range session.Participants {
		if session.Participants[i].AgentID == agentID {
			session.Participants[i].EngineSessionID = ""
			return
		}
	}
}

// dropEngineSessionWithoutOutput 处理「引擎报错且零正文」：会话可能已损坏或
// 被别处占用，继续拿它续接会让每一轮都撞同一面墙。丢掉 ID，下一轮新建会话
// （代价是一次冷启动），而不是让整场议事卡在同一个坏会话上。护栏杀掉的调用
// 不走这里——那类会话本身仍然可用。
func (m *Manager) dropEngineSessionWithoutOutput(session *Session, agentID, resumeID, text string) {
	if strings.TrimSpace(resumeID) == "" {
		return
	}
	if strings.TrimSpace(text) != "" {
		return
	}
	m.clearSeatEngineSession(session, agentID)
}

// runModelSeat 模型席位执行：无 cwd、无 CLI 包装；提示词即全部输入，输出是
// 模型纯文本（不经 parseAgentOutput 的 CLI JSONL 清洗——它可能把合法 JSON
// 讨论小结误当噪音剥离）。
func (m *Manager) runModelSeat(
	ctx context.Context,
	session *Session,
	status AgentStatus,
	call *activeAgentCall,
	invoke func(context.Context, string) (string, error),
	stream func(context.Context, string, func(string)) (string, *SeatUsage, error),
	streamWithTools func(
		context.Context,
		string,
		string,
		[]string,
		func(string),
		func(ToolTrace),
	) (string, *SeatUsage, error),
	streamWithToolsSession func(
		context.Context,
		[]SeatMessage,
		string,
		string,
		[]string,
		func(string),
		func(ToolTrace),
	) (string, *SeatUsage, error),
	prompt string,
	images []string,
	phase string,
	round int,
) (string, time.Duration, *SeatUsage, error) {
	runCtx, cancel := context.WithTimeout(ctx, defaultAgentLimit)
	defer cancel()
	start := time.Now()
	var text string
	var usage *SeatUsage
	var err error
	onDelta := func(chunk string) {
		if m.agentCallAborted(call) {
			return
		}
		m.recordAgentDelta(session, status, phase, round, call, chunk)
	}
	onTool := func(trace ToolTrace) {
		if m.agentCallAborted(call) {
			return
		}
		m.recordToolTrace(session, status, phase, round, call, trace)
	}
	if streamWithToolsSession != nil {
		// A5③ 会话历史形态：往轮全文经 GrokHistoryBackend Seed 进引擎侧
		// 会话，席位获得全保真跨轮记忆；提示词已切换为 seeded 形态（往轮
		// 梯度省掉）。重建失败（历史为空）自动退回单发提示词路径。
		history := buildSeatHistory(session, status.ID, buildBrief(session.Request, m.transcriptFor(session)), round)
		readPaths := m.seatReadPaths(session, images)
		text, usage, err = streamWithToolsSession(
			runCtx,
			history,
			clampPrompt(prompt),
			session.Request.Workspace,
			readPaths,
			onDelta,
			onTool,
		)
	} else if streamWithTools != nil {
		// 归档发言全文路径注入 readPaths 白名单：提示词只带索引行与预览，
		// grok 席需要引用往轮论证细节时按路径自读（2026-11-03 论证文件化）。
		readPaths := m.seatReadPaths(session, images)
		text, usage, err = streamWithTools(
			runCtx,
			clampPrompt(prompt),
			session.Request.Workspace,
			readPaths,
			onDelta,
			onTool,
		)
	} else if stream != nil {
		text, usage, err = stream(runCtx, clampPrompt(prompt), onDelta)
	} else {
		text, err = invoke(runCtx, clampPrompt(prompt))
	}
	duration := time.Since(start)
	// 模型席的模型名由后端在 Usage 里盖章（streamGrokAgent），失败调用也回填。
	if usage != nil && usage.ModelID != "" {
		m.setSeatModel(session, status.ID, usage.ModelID)
	}
	if m.agentCallSkipped(call) {
		return "", duration, nil, errAgentSkipped
	}
	if m.agentCallRetry(call) {
		return "", duration, nil, errAgentRetry
	}
	if err != nil {
		m.recordAgentError(session, status, phase, round, call, err)
		return "", duration, nil, err
	}
	text = strings.TrimSpace(text)
	if m.agentCallSkipped(call) {
		return "", duration, nil, errAgentSkipped
	}
	if m.agentCallRetry(call) {
		return "", duration, nil, errAgentRetry
	}
	if text == "" {
		err = errors.New("模型返回空结果")
		m.recordAgentError(session, status, phase, round, call, err)
		return "", duration, nil, err
	}
	text = trimRunes(text, maxAgentOutput)
	m.recordAgentOutput(session, status, phase, round, call, text, duration)
	return text, duration, usage, nil
}

func (m *Manager) adapter(id string) agentAdapter {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.adapters[id]
}

// seatWorkDirFor 是 workspace-write 型席位（codex）的每场专属 cwd：写面被
// 沙箱限定在这里（再叠 tmp），共享工作区只读。按席位分目录，跨席互不可写。
func (m *Manager) seatWorkDirFor(session *Session, agentID string) (string, error) {
	dir := filepath.Join(m.root, "sessions", session.ID, "seatwork", agentID)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	return dir, nil
}

// seatReadPaths 归档发言全文路径白名单：grok 席需要引用往轮论证细节时按路径
// 自读（2026-11-03 论证文件化）；会话历史形态下往轮已逐字在场，路径仅作补充。
// 续议（ParentSessionID 非空）时父场贡献全文一并归档进本场 transcript——
// 立场卡只有 700 字符节选，指针「全文见父会话贡献 ID」要能落地：grok 等带
// 文件读取的席位可回读父场论证全文；CLI 席引擎续接降级新建时同款兜底。
func (m *Manager) seatReadPaths(session *Session, images []string) []string {
	readPaths := make([]string, 0, len(images)+len(session.Contributions))
	readPaths = append(readPaths, images...)
	if t := m.transcriptFor(session); t != nil {
		readPaths = append(readPaths, t.archiveContributions(session.Contributions)...)
		if parent := m.seatParentContributions(session); parent != nil {
			readPaths = append(readPaths, t.archiveContributions(parent)...)
		}
	}
	return readPaths
}

// seatParentContributions 取父场可归档贡献（续议承接，2026-11-16）。父会话
// 不可读时返回 nil——立场卡节选仍是基线，全文回读只是增强，不阻塞议事、
// 不告警刷屏。汇总贡献不入白名单（与 parentStanceEvidence 同口径）。
func (m *Manager) seatParentContributions(session *Session) []Contribution {
	parentID := strings.TrimSpace(session.Request.ParentSessionID)
	if parentID == "" {
		return nil
	}
	parent, err := m.store.get(parentID)
	if err != nil {
		return nil
	}
	out := make([]Contribution, 0, len(parent.Contributions))
	for _, c := range parent.Contributions {
		if c.Phase == PhaseSynthesis || strings.TrimSpace(c.Content) == "" {
			continue
		}
		out = append(out, c)
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

// seatHistorySeeded 报告该席位是否走 A5③ 会话历史形态：适配器接线了
// GrokHistoryBackend 即成立（第 1 轮历史为空，提示词天然不受影响）。
func (m *Manager) seatHistorySeeded(agentID string) bool {
	return m.adapter(agentID).streamWithToolsSession != nil
}

// seatSynthesisMode 汇总调用的历史形态：Seed 引擎（会话里已有全量）省记录；
// 模型席位（无引擎侧会话）全量窗口内联；CLI 席保持梯度（其引擎会话只见过
// 梯度视图，全量记录必须在提示词在场）。
func (m *Manager) seatSynthesisMode(agentID string) seatHistoryMode {
	switch {
	case m.seatHistorySeeded(agentID):
		return historySeeded
	case m.adapter(agentID).invoke != nil:
		return historyFullWindow
	default:
		return historyGradient
	}
}

// seatDeltaCapable 报告该席位本轮能否走 A5① 增量投递：引擎支持续接
// （buildResume）且引擎侧会话活跃（EngineSessionID 非空——历史真的在引擎
// 侧，梯度才可省）。会话丢失/首次调用时为 false，自动退回梯度形态。
func (m *Manager) seatDeltaCapable(session *Session, agentID string) bool {
	a := m.adapter(agentID)
	if a.buildResume == nil || a.invoke != nil {
		return false
	}
	return strings.TrimSpace(m.seatEngineSession(session, agentID)) != ""
}

// transcriptFor 返回本会话的归档句柄；构建失败（仅非法 ID，实际不可达）返回
// nil，提示词构建降级为内联节选，绝不因分发辅助故障挡议事。
func (m *Manager) transcriptFor(session *Session) *transcript {
	t, err := newTranscript(m.root, session.ID)
	if err != nil {
		return nil
	}
	return &t
}

func (m *Manager) updateRoundPhase(session *Session, phase string, round int, text string) {
	m.mu.Lock()
	session.Phase = phase
	session.CurrentRound = round
	session.UpdatedAt = time.Now().UnixMilli()
	event := Event{Phase: phase, Kind: EventPhase, Text: text, At: time.Now().UnixMilli()}
	event = m.appendEventLocked(session, event)
	_ = m.persistLocked(session)
	m.mu.Unlock()
	m.emitSafe(event)
}

// recordIssueLedger 维护分歧台账（2026-11-03 V2 P1/R2）：剩余分歧仍是兜底入口，
// 定向质疑可以直接开条，接受/部分接受/拒绝/修正可以更新同一条目。
// 响应本身不替提出者撤回；只有提出者后续明确无残留地声明一致时，现有闭合门
// 才改状态。调用方须持锁外（本函数自锁），返回供事件层落痕的格式告警。
func (m *Manager) recordIssueLedger(
	session *Session,
	contribution Contribution,
	rawAction string,
) []string {
	m.mu.Lock()
	defer m.mu.Unlock()
	now := time.Now().UnixMilli()
	warnings := make([]string, 0, 3)
	warnf := func(format string, args ...any) {
		warnings = append(warnings, fmt.Sprintf(format, args...))
	}
	if strings.TrimSpace(rawAction) != "" && contribution.DiscussionAct == "" {
		warnf("%s 第 %d 轮声明的动作「%s」无法识别，已按普通陈词保存",
			contribution.AgentName, contribution.Round, trimRunes(strings.TrimSpace(rawAction), 80))
	}
	resolutionEvidence := evidenceHandleSummary(
		issueAuditText(contribution),
		firstNonEmpty(contribution.EvidenceHandle, contribution.ResidualEvidence),
		session.Contributions,
	)
	counterpoints := issueCounterpoints(contribution, session.Contributions)

	// 旧条目先按提出者自身信号闭合；随后才处理本轮动作，避免同一轮新开的
	// 质疑被本轮“一致”信号当场误关。
	for i := range session.Issues {
		issue := &session.Issues[i]
		if issue.AgentID != contribution.AgentID || issue.Status != "open" {
			continue
		}
		if contribution.Consensus == "yes" && !residualBlocksConsensus(contribution.Residual) {
			applyIssueAttribution(issue, contribution, counterpoints)
			issue.Status = "resolved"
			issue.ResolvedAt = now
			issue.ResolvedIn = contribution.Round
			issue.Blocking = false
			issue.Disposition = fmt.Sprintf("第 %d 轮撤回", contribution.Round)
			issue.ResolutionEvidence = resolutionEvidence
		}
	}

	switch contribution.DiscussionAct {
	case DiscussionActChallenge:
		if warning := recordChallengeIssueLocked(session, contribution, counterpoints); warning != "" {
			warnf("%s", warning)
		}
	case DiscussionActRespond:
		if warning := recordIssueResponseLocked(session, contribution, now); warning != "" {
			warnf("%s", warning)
		}
	case DiscussionActRevise:
		if warning := recordIssueRevisionLocked(session, contribution); warning != "" {
			warnf("%s", warning)
		}
	default:
		if discussionActNeedsTarget(contribution.DiscussionAct) &&
			strings.TrimSpace(contribution.TargetContributionID) == "" &&
			strings.TrimSpace(contribution.TargetIssueID) == "" {
			warnf("%s 第 %d 轮的「%s」动作缺少目标贡献或目标分歧，未建立关系",
				contribution.AgentName, contribution.Round, contribution.DiscussionAct)
		}
	}

	if residualBlocksConsensus(contribution.Residual) {
		// 同席同一保留连续多轮只记一条（重复保留=同一分歧仍在，非新分歧）；
		// 措辞变化则视为分歧演化开新条——旧措辞条未被明确撤回，结案自然转 dissent。
		summary := trimRunes(contribution.Residual, 200)
		evidence := evidenceHandleSummary(
			issueAuditText(contribution),
			firstNonEmpty(contribution.EvidenceHandle, contribution.ResidualEvidence),
			session.Contributions,
		)
		for i := range session.Issues {
			issue := &session.Issues[i]
			sameChallenge := issue.AgentID == contribution.AgentID &&
				issue.Status == "open" &&
				issue.Round == contribution.Round &&
				issue.TargetContributionID != "" &&
				issue.TargetContributionID == contribution.TargetContributionID
			if issue.AgentID == contribution.AgentID &&
				issue.Status == "open" &&
				(issue.Summary == summary || sameChallenge) {
				applyIssueAttribution(issue, contribution, counterpoints)
				issue.LastSeenIn = contribution.Round
				issue.Blocking = true
				if issue.Disposition == "" {
					issue.Disposition = "等待提出者回应"
				}
				if issue.Evidence == "" {
					issue.Evidence = evidence
				}
				if issue.FlipCondition == "" {
					issue.FlipCondition = trimRunes(contribution.ResidualFlipCondition, 600)
				}
				if issue.Verification == "" {
					issue.Verification = trimRunes(contribution.ResidualVerification, 600)
				}
				return warnings
			}
		}
		issue := Issue{
			ID:            fmt.Sprintf("%s-issue-%d", session.ID, len(session.Issues)+1),
			Round:         contribution.Round,
			AgentID:       contribution.AgentID,
			AgentName:     contribution.AgentName,
			Summary:       summary,
			Origin:        "residual",
			Evidence:      evidence,
			FlipCondition: trimRunes(contribution.ResidualFlipCondition, 600),
			Verification:  trimRunes(contribution.ResidualVerification, 600),
			Blocking:      true,
			Disposition:   "等待提出者回应",
			LastSeenIn:    contribution.Round,
			Status:        "open",
		}
		applyIssueAttribution(&issue, contribution, counterpoints)
		session.Issues = append(session.Issues, issue)
	}
	return warnings
}

func recordChallengeIssueLocked(
	session *Session,
	contribution Contribution,
	counterpoints []Contribution,
) string {
	targetID := strings.TrimSpace(contribution.TargetContributionID)
	if targetID == "" {
		return fmt.Sprintf("%s 第 %d 轮提出质疑，但未给出目标贡献 ID，质疑未进入关系图",
			contribution.AgentName, contribution.Round)
	}
	target, ok := contributionByID(session.Contributions, targetID)
	if !ok {
		return fmt.Sprintf("%s 第 %d 轮质疑的目标贡献 %s 不存在，原文已保留但未开条",
			contribution.AgentName, contribution.Round, targetID)
	}
	if target.AgentID == contribution.AgentID {
		return fmt.Sprintf("%s 第 %d 轮质疑了自己的贡献 %s，未建立分歧关系",
			contribution.AgentName, contribution.Round, trimRunes(targetID, 80))
	}
	summary := trimRunes(strings.TrimSpace(contribution.ChallengedClaim), 200)
	if summary == "" {
		summary = "质疑 " + target.AgentName + " 的主张：" + trimRunes(firstParagraph(target.Content), 120)
	}
	evidence := evidenceHandleSummary(
		issueAuditText(contribution),
		firstNonEmpty(contribution.EvidenceHandle, contribution.ResidualEvidence),
		session.Contributions,
	)
	for i := range session.Issues {
		issue := &session.Issues[i]
		if issue.AgentID != contribution.AgentID ||
			issue.Status != "open" ||
			issue.TargetContributionID != targetID ||
			normalizeIssueSummary(issue.Summary) != normalizeIssueSummary(summary) {
			continue
		}
		issue.LastSeenIn = contribution.Round
		issue.Blocking = true
		issue.ChallengedClaim = summary
		if issue.Evidence == "" {
			issue.Evidence = evidence
		}
		if issue.FlipCondition == "" {
			issue.FlipCondition = trimRunes(contribution.ResidualFlipCondition, 600)
		}
		if issue.Verification == "" {
			issue.Verification = trimRunes(contribution.ResidualVerification, 600)
		}
		applyIssueAttribution(issue, contribution, counterpoints)
		return ""
	}
	issue := Issue{
		ID:                   fmt.Sprintf("%s-issue-%d", session.ID, len(session.Issues)+1),
		Round:                contribution.Round,
		AgentID:              contribution.AgentID,
		AgentName:            contribution.AgentName,
		Summary:              summary,
		Origin:               "challenge",
		TargetContributionID: targetID,
		ChallengedClaim:      summary,
		Evidence:             evidence,
		FlipCondition:        trimRunes(contribution.ResidualFlipCondition, 600),
		Verification:         trimRunes(contribution.ResidualVerification, 600),
		Blocking:             true,
		Disposition:          "等待被质疑方回应",
		LastSeenIn:           contribution.Round,
		Status:               "open",
	}
	applyIssueAttribution(&issue, contribution, counterpoints)
	session.Issues = append(session.Issues, issue)
	return ""
}

func recordIssueResponseLocked(session *Session, contribution Contribution, now int64) string {
	issue, warning := matchIssueForResponseLocked(session, contribution)
	if warning != "" {
		return warning
	}
	verdict := contribution.ResponseVerdict
	if verdict == "" {
		return fmt.Sprintf("%s 第 %d 轮的回应缺少「回应结论：接受/部分接受/拒绝」，未更新台账",
			contribution.AgentName, contribution.Round)
	}
	applyIssueResponseLocked(issue, contribution, verdict)
	if issue.Origin == "user" && issue.Status == "resolved" {
		issue.Disposition = fmt.Sprintf("已闭合；第 %d 轮追加回应：%s",
			contribution.Round, responseVerdictLabel(verdict))
		return ""
	}
	if issue.Origin == "user" && verdict == ResponseAccept {
		if issue.Status != "resolved" {
			issue.Status = "resolved"
			issue.Blocking = false
			issue.ResolvedAt = now
			issue.ResolvedIn = contribution.Round
			issue.Disposition = fmt.Sprintf("第 %d 轮已由 %s 接受并纳入判断", contribution.Round, contribution.AgentName)
		}
		issue.ResolutionEvidence = firstNonEmpty(issue.ResponseEvidence, contribution.ID)
		return ""
	}
	switch verdict {
	case ResponseAccept:
		issue.Disposition = fmt.Sprintf("第 %d 轮收到接受回应；等待提出者复核后撤回", contribution.Round)
	case ResponsePartiallyAccept:
		issue.Disposition = fmt.Sprintf("第 %d 轮部分接受；适用条件与核验仍待闭合", contribution.Round)
	case ResponseReject:
		issue.Disposition = fmt.Sprintf("第 %d 轮拒绝质疑；异议继续保留", contribution.Round)
	}
	return ""
}

func recordIssueRevisionLocked(session *Session, contribution Contribution) string {
	issue, warning := matchIssueForResponseLocked(session, contribution)
	if warning != "" {
		return warning
	}
	evidence := evidenceHandleSummary(
		issueAuditText(contribution),
		firstNonEmpty(contribution.EvidenceHandle, contribution.ResidualEvidence),
		session.Contributions,
	)
	issue.ResponseAgentIDs = appendUniqueStrings(issue.ResponseAgentIDs, contribution.AgentID)
	issue.ResponseAgentNames = appendUniqueStrings(issue.ResponseAgentNames, contribution.AgentName)
	issue.ResponseContributionIDs = appendUniqueStrings(issue.ResponseContributionIDs, contribution.ID)
	if evidence != "" {
		issue.ResponseEvidence = evidence
	}
	issue.Disposition = fmt.Sprintf("第 %d 轮已提出修正；等待提出者复核", contribution.Round)
	issue.ResponseEvidence = trimRunes(issue.ResponseEvidence, 1200)
	return ""
}

func matchIssueForResponseLocked(session *Session, contribution Contribution) (*Issue, string) {
	if targetID := strings.TrimSpace(contribution.TargetIssueID); targetID != "" {
		for i := range session.Issues {
			if session.Issues[i].ID == targetID {
				if session.Issues[i].Status == "open" || session.Issues[i].Origin == "user" {
					return &session.Issues[i], ""
				}
				return nil, fmt.Sprintf("%s 第 %d 轮的目标分歧 %s 已闭合，不重开条目",
					contribution.AgentName, contribution.Round, targetID)
			}
		}
		return nil, fmt.Sprintf("%s 第 %d 轮回应的目标分歧 %s 不存在，未更新台账",
			contribution.AgentName, contribution.Round, targetID)
	}
	targetContributionID := strings.TrimSpace(contribution.TargetContributionID)
	if targetContributionID == "" {
		return nil, fmt.Sprintf("%s 第 %d 轮的回应缺少目标分歧或目标贡献，未更新台账",
			contribution.AgentName, contribution.Round)
	}
	matches := make([]*Issue, 0, 2)
	for i := range session.Issues {
		issue := &session.Issues[i]
		if (issue.Status != "open" && issue.Origin != "user") ||
			issue.TargetContributionID != targetContributionID {
			continue
		}
		matches = append(matches, issue)
	}
	switch len(matches) {
	case 0:
		return nil, fmt.Sprintf("%s 第 %d 轮回应未命中目标贡献 %s 的未闭合分歧",
			contribution.AgentName, contribution.Round, trimRunes(targetContributionID, 80))
	case 1:
		return matches[0], ""
	default:
		return nil, fmt.Sprintf("%s 第 %d 轮回应命中 %d 条分歧，必须用「目标分歧」指定条目",
			contribution.AgentName, contribution.Round, len(matches))
	}
}

func applyIssueResponseLocked(issue *Issue, contribution Contribution, verdict string) {
	evidence := evidenceHandleSummary(
		issueAuditText(contribution),
		firstNonEmpty(contribution.EvidenceHandle, contribution.ResidualEvidence),
		nil,
	)
	issue.ResponseVerdict = verdict
	issue.ResponseAgentIDs = appendUniqueStrings(issue.ResponseAgentIDs, contribution.AgentID)
	issue.ResponseAgentNames = appendUniqueStrings(issue.ResponseAgentNames, contribution.AgentName)
	issue.ResponseContributionIDs = appendUniqueStrings(issue.ResponseContributionIDs, contribution.ID)
	if evidence != "" {
		issue.ResponseEvidence = evidence
	}
	if issue.Status == "open" {
		issue.Blocking = true
	}
}

func contributionByID(history []Contribution, id string) (Contribution, bool) {
	for _, contribution := range history {
		if contribution.ID == id {
			return contribution, true
		}
	}
	return Contribution{}, false
}

func normalizeIssueSummary(value string) string {
	return strings.ToLower(strings.Join(strings.Fields(value), " "))
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}

func issueAuditText(contribution Contribution) string {
	return strings.Join([]string{
		contribution.Content,
		contribution.Residual,
		contribution.TargetContributionID,
		contribution.ChallengedClaim,
		contribution.EvidenceHandle,
		contribution.ResidualAgainst,
		contribution.ResidualEvidence,
	}, "\n")
}

// issueCounterpoints resolves only explicit contribution IDs. The ledger must
// never guess that every other seat belongs to the opposing side.
func issueCounterpoints(contribution Contribution, history []Contribution) []Contribution {
	text := issueAuditText(contribution)
	out := make([]Contribution, 0, 3)
	seen := map[string]bool{}
	for _, item := range history {
		if item.AgentID == contribution.AgentID || item.AgentID == "user" {
			continue
		}
		if strings.Contains(text, item.ID) && !seen[item.ID] {
			seen[item.ID] = true
			out = append(out, item)
		}
	}
	return out
}

func applyIssueAttribution(issue *Issue, contribution Contribution, counterpoints []Contribution) {
	issue.DissentAgentIDs = appendUniqueStrings(issue.DissentAgentIDs, contribution.AgentID)
	issue.DissentAgentNames = appendUniqueStrings(issue.DissentAgentNames, contribution.AgentName)
	for _, item := range counterpoints {
		issue.ClaimAgentIDs = appendUniqueStrings(issue.ClaimAgentIDs, item.AgentID)
		issue.ClaimAgentNames = appendUniqueStrings(issue.ClaimAgentNames, item.AgentName)
		issue.CounterpointIDs = appendUniqueStrings(issue.CounterpointIDs, item.ID)
	}
}

func appendUniqueStrings(values []string, additions ...string) []string {
	seen := make(map[string]bool, len(values)+len(additions))
	for _, value := range values {
		seen[value] = true
	}
	for _, value := range additions {
		if value == "" || seen[value] {
			continue
		}
		seen[value] = true
		values = append(values, value)
	}
	return values
}

// sessionIssuesSnapshot 纯读快照（供汇总席注入，不带锁进模型调用）。
func sessionIssuesSnapshot(session *Session) []Issue {
	out := make([]Issue, 0, len(session.Issues))
	out = append(out, session.Issues...)
	return out
}

// openIssuesLocked 返回台账中未闭合条目（供 prompt 注入与导出）。
func openIssuesLocked(session *Session) []Issue {
	out := make([]Issue, 0)
	for _, issue := range session.Issues {
		if issue.Status == "open" {
			out = append(out, issue)
		}
	}
	return out
}

func (m *Manager) appendContribution(session *Session, contribution Contribution) {
	m.mu.Lock()
	session.Contributions = append(session.Contributions, contribution)
	session.UpdatedAt = time.Now().UnixMilli()
	_ = m.persistLocked(session)
	m.mu.Unlock()
}

func (m *Manager) recordAgentStarted(
	session *Session,
	status AgentStatus,
	phase string,
	round int,
	call *activeAgentCall,
) {
	text := fmt.Sprintf("%s 开始%s", status.Name, phaseLabel(phase))
	if round > 0 {
		text = fmt.Sprintf("%s 开始第 %d 轮发言", status.Name, round)
	}
	m.mu.Lock()
	now := time.Now().UnixMilli()
	session.UpdatedAt = now
	prevStatus := ""
	for i := range session.Participants {
		if session.Participants[i].AgentID == status.ID {
			prevStatus = session.Participants[i].Status
			break
		}
	}
	if prevStatus == SeatFinished || prevStatus == SeatFailed || prevStatus == SeatSkipped {
		// 轮边界具名控制动作（2026-11-03 V2 P0）：上一轮终态 → 本轮 running 是
		// 新 attempt 的调度事实。转移表拒这笔跨 attempt 写入是对的（单次 attempt
		// 纪律），此前只记 warning 导致席位状态整场冻结在 finished（12 轮场 58 条
		// 拒绝实证）——Participant.Status 从此表达「当前 attempt」而非「曾成功过」。
		m.startSeatRoundLocked(session, status.ID, text, call.CallRef)
	} else if err := m.observeSeatLocked(session, status.ID, seatObservation{
		Origin:   OriginLauncher,
		Status:   SeatRunning,
		Evidence: text,
		CallRef:  call.CallRef,
		At:       now,
	}); err != nil {
		// 状态没更新就照实记一笔：宁可让用户看到"这条状态没写进去"，
		// 也不要在界面上假装它开始了（M3）。
		session.Warnings = append(session.Warnings, fmt.Sprintf("%s 状态未能更新：%s", status.Name, err.Error()))
	}
	for i := range session.Participants {
		if session.Participants[i].AgentID == status.ID {
			session.Participants[i].StartedAt = now
			session.Participants[i].FinishedAt = 0
			session.Participants[i].Error = ""
		}
	}
	event := Event{
		CallRef: call.CallRef,
		Phase:   phase, Round: round, AgentID: status.ID,
		Kind: EventAgentStart, Text: text, At: time.Now().UnixMilli(),
	}
	event = m.appendEventLocked(session, event)
	if m.agentCalls[session.ID] == nil {
		m.agentCalls[session.ID] = map[string]*activeAgentCall{}
	}
	m.agentCalls[session.ID][status.ID] = call
	_ = m.persistLocked(session)
	m.mu.Unlock()
	m.emitSafe(event)
}

func (m *Manager) recordAgentDelta(
	session *Session,
	status AgentStatus,
	phase string,
	round int,
	call *activeAgentCall,
	text string,
) {
	if text == "" {
		return
	}
	now := time.Now().UnixMilli()
	// 增量是"这个席位还在动"的新鲜证据（M10）：只刷新观测时间，不改状态、
	// 不落盘——每来一段增量就写一次 session.json 会把磁盘写穿。
	m.mu.Lock()
	_ = m.observeSeatLocked(session, status.ID, seatObservation{
		Origin:  OriginEvent,
		Status:  SeatRunning,
		CallRef: call.CallRef,
		At:      now,
	})
	m.mu.Unlock()
	m.emitSafe(Event{
		CallRef:   call.CallRef,
		Seq:       -atomic.AddInt64(&m.deltaSeq, 1),
		SessionID: session.ID,
		Phase:     phase,
		Round:     round,
		AgentID:   status.ID,
		Kind:      EventAgentDelta,
		Text:      text,
		At:        now,
	})
}

func (m *Manager) recordToolTrace(
	session *Session,
	status AgentStatus,
	phase string,
	round int,
	call *activeAgentCall,
	trace ToolTrace,
) {
	eventKind := EventToolResult
	if trace.Status == "started" {
		eventKind = EventToolStart
	}
	name := strings.TrimSpace(trace.Name)
	if name == "" {
		name = "工具"
	}
	toolID := strings.TrimSpace(trace.ID)
	if toolID == "" {
		toolID = fmt.Sprintf("%s-%s-%d", status.ID, name, time.Now().UnixNano())
	}
	text := fmt.Sprintf("%s 正在使用 %s", status.Name, name)
	if trace.Status == "completed" {
		text = fmt.Sprintf("%s 已完成 %s", status.Name, name)
	} else if trace.Status == "failed" {
		text = fmt.Sprintf("%s 的 %s 执行失败", status.Name, name)
	}
	m.mu.Lock()
	now := time.Now().UnixMilli()
	session.UpdatedAt = now
	event := Event{
		CallRef:    call.CallRef,
		Phase:      phase,
		Round:      round,
		AgentID:    status.ID,
		Kind:       eventKind,
		Text:       text,
		ToolID:     toolID,
		ToolName:   name,
		ToolStatus: trace.Status,
		ToolInput:  trace.Input,
		ToolOutput: trace.Output,
		Error:      trace.Error,
		At:         now,
	}
	event = m.appendEventLocked(session, event)
	m.saveThrottledLocked(session)
	m.mu.Unlock()
	m.emitSafe(event)
}

// saveThrottledLocked 是工具事件专用落盘：同一会话每 toolSaveInterval 最多
// 写一次。调用方必须已持有 m.mu（与既有 store.save 的持锁约定一致）。
// 不能把整份 JSON 写穿磁盘——工具心跳只用于重启后回放，丢最后 1 秒可接受；
// 席位输出/失败/完成仍走逐次 store.save。
func (m *Manager) saveThrottledLocked(session *Session) {
	const toolSaveInterval = int64(1000)
	if m.toolSaveAt == nil {
		m.toolSaveAt = map[string]int64{}
	}
	now := time.Now().UnixMilli()
	if last, ok := m.toolSaveAt[session.ID]; ok && now-last < toolSaveInterval {
		return
	}
	m.toolSaveAt[session.ID] = now
	_ = m.persistLocked(session)
}

func (m *Manager) recordAgentOutput(
	session *Session,
	status AgentStatus,
	phase string,
	round int,
	call *activeAgentCall,
	text string,
	duration time.Duration,
) {
	m.mu.Lock()
	now := time.Now().UnixMilli()
	session.UpdatedAt = now
	for i := range session.Participants {
		if session.Participants[i].AgentID == status.ID {
			if err := m.observeSeatLocked(session, status.ID, seatObservation{
				Origin:   OriginAdapter,
				Status:   SeatFinished,
				Evidence: fmt.Sprintf("调用返回，用时 %.1fs", duration.Seconds()),
				CallRef:  call.CallRef,
				At:       now,
			}); err != nil {
				session.Warnings = append(session.Warnings, fmt.Sprintf("%s 状态未能更新：%s", status.Name, err.Error()))
			}
			session.Participants[i].FinishedAt = now
			session.Participants[i].DurationMs += duration.Milliseconds()
			session.Participants[i].CallRef = call.CallRef
		}
	}
	event := Event{
		CallRef: call.CallRef,
		Phase:   phase, Round: round, AgentID: status.ID, Kind: EventAgentOutput,
		Text: text, At: now, DurationMs: duration.Milliseconds(),
	}
	event = m.appendEventLocked(session, event)
	_ = m.persistLocked(session)
	m.mu.Unlock()
	m.emitSafe(event)
}

func (m *Manager) recordAgentError(
	session *Session,
	status AgentStatus,
	phase string,
	round int,
	call *activeAgentCall,
	err error,
) {
	m.mu.Lock()
	now := time.Now().UnixMilli()
	session.UpdatedAt = now
	for i := range session.Participants {
		if session.Participants[i].AgentID == status.ID {
			if observeErr := m.observeSeatLocked(session, status.ID, seatObservation{
				Origin:   OriginProcess,
				Status:   SeatFailed,
				Evidence: shortEvidence(err.Error()),
				CallRef:  call.CallRef,
				At:       now,
			}); observeErr != nil {
				session.Warnings = append(session.Warnings, fmt.Sprintf("%s 状态未能更新：%s", status.Name, observeErr.Error()))
			}
			session.Participants[i].FinishedAt = now
			session.Participants[i].CallRef = call.CallRef
			session.Participants[i].Error = err.Error()
		}
	}
	event := Event{
		CallRef: call.CallRef,
		Phase:   phase, Round: round, AgentID: status.ID, Kind: EventAgentError,
		Text: status.Name + " 调用失败", Error: err.Error(), At: now,
	}
	event = m.appendEventLocked(session, event)
	_ = m.persistLocked(session)
	m.mu.Unlock()
	m.emitSafe(event)
}

func (m *Manager) finishCancelled(session *Session) {
	m.mu.Lock()
	session.Status = StatusCancelled
	session.Phase = PhaseCancelled
	session.Error = "用户终止了本次议事"
	session.UpdatedAt = time.Now().UnixMilli()
	// 取消是对整场议事下的命令：还在跑的席位必须一起收口，
	// 否则界面会一直显示"某个席位仍在发言"。
	for i := range session.Participants {
		p := &session.Participants[i]
		switch p.Status {
		case SeatRunning, SeatRetrying, SeatNeedsInput:
			_ = m.observeSeatLocked(session, p.AgentID, seatObservation{
				Origin:   OriginUser,
				Status:   SeatCancelled,
				Evidence: "用户终止了本次议事",
				At:       session.UpdatedAt,
			})
			p.FinishedAt = session.UpdatedAt
		}
	}
	event := Event{Phase: PhaseCancelled, Kind: EventComplete, Text: session.Error, At: session.UpdatedAt}
	event = m.appendEventLocked(session, event)
	// 2026-11-03 用户拍板：终止也生成草稿文档，已发表的论证不随终止丢弃；
	// 草稿身份由文档头的「未收口草稿」标注区分（export.go），删除会话才真正清除。
	if path, err := m.store.writeResult(session); err == nil {
		session.ResultPath = path
	} else {
		session.Warnings = append(session.Warnings, "终止草稿文档生成失败："+err.Error())
	}
	_ = m.persistLocked(session)
	m.mu.Unlock()
	m.emitSafe(event)
}

func (m *Manager) finishFailed(session *Session, reason string) {
	m.mu.Lock()
	session.Status = StatusFailed
	session.Phase = PhaseFailed
	session.Error = reason
	session.UpdatedAt = time.Now().UnixMilli()
	event := Event{Phase: PhaseFailed, Kind: EventError, Error: reason, Text: "议事失败", At: session.UpdatedAt}
	event = m.appendEventLocked(session, event)
	_ = m.persistLocked(session)
	m.mu.Unlock()
	m.emitSafe(event)
}

func (m *Manager) addWarning(session *Session, warning string) {
	warning = strings.TrimSpace(warning)
	if warning == "" {
		return
	}
	m.mu.Lock()
	session.Warnings = append(session.Warnings, warning)
	session.UpdatedAt = time.Now().UnixMilli()
	event := Event{Phase: session.Phase, Kind: "warning", Text: warning, At: session.UpdatedAt}
	event = m.appendEventLocked(session, event)
	_ = m.persistLocked(session)
	m.mu.Unlock()
	m.emitSafe(event)
}

func (m *Manager) recordConsensus(session *Session, round int) {
	m.mu.Lock()
	session.UpdatedAt = time.Now().UnixMilli()
	event := Event{
		Phase: session.Phase,
		Round: round,
		Kind:  EventConsensus,
		Text:  fmt.Sprintf("第 %d 轮全员意见一致，提前进入协作汇总", round),
		At:    session.UpdatedAt,
	}
	event = m.appendEventLocked(session, event)
	_ = m.persistLocked(session)
	m.mu.Unlock()
	m.emitSafe(event)
}

func (m *Manager) emitEvent(session *Session, event Event) {
	m.mu.Lock()
	if event.At == 0 {
		event.At = time.Now().UnixMilli()
	}
	event = m.appendEventLocked(session, event)
	_ = m.persistLocked(session)
	m.mu.Unlock()
	m.emitSafe(event)
}

func (m *Manager) appendEventLocked(session *Session, event Event) Event {
	event.SessionID = session.ID
	event.Seq = int64(len(session.Events) + 1)
	if event.At == 0 {
		event.At = time.Now().UnixMilli()
	}
	session.Events = append(session.Events, event)
	return event
}

// persistLocked 会话落盘；失败不吞（2026-12-06 审计 PN1-01）。调用方持 m.mu。
// 此前包内 17 处对 store.save 的返回错误直接丢弃：终态那一次失败后界面照常报
// 「讨论小结已形成」，磁盘上的 session.json 却停在 running，下次启动被
// RecoverInterrupted 改写成 interrupted——用户亲眼看到的小结从记录页消失。
// 现在失败即记日志、给会话 Warnings 追加一条、往事件流追加一条 error 事件
// （前端看得见），并把错误返回给还想做更多处理的调用方。
func (m *Manager) persistLocked(session *Session) error {
	if err := m.store.save(session); err != nil {
		slog.Error("pantheon: 会话落盘失败", "session", session.ID, "error", err)
		session.Warnings = append(session.Warnings, "会话落盘失败："+err.Error())
		m.appendEventLocked(session, Event{
			Phase: session.Phase, Kind: EventError, Error: err.Error(),
			Text: "会话落盘失败——界面上的这次进展没能写入磁盘；先别关闭应用，导出结果文档留底",
			At:   time.Now().UnixMilli(),
		})
		return err
	}
	return nil
}

func (m *Manager) lastEventsLocked(session *Session, count int) []Event {
	if count <= 0 || len(session.Events) == 0 {
		return nil
	}
	start := len(session.Events) - count
	if start < 0 {
		start = 0
	}
	return session.Events[start:]
}

func (m *Manager) emitSafe(event Event) {
	if m.emit == nil {
		return
	}
	defer func() { _ = recover() }()
	m.emit(event)
}

func parseVerdict(raw, chairman string, _ time.Duration) *Verdict {
	trimmed := strings.TrimSpace(raw)
	start := strings.Index(trimmed, "{")
	end := strings.LastIndex(trimmed, "}")
	if start >= 0 && end > start {
		var parsed struct {
			Summary         string             `json:"summary"`
			Recommendation  string             `json:"recommendation"`
			Conditions      []string           `json:"conditions"`
			Disagreements   []string           `json:"disagreements"`
			Risks           []string           `json:"risks"`
			EvidenceNotes   []string           `json:"evidenceNotes"`
			IssueReviews    []IssueReview      `json:"issueReviews"`
			ProposedActions []ProposedAction   `json:"proposedActions"`
			Coverage        []CriteriaCoverage `json:"coverage"`
			RevisionReason  string             `json:"revisionReason"`
		}
		if json.Unmarshal([]byte(trimmed[start:end+1]), &parsed) == nil {
			if strings.TrimSpace(parsed.Recommendation) != "" || strings.TrimSpace(parsed.Summary) != "" {
				return &Verdict{
					Summary: parsed.Summary, Recommendation: parsed.Recommendation,
					Conditions:      cleanStrings(parsed.Conditions),
					Disagreements:   cleanStrings(parsed.Disagreements),
					Risks:           cleanStrings(parsed.Risks),
					EvidenceNotes:   cleanStrings(parsed.EvidenceNotes),
					IssueReviews:    cleanIssueReviews(parsed.IssueReviews),
					ProposedActions: cleanProposedActions(parsed.ProposedActions),
					Coverage:        cleanCriteriaCoverage(parsed.Coverage),
					RevisionReason:  strings.TrimSpace(parsed.RevisionReason),
					Chairman:        chairman, CreatedAt: time.Now().UnixMilli(),
				}
			}
		}
	}
	recommendation := firstParagraph(trimmed)
	return &Verdict{
		Summary: trimmed, Recommendation: recommendation,
		Chairman: chairman, Partial: true, CreatedAt: time.Now().UnixMilli(),
	}
}

func cleanProposedActions(actions []ProposedAction) []ProposedAction {
	out := make([]ProposedAction, 0, len(actions))
	for i, action := range actions {
		action.ID = strings.TrimSpace(action.ID)
		if action.ID == "" {
			action.ID = fmt.Sprintf("action-%d", i+1)
		}
		action.Action = strings.TrimSpace(action.Action)
		action.Rationale = strings.TrimSpace(action.Rationale)
		action.DependsOn = cleanStrings(action.DependsOn)
		action.AcceptanceEvidence = strings.TrimSpace(action.AcceptanceEvidence)
		action.SuggestedOwner = strings.TrimSpace(action.SuggestedOwner)
		action.Risk = strings.TrimSpace(action.Risk)
		if action.Action == "" {
			continue
		}
		out = append(out, action)
	}
	return out
}

// cleanCriteriaCoverage 清洗覆盖面核对条目：标准原文与状态必填，状态归一
// 到 addressed/partial/unaddressed，无法识别的按 unaddressed 保守入账——
// 覆盖面核对宁可报未回应也不静默丢失。
func cleanCriteriaCoverage(coverage []CriteriaCoverage) []CriteriaCoverage {
	out := make([]CriteriaCoverage, 0, len(coverage))
	for _, item := range coverage {
		item.Criterion = strings.TrimSpace(item.Criterion)
		item.Note = strings.TrimSpace(item.Note)
		switch strings.ToLower(strings.TrimSpace(item.Status)) {
		case "addressed":
			item.Status = "addressed"
		case "partial":
			item.Status = "partial"
		default:
			item.Status = "unaddressed"
		}
		if item.Criterion == "" {
			continue
		}
		if item.Status != "addressed" && item.Note == "" {
			item.Note = "汇总席未给出说明，视为未回应"
		}
		out = append(out, item)
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

func cleanIssueReviews(reviews []IssueReview) []IssueReview {
	out := make([]IssueReview, 0, len(reviews))
	for _, review := range reviews {
		review.IssueID = strings.TrimSpace(review.IssueID)
		review.Outcome = normalizeIssueOutcome(review.Outcome)
		review.Reason = strings.TrimSpace(review.Reason)
		review.Evidence = strings.TrimSpace(review.Evidence)
		if review.IssueID == "" || review.Outcome == "" {
			continue
		}
		out = append(out, review)
	}
	return out
}

func normalizeIssueOutcome(outcome string) string {
	switch strings.ToLower(strings.TrimSpace(outcome)) {
	case "resolved", "resolve", "撤回", "已撤回", "建议撤回":
		return "resolved"
	case "retain", "retained", "保留", "建议保留":
		return "retain"
	case "user_decision", "user-decision", "用户裁决", "交用户裁决":
		return "user_decision"
	case "needs_verification", "needs-verification", "verification", "待核验", "先补核验":
		return "needs_verification"
	default:
		return ""
	}
}

func validateIssueReviews(reviews []IssueReview, issues []Issue) ([]IssueReview, []string) {
	if len(issues) == 0 {
		if len(reviews) == 0 {
			return nil, nil
		}
		return nil, []string{"协作汇总返回了分歧审阅，但本次议事没有台账条目；已忽略虚构审阅"}
	}
	known := make(map[string]Issue, len(issues))
	for _, issue := range issues {
		known[issue.ID] = issue
	}
	valid := make([]IssueReview, 0, len(reviews))
	seen := map[string]bool{}
	unknown := make([]string, 0)
	var warnings []string
	for _, review := range reviews {
		if _, ok := known[review.IssueID]; !ok {
			unknown = append(unknown, review.IssueID)
			continue
		}
		if seen[review.IssueID] {
			warnings = append(warnings, fmt.Sprintf("协作汇总重复审阅分歧 %s，保留第一次记录", review.IssueID))
			continue
		}
		seen[review.IssueID] = true
		if review.Outcome == "resolved" && review.Evidence == "" {
			warnings = append(warnings, fmt.Sprintf("协作汇总建议撤回分歧 %s，但未附支持证据", review.IssueID))
		}
		valid = append(valid, review)
	}
	if len(unknown) > 0 {
		warnings = append(warnings, "协作汇总引用了不存在的分歧 ID："+strings.Join(unknown, "、"))
	}
	missing := make([]string, 0)
	for _, issue := range issues {
		if !seen[issue.ID] {
			missing = append(missing, issue.ID)
		}
	}
	if len(missing) > 0 {
		warnings = append(warnings, "协作汇总遗漏了分歧审阅："+strings.Join(missing, "、"))
	}
	return valid, warnings
}

// residualMarker 抽「剩余分歧」行（2026-11-03 V2 P1 停机判据）：grok r2 实证
// 「自报一致+正文藏分歧」可同时成立且旧测试曾固化为预期——停机门必须读它。
var residualMarker = regexp.MustCompile(`(?im)^\s*(?:[-*>]\s*)*(?:剩余分歧|residual)\s*[:：]\s*(.+)$`)

var residualEvidenceMarker = regexp.MustCompile(`(?im)^\s*(?:[-*>]\s*)*(?:分歧依据|异议依据|剩余分歧依据|撤回依据|residual evidence|withdrawal evidence)\s*[:：]\s*(.*)$`)
var residualAgainstMarker = regexp.MustCompile(`(?im)^\s*(?:[-*>]\s*)*(?:分歧对象|主张贡献|异议对象|residual against|counterpoint)\s*[:：]\s*(.*)$`)
var residualFlipMarker = regexp.MustCompile(`(?im)^\s*(?:[-*>]\s*)*(?:翻转条件|撤回条件|可翻转条件|residual flip|flip condition)\s*[:：]\s*(.*)$`)
var residualVerificationMarker = regexp.MustCompile(`(?im)^\s*(?:[-*>]\s*)*(?:下一步核验|下一轮核验|核验路径|residual verification|verification path)\s*[:：]\s*(.*)$`)

type consensusSignalDetails struct {
	Text                  string
	Consensus             string
	Residual              string
	ResidualEvidence      string
	ResidualAgainst       string
	ResidualFlipCondition string
	ResidualVerification  string
}

// extractConsensusSignal 抽走协议行，返回（净正文, 共识信号, 剩余分歧原文）。
// 剩余分歧为空或「无」视为无保留；其它任何取值都是未收口的实质保留。
func extractConsensusSignal(text string) (string, string, string) {
	details := extractConsensusSignalDetails(text)
	return details.Text, details.Consensus, details.Residual
}

func extractConsensusSignalDetails(text string) consensusSignalDetails {
	lines := strings.Split(text, "\n")
	clean := make([]string, 0, len(lines))
	result := consensusSignalDetails{}
	for _, line := range lines {
		match := consensusMarker.FindStringSubmatch(line)
		if len(match) > 1 {
			switch strings.ToLower(strings.TrimSpace(match[1])) {
			case "一致", "同意", "yes":
				result.Consensus = "yes"
			case "仍有分歧", "不同意", "no":
				result.Consensus = "no"
			}
			continue
		}
		if r := residualMarker.FindStringSubmatch(line); len(r) > 1 {
			result.Residual = strings.TrimSpace(r[1])
			continue
		}
		if r := residualEvidenceMarker.FindStringSubmatch(line); len(r) > 1 {
			result.ResidualEvidence = strings.TrimSpace(r[1])
			continue
		}
		if r := residualAgainstMarker.FindStringSubmatch(line); len(r) > 1 {
			result.ResidualAgainst = strings.TrimSpace(r[1])
			continue
		}
		if r := residualFlipMarker.FindStringSubmatch(line); len(r) > 1 {
			result.ResidualFlipCondition = strings.TrimSpace(r[1])
			continue
		}
		if r := residualVerificationMarker.FindStringSubmatch(line); len(r) > 1 {
			result.ResidualVerification = strings.TrimSpace(r[1])
			continue
		}
		clean = append(clean, line)
	}
	result.Text = strings.TrimSpace(strings.Join(clean, "\n"))
	return result
}

// evidenceHandleSummary prefers the explicit evidence protocol line, then
// falls back to contribution IDs already present in the speech. The returned
// string is a readable audit value, not a second source of truth.
func evidenceHandleSummary(text, declared string, history []Contribution) string {
	if value := strings.TrimSpace(declared); value != "" {
		return trimRunes(value, 600)
	}
	seen := map[string]bool{}
	refs := make([]string, 0, 4)
	for _, contribution := range history {
		if strings.Contains(text, contribution.ID) && !seen[contribution.ID] {
			seen[contribution.ID] = true
			refs = append(refs, contribution.ID)
		}
	}
	if len(refs) == 0 {
		refs = append(refs, contributionIDPattern.FindAllString(text, 4)...)
	}
	return trimRunes(strings.Join(refs, "、"), 600)
}

// residualBlocksConsensus 报告一条剩余分歧是否实质阻塞收口。
func residualBlocksConsensus(residual string) bool {
	residual = strings.TrimSpace(residual)
	if residual == "" {
		return false
	}
	switch strings.ToLower(residual) {
	case "无", "无。", "none", "n/a", "-":
		return false
	}
	return true
}

func roundReachedConsensus(contributions []Contribution, expected int) bool {
	if expected < 2 || len(contributions) != expected {
		return false
	}
	seen := make(map[string]bool, expected)
	for _, contribution := range contributions {
		if contribution.Consensus != "yes" || seen[contribution.AgentID] {
			return false
		}
		// 2026-11-03 V2 P1 停机判据：「自报一致+剩余分歧非无」不得停机——
		// grok r2 实证旧门只读共识行，正文里藏的保留会随提前停机被静默接受。
		if residualBlocksConsensus(contribution.Residual) {
			return false
		}
		seen[contribution.AgentID] = true
	}
	return true
}

// consensusShortfallWarning separates substantive disagreement from
// infrastructure states (absent seats, clipped prompts, undeclared signals)
// so a stop without consensus stays auditable instead of collapsing into a
// blanket "still not unanimous" that masks failures (2026-10-31 裁决第一刀).
func consensusShortfallWarning(
	rounds int,
	order []string,
	history []Contribution,
	finalRound int,
	clipped []string,
) string {
	signals := make(map[string]string)
	for _, item := range history {
		if item.Round == finalRound {
			signals[item.AgentID] = item.Consensus
		}
	}
	disagreed := make([]string, 0, len(order))
	undeclared := make([]string, 0, len(order))
	absent := make([]string, 0, len(order))
	for _, id := range order {
		signal, ok := signals[id]
		switch {
		case !ok:
			absent = append(absent, id)
		case signal == "no":
			disagreed = append(disagreed, id)
		case signal == "":
			undeclared = append(undeclared, id)
		}
	}
	parts := make([]string, 0, 4)
	if len(disagreed) > 0 {
		parts = append(parts, fmt.Sprintf("实质分歧 %d 席（%s）", len(disagreed), strings.Join(disagreed, "、")))
	} else {
		parts = append(parts, "末轮没有席位声明仍有分歧")
	}
	if len(undeclared) > 0 {
		parts = append(parts, fmt.Sprintf("末轮 %d 席未声明共识信号（%s）", len(undeclared), strings.Join(undeclared, "、")))
	}
	if len(absent) > 0 {
		parts = append(parts, fmt.Sprintf("末轮缺席 %d 席（%s）——缺席是运行状态，不构成实质分歧", len(absent), strings.Join(absent, "、")))
	}
	if len(clipped) > 0 {
		parts = append(parts, fmt.Sprintf("提示词超限截断 %d 次（%s）——截断可能掩盖真实立场", len(clipped), strings.Join(clipped, "、")))
	}
	return fmt.Sprintf("已达到 %d 轮安全上限，未达成全员一致：%s", rounds, strings.Join(parts, "；"))
}

func fallbackVerdict(history []Contribution) *Verdict {
	return &Verdict{
		Summary:        "未能形成结构化讨论小结。以下保留各轮原始发言，不应视为已取得共识。",
		Recommendation: "暂未形成自动综合建议，请结合各方发言人工整理。",
		Disagreements:  []string{fmt.Sprintf("保留了 %d 条讨论发言", len(history))},
		Chairman:       "未取得",
		Partial:        true,
		CreatedAt:      time.Now().UnixMilli(),
	}
}

func phaseLabel(phase string) string {
	switch phase {
	case PhaseOpening:
		return "开场陈述"
	case PhaseDiscussion:
		return "补充论证"
	case PhaseSynthesis:
		return "协作汇总"
	case PhaseAttestation:
		return "独立确认"
	case PhaseIndependent:
		return "开场陈述"
	case PhaseReview:
		return "互相澄清"
	case PhaseChallenge:
		return "补充论证"
	case PhaseVerdict:
		return "协作汇总"
	default:
		return phase
	}
}

func cleanStrings(in []string) []string {
	out := make([]string, 0, len(in))
	for _, s := range in {
		if s = strings.TrimSpace(s); s != "" {
			out = append(out, s)
		}
	}
	return out
}

func firstParagraph(s string) string {
	s = strings.TrimSpace(s)
	if idx := strings.Index(s, "\n\n"); idx > 0 {
		s = s[:idx]
	}
	return trimRunes(s, 1200)
}

func titleFromTopic(topic string) string {
	line := strings.TrimSpace(strings.Split(topic, "\n")[0])
	return trimRunes(line, 48)
}

func newSessionID(now int64) string {
	buf := make([]byte, 6)
	if _, err := rand.Read(buf); err != nil {
		return fmt.Sprintf("pan_%d", now)
	}
	return fmt.Sprintf("pan_%d_%s", now, hex.EncodeToString(buf))
}

func seatCallID(sessionID, agentID, phase string, round int) string {
	return fmt.Sprintf("%s/%s/%s/%d", sessionID, agentID, phase, round)
}

func newAttemptID(now int64) string {
	buf := make([]byte, 6)
	if _, err := rand.Read(buf); err != nil {
		return fmt.Sprintf("att_%d", now)
	}
	return fmt.Sprintf("att_%d_%s", now, hex.EncodeToString(buf))
}

func uniqueNonEmpty(in []string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(in))
	for _, id := range in {
		id = strings.ToLower(strings.TrimSpace(id))
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, id)
	}
	return out
}

// normalizeLegacySeatIDs 把更名前的席位 ID 归一成现名（2026-12-07 用户令
// grok→gaea）。历史会话的「重开整场/恢复讨论/续议」请求带着存档旧 ID 进来，
// 不归一会被活注册表拒之门外：Restart 硬失败「未知 Agent」，Resume/续议被
// 活注册表过滤后静默缩席。存档本体不在查看/导出路径改写——旧会话仍按存档
// 原样呈现。
func normalizeLegacySeatIDs(req *StartRequest) {
	for i, id := range req.AgentIDs {
		if mapped, ok := legacyGaeaSeatIDs[strings.ToLower(strings.TrimSpace(id))]; ok {
			req.AgentIDs[i] = mapped
		}
	}
	if mapped, ok := legacyGaeaSeatIDs[strings.ToLower(strings.TrimSpace(req.ChairmanAgentID))]; ok {
		req.ChairmanAgentID = mapped
	}
}

// migrateLegacyParticipants 把存档参与者里的旧席位 ID 原地迁到现名。只在
// 「继续运行同一会话对象」的入口（Resume）调用：run 循环按 participant.AgentID
// 找适配器、前端按 agentId 聚合席位，request 与 participants 必须一起迁才
// 不会跑出「双席位」。旧贡献的 AgentID/AgentName 存档值不动（历史真相）。
func migrateLegacyParticipants(session *Session) {
	if session == nil {
		return
	}
	for i := range session.Participants {
		p := &session.Participants[i]
		if mapped, ok := legacyGaeaSeatIDs[strings.ToLower(strings.TrimSpace(p.AgentID))]; ok {
			p.AgentID = mapped
			if strings.EqualFold(p.Name, "grok") {
				p.Name = "Gaea"
			}
		}
	}
}

func orderedAgentIDs(requested []string, available map[string]AgentStatus) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(available))
	// 2026-11-19 用户拍板：Codex 在席且可用时最先发言（第 1 轮开场即首位；
	// 轮转公平语义保留，后续轮次照常轮转）。
	if _, ok := available["codex"]; ok {
		for _, id := range requested {
			if id == "codex" {
				out = append(out, "codex")
				seen["codex"] = true
				break
			}
		}
	}
	for _, id := range requested {
		if _, ok := available[id]; !ok || seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, id)
	}
	remaining := make([]string, 0, len(available)-len(out))
	for id := range available {
		if !seen[id] {
			remaining = append(remaining, id)
		}
	}
	sort.Strings(remaining)
	return append(out, remaining...)
}

func rotateAgentIDs(order []string, offset int) []string {
	if len(order) == 0 {
		return nil
	}
	offset %= len(order)
	out := make([]string, 0, len(order))
	out = append(out, order[offset:]...)
	out = append(out, order[:offset]...)
	return out
}

// pickChairman 默认汇总人：从参会席位中选择，Codex 在席且可用时优先
// （2026-11-19 用户拍板，原为 Grok），仅用于整理共识与开放问题，
// 不赋予最终裁决权。
func pickChairman(selectedIDs []string, available map[string]AgentStatus) string {
	if _, ok := available["codex"]; ok {
		for _, id := range selectedIDs {
			if id == "codex" {
				return "codex"
			}
		}
	}
	for _, id := range selectedIDs {
		if _, ok := available[id]; ok {
			return id
		}
	}
	return selectedIDs[0]
}

func cloneStringMap(in map[string]string) map[string]string {
	out := make(map[string]string, len(in))
	for k, v := range in {
		out[k] = v
	}
	return out
}

func cloneSession(in *Session) *Session {
	if in == nil {
		return nil
	}
	data, err := json.Marshal(in)
	if err != nil {
		return in
	}
	var out Session
	if json.Unmarshal(data, &out) == nil {
		return &out
	}
	return in
}

func cloneEvents(in []Event) []Event {
	out := make([]Event, len(in))
	copy(out, in)
	return out
}
