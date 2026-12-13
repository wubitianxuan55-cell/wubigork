// wenxuegallery.go — 文学图册数据面（V4 wenxue_gallery.go 拷贝；删 App 绑定包装，
// 包级 wenxueGalleryItems 与章节插图配对共用）。
// V5 自有修订（2026-12-13 插图页签上线）：清单体按根目录参数化（ExportGalleryItems，
// HTTP 面按书目录直取）；抽出可见域判定 ExportImageVisible（取图字节同一口径）。
package wenxues

// wenxue_gallery.go — 文学板块「插图」标签页数据面（2026-11-18）。
//
// 图片来源（与 agent 能力同源）：
//   - image_gen 产出：书目录 .gaea/uploads（媒体根分档缝锚小说目录）——
//     封面/场景插图/角色立绘；
//   - 粘贴图：WenxueSavePastedImage 同落 .gaea/uploads；
//   - 用户自放图片：工作空间其他目录的图片文件（如实收集）。
//
// 前端取图经既有 WenxuePreview（image 类返回 DataURL），本绑定只做清单。

import (
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
)

// wenxueGalleryMaxImages 单次清单上限：图册防巨目录一次扫爆（mtime 倒序
// 截断——最新的图永远在场，老图按需清理工作空间）。
const wenxueGalleryMaxImages = 400

// wenxueImageExts 图册收集的图片扩展名（与 office isImagePath 同域）。
var wenxueImageExts = map[string]bool{
	".png": true, ".jpg": true, ".jpeg": true, ".gif": true,
	".webp": true, ".bmp": true,
}

// WenxueImageItem 图册单项。
type WenxueImageItem struct {
	Rel     string `json:"rel"`    // 工作空间相对路径（WenxuePreview 取图键）
	Name    string `json:"name"`   // 文件名
	Source  string `json:"source"` // uploads（image_gen/粘贴产出）| workspace（其他目录）
	Size    int64  `json:"size"`
	ModTime int64  `json:"modTime"` // unix 秒（前端排序展示）
}

// wenxueGalleryItems 图册清单的包级体（无 App 依赖； WenxueGalleryList 委托 +
// 章节插图同章号配对共用，P1-2）。未选书（工作空间=根）时同样收集（各书
// .gaea/uploads 均在内）。
func wenxueGalleryItems() ([]WenxueImageItem, error) {
	return wenxueGalleryItemsIn(workRoot())
}

// ExportGalleryItems 面板「插图」页签跨包口：按给定根（书目录）给图册清单，
// 条目路径相对该根。空目录回空表。
func ExportGalleryItems(root string) []WenxueImageItem {
	items, err := wenxueGalleryItemsIn(root)
	if err != nil {
		return []WenxueImageItem{}
	}
	return items
}

// wenxueGalleryItemsIn 图册清单的清单体（wenxueGalleryItems 委托；面板按书目录
// 直取——HTTP 面没有「本次调用的 book 覆写」可依赖，workRoot() 在那儿恒是书库根）。
func wenxueGalleryItemsIn(ws string) ([]WenxueImageItem, error) {
	out := make([]WenxueImageItem, 0, 32)
	err := filepath.WalkDir(ws, func(p string, d os.DirEntry, werr error) error {
		if werr != nil {
			return nil // 单条目失败跳过（清单是尽力面，不因坏符号链炸整表）
		}
		name := d.Name()
		relToWs, rerr := filepath.Rel(ws, p)
		if rerr != nil {
			return nil
		}
		relSlash := filepath.ToSlash(relToWs)
		inGaeaNonUploads := galleryInGaeaNonUploads(relSlash)
		if d.IsDir() {
			switch name {
			case ".git", "node_modules":
				return filepath.SkipDir
			}
			// .gaea 非 uploads 子树（cache/工作日志等）整枝跳过——与图册无关。
			if inGaeaNonUploads {
				return filepath.SkipDir
			}
			return nil
		}
		if inGaeaNonUploads || strings.HasPrefix(name, ".") {
			return nil
		}
		if !wenxueImageExts[strings.ToLower(filepath.Ext(name))] {
			return nil
		}
		info, ierr := d.Info()
		if ierr != nil {
			return nil
		}
		// Rel 基准=工作空间（WenxuePreview 同一解析根）。2026-12-10 根修：
		// 此前走 wenxueWorkspaceRelToRoot 回**图文根**相对路径，选书后
		// Preview 按书解析 → 路径书名段翻倍 → 全部「预览不可用」；未选书
		// （工作空间=根）时两基准重合才碰巧可用。结构体注释本就承诺
		// 「工作空间相对路径」，现对齐（回归见 wenxue_gallery_test 选书态）。
		rel := relToWs
		if rel == "" || rel == "." {
			return nil // 越界/软链逃逸等异常条目：跳过，不外泄
		}
		out = append(out, WenxueImageItem{
			Rel:     filepath.ToSlash(rel),
			Name:    name,
			Source:  gallerySourceOf(relSlash),
			Size:    info.Size(),
			ModTime: info.ModTime().Unix(),
		})
		return nil
	})
	if err != nil {
		return nil, err
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].ModTime != out[j].ModTime {
			return out[i].ModTime > out[j].ModTime
		}
		return out[i].Name < out[j].Name
	})
	if len(out) > wenxueGalleryMaxImages {
		out = out[:wenxueGalleryMaxImages]
	}
	return out, nil
}

// galleryInGaeaNonUploads 路径是否落在 .gaea 的非 uploads 子树里。.gaea 段判定
// 按路径段而非根前缀——工作空间可能是图文根（各书嵌套其下），rel 形如
// 「书名/.gaea/uploads/…」，根前缀判定会漏（实机测试逮住）。裸 .gaea 目录
// （访问时子目录未知）不标——必须放行下钻到 uploads；非 uploads 子目录（cache
// 等）在此标死。
func galleryInGaeaNonUploads(relSlash string) bool {
	segs := strings.Split(relSlash, "/")
	for i, seg := range segs {
		if seg == ".gaea" && i+1 < len(segs) && segs[i+1] != "uploads" {
			return true
		}
	}
	return false
}

// ExportImageVisible 书相对路径是否在图册可见域内（面板取图字节走同一口径：
// .gaea 下只有 uploads 可见、隐藏条目不可见——清单不收的东西字节面也不给）。
// 比清单的走查严一档：中间目录也认隐藏（走查只看文件名）。只做词法判定，
// 调用方自己负责绝对路径落在书目录内。
func ExportImageVisible(relToBook string) bool {
	relSlash := filepath.ToSlash(filepath.Clean(relToBook))
	if relSlash == "" || relSlash == "." {
		return false
	}
	segs := strings.Split(relSlash, "/")
	for i, seg := range segs {
		if !strings.HasPrefix(seg, ".") {
			continue
		}
		// 通往 uploads 的那一段 .gaea 放行；其余隐藏段（目录或文件）一律不见。
		if seg == ".gaea" && i+1 < len(segs) && segs[i+1] == "uploads" {
			continue
		}
		return false
	}
	return wenxueImageExts[strings.ToLower(filepath.Ext(relSlash))]
}

// ExportImageChapterNumber 文件名里「第N章」段解析出的章号（0=没有）。面板
// 图册按章号分组的依据，与章节插图自动配对同一个正则。
func ExportImageChapterNumber(name string) int {
	m := wenxueChapterImgNumRe.FindStringSubmatch(name)
	if m == nil {
		return 0
	}
	n, err := strconv.Atoi(m[1])
	if err != nil {
		return 0
	}
	return n
}

// gallerySourceOf 来源分类：任一层的 .gaea/uploads = image_gen/粘贴产出
// （「生成」），其余目录 = 工作空间其他图片（「其他」）。按段匹配——工作
// 空间可能是图文根（各书嵌套其下），前缀匹配会漏。
func gallerySourceOf(relSlash string) string {
	if strings.Contains("/"+relSlash+"/", "/.gaea/uploads/") {
		return "uploads"
	}
	return "workspace"
}
