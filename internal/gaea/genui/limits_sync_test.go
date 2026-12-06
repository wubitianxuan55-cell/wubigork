package genui

import (
	"fmt"
	"os"
	"regexp"
	"strconv"
	"strings"
	"testing"
)

// limits_sync_test.go —— X1-07 的机器守卫 + GA2-05 的「常量真的被执行」守卫。
//
// 1) TestGenuiLimitsSync：vendored 切换（2026-12-03）后方向反转——vendor
//    （frontend/src/genui/vendor 的上游 limits.ts / schema.ts / guard.ts）是
//    唯一真相源，Go 侧 limits.go 由 scripts/sync-dsh-genui.mjs --go 派生。
//    本测试解析 vendor 原文，逐值断言 Go 常量与其一致：升级后忘跑 --go、
//    或手改 limits.go，这里都会红。
//
// 2) TestEveryLimitIsEnforced：为 ValidateSpec 实际执行的上限构造"刚刚超限"
//    的规格断言判非法（GA2-05）。上游新增的渲染器专属上限（maxTabs 等）
//    由 vendored 渲染器执行，不在 Go 校验面，故只点名 Go 实际执行的条目。

// vendorLimitsTSPath / vendorSchemaTSPath / vendorGuardTSPath 是 vendor 原文
// 的仓内路径（相对本包目录）。
const (
	vendorLimitsTSPath = "../../../frontend/src/genui/vendor/client/genui-runtime/limits.ts"
	vendorSchemaTSPath = "../../../frontend/src/genui/vendor/client/genui-runtime/schema.ts"
	vendorGuardTSPath  = "../../../frontend/src/genui/vendor/client/guard.ts"
)

// parseVendorLimits 从 vendor limits.ts 的 GENUI_LIMITS 对象块解析 name→value
// （与 scripts/sync-dsh-genui.mjs --go 同一提取口径）。
func parseVendorLimits(t *testing.T) map[string]int {
	t.Helper()
	raw, err := os.ReadFile(vendorLimitsTSPath)
	if err != nil {
		t.Fatalf("读 vendor limits.ts 失败（%s）: %v", vendorLimitsTSPath, err)
	}
	src := string(raw)
	start := strings.Index(src, "export const GENUI_LIMITS")
	if start < 0 {
		t.Fatal("vendor limits.ts 结构变了：找不到 GENUI_LIMITS")
	}
	end := strings.Index(src[start:], "\n}")
	block := src[start : start+end]
	// 数值允许 12_000 分隔符；注释行与文档不含 `name: 数字,` 形态。
	// RE2 的 $ 不吃 \r（vendor 检出可能 CRLF），行尾显式容忍 \r。
	re := regexp.MustCompile(`(?m)^\s{2}([A-Za-z]\w*): ([\d_]+),\r?$`)
	out := map[string]int{}
	for _, m := range re.FindAllStringSubmatch(block, -1) {
		v, err := strconv.Atoi(strings.ReplaceAll(m[2], "_", ""))
		if err != nil {
			t.Fatalf("vendor limits 数值解析失败 %s: %v", m[2], err)
		}
		out[m[1]] = v
	}
	if len(out) < 40 {
		t.Fatalf("vendor limits 解析过少（%d 条）——结构核对", len(out))
	}
	return out
}

// parseVendorTypes 从 vendor schema.ts 的 RAW_COMPONENT_SCHEMAS 键与 guard.ts
// 修复 case 提取 type 白名单（与 --go 同一口径）。
func parseVendorTypes(t *testing.T) map[string]bool {
	t.Helper()
	schemaRaw, err := os.ReadFile(vendorSchemaTSPath)
	if err != nil {
		t.Fatalf("读 vendor schema.ts 失败: %v", err)
	}
	guardRaw, err := os.ReadFile(vendorGuardTSPath)
	if err != nil {
		t.Fatalf("读 vendor guard.ts 失败: %v", err)
	}
	out := map[string]bool{}
	// RAW 条目两种形态：多行 `name: {` 与单行 `name: schema(...)`（与 --go 同口径）。
	// 同款边界切片：RAW 块之外还有同名形态的键（如 options），整文件扫会误收。
	rawSrc := string(schemaRaw)
	rawStart := strings.Index(rawSrc, "const RAW_COMPONENT_SCHEMAS")
	rawEnd := strings.Index(rawSrc[rawStart:], "\n}")
	if rawStart < 0 || rawEnd < 0 {
		t.Fatal("vendor schema.ts 结构变了：找不到 RAW_COMPONENT_SCHEMAS 边界")
	}
	keyRe := regexp.MustCompile(`(?m)^  ([a-z][a-z0-9-]*): (?:\{|schema\()`)
	caseRe := regexp.MustCompile(`case '([a-z][a-z0-9-]*)': \{`)
	for _, m := range keyRe.FindAllStringSubmatch(rawSrc[rawStart:rawStart+rawEnd], -1) {
		out[m[1]] = true
	}
	for _, m := range caseRe.FindAllStringSubmatch(string(guardRaw), -1) {
		out[m[1]] = true
	}
	if len(out) < 55 {
		t.Fatalf("vendor types 解析过少（%d 个）——结构核对", len(out))
	}
	return out
}

// TestGenuiLimitsSync 逐值断言：Go 常量 == vendor 原文。
func TestGenuiLimitsSync(t *testing.T) {
	vendor := parseVendorLimits(t)
	declared := map[string]int{}
	// gaea 宿主策略闸（非上游派生），不在 vendor 里，跳过 vendor 对账。
	gaeaHostLimits := map[string]bool{"maxFenceBody": true, "maxErrors": true}
	for _, e := range Limits {
		declared[e.Name] = e.Value
		if gaeaHostLimits[e.Name] {
			continue
		}
		if v, ok := vendor[e.Name]; !ok {
			t.Errorf("Go Limits 条目 %q 在 vendor 中已不存在——升级后重跑 scripts/sync-dsh-genui.mjs --go", e.Name)
		} else if v != e.Value {
			t.Errorf("Go %s=%d 与 vendor=%d 漂移", e.Name, e.Value, v)
		}
	}
	for name := range vendor {
		if _, ok := declared[name]; !ok {
			t.Errorf("vendor 新增上限 %q 未进 Go（重跑 scripts/sync-dsh-genui.mjs --go）", name)
		}
	}
	vendorTypes := parseVendorTypes(t)
	goTypes := NodeTypeList()
	for _, typ := range goTypes {
		if !vendorTypes[typ] {
			t.Errorf("Go 白名单多出 vendor 没有的 type %q", typ)
		}
	}
	for typ := range vendorTypes {
		if !nodeTypes[typ] {
			t.Errorf("vendor type %q 未进 Go 白名单（重跑 scripts/sync-dsh-genui.mjs --go）", typ)
		}
	}
	if len(Limits) == 0 || len(goTypes) < 55 {
		t.Fatalf("常量表异常：限值 %d 条，type %d 个", len(Limits), len(goTypes))
	}
}

func manyStrs(n int, mk func(i int) string) string {
	parts := make([]string, n)
	for i := range parts {
		parts[i] = mk(i)
	}
	return "[" + strings.Join(parts, ",") + "]"
}

// TestEveryLimitIsEnforced 是 GA2-05 的守卫：每个上限常量都必须真的被执行。
func TestEveryLimitIsEnforced(t *testing.T) {
	long := strings.Repeat("x", 70000)
	deep := strings.Repeat(`{"type":"card","items":[`, 12) + `{"type":"divider"}` + strings.Repeat(`]}`, 12)
	cases := []struct {
		limit string
		raw   string
	}{
		{"maxString", `{"type":"text","content":"` + strings.Repeat("x", maxString+1) + `"}`},
		{"maxCode", `{"type":"code","code":"` + strings.Repeat("x", maxCode+1) + `"}`},
		{"maxTableRows", `{"type":"table","columns":["a"],"rows":` +
			manyStrs(maxTableRows+1, func(int) string { return `["1"]` }) + `}`},
		{"maxTableCols", `{"type":"table","columns":` +
			manyStrs(maxTableCols+1, func(i int) string { return fmt.Sprintf(`"c%d"`, i) }) + `,"rows":[]}`},
		{"maxOptions", `{"type":"select","options":` +
			manyStrs(maxOptions+1, func(i int) string { return fmt.Sprintf(`"o%d"`, i) }) + `}`},
		{"maxChartPoints", `{"type":"chart","data":` +
			manyStrs(maxChartPoints+1, func(i int) string { return fmt.Sprintf(`{"label":"%d","value":1}`, i) }) + `}`},
		{"maxGridCols", `{"type":"grid","cols":13,"items":[]}`},
		{"maxNodes", `{"items":` + manyStrs(maxNodes+1, func(int) string { return `{"type":"divider"}` }) + `}`},
		{"maxDepth", deep},
		{"maxFenceBody", `{"type":"text","content":"` + long + `"}`},
	}
	for _, c := range cases {
		if r := ValidateSpec(c.raw); r.OK {
			t.Errorf("%s 未被任何校验路径执行：超限规格被判合法（GA2-05 复发）", c.limit)
		}
	}
}

// TestLimitBoundariesAccepted 边界口径：恰好等于上限必须合法（不多不少）。
func TestLimitBoundariesAccepted(t *testing.T) {
	cases := []struct {
		name string
		raw  string
	}{
		{"text 恰为 maxString", `{"type":"text","content":"` + strings.Repeat("x", maxString) + `"}`},
		{"code 恰为 maxCode", `{"type":"code","code":"` + strings.Repeat("x", maxCode) + `"}`},
		{"table 恰为 maxTableRows", `{"type":"table","columns":["a"],"rows":` +
			manyStrs(maxTableRows, func(int) string { return `["1"]` }) + `}`},
		{"table 恰为 maxTableCols", `{"type":"table","columns":` +
			manyStrs(maxTableCols, func(i int) string { return fmt.Sprintf(`"c%d"`, i) }) + `,"rows":[]}`},
		{"select 恰为 maxOptions", `{"type":"select","options":` +
			manyStrs(maxOptions, func(i int) string { return fmt.Sprintf(`"o%d"`, i) }) + `}`},
		{"chart 恰为 maxChartPoints", `{"type":"chart","data":` +
			manyStrs(maxChartPoints, func(i int) string { return fmt.Sprintf(`{"label":"%d","value":1}`, i) }) + `}`},
		{"grid 恰为 maxGridCols", `{"type":"grid","cols":12,"items":[]}`},
	}
	for _, c := range cases {
		if r := ValidateSpec(c.raw); !r.OK {
			t.Errorf("%s：边界值应合法，却报 %v", c.name, r.Errors)
		}
	}
}

// TestStringLimitUsesUTF16Units 钉死字符串口径 = UTF-16 码元（JS String.length）：
// maxString 个 emoji（每个 2 码元）必须超限，maxString/2 个必须合法；若改用
// rune 计数，两个断言都会翻面——那正是「后端放行、前端截断」的来源。
func TestStringLimitUsesUTF16Units(t *testing.T) {
	over := `{"type":"text","content":"` + strings.Repeat("🎉", maxString) + `"}`
	if r := ValidateSpec(over); r.OK {
		t.Error("maxString 个 emoji（= 2*maxString UTF-16 码元）应超限")
	} else if !strings.Contains(strings.Join(r.Errors, "\n"), "UTF-16") {
		t.Errorf("错误信息应说明 UTF-16 口径: %v", r.Errors)
	}
	ok := `{"type":"text","content":"` + strings.Repeat("🎉", maxString/2) + `"}`
	if r := ValidateSpec(ok); !r.OK {
		t.Errorf("maxString/2 个 emoji（= maxString 码元）应合法: %v", r.Errors)
	}
	// 中文是 1 码元/字：maxString 个汉字恰好合法，maxString+1 超限。
	if r := ValidateSpec(`{"type":"text","content":"` + strings.Repeat("中", maxString) + `"}`); !r.OK {
		t.Errorf("maxString 个汉字应合法: %v", r.Errors)
	}
}

// TestChartSeriesPointsAlsoLimited series[].data 与 data 同一上限。
func TestChartSeriesPointsAlsoLimited(t *testing.T) {
	pts := manyStrs(maxChartPoints+1, func(i int) string { return fmt.Sprintf(`{"label":"%d","value":1}`, i) })
	raw := `{"type":"chart","data":[{"label":"a","value":1}],"series":[{"label":"s","data":` + pts + `}]}`
	if r := ValidateSpec(raw); r.OK {
		t.Fatal("series[].data 超限应判非法")
	}
}

// parseVendorRequired 从 vendor schema.ts 的 RAW_COMPONENT_SCHEMAS 块解析
// 各条目 schema([...]) 首参（必填字段），与 scripts/sync-dsh-genui.mjs --go
// 的解析同逻辑：条目名匹配「两空格缩进 + : schema(」，必填数组内只有字符串
// 字面量，取 schema( 之后第一个 `]`；m.index 是块内偏移，`]` 也在块内找。
func parseVendorRequired(t *testing.T) map[string][]string {
	t.Helper()
	rawBytes, err := os.ReadFile(vendorSchemaTSPath)
	if err != nil {
		t.Fatalf("读取 vendor schema.ts: %v", err)
	}
	rawSrc := string(rawBytes)
	start := strings.Index(rawSrc, "const RAW_COMPONENT_SCHEMAS")
	end := strings.Index(rawSrc[start:], "\n}")
	if start < 0 || end < 0 {
		t.Fatal("vendor schema.ts 结构变了：找不到 RAW_COMPONENT_SCHEMAS 边界")
	}
	block := rawSrc[start : start+end]
	entryRe := regexp.MustCompile(`(?m)^  '?([a-zA-Z][a-zA-Z0-9-]*)'?: schema\(`)
	fieldRe := regexp.MustCompile(`'([a-zA-Z0-9-]+)'`)
	out := map[string][]string{}
	for _, m := range entryRe.FindAllStringSubmatchIndex(block, -1) {
		name := block[m[2]:m[3]]
		from := m[1]
		close := strings.Index(block[from:], "]")
		if close < 0 {
			t.Fatalf("vendor schema.ts 结构变了：%s 的必填数组找不到收口", name)
		}
		arr := block[from : from+close]
		for _, f := range fieldRe.FindAllStringSubmatch(arr, -1) {
			out[name] = append(out[name], f[1])
		}
	}
	return out
}

// TestGenuiRequiredFieldsSync 必填表逐 type 对账（2026-12 审计 GA8-04）：
// limits.go 的 requiredFields 必须与 vendor schema([...]) 首参完全一致；
// vendor 有而表里没有的 type 只允许 oneOfRequired 手工段登记的（chart）。
func TestGenuiRequiredFieldsSync(t *testing.T) {
	vendor := parseVendorRequired(t)
	nonEmpty := map[string][]string{}
	for typ, req := range vendor {
		if len(req) > 0 {
			nonEmpty[typ] = req
		}
	}
	if len(nonEmpty) < 50 {
		t.Fatalf("vendor 必填条目解析过少（%d 条）——结构核对", len(nonEmpty))
	}
	for typ, req := range nonEmpty {
		got, ok := requiredFields[typ]
		if !ok {
			t.Errorf("vendor 必填的 %s 不在 requiredFields", typ)
			continue
		}
		if strings.Join(got, ",") != strings.Join(req, ",") {
			t.Errorf("%s 必填不一致：go=%v vendor=%v", typ, got, req)
		}
	}
	for typ := range requiredFields {
		if _, ok := nonEmpty[typ]; !ok {
			t.Errorf("requiredFields 的 %s 在 vendor 里必填为空或不存在", typ)
		}
	}
	for typ := range oneOfRequired {
		if len(vendor[typ]) != 0 {
			t.Errorf("oneOfRequired 的 %s 在 vendor 里已有必填首参，手工段应删", typ)
		}
	}
}
