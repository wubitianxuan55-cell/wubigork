package officetools

// xlsx_apply_b1_test.go — 2026-12-27 四场工具自测 B1 回归钉（非 V4 用例，V5
// 新增）：xlsx_apply 的隐式重算改显式、op 上限 200、ops_file、字段表与 Op 结构体
// 对账。重算分支用 GAEA_RECALC_DISABLE 关掉（旁车测试不依赖本机 LibreOffice），
// 以「公式重算跳过」备注证明 recalc=true 确实走到了重算那一支。

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"unicode"

	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/xlsxedit"
	"github.com/xuri/excelize/v2"
)

// b1Workbook 造一份「A1=1、A2=2、A3==A1+A2（无缓存值）」的簿。
func b1Workbook(t *testing.T, dir, name string) string {
	t.Helper()
	f := excelize.NewFile()
	for axis, v := range map[string]interface{}{"A1": 1, "A2": 2} {
		if err := f.SetCellValue("Sheet1", axis, v); err != nil {
			t.Fatal(err)
		}
	}
	if err := f.SetCellFormula("Sheet1", "A3", "A1+A2"); err != nil {
		t.Fatal(err)
	}
	p := filepath.Join(dir, name)
	if err := f.SaveAs(p); err != nil {
		t.Fatal(err)
	}
	_ = f.Close()
	return p
}

func TestXlsxApplyDefaultNoRecalcReportsStale(t *testing.T) {
	t.Setenv("GAEA_RECALC_DISABLE", "1") // 默认路径要是碰了重算，这里会出「重算跳过」
	root := t.TempDir()
	abs := b1Workbook(t, root, "测算.xlsx")
	tl := NewXlsxApplyTool(root, evidence.NewRecorder(root, "s"))
	out, err := tl.Execute(otCtx(), json.RawMessage(`{"path":`+jsonMarshal(abs)+`,"ops_json":[{"type":"set_value","sheet":"Sheet1","target":"A2","value":5}]}`))
	if err != nil {
		t.Fatalf("apply: %v", err)
	}
	if !strings.Contains(out, "已应用 1 个操作") {
		t.Fatalf("回执: %s", out)
	}
	// 改了内容 + 簿里有公式 → 如实提示待重算并指路；不得出现「重算跳过」（没跑重算）。
	if !strings.Contains(out, "未重算") || !strings.Contains(out, "1 个公式格") || !strings.Contains(out, "xlsx_recalc") {
		t.Fatalf("默认不重算应提示缓存值待刷新: %s", out)
	}
	if strings.Contains(out, "重算跳过") || strings.Contains(out, "重算发现") {
		t.Fatalf("默认路径不得跑重算: %s", out)
	}
	// 缓存值完整性守卫照旧（合成公式没有缓存值）。
	if !strings.Contains(out, "没有缓存值") {
		t.Fatalf("无缓存值守卫应保留: %s", out)
	}
	if !strings.Contains(out, "耗时") {
		t.Fatalf("回执应带耗时: %s", out)
	}
}

func TestXlsxApplyFormatOnlyNoRecalcNote(t *testing.T) {
	t.Setenv("GAEA_RECALC_DISABLE", "1")
	root := t.TempDir()
	abs := b1Workbook(t, root, "版式.xlsx")
	tl := NewXlsxApplyTool(root, nil)
	out, err := tl.Execute(otCtx(), json.RawMessage(`{"path":`+jsonMarshal(abs)+`,"ops_json":[{"type":"set_col_width","sheet":"Sheet1","col":"A","width":30}]}`))
	if err != nil {
		t.Fatalf("apply: %v", err)
	}
	// 只改版式：公式缓存值不可能因此过期——不提「未重算」。
	if strings.Contains(out, "未重算") || strings.Contains(out, "重算") {
		t.Fatalf("只改版式不应提示重算: %s", out)
	}
	// 没有缓存值的守卫仍在（这是文件事实，与本次改没改值无关）。
	if !strings.Contains(out, "没有缓存值") {
		t.Fatalf("无缓存值守卫应保留: %s", out)
	}
}

func TestXlsxApplyRecalcTrueRunsRecalc(t *testing.T) {
	t.Setenv("GAEA_RECALC_DISABLE", "1")
	root := t.TempDir()
	abs := b1Workbook(t, root, "重算.xlsx")
	tl := NewXlsxApplyTool(root, nil)
	// 这条故意把 ops_json 写成数组（模型的自然写法，此前报一行反序列化错误）。
	out, err := tl.Execute(otCtx(), json.RawMessage(`{"path":`+jsonMarshal(abs)+`,"recalc":true,"ops_json":[{"type":"set_value","sheet":"Sheet1","target":"A2","value":5}]}`))
	if err != nil {
		t.Fatalf("apply: %v", err)
	}
	// recalc=true 走到重算那一支（本机关着 → 「重算跳过」），不出「未重算」。
	if !strings.Contains(out, "重算跳过") || strings.Contains(out, "未重算") {
		t.Fatalf("recalc=true 应走重算分支: %s", out)
	}
}

func TestXlsxApplyOpsFile(t *testing.T) {
	t.Setenv("GAEA_RECALC_DISABLE", "1")
	root := t.TempDir()
	abs := b1Workbook(t, root, "文件来源.xlsx")
	opsPath := filepath.Join(root, "ops.json")
	// 带 BOM 的 JSON 文件（PowerShell / 记事本写出来的常见形态）也要能读。
	if err := os.WriteFile(opsPath, []byte("\xEF\xBB\xBF[\r\n  {\"type\":\"set_value\",\"sheet\":\"Sheet1\",\"target\":\"B1\",\"value\":\"甲\"},\r\n  {\"type\":\"set_style\",\"sheet\":\"Sheet1\",\"target\":\"B1\",\"style\":{\"bold\":true}}\r\n]"), 0o644); err != nil {
		t.Fatal(err)
	}
	tl := NewXlsxApplyTool(root, nil)
	out, err := tl.Execute(otCtx(), json.RawMessage(`{"path":`+jsonMarshal(abs)+`,"ops_file":`+jsonMarshal(opsPath)+`}`))
	if err != nil {
		t.Fatalf("ops_file: %v", err)
	}
	if !strings.Contains(out, "已应用 2 个操作") {
		t.Fatalf("ops_file 回执: %s", out)
	}
	// 与 ops_json 同给 → 拒（不知该用哪份）。
	if _, err := tl.Execute(otCtx(), json.RawMessage(`{"path":`+jsonMarshal(abs)+`,"ops_file":`+jsonMarshal(opsPath)+`,"ops_json":"[]"}`)); err == nil || !strings.Contains(err.Error(), "只给一个") {
		t.Fatalf("两份操作集应拒: %v", err)
	}
	// 文件读不到 → 点名并指路。
	if _, err := tl.Execute(otCtx(), json.RawMessage(`{"path":`+jsonMarshal(abs)+`,"ops_file":"缺.json"}`)); err == nil || !strings.Contains(err.Error(), "ops_file 读不到") {
		t.Fatalf("缺失的 ops_file 应点名: %v", err)
	}
	// 不是数组 → 拒。
	bad := filepath.Join(root, "bad.json")
	if err := os.WriteFile(bad, []byte(`{"type":"set_value"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := tl.Execute(otCtx(), json.RawMessage(`{"path":`+jsonMarshal(abs)+`,"ops_file":`+jsonMarshal(bad)+`}`)); err == nil || !strings.Contains(err.Error(), "JSON 数组") {
		t.Fatalf("非数组的 ops_file 应拒: %v", err)
	}
}

// TestXlsxApplyMaxOpsAtToolLevel 工具口的上限：200 条放行、201 条拒绝并点名上限
// （此前上限 20 写死在内核、描述里没写，模型只能 20 条一砍）。
func TestXlsxApplyMaxOpsAtToolLevel(t *testing.T) {
	t.Setenv("GAEA_RECALC_DISABLE", "1")
	root := t.TempDir()
	abs := b1Workbook(t, root, "上限.xlsx")
	tl := NewXlsxApplyTool(root, nil)
	mk := func(n int) string {
		ops := make([]string, 0, n)
		for i := 0; i < n; i++ {
			ops = append(ops, fmt.Sprintf(`{"type":"set_value","sheet":"Sheet1","target":"D%d","value":%d}`, i+1, i))
		}
		return "[" + strings.Join(ops, ",") + "]"
	}
	if out, err := tl.Execute(otCtx(), json.RawMessage(`{"path":`+jsonMarshal(abs)+`,"ops_file":`+jsonMarshal(writeB1Ops(t, root, mk(xlsxedit.MaxOps)))+`}`)); err != nil {
		t.Fatalf("%d 条应放行: %v", xlsxedit.MaxOps, err)
	} else if !strings.Contains(out, fmt.Sprintf("已应用 %d 个操作", xlsxedit.MaxOps)) {
		t.Fatalf("回执: %s", out)
	}
	if _, err := tl.Execute(otCtx(), json.RawMessage(`{"path":`+jsonMarshal(abs)+`,"ops_file":`+jsonMarshal(writeB1Ops(t, root, mk(xlsxedit.MaxOps+1)))+`}`)); err == nil || !strings.Contains(err.Error(), "最多 200 条") {
		t.Fatalf("%d 条应拒绝: %v", xlsxedit.MaxOps+1, err)
	}
}

func writeB1Ops(t *testing.T, dir, body string) string {
	t.Helper()
	p := filepath.Join(dir, "ops.json")
	if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

// TestXlsxApplyOpsInputForms 操作集的三种来源与三种写法都收（2026-12-09 的 ops
// 别名不能因为这次改动回退）：ops_json=字符串 / 数组，ops=字符串 / 数组，ops_file。
func TestXlsxApplyOpsInputForms(t *testing.T) {
	t.Setenv("GAEA_RECALC_DISABLE", "1")
	root := t.TempDir()
	tl := NewXlsxApplyTool(root, nil)
	one := `[{"type":"set_value","sheet":"Sheet1","target":"B1","value":1}]`
	forms := []struct {
		name string
		args string
	}{
		{"ops_json 字符串", `"ops_json":` + jsonMarshal(one)},
		{"ops_json 数组", `"ops_json":` + one},
		{"ops 字符串", `"ops":` + jsonMarshal(one)},
		{"ops 数组", `"ops":` + one},
	}
	for _, f := range forms {
		abs := b1Workbook(t, t.TempDir(), "形态.xlsx")
		out, err := tl.Execute(otCtx(), json.RawMessage(`{"path":`+jsonMarshal(abs)+`,`+f.args+`}`))
		if err != nil {
			t.Fatalf("%s: %v", f.name, err)
		}
		if !strings.Contains(out, "已应用 1 个操作") {
			t.Fatalf("%s 回执: %s", f.name, out)
		}
	}
	// 三处都没给 → 点名三个来源。
	abs := b1Workbook(t, t.TempDir(), "空集.xlsx")
	if _, err := tl.Execute(otCtx(), json.RawMessage(`{"path":`+jsonMarshal(abs)+`}`)); err == nil || !strings.Contains(err.Error(), "ops_file") {
		t.Fatalf("没给操作集应报错并点名来源: %v", err)
	}
}

func TestXlsxApplySchemaAndDescription(t *testing.T) {
	tl := &XlsxApplyTool{}
	var m struct {
		Required   []string `json:"required"`
		Properties map[string]struct {
			Type string `json:"type"`
		} `json:"properties"`
	}
	if err := json.Unmarshal(tl.Schema(), &m); err != nil {
		t.Fatal(err)
	}
	if len(m.Required) != 1 || m.Required[0] != "path" {
		t.Fatalf("required 应只留 path（操作集三选一在代码里判）: %v", m.Required)
	}
	for _, k := range []string{"path", "ops_json", "ops_file", "recalc"} {
		if _, ok := m.Properties[k]; !ok {
			t.Fatalf("schema 缺 %s", k)
		}
	}
	d := tl.Description()
	for _, want := range []string{"单次最多 200 条", "重算默认不做", "recalc:true", "ops_file", "字段速查"} {
		if !strings.Contains(d, want) {
			t.Fatalf("描述缺 %q", want)
		}
	}
	if strings.Contains(d, "应用后自动公式重算") {
		t.Fatal("描述不得再写「应用后自动公式重算」（已改显式）")
	}
}

// TestXlsxApplyFieldTableMatchesOpTags 字段速查里出现的字段名必须是 Op / Where /
// SortKey / Style 上真有的 json tag——表写错一个键名，模型照着写就整批 op 报错。
func TestXlsxApplyFieldTableMatchesOpTags(t *testing.T) {
	tags := map[string]bool{}
	for _, typ := range []reflect.Type{reflect.TypeOf(xlsxedit.Op{}), reflect.TypeOf(xlsxedit.Where{}), reflect.TypeOf(xlsxedit.SortKey{}), reflect.TypeOf(xlsxedit.Style{})} {
		for i := 0; i < typ.NumField(); i++ {
			name := strings.Split(typ.Field(i).Tag.Get("json"), ",")[0]
			if name != "" && name != "-" {
				tags[name] = true
			}
		}
	}
	// 自检：量具得先认得已知字段（防 reflect 读错东西后全表「通过」）。
	for _, known := range []string{"type", "sheet", "target", "value", "blockRows", "numMin", "fontColor", "order"} {
		if !tags[known] {
			t.Fatalf("量具自检失败：已知字段 %s 没读到", known)
		}
	}
	keys := fieldTableKeys(xlsxApplyFieldTable)
	seen := map[string]bool{}
	// 表里写成取值的词（不是字段名）。
	valueWords := map[string]bool{"auto": true}
	for _, k := range keys {
		if valueWords[k] {
			continue
		}
		seen[k] = true
		if !tags[k] {
			t.Errorf("字段速查里的 %q 不是 Op/Where/SortKey/Style 的 json tag", k)
		}
	}
	// 量具有牙：关键字段必须被扫到（少扫=扫描规则失效，全表「通过」是假象）。
	for _, must := range []string{"target", "value", "range", "to", "with", "is", "order", "column", "blockRows", "numMin", "summaryBelow", "copyOutline", "numberFormat", "fontColor"} {
		if !seen[must] {
			t.Errorf("量具没扫到字段 %s（扫描规则漏了它的写法）", must)
		}
	}
}

// fieldTableKeys 从字段速查文本里扫出「字段位」上的标识符：前一个非空白字符是
// 开头 / { , ; ； / 或（= 一个新词条开始），后面是分隔符或取值（, } : 或；紧跟的
// 一对中括号先跳过去再看；花括号只在嵌套层里才算——顶层的「xxx{」是 op 名）。
// op 名（顶层、后面紧跟 { 或全角冒号）与取值词（前面是 : 或 |）都不在字段位上。
func fieldTableKeys(s string) []string {
	isStart := func(r rune) bool { return r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r == '_' }
	isChar := func(r rune) bool { return isStart(r) || r >= '0' && r <= '9' }
	runes := []rune(s)
	depth := 0
	var keys []string
	for i := 0; i < len(runes); {
		switch runes[i] {
		case '{', '[':
			depth++
			i++
			continue
		case '}', ']':
			depth--
			i++
			continue
		}
		if !isStart(runes[i]) {
			i++
			continue
		}
		j := i
		for j < len(runes) && isChar(runes[j]) {
			j++
		}
		k := i - 1
		for k >= 0 && unicode.IsSpace(runes[k]) {
			k--
		}
		prevOK := k < 0 || strings.ContainsRune("{,;；/", runes[k]) || runes[k] == '或'
		if prevOK {
			m := j
			for m < len(runes) && unicode.IsSpace(runes[m]) {
				m++
			}
			if m < len(runes) && runes[m] == '[' {
				d := 0
				for m < len(runes) {
					if runes[m] == '[' {
						d++
					} else if runes[m] == ']' {
						d--
						if d == 0 {
							m++
							break
						}
					}
					m++
				}
			}
			if m < len(runes) {
				next := runes[m]
				if strings.ContainsRune(",}]:或", next) || (next == '{' && depth > 0) {
					keys = append(keys, string(runes[i:j]))
				}
			}
		}
		i = j
	}
	return keys
}
