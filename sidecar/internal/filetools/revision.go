// revision.go — Revision CAS 修订原语（A3，dsh-ops revision 蒸馏，2026-11-10）。
//
// V4 源：internal/gaea/tool/builtin/revision.go（内联移植——read_file 尾标与
// edit_file/write_file 的 expected_revision 都依赖它，V5 简报「用到的内联」）。
//   - read_file 文本读成功时尾缀 `[revision sha256:<hex>]`（模型取修订值的来源）；
//   - 写族（write_file/edit_file）接受可选 `expected_revision`：
//     不传=零行为变化；"absent"=要求目标不存在（create-only）；64hex=要求当前
//     内容哈希相等。不匹配→REVISION_CONFLICT（带当前修订值，模型重读即自愈）。
//
// 防「基于陈旧读的写」（多执行体同树 stale-Edit，双会话合流坑在册）。
// TOCTOU 窗口如实记档：校验在 mutate 前一刻执行，进程内单线程 agent 循环下
// 窗口可忽略；跨进程竞争由 atomicWrite 原子发布兜底。
// 缝：V4 冲突走 tool.Failure{conflict} 结构化字段，旁车无消费方——裸 error
// 承载同一文案（wenxues 包 sessionFenceErr 同款缝）。
package filetools

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"os"
	"strings"
)

// RevisionAbsent expected_revision 的 create-only 哨兵值。
const RevisionAbsent = "absent"

// RevisionSHA256 计算文件原始字节的 SHA-256（读不到/目录→错误）。
func RevisionSHA256(path string) (string, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	return RevisionOfBytes(raw), nil
}

// RevisionOfBytes 字节哈希（读族校验与尾标同源）。
func RevisionOfBytes(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

// checkExpectedRevision CAS 校验。path 仅用于错误文案；current 为当前内容
// （不存在时 nil）；exists 报告目标当前是否存在。expected 语义见文件头注释。
//
// B2 失败即值：冲突前置拒绝（CAS 原子拒绝=写未发生，重读即自愈）。文案前缀保留。
func checkExpectedRevision(path string, current []byte, exists bool, expected string) error {
	if expected == "" {
		return nil
	}
	if expected == RevisionAbsent {
		if exists {
			return fmt.Errorf("REVISION_CONFLICT: %s 已存在（expected_revision=%q 要求 create-only）；先读现有内容再决定覆盖或换路径", path, expected)
		}
		return nil
	}
	// read_file 尾标打印的是「[revision sha256:<hex>]」，模型照抄带前缀的串（乃至
	// 整个尾标）是最自然的用法，此前一律判非法（2026-11-28 黄甲反馈，实测撞过
	// 一次）。归一到裸 hex 再校验。
	expected = strings.TrimPrefix(strings.TrimSpace(strings.Trim(strings.TrimSpace(expected), "[]")), "revision ")
	expected = strings.TrimSpace(strings.TrimPrefix(expected, "sha256:"))
	if len(expected) != 64 {
		return fmt.Errorf("expected_revision 非法（%q）：须为 64 位 sha256 hex（read_file 尾标 revision 取值）或 %q", expected, RevisionAbsent)
	}
	if !exists {
		return fmt.Errorf("REVISION_CONFLICT: %s 不存在（当前 revision=absent，传入 %s…）；如要新建请不传 expected_revision 或传 %q", path, expected[:12], RevisionAbsent)
	}
	actual := RevisionOfBytes(current)
	if actual != expected {
		return fmt.Errorf("REVISION_CONFLICT: %s 自读取后已被修改（期望 %s…，当前 %s…）；重读文件后再改", path, expected[:12], actual[:12])
	}
	return nil
}
