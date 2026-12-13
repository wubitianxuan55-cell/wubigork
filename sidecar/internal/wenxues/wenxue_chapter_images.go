// V4 wenxue_chapter_images.go / wenxue_numeral.go 拷贝（包名改写）。
// V5 自有修订（2026-12-13 插图页签上线）：① front-matter 解析在「顶格换键」处
// 收清单（V4 块模式一直开到块结束，后置键的项行会被当成插图）；② 认 BOM 后的
// 起始线；③ 新增清单回写（ExportSetChapterIllustrations）与面板跨包口。
package wenxues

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
	if len(lines) == 0 {
		return nil
	}
	// BOM 剥掉再认起始线：U+FEFF 不算空白，带 BOM 的文件此前整块 front-matter
	// 都被当成「没有」（V5 插图页签上线前修）。
	if strings.TrimSpace(strings.TrimPrefix(lines[0], "\ufeff")) != "---" {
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
		if inline, isKey := wenxueIlluKeyInline(t); isKey {
			inBlock = true
			// 行内清单形态：插图: a.jpg, b.jpg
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
		// 顶格换键 = 上一个键的清单到此为止。此前块模式一直开到 front-matter
		// 结束，「人物:」这类后置键的项行会被当成插图收进来（阅读页出破图；
		// V5 插图页签上线前修）。
		if inBlock && wenxueFlushKey(line) {
			inBlock = false
		}
		if inBlock {
			if m := wenxueFMPathRe.FindStringSubmatch(t); m != nil {
				p := strings.Trim(m[1], "\"'")
				if p != "" {
					out = append(out, filepath.ToSlash(filepath.Clean(p)))
				}
			}
		}
	}
	return out
}

// wenxueIlluKeyInline front-matter 行是否插图键（插图:/插图：，兼容旧键 images:）；
// 是则回冒号后的行内清单文本（空=块形态）。
func wenxueIlluKeyInline(t string) (string, bool) {
	for _, key := range []string{"插图:", "插图：", "images:"} {
		if strings.HasPrefix(t, key) {
			return strings.TrimSpace(t[len(key):]), true
		}
	}
	return "", false
}

// wenxueFlushKey 行是否顶格的键行：行首无缩进、不是项行（顶格的续行不存在——
// 多行标量的续行必须缩进）。
func wenxueFlushKey(line string) bool {
	s := strings.TrimLeft(line, " \t\r")
	return s != "" && !strings.HasPrefix(s, "-")
}

// ExportChapterImages 面板跨包口：章节关联插图视图（阅读页「本章插图」）。
func ExportChapterImages(root, chapterRel string) WenxueChapterImagesView {
	return wenxueChapterImagesFor(root, chapterRel)
}

// ExportSetChapterIllustrations 面板「挂到章节」跨包口：把章节文件头
// front-matter 的插图清单整表替换为 rels（空表=撤掉声明；同章号自动配对不受
// 影响）。只动插图键自己，其余键与正文原样保序；原子写。调用方负责 rels 已在
// 书目录内校验过。
func ExportSetChapterIllustrations(root, chapterRel string, rels []string) (WenxueChapterImagesView, error) {
	body, _, err := wenxueReadBody(root, chapterRel)
	if err != nil {
		return WenxueChapterImagesView{}, err
	}
	if len(body) > 4<<20 {
		return WenxueChapterImagesView{}, fmt.Errorf("章节文件 %s 超过 4MB 上限", chapterRel)
	}
	abs, err := wxResolve(root, chapterRel)
	if err != nil {
		return WenxueChapterImagesView{}, err
	}
	if err := wenxueWriteFileAtomic(abs, []byte(wenxueSetFrontMatterIllustrations(body, rels))); err != nil {
		return WenxueChapterImagesView{}, fmt.Errorf("写入章节文件头失败: %w", err)
	}
	return wenxueChapterImagesFor(root, chapterRel), nil
}

// wenxueSetFrontMatterIllustrations 把 body 的 front-matter 插图清单整表替换为
// rels：插图键（含旧键 images:）及其项行整段拿掉，新清单写在它原来的位置
// （原本没有就写在块尾）；其余键保序不动，正文一字不碰。无 front-matter 时在
// 文件头补一块（隔一个空行接正文）。保留 BOM，新写的行沿用原文换行风格。
func wenxueSetFrontMatterIllustrations(body string, rels []string) string {
	bom := ""
	if strings.HasPrefix(body, "\ufeff") {
		bom, body = "\ufeff", body[len("\ufeff"):]
	}
	nl := "\n"
	if strings.Contains(body, "\r\n") {
		nl = "\r\n"
	}
	lines := strings.Split(body, "\n")
	bare := func(i int) string { return strings.TrimSuffix(lines[i], "\r") }
	var keyLines []string
	if len(rels) > 0 {
		keyLines = append(keyLines, "插图:")
		for _, rel := range rels {
			keyLines = append(keyLines, "  - "+wenxueFMQuotePath(rel))
		}
	}
	// 块的闭界（顶格 --- / ...）。起始线是 --- 却没有闭界 = 没有块（只是一条
	// 水平线），按无 front-matter 处理。
	end := -1
	if strings.TrimSpace(bare(0)) == "---" {
		for i := 1; i < len(lines); i++ {
			if t := strings.TrimSpace(bare(i)); t == "---" || t == "..." {
				end = i
				break
			}
		}
	}
	if end < 0 {
		block := append([]string{"---"}, keyLines...)
		return bom + strings.Join(append(block, "---", ""), nl) + nl + body
	}
	kept := make([]string, 0, end-1)
	insertAt := -1
	for i := 1; i < end; {
		if _, isKey := wenxueIlluKeyInline(strings.TrimSpace(bare(i))); isKey {
			if insertAt < 0 {
				insertAt = len(kept)
			}
			// 连同这个键自己的项行一起跳过（项行之间夹的空行也带走）。
			for i++; i < end; i++ {
				t := strings.TrimSpace(bare(i))
				if strings.HasPrefix(t, "-") {
					continue
				}
				if t == "" {
					j := i + 1
					for j < end && strings.TrimSpace(bare(j)) == "" {
						j++
					}
					if j < end && strings.HasPrefix(strings.TrimSpace(bare(j)), "-") {
						i = j - 1
						continue
					}
				}
				break
			}
			continue
		}
		kept = append(kept, bare(i))
		i++
	}
	if insertAt < 0 {
		insertAt = len(kept)
	}
	block := append([]string{}, kept[:insertAt]...)
	block = append(block, keyLines...)
	block = append(block, kept[insertAt:]...)
	out := bom + "---" + nl
	if len(block) > 0 {
		out += strings.Join(block, nl) + nl
	}
	return out + bare(end) + nl + strings.Join(lines[end+1:], "\n")
}

// wenxueFMQuotePath 清单里的路径带 YAML 结构字符时加双引号（读取端剥引号，
// 两头一致）；结构字符之外不转义——清单读取是行级解析，不引 YAML 依赖。
func wenxueFMQuotePath(rel string) string {
	if strings.ContainsAny(rel, ":#'\"[]{}&*!|>%@`,") || rel != strings.TrimSpace(rel) {
		return "\"" + rel + "\""
	}
	return rel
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
		items, err := wenxueGalleryItemsIn(root)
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

// wenxueChapterImageHint 写工具回执的关联状态一行（chapter_write/final_write 共用；
// 零关联时给两种建立途径的提示——fb 批 P1-2）。
func wenxueChapterImageHint(rel string) string {
	v := wenxueChapterImagesFor(workRoot(), rel)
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
