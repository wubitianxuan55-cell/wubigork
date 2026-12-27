// movefile.go — move_file（2026-12-27 夜间自进化批：V4 movefile.go 移植，对比
// 文档 docs/gaea-v4-tool-parity-2026-12-27.md ★ 唯一移植件）。造价/方案屏蔽上游
// 文件四件后补上的移动/改名口：跨卷 rename 失败回退复制+删源；目标被 WPS/Excel
// 占用时预检点名并给处置提示；覆盖 Office 交付件留上一版快照（工作区 .gaea/
// versions/）。V4 的 evidence.RecordChange / tool.Failure 结构化失败信封 /
// confine 写域限定按旁车口径不迁（evidence 接口不同；路径纪律靠绝对路径建议
// 与 resolveIn 锚；结构化失败信封改裸 error 带指引——editfile 同款）。
package filetools

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"unicode/utf8"
)

type MoveFileTool struct{ workDir string }

func NewMoveFileTool(workDir string) *MoveFileTool {
	return &MoveFileTool{workDir: workDir}
}

func (MoveFileTool) Name() string { return "move_file" }

func (MoveFileTool) Description() string {
	return "Move or rename a file. Creates the destination's parent directories as needed. Fails when the destination exists unless overwrite:true is passed. Works across volumes (falls back to copy+remove when rename can't). 覆盖的是正式交付面的 Office 件（docx/xlsx/pptx）时，旧文件会留一份快照到 .gaea/versions/ 下（按原相对路径分目录、文件名是旧文件的修改时间），回执给快照路径——同名文件反复交付也有版本可回退。"
}

func (MoveFileTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "source":{"type":"string","description":"Path of the file to move（建议绝对路径；系统临时目录内的源允许移入工作区）"},
  "destination":{"type":"string","description":"New path for the file（建议绝对路径）"},
  "overwrite":{"type":"boolean","description":"Replace the destination if it exists (default false)"}
},
"required":["source","destination"]
}`)
}

func (MoveFileTool) ReadOnly() bool { return false }

func (m MoveFileTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Source      string `json:"source"`
		Destination string `json:"destination"`
		Overwrite   bool   `json:"overwrite"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("invalid args: %w", err)
	}
	if p.Source == "" {
		return "", fmt.Errorf("source is required")
	}
	if p.Destination == "" {
		return "", fmt.Errorf("destination is required")
	}
	src, err := resolvePath(m.workDir, p.Source)
	if err != nil {
		return "", fmt.Errorf("move: source: %w", err)
	}
	dst, err := resolvePath(m.workDir, p.Destination)
	if err != nil {
		return "", fmt.Errorf("move: destination: %w", err)
	}
	// 会话件围栏写侧对称面（V4 经 confine 对写族三件统一拦；V5 write_file /
	// edit_file 都在，move 漏了——2026-12-27 审计补齐：源与目标两头都拦，
	// 否则会话历史可以被搬走或被垃圾覆盖）。
	if SessionDirFenceRule(src) {
		return "", SessionDirDeniedWrite("move_file", src)
	}
	if SessionDirFenceRule(dst) {
		return "", SessionDirDeniedWrite("move_file", dst)
	}
	// 源在系统临时目录时不按越界处理（V4 铜陵反馈 #2：办公技能的合规落盘指引
	// 就是「脚本先落系统临时目录 → move_file 移入正式名」——向工作区内 move 是
	// 「发布」不是越界写；V5 旁车无写域 confine，方向性靠调用方自觉）。
	srcFi, err := os.Stat(src)
	if err != nil {
		return "", fmt.Errorf("move %s: source not found: %w", src, err)
	}
	if !srcFi.Mode().IsRegular() {
		return "", fmt.Errorf("move %s: source is not a regular file (directories are not supported)", src)
	}
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return "", fmt.Errorf("mkdir %s: %w", filepath.Dir(dst), err)
	}
	snapshotted := ""
	if dstFi, err := os.Lstat(dst); err == nil {
		if dstFi.IsDir() {
			return "", fmt.Errorf("move %s: destination %s is a directory", src, dst)
		}
		if !p.Overwrite {
			return "", fmt.Errorf("move %s: destination %s already exists (pass overwrite:true to replace it)", src, dst)
		}
		// 占用预检（V4 旺平 #5）：用户开着交付表时这里必然失败——WPS/Excel 打开
		// 文档时拒绝写共享，试开写句柄即可提前点名。
		if err := probeNotOccupied(dst); err != nil {
			return "", err
		}
		// 覆盖正式名下的 Office 交付件前留一份上一版（V4 AI 反馈 #4）：留不下
		// 快照不拦覆盖——交付是主事，快照是附带。
		kept, kerr := snapshotDurable(dst, dstFi)
		if kerr != nil {
			fmt.Fprintf(os.Stderr, "move_file: 上一版快照没留下 dst=%s error=%v\n", dst, kerr)
		}
		if err := os.Remove(dst); err != nil {
			return "", fmt.Errorf("move %s: replace existing destination %s: %w%s", src, dst, err, occupiedHintFor(err))
		}
		snapshotted = kept
	}
	if err := os.Rename(src, dst); err != nil {
		// Rename fails across volumes (EXDEV) and in a few other cases —
		// fall back to copy+remove so a move still happens.
		if copyErr := copyFileContents(src, dst, srcFi.Mode().Perm()); copyErr != nil {
			return "", fmt.Errorf("move %s → %s: rename: %v; copy fallback: %w%s", src, dst, err, copyErr, occupiedHintFor(err, copyErr))
		}
		if rmErr := os.Remove(src); rmErr != nil {
			// D3 失败即值（V4 dsh-ops 蒸馏）：目标已完整写出、源未删——副作用已
			// 发生（applied），盲目重试 move 会 No such file/重复复制。
			next := "目标已完整写出、源未删：先核实目标内容，再决定手动删源或视为完成"
			if occupiedHintFor(rmErr) != "" {
				next = "源文件被占用（多半在 WPS/Excel 里开着）：目标已完整写出；关掉占用进程后删源，或视为完成"
			}
			return "", fmt.Errorf("move %s → %s: copied but could not remove source: %w%s——%s", src, dst, rmErr, occupiedHintFor(rmErr), next)
		}
	}
	if snapshotted == "" {
		return fmt.Sprintf("moved %s → %s", src, dst), nil
	}
	return fmt.Sprintf("moved %s → %s\n上一版已留快照：%s（覆盖前的旧文件；要回退就把它 move_file 回原路径）", src, dst, snapshotted), nil
}

// snapshotDurable move 覆盖正式交付面的 Office 件（docx/xlsx/pptx）前，把旧
// 文件留一份到 <目标所在盘符可见的根>/.gaea/versions/<去扩展名相对路径>/<旧
// 文件修改时间>.<扩展名>。V5 旁车不知道会话工作区根（MCP cwd 坑），这里以
// 目标文件所在目录向上找最近的 .gaea/ 标记定位版本树；找不到标记（临时目录/
// 系统盘散件）不留。返回快照的绝对路径。
func snapshotDurable(dst string, fi os.FileInfo) (string, error) {
	ext := strings.ToLower(filepath.Ext(dst))
	switch ext {
	case ".docx", ".xlsx", ".pptx":
	default:
		return "", nil // 只给正式交付面的 Office 件留版本
	}
	// 向上最多 6 层找 .gaea/ 目录标记（会话工作区标志）。
	marker := ""
	dir := filepath.Dir(dst)
	for i := 0; i < 6; i++ {
		if fi, err := os.Stat(filepath.Join(dir, ".gaea")); err == nil && fi.IsDir() {
			marker = dir
			break
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	if marker == "" {
		return "", nil
	}
	rel, err := filepath.Rel(marker, dst)
	if err != nil || strings.HasPrefix(rel, "..") {
		return "", nil
	}
	// 过程件不留版本（V4 PublishExempt：.gaea/work/ 过程目录、_draft/_probe 段、
	// 名字带草稿/临时/test/tmp 等字样）——2026-12-27 审计：V5 漏了这条，
	// 覆盖 .gaea/work/draft.xlsx 会在 .gaea/versions/.gaea/work/ 下镜像出快照。
	if moveSnapshotExempt(rel) {
		return "", nil
	}
	vdir := filepath.Join(marker, ".gaea", "versions", strings.TrimSuffix(rel, ext))
	if err := os.MkdirAll(vdir, 0o755); err != nil {
		return "", err
	}
	stamp := fi.ModTime().Format("20060102-150405")
	snap := filepath.Join(vdir, stamp+ext)
	for i := 2; ; i++ {
		if _, err := os.Lstat(snap); os.IsNotExist(err) {
			break
		}
		snap = filepath.Join(vdir, fmt.Sprintf("%s-%d%s", stamp, i, ext))
	}
	if err := copyFileContents(dst, snap, fi.Mode().Perm()); err != nil {
		return "", err
	}
	_ = os.Chtimes(snap, fi.ModTime(), fi.ModTime())
	return snap, nil
}

// moveSnapshotExempt 过程件豁免面（V4 publishguard.go PublishExempt 的判定
// 内核，逐字口径：路径段 _draft/_probe、.gaea/work/、文件名含草稿/临时/probe/
// test/tmp/draft 字样）。
var moveExemptNameTokens = []string{"probe", "test", "tmp", "draft", "草稿", "临时"}

func moveSnapshotExempt(relPath string) bool {
	rel := strings.ToLower(filepath.ToSlash(relPath))
	segs := strings.Split(rel, "/")
	for i, seg := range segs {
		switch seg {
		case "_draft", "_probe":
			return true
		case ".gaea":
			if i+1 < len(segs) && segs[i+1] == "work" {
				return true
			}
		}
	}
	base := rel
	if i := strings.LastIndex(rel, "/"); i >= 0 {
		base = rel[i+1:]
	}
	for _, tok := range moveExemptNameTokens {
		if moveNameHasToken(base, tok) {
			return true
		}
	}
	return false
}

// moveNameHasToken 小写文件名 base 是否含特征词 tok。ASCII 特征词要求左侧是词
// 边界（开头或非字母）：直接子串匹配会把 latest.xlsx、contest.docx 里的 test
// 当成探针件放过（V4 2026-11-26 对码发现）。中文特征词没有分隔符，仍按子串算。
func moveNameHasToken(base, tok string) bool {
	if tok == "" || !strings.Contains(base, tok) {
		return false
	}
	if tok[0] >= utf8.RuneSelf {
		return true
	}
	for i := 0; ; {
		j := strings.Index(base[i:], tok)
		if j < 0 {
			return false
		}
		at := i + j
		if at == 0 || !moveASCIILetter(base[at-1]) {
			return true
		}
		i = at + 1
	}
}

func moveASCIILetter(c byte) bool {
	return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')
}

// occupiedHint 是 Windows 共享/锁冲突（文件正被别的进程打开）时附在错误后的
// 处置提示（V4 旺平 #5：用户开着交付表时落盘失败只透传 OS 原话，模型摸不着
// 头脑转去试别的；提前点名占用并给两条出路）。
const occupiedHint = "——文件正被占用（多半是你在 WPS/Excel 里开着它）：关掉后重试；要在开着的情况下改内容，走 office_edit 实时编辑；关不掉就另存新名交付，并在交付说明里点明哪份是最新"

// isFileOccupied 报告 err 是否为共享冲突 / 锁冲突（ERROR_SHARING_VIOLATION=32、
// ERROR_LOCK_VIOLATION=33）。按错误码字面比较而不引用 syscall 常量：那两个
// 常量只在 windows 构建里有，字面量在各平台都能编译（非 windows 恒 false）。
func isFileOccupied(err error) bool {
	if runtime.GOOS != "windows" || err == nil {
		return false
	}
	return errors.Is(err, syscall.Errno(32)) || errors.Is(err, syscall.Errno(33))
}

// occupiedHintFor 任一 err 是占用类错误就返回处置提示，否则空串。
func occupiedHintFor(errs ...error) string {
	for _, err := range errs {
		if isFileOccupied(err) {
			return occupiedHint
		}
	}
	return ""
}

// probeNotOccupied 在动目标之前试开一次写句柄：WPS/Excel 打开文档时拒绝写
// 共享，这一步就会报共享冲突。其他打开失败（只读属性等）不在这里拦，交给
// 后续步骤按原口径报。
func probeNotOccupied(dst string) error {
	f, err := os.OpenFile(dst, os.O_RDWR, 0)
	if err != nil {
		if isFileOccupied(err) {
			return fmt.Errorf("move → %s: %w%s", dst, err, occupiedHint)
		}
		return nil
	}
	_ = f.Close()
	return nil
}

// copyFileContents copies src to dst with the given permission bits. Used as
// the cross-volume fallback of move_file (os.Rename cannot cross filesystems).
// The file is created writable and chmod'ed afterwards: creating it directly
// with a read-only perm would block the very writes that fill it (Windows
// applies the read-only attribute at creation time).
func copyFileContents(src, dst string, perm os.FileMode) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer func() { _ = in.Close() }()
	out, err := os.OpenFile(dst, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, 0o666)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		_ = out.Close()
		_ = os.Remove(dst) // don't leave a partial copy behind
		return err
	}
	if err := out.Close(); err != nil {
		_ = os.Remove(dst)
		return err
	}
	if err := os.Chmod(dst, perm); err != nil {
		return err
	}
	return nil
}
