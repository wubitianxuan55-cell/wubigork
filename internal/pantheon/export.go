package pantheon

import (
	"fmt"
	"strings"
	"time"
)

func ExportMarkdown(session *Session) string {
	if session == nil {
		return ""
	}
	var b strings.Builder
	b.WriteString("# 众神殿议事录 · ")
	b.WriteString(session.Title)
	b.WriteString("\n\n")
	fmt.Fprintf(&b, "- 议事 ID：`%s`\n", session.ID)
	fmt.Fprintf(&b, "- 状态：%s\n", session.Status)
	fmt.Fprintf(&b, "- 创建：%s\n", formatMillis(session.CreatedAt))
	fmt.Fprintf(&b, "- 更新：%s\n", formatMillis(session.UpdatedAt))
	if session.Request.ParentSessionID != "" {
		fmt.Fprintf(
			&b,
			"- 父会话：`%s`（续议承接以简报为准，不继承全文）\n",
			session.Request.ParentSessionID,
		)
	}
	if session.Request.UntilConsensus {
		fmt.Fprintf(
			&b,
			"- 讨论模式：不限轮次，至全员一致（安全上限 %d 轮）\n- 实际轮次：%d\n",
			session.Request.Rounds,
			session.CurrentRound,
		)
	} else {
		fmt.Fprintf(&b, "- 讨论轮数：%d\n", session.Request.Rounds)
	}
	// 2026-10-31 裁决第二刀：路径标签入档；token/费用 harness 未暴露，
	// 缺失必须明示不可比，避免把耗时差异误读成成本结论。
	fmt.Fprintf(
		&b,
		"- 议事形态：%s\n- 议事路径：%s\n- 对照注记：费用未采集（harness 未暴露 token/费用事件）；耗时仅可同席自比\n\n",
		PresetLabel(session.Request.Preset),
		ProtocolLabel(session.Request.Protocol),
	)
	if session.Request.Workspace != "" {
		b.WriteString("## 议事工作空间\n\n")
		fmt.Fprintf(&b, "`%s`\n\n", session.Request.Workspace)
	}

	b.WriteString("## 议题\n\n")
	b.WriteString(session.Request.Topic)
	b.WriteString("\n\n")
	if session.Request.Context != "" {
		b.WriteString("### 背景与约束\n\n")
		b.WriteString(session.Request.Context)
		b.WriteString("\n\n")
	}
	if session.Request.SuccessCriteria != "" {
		b.WriteString("### 成功标准\n\n")
		b.WriteString(session.Request.SuccessCriteria)
		b.WriteString("\n\n")
	}
	if len(session.Request.Attachments) > 0 {
		b.WriteString("### 图片附件\n\n")
		for _, attachment := range session.Request.Attachments {
			fmt.Fprintf(&b, "- %s（%s，%dKB）\n", attachment.Name, attachment.MIME, (attachment.Size+1023)/1024)
		}
		b.WriteString("\n")
	}
	writeInputManifest(&b, session)

	b.WriteString("## 参与者\n\n")
	for _, p := range session.Participants {
		fmt.Fprintf(&b, "- %s（`%s`）：%s", p.Name, p.AgentID, p.Status)
		// 模型名在前（席位卡主标识），harness 版本随后；旧会话只有 Version。
		if p.Model != "" {
			fmt.Fprintf(&b, "，模型 %s", p.Model)
		}
		if p.Version != "" {
			fmt.Fprintf(&b, "，%s", p.Version)
		}
		if p.DurationMs > 0 {
			fmt.Fprintf(&b, "，%dms", p.DurationMs)
		}
		// 只读机制逐席入档，不写笼统的「已只读」（2026-10-31 裁决第三刀）。
		if runMode := seatRunMode(session, p.AgentID); runMode != "" {
			fmt.Fprintf(&b, "；只读经 %s", runMode)
		}
		if p.Error != "" {
			fmt.Fprintf(&b, "；%s", p.Error)
		}
		b.WriteString("\n")
	}
	b.WriteString("\n")
	writeEvaluationMetricsMarkdown(&b, session)

	if session.Verdict != nil {
		b.WriteString("## 讨论小结\n\n")
		if session.Verdict.Partial {
			b.WriteString("> ⚠ 本次小结不完整，必须结合原始发言人工复核。\n\n")
		}
		b.WriteString("### 综合建议\n\n")
		b.WriteString(session.Verdict.Recommendation)
		b.WriteString("\n\n")
		if session.Verdict.Summary != "" {
			b.WriteString("### 讨论概况\n\n")
			b.WriteString(session.Verdict.Summary)
			b.WriteString("\n\n")
		}
		writeList(&b, "适用条件", session.Verdict.Conditions)
		writeList(&b, "保留分歧", session.Verdict.Disagreements)
		writeList(&b, "开放问题与风险", session.Verdict.Risks)
		writeList(&b, "证据注记", session.Verdict.EvidenceNotes)
		writeCriteriaCoverageMarkdown(&b, session.Verdict.Coverage)
		writeProposedActionsMarkdown(&b, session.Verdict.ProposedActions)
		writeAttestationsMarkdown(&b, session.Attestations, session.VerdictRevisions)
		fmt.Fprintf(&b, "- 主持与汇总：%s\n\n", session.Verdict.Chairman)
	}
	if session.SignOff != nil {
		labels := map[string]string{
			"accepted": "确认小结", "needs_revision": "需继续讨论", "rejected": "暂不采纳",
		}
		b.WriteString("## 用户确认\n\n")
		fmt.Fprintf(&b, "- 决定：%s\n", labels[session.SignOff.Decision])
		fmt.Fprintf(&b, "- 时间：%s\n", formatMillis(session.SignOff.At))
		if session.SignOff.Note != "" {
			fmt.Fprintf(&b, "- 备注：%s\n", session.SignOff.Note)
		}
		if session.SignOff.VerdictSHA256 != "" {
			fmt.Fprintf(&b, "- 绑定小结版本：`sha256:%s`\n", session.SignOff.VerdictSHA256)
		}
		b.WriteString("\n")
	}

	writeIssueLedgerMarkdown(&b, session)
	b.WriteString("## 讨论时间线\n\n")
	for _, event := range session.Events {
		actor := ""
		if event.AgentID != "" {
			actor = " · " + event.AgentID
		}
		fmt.Fprintf(&b, "### %02d · %s%s\n\n", event.Seq, event.Phase, actor)
		fmt.Fprintf(&b, "%s\n\n", formatMillis(event.At))
		if event.Error != "" {
			fmt.Fprintf(&b, "**错误：** %s\n\n", event.Error)
		}
		if event.Text != "" {
			b.WriteString(event.Text)
			b.WriteString("\n\n")
		}
	}

	writeStopSignals(&b, session)
	writeBudgetSignals(&b, session)
	if len(session.Warnings) > 0 {
		b.WriteString("## 警示\n\n")
		for _, warning := range session.Warnings {
			b.WriteString("- ")
			b.WriteString(warning)
			b.WriteString("\n")
		}
	}
	b.WriteString("\n---\n\n")
	b.WriteString("> 本纪要保留多轮讨论与分歧，不等同于用户确认或外部事实保证。\n")
	return b.String()
}

func writeEvaluationMetricsMarkdown(b *strings.Builder, session *Session) {
	run := EvaluateSession(session)
	b.WriteString("## 运行度量（可复算）\n\n")
	fmt.Fprintf(b, "- 对照键：`%s`\n", run.CaseKey)
	fmt.Fprintf(b, "- 对照变体：%s\n", EvaluationVariantLabel(run.Variant))
	fmt.Fprintf(b, "- 实际轮次：%d / %d\n", run.ActualRounds, run.ExpectedRounds)
	fmt.Fprintf(b, "- Agent 调用：%d；重试：%d；错误：%d；工具开始：%d\n",
		run.CallCount, run.RetryCount, run.ErrorCount, run.ToolCallCount)
	fmt.Fprintf(b, "- 实际耗时：%s；调用耗时合计：%s\n",
		formatEvaluationDuration(run.WallDurationMs),
		formatEvaluationDuration(run.AgentDurationMs))
	fmt.Fprintf(b, "- 讨论陈词：%d；带证据句柄：%d；显式未核验陈述：%d\n",
		run.DiscussionCount, run.EvidenceHandledCount, run.UnverifiedMentions)
	fmt.Fprintf(b, "- 用户插话：%d；缺口席位：%d\n", run.UserNoteCount, run.GapCount)
	fmt.Fprintf(b, "- 分歧台账：%d；已撤回：%d；结案保留：%d\n",
		run.IssueCount, run.ResolvedIssueCount, run.DissentIssueCount)
	if run.AttestationCount > 0 {
		fmt.Fprintf(b, "- 独立确认：%d；未识别立场：%d\n",
			run.AttestationCount, run.UnknownAttestations)
	}
	fmt.Fprintf(b, "- Harness/模型版本：%s\n", formatRuntimeVersions(run.RuntimeVersions))
	if len(run.RunModes) > 0 {
		b.WriteString("- 本次实际运行方式：\n")
		for _, mode := range run.RunModes {
			fmt.Fprintf(b, "  - %s\n", mode)
		}
	}
	b.WriteString("- Token/费用：未采集，不能把耗时差当作成本结论\n\n")
}

// writeChairBlock 把 A1 派工与 E2 回执、E3 终局写进交付物。派工原本只存在
// session.json 里，人看不见；这里补上，且回执措辞与 UI/提示词一致：
// spoke = 已发言（未证明完成），不是已完成。
func writeChairBlock(b *strings.Builder, session *Session, contribution Contribution) {
	if len(contribution.ChairAssignments) == 0 && contribution.ChairDecision == nil {
		return
	}
	b.WriteString("\n\n**主席派工与终局**\n\n")
	if contribution.ChairDecision != nil {
		fmt.Fprintf(b, "- 终局：%s（%s）\n", contribution.ChairDecision.Status, contribution.ChairDecision.Detail)
	}
	receipts := chairAssignmentReceiptsForRound(session, contribution.Round)
	for _, assignment := range contribution.ChairAssignments {
		status := receiptStatusLabel(ReceiptPending)
		for _, receipt := range receipts {
			if receipt.AgentID == assignment.AgentID {
				status = receiptStatusLabel(receipt.Status)
				break
			}
		}
		fmt.Fprintf(b, "- %s → %s（%s）\n", assignment.AgentID, assignment.Instruction, status)
	}
}

// RenderFinalDocument produces the compact deliverable owned by the council
// chair. The full audit trail remains in ExportMarkdown/session.json; this file
// is the document users can read without replaying the discussion timeline.
func RenderFinalDocument(session *Session) string {
	if session == nil {
		return ""
	}
	var b strings.Builder
	b.WriteString("# ")
	b.WriteString(session.Title)
	b.WriteString("\n\n")
	// 2026-11-03 用户拍板：终止/中断也留草稿文档——已发表的论证不随终止丢弃，
	// 删除会话才是唯一清除方式。草稿身份在文档头明示，与终稿区分。
	if session.Status == StatusCancelled || session.Status == StatusInterrupted || session.Status == StatusFailed {
		b.WriteString("> 未收口草稿——讨论中止于终态前：以下为已发表的论证与机器汇编，未经主席提炼与用户签注\n\n")
	} else {
		b.WriteString("> 众神殿最终讨论文档\n\n")
	}
	b.WriteString("## 基本信息\n\n")
	fmt.Fprintf(&b, "- 议题：%s\n", session.Request.Topic)
	fmt.Fprintf(&b, "- 完成时间：%s\n", formatMillis(session.UpdatedAt))
	fmt.Fprintf(&b, "- 讨论轮次：%d\n", session.CurrentRound)
	fmt.Fprintf(&b, "- 议事形态：%s\n", PresetLabel(session.Request.Preset))
	fmt.Fprintf(&b, "- 议事路径：%s（费用未采集，耗时仅可同席自比）\n", ProtocolLabel(session.Request.Protocol))
	if session.Request.Workspace != "" {
		fmt.Fprintf(&b, "- 工作空间：`%s`\n", session.Request.Workspace)
	}
	if session.Request.ParentSessionID != "" {
		fmt.Fprintf(
			&b,
			"- 父会话：`%s`（续议承接以简报为准，不继承全文）\n",
			session.Request.ParentSessionID,
		)
	}
	if session.Verdict != nil {
		fmt.Fprintf(&b, "- 主持与汇总：%s\n", session.Verdict.Chairman)
	}
	b.WriteString("\n")

	if session.Verdict != nil {
		b.WriteString("## 最终建议\n\n")
		b.WriteString(session.Verdict.Recommendation)
		b.WriteString("\n\n")
		if session.Verdict.Partial {
			b.WriteString("> 注意：部分参与者未返回有效观点，本结论需结合原始发言复核。\n\n")
		}
		if session.Verdict.Summary != "" {
			b.WriteString("## 讨论结论\n\n")
			b.WriteString(session.Verdict.Summary)
			b.WriteString("\n\n")
		}
		writeList(&b, "适用条件", session.Verdict.Conditions)
		writeList(&b, "保留分歧", session.Verdict.Disagreements)
		writeList(&b, "风险与开放问题", session.Verdict.Risks)
		writeList(&b, "证据依据", session.Verdict.EvidenceNotes)
		writeProposedActionsMarkdown(&b, session.Verdict.ProposedActions)
		writeAttestationsMarkdown(&b, session.Attestations, session.VerdictRevisions)
	}

	b.WriteString("## 参与者\n\n")
	for _, participant := range session.Participants {
		fmt.Fprintf(&b, "- %s（`%s`）：%s\n", participant.Name, participant.AgentID, participant.Status)
	}
	b.WriteString("\n## 各席观点\n\n")
	for _, contribution := range session.Contributions {
		if contribution.Phase == PhaseSynthesis {
			continue
		}
		if contribution.DurationMs > 0 {
			fmt.Fprintf(
				&b,
				"### 第 %d 轮 · %s（耗时 %.1fs）\n\n",
				contribution.Round, contribution.AgentName, float64(contribution.DurationMs)/1000,
			)
		} else {
			fmt.Fprintf(&b, "### 第 %d 轮 · %s\n\n", contribution.Round, contribution.AgentName)
		}
		if contribution.RunMode != "" {
			fmt.Fprintf(&b, "_运行方式：%s_\n\n", contribution.RunMode)
		}
		if contribution.PromptSha256 != "" {
			fmt.Fprintf(&b, "_任务书快照：sha256:%s · %d 字_\n\n", contribution.PromptSha256, contribution.PromptRunes)
		}
		writeDiscussionActionMarkdown(&b, contribution)
		b.WriteString(contribution.Content)
		if contribution.ToolEvidence != nil {
			fmt.Fprintf(&b, "\n\n> %s\n", toolEvidenceLine(contribution.ToolEvidence))
			if note := evidenceMismatchNote(contribution.ToolEvidence, contribution.Content); note != "" {
				fmt.Fprintf(&b, "> ⚠ %s\n", note)
			}
		}
		if contribution.Consensus != "" {
			// The protocol line was stripped from the body; write the signal
			// back so the deliverable carries the stop evidence.
			fmt.Fprintf(&b, "\n\n> 共识状态：%s（协议行提取）\n", consensusLabel(contribution.Consensus))
		}
		if contribution.Phase == PhaseModeration {
			writeChairBlock(&b, session, contribution)
		}
		b.WriteString("\n\n")
	}

	if session.SignOff != nil {
		labels := map[string]string{
			"accepted": "确认小结", "needs_revision": "需继续讨论", "rejected": "暂不采纳",
		}
		b.WriteString("## 用户确认\n\n")
		fmt.Fprintf(&b, "- 决定：%s\n", labels[session.SignOff.Decision])
		fmt.Fprintf(&b, "- 时间：%s\n", formatMillis(session.SignOff.At))
		if session.SignOff.Note != "" {
			fmt.Fprintf(&b, "- 备注：%s\n", session.SignOff.Note)
		}
		if session.SignOff.VerdictSHA256 != "" {
			fmt.Fprintf(&b, "- 绑定小结版本：`sha256:%s`\n", session.SignOff.VerdictSHA256)
		}
		b.WriteString("\n")
	}
	if len(session.Warnings) > 0 {
		b.WriteString("## 运行警示\n\n")
		for _, warning := range session.Warnings {
			fmt.Fprintf(&b, "- %s\n", warning)
		}
		b.WriteString("\n")
	}
	b.WriteString("---\n\n")
	b.WriteString("> 本文档由主持人根据各席公开观点整理，不等同于用户确认、专业意见或外部事实保证。\n")
	return b.String()
}

// writeStopSignals makes the stop condition auditable: why the council stopped
// and what each seat actually signalled in the final round — including seats
// that went absent or never declared a signal. Without this section, consensus
// lines stripped from the body leave no human-readable trace of the stop
// decision (2026-10-31 裁决第一刀).
func writeStopSignals(b *strings.Builder, session *Session) {
	if !session.Request.UntilConsensus {
		return
	}
	consensusRound := 0
	didStopRound := 0
	for _, event := range session.Events {
		if event.Kind == EventConsensus && event.Round > consensusRound {
			consensusRound = event.Round
		}
		if event.Kind == EventDIDStop && event.Round > didStopRound {
			didStopRound = event.Round
		}
	}
	b.WriteString("## 停止信号\n\n")
	if consensusRound > 0 {
		fmt.Fprintf(b, "- 结果：第 %d 轮达成全员一致，提前停止\n", consensusRound)
	} else if didStopRound > 0 {
		fmt.Fprintf(b, "- 结果：第 %d 轮后没有新的可执行核验动作（DID），停止追加轮次\n", didStopRound)
	} else if budgetRound := budgetStopRound(session); budgetRound > 0 {
		fmt.Fprintf(b, "- 结果：第 %d 轮后触发整场预算收口，未达成全员一致，停止追加轮次\n", budgetRound)
	} else {
		fmt.Fprintf(b, "- 结果：达到安全上限 %d 轮，未达成全员一致\n", session.Request.Rounds)
	}
	for _, event := range session.Events {
		switch event.Kind {
		case EventDIDUsed:
			if event.Text != "" {
				fmt.Fprintf(b, "- DID：%s\n", event.Text)
			}
		case EventDIDStop:
			if event.Text != "" {
				fmt.Fprintf(b, "- 停止判断：%s\n", event.Text)
			}
		}
	}
	lastRound := session.CurrentRound
	if lastRound <= 0 {
		for _, c := range session.Contributions {
			if c.Round > lastRound {
				lastRound = c.Round
			}
		}
	}
	signals := make(map[string]string)
	for _, c := range session.Contributions {
		if c.Round == lastRound {
			signals[c.AgentID] = c.Consensus
		}
	}
	if len(signals) > 0 {
		entries := make([]string, 0, len(session.Participants))
		for _, p := range session.Participants {
			signal, ok := signals[p.AgentID]
			switch {
			case !ok:
				entries = append(entries, p.AgentID+"=缺席")
			case signal == "":
				entries = append(entries, p.AgentID+"=未声明")
			default:
				entries = append(entries, p.AgentID+"="+consensusLabel(signal))
			}
		}
		if len(entries) > 0 {
			fmt.Fprintf(b, "- 末轮（第 %d 轮）各席：%s\n", lastRound, strings.Join(entries, "；"))
		}
	}
	writeIssueLedgerMarkdown(b, session)
	b.WriteString("\n")
}

func writeIssueLedgerMarkdown(b *strings.Builder, session *Session) {
	// 分歧台账导出（2026-11-03 V2 P1/R2）：resolved 写明撤回轮次，dissent
	// 永久保留；质疑目标、回应结论与响应证据同条入档，收口不等于消灭分歧。
	if session == nil || len(session.Issues) == 0 {
		return
	}
	reviews := make(map[string]IssueReview, len(session.Issues))
	if session.Verdict != nil {
		for _, review := range session.Verdict.IssueReviews {
			reviews[review.IssueID] = review
		}
	}
	b.WriteString("\n### 分歧台账\n\n")
	for _, issue := range session.Issues {
		switch issue.Status {
		case "resolved":
			fmt.Fprintf(b, "- %s（第 %d 轮 %s 提出）：%s —— 已于第 %d 轮撤回\n",
				issue.ID, issue.Round, issue.AgentName, issue.Summary, issue.ResolvedIn)
		case "dissent":
			fmt.Fprintf(b, "- %s（第 %d 轮 %s 提出）：%s —— 保留异议至收口\n",
				issue.ID, issue.Round, issue.AgentName, issue.Summary)
		default:
			fmt.Fprintf(b, "- %s（第 %d 轮 %s 提出）：%s —— %s\n",
				issue.ID, issue.Round, issue.AgentName, issue.Summary, issue.Status)
		}
		writeIssueAuditField(b, "来源", issueOriginLabel(issue.Origin))
		writeIssueAuditField(b, "目标贡献", issue.TargetContributionID)
		writeIssueAuditField(b, "被挑战命题", issue.ChallengedClaim)
		writeIssueAuditField(b, "主张方", issueSideNames(issue.ClaimAgentNames, "未定位"))
		writeIssueAuditField(b, "异议方", issueSideNames(issue.DissentAgentNames, issue.AgentName))
		writeIssueAuditField(b, "分歧依据", issue.Evidence)
		writeIssueAuditField(b, "回应结论", responseVerdictLabel(issue.ResponseVerdict))
		writeIssueAuditField(b, "回应证据", issue.ResponseEvidence)
		writeIssueAuditField(b, "翻转条件", issue.FlipCondition)
		writeIssueAuditField(b, "下一步核验", issue.Verification)
		if issue.Status == "resolved" {
			writeIssueAuditField(b, "撤回依据", issue.ResolutionEvidence)
		}
		writeIssueAuditField(b, "去向", issue.Disposition)
		if review, ok := reviews[issue.ID]; ok {
			writeIssueAuditField(b, "主席审阅", issueReviewLabel(review.Outcome)+"："+review.Reason)
			if review.Evidence != "" {
				writeIssueAuditField(b, "审阅证据", review.Evidence)
			}
		}
	}
}

func writeDiscussionActionMarkdown(b *strings.Builder, contribution Contribution) {
	if contribution.DiscussionAct == "" &&
		contribution.TargetContributionID == "" &&
		contribution.ResponseVerdict == "" {
		return
	}
	parts := make([]string, 0, 5)
	if contribution.DiscussionAct != "" {
		parts = append(parts, "动作："+discussionActLabel(contribution.DiscussionAct))
	}
	if contribution.TargetContributionID != "" {
		parts = append(parts, "目标贡献："+contribution.TargetContributionID)
	}
	if contribution.TargetIssueID != "" {
		parts = append(parts, "目标分歧："+contribution.TargetIssueID)
	}
	if contribution.ChallengedClaim != "" {
		parts = append(parts, "被挑战命题："+trimRunes(contribution.ChallengedClaim, 200))
	}
	if contribution.ResponseVerdict != "" {
		parts = append(parts, "回应结论："+responseVerdictLabel(contribution.ResponseVerdict))
	}
	fmt.Fprintf(b, "> %s\n\n", strings.Join(parts, "；"))
}

func issueOriginLabel(origin string) string {
	switch origin {
	case "challenge":
		return "定向质疑"
	case "residual":
		return "剩余分歧"
	case "user":
		return "用户插话"
	default:
		return origin
	}
}

func issueReviewLabel(outcome string) string {
	switch outcome {
	case "resolved":
		return "建议撤回"
	case "retain":
		return "建议保留"
	case "user_decision":
		return "交用户裁决"
	case "needs_verification":
		return "先补核验"
	default:
		return outcome
	}
}

func writeIssueAuditField(b *strings.Builder, label, value string) {
	value = strings.TrimSpace(value)
	if value == "" {
		value = "未提供"
	}
	fmt.Fprintf(b, "  - %s：%s\n", label, value)
}

// writeInputManifest prints the start-time input snapshot: brief evidence and
// attachment files with their sha256, so re-runs and path comparisons can
// detect material drift (2026-10-31 裁决第三刀).
func writeInputManifest(b *strings.Builder, session *Session) {
	if len(session.InputManifest) == 0 {
		return
	}
	b.WriteString("### 材料快照（开始时哈希）\n\n")
	for _, digest := range session.InputManifest {
		kind := "材料"
		if digest.Kind == "attachment" {
			kind = "附件"
		}
		if digest.Error != "" {
			fmt.Fprintf(b, "- %s · %s：%s\n", kind, digest.Name, digest.Error)
			continue
		}
		fmt.Fprintf(b, "- %s · %s：`sha256:%s`（%d 字节）", kind, digest.Name, digest.SHA256, digest.Size)
		if digest.Path != "" {
			fmt.Fprintf(b, " `%s`", digest.Path)
		}
		b.WriteString("\n")
	}
	b.WriteString("\n")
}

// seatRunMode finds the read-only mechanism recorded for a seat's calls.
func seatRunMode(session *Session, agentID string) string {
	for _, contribution := range session.Contributions {
		if contribution.AgentID == agentID && contribution.RunMode != "" {
			return contribution.RunMode
		}
	}
	return ""
}

func writeList(b *strings.Builder, title string, items []string) {
	if len(items) == 0 {
		return
	}
	b.WriteString("### ")
	b.WriteString(title)
	b.WriteString("\n\n")
	for _, item := range items {
		b.WriteString("- ")
		b.WriteString(item)
		b.WriteString("\n")
	}
	b.WriteString("\n")
}

// writeCriteriaCoverageMarkdown 渲染成功标准覆盖面核对（2026-11-16 覆盖面
// 刀）：逐条列出回应情况，unaddressed/partial 前置标记，漏项在交付物里可见。
func writeCriteriaCoverageMarkdown(b *strings.Builder, coverage []CriteriaCoverage) {
	if len(coverage) == 0 {
		return
	}
	b.WriteString("### 成功标准覆盖\n\n")
	labels := map[string]string{
		"addressed":   "已回应",
		"partial":     "部分回应",
		"unaddressed": "未回应",
	}
	for _, item := range coverage {
		label := labels[item.Status]
		if label == "" {
			label = item.Status
		}
		fmt.Fprintf(b, "- **[%s]** %s\n", label, item.Criterion)
		if item.Note != "" {
			writeIssueAuditField(b, "说明", item.Note)
		}
	}
	b.WriteString("\n")
}

func writeProposedActionsMarkdown(b *strings.Builder, actions []ProposedAction) {
	if len(actions) == 0 {
		return
	}
	b.WriteString("### 行动提案（只读）\n\n")
	for _, action := range actions {
		fmt.Fprintf(b, "- **%s**：%s\n", action.ID, action.Action)
		writeIssueAuditField(b, "理由", action.Rationale)
		writeIssueAuditField(b, "依赖", strings.Join(action.DependsOn, "、"))
		writeIssueAuditField(b, "验收证据", action.AcceptanceEvidence)
		writeIssueAuditField(b, "建议负责人", action.SuggestedOwner)
		writeIssueAuditField(b, "风险", action.Risk)
	}
	b.WriteString("\n> 行动提案未执行，须由用户签注后再决定是否进入独立执行模式。\n\n")
}

func writeAttestationsMarkdown(b *strings.Builder, attestations []Attestation, revisions []VerdictRevision) {
	if len(attestations) > 0 {
		b.WriteString("### 独立确认\n\n")
		for _, attestation := range attestations {
			fmt.Fprintf(b, "- **%s · %s**：%s\n",
				attestation.AgentName,
				attestationPositionLabel(attestation.Position),
				firstNonEmpty(attestation.Reason, attestation.Error, "未提供理由"))
			writeIssueAuditField(b, "条件", strings.Join(attestation.Conditions, "；"))
			writeIssueAuditField(b, "相关分歧", strings.Join(attestation.IssueIDs, "、"))
			if attestation.VerdictSHA256 != "" {
				writeIssueAuditField(b, "绑定小结", "sha256:"+attestation.VerdictSHA256)
			}
		}
		b.WriteString("\n")
	}
	if len(revisions) == 0 {
		return
	}
	b.WriteString("### 修订历史\n\n")
	for _, revision := range revisions {
		fmt.Fprintf(b, "- 原版本 `sha256:%s`：%s\n", revision.SHA256, revision.Reason)
		writeIssueAuditField(b, "原建议", revision.Verdict.Recommendation)
	}
	b.WriteString("\n")
}

func formatMillis(ms int64) string {
	if ms <= 0 {
		return "未知"
	}
	return time.UnixMilli(ms).Format("2006-01-02 15:04:05")
}
