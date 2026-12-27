package filetools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

// 测试助手（V4 internal/gaea/tool/builtin/editfile_test.go 与
// editfile_seek_test.go 的同款件，改包名与构造器）。

// bg 返回 Execute 的上下文（V4 editfile_seek_test.go 同款）。
func bg() context.Context { return context.Background() }

// toolRunner is the slice of the V5 sidecar tool interface the white-box tests
// exercise.
type toolRunner interface {
	Execute(ctx context.Context, args json.RawMessage) (string, error)
}

// mustArgs marshals a map into json.RawMessage for tool calls.
func mustArgs(t *testing.T, m map[string]any) json.RawMessage {
	t.Helper()
	b, err := json.Marshal(m)
	if err != nil {
		t.Fatalf("marshal args: %v", err)
	}
	return b
}

func writeTemp(t *testing.T, dir, name, content string) string {
	t.Helper()
	path := filepath.Join(dir, name)
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatalf("write temp file: %v", err)
	}
	return path
}

func execTool(t *testing.T, tool toolRunner, args map[string]any) string {
	t.Helper()
	out, err := tool.Execute(context.Background(), mustArgs(t, args))
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	return out
}
