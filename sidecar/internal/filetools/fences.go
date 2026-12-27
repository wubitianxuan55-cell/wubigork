// fences.go — 读/写面围栏（凭据围栏 B1 + 会话件围栏）。
//
// V4 源：internal/gaea/tool/builtin/credential_fence.go 与 sessiondir_fence.go
//（内联移植；V4 冲突走 tool.Failure{denied} 结构化字段，旁车无消费方——裸
// error 承载同一文案，wenxues 包 sessionFenceErr 同款缝；会话件指引里 V4 专属
// 的 session_search/@会话 通道旁车没有，按 wenxues 同口径收缩为 bash head/tail
// 分页出口）。
//
// 凭据围栏（B1，dsh-ops credential-policy 蒸馏，2026-11-10）：结构化读面
// （read_file）对凭据形态路径 deny。bash 不围（归审批域，如实记档）；ls 不围
//（文件名非内容）。规则=目录段+名字双轨，大小写不敏感；刻意保守（office 文档
// 永不命中）。误拦代价=模型收到结构化指引转用户操作；漏拦代价=秘密进上下文
// ——按 fail-closed 取向。
//
// 会话件围栏（2026-11-16 实弹）：结构化读面对 .gaea/sessions/ 子树 deny。
// 会话历史是内部事件流——.jsonl 逐行巨大（211KB/100 行实锤），生啃必撞输出
// 预算截断，且混系统事件非可读会话原文。写侧对称面（2026-11-17 审查批2 刀2）：
// 写族不得借自由 path 参数落盘/改写会话历史。

package filetools

import (
	"fmt"
	"path/filepath"
	"strings"
)

// credentialDirSegments 目录段围栏（路径任一段命中即拦）。
var credentialDirSegments = map[string]bool{
	".ssh": true, ".aws": true, ".kube": true, ".gnupg": true,
	".docker": true, // config.json 含 registry 凭据
	".azure":  true,
}

// credentialDirSeqs 目录段序列围栏（连续段窗口命中）：复合路径凭据目录——键含
// 斜杠，单段规则永远够不着（2026-12-27 修复，V4 同病：~/.config/gcloud/ 下的
// 真实凭据此前不在围栏内）。Windows 的 gcloud SDK 凭据在 %APPDATA%\gcloud\。
var credentialDirSeqs = []struct {
	segs []string
	name string
}{
	{[]string{".config", "gcloud"}, ".config/gcloud/"},
	{[]string{"appdata", "roaming", "gcloud"}, "AppData/Roaming/gcloud/"},
}

// containsSegSeq 报告 segs 里是否存在一段连续窗口与 want 逐段相等（调用方保证
// segs 已小写归一）。
func containsSegSeq(segs, want []string) bool {
	if len(want) == 0 || len(want) > len(segs) {
		return false
	}
	for i := 0; i+len(want) <= len(segs); i++ {
		ok := true
		for j := range want {
			if segs[i+j] != want[j] {
				ok = false
				break
			}
		}
		if ok {
			return true
		}
	}
	return false
}

// credentialNameRules 名字围栏（base 名小写精确或后缀）。
var credentialNameExact = map[string]bool{
	".env": true, ".netrc": true, ".git-credentials": true,
	"id_rsa": true, "id_ed25519": true, "id_ecdsa": true, "id_dsa": true,
}

var credentialNameSuffixes = []string{
	".pem", ".key", ".pfx", ".p12", ".ppk", ".keystore",
}

// credentialFenceRule 报告路径命中的围栏规则；未命中返回 ("", false)。
func credentialFenceRule(p string) (string, bool) {
	p = strings.TrimPrefix(filepath.ToSlash(p), "/")
	if p == "" {
		return "", false
	}
	lower := strings.ToLower(p)
	segs := strings.Split(lower, "/")
	for _, seg := range segs {
		if credentialDirSegments[seg] {
			return "目录段 ." + strings.TrimPrefix(seg, ".") + "/", true
		}
		// .env 家族（.env / .env.local / .env.production）
		if seg == ".env" || strings.HasPrefix(seg, ".env.") {
			return "名字 " + seg, true
		}
	}
	// 段序列规则（连续段）：复合凭据目录（.config/gcloud、AppData/Roaming/gcloud）。
	for _, r := range credentialDirSeqs {
		if containsSegSeq(segs, r.segs) {
			return "目录段 " + r.name, true
		}
	}
	base := segs[len(segs)-1]
	if credentialNameExact[base] {
		return "名字 " + base, true
	}
	for _, suf := range credentialNameSuffixes {
		if strings.HasSuffix(base, suf) {
			return "后缀 " + suf, true
		}
	}
	return "", false
}

// credentialDenied 结构化拒绝（错误即值：模型收到可自愈指引）。围栏先于读取
// 生效；原样重试恒被拒故不可重试。文案前缀保留为兼容层。
func credentialDenied(toolName, p, rule string) error {
	return fmt.Errorf("CREDENTIAL_DENIED: 凭据围栏拒绝 %s 读取 %s（命中规则 %s）。"+
		"该文件疑似凭据/密钥，读取会把它带进对话上下文；如确需访问请用户自行操作或明确授权后调整围栏。", toolName, p, rule)
}

// SessionDirFenceRule 报告路径是否命中 .gaea/sessions/ 子树：段序列匹配
// （.gaea 段后紧跟 sessions 段），大小写不敏感，斜杠双形态归一。
func SessionDirFenceRule(p string) bool {
	lower := strings.ToLower(filepath.ToSlash(p))
	segs := strings.Split(strings.TrimPrefix(lower, "/"), "/")
	for i := 0; i+1 < len(segs); i++ {
		if segs[i] == ".gaea" && segs[i+1] == "sessions" {
			return true
		}
	}
	return false
}

// SessionDirDenied 结构化拒绝（错误即值+自愈指引）。围栏先于读取生效；
// 原样重试恒被拒故不可重试。
func SessionDirDenied(toolName, p string) error {
	return fmt.Errorf("SESSION_DENIED: 会话件围栏拒绝 %s 读取 %s。"+
		".gaea/sessions/ 下是引擎内部事件流（逐行巨大必撞输出预算截断，且混系统事件非可读会话原文）。"+
		"诊断确需原始件时用 bash head/tail 分页取窗口。", toolName, p)
}

// SessionDirDeniedWrite 写侧对称拒绝（V4 2026-11-17 审查批2 刀2，读侧
// SessionDirDenied 同源）：.gaea/sessions/ 是引擎内部事件流（只读资产），
// 不得借写族自由 path 参数落盘/改写——写改即污染会话历史。
func SessionDirDeniedWrite(toolName, p string) error {
	return fmt.Errorf("SESSION_DENIED: 会话件围栏拒绝 %s 写入 %s。"+
		".gaea/sessions/ 下是引擎内部事件流（写改即污染会话历史）。"+
		"正文与笔记落工作空间常规目录。", toolName, p)
}
