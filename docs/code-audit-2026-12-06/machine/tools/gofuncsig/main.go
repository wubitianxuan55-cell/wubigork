// 临时工具（阶段 1 机械扫描）：Go 函数体规范化行集合，供函数级孪生/克隆检测。
// 用法：git ls-files '*.go' | go run main.go <仓根> <输出 json>
package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

type fn struct {
	F     string   `json:"f"`
	N     string   `json:"n"`
	R     string   `json:"r,omitempty"`
	L     int      `json:"l"`
	Ln    int      `json:"ln"`
	Body  []string `json:"b"`
	Shape []string `json:"c"`
}

var boring = regexp.MustCompile(`^[{}()\[\];,]*$`)
var identRe = regexp.MustCompile(`[A-Za-z_][A-Za-z0-9_]*`)
var strRe = regexp.MustCompile(`"([^"\\]|\\.)*"|` + "`[^`]*`")
var numRe = regexp.MustCompile(`[0-9][0-9A-Za-z_.]*`)

var keep = map[string]bool{}

func init() {
	for _, k := range strings.Fields(`break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false len cap append make new error string int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 float32 float64 bool byte rune any panic recover`) {
		keep[k] = true
	}
}

func normalize(l string) string {
	l = strRe.ReplaceAllString(l, "S")
	if i := strings.Index(l, "//"); i >= 0 {
		l = strings.TrimSpace(l[:i])
	}
	l = numRe.ReplaceAllString(l, "N")
	return strings.TrimSpace(identRe.ReplaceAllStringFunc(l, func(s string) string {
		if keep[s] {
			return s
		}
		return "I"
	}))
}

func main() {
	root := os.Args[1]
	var fns []fn
	sc := bufio.NewScanner(os.Stdin)
	sc.Buffer(make([]byte, 1024*1024), 64*1024*1024)
	fset := token.NewFileSet()
	for sc.Scan() {
		rel := strings.TrimSpace(sc.Text())
		if rel == "" || strings.HasSuffix(rel, "_test.go") || strings.HasPrefix(rel, "plugins/") || strings.Contains(rel, "node_modules/") || strings.Contains(rel, "/vendor/") {
			continue
		}
		data, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(rel)))
		if err != nil {
			continue
		}
		if strings.Contains(string(data[:min(len(data), 512)]), "Code generated") {
			continue
		}
		f, err := parser.ParseFile(fset, rel, data, 0)
		if err != nil {
			continue
		}
		lines := strings.Split(string(data), "\n")
		for _, d := range f.Decls {
			fd, ok := d.(*ast.FuncDecl)
			if !ok || fd.Body == nil {
				continue
			}
			start := fset.Position(fd.Pos()).Line
			end := fset.Position(fd.End()).Line
			if end-start+1 < 12 {
				continue
			}
			x := fn{F: rel, N: fd.Name.Name, L: start, Ln: end - start + 1}
			if fd.Recv != nil && len(fd.Recv.List) > 0 {
				x.R = typeName(fd.Recv.List[0].Type)
			}
			for i := start; i <= end && i-1 < len(lines); i++ {
				l := strings.TrimSpace(lines[i-1])
				if len(l) < 10 || boring.MatchString(l) || strings.HasPrefix(l, "//") {
					continue
				}
				x.Body = append(x.Body, l)
				// 形状规范化：字面量→S/N、标识符→I（关键字与内建名保留）。孪生拷贝往往逐行同型
				// 但名字不同（exportPptx ↔ wenxueExportPptx），按原文比行集合抓不到。
				m := normalize(l)
				if len(strings.ReplaceAll(m, " ", "")) >= 8 {
					x.Shape = append(x.Shape, m)
				}
			}
			fns = append(fns, x)
		}
	}
	b, _ := json.Marshal(fns)
	if err := os.WriteFile(os.Args[2], b, 0o644); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	fmt.Printf("函数 %d 个（≥12 行）\n", len(fns))
}

func typeName(e ast.Expr) string {
	switch v := e.(type) {
	case *ast.StarExpr:
		return "*" + typeName(v.X)
	case *ast.Ident:
		return v.Name
	case *ast.IndexExpr:
		return typeName(v.X)
	case *ast.IndexListExpr:
		return typeName(v.X)
	case *ast.SelectorExpr:
		return typeName(v.X) + "." + v.Sel.Name
	}
	return "?"
}
