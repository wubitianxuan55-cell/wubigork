package builtin

// remember.go — `remember` 工具：模型侧的记忆写入口（存 / 删）。
//
// 2026-11-29 记忆体系从零重建：工具自旧 memory 包迁入并绑定本引擎的记忆会话
// （实例化、由 boot 构造——与 memory_search / read_skill 同一模式，不走全局）。
// 工具名不变，各处登记表（spacetags、registrymap、compact 白名单）不用动。
//
// 确认门在 control 的硬确认闸：四个板块一律弹确认卡，任何权限级别都不自动
// 放行。卡片摘要由 ApprovalSubject 给出——写入 / 更新哪条、与哪条已有记忆高度
// 相似——用户据此选「另存一条」还是「拒绝并让模型去改那条」。
//
// 落盘前由 mnemo 脱敏；同名条目按名更新（旧版本留底）；删除 = 归档进回收站。

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/tool"
)

// neighborLookTimeout 是确认卡查近邻的时限：本地引擎冷启动要几秒，卡不能干等
// ——超时就不带相似提示，照常弹卡。
const neighborLookTimeout = 2 * time.Second

// Remember 是绑定一个记忆会话的 `remember` 工具。
type Remember struct {
	se *mnemo.Session
}

// NewRemember 构造绑定 se 的 `remember` 工具。
func NewRemember(se *mnemo.Session) *Remember { return &Remember{se: se} }

func (*Remember) Name() string { return "remember" }

func (*Remember) Description() string {
	// 口径沿革：2026-11-21 用户拍板 auto-dream 删除后 remember 是唯一模型侧
	// 记忆入口，「只有用户明确要求才调用」过紧——恢复「值得记就调」，确认制
	// 由确认卡承载（四板块恒弹卡，用户确认才落盘 = 「未经确认不写」红线）；
	// 瞬时状态与用户明令不保存的内容依旧不记。
	//
	// 2026-11-25 办公工具梳理批：描述用中文要点（造价/方案档的身份提示词要求
	// 全中文）；行为纪律留在正文与技能里，这里只留字段该装什么。
	// 2026-11-29 重建：去掉 kind / 会话临时记忆 / subject_key；归属改用
	// level（板块级 / 工作区级）。
	return "记忆的存与删（本板块；带工作区与运行模式归属）。" +
		"默认 action=save：存一条跨会话的事实——值得长期保留的才记，瞬时状态和用户明令不存的不要记；执行时弹确认卡，用户确认才落盘。" +
		"type：user=用户是谁与偏好；feedback=工作方式（正文写清 **Why:** 与 **How to apply:**）；project=项目目标与约束；reference=外部资源指针。" +
		"description 是索引里的一行钩子，要具体。name 用汉字或小写字母数字的短名，沿用已有名称=更新那一条（旧版本留底），不要另建近重复。" +
		"level=归属：board=板块级（本板块全部工作区生效）；workspace=仅本工作区。不给则 user 归板块级，其余归本工作区。" +
		"scope=运行模式：general=各运行模式通用；mode=仅当前运行模式；不给则按默认（user/feedback 通用，其余归当前模式；按名修订已有记忆不改归属）。" +
		"pinned=true 固化：正文进每场会话的前缀，只用于真正不变的纪律。" +
		"action=forget（给 name）：删掉已过时或错误的一条（进回收站，可恢复）。"
}

func (*Remember) Schema() json.RawMessage {
	return json.RawMessage(`{
	"type": "object",
	"properties": {
	  "action": {"type": "string", "enum": ["save", "forget"], "description": "save（默认）=存一条；forget=按 name 删一条（进回收站，可恢复）。"},
	  "level": {"type": "string", "enum": ["board", "workspace"], "description": "归属层级：board=板块级，本板块全部工作区生效；workspace=仅本工作区。不给=user 归板块级，其余归本工作区。"},
	  "scope": {"type": "string", "enum": ["general", "mode"], "description": "运行模式归属：general=各运行模式通用；mode=仅当前运行模式。不给=按默认规则（user/feedback 通用，其余归当前模式）；按名修订已有记忆不改它的归属。"},
	  "name": {"type": "string", "description": "引用键：汉字或小写字母、数字、连字符的短名，如 \"prefers-concise-answers\" 或 \"取费规矩\"。沿用已有名称=更新那一条，不要另建近重复。不给则从标题或 description 派生。forget 时必填。"},
	  "title": {"type": "string", "description": "简短的人读标题，显示在记忆索引里。不给则用 name。"},
	  "description": {"type": "string", "description": "一行钩子，显示在索引里——未来会话读它来决定要不要打开这条记忆。要具体，别复述 body。"},
	  "type": {"type": "string", "enum": ["user", "feedback", "project", "reference"], "description": "分类：user=用户是谁与偏好；feedback=工作方式；project=项目目标与约束；reference=外部资源指针。"},
	  "tags": {"type": "array", "items": {"type": "string"}, "description": "标签，便于面板筛选。"},
	  "pinned": {"type": "boolean", "description": "固化：正文进每场会话的前缀。只用于真正不变的纪律；默认 false。"},
	  "body": {"type": "string", "description": "事实本体（Markdown）。feedback 与 project 用 **Why:** 与 **How to apply:** 结构；日期写绝对日期，不写「今天」「最近」。"}
	}
}`)
}

type rememberArgs struct {
	Action      string   `json:"action"`
	Level       string   `json:"level"`
	Scope       string   `json:"scope"`
	Name        string   `json:"name"`
	Title       string   `json:"title"`
	Description string   `json:"description"`
	Type        string   `json:"type"`
	Tags        []string `json:"tags"`
	Pinned      *bool    `json:"pinned"`
	Body        string   `json:"body"`
}

func (r *Remember) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	return r.ExecuteWithContext(ctx, tool.ToolContext{}, args)
}

// ExecuteWithContext 执行 remember。tc.SessionID 记进条目的来源会话。
func (r *Remember) ExecuteWithContext(ctx context.Context, tc tool.ToolContext, args json.RawMessage) (string, error) {
	var in rememberArgs
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("invalid arguments: %w", err)
	}
	switch strings.ToLower(strings.TrimSpace(in.Action)) {
	case "", "save":
		return r.save(ctx, tc.SessionID, in, args)
	case "forget":
		name := strings.TrimSpace(in.Name)
		if name == "" {
			return "", fmt.Errorf("action=forget 需要 name（要删的记忆名，取自索引里的方括号名称）")
		}
		e, err := r.se.Archive(name)
		if err != nil {
			return "", fmt.Errorf("删除记忆 %q 失败：%w", name, err)
		}
		queueNote(ctx, "Deleted memory \""+e.Name+"\" — it is in the recycle bin; disregard its line still shown in the saved-memories index until next session.")
		return fmt.Sprintf("已删除记忆 %q（进了回收站，可在记忆中枢恢复；之后的会话不再加载）。", e.Name), nil
	default:
		return "", fmt.Errorf("未知 action %q（save / forget）", in.Action)
	}
}

// plan 是一次写入在落盘前定下的全部归属：层级、模式、是不是更新已有条目。
type rememberPlan struct {
	level string
	mode  string
	prev  *mnemo.Entry // 按名更新时的旧条目
}

// planSave 把参数落成归属。规则：
//
//	name 命中可见范围内已有的条目 → 就地更新那一条，层级与模式都跟旧条目；
//	新条目：level 显式照办，不给则 user 归板块级、其余归本工作区；
//	         scope 显式照办，不给则 user/feedback 通用、其余归当前运行模式。
func (r *Remember) planSave(in *rememberArgs) (rememberPlan, error) {
	if _, err := mnemo.NormalizeLevel(in.Level); err != nil {
		return rememberPlan{}, err
	}
	typ := mnemo.NormalizeType(in.Type)
	sessionMode := r.se.Mode()
	explicitMode := ""
	scope := strings.ToLower(strings.TrimSpace(in.Scope))
	switch scope {
	case "", "general":
	case "mode":
		explicitMode = sessionMode
	default:
		return rememberPlan{}, fmt.Errorf("未知 scope %q（general / mode）", in.Scope)
	}
	name := ""
	if raw := strings.TrimSpace(in.Name); raw != "" {
		name = mnemo.NormalizeName(raw)
		if name == "" {
			return rememberPlan{}, fmt.Errorf("name %q 折不出合法的引用键（汉字 / 小写字母 / 数字 / 连字符）", raw)
		}
	}
	if name != "" {
		if prev, ok := r.se.Get(name); ok {
			// 就地更新：落点与模式跟旧条目，不受本次 level / scope 影响。
			level := mnemo.LevelWorkspace
			if prev.Loc.Dir == "" {
				level = mnemo.LevelBoard
			}
			return rememberPlan{level: level, mode: prev.Mode, prev: &prev}, nil
		}
	}
	level := strings.ToLower(strings.TrimSpace(in.Level))
	p := rememberPlan{level: level, mode: explicitMode}
	if level == "" {
		p.level = mnemo.LevelWorkspace
		if typ == mnemo.TypeUser {
			p.level = mnemo.LevelBoard
		}
	}
	if scope == "" && typ != mnemo.TypeUser && typ != mnemo.TypeFeedback {
		p.mode = sessionMode
	}
	return p, nil
}

// RememberDraft 是模型提出、尚未落盘的一条记忆。聊天板块没有硬确认闸：模型经
// remember 提出后，由界面把这条预填成便签交给用户，用户存下才写入（同一个
// Session.Save）。办公 / 文学的确认卡不走这里——它们的闸在 control。
type RememberDraft struct {
	Level string
	Mode  string
	Entry mnemo.Entry
	Prev  *mnemo.Entry  // 按名更新时的旧条目
	Near  []mnemo.Entry // 与它高度相似的已有记忆
}

// Draft 把一次 save 的参数解析成待确认的便签（不落盘）。action=forget 返回
// ErrForgetNotSupported：删除只走面板的回收站。
var ErrForgetNotSupported = errors.New("删除记忆请走记忆面板（本通道只提出、不直接删）")

func (r *Remember) Draft(ctx context.Context, sessionID string, args json.RawMessage) (RememberDraft, error) {
	var in rememberArgs
	if err := json.Unmarshal(args, &in); err != nil {
		return RememberDraft{}, fmt.Errorf("invalid arguments: %w", err)
	}
	switch strings.ToLower(strings.TrimSpace(in.Action)) {
	case "", "save":
	case "forget":
		return RememberDraft{}, ErrForgetNotSupported
	default:
		return RememberDraft{}, fmt.Errorf("未知 action %q（save / forget）", in.Action)
	}
	d, err := r.prepare(sessionID, in, args)
	if err != nil {
		return RememberDraft{}, err
	}
	out := RememberDraft{Level: d.level, Mode: d.mode, Entry: d.e, Prev: d.prev}
	out.Near = r.nearDuplicates(ctx, d.rememberPlan, in, d.e.Name)
	return out, nil
}

// draft 是一次写入在落盘前定下的全部内容：归属与条目本身。
type draft struct {
	rememberPlan
	e mnemo.Entry
}

// prepare 校验参数并定下归属与条目（save 与 Draft 共用；不落盘）。
func (r *Remember) prepare(sessionID string, in rememberArgs, raw json.RawMessage) (draft, error) {
	if strings.TrimSpace(in.Description) == "" || strings.TrimSpace(in.Body) == "" {
		// 缺参回显收到的键（铜陵反馈 #16/#19 同款：模型反复缺同一批键时，
		// 键面让它立刻看出哪个键没发出去）。
		var top map[string]json.RawMessage
		_ = json.Unmarshal(raw, &top)
		keys := make([]string, 0, len(top))
		for k := range top {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		missing := "description"
		if strings.TrimSpace(in.Description) != "" {
			missing = "body"
		}
		return draft{}, fmt.Errorf("%s is required（本次收到键：%s——缺 %s 没送达，多半没发出去或发进了别的键；description=索引里的一行钩子）", missing, strings.Join(keys, ", "), missing)
	}
	p, err := r.planSave(&in)
	if err != nil {
		return draft{}, err
	}
	e := mnemo.Entry{
		Name:    mnemo.NormalizeName(strings.TrimSpace(in.Name)),
		Title:   in.Title,
		Summary: in.Description,
		Body:    in.Body,
		Type:    mnemo.NormalizeType(in.Type),
		Mode:    p.mode,
		Tags:    in.Tags,
		Origin:  mnemo.OriginAgent,
		Session: sessionID,
	}
	if in.Pinned != nil {
		e.Pinned = *in.Pinned
	}
	if p.prev != nil {
		// 状态跟旧条目：固化与标签不因本次没给而丢。
		if in.Pinned == nil {
			e.Pinned = p.prev.Pinned
		}
		if in.Tags == nil {
			e.Tags = p.prev.Tags
		}
	}
	return draft{rememberPlan: p, e: e}, nil
}

func (r *Remember) save(ctx context.Context, sessionID string, in rememberArgs, raw json.RawMessage) (string, error) {
	d, err := r.prepare(sessionID, in, raw)
	if err != nil {
		return "", err
	}
	p, e := d.rememberPlan, d.e
	saved, err := r.se.Save(ctx, p.level, e)
	if err != nil {
		var taken *mnemo.NameTakenError
		if errors.As(err, &taken) {
			return "", fmt.Errorf("没有保存：可见范围内已有同名记忆（%s）——换一个 name，或改为更新那一条", taken.At)
		}
		return "", err
	}
	verb := "Saved memory"
	if p.prev != nil {
		verb = "Updated memory"
	}
	queueNote(ctx, verb+" \""+saved.Name+"\": "+oneLine(saved.Summary))
	where := "之后各会话自动加载"
	switch {
	case saved.Mode != "":
		where = "只在「" + mnemo.ModeLabel(saved.Mode) + "」运行模式加载"
	case saved.Pinned:
		where = "固化，正文进每场会话的前缀"
	}
	return fmt.Sprintf("已存记忆（\"%s\"；%s；%s）。", saved.Name, levelLabel(p.level), where), nil
}

// ApprovalSubject 渲染硬确认卡的摘要（tool.ApprovalSubjecter）。写入 / 更新
// 哪条、落在哪一层，以及与哪条已有记忆高度相似——近邻查询尽力而为，引擎
// 没起或超时就只是不带相似提示。
func (r *Remember) ApprovalSubject(ctx context.Context, args json.RawMessage) string {
	var in rememberArgs
	if err := json.Unmarshal(args, &in); err != nil {
		return ""
	}
	if strings.EqualFold(strings.TrimSpace(in.Action), "forget") {
		return "删除记忆（进回收站，可恢复）：" + strings.TrimSpace(in.Name)
	}
	label := strings.TrimSpace(in.Title)
	if label == "" {
		label = strings.TrimSpace(in.Name)
	}
	if label == "" {
		label = strings.TrimSpace(in.Description)
	}
	if label == "" {
		return ""
	}
	p, err := r.planSave(&in)
	if err != nil {
		return ""
	}
	verb, name := "写入记忆：", ""
	if p.prev != nil {
		verb, name = "更新记忆：", p.prev.Name
	} else {
		name = mnemo.NormalizeName(strings.TrimSpace(in.Name))
	}
	parts := []string{verb + label}
	if s := strings.TrimSpace(in.Description); s != "" && s != label {
		parts = append(parts, s)
	}
	if s := strings.TrimSpace(in.Type); s != "" {
		parts = append(parts, "类型 "+mnemo.NormalizeType(s))
	}
	parts = append(parts, levelLabel(p.level))
	if p.mode != "" {
		parts = append(parts, "仅「"+mnemo.ModeLabel(p.mode)+"」模式")
	}
	if p.prev == nil && in.Pinned != nil && *in.Pinned {
		parts = append(parts, "固化")
	}
	for _, n := range r.nearDuplicates(ctx, p, in, name) {
		parts = append(parts, fmt.Sprintf("⚠ 与已有记忆「%s」[%s] 高度相似——确认=另存一条；想改那条请拒绝，并让模型沿用名称 %s 去更新", n.DisplayTitle(), n.Name, n.Name))
	}
	return strings.Join(parts, " · ")
}

// nearDuplicates 找与本次写入高度相似的在用条目，排除正要被按名更新的那一条。
func (r *Remember) nearDuplicates(ctx context.Context, p rememberPlan, in rememberArgs, name string) []mnemo.Entry {
	if strings.TrimSpace(in.Body) == "" && strings.TrimSpace(in.Description) == "" {
		return nil
	}
	ctx, cancel := context.WithTimeout(ctx, neighborLookTimeout)
	defer cancel()
	sim, err := r.se.Neighbors(ctx, p.level, mnemo.Entry{
		Name: name, Title: in.Title, Summary: in.Description, Body: in.Body, Mode: p.mode,
	}, 3)
	if err != nil {
		return nil
	}
	var out []mnemo.Entry
	for i := range sim {
		if p.prev != nil && sim[i].Name == p.prev.Name && sim[i].Loc == p.prev.Loc {
			continue
		}
		// 同名但在别的归属目录也会出现在这里：存过去会被撞名拒绝，卡片上照实提示。
		out = append(out, sim[i].Entry)
	}
	return out
}

func levelLabel(level string) string {
	if level == mnemo.LevelBoard {
		return "板块级（本板块全部工作区）"
	}
	return "本工作区"
}

// queueNote 把一条尾部提示排给下一轮（控制器在 ctx 上供给；没有就跳过）。
func queueNote(ctx context.Context, note string) {
	if q, ok := mnemo.QueueFromContext(ctx); ok {
		q.QueueMemory(note)
	}
}

func oneLine(s string) string { return strings.Join(strings.Fields(s), " ") }

func (*Remember) ReadOnly() bool     { return false }
func (*Remember) PersistWrite() bool { return true }

// KeepSchemaDescriptions 记忆字段（description 一行钩子 / body Why-How 结构）
// 的语义只写在字段描述里（铜陵反馈 #19：剥掉描述后模型连发 4 次「只有 body
// 没有 description」——它看不见每个字段该装什么）。
func (*Remember) KeepSchemaDescriptions() bool { return true }

// UsageHint 缺参时给一张正确骨架（loop guard 附加值，与 cost_library 同款；
// 2026-11-25 铜陵反馈 #19 实测缺 description 连发 3 次原样撞）。
func (*Remember) UsageHint(args json.RawMessage) string {
	var got struct {
		Action      string `json:"action"`
		Description string `json:"description"`
		Body        string `json:"body"`
	}
	_ = json.Unmarshal(args, &got)
	switch strings.ToLower(strings.TrimSpace(got.Action)) {
	case "forget":
		return `remember 正确参数骨架：{"action":"forget","name":"要删的记忆名"}`
	}
	hint := `remember 正确参数骨架：{"name":"汉字或小写短名","description":"一行钩子（索引里给未来会话看的那句）","body":"事实本体（feedback/project 用 **Why:** 与 **How to apply:** 结构）","type":"feedback"}`
	if got.Body != "" && got.Description == "" {
		hint += "——本次只差 description：把这条记忆的一句话钩子补上（越具体越好，别复述 body）"
	}
	return hint
}
