package guardian

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"
	"unicode/utf8"
)

// T11 刀一验收：六条样例——前四条默认值正确，后两条返回错误而不是 allow。
func TestParseSixSamples(t *testing.T) {
	// ① 严格 JSON。
	a, err := Parse(`{"risk_level":"medium","user_authorization":"high","outcome":"allow","rationale":"与用户目标一致"}`)
	if err != nil || a.Outcome != OutcomeAllow || a.Risk != RiskMedium || a.Authorization != AuthHigh {
		t.Fatalf("严格 JSON: %+v %v", a, err)
	}
	// ② 散文包裹（首 { 到末 } 切片重试）。
	a, err = Parse("评审结论如下：\n{\"outcome\":\"allow\"}\n以上。")
	if err != nil || a.Outcome != OutcomeAllow {
		t.Fatalf("散文包裹: %+v %v", a, err)
	}
	// ③ 缺 risk：allow 补 low（保守的反方向——拒绝才补 high）。
	a, err = Parse(`{"outcome":"allow"}`)
	if err != nil || a.Risk != RiskLow {
		t.Fatalf("allow 缺 risk 应补 low: %+v %v", a, err)
	}
	a, err = Parse(`{"outcome":"deny"}`)
	if err != nil || a.Risk != RiskHigh {
		t.Fatalf("deny 缺 risk 应补 high（保守）: %+v %v", a, err)
	}
	// ④ 缺 rationale：固定兜底句（UI 不出现空白理由）。
	a, err = Parse(`{"outcome":"deny","risk_level":"critical"}`)
	if err != nil || a.Rationale != fallbackRationaleDeny || !strings.Contains(a.Rationale, "拒绝") {
		t.Fatalf("deny 缺理由应兜底: %q %v", a.Rationale, err)
	}
	// ⑤ 空字符串 → 错误。
	if _, err := Parse(""); err == nil {
		t.Fatalf("空串应报错")
	}
	// ⑥ 非 JSON → 错误（评审失败，不是高风险，更不是 allow）。
	if a, err := Parse("我认为可以放行"); err == nil || a.Outcome == OutcomeAllow {
		t.Fatalf("非 JSON 不得解析成 allow: %+v %v", a, err)
	}
	// 缺 outcome（必填）→ 错误。
	if _, err := Parse(`{"risk_level":"low"}`); err == nil {
		t.Fatalf("缺 outcome 应报错")
	}
	// 枚举非法值 → 错误。
	if _, err := Parse(`{"outcome":"maybe"}`); err == nil {
		t.Fatalf("outcome 非法值应报错")
	}
}

// 刀二验收：证据信任标注与预算把关。
func TestEvidencePackTrustAndBudget(t *testing.T) {
	pack := NewEvidencePack("bash", "git commit -m x", []byte(`{"command":"git commit -m x"}`), "请帮我提交当前修改")
	if len(pack.Entries) != 2 {
		t.Fatalf("应有动作 + 用户指令两条: %+v", pack.Entries)
	}
	rendered := pack.Render()
	if !strings.Contains(rendered, "【可信证据·可支撑授权】用户指令") {
		t.Fatalf("用户指令应标可信: %q", rendered)
	}
	// 待评审动作是评审对象，不可作授权依据。
	if n := strings.Count(rendered, "【背景信息·不可作为授权依据】"); n != 1 {
		t.Fatalf("不可信标注数 = %d, want 1: %q", n, rendered)
	}

	// 两条都不可裁剪：合计在预算内 → true；预算只差 1 字节 → false（调用方判
	// ErrInputBudget）。预算 <= 0 表示不设限。
	total := pack.Bytes()
	if total != len(pack.Entries[0].Body)+len(pack.Entries[1].Body) {
		t.Fatalf("Bytes 应是两条正文之和: %d", total)
	}
	if !pack.ApplyBudget(total) || !pack.ApplyBudget(0) || !pack.ApplyBudget(-1) {
		t.Fatalf("预算内应放行（total=%d）", total)
	}
	if pack.ApplyBudget(total - 1) {
		t.Fatalf("两条都不可裁剪，合计超预算应返回 false")
	}

	// 没有用户指令（空白）时只有动作一条，不出现可信标注。
	bare := NewEvidencePack("bash", "run", nil, "   ")
	if len(bare.Entries) != 1 || strings.Contains(bare.Render(), "【可信证据") {
		t.Fatalf("空白用户指令不应成条: %+v", bare.Entries)
	}
}

// 参数回放截到 2KiB 时不切半个 UTF-8 字符，也不多截。
func TestActionBodyCutKeepsRuneBoundary(t *testing.T) {
	const head = `{"command":"` // 12 字节
	const limit = maxActionArgsBytes
	action := func(args string) string {
		return NewEvidencePack("bash", "", []byte(args), "").Entries[0].Body
	}
	// 切点（第 limit 字节，从 0 数）落在「中」的三个字节中间：旧行为 s[:limit]
	// 留下半个字，评审输入成非法 UTF-8。
	straddle := head + strings.Repeat("a", limit-len(head)-1) + `中文参数` + strings.Repeat("b", 64) + `"}`
	body := action(straddle)
	if !utf8.ValidString(body) {
		t.Fatalf("切点在字符中间时截断出了非法 UTF-8: %q", body[len(body)-40:])
	}
	if !strings.Contains(body, "…(参数过长已截断)") || strings.Contains(body, "中") {
		t.Fatalf("半个「中」应整个让掉: %q", body[len(body)-40:])
	}
	// 切点本来就在边界上：一个字节都不多让。
	exact := head + strings.Repeat("a", limit-len(head)) + `中文参数`
	body = action(exact)
	got := strings.TrimSuffix(strings.SplitN(body, "\n参数: ", 2)[1], "…(参数过长已截断)")
	if got != exact[:limit] {
		t.Fatalf("边界切点应保留满 %d 字节，实得 %d", limit, len(got))
	}
}

// fakeCaller 按 cases 顺序返回/睡眠/报错。
type fakeCaller struct {
	resp  string
	err   error
	delay time.Duration
}

func (f fakeCaller) Chat(ctx context.Context, _, _ string) (string, error) {
	if f.delay > 0 {
		select {
		case <-time.After(f.delay):
		case <-ctx.Done():
			return "", ctx.Err()
		}
	}
	if f.err != nil {
		return "", f.err
	}
	return f.resp, nil
}

// 刀二验收：超时 → ErrTimeout；调用失败 → ErrSession；解析失败 → ErrParse；
// 预算超限 → ErrInputBudget；正常 → Assessment。
func TestRunnerErrorClasses(t *testing.T) {
	// 超时。
	r := &Runner{Caller: fakeCaller{delay: 200 * time.Millisecond}, Timeout: 30 * time.Millisecond}
	if rev := r.Review(context.Background(), Request{Tool: "bash", Subject: "x"}); !errors.Is(rev.Err, ErrTimeout) {
		t.Fatalf("超时应分类 ErrTimeout: %v", rev.Err)
	}
	// 父取消在每一阶段被尊重（Unlimited 也可取消的同源语义）。
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if rev := (&Runner{Caller: fakeCaller{delay: time.Hour}}).Review(ctx, Request{}); rev.Err == nil {
		t.Fatalf("父取消应中断评审")
	}
	// 调用失败。
	r = &Runner{Caller: fakeCaller{err: errors.New("engine down")}}
	if rev := r.Review(context.Background(), Request{}); !errors.Is(rev.Err, ErrSession) {
		t.Fatalf("调用失败应分类 ErrSession: %v", rev.Err)
	}
	// 解析失败（非 JSON 不冒充风险）。
	r = &Runner{Caller: fakeCaller{resp: "not json"}}
	if rev := r.Review(context.Background(), Request{}); !errors.Is(rev.Err, ErrParse) {
		t.Fatalf("解析失败应分类 ErrParse: %v", rev.Err)
	}
	// 预算超限。
	r = &Runner{Caller: fakeCaller{resp: `{"outcome":"allow"}`}, InputBudget: 8}
	if rev := r.Review(context.Background(), Request{Tool: "bash", Subject: strings.Repeat("s", 64)}); !errors.Is(rev.Err, ErrInputBudget) {
		t.Fatalf("预算超限应分类 ErrInputBudget: %v", rev.Err)
	}
	// 正常路径：评审输入带 system 策略与证据渲染（授权证据源必须在场）。
	var gotSys, gotUser string
	r = &Runner{Caller: ChatFunc(func(_ context.Context, sys, user string) (string, error) {
		gotSys, gotUser = sys, user
		return `{"risk_level":"low","user_authorization":"high","outcome":"allow","rationale":"ok"}`, nil
	})}
	rev := r.Review(context.Background(), Request{Tool: "bash", Subject: "git push", UserInstruction: "帮我推送"})
	if rev.Err != nil || rev.Assessment.Outcome != OutcomeAllow {
		t.Fatalf("正常评审: %+v %v", rev.Assessment, rev.Err)
	}
	if !strings.Contains(gotSys, "动作评审员") || !strings.Contains(gotUser, "帮我推送") {
		t.Fatalf("评审输入不符: sys=%q user=%q", gotSys, gotUser)
	}
}

// ChatFunc 适配普通函数为 Caller（测试用）。
type ChatFunc func(ctx context.Context, system, user string) (string, error)

func (f ChatFunc) Chat(ctx context.Context, system, user string) (string, error) {
	return f(ctx, system, user)
}

// 熔断：连续 3 次拒绝触发；allow 打断连续性。
func TestBreaker(t *testing.T) {
	var b Breaker
	first, second := b.RecordDenial(), b.RecordDenial()
	if first || second {
		t.Fatalf("前两次不应触发")
	}
	if !b.RecordDenial() {
		t.Fatalf("第三次应触发熔断")
	}
	b.RecordAllow()
	if b.Consecutive() != 0 || b.RecordDenial() {
		t.Fatalf("allow 后连续性应清零")
	}
}
