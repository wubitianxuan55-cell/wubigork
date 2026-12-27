package wenxues

// wenxue_v4_character_import_test.go — V4 internal/app/wenxue_character_import_test.go
// 的移植件（2026-12-27 测试移植批；测试函数名与 V4 原样保留）。
// 覆盖：全字段映射六节落卡（与前端 cardFromLibraryChar 同源契约）、来源 id
// 记档、overwrite 显式闸、按名/按 id 精确导入、多同名/无命中错误、list 回执
// 库内同名命中。
//
// 机械改写：V4 角色库经 App.charLib（读写 Store，测试 seed 走 Upsert）；V5 旁车
// 是只读瘦客户端（characterlib.NewStore 只读打开）——测试改为先用 modernc sqlite
// 直接建库播种（建 characters 表+插行），再交给 characterlib.NewStore 只读消费，
// 断言口径不变。charLib 缝=包级 wenxues.CharLib（nil=未初始化语义同 V4）。

import (
	"database/sql"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"gaea-sidecar/internal/characterlib"

	_ "modernc.org/sqlite"
)

// charlibSeedSchema 按 V5 characterlib 的读列序建表（COALESCE 兜列与
// store.go characterCols 对齐）。
const charlibSeedSchema = `CREATE TABLE characters (
	id TEXT PRIMARY KEY, name TEXT, kind TEXT, gender TEXT, age TEXT, tags TEXT,
	portrait_url TEXT, reference_images TEXT, gallery_images TEXT, reference_scores TEXT,
	role_type TEXT, personality TEXT, background TEXT, appearance TEXT, figure TEXT,
	motivation TEXT, arc TEXT, status TEXT, notes TEXT, dialogue_samples TEXT,
	chat_enabled INTEGER DEFAULT 0, dims TEXT DEFAULT '', voice_guide TEXT, behavior_rules TEXT,
	emotion_logic TEXT, hidden_persona TEXT, tts_voice_id TEXT, tts_desc TEXT, tts_line TEXT,
	assistant_id TEXT, hidden INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT
)`

// wenxueImportTestEnv 角色库导入测试台：播种式只读角色库 + 临时单书工作空间
// （预建 章节/ 过 V5 写锚检查）。库文件落 os.TempDir 自管清理（Windows 下
// db.Close 后句柄释放有延迟，t.TempDir 严格清理会误报——V4 同款纪律）。
func wenxueImportTestEnv(t *testing.T) (lib *characterlib.Store, root string) {
	t.Helper()
	root = t.TempDir()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot("") })
	if err := os.MkdirAll(filepath.Join(root, "章节"), 0o755); err != nil {
		t.Fatal(err)
	}

	libDir := filepath.Join(os.TempDir(), "gaea-wenxue-charlib-import-"+t.Name())
	_ = os.RemoveAll(libDir)
	if err := os.MkdirAll(libDir, 0o755); err != nil {
		t.Fatal(err)
	}
	dbPath := filepath.Join(libDir, "characterlib.db")
	seed, err := sql.Open("sqlite", dbPath)
	if err != nil {
		t.Fatalf("播种库打开失败: %v", err)
	}
	if _, err := seed.Exec(charlibSeedSchema); err != nil {
		t.Fatalf("播种建表失败: %v", err)
	}
	t.Cleanup(func() {
		_ = seed.Close()
		_ = lib.Close()
		// 句柄释放有延迟：重试 RemoveAll 数次（cf. characterlib store_test 先例）
		for i := 0; i < 10; i++ {
			if os.RemoveAll(libDir) == nil {
				break
			}
			time.Sleep(200 * time.Millisecond)
		}
	})

	lib = characterlib.NewStore(dbPath)
	CharLib = lib
	seedDB = seed
	return lib, root
}

// seedDB 当前测试的播种库句柄（wenxueImportTestEnv 打开，cleanup 关闭）。
var seedDB *sql.DB

// seedLibChar 往播种库里插一张角色卡（V4 Upsert 的测试播种形态：同 id 整卡替换）。
func seedLibChar(t *testing.T, id, name string, mutate func(*characterlib.Character)) {
	t.Helper()
	c := &characterlib.Character{
		ID: id, Name: name, Kind: characterlib.KindCustom,
		Gender: "女", Age: "24", Tags: []string{"侦探", "冷静"},
		RoleType:    "protagonist",
		Personality: "外冷内热，观察力惊人",
		Background:  "前刑警，因冤案离职，如今开侦探社。",
		Appearance:  "黑色长发，左眉有疤",
		Figure:      "高挑清瘦",
		Motivation:  "查明当年冤案真相",
		Arc:         "从独行侠到学会信任搭档",
		Status:      "Alive",
		Notes:       "常年失眠，靠浓咖啡续命",
		DialogueSamples: []string{
			"证据不会说谎，人才会。",
			"案子结了，人还得往前走。",
		},
	}
	if mutate != nil {
		mutate(c)
	}
	tags, _ := json.Marshal(c.Tags)
	samples, _ := json.Marshal(c.DialogueSamples)
	now := time.Now().UTC().Format(time.RFC3339Nano)
	if _, err := seedDB.Exec(`INSERT OR REPLACE INTO characters
		(id, name, kind, gender, age, tags, role_type, personality, background, appearance,
		 figure, motivation, arc, status, notes, dialogue_samples, created_at, updated_at)
		VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		c.ID, c.Name, c.Kind, c.Gender, c.Age, string(tags), c.RoleType, c.Personality,
		c.Background, c.Appearance, c.Figure, c.Motivation, c.Arc, c.Status, c.Notes,
		string(samples), now, now); err != nil {
		t.Fatalf("seed 角色库 %s: %v", c.ID, err)
	}
}

func TestWenxueCharacterImport_MapsFullFieldsToSixSections(t *testing.T) {
	lib, root := wenxueImportTestEnv(t)
	_ = lib
	seedLibChar(t, "ch_linwan", "林晚", nil)

	out, err := wenxueCharacterImportTool().Execute(t.Context(), json.RawMessage(`{"name":"林晚"}`))
	if err != nil {
		t.Fatalf("import: %v", err)
	}
	if !strings.Contains(out, `"source_id":"ch_linwan"`) {
		t.Fatalf("回执缺 source_id: %s", out)
	}

	raw, err := os.ReadFile(filepath.Join(root, "角色", "林晚.md"))
	if err != nil {
		t.Fatalf("读卡: %v", err)
	}
	card := string(raw)
	for _, want := range []string{
		"# 林晚",
		"## 设定", "定位：主角 · 女 · 24", "标签：侦探、冷静",
		"前刑警，因冤案离职，如今开侦探社。", "动机：查明当年冤案真相",
		"来源：角色库（id ch_linwan",
		"## 外貌", "黑色长发，左眉有疤", "高挑清瘦",
		"## 性格", "外冷内热，观察力惊人", "弧线：从独行侠到学会信任搭档",
		"## 口头禅", "- 证据不会说谎，人才会。", "- 案子结了，人还得往前走。",
		"## 关系", "（留待书中发展）",
		"## 当前状态", "状态：存活", "常年失眠，靠浓咖啡续命",
	} {
		if !strings.Contains(card, want) {
			t.Errorf("卡面缺 %q", want)
		}
	}
	// 节序与前端映射同源（设定→外貌→性格→口头禅→关系→当前状态）
	order := []string{"## 设定", "## 外貌", "## 性格", "## 口头禅", "## 关系", "## 当前状态"}
	last := -1
	for _, h := range order {
		idx := strings.Index(card, h)
		if idx < 0 || idx < last {
			t.Fatalf("节序不符（%q 位置异常）", h)
		}
		last = idx
	}
}

func TestWenxueCharacterImport_OverwriteGateAndByID(t *testing.T) {
	_, _ = wenxueImportTestEnv(t)
	seedLibChar(t, "ch_linwan", "林晚", nil)

	tool := wenxueCharacterImportTool()
	// 首导 + 已存在拒
	if _, err := tool.Execute(t.Context(), json.RawMessage(`{"name":"林晚"}`)); err != nil {
		t.Fatalf("首导: %v", err)
	}
	if _, err := tool.Execute(t.Context(), json.RawMessage(`{"name":"林晚"}`)); err == nil {
		t.Fatal("overwrite=false 对已存在卡应拒")
	}
	// 库侧档案更新后按 id 重导入（整卡刷新语义）
	seedLibChar(t, "ch_linwan", "林晚", func(c *characterlib.Character) {
		c.Background = "冤案平反后重返警队。"
	})
	if _, err := tool.Execute(t.Context(), json.RawMessage(`{"id":"ch_linwan","overwrite":true}`)); err != nil {
		t.Fatalf("id 重导入: %v", err)
	}
	root := workRoot()
	raw, err := os.ReadFile(filepath.Join(root, "角色", "林晚.md"))
	if err != nil {
		t.Fatalf("读卡: %v", err)
	}
	if !strings.Contains(string(raw), "冤案平反后重返警队。") {
		t.Fatal("重导入后库侧更新应落卡")
	}
}

func TestWenxueCharacterImport_LookupErrors(t *testing.T) {
	_, _ = wenxueImportTestEnv(t)
	seedLibChar(t, "ch_linwan", "林晚", nil)
	seedLibChar(t, "ch_linwan2", "林晚", func(c *characterlib.Character) { c.Name = "林晚" })
	seedLibChar(t, "ch_mo", "莫雨", nil)
	tool := wenxueCharacterImportTool()

	t.Run("多同名要求 id", func(t *testing.T) {
		_, err := tool.Execute(t.Context(), json.RawMessage(`{"name":"林晚"}`))
		if err == nil || !strings.Contains(err.Error(), "请传 id") {
			t.Fatalf("err = %v, want 多同名提示", err)
		}
	})
	t.Run("无命中给近似提示", func(t *testing.T) {
		_, err := tool.Execute(t.Context(), json.RawMessage(`{"name":"林"}`))
		if err == nil || !strings.Contains(err.Error(), "近似命中") {
			t.Fatalf("err = %v, want 近似命中提示", err)
		}
	})
	t.Run("完全无命中", func(t *testing.T) {
		_, err := tool.Execute(t.Context(), json.RawMessage(`{"name":"不存在的人"}`))
		if err == nil || !strings.Contains(err.Error(), "角色库无") {
			t.Fatalf("err = %v, want 无命中提示", err)
		}
	})
	t.Run("name/id 双空拒", func(t *testing.T) {
		if _, err := tool.Execute(t.Context(), json.RawMessage(`{}`)); err == nil {
			t.Fatal("双空应拒")
		}
	})
	t.Run("无库 App 拒", func(t *testing.T) {
		prev := CharLib
		CharLib = nil
		t.Cleanup(func() { CharLib = prev })
		if _, err := wenxueCharacterImportTool().Execute(t.Context(), json.RawMessage(`{"name":"林晚"}`)); err == nil || !strings.Contains(err.Error(), "角色库未初始化") {
			t.Fatalf("err = %v, want 角色库未初始化", err)
		}
	})
}

func TestWenxueCharacterImport_EmptyFieldsFallback(t *testing.T) {
	_, _ = wenxueImportTestEnv(t)
	seedLibChar(t, "ch_min", "阿默", func(c *characterlib.Character) {
		c.Gender, c.Age, c.Tags = "", "", nil
		c.RoleType, c.Personality, c.Background, c.Appearance = "", "", "", ""
		c.Figure, c.Motivation, c.Arc, c.Status, c.Notes = "", "", "", "", ""
		c.DialogueSamples = nil
	})
	if _, err := wenxueCharacterImportTool().Execute(t.Context(), json.RawMessage(`{"name":"阿默"}`)); err != nil {
		t.Fatalf("import: %v", err)
	}
	raw, err := os.ReadFile(filepath.Join(workRoot(), "角色", "阿默.md"))
	if err != nil {
		t.Fatalf("读卡: %v", err)
	}
	card := string(raw)
	// 空字段节落「（待补）」占位，与前端映射同源；来源行恒在
	for _, want := range []string{"## 设定", "（待补）", "（留待书中发展）", "来源：角色库（id ch_min"} {
		if !strings.Contains(card, want) {
			t.Errorf("卡面缺 %q", want)
		}
	}
}

func TestWenxueCharacterList_ReportsCharlibHits(t *testing.T) {
	_, root := wenxueImportTestEnv(t)
	seedLibChar(t, "ch_linwan", "林晚", nil)
	seedLibChar(t, "ch_mo", "莫雨", nil)

	// 工作空间只建了林晚一张卡
	if err := os.MkdirAll(filepath.Join(root, "角色"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "角色", "林晚.md"), []byte("# 林晚\n\n## 设定\n\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	out, err := wenxueCharacterListTool().Execute(t.Context(), json.RawMessage(`{}`))
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	var res struct {
		CharlibHits []struct {
			Name string `json:"name"`
			ID   string `json:"id"`
		} `json:"charlib_hits"`
		CharlibHint string `json:"charlib_hint"`
	}
	if err := json.Unmarshal([]byte(out), &res); err != nil {
		t.Fatalf("回执非 JSON: %v (%s)", err, out)
	}
	if len(res.CharlibHits) != 1 || res.CharlibHits[0].ID != "ch_linwan" {
		t.Fatalf("hits = %+v, want 仅 ch_linwan（同名命中）", res.CharlibHits)
	}
	if res.CharlibHint == "" {
		t.Error("命中时应带导入提示")
	}
}

func TestWenxueCharacterList_NilCharlibStillWorks(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	_ = root
	prev := CharLib
	CharLib = nil
	t.Cleanup(func() { CharLib = prev })
	out, err := wenxueCharacterListTool().Execute(t.Context(), json.RawMessage(`{}`))
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if strings.Contains(out, "charlib_hits") {
		t.Fatalf("无库不应带 hits 字段: %s", out)
	}
}
