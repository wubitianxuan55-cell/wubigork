package control

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/gaea/gaea/internal/gaea/agent"
)

// dispatchSlash 处理全部预输入标记：内建斜杠动词（/plan /compact /memories
// /goal /perm /new）、"#<note>" 快记、/mcp__ prompt、自定义命令、技能与 unknown
// 告知。返回 false=非斜杠/井号输入，走正常回合。唯一调用方是 Send（桌面端）。
func (c *Controller) dispatchSlash(trimmed string) bool {
	switch {
	case trimmed == "/plan" || strings.HasPrefix(trimmed, "/plan "):
		// 计划模式（v4.414，dsh plan-mode 蒸馏）：/plan on|off|status。翻转即
		// 注入政策/叙事 user 消息（系统前缀冻结纪律）；状态 v1 内存态。
		sub := strings.TrimSpace(strings.TrimPrefix(trimmed, "/plan"))
		if c.Running() {
			c.notice("cannot toggle plan mode while a turn is running")
			return true
		}
		if c.executor == nil {
			c.notice("plan mode unavailable: no executor")
			return true
		}
		switch sub {
		case "on":
			if c.executor.PlanMode() {
				c.notice("计划模式已处于开启状态")
				return true
			}
			c.executor.SetPlanMode(true)
			c.executor.AppendUserMessage(agent.PlanPolicyNotice)
			c.notice("计划模式已开启：模型只做研究和方案设计，exit_plan_mode 提交计划审批；/plan off 退出")
		case "off":
			if !c.executor.PlanMode() {
				c.notice("计划模式未开启")
				return true
			}
			c.executor.SetPlanMode(false)
			c.executor.AppendUserMessage(agent.PlanExitByUserNotice)
			c.notice("已退出计划模式")
		default:
			// 裸 /plan 与 /plan status 同义；未知子命令也回落到状态展示，
			// 避免拼错命令静默无反馈。
			state := "关"
			if c.executor.PlanMode() {
				state = "开"
			}
			c.notice("计划模式：" + state + "（/plan on 开启，/plan off 退出）")
		}
	case trimmed == "/compact" || strings.HasPrefix(trimmed, "/compact "):
		focus := strings.TrimSpace(strings.TrimPrefix(trimmed, "/compact"))
		go func() {
			defer func() {
				if r := recover(); r != nil {
					slog.Error("controller: /compact panic recovered", "panic", r)
					c.notice("compaction crashed: " + fmt.Sprint(r))
				}
			}()
			if c.Running() {
				c.notice("cannot compact while a turn is running")
				return
			}
			if err := c.Compact(context.Background(), focus); err != nil {
				c.notice("compaction failed: " + err.Error())
			} else {
				c.notice("compacted")
				if err := c.Snapshot(); err != nil {
					slog.Warn("controller: snapshot after compact", "err", err)
				}
			}
		}()
	case trimmed == "/memories" || strings.HasPrefix(trimmed, "/memories "):
		// 2026-11-29 记忆体系重建：/dream 与 /distill（会话自动提炼 + 工具序列
		// 归纳）随旧记忆功能退役删除——新体系只记明确写入的内容，不做自动抽取。
		query := strings.TrimSpace(strings.TrimPrefix(trimmed, "/memories"))
		if query == "" {
			query = "project code feature fix"
		}
		c.mu.Lock()
		se := c.mem
		c.mu.Unlock()
		if se == nil {
			c.notice("memory search not available")
			return true
		}
		hits, err := se.Search(context.Background(), query, 8)
		if err != nil {
			c.notice("memory search failed: " + err.Error())
			return true
		}
		if len(hits) == 0 {
			c.notice("no memories found")
			return true
		}
		var sb strings.Builder
		fmt.Fprintf(&sb, "memories (%d found):\n", len(hits))
		for i := range hits {
			fmt.Fprintf(&sb, "  %d. %s [%s] %s\n", i+1, hits[i].DisplayTitle(), hits[i].Name, hits[i].Summary)
		}
		c.notice(sb.String())
		return true
	case strings.HasPrefix(trimmed, "/goal "):
		goal := strings.TrimSpace(strings.TrimPrefix(trimmed, "/goal"))
		if goal == "" {
			c.notice("usage: /goal <description> — sets the stopping condition")
			return true
		}
		c.SetGoal(goal)
		c.notice("goal set: " + goal)
		return true
	case strings.HasPrefix(trimmed, "/perm") || strings.HasPrefix(trimmed, "/perm "):
		level := strings.TrimSpace(strings.TrimPrefix(trimmed, "/perm"))
		switch level {
		case "ask", "a":
			c.SetPermLevel("ask")
			c.notice("权限级别: 询问 (写入前需确认)")
		case "auto", "w":
			c.SetPermLevel("auto")
			c.notice("权限级别: 自动 (写入无需确认)")
		case "yolo", "y":
			c.SetPermLevel("yolo")
			c.notice("权限级别: YOLO (跳过所有确认)")
		case "":
			c.notice("当前权限: " + c.PermLevel() + " | 用法: /perm ask|auto|yolo (或 a/w/y)")
		default:
			c.notice("未知权限级别: " + level + " — 使用 ask/auto/yolo (或 a/w/y)")
		}
		return true
	case trimmed == "/new":
		go func() {
			defer func() {
				if r := recover(); r != nil {
					slog.Error("controller: /new panic recovered", "panic", r)
					c.notice("new session crashed: " + fmt.Sprint(r))
				}
			}()
			if c.Running() {
				c.notice("cannot start new session while a turn is running")
				return
			}
			if err := c.NewSession(); err != nil {
				c.notice("new session failed: " + err.Error())
			} else {
				c.notice("new session")
			}
		}()
	case strings.HasPrefix(trimmed, "#"):
		// "#<note>" quick-adds a memory line — same shortcut as the chat TUI, so
		// the desktop frontend gets it for free. It never starts a model turn.
		note := strings.TrimSpace(trimmed[1:])
		if note == "" {
			c.notice("nothing to remember")
			return true
		}
		if path, err := c.QuickAdd(note); err != nil {
			c.notice("memory: " + err.Error())
		} else {
			c.notice("remembered → " + path)
		}
	case strings.HasPrefix(trimmed, "/mcp__"):
		c.runGuarded(func(ctx context.Context) error {
			sent, found, err := c.MCPPrompt(ctx, trimmed)
			if err != nil {
				return err
			}
			if !found {
				c.notice("unknown command: " + trimmed)
				return nil
			}
			return c.runTurnWithRaw(ctx, sent, sent)
		})
	case strings.HasPrefix(trimmed, "/"):
		// 其余斜杠输入：自定义命令优先于同名技能，两者都解析成一轮对话；都不是
		// 则发 unknown 告知。（内建斜杠动词如 /compact 在上方各 case 已处理。）
		if sent, ok := c.CustomCommand(trimmed); ok {
			c.runGuarded(func(ctx context.Context) error {
				return c.runTurnWithRaw(ctx, sent, sent)
			})
			return true
		}
		if sent, ok := c.RunSkill(trimmed); ok {
			c.runGuarded(func(ctx context.Context) error {
				return c.runTurnWithRaw(ctx, sent, sent)
			})
			return true
		}
		c.notice("unknown command: " + trimmed)
	default:
		// 非 slash 输入：由调用方走正常回合（dispatchSlash 返回 false）。
		return false
	}
	// 走到这里=斜杠/井号预输入且 case 体未显式 return（/new 等异步 go func
	// 形态）——已处理。
	return strings.HasPrefix(trimmed, "/") || strings.HasPrefix(trimmed, "#")
}
