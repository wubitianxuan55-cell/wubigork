package officetools

// resolve_note_test.go — 读/原地改类工具「文件不存在」报错的锚指路（2026-12-26
// 审计 p10 #14）：xlsx_audit / xlsx_apply / xlsx_recalc / docx_apply / pptx_apply
// 此前只报「文件不存在：x」，而 ocr/vision/md_validate 一族都带 noAnchorNote。
// 这五件的 schema 没有 workspace 参数（传了也被当未知键忽略），指路只教改传
// 绝对路径；解析口径不变（相对路径仍按启动根，记档决定）。

import (
	"context"
	"encoding/json"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

func TestMissingFileErrorsCarryBootNote(t *testing.T) {
	boot := t.TempDir()
	ctx := context.Background()
	cases := []struct {
		name string
		call func() error
	}{
		{"xlsx_audit", func() error {
			_, err := NewXlsxAuditTool(boot).Execute(ctx, json.RawMessage(`{"path":"方案/缺.xlsx"}`))
			return err
		}},
		{"xlsx_apply", func() error {
			_, err := NewXlsxApplyTool(boot, nil).applyEdit("方案/缺.xlsx", "[]", false)
			return err
		}},
		{"xlsx_recalc", func() error {
			_, err := NewXlsxRecalcTool(boot, nil).Execute(ctx, json.RawMessage(`{"path":"方案/缺.xlsx"}`))
			return err
		}},
		{"docx_apply", func() error {
			_, err := NewDocxApplyTool(boot, nil).applyEdit("方案/缺.docx", "原文", "新文")
			return err
		}},
		{"pptx_apply", func() error {
			_, err := NewPptxApplyTool(boot, nil).Execute(ctx, json.RawMessage(`{"path":"方案/缺.pptx","slide":1,"target":"原文","replacement":"新文"}`))
			return err
		}},
	}
	for _, tc := range cases {
		err := tc.call()
		if err == nil {
			t.Fatalf("%s：文件不存在应报错", tc.name)
		}
		if !strings.Contains(err.Error(), "文件不存在") {
			t.Fatalf("%s：报错应保留「文件不存在」: %q", tc.name, err.Error())
		}
		if !strings.Contains(err.Error(), "按启动根") || !strings.Contains(err.Error(), "绝对路径") {
			t.Fatalf("%s：不存在报错应带启动根指路（教改传绝对路径），得到 %q", tc.name, err.Error())
		}
		if !strings.Contains(err.Error(), filepath.ToSlash(boot)) && !strings.Contains(err.Error(), boot) {
			t.Fatalf("%s：指路应点明实际解析根 %s: %q", tc.name, boot, err.Error())
		}
	}
}

func TestMissingFileAbsoluteNoNote(t *testing.T) {
	boot := t.TempDir()
	abs := filepath.Join(boot, "absent.xlsx")
	_, err := NewXlsxAuditTool(boot).Execute(context.Background(),
		json.RawMessage(`{"path":`+strconv.Quote(abs)+`}`))
	if err == nil {
		t.Fatalf("绝对路径缺失也应报错")
	}
	if strings.Contains(err.Error(), "启动根") {
		t.Fatalf("绝对路径缺失不应带启动根指路（那是相对路径才有的提示）: %q", err.Error())
	}
}
