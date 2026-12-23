package docmd

import (
	"bytes"
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"strings"

	"gaea-sidecar/internal/proc"
)

// pdfinfoLookup seam（与 pdftoppmLookup 同法：包级变量以便测试堵住外呼；
// 生产走 findPdfinfo）。
var pdfinfoLookup = findPdfinfo

// findPdfinfo 定位 poppler 套件的 pdfinfo（与 pdftoppm 同目录同族）。
// 查找序：GAEA_PDFINFO 显式指定 → PATH → pdftoppm 所在目录的 pdfinfo.exe。
func findPdfinfo() string {
	if p := os.Getenv("GAEA_PDFINFO"); p != "" {
		if _, err := os.Stat(p); err == nil {
			return p
		}
	}
	if p, err := exec.LookPath("pdfinfo"); err == nil && strings.EqualFold(filepath.Ext(p), ".exe") {
		return p
	}
	if pt := findPdftoppm(); pt != "" {
		cand := filepath.Join(filepath.Dir(pt), "pdfinfo.exe")
		if _, err := os.Stat(cand); err == nil {
			return cand
		}
	}
	return ""
}

// PDFPageCount 用 pdfinfo 查 PDF 总页数（2026-11-20 实测反馈②：验证页数
// 此前只能现搭 python-docx→LibreOffice→PyMuPDF 脚本，无法沉淀）。pdfinfo
// 不可用返回 (0, nil)——调用方自行降级（如全档渲染时 len(pngs) 即总页数），
// 缺工具不是本调用者的错，不硬报错。
func PDFPageCount(pdfPath string) (int, error) {
	bin := pdfinfoLookup()
	if bin == "" {
		return 0, nil
	}
	cmd := exec.Command(bin, pdfPath)
	proc.HideWindow(cmd)
	var out bytes.Buffer
	cmd.Stdout = &out
	cmd.Stderr = &out
	if err := cmd.Run(); err != nil {
		return 0, fmt.Errorf("pdfinfo 执行失败: %w\n输出: %s", err, out.String())
	}
	return parsePdfinfoPages(out.String()), nil
}

// parsePdfinfoPages 从 pdfinfo 输出抓 "Pages: N" 行（CRLF 宽容）。
func parsePdfinfoPages(out string) int {
	for _, line := range strings.Split(out, "\n") {
		line = strings.TrimRight(line, "\r")
		if v, ok := strings.CutPrefix(line, "Pages:"); ok {
			if n, err := strconv.Atoi(strings.TrimSpace(v)); err == nil && n > 0 {
				return n
			}
		}
	}
	return 0
}

// RenderPDFPages 用 poppler pdftoppm 把 PDF 逐页渲染为 PNG（v4.6 Verifier
// 通道 B 真视觉 diff 的渲染侧）。返回按页序排列的 PNG 路径（页码由 pdftoppm
// 文件名后缀推导，避免目录读取顺序依赖）。
//
// dpi<=0 时用默认 100（视觉 diff 用低分辨率即可，像素对比按归一化网格采样，
// 高分辨率只增加耗时不增加判定精度）。pdftoppm 不可用返回错误，调用方按
// 「渲染降级 warn」处理（与 OCR 路径同一探测源 findPdftoppm）。
func RenderPDFPages(pdfPath, prefix string, dpi int) ([]string, error) {
	return RenderPDFPageRange(context.Background(), pdfPath, prefix, dpi, 0, 0)
}

// RenderPDFPageRange is the bounded/context-aware variant used by the CAD
// channel. first/last are 1-based inclusive page bounds; <=0 means let
// pdftoppm use its default end of document. The command runs in a tracked
// process tree and is killed on cancellation or deadline.
//
// 渲染前清同前缀的**全部**旧页 PNG（本函数语义保持不变——longdocs 等调用方
// 依赖整目录清空）；多段渲染用 RenderPDFPageSegments，只清请求区间。
func RenderPDFPageRange(ctx context.Context, pdfPath, prefix string, dpi, first, last int) ([]string, error) {
	pdftoppmPath := findPdftoppm()
	if pdftoppmPath == "" {
		return nil, fmt.Errorf("视觉 diff 需要 poppler 渲染（pdftoppm），但未找到。" +
			"请安装 poppler：https://poppler.freedesktop.org")
	}
	removeRenderedPages(prefix)
	return runPdftoppm(ctx, pdftoppmPath, pdfPath, prefix, dpi, first, last)
}

// RenderPDFPageSegments 按多段页区间渲染（doc_render pages="1-3,10,46"；V5
// 修订 2026-12-23 丰宁 2632 反馈 E2）。渲染前只清请求区间内的旧页 PNG——
// 同 rev 目录被并行/连发调用共享时，别的区间的页不再被清掉（此前每次渲染
// removeRenderedPages 清整目录，先前调用刚渲出的页文件 not found）。
// pdftoppm 单次只能连续区间，逐段跑；产出按页序去重合并。
func RenderPDFPageSegments(ctx context.Context, pdfPath, prefix string, dpi int, segs [][2]int) ([]string, error) {
	pdftoppmPath := findPdftoppm()
	if pdftoppmPath == "" {
		return nil, fmt.Errorf("视觉 diff 需要 poppler 渲染（pdftoppm），但未找到。" +
			"请安装 poppler：https://poppler.freedesktop.org")
	}
	if len(segs) == 0 {
		return nil, fmt.Errorf("页区间为空")
	}
	lo, hi := segs[0][0], segs[0][1]
	for _, s := range segs {
		if s[0] < lo {
			lo = s[0]
		}
		if s[1] > hi {
			hi = s[1]
		}
	}
	removeRenderedPagesInRange(prefix, lo, hi)
	type pageFile struct {
		num int
		abs string
	}
	seen := map[int]bool{}
	var pages []pageFile
	for _, seg := range segs {
		pngs, err := runPdftoppm(ctx, pdftoppmPath, pdfPath, prefix, dpi, seg[0], seg[1])
		if err != nil {
			return nil, err
		}
		for _, p := range pngs {
			if n, ok := parseRenderedPageNumber(filepath.Base(p)); ok && !seen[n] {
				seen[n] = true
				pages = append(pages, pageFile{num: n, abs: p})
			}
		}
	}
	if len(pages) == 0 {
		return nil, fmt.Errorf("pdftoppm 未生成页面图片")
	}
	sort.Slice(pages, func(i, j int) bool { return pages[i].num < pages[j].num })
	out := make([]string, 0, len(pages))
	for _, p := range pages {
		out = append(out, p.abs)
	}
	return out, nil
}

// runPdftoppm 跑一次 pdftoppm（first/last 1-based 含端点；<=0=到文末）并收集
// 区间内页图路径（按页序）。不负责清旧页——清页语义由调用方定。
func runPdftoppm(ctx context.Context, pdftoppmPath, pdfPath, prefix string, dpi, first, last int) ([]string, error) {
	if dpi <= 0 {
		dpi = 100
	}
	if first < 0 {
		first = 0
	}
	if last > 0 && first > last {
		return nil, fmt.Errorf("PDF 页码范围无效: %d-%d", first, last)
	}
	args := []string{"-png", "-r", strconv.Itoa(dpi)}
	if first > 0 {
		args = append(args, "-f", strconv.Itoa(first))
	}
	if last > 0 {
		args = append(args, "-l", strconv.Itoa(last))
	}
	args = append(args, pdfPath, prefix)
	cmd := exec.Command(pdftoppmPath, args...)
	proc.HideWindow(cmd) // Windows: 防止弹出 cmd 黑框
	var output bytes.Buffer
	cmd.Stdout = &output
	cmd.Stderr = &output
	job, err := proc.StartTracked(cmd)
	if err != nil {
		return nil, fmt.Errorf("pdftoppm 启动失败: %w", err)
	}
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()
	select {
	case <-ctx.Done():
		proc.KillTracked(cmd, job)
		<-done
		return nil, fmt.Errorf("pdftoppm 已取消: %w", ctx.Err())
	case waitErr := <-done:
		proc.KillTracked(cmd, job) // close the tracked job handle after Wait
		if waitErr != nil {
			return nil, fmt.Errorf("pdftoppm 执行失败: %w\n输出: %s", waitErr, output.String())
		}
	}

	dir := filepath.Dir(prefix)
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, fmt.Errorf("读取渲染目录失败: %w", err)
	}
	type pageFile struct {
		num int
		abs string
	}
	var pages []pageFile
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(strings.ToLower(e.Name()), ".png") {
			continue
		}
		// pdftoppm 输出形如 <prefix>-1.png / -10.png；从尾部数字段解析页码。
		if n, ok := parseRenderedPageNumber(e.Name()); ok {
			if first > 0 && n < first || last > 0 && n > last {
				continue
			}
			pages = append(pages, pageFile{num: n, abs: filepath.Join(dir, e.Name())})
		}
	}
	if len(pages) == 0 {
		return nil, fmt.Errorf("pdftoppm 未生成页面图片")
	}
	sort.Slice(pages, func(i, j int) bool { return pages[i].num < pages[j].num })
	out := make([]string, 0, len(pages))
	for _, p := range pages {
		out = append(out, p.abs)
	}
	return out, nil
}

func removeRenderedPages(prefix string) {
	removeRenderedPagesInRange(prefix, 0, 0)
}

// removeRenderedPagesInRange 清同前缀的页 PNG；lo>0 时只清 [lo,hi] 区间内的页
//（多段渲染专用：并行/连发调用共享同 rev 目录，别的区间的页不清）。
// lo<=0 = 清全部（全档渲染语义）。
func removeRenderedPagesInRange(prefix string, lo, hi int) {
	dir := filepath.Dir(prefix)
	base := filepath.Base(prefix)
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, e := range entries {
		name := e.Name()
		if e.IsDir() || !strings.HasPrefix(name, base+"-") {
			continue
		}
		n, ok := parseRenderedPageNumber(name)
		if !ok {
			continue
		}
		if lo > 0 && (n < lo || n > hi) {
			continue
		}
		_ = os.Remove(filepath.Join(dir, name))
	}
}

// parseRenderedPageNumber 从 pdftoppm 产物文件名解析绝对页码：<prefix>-<n>.png
// （大小写不敏感；无 "-数字" 后缀或数字非正返回 false）。渲染路径（本文件）与
// OCR 路径（ocr.go，IN3-11：以实际产物为唯一页码来源）共用这一个解析实现。
func parseRenderedPageNumber(name string) (int, bool) {
	lower := strings.ToLower(name)
	if !strings.HasSuffix(lower, ".png") {
		return 0, false
	}
	stem := strings.TrimSuffix(lower, ".png")
	idx := strings.LastIndexByte(stem, '-')
	if idx < 0 || idx == len(stem)-1 {
		return 0, false
	}
	n, err := strconv.Atoi(stem[idx+1:])
	if err != nil || n <= 0 {
		return 0, false
	}
	return n, true
}
