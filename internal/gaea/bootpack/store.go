// bootpack — 开机动画资产包存储。
//
// 一个包 = 一个目录：pack.json（清单）+ 固定槽位文件（video/score/poster/mark，
// 槽名+原始扩展名）。默认包 builtin 由 go:embed 提供（见 assets.go），用户包落
// <DataRoot>/boot-packs/<id>/。激活包 id 存主配置（boot_pack_active 键），由宿主
// 层注入读写回调——本包不依赖 config，测试可全量替身。
package bootpack

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gaea/gaea/internal/gaea/fileutil"
)

// BuiltinID 是内置默认包的 id；配置里激活包为空串即代表它。
const BuiltinID = "builtin"

// MaxPacks 限制用户包数量，防止约定目录被无界灌盘。
const MaxPacks = 32

// BuiltinVoiceAt 是内置配乐里品牌语音行的起点（秒）；blocked 恢复回卷锚点。
const BuiltinVoiceAt = 2.0

// slotSpec 定义一个槽位允许的扩展名、体积上限与是否必需。
type slotSpec struct {
	exts     []string
	maxBytes int64
	required bool
	// sniffMedia 非 nil 时要求文件头嗅探结果带该前缀（video 槽防改名伪装）。
	sniffMedia string
}

var slotSpecs = map[string]slotSpec{
	"video":  {exts: []string{".mp4", ".webm"}, maxBytes: 200 << 20, required: true, sniffMedia: "video/"},
	"score":  {exts: []string{".wav", ".mp3"}, maxBytes: 50 << 20},
	"poster": {exts: []string{".jpg", ".jpeg", ".png", ".webp"}, maxBytes: 20 << 20},
	"mark":   {exts: []string{".png"}, maxBytes: 20 << 20},
}

// slotOrder 固定槽位顺序（Meta.Slots 的稳定遍历与 builtin 清单定义）。
var slotOrder = []string{"video", "score", "poster", "mark"}

// builtinFiles 内置包的槽位→文件名（go:embed 资产，见 assets.go）。
var builtinFiles = map[string]string{
	"video":  "video.mp4",
	"score":  "score.wav",
	"poster": "poster.jpg",
	"mark":   "mark.png",
}

// idRe 限制包 id 字符集，杜绝目录穿越与奇异文件名。
var idRe = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,31}$`)

// packFile 是磁盘上的 pack.json。
type packFile struct {
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	VoiceAt   *float64 `json:"voiceAt,omitempty"`
	CreatedAt string   `json:"createdAt,omitempty"`
}

// Meta 是给前端管理面的包元数据。
type Meta struct {
	ID        string          `json:"id"`
	Name      string          `json:"name"`
	Builtin   bool            `json:"builtin"`
	Active    bool            `json:"active"`
	Slots     map[string]bool `json:"slots"`
	VoiceAt   *float64        `json:"voiceAt"`
	CreatedAt string          `json:"createdAt,omitempty"`
}

// Manifest 描述激活包的实际资产 URL（激活包缺槽逐文件回落内置），BootSplash
// 与管理面预览都从这里取播放地址。
type Manifest struct {
	Video   string   `json:"video"`
	Poster  string   `json:"poster"`
	Mark    string   `json:"mark"`
	Score   string   `json:"score"`
	VoiceAt *float64 `json:"voiceAt"`
}

// Store 是包目录与激活态的管理面。activeID/setActive 由宿主层注入（读写主配置）。
type Store struct {
	mu        sync.Mutex
	root      string
	log       *slog.Logger
	activeID  func() string
	setActive func(id string) error
}

// NewStore 建存储。root 一般是 <DataRoot>/boot-packs。
func NewStore(root string, log *slog.Logger, activeID func() string, setActive func(id string) error) *Store {
	if log == nil {
		log = slog.Default()
	}
	return &Store{root: root, log: log, activeID: activeID, setActive: setActive}
}

func (s *Store) packDir(id string) string {
	return filepath.Join(s.root, id)
}

// ActiveID 返回当前激活的用户包 id（"" = builtin），含丢失自愈。HTTP 面用它
// 决定活跃包分支。
func (s *Store) ActiveID() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.resolveActiveID()
}

// resolveActiveID 返回当前激活的用户包 id（"" = builtin）。配置指向的目录丢失
// 时自愈：回落 builtin 并把配置清空，避免启动动画悬空。
func (s *Store) resolveActiveID() string {
	id := ""
	if s.activeID != nil {
		id = strings.TrimSpace(s.activeID())
	}
	if id == "" || id == BuiltinID {
		return ""
	}
	if !idRe.MatchString(id) {
		s.log.Warn("bootpack: 配置的激活包 id 非法，回落内置", "id", id)
		s.clearActive()
		return ""
	}
	if _, err := os.Stat(filepath.Join(s.packDir(id), "pack.json")); err != nil {
		s.log.Warn("bootpack: 激活包目录丢失，回落内置", "id", id)
		s.clearActive()
		return ""
	}
	return id
}

func (s *Store) clearActive() {
	if s.setActive == nil {
		return
	}
	if err := s.setActive(""); err != nil {
		s.log.Warn("bootpack: 清空激活包配置失败", "error", err)
	}
}

// builtinMeta 内置包元数据。
func builtinMeta(active bool) Meta {
	slots := map[string]bool{}
	for slot := range builtinFiles {
		slots[slot] = true
	}
	return Meta{ID: BuiltinID, Name: "内置 · 星谷", Builtin: true, Active: active, Slots: slots}
}

// builtinMetaName 内置包展示名——中文文案不该硬编码在 Go 侧，但这里只做管理面
// 展示，前端拿 id==builtin 也可自行覆盖文案。
func (s *Store) List() []Meta {
	s.mu.Lock()
	defer s.mu.Unlock()
	active := s.resolveActiveID()
	out := []Meta{builtinMeta(active == "")}
	entries, err := os.ReadDir(s.root)
	if err != nil {
		return out
	}
	type row struct {
		meta Meta
		at   string
	}
	rows := make([]row, 0, len(entries))
	for _, e := range entries {
		if !e.IsDir() || !idRe.MatchString(e.Name()) {
			continue
		}
		meta, err := s.readPackMeta(e.Name())
		if err != nil {
			s.log.Warn("bootpack: 跳过坏包目录", "id", e.Name(), "error", err)
			continue
		}
		meta.Active = meta.ID == active
		rows = append(rows, row{meta: meta, at: meta.CreatedAt})
	}
	sort.SliceStable(rows, func(i, j int) bool { return rows[i].at > rows[j].at })
	for _, r := range rows {
		out = append(out, r.meta)
	}
	return out
}

// readPackMeta 读 pack.json 并探测槽位文件在场情况。
func (s *Store) readPackMeta(id string) (Meta, error) {
	raw, err := os.ReadFile(filepath.Join(s.packDir(id), "pack.json"))
	if err != nil {
		return Meta{}, err
	}
	var pf packFile
	if err := json.Unmarshal(raw, &pf); err != nil {
		return Meta{}, fmt.Errorf("pack.json 解析失败: %w", err)
	}
	if pf.ID == "" {
		pf.ID = id
	}
	slots := map[string]bool{}
	for _, slot := range slotOrder {
		if _, err := findSlotFile(s.packDir(id), slot); err == nil {
			slots[slot] = true
		}
	}
	return Meta{ID: pf.ID, Name: pf.Name, VoiceAt: pf.VoiceAt, CreatedAt: pf.CreatedAt, Slots: slots}, nil
}

// findSlotFile 在包目录里找槽位实际文件（槽名+任一允许扩展名）。
func findSlotFile(dir, slot string) (string, error) {
	spec, ok := slotSpecs[slot]
	if !ok {
		return "", fmt.Errorf("未知槽位 %q", slot)
	}
	for _, ext := range spec.exts {
		p := filepath.Join(dir, slot+ext)
		if info, err := os.Stat(p); err == nil && info.Mode().IsRegular() {
			return p, nil
		}
	}
	return "", fs.ErrNotExist
}

// Import 新建一个包：校验→建目录→逐槽复制→写 pack.json。失败清场不残留半包。
func (s *Store) Import(name, videoPath, audioPath, posterPath, markPath string) (Meta, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	name = strings.TrimSpace(name)
	if name == "" {
		name = "导入的开机动画"
	}
	if runes := []rune(name); len(runes) > 64 {
		name = string(runes[:64])
	}

	entries, err := os.ReadDir(s.root)
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return Meta{}, err
	}
	if len(entries) >= MaxPacks {
		return Meta{}, fmt.Errorf("开机动画包已达上限（%d 个），请先删除不需要的包", MaxPacks)
	}

	id, err := newID()
	if err != nil {
		return Meta{}, err
	}
	dir := s.packDir(id)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return Meta{}, err
	}
	rollback := func(err error) (Meta, error) {
		_ = os.RemoveAll(dir)
		return Meta{}, err
	}

	if err := s.copySlot(dir, "video", videoPath); err != nil {
		return rollback(err)
	}
	for _, pair := range [][2]string{{"score", audioPath}, {"poster", posterPath}, {"mark", markPath}} {
		if pair[1] == "" {
			continue
		}
		if err := s.copySlot(dir, pair[0], pair[1]); err != nil {
			return rollback(err)
		}
	}

	now := time.Now().Format(time.RFC3339)
	pf := packFile{ID: id, Name: name, CreatedAt: now}
	raw, err := json.MarshalIndent(pf, "", "  ")
	if err != nil {
		return rollback(err)
	}
	if err := fileutil.AtomicWriteSync(filepath.Join(dir, "pack.json"), raw, 0o644); err != nil {
		return rollback(err)
	}

	slots := map[string]bool{"video": true}
	for _, slot := range []string{"score", "poster", "mark"} {
		if _, err := findSlotFile(dir, slot); err == nil {
			slots[slot] = true
		}
	}
	return Meta{ID: id, Name: name, Slots: slots, VoiceAt: nil}, nil
}

// copySlot 把一个源文件校验后复制进包目录，落成 <槽名><扩展名>。
func (s *Store) copySlot(dir, slot, src string) error {
	spec, ok := slotSpecs[slot]
	if !ok {
		return fmt.Errorf("未知槽位 %q", slot)
	}
	ext := strings.ToLower(filepath.Ext(src))
	if !slicesContains(spec.exts, ext) {
		return fmt.Errorf("%s 槽不支持 %s 文件（允许：%s）", slot, ext, strings.Join(spec.exts, "/"))
	}
	info, err := os.Stat(src)
	if err != nil {
		return fmt.Errorf("读取 %s 失败: %w", slot, err)
	}
	if !info.Mode().IsRegular() {
		return fmt.Errorf("%s 必须是普通文件", slot)
	}
	if info.Size() > spec.maxBytes {
		return fmt.Errorf("%s 超过大小上限（%d MB）", slot, spec.maxBytes/(1<<20))
	}
	in, err := os.Open(src)
	if err != nil {
		return fmt.Errorf("打开 %s 失败: %w", slot, err)
	}
	defer in.Close()
	if spec.sniffMedia != "" {
		head := make([]byte, 512)
		n, _ := io.ReadFull(in, head)
		ct := http.DetectContentType(head[:n])
		if !strings.HasPrefix(ct, spec.sniffMedia) {
			return fmt.Errorf("%s 内容不是 %s 文件（识别为 %s）", slot, strings.TrimSuffix(spec.sniffMedia, "/"), ct)
		}
		if _, err := in.Seek(0, io.SeekStart); err != nil {
			return err
		}
	}
	tmp := filepath.Join(dir, "."+slot+".importing")
	out, err := os.OpenFile(tmp, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		_ = os.Remove(tmp)
		return err
	}
	if err := out.Close(); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	return os.Rename(tmp, filepath.Join(dir, slot+ext))
}

func slicesContains(list []string, v string) bool {
	for _, item := range list {
		if item == v {
			return true
		}
	}
	return false
}

// SetActive 切换激活包。builtin/空串写回空配置。
func (s *Store) SetActive(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	id = strings.TrimSpace(id)
	if id == "" || id == BuiltinID {
		return s.setActive("")
	}
	if !idRe.MatchString(id) {
		return fmt.Errorf("包 id 非法")
	}
	if _, err := findSlotFile(s.packDir(id), "video"); err != nil {
		return fmt.Errorf("该包缺少视频槽，不能启用")
	}
	return s.setActive(id)
}

// Delete 删除用户包。内置包与当前激活包拒删。
func (s *Store) Delete(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if id == BuiltinID {
		return fmt.Errorf("内置包不能删除")
	}
	if !idRe.MatchString(id) {
		return fmt.Errorf("包 id 非法")
	}
	if s.resolveActiveID() == id {
		return fmt.Errorf("该包正在使用，先切换到其他包再删除")
	}
	dir := s.packDir(id)
	if _, err := os.Stat(filepath.Join(dir, "pack.json")); err != nil {
		return fmt.Errorf("包不存在")
	}
	return os.RemoveAll(dir)
}

// Manifest 返回激活包的资产 URL 清单。媒体槽缺文件逐个回落内置；voiceAt 是
// 节拍锚点不是媒体槽——不回落：用户包没有语音行锚点就该是 nil（前端不回卷）。
func (s *Store) Manifest() Manifest {
	s.mu.Lock()
	defer s.mu.Unlock()
	active := s.resolveActiveID()
	dir := ""
	builtinVoice := BuiltinVoiceAt
	var voiceAt *float64
	if active != "" {
		dir = s.packDir(active)
		if meta, err := s.readPackMeta(active); err == nil {
			voiceAt = meta.VoiceAt
		}
	} else {
		voiceAt = &builtinVoice
	}
	m := Manifest{VoiceAt: voiceAt}
	for _, slot := range slotOrder {
		canonical := ""
		if dir != "" {
			if p, err := findSlotFile(dir, slot); err == nil {
				canonical = filepath.Base(p)
			}
		}
		if canonical == "" {
			canonical = builtinFiles[slot]
		}
		switch slot {
		case "video":
			m.Video = "/boot/" + canonical
		case "score":
			m.Score = "/boot/score" + strings.ToLower(filepath.Ext(canonical))
		case "poster":
			m.Poster = "/boot/" + canonical
		case "mark":
			m.Mark = "/boot/" + canonical
		}
	}
	return m
}

// OpenFile 按「包 id + 槽位」打开实际文件；builtin 走嵌入资产。供 HTTP 面与测试用。
func (s *Store) OpenFile(id, slot string) (io.ReadSeeker, int64, time.Time, func(), error) {
	if id == BuiltinID || id == "" {
		return openBuiltin(slot)
	}
	if !idRe.MatchString(id) {
		return nil, 0, time.Time{}, nil, fmt.Errorf("包 id 非法")
	}
	p, err := findSlotFile(s.packDir(id), slot)
	if err != nil {
		return nil, 0, time.Time{}, nil, err
	}
	f, err := os.Open(p)
	if err != nil {
		return nil, 0, time.Time{}, nil, err
	}
	info, err := f.Stat()
	if err != nil {
		f.Close()
		return nil, 0, time.Time{}, nil, err
	}
	return f, info.Size(), info.ModTime(), func() { f.Close() }, nil
}

// HasFile 报告某包某槽位是否在场（builtin 恒真）。HTTP 面用它决定活跃包分支
// ——不要用 OpenFile 探测：探完丢句柄会把文件在 Windows 上锁到进程退出。
func (s *Store) HasFile(id, slot string) bool {
	if id == BuiltinID || id == "" {
		return true
	}
	if !idRe.MatchString(id) {
		return false
	}
	_, err := findSlotFile(s.packDir(id), slot)
	return err == nil
}

// newID 生成安全随机的包 id。
func newID() (string, error) {
	buf := make([]byte, 4)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return "pack-" + hex.EncodeToString(buf), nil
}
