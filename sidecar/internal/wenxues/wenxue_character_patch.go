package wenxues

// wenxue_character_patch 角色卡增量修订（W3 fbmyd6xamp-0）：角色卡此前只有
// 整卡覆写（wenxue_character_write），改一句口头禅也要整卡重发。语义照
// wenxue_chapter_patch：expectedRevision 守卫基线（不符拒，报错回显完整 64 位
// ——W6 fbmydb3900-0 同口径，不截断）、old 须恰好命中一次（多处命中传
// replace_all=true，零命中如实拒）、wenxueWriteFileAtomic 原子写、不归档
// （增量修订非覆盖重写，revision 守卫护住基线，同 chapter_patch）。

import (
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"
	"unicode/utf8"
)

func wenxueCharacterPatchTool() *wenxueTool {
	const name = "wenxue_character_patch"
	return &wenxueTool{
		name:     name,
		desc:     "角色卡增量修订：expectedRevision（当前卡面 sha256，从 wenxue_character_read 回执 revision 字段取）守卫基线，edits 按 old/new 片段替换（不必整行；old 须唯一命中，多处命中传 replace_all=true，零命中如实拒绝）。dry_run=true 只出 diff 预演不落盘。min_hanzi/max_hanzi 改后卡文字数硬门禁（可选复检）。回执带逐条 diff/新 revision/hanzi 口径。小改免整卡重发；改前先 wenxue_character_read 拿 revision。",
		schema:   `{"type":"object","properties":{"book":{"type":"string","description":"书目录（可选）：绝对路径，或书库根 C:/AI/tuwen 下的子目录名；缺省=书库根本身。多书并存时指定本次操作的书"},"name":{"type":"string","description":"角色名（path 缺省时按名定位，同 wenxue_character_read 的四级匹配）"},"path":{"type":"string","description":"角色卡相对路径（优先）"},"expectedRevision":{"type":"string","description":"必填：当前卡面 sha256（wenxue_character_read 回执 revision 字段）；与磁盘不符拒绝（报错回显完整 64 位）——防基于旧卡打补丁"},"edits":{"type":"array","items":{"type":"object","properties":{"old":{"type":"string","description":"待替换片段（卡面字面子串，须唯一命中；含换行按字面）"},"new":{"type":"string","description":"替换为（可为空串=删除）"},"replace_all":{"type":"boolean","description":"old 多处命中时全部替换（缺省 false=仅唯一命中才动手）"}},"required":["old","new"]},"description":"修订清单（1~20 条，按序应用）"},"dry_run":{"type":"boolean","description":"只预演：出逐条 diff 与改后字数，不落盘"},"min_hanzi":{"type":"integer","description":"改后卡文字数硬门禁下限（纯汉字，可选复检）；min 不得大于 max（矛盾即拒，含 dry_run）"},"max_hanzi":{"type":"integer","description":"改后卡文字数硬门禁上限（纯汉字，可选复检）"}},"required":["expectedRevision","edits"],"additionalProperties":false}`,
		readOnly: false,
		run: func(args json.RawMessage) (string, error) {
			var in struct {
				Name             string `json:"name"`
				Path             string `json:"path"`
				ExpectedRevision string `json:"expectedRevision"`
				Edits            []struct {
					Old        string `json:"old"`
					New        string `json:"new"`
					ReplaceAll bool   `json:"replace_all"`
				} `json:"edits"`
				DryRun   bool `json:"dry_run"`
				MinHanzi int  `json:"min_hanzi"`
				MaxHanzi int  `json:"max_hanzi"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return "", err
			}
			if len(in.Edits) == 0 || len(in.Edits) > 20 {
				return "", fmt.Errorf("edits 需 1~20 条，收到 %d", len(in.Edits))
			}
			// min/max 配置矛盾即拒（同 chapter_write/chapter_patch，dry_run 同拒）。
			if err := wenxueHanziBoundsCheck("wenxue_character_patch", in.MinHanzi, in.MaxHanzi); err != nil {
				return "", err
			}
			if strings.TrimSpace(in.ExpectedRevision) == "" {
				return "", fmt.Errorf("expectedRevision 必填（防基于旧卡打补丁）——先 wenxue_character_read 取 revision")
			}
			root := workRoot()
			rel := filepath.ToSlash(strings.TrimSpace(in.Path))
			if rel == "" {
				resolved, rerr := wenxueResolveCharacterCard(root, in.Name)
				if rerr != nil {
					return "", rerr
				}
				rel = resolved
			}
			body, _, err := wenxueReadBody(root, rel)
			if err != nil {
				return "", err
			}
			curRev := wenxueRevision(body)
			if curRev != strings.TrimSpace(in.ExpectedRevision) {
				// W6 fbmydb3900-0 同口径：revision 是 64 位 sha256，报错回显完整
				// 64 位（磁盘值与传入值），截断没法核对是不是拿错了卡。
				return "", fmt.Errorf("expectedRevision 与磁盘不符（磁盘 %s，传入 %s）——卡面已被改过，先重新读取再打补丁", curRev, strings.TrimSpace(in.ExpectedRevision))
			}
			abs, aerr := wxResolve(root, rel)
			if aerr != nil {
				return "", aerr
			}
			if ferr := wenxueWriteFence("wenxue_character_patch", abs); ferr != nil {
				return "", ferr
			}
			// 逐条应用（渐进打在 working 上，任一条未命中即整批拒绝——原子语义
			// 与 wenxue_chapter_patch 一致，无副作用）。
			working := body
			type diffRow struct {
				Old  string `json:"old"`
				New  string `json:"new"`
				Hits int    `json:"hits"`
			}
			diffs := make([]diffRow, 0, len(in.Edits))
			for i, e := range in.Edits {
				if strings.TrimSpace(e.Old) == "" {
					return "", fmt.Errorf("edits[%d].old 为空", i)
				}
				hits := strings.Count(working, e.Old)
				if hits == 0 {
					return "", fmt.Errorf("edits[%d].old 未命中（卡面可能已被改过——重读 revision 后重试）：%s", i, wenxueClip(e.Old, 60))
				}
				if hits > 1 && !e.ReplaceAll {
					return "", fmt.Errorf("edits[%d].old 命中 %d 处（须唯一，或传 replace_all=true）：%s", i, hits, wenxueClip(e.Old, 60))
				}
				if e.ReplaceAll {
					working = strings.ReplaceAll(working, e.Old, e.New)
				} else {
					working = strings.Replace(working, e.Old, e.New, 1)
				}
				diffs = append(diffs, diffRow{Old: wenxueClip(e.Old, 120), New: wenxueClip(e.New, 120), Hits: hits})
			}
			// 门禁复检（改后口径，可选）。干跑不吃硬拒（同 chapter_write W-08）
			// ——状态进回执 gateFail，正式补丁照旧拒。
			hz := wenxueCountHanzi(working)
			if !in.DryRun && (in.MinHanzi > 0 || in.MaxHanzi > 0) {
				if err := wenxueHanziGate("wenxue_character_patch", working, in.MinHanzi, in.MaxHanzi); err != nil {
					return "", err
				}
			}
			// 回执 name=卡面显示名（首行一级标题优先，缺省文件名 stem——与
			// wenxue_character_list 同口径；请求名可能按 stem 定位，未必是盘上名）。
			cardName := strings.TrimSuffix(filepath.Base(abs), filepath.Ext(abs))
			if line := wenxueFirstLine(working); strings.HasPrefix(line, "# ") {
				cardName = strings.TrimSpace(strings.TrimPrefix(line, "# "))
			}
			out := map[string]any{
				"dryRun": in.DryRun, "path": rel, "name": cardName,
				"applied": len(diffs), "diff": diffs,
				"revision":      wenxueRevision(working),
				"hanzi":         hz,
				"hanziBody":     wenxueCountHanzi(wenxueBodyOnly(working)),
				"nonSpaceChars": wenxueCountWords(working),
				"contentChars":  utf8.RuneCountInString(working),
				"wordCountRule": wenxueWordCountRule,
			}
			if g, _, gateOk := wenxueHanziGateText(hz, in.MinHanzi, in.MaxHanzi, 0, true); g != "" {
				out["hanziGate"] = g
				if !gateOk {
					out["gateFail"] = true
				}
			}
			if in.DryRun {
				return wenxueJSON(out)
			}
			if werr := wenxueWriteFileAtomic(abs, []byte(working)); werr != nil {
				return "", werr
			}
			out["patched"] = true
			out["absPath"] = abs
			return wenxueJSON(out)
		},
	}
}
