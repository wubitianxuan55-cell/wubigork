// Package characterlib — 全局统一角色库（V5 旁车只读瘦客户端，M4.1）。
//
// V4 本体 internal/characterlib（1568 行：读写/导入/立绘/音色，依赖 types/
// whisper/assistant）不整体搬运——旁车消费面只有两处只读（wenxue_character_
// import 的 Get/FindByName/List 与角色库面板浏览），且 V4 自己的红线就是
// 「库只读不回写」。本包按 V4 同名列序/同签名复刻读路径：Get / FindByName /
// List；写路径与语音/立绘维护/whisper 人格维度不在 V5 旁车面内（角色库的
// 写入仍由 V4 维护，V5 经 -migrate-charlib-from 整库快照同步）。
//
// 偏离清单（对 V4 本体）：Character 不含 Dims/HiddenPersona/Presets 等聊天侧
// whisper 类型（列照读、保持原始 JSON 字符串不解析——wenxue 工具面与面板不消
// 费它们）；NewStore 收显式 db 路径（V4 收 dataDir 走单例池），只读打开。
package characterlib

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"

	"gaea-sidecar/internal/dbcopy"
)

// Kind 角色来源类型（V4 同款）。
const (
	KindBuiltin   = "builtin"
	KindCustom    = "custom"
	KindAssistant = "assistant"
)

// Character 统一角色（只读面：小说侧字段 + 元数据；聊天侧 whisper 维度列照读
// 不解析，存 DimsJSON/HiddenPersonaJSON 原始串）。
type Character struct {
	ID              string   `json:"id"`
	Name            string   `json:"name"`
	Kind            string   `json:"kind"`
	Gender          string   `json:"gender,omitempty"`
	Age             string   `json:"age,omitempty"`
	Tags            []string `json:"tags,omitempty"`
	PortraitURL     string   `json:"portraitUrl,omitempty"`
	ReferenceImages []string `json:"referenceImages,omitempty"`
	GalleryImages   []string `json:"galleryImages,omitempty"`
	ReferenceScores []int    `json:"referenceScores,omitempty"`
	// ── 小说侧 ──
	RoleType        string   `json:"roleType,omitempty"`
	Personality     string   `json:"personality,omitempty"`
	Background      string   `json:"background,omitempty"`
	Appearance      string   `json:"appearance,omitempty"`
	Figure          string   `json:"figure,omitempty"`
	Motivation      string   `json:"motivation,omitempty"`
	Arc             string   `json:"arc,omitempty"`
	Status          string   `json:"status,omitempty"`
	Notes           string   `json:"notes,omitempty"`
	DialogueSamples []string `json:"dialogueSamples,omitempty"`
	// ── 聊天侧（照读不解析）──
	DimsJSON          string `json:"-"`
	HiddenPersonaJSON string `json:"-"`
	VoiceGuide        string `json:"voiceGuide,omitempty"`
	BehaviorRules     string `json:"behaviorRules,omitempty"`
	EmotionLogic      string `json:"emotionLogic,omitempty"`
	TTSVoiceID        string `json:"ttsVoiceId,omitempty"`
	TTSDesc           string `json:"ttsDesc,omitempty"`
	TTSLine           string `json:"ttsLine,omitempty"`
	AssistantID       string `json:"assistantId,omitempty"`
	ChatEnabled       bool   `json:"chatEnabled"`
	Hidden            bool   `json:"hidden"`
	CreatedAt         string `json:"createdAt,omitempty"`
	UpdatedAt         string `json:"updatedAt,omitempty"`
}

// Store 角色库只读客户端。
type Store struct {
	db *sql.DB
}

// NewStore 只读打开角色库（path=characterlib.db 文件路径）。文件不存在时返回
// 可用但全空的 Store（Get/List 如实报错语义与 V4 一致：nil 库=未初始化）。
//
// DSN 走 dbcopy.ReadOnlyDSN（file: 前缀）：裸路径后面的 ?mode=ro 不生效，此前
// 实际是按读写打开的——只读红线只靠「代码里没有写语句」撑着，库文件不在时还会
// 凭空建出一个空库；真只读后两种情况都不会发生。
func NewStore(dbPath string) *Store {
	if strings.TrimSpace(dbPath) == "" {
		return &Store{}
	}
	db, err := sql.Open("sqlite", dbcopy.ReadOnlyDSN(dbPath))
	if err != nil {
		return &Store{}
	}
	db.SetMaxOpenConns(2)
	return &Store{db: db}
}

// Close 释放库连接（工具面是进程级常驻，平时不关；测试与优雅退出用）。
func (s *Store) Close() error {
	if s == nil || s.db == nil {
		return nil
	}
	db := s.db
	s.db = nil
	return db.Close()
}

// Available 库是否可用（main 启动时打日志用；不可用时工具按「角色库未初始化」报）。
func (s *Store) Available() bool {
	return s != nil && s.db != nil
}

// characterCols 读列清单。文本/整数列一律 COALESCE：V4 库经多轮 ALTER TABLE 补列，
// 老行的新列是 NULL——直接扫进 string/int 时整行报「converting NULL to string」，
// 清单页里混进这么一行，整页角色清单就 500。
const characterCols = `id, COALESCE(name,''), COALESCE(kind,''), COALESCE(gender,''), COALESCE(age,''), COALESCE(tags,''), COALESCE(portrait_url,''),
		COALESCE(reference_images,''), COALESCE(gallery_images,''), COALESCE(reference_scores,''),
		COALESCE(role_type,''), COALESCE(personality,''), COALESCE(background,''), COALESCE(appearance,''), COALESCE(figure,''), COALESCE(motivation,''),
		COALESCE(arc,''), COALESCE(status,''), COALESCE(notes,''), COALESCE(dialogue_samples,''),
		COALESCE(chat_enabled,0), COALESCE(dims,''), COALESCE(voice_guide,''), COALESCE(behavior_rules,''), COALESCE(emotion_logic,''), COALESCE(hidden_persona,''),
		COALESCE(tts_voice_id,''), COALESCE(tts_desc,''), COALESCE(tts_line,''),
		COALESCE(assistant_id,''), COALESCE(hidden,0), COALESCE(created_at,''), COALESCE(updated_at,'')`

func (s *Store) available() error {
	if s == nil || s.db == nil {
		return fmt.Errorf("角色库未初始化")
	}
	return nil
}

// Get 按 id 读角色；未找到返回 (nil, nil)。
func (s *Store) Get(id string) (*Character, error) {
	if err := s.available(); err != nil {
		return nil, err
	}
	row := s.db.QueryRow(`SELECT `+characterCols+` FROM characters WHERE id = ?`, id)
	return scanCharacter(row)
}

// FindByName 按名称精确查找（导入去重用）。
func (s *Store) FindByName(name string) (*Character, error) {
	if err := s.available(); err != nil {
		return nil, err
	}
	if name == "" {
		return nil, nil
	}
	row := s.db.QueryRow(`SELECT `+characterCols+` FROM characters WHERE name = ? AND COALESCE(hidden, 0) = 0 ORDER BY updated_at DESC LIMIT 1`, name)
	return scanCharacter(row)
}

// List 检索角色（query 模糊命中 name/tags/personality；kind/chatOnly 过滤；
// updated_at 倒序）。返回（条目, 总数, 错误）。
func (s *Store) List(query, kind string, chatOnly bool, limit, offset int) ([]Character, int, error) {
	if err := s.available(); err != nil {
		return nil, 0, err
	}
	if limit <= 0 {
		limit = 50
	}
	if offset < 0 {
		offset = 0
	}
	// hidden 为 NULL（补列出来的老行）视同未隐藏：直接 = 0 会把这类行整个滤掉。
	where := []string{"COALESCE(hidden, 0) = 0"}
	args := []interface{}{}
	if kind != "" {
		where = append(where, "kind = ?")
		args = append(args, kind)
	}
	if query != "" {
		where = append(where, "(name LIKE ? OR tags LIKE ? OR personality LIKE ?)")
		q := "%" + query + "%"
		args = append(args, q, q, q)
	}
	if chatOnly {
		where = append(where, "chat_enabled = 1")
	}
	cond := strings.Join(where, " AND ")
	var total int
	if err := s.db.QueryRow("SELECT COUNT(*) FROM characters WHERE "+cond, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := s.db.Query(`SELECT `+characterCols+` FROM characters WHERE `+cond+` ORDER BY updated_at DESC LIMIT ? OFFSET ?`,
		append(args, limit, offset)...)
	if err != nil {
		return nil, 0, err
	}
	defer func() { _ = rows.Close() }()
	var out []Character
	for rows.Next() {
		c, err := scanCharacter(rows)
		if err != nil {
			return nil, 0, err
		}
		if c != nil {
			out = append(out, *c)
		}
	}
	return out, total, rows.Err()
}

func scanCharacter(row interface{ Scan(...any) error }) (*Character, error) {
	var c Character
	var tags, samples, dims, hidden string
	var refs, gallery, scores string
	var chatEnabled, hiddenFlag int
	err := row.Scan(
		&c.ID, &c.Name, &c.Kind, &c.Gender, &c.Age, &tags, &c.PortraitURL,
		&refs, &gallery, &scores,
		&c.RoleType, &c.Personality, &c.Background, &c.Appearance, &c.Figure, &c.Motivation, &c.Arc, &c.Status, &c.Notes, &samples,
		&chatEnabled, &dims, &c.VoiceGuide, &c.BehaviorRules, &c.EmotionLogic, &hidden,
		&c.TTSVoiceID, &c.TTSDesc, &c.TTSLine,
		&c.AssistantID, &hiddenFlag, &c.CreatedAt, &c.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	_ = json.Unmarshal([]byte(tags), &c.Tags)
	_ = json.Unmarshal([]byte(samples), &c.DialogueSamples)
	_ = json.Unmarshal([]byte(refs), &c.ReferenceImages)
	_ = json.Unmarshal([]byte(gallery), &c.GalleryImages)
	_ = json.Unmarshal([]byte(scores), &c.ReferenceScores)
	c.DimsJSON, c.HiddenPersonaJSON = dims, hidden
	c.ChatEnabled = chatEnabled != 0
	c.Hidden = hiddenFlag != 0
	return &c, nil
}
