package app

// wenxue_chapter_images.go — 章节↔插图关联解析（fb 批 P1-2，用户拍板「两者都要」）：
//   ① front-matter 显式声明：章节文件头 `---` 块内 `插图:` 键下的 `- 路径` 行
//      （或行内逗号清单）——作者显式指定顺序与内容；
//   ② 同章号自动配对：工作空间图片（图册清单同源）文件名含「第N章/第0N章」
//      即挂到第 N 章——命名约定零作者成本。
// 声明优先、自动兜底、按 rel 去重保序；无声明且无配对如实空表（回执提示可用
// 两种途径建立关联）。路径全部工作区相对（WenxuePreview 取图键，与图册同基准）。

import (
	"fmt"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

// WenxueChapterImage 单张关联插图（lite 版图册项，阅读页直用）。
type WenxueChapterImage struct {
	Rel    string `json:"rel"` // 工作空间相对路径（WenxuePreview 取图键）
	Name   string `json:"name"`
	Source string `json:"source"` // front-matter（显式声明）| auto（同章号配对）
}

// WenxueChapterImagesView 章节插图关联结果。
type WenxueChapterImagesView struct {
	Chapter string               `json:"chapter"`
	Images  []WenxueChapterImage `json:"images"`
	Declare int                  `json:"declare"` // front-matter 声明条数
	Auto    int                  `json:"auto"`    // 同章号配对条数
}

var (
	// wenxueChapterImgNumRe 图片文件名里的章号段（第N章/第0N章，宽度不限）。
	wenxueChapterImgNumRe = regexp.MustCompile(`第(\d{1,4})章`)
	// wenxueFMPathRe front-matter 项行：`- 路径`（容忍缩进与引号）。
	wenxueFMPathRe = regexp.MustCompile(`^-\s*(.+?)\s*$`)
)

// wenxueFrontMatterIllustrations 解析章节文件头 front-matter 的插图声明。
// 形态（YAML 子集，行级解析不引依赖）：
//
//	---
//	插图:
//	  - .gaea/uploads/gen-x.jpg
//	  - 插图/第01章-桔园.jpg
//	---
//
// 也接受行内清单 `插图: a.jpg, b.jpg`。非 `---` 开头或无插图键 → 空表。
func wenxueFrontMatterIllustrations(body string) []string {
	lines := strings.Split(body, "\n")
	if len(lines) == 0 || strings.TrimSpace(lines[0]) != "---" {
		return nil
	}
	var out []string
	inBlock := false
	for _, line := range lines[1:] {
		t := strings.TrimSpace(line)
		if t == "---" || t == "..." {
			break // front-matter 结束
		}
		if t == "" || strings.HasPrefix(t, "#") {
			continue
		}
		if strings.HasPrefix(t, "插图:") || strings.HasPrefix(t, "插图：") || strings.HasPrefix(t, "images:") {
			inBlock = true
			// 行内清单形态：插图: a.jpg, b.jpg
			inline := strings.TrimSpace(strings.TrimPrefix(strings.TrimPrefix(t, "插图:"), "插图："))
			inline = strings.TrimSpace(strings.TrimPrefix(strings.TrimPrefix(inline, "images:"), ""))
			if inline != "" {
				for _, p := range strings.FieldsFunc(inline, func(r rune) bool { return r == ',' || r == '；' || r == ';' }) {
					if p = strings.Trim(strings.TrimSpace(p), "\"'"); p != "" {
						out = append(out, filepath.ToSlash(filepath.Clean(p)))
					}
				}
				inBlock = false // 行内形态不进块模式
			}
			continue
		}
		if inBlock {
			if m := wenxueFMPathRe.FindStringSubmatch(strings.TrimSpace(line)); m != nil {
				p := strings.Trim(m[1], "\"'")
				if p != "" {
					out = append(out, filepath.ToSlash(filepath.Clean(p)))
				}
			}
		}
	}
	return out
}

// wenxueChapterImages 组装章节关联插图（P1-2 主解析）：front-matter 声明优先，
// 同章号自动配对兜底，按 rel 去重保序。图片清单与图册同源（整工作空间图片，
// .gaea 只下钻 uploads）；自动配对仅认文件名「第N章」段。
func wenxueChapterImagesFor(root, chapterRel string) WenxueChapterImagesView {
	view := WenxueChapterImagesView{Chapter: chapterRel, Images: []WenxueChapterImage{}}
	body, _, err := wenxueReadBody(root, chapterRel)
	if err != nil {
		return view
	}
	seen := map[string]bool{}
	add := func(rel, source string) {
		rel = filepath.ToSlash(filepath.Clean(rel))
		if rel == "" || seen[rel] {
			return
		}
		// 声明路径存在性如实核（声明了不存在的文件=占位错字，照列并保 source
		// 便于前端标记加载失败；自动配对来自清单天然存在）。
		view.Images = append(view.Images, WenxueChapterImage{Rel: rel, Name: filepath.Base(rel), Source: source})
		seen[rel] = true
		if source == "front-matter" {
			view.Declare++
		} else {
			view.Auto++
		}
	}

	// ① 声明优先。
	for _, p := range wenxueFrontMatterIllustrations(body) {
		add(p, "front-matter")
	}

	// ② 同章号配对：章节号取自文件名前导数字（与章节清单同口径）。
	num, _, ok := wenxueStemNumber(strings.TrimSuffix(filepath.Base(chapterRel), filepath.Ext(chapterRel)))
	if ok && num > 0 {
		items, err := wenxueGalleryItems()
		if err == nil {
			var auto []WenxueChapterImage
			for _, it := range items {
				m := wenxueChapterImgNumRe.FindStringSubmatch(it.Name)
				if m == nil {
					continue
				}
				if n, err := strconv.Atoi(m[1]); err == nil && n == num {
					if !seen[it.Rel] {
						auto = append(auto, WenxueChapterImage{Rel: it.Rel, Name: it.Name, Source: "auto"})
					}
				}
			}
			sort.Slice(auto, func(i, j int) bool { return auto[i].Name < auto[j].Name })
			for _, it := range auto {
				add(it.Rel, "auto")
			}
		}
	}
	return view
}

// WenxueChapterImages 章节插图关联绑定（阅读页消费；写工具回执走包级体）。
func (a *App) WenxueChapterImages(chapterRel string) WenxueChapterImagesView {
	return wenxueChapterImagesFor(wenxueWorkspace(), chapterRel)
}

// wenxueChapterImageHint 写工具回执的关联状态一行（chapter_write/final_write 共用；
// 零关联时给两种建立途径的提示——fb 批 P1-2）。
func wenxueChapterImageHint(rel string) string {
	v := wenxueChapterImagesFor(wenxueWorkspace(), rel)
	switch {
	case v.Declare > 0 && v.Auto > 0:
		return fmt.Sprintf("插图关联：声明 %d 张 + 同章号配对 %d 张（共 %d 张，去重后）", v.Declare, v.Auto, len(v.Images))
	case v.Declare > 0:
		return fmt.Sprintf("插图关联：front-matter 声明 %d 张", v.Declare)
	case v.Auto > 0:
		return fmt.Sprintf("插图关联：同章号文件名配对 %d 张（图片名含「第N章」自动挂接）", v.Auto)
	default:
		return "插图关联：无——可在文件头 front-matter 写 `插图:` 清单，或将图片命名为「第N章…」自动配对"
	}
}
