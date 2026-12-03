//go:build ignore

// cache_replay_live.go — 真 API 取证探针（2026-12-01，南岸会话第 95 个请求
// 「服务端少报 5.6 万 token」）。把会话消息文件的前 N 条消息与事件日志里第 K 个
// request_header 记录的工具面，按 gaea 桥接层/客户端完全相同的序列化形态重发给
// DeepSeek，只读它返回的 usage。key 经 config.Load()+secure.DecryptString 取
// （与 app 同一读取链），不落盘、不打印。走原始 HTTP，不进用量统计。
//
// 运行（仓根）：
//
//	go run scripts/cache_replay_live.go -mode replay  -model deepseek-flash
//	go run scripts/cache_replay_live.go -mode anthropic -model deepseek-flash -maxout 16
//	go run scripts/cache_replay_live.go -mode synth -bign 5 -bigbytes 20000 -finaluser true
package main

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/ai"
	"github.com/gaea/gaea/internal/config"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/provider/bridge"
	"github.com/gaea/gaea/internal/gaea/secure"
	"github.com/gaea/gaea/internal/modelengine"
)

const (
	sessionBase  = "D:/新工作/2630沿江一公里/南岸/.gaea/sessions/work/20261201-120230.849201200-gaea"
	cutMessages  = 223 // 第 95 个请求发出时的消息条数（第 95 条 assistant 消息之前）
	headerIndex  = 95  // 事件日志里第几个 request_header
	chatURL      = "https://api.deepseek.com/chat/completions"
	anthropicURL = "https://api.deepseek.com/anthropic/v1/messages"
)

var (
	mode      = flag.String("mode", "replay", "replay | anthropic | synth | synth-anthropic")
	modelName = flag.String("model", "deepseek-flash", "")
	maxOut    = flag.Int("maxout", 0, "max_tokens（0=不发，与 gaea 一致）")
	bigN      = flag.Int("bign", 0, "synth：每个工具回合里大结果的条数")
	bigBytes  = flag.Int("bigbytes", 20000, "synth：每条大结果的字节数")
	smallN    = flag.Int("smalln", 0, "synth：每个工具回合里小结果（约 200B）的条数")
	finalUser = flag.Bool("finaluser", true, "synth：true=以「收尾回答+用户消息」结束（回合边界）；false=以工具结果结束（回合中段）")
	turns     = flag.Int("turns", 1, "synth：已完成的工具回合数")
	filler    = flag.String("filler", "mix", "synth：填充文本 mix | ascii | cjk")
	withReas  = flag.Bool("reasoning", false, "replay：assistant 消息回传 reasoning_content（会话文件里有，gaea 桥接层平时不上送）")
)

// buildRawChat 与 toChatRequest 同形，但 assistant 消息可携带 reasoning_content
// （ai.ChatMessage 没有该字段，所以这里手装 JSON）。
func buildRawChat(msgs []provider.Message, tools []provider.ToolSchema, temperature float64) ([]byte, error) {
	outMsgs := make([]map[string]any, 0, len(msgs))
	withReasoning := 0
	reasonBytes := 0
	for _, m := range msgs {
		mm := map[string]any{"role": string(m.Role), "content": m.Content}
		switch m.Role {
		case provider.RoleTool:
			mm["tool_call_id"] = m.ToolCallID
			if m.Name != "" {
				mm["name"] = m.Name
			}
		case provider.RoleAssistant:
			if len(m.ToolCalls) > 0 {
				calls := make([]map[string]any, 0, len(m.ToolCalls))
				for _, tc := range m.ToolCalls {
					calls = append(calls, map[string]any{"id": tc.ID, "type": "function",
						"function": map[string]any{"name": tc.Name, "arguments": tc.Arguments}})
				}
				mm["tool_calls"] = calls
			}
			if *withReas && strings.TrimSpace(m.ReasoningContent) != "" {
				mm["reasoning_content"] = m.ReasoningContent
				withReasoning++
				reasonBytes += len(m.ReasoningContent)
			}
		}
		outMsgs = append(outMsgs, mm)
	}
	cts := make([]ai.ChatToolSchema, 0, len(tools))
	for _, t := range tools {
		cts = append(cts, ai.ChatToolSchema{Type: "function",
			Function: ai.ChatToolFunctionSpec{Name: t.Name, Description: strings.TrimSpace(t.Description), Parameters: t.Parameters}})
	}
	body := map[string]any{"model": *modelName, "messages": outMsgs, "tools": cts, "temperature": temperature,
		"stream": true, "stream_options": map[string]any{"include_usage": true}}
	if *maxOut > 0 {
		body["max_tokens"] = *maxOut
	}
	b, err := json.Marshal(body)
	fmt.Printf("raw chat body: messages=%d withReasoning=%d reasoningBytes=%d\n", len(outMsgs), withReasoning, reasonBytes)
	return b, err
}

func fatal(step string, err error) {
	fmt.Println("FAIL ", step, ": ", err)
	os.Exit(1)
}

func loadSession() ([]provider.Message, []provider.ToolSchema) {
	mf, err := os.Open(sessionBase + ".jsonl")
	if err != nil {
		fatal("open messages", err)
	}
	defer mf.Close()
	sc := bufio.NewScanner(mf)
	sc.Buffer(make([]byte, 0, 1<<20), 64<<20)
	var msgs []provider.Message
	for sc.Scan() {
		line := bytes.TrimSpace(sc.Bytes())
		if len(line) == 0 {
			continue
		}
		var m provider.Message
		if err := json.Unmarshal(line, &m); err != nil {
			fatal("unmarshal message", err)
		}
		msgs = append(msgs, m)
	}
	lf, err := os.Open(sessionBase + ".gaea-log.jsonl")
	if err != nil {
		fatal("open log", err)
	}
	defer lf.Close()
	ls := bufio.NewScanner(lf)
	ls.Buffer(make([]byte, 0, 1<<20), 64<<20)
	var tools []provider.ToolSchema
	seen := 0
	for ls.Scan() {
		line := bytes.TrimSpace(ls.Bytes())
		if len(line) == 0 || !bytes.Contains(line, []byte("request_header")) {
			continue
		}
		var ev map[string]json.RawMessage
		if err := json.Unmarshal(line, &ev); err != nil || string(ev["kind"]) != "\"request_header\"" {
			continue
		}
		seen++
		if seen != headerIndex {
			continue
		}
		var payload map[string]json.RawMessage
		if err := json.Unmarshal(ev["payload"], &payload); err != nil {
			fatal("payload", err)
		}
		var rawTools []map[string]json.RawMessage
		if err := json.Unmarshal(payload["tools"], &rawTools); err != nil {
			fatal("tools", err)
		}
		for _, tm := range rawTools {
			var schemaStr string // 日志里 schema 是 json.Marshal(ToolSchema) 的字符串形态
			if err := json.Unmarshal(tm["schema"], &schemaStr); err != nil {
				fatal("tool schema string", err)
			}
			var ts provider.ToolSchema
			if err := json.Unmarshal([]byte(schemaStr), &ts); err != nil {
				fatal("tool schema", err)
			}
			tools = append(tools, ts)
		}
		break
	}
	if len(tools) == 0 {
		fatal("tools", fmt.Errorf("no tools found for header #%d", headerIndex))
	}
	return msgs, tools
}

// toChatRequest 与 bridge.toChatMessages / toChatTools 逐字段相同的转换（无图路径），
// 再做 ai.Client.ChatStream 的序列化前处理。
func toChatRequest(msgs []provider.Message, tools []provider.ToolSchema, temperature float64) *ai.ChatRequest {
	cms := make([]ai.ChatMessage, 0, len(msgs))
	for _, m := range msgs {
		cm := ai.ChatMessage{Role: string(m.Role), Content: m.Content, ToolCallID: m.ToolCallID, Name: m.Name}
		for _, tc := range m.ToolCalls {
			cm.ToolCalls = append(cm.ToolCalls, ai.ChatToolCall{ID: tc.ID, Type: "function",
				Function: ai.ChatToolFunction{Name: tc.Name, Arguments: tc.Arguments}})
		}
		cms = append(cms, cm)
	}
	cts := make([]ai.ChatToolSchema, 0, len(tools))
	for _, t := range tools {
		cts = append(cts, ai.ChatToolSchema{Type: "function",
			Function: ai.ChatToolFunctionSpec{Name: t.Name, Description: strings.TrimSpace(t.Description), Parameters: t.Parameters}})
	}
	req := &ai.ChatRequest{Model: *modelName, Messages: cms, Tools: cts, Temperature: temperature, MaxTokens: *maxOut}
	req.Stream = true
	req.StreamOptions = &ai.ChatStreamOptions{IncludeUsage: true}
	return req
}

// toAnthropic 把同一份消息转成 Anthropic Messages 协议（DSH 走的那条路）。
func toAnthropic(msgs []provider.Message, tools []provider.ToolSchema, maxTokens int) ([]byte, error) {
	amsgs := []map[string]any{}
	cur := ""
	var blocks []any
	flush := func() {
		if len(blocks) > 0 {
			amsgs = append(amsgs, map[string]any{"role": cur, "content": blocks})
			blocks = nil
		}
	}
	push := func(role string, b any) {
		if role != cur {
			flush()
			cur = role
		}
		blocks = append(blocks, b)
	}
	sys := ""
	nl2 := string(rune(10)) + string(rune(10))
	for _, m := range msgs {
		switch m.Role {
		case provider.RoleSystem:
			sys += m.Content + nl2
		case provider.RoleUser:
			push("user", map[string]any{"type": "text", "text": m.Content})
		case provider.RoleAssistant:
			if strings.TrimSpace(m.Content) != "" {
				push("assistant", map[string]any{"type": "text", "text": m.Content})
			}
			for _, tc := range m.ToolCalls {
				input := map[string]any{}
				_ = json.Unmarshal([]byte(tc.Arguments), &input)
				if input == nil {
					input = map[string]any{}
				}
				push("assistant", map[string]any{"type": "tool_use", "id": tc.ID, "name": tc.Name, "input": input})
			}
		case provider.RoleTool:
			push("user", map[string]any{"type": "tool_result", "tool_use_id": m.ToolCallID, "content": m.Content})
		}
	}
	flush()
	atools := make([]map[string]any, 0, len(tools))
	for _, t := range tools {
		schema := map[string]any{}
		_ = json.Unmarshal(t.Parameters, &schema)
		atools = append(atools, map[string]any{"name": t.Name, "description": strings.TrimSpace(t.Description), "input_schema": schema})
	}
	return json.Marshal(map[string]any{"model": *modelName, "max_tokens": maxTokens, "stream": true,
		"system": sys, "tools": atools, "messages": amsgs})
}

func fillText(n int, kind string) string {
	unit := "项目成本测算 清单项 定额编号 工料机 单位 数量 单价 合价 row 0123456789;"
	if kind == "ascii" {
		unit = "cost item quota code labour material machine unit qty price amount row 0123456789;"
	} else if kind == "cjk" {
		unit = "项目成本测算清单项定额编号工料机单位数量单价合价备注说明第行;"
	}
	return strings.Repeat(unit, n/len(unit)+1)[:n]
}

func envelope(n int, kind string, t, i int) string {
	payload, _ := json.Marshal(map[string]any{"result": fillText(n, kind), "tool": "bash"})
	body, _ := json.Marshal(map[string]any{"ok": true, "success": true, "code": "ok", "data": json.RawMessage(payload), "tag": fmt.Sprintf("t%d_%d", t, i)})
	return string(body)
}

func synthMessages(sys provider.Message) []provider.Message {
	msgs := []provider.Message{sys}
	for t := 1; t <= *turns; t++ {
		args, _ := json.Marshal(map[string]any{"command": fmt.Sprintf("echo turn%d", t)})
		msgs = append(msgs, provider.Message{Role: provider.RoleUser, Content: fmt.Sprintf("第 %d 轮：请执行工具并汇报。", t)})
		calls := make([]provider.ToolCall, 0, *bigN+*smallN)
		for i := 0; i < *bigN+*smallN; i++ {
			calls = append(calls, provider.ToolCall{ID: fmt.Sprintf("call_synth_t%d_%d", t, i), Name: "bash", Arguments: string(args)})
		}
		msgs = append(msgs, provider.Message{Role: provider.RoleAssistant, ToolCalls: calls})
		for i := 0; i < *bigN+*smallN; i++ {
			size := 200
			if i < *bigN {
				size = *bigBytes
			}
			msgs = append(msgs, provider.Message{Role: provider.RoleTool, ToolCallID: calls[i].ID, Name: "bash", Content: envelope(size, *filler, t, i)})
		}
		if *finalUser || t < *turns {
			msgs = append(msgs, provider.Message{Role: provider.RoleAssistant, Content: "已完成，结果如上。"})
		}
	}
	if *finalUser {
		msgs = append(msgs, provider.Message{Role: provider.RoleUser, Content: "继续"})
	}
	return msgs
}

func post(ctx context.Context, url string, headers map[string]string, body []byte) (*http.Response, time.Time) {
	req, err := http.NewRequestWithContext(ctx, "POST", url, bytes.NewReader(body))
	if err != nil {
		fatal("new request", err)
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	start := time.Now()
	resp, err := (&http.Client{Timeout: 6 * time.Minute}).Do(req)
	if err != nil {
		fatal("do", err)
	}
	if resp.StatusCode != 200 {
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 800))
		fatal("http", fmt.Errorf("status=%d body=%s", resp.StatusCode, string(raw)))
	}
	return resp, start
}

func num(m map[string]any, k string) float64 {
	if v, ok := m[k].(float64); ok {
		return v
	}
	return 0
}

func main() {
	flag.Parse()
	all, tools := loadSession()
	cfg := config.Load()
	key, _ := secure.DecryptString(cfg.DeepseekAPIKey)
	if key == "" {
		fatal("key", fmt.Errorf("DeepSeek key is empty"))
	}
	ctx, cancel := context.WithTimeout(context.Background(), 7*time.Minute)
	defer cancel()
	hdr := map[string]string{"Content-Type": "application/json", "Authorization": "Bearer " + key, "Accept": "text/event-stream"}
	contentBytes := 0
	for _, m := range all[:cutMessages] {
		contentBytes += len(m.Content)
	}
	var body []byte
	var err error
	var desc string
	switch *mode {
	case "glmcheck":
		// 小请求实弹：GLM 是否接受 assistant 消息携带 reasoning_content（几十 token）。
		gk, _ := secure.DecryptString(cfg.GLMAPIKey)
		if gk == "" {
			fatal("glm key", fmt.Errorf("empty"))
		}
		args, _ := json.Marshal(map[string]any{"path": "."})
		gbody, _ := json.Marshal(map[string]any{
			"model": *modelName, "stream": true, "stream_options": map[string]any{"include_usage": true},
			"tools": []any{map[string]any{"type": "function", "function": map[string]any{"name": "ls", "description": "list dir",
				"parameters": map[string]any{"type": "object", "properties": map[string]any{"path": map[string]any{"type": "string"}}}}}},
			"messages": []any{
				map[string]any{"role": "system", "content": "你是助手。"},
				map[string]any{"role": "user", "content": "列一下目录"},
				map[string]any{"role": "assistant", "content": "", "reasoning_content": "用户要列目录，调用 ls。",
					"tool_calls": []any{map[string]any{"id": "call_glmcheck_1", "type": "function", "function": map[string]any{"name": "ls", "arguments": string(args)}}}},
				map[string]any{"role": "tool", "tool_call_id": "call_glmcheck_1", "content": "a.txt"},
				map[string]any{"role": "assistant", "content": "目录里有 a.txt。", "reasoning_content": "看到结果了。"},
				map[string]any{"role": "user", "content": "继续"},
			},
		})
		fmt.Printf("SEND mode=glmcheck model=%s bodyBytes=%d\n", *modelName, len(gbody))
		gresp, gstart := post(ctx, "https://open.bigmodel.cn/api/paas/v4/chat/completions", map[string]string{
			"Content-Type": "application/json", "Authorization": "Bearer " + gk, "Accept": "text/event-stream"}, gbody)
		defer gresp.Body.Close()
		gsc := bufio.NewScanner(gresp.Body)
		gsc.Buffer(make([]byte, 0, 64<<10), 4<<20)
		var gusage map[string]any
		gerr := ""
		for gsc.Scan() {
			line := strings.TrimSpace(gsc.Text())
			if !strings.HasPrefix(line, "data:") {
				continue
			}
			data := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
			if data == "[DONE]" {
				break
			}
			var obj map[string]any
			if json.Unmarshal([]byte(data), &obj) != nil {
				continue
			}
			if u, ok := obj["usage"].(map[string]any); ok && len(u) > 0 {
				gusage = u
			}
			if e, ok := obj["error"]; ok {
				b, _ := json.Marshal(e)
				gerr = string(b)
			}
		}
		fmt.Printf("GLM RESULT usage=%v error=%q elapsed=%s\n", gusage, gerr, time.Since(gstart).Round(time.Millisecond))
		return
	case "e2e":
		// 走修好后的真实生产路径：bridge（回传 reasoning_content）→ ai.Client（按引擎
		// 决定是否上送）→ 引擎管理器解析端点/Key（engines.json，与 app.go 同源装配）。
		// 只发一次，读 Usage 块。注意 This call 会按引擎管理器口径进用量统计。
		dk, _ := secure.DecryptString(cfg.DeepseekAPIKey)
		mgr := modelengine.NewManager("", dk)
		if err := mgr.LoadState(filepath.Join(os.Getenv("APPDATA"), "gaea", "whisper_data", "engines.json")); err != nil {
			fatal("engines.json", err)
		}
		client := ai.NewClient(cfg)
		client.SetEngineManager(mgr)
		bridge.SetClient(client)
		bridge.SetFeature("deepseek", *modelName)
		prov, err := provider.NewLLM(provider.LLMKindWubigrok, provider.Config{Name: "gaea", Model: *modelName, Engine: "deepseek"})
		if err != nil {
			fatal("provider", err)
		}
		start := time.Now()
		ch, err := prov.Stream(ctx, provider.Request{Messages: all[:cutMessages], Tools: tools, Temperature: cfg.DefaultTemperature, ConvID: "cache-replay-probe"})
		if err != nil {
			fatal("stream", err)
		}
		text := 0
		for c := range ch {
			switch c.Type {
			case provider.ChunkUsage:
				fmt.Printf("E2E usage: prompt=%d hit=%d miss=%d completion=%d\n", c.Usage.PromptTokens, c.Usage.CacheHitTokens, c.Usage.CacheMissTokens, c.Usage.CompletionTokens)
			case provider.ChunkError:
				fmt.Println("E2E stream error:", c.Err)
			case provider.ChunkText:
				text += len([]rune(c.Text))
			}
		}
		fmt.Printf("E2E done elapsed=%s outputChars=%d\n", time.Since(start).Round(time.Millisecond), text)
		return
	case "replay", "anthropic":
		msgs := all[:cutMessages]
		if *mode == "replay" && !*withReas {
			body, err = json.Marshal(toChatRequest(msgs, tools, cfg.DefaultTemperature))
			desc = fmt.Sprintf("replay cut=%d", cutMessages)
		} else if *mode == "replay" {
			body, err = buildRawChat(msgs, tools, cfg.DefaultTemperature)
			desc = fmt.Sprintf("replay+reasoning cut=%d", cutMessages)
		} else {
			mt := *maxOut
			if mt <= 0 {
				mt = 16
			}
			body, err = toAnthropic(msgs, tools, mt)
			hdr["anthropic-version"] = "2023-06-01"
			desc = fmt.Sprintf("anthropic cut=%d", cutMessages)
		}
	case "synth", "synth-anthropic":
		msgs := synthMessages(all[0])
		for _, m := range msgs {
			contentBytes += len(m.Content)
		}
		if *mode == "synth" {
			body, err = json.Marshal(toChatRequest(msgs, tools, cfg.DefaultTemperature))
		} else {
			mt := *maxOut
			if mt <= 0 {
				mt = 16
			}
			body, err = toAnthropic(msgs, tools, mt)
			hdr["anthropic-version"] = "2023-06-01"
		}
		desc = fmt.Sprintf("synth turns=%d bign=%d bigbytes=%d smalln=%d finaluser=%v filler=%s", *turns, *bigN, *bigBytes, *smallN, *finalUser, *filler)
	default:
		fatal("mode", fmt.Errorf("unknown mode %q", *mode))
	}
	if err != nil {
		fatal("marshal", err)
	}
	sum := sha256.Sum256(body)
	url := chatURL
	if strings.HasSuffix(*mode, "anthropic") {
		url = anthropicURL
	}
	fmt.Printf("SEND mode=%s model=%s url=%s bodyBytes=%d contentBytes=%d sha256=%x | %s\n", *mode, *modelName, url, len(body), contentBytes, sum[:8], desc)
	resp, start := post(ctx, url, hdr, body)
	defer resp.Body.Close()
	sc := bufio.NewScanner(resp.Body)
	sc.Buffer(make([]byte, 0, 64<<10), 16<<20)
	var usageChat map[string]any
	in, cr, cw, out := 0.0, 0.0, 0.0, 0.0
	finish := ""
	outChars := 0
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if strings.HasPrefix(line, "event:") {
			continue
		}
		if !strings.HasPrefix(line, "data:") {
			continue
		}
		data := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
		if data == "[DONE]" {
			break
		}
		var obj map[string]any
		if json.Unmarshal([]byte(data), &obj) != nil {
			continue
		}
		if u, ok := obj["usage"].(map[string]any); ok && len(u) > 0 {
			usageChat = u
		}
		if ch, ok := obj["choices"].([]any); ok && len(ch) > 0 {
			if c0, ok := ch[0].(map[string]any); ok {
				if fr, ok := c0["finish_reason"].(string); ok && fr != "" {
					finish = fr
				}
				if d, ok := c0["delta"].(map[string]any); ok {
					if t, ok := d["content"].(string); ok {
						outChars += len([]rune(t))
					}
					if r, ok := d["reasoning_content"].(string); ok {
						outChars += len([]rune(r))
					}
				}
			}
		}
		// Anthropic Messages 流
		if obj["type"] == "message_start" {
			if m, ok := obj["message"].(map[string]any); ok {
				if u, ok := m["usage"].(map[string]any); ok {
					in += num(u, "input_tokens")
					cr += num(u, "cache_read_input_tokens")
					cw += num(u, "cache_creation_input_tokens")
					out += num(u, "output_tokens")
				}
			}
		}
		if obj["type"] == "message_delta" {
			if u, ok := obj["usage"].(map[string]any); ok {
				in += num(u, "input_tokens")
				cr += num(u, "cache_read_input_tokens")
				cw += num(u, "cache_creation_input_tokens")
				out += num(u, "output_tokens")
			}
		}
		if obj["type"] == "error" {
			fmt.Println("STREAM ERROR:", data)
		}
	}
	elapsed := time.Since(start).Round(time.Millisecond)
	if strings.HasSuffix(*mode, "anthropic") {
		fmt.Printf("RESULT prompt(input+cacheRead+cacheWrite)=%.0f input=%.0f cacheRead=%.0f cacheWrite=%.0f output=%.0f elapsed=%s\n", in+cr+cw, in, cr, cw, out, elapsed)
		return
	}
	if usageChat == nil {
		fatal("usage", fmt.Errorf("no usage in stream (finish=%q)", finish))
	}
	pt, ht, mt := num(usageChat, "prompt_tokens"), num(usageChat, "prompt_cache_hit_tokens"), num(usageChat, "prompt_cache_miss_tokens")
	fmt.Printf("RESULT prompt_tokens=%.0f hit=%.0f miss=%.0f output=%.0f finish=%q outChars=%d elapsed=%s\n",
		pt, ht, mt, num(usageChat, "completion_tokens"), finish, outChars, elapsed)
}
