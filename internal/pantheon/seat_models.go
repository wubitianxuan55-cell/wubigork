package pantheon

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

// 席位卡显示实际大模型（2026-12-07 用户令）：CLI 席在探针期就知道「本轮会用
// 哪个模型」的，直接静态读它自己的配置；读不出留空，首轮调用后流内 modelId
// 兜底回填（seatguard.parseSeatRunStats）。零网络、零模型调用、不猜。

// zcodeDefaultModel 静态解析 zcode headless 的缺省模型（不做席位覆盖时的
// 原生行为）。2026-12-07 本机实锤的解析链：~/.zcode/v2/provider_config.json
// 的 providerOrder[0] → 个人 providerRules 同条目的 personalModelIds/
// modelOrder → runtime 下发的 zcode-builtin.json 里该模板 builtinModelIds
// 首项（实弹=GLM-5.4）。桌面 GUI 的会话级选型不进 headless，不在链上。
func zcodeDefaultModel(home string) string {
	if home == "" {
		return ""
	}
	template := zcodeProviderOrderTemplate(home)
	if template == "" {
		return ""
	}
	personal, err := os.ReadFile(filepath.Join(home, ".zcode", "v2", "provider_config.json"))
	if err != nil {
		return ""
	}
	var pcfg struct {
		Config struct {
			ProviderConfigRules struct {
				ProviderRules []struct {
					ProviderID string `json:"providerId"`
					Config     struct {
						PersonalModelIds []string `json:"personalModelIds"`
						ModelOrder       []string `json:"modelOrder"`
					} `json:"config"`
				} `json:"providerRules"`
			} `json:"providerConfigRules"`
		} `json:"config"`
	}
	if json.Unmarshal(personal, &pcfg) != nil {
		return ""
	}
	for _, rule := range pcfg.Config.ProviderConfigRules.ProviderRules {
		if rule.ProviderID != template {
			continue
		}
		if len(rule.Config.PersonalModelIds) > 0 {
			return strings.TrimSpace(rule.Config.PersonalModelIds[0])
		}
		if len(rule.Config.ModelOrder) > 0 {
			return strings.TrimSpace(rule.Config.ModelOrder[0])
		}
	}
	newest := newestZcodeBuiltinFile(home)
	if newest == "" {
		return ""
	}
	data, err := os.ReadFile(newest)
	if err != nil {
		return ""
	}
	var bcfg struct {
		Config struct {
			ProviderConfigRules struct {
				TemplateRules []struct {
					TemplateID string `json:"templateId"`
					Config     struct {
						BuiltinModelIds []string `json:"builtinModelIds"`
					} `json:"config"`
				} `json:"templateRules"`
			} `json:"providerConfigRules"`
		} `json:"config"`
	}
	if json.Unmarshal(data, &bcfg) != nil {
		return ""
	}
	for _, rule := range bcfg.Config.ProviderConfigRules.TemplateRules {
		if rule.TemplateID == template && len(rule.Config.BuiltinModelIds) > 0 {
			return strings.TrimSpace(rule.Config.BuiltinModelIds[0])
		}
	}
	return ""
}

// codexModelLine 匹配 config.toml 顶层的 model = "…" 赋值（首个 [section]
// 之前才生效；model_provider/model_reasoning_effort 等以 model 开头的兄弟键
// 不匹配）。
var codexModelLine = regexp.MustCompile(`^model\s*=\s*"([^"]+)"`)

// codexConfiguredModel 读 ~/.codex/config.toml 的顶层 model（codex exec 不带
// --model/--profile 时即用它；2026-12-07 本机实弹 config=deepseek-flash，与
// rollout 会话档记录一致）。解析不出留空。
func codexConfiguredModel(home string) string {
	if home == "" {
		return ""
	}
	data, err := os.ReadFile(filepath.Join(home, ".codex", "config.toml"))
	if err != nil {
		return ""
	}
	for _, line := range strings.Split(string(data), "\n") {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "[") {
			break
		}
		if match := codexModelLine.FindStringSubmatch(trimmed); match != nil {
			return strings.TrimSpace(match[1])
		}
	}
	return ""
}

// dshSeatModel 是众神殿 DSH 席的显示模型。证据两级：上游部署缺省目录首项
// （llm-deepseek DEFAULT_MODELS[0] 源码实锤）+ 2026-12-07 本机会话档解压
// （250 行 73 处）实证该席实际用它。headless 投影器不吐模型事件、本地无
// 静态配置载体，故探针期锚部署缺省；非缺省部署（目录被替换）时此值过期，
// 与 zcode 目录链解析同边界。
const dshSeatModel = "deepseek-flash"

// zcodeSeatModelOverride 是众神殿 zcode 席的缺省模型（2026-12-07 用户令：
// GLM-5.3-Flash——思考轻、逐步快，直解 zcode 席 8 分钟总超时的常态死因）。
// zcode headless 无 --model 旗标，个人配置的 personalModelIds 也不驱动模板
// 缺省（两路实测都被 CLI 无视）；生效路径=gaea 自写内置目录层，把
// providerOrder[0] 模板的 builtinModelIds 首项换成该值，经
// ZCODE_BUILTIN_PROVIDER_CONFIG_FILE + ZCODE_BUILTIN_PROVIDER_BUNDLED_CONFIG_FILE
// 注入（实弹探针 modelId=GLM-5.3-Flash 确认生效）。
const zcodeSeatModelOverride = "GLM-5.3-Flash"

// zcodeProviderOrderTemplate 读个人配置的 providerOrder 首位（zcode 缺省
// provider 的模板/条目 ID）。
func zcodeProviderOrderTemplate(home string) string {
	if home == "" {
		return ""
	}
	personal, err := os.ReadFile(filepath.Join(home, ".zcode", "v2", "provider_config.json"))
	if err != nil {
		return ""
	}
	var pcfg struct {
		Config struct {
			ProviderOrder []string `json:"providerOrder"`
		} `json:"config"`
	}
	if json.Unmarshal(personal, &pcfg) != nil || len(pcfg.Config.ProviderOrder) == 0 {
		return ""
	}
	return strings.TrimSpace(pcfg.Config.ProviderOrder[0])
}

// newestZcodeBuiltinFile 定位最新一份 runtime 下发的内置目录
// （provider/平台/版本/endpoint 四层，WalkDir 兜层数变化）。
func newestZcodeBuiltinFile(home string) string {
	if home == "" {
		return ""
	}
	newest := ""
	var newestMod time.Time
	runtimeRoot := filepath.Join(home, ".zcode", "v2", "runtime", "provider")
	_ = filepath.WalkDir(runtimeRoot, func(path string, d os.DirEntry, err error) error {
		if err != nil || d.IsDir() || d.Name() != "zcode-builtin.json" {
			return nil
		}
		if info, err := d.Info(); err == nil && info.ModTime().After(newestMod) {
			newest, newestMod = path, info.ModTime()
		}
		return nil
	})
	return newest
}

// deriveZcodeBuiltinOverride 产出 gaea 自写的内置目录层：整份 JSON 原样保留
// （map 往返不丢未知键——目录里有账号模板/能力正则等大量未建模字段），仅把
// providerOrder[0] 模板的 builtinModelIds 首项换成席位缺省模型。该模型不在
// 目录里时不硬塞（模板没这档，塞了也被无视），返回 false 走原行为。
func deriveZcodeBuiltinOverride(home string) ([]byte, bool) {
	template := zcodeProviderOrderTemplate(home)
	if template == "" {
		return nil, false
	}
	newest := newestZcodeBuiltinFile(home)
	if newest == "" {
		return nil, false
	}
	data, err := os.ReadFile(newest)
	if err != nil {
		return nil, false
	}
	var doc map[string]interface{}
	if json.Unmarshal(data, &doc) != nil {
		return nil, false
	}
	config, _ := doc["config"].(map[string]interface{})
	rules, _ := config["providerConfigRules"].(map[string]interface{})
	templateRules, _ := rules["templateRules"].([]interface{})
	for _, item := range templateRules {
		rule, _ := item.(map[string]interface{})
		if traceString(rule["templateId"]) != template {
			continue
		}
		cfg, _ := rule["config"].(map[string]interface{})
		ids, _ := cfg["builtinModelIds"].([]interface{})
		found := -1
		for i, v := range ids {
			if traceString(v) == zcodeSeatModelOverride {
				found = i
				break
			}
		}
		if found < 0 {
			return nil, false
		}
		if found > 0 {
			rest := append(append([]interface{}{}, ids[:found]...), ids[found+1:]...)
			cfg["builtinModelIds"] = append([]interface{}{zcodeSeatModelOverride}, rest...)
		}
		out, err := json.Marshal(doc)
		if err != nil {
			return nil, false
		}
		return out, true
	}
	return nil, false
}
