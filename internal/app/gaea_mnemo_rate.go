package app

// gaea_mnemo_rate.go — 回答 👍 / 👎（2026-11-29 记忆中枢包 1b）。
//
// 点踩不是给用户看的报表，是给模型的提醒（用户令：反馈不问用户、模型自己决定，
// 系统负责提醒）。用户点「需改进」后不弹窗、不写任何库，只给本板块的引擎排一条
// 尾部提示，下一轮模型看得到：回答引用了记忆时提醒它自查那几条记忆（要改仍走
// remember 确认卡——记忆写入的规矩不变），没引用记忆时提醒它重看这条回答。
// 要不要顺手提 ai_feedback 仍由模型自己判断。

import (
	"fmt"
	"strings"

	"github.com/gaea/gaea/internal/gaea/mnemo"
)

// GaeaMemoryRate 记一次回答评价：rating = up | down；text 是回答原文（取其中的
// [MEM:名称] 引用）。👍 不产生任何提示。
func (a *App) GaeaMemoryRate(board, rating, text string) error {
	b, err := mnemo.NormalizeBoard(board)
	if err != nil {
		return err
	}
	switch strings.ToLower(strings.TrimSpace(rating)) {
	case "up":
		return nil
	case "down":
	default:
		return fmt.Errorf("rating %q 不在枚举内（up / down）", rating)
	}
	c := boardCtrl(b)
	if c == nil {
		// 没有可提醒的引擎（未就绪，或聊天 / 绘梦本来就不走这一套控制器）：如实
		// 报没送达，界面据此回退按钮，不假装已提醒。
		return fmt.Errorf("%s引擎未就绪，这条评价没有送达模型", mnemo.BoardLabel(b))
	}
	c.QueueMemory(memoryRateNote(mnemo.ExtractCitationNames(text)))
	return nil
}

// memoryRateNote 渲染点踩的尾部提示。
func memoryRateNote(names []string) string {
	if len(names) == 0 {
		return "The user marked your previous answer as “needs improvement”. " +
			"Re-read it, find what is wrong, and give an improved answer; ask the user directly if you need them to say what fell short."
	}
	quoted := make([]string, 0, len(names))
	for _, n := range names {
		quoted = append(quoted, "\""+n+"\"")
	}
	return fmt.Sprintf("The user marked your previous answer as “needs improvement”. It cited these saved memories: %s. "+
		"First decide whether the problem is in those memories: if it is, revise or forget them with the remember tool "+
		"(same name = update; the confirmation card still applies — the user decides); if not, re-read the answer itself and give an improved version. "+
		"Whether to file ai_feedback is your own call.", strings.Join(quoted, ", "))
}
