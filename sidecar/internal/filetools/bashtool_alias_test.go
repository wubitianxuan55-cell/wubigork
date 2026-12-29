// bashtool_alias_test.go — bash cmd/command 别名与混流解码回归
// （fbmy8pbgel-0 / fbmy8qaogt-0 / fbmy8k8yuz-0 / fbmy8n7luf-0 / fbmy8pbgnm-0，
// 2026-12-29 三册实测批）：上游 tool-bash 的参数名是 command、本工具 schema
// 名是 cmd，模型两套名字混用曾被打断 25+/60+ 发；收下别名并在回执点名。
// decodeConsole 对「UTF-8 主体混入稀疏杂字节」不再整块转 GB18030（UTF-8 中文
// 曾被解成「瀹ゅ宸ョ▼」式乱码）；成片无效字节仍走 GB18030 兜底。
package filetools

import (
	"strings"
	"testing"
)

// TestBashCommandAliasAccepted 真跑 Git Bash：command 键收到、回执点名别名。
func TestBashCommandAliasAccepted(t *testing.T) {
	if _, err := findBash(); err != nil {
		t.Skip("本机无 Git Bash")
	}
	out := execTool(t, NewBashTool("."), map[string]any{"command": "echo alias-ok"})
	if !strings.Contains(out, "alias-ok") {
		t.Errorf("output = %q", out)
	}
	if !strings.Contains(out, "command 别名") || !strings.Contains(out, "cmd") {
		t.Errorf("回执应点名别名收敛： %q", out)
	}
}

// TestBashCmdNoAliasNote 正常 cmd 调用不带别名注记。
func TestBashCmdNoAliasNote(t *testing.T) {
	if _, err := findBash(); err != nil {
		t.Skip("本机无 Git Bash")
	}
	out := execTool(t, NewBashTool("."), map[string]any{"cmd": "echo plain-ok"})
	if !strings.Contains(out, "plain-ok") || strings.Contains(out, "别名") {
		t.Errorf("output = %q", out)
	}
}

// TestBashEmptyArgsCommandGuide cmd 与 command 都空时报错点名两个名字。
func TestBashEmptyArgsCommandGuide(t *testing.T) {
	_, err := NewBashTool(".").Execute(bg(), mustArgs(t, map[string]any{"command": ""}))
	if err == nil || !strings.Contains(err.Error(), "cmd 与 command 别名都缺失") {
		t.Fatalf("err = %v", err)
	}
}

// TestDecodeConsoleUTF8WithSparseJunk UTF-8 中文混入 1 个杂字节：中文保持可读。
func TestDecodeConsoleUTF8WithSparseJunk(t *testing.T) {
	good := "室内工程 装饰装修 镜面板墙\n"
	b := append([]byte(good), 0xff) // 单个杂字节
	b = append(b, []byte("第二行中文\n")...)
	out := decodeConsole(b)
	if !strings.Contains(out, "室内工程") || !strings.Contains(out, "第二行中文") {
		t.Errorf("UTF-8 中文被整块转码成乱码: %q", out)
	}
	if !strings.Contains(out, "\uFFFD") {
		t.Errorf("杂字节应显式替换为 U+FFFD: %q", out)
	}
}

// TestDecodeConsoleGBKStillFallback GBK 输出（无效字节成片）仍按 GB18030 解。
func TestDecodeConsoleGBKStillFallback(t *testing.T) {
	raw := Encode("装饰装修工程", GB18030)
	out := decodeConsole(raw)
	if !strings.Contains(out, "装饰装修工程") {
		t.Errorf("GBK 兜底被破坏: %q", out)
	}
}

// TestDecodeConsoleASCIIDominantGBK ASCII 占多数但 GBK 汉字成片的日志仍走
// GB18030（有效性占比闸按「无效字节绝对数×系数 vs 总长」判，不按字符数）。
func TestDecodeConsoleASCIIDominantGBK(t *testing.T) {
	var b []byte
	for i := 0; i < 20; i++ {
		b = append(b, []byte("line of plain ascii output 1234567890\n")...)
	}
	b = append(b, Encode("本地连接正在断开", GB18030)...)
	out := decodeConsole(b)
	if !strings.Contains(out, "本地连接正在断开") {
		t.Errorf("GBK 兜底在 ASCII 占多数场景被破坏: %q", out)
	}
}

// TestDecodeConsoleValidUTF8Unchanged 合法 UTF-8 原样。
func TestDecodeConsoleValidUTF8Unchanged(t *testing.T) {
	s := "纯中文与 ascii mixed\n"
	if got := decodeConsole([]byte(s)); got != s {
		t.Errorf("got %q", got)
	}
}
