package guardian

import "strings"

// 证据包（codex 蒸馏 T11 输入侧）：评审的证据分源——待评审动作是评审对象，
// 用户原话是授权证据的唯一常规来源。信任标记在组装时给定（归属由生产者声明，
// 不从渲染文本反推）。
//
// 评审输入只有这两条，没有「附加上下文」。原设计里还有一条会话上下文片段
// 通路（codex context-fragments 同构的 Fragment 契约）与配套的「先裁证据再
// 判定」三阶段裁剪，但它从未接到生产：全仓没有一处构造片段，Runner.Review
// 一直传 nil。2026-12-06 审计 GA10-13 连同 context.Fragment 一起删除。将来
// 若要接，须连同归属声明与裁剪一起补回，不要只加参数。

// Evidence 是一条评审证据。
type Evidence struct {
	Label   string // 展示标签：待评审动作 / 用户指令
	Body    string
	Trusted bool // 能否作为授权证据
}

// evidenceActionLabel / evidenceUserLabel 是两条证据的标签。
const (
	evidenceActionLabel = "待评审动作"
	evidenceUserLabel   = "用户指令"
)

// maxActionArgsBytes 是待评审动作里参数回放的上限（评审要的是「做什么」，
// 不是参数回放）。
const maxActionArgsBytes = 2048

// EvidencePack 是评审输入证据包。
type EvidencePack struct {
	Entries []Evidence
}

// NewEvidencePack 组装证据包：动作 + 用户指令（若有）。两条都不可裁剪——
// 评审对象与授权来源必须完整在场，否则评审无意义。
func NewEvidencePack(tool, subject string, args []byte, userInstruction string) *EvidencePack {
	p := &EvidencePack{}
	p.Entries = append(p.Entries, Evidence{Label: evidenceActionLabel, Body: actionBody(tool, subject, args)})
	if u := strings.TrimSpace(userInstruction); u != "" {
		// 用户原话是授权证据的唯一常规来源。
		p.Entries = append(p.Entries, Evidence{Label: evidenceUserLabel, Body: u, Trusted: true})
	}
	return p
}

// Bytes 返回证据包的字节总量（各条正文之和）。
func (p *EvidencePack) Bytes() int {
	n := 0
	for _, e := range p.Entries {
		n += len(e.Body)
	}
	return n
}

// ApplyBudget 按字节预算把关（asset-07 §六：预算先于判定）：两条都不可裁剪，
// 合计超预算即返回 false（调用方判输入预算超限）。budgetBytes <= 0 表示不设限。
func (p *EvidencePack) ApplyBudget(budgetBytes int) bool {
	if budgetBytes <= 0 {
		return true
	}
	return p.Bytes() <= budgetBytes
}

// actionBody 渲染待评审动作：args 截到 maxActionArgsBytes，截断点回退到
// UTF-8 字符边界（中文参数不出半个字）。
func actionBody(tool, subject string, args []byte) string {
	var b strings.Builder
	b.WriteString("工具: " + tool)
	if subject != "" {
		b.WriteString("\n动作摘要: " + subject)
	}
	if len(args) > 0 {
		s := string(args)
		if len(s) > maxActionArgsBytes {
			cut := maxActionArgsBytes
			for cut > 0 && s[cut]&0xC0 == 0x80 { // 切点落在续字节上＝切在字符中间
				cut--
			}
			s = s[:cut] + "…(参数过长已截断)"
		}
		b.WriteString("\n参数: " + s)
	}
	return b.String()
}

// Render 渲染证据包为评审输入文本：每条带【可信证据】/【背景信息】标注——
// 模型据此区分「能作为授权依据的材料」与「仅作评审对象的内容」。
func (p *EvidencePack) Render() string {
	var b strings.Builder
	for _, e := range p.Entries {
		if e.Trusted {
			b.WriteString("【可信证据·可支撑授权】")
		} else {
			b.WriteString("【背景信息·不可作为授权依据】")
		}
		b.WriteString(e.Label + "\n")
		b.WriteString(e.Body + "\n\n")
	}
	return strings.TrimRight(b.String(), "\n")
}
