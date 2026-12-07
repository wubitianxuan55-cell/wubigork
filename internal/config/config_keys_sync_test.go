package config

// config_keys_sync_test.go — config 五处键登记的跨位同步守卫（2026-12 审计
// GA7-05）。同一个键要同时出现在 config_keys.go 常量、configFile json 字段、
// config_load.go 载入块、config_save.go saveSetters（应用层 cfgMemSetters 暂
// 不在机器对账面），此前漏登记不报错，已漂移出四组坏键（tts_backend 只有保存
// 行没有载入行、active_asr_* 只有载入行没有保存行、voice_chat_llm 全处齐全却
// 零读者、realtime_* 只剩常量）。本文件用与 scripts 同款的源码解析把「漏登记」
// 变成测试红。完整的键元数据表重构（configFile/Config 合并）另行。

import (
	"os"
	"regexp"
	"strings"
	"testing"
)

type configKeyInventory struct {
	consts  map[string]string // json 名 → 常量名（KeyXxx）
	fields  map[string]string // json 名 → configFile Go 字段名
	types   map[string]string // json 名 → configFile 字段类型（string / *bool / int…）
	setters map[string]bool   // saveSetters 登记的常量名
	loadStr map[string]bool   // applyConfigFile 里 `if cf.X != "" { cfg.X = cf.X }` 的字符串族
	loadAny map[string]bool   // applyConfigFile 里任何 cf.X 提及
}

func parseConfigKeyInventory(t *testing.T) configKeyInventory {
	t.Helper()
	read := func(p string) string {
		b, err := os.ReadFile(p)
		if err != nil {
			t.Fatalf("读取 %s: %v", p, err)
		}
		return string(b)
	}
	keysSrc := read("config_keys.go")
	typesSrc := read("config_types.go")
	loadSrc := read("config_load.go")
	saveSrc := read("config_save.go")

	inv := configKeyInventory{
		consts:  map[string]string{},
		fields:  map[string]string{},
		types:   map[string]string{},
		setters: map[string]bool{},
		loadStr: map[string]bool{},
		loadAny: map[string]bool{},
	}

	for _, m := range regexp.MustCompile(`\b(Key[A-Za-z0-9]+)\s*=\s*"([a-z0-9_]+)"`).FindAllStringSubmatch(keysSrc, -1) {
		inv.consts[m[2]] = m[1]
	}

	tc := strings.Index(typesSrc, "type configFile struct")
	tend := strings.Index(typesSrc[tc:], "\n}")
	if tc < 0 || tend < 0 {
		t.Fatal("config_types.go 结构变了：找不到 configFile 结构体")
	}
	fieldRe := regexp.MustCompile(`(?m)^\t(\w+)\s+([^\s` + "`" + `]+)\s+` + "`" + `json:"([a-z0-9_]+)`)
	for _, m := range fieldRe.FindAllStringSubmatch(typesSrc[tc:tc+tend], -1) {
		inv.fields[m[3]] = m[1]
		inv.types[m[3]] = m[2]
	}

	for _, m := range regexp.MustCompile(`(?m)^\t(Key[A-Za-z0-9]+):`).FindAllStringSubmatch(saveSrc, -1) {
		inv.setters[m[1]] = true
	}

	lc := strings.Index(loadSrc, "func applyConfigFile")
	lend := strings.Index(loadSrc[lc:], "\nfunc ")
	if lc < 0 {
		t.Fatal("config_load.go 结构变了：找不到 applyConfigFile")
	}
	if lend < 0 {
		lend = len(loadSrc) - lc // applyConfigFile 是文件最后一个函数
	}
	block := loadSrc[lc : lc+lend]
	// RE2 无反向引用：三个捕获组在代码里比对（同名字段直赋才算字符串族载入块）。
	strRe := regexp.MustCompile(`if cf\.(\w+) != "" \{\n\s*cfg\.(\w+) = cf\.(\w+)`)
	for _, m := range strRe.FindAllStringSubmatch(block, -1) {
		if m[1] == m[2] && m[2] == m[3] {
			inv.loadStr[m[1]] = true
		}
	}
	for _, m := range regexp.MustCompile(`cf\.(\w+)`).FindAllStringSubmatch(block, -1) {
		inv.loadAny[m[1]] = true
	}
	return inv
}

// 老键迁移回退：func_whisper_* 经「2.x 聊天/轻语合并」块间接喂给 func_chat_*，
// 不走字符串族直赋，登记白名单（改迁移时同步这里）。
var configLoadStrWhitelist = map[string]string{
	"FuncWhisperEngine": "老配置迁移回退（applyConfigFile 的 func_chat 合并块）",
	"FuncWhisperModel":  "老配置迁移回退（applyConfigFile 的 func_chat 合并块）",
}

// json-only 字段白名单：不再写入（无常量、无保存行），字段保留是为了老 config
// 的迁移回退（applyConfigFile 的 func_chat 合并块读它们）。新增此类字段须登记。
var configJSONOnlyFields = map[string]string{
	"func_whisper_engine":  "不再写入；func_chat 合并块读它迁移老配置",
	"func_whisper_model":   "同上",
	"func_whisper_enabled": "同上",
}

func TestConfigKeySitesInSync(t *testing.T) {
	inv := parseConfigKeyInventory(t)
	if len(inv.consts) < 80 || len(inv.fields) < 80 || len(inv.setters) < 80 {
		t.Fatalf("键登记解析过少：常量 %d / json 字段 %d / saveSetters %d——解析器与文件结构核对",
			len(inv.consts), len(inv.fields), len(inv.setters))
	}

	// ① 常量 ↔ configFile json 字段 一一对应。
	for jsonName, constName := range inv.consts {
		if _, ok := inv.fields[jsonName]; !ok {
			t.Errorf("常量 %s（%s）没有对应的 configFile json 字段", constName, jsonName)
		}
	}
	for jsonName, fieldName := range inv.fields {
		if _, ok := inv.consts[jsonName]; !ok {
			if configJSONOnlyFields[jsonName] != "" {
				continue // 老键迁移回退的 json-only 字段：有登记、有理由
			}
			t.Errorf("configFile 字段 %s（%s）没有对应的 Key 常量——json 键游离于登记面", fieldName, jsonName)
		}
	}

	// ② 常量 ↔ saveSetters 一一对应（缺保存行 = Save 报「不支持的配置项」，
	//    active_asr_* 曾中招；多余行 = 键已退役没摘）。
	for jsonName, constName := range inv.consts {
		if !inv.setters[constName] {
			t.Errorf("常量 %s（%s）没有 saveSetters 保存行", constName, jsonName)
		}
	}
	for setterKey := range inv.setters {
		found := false
		for _, constName := range inv.consts {
			if constName == setterKey {
				found = true
				break
			}
		}
		if !found {
			t.Errorf("saveSetters 的 %s 没有对应的 Key 常量", setterKey)
		}
	}

	// ③ 字符串族字段必须有载入块（tts_backend 曾只有保存行没有载入行，
	//    改完重启恒回缺省）。非 string 类型（*bool / 数字）走各自模式，不查。
	for jsonName, fieldName := range inv.fields {
		if inv.types[jsonName] != "string" || configLoadStrWhitelist[fieldName] != "" {
			continue
		}
		if !inv.loadStr[fieldName] {
			t.Errorf("字符串字段 %s（%s）没有 applyConfigFile 载入块", fieldName, jsonName)
		}
	}

	// ④ 载入块不落空：每个字符串族载入块都要对应一个 configFile string 字段。
	for fieldName := range inv.loadStr {
		if _, ok := inv.fieldsByGoName(fieldName); !ok {
			t.Errorf("applyConfigFile 的载入块 %s 没有对应的 configFile 字段", fieldName)
		}
	}
}

// fieldsByGoName 按 Go 字段名反查 json 名（④ 用；主表以 json 名为键）。
func (inv configKeyInventory) fieldsByGoName(goName string) (string, bool) {
	for jsonName, f := range inv.fields {
		if f == goName {
			return jsonName, true
		}
	}
	return "", false
}
