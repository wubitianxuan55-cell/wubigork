// 临时工具（阶段 1 机械扫描）：Go 函数长度与分支数表。
// 用法：git ls-files '*.go' | go run main.go <仓根> <输出 json>
// 只读；排除测试文件与生成文件（生成文件另计一行汇总）。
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
	"sort"
	"strings"
)

type fn struct {
	Pkg      string `json:"pkg"`
	File     string `json:"file"`
	Recv     string `json:"recv,omitempty"`
	Name     string `json:"name"`
	Line     int    `json:"line"`
	NLines   int    `json:"nlines"`
	Branches int    `json:"branches"`
	Stmts    int    `json:"stmts"`
	MaxDepth int    `json:"maxDepth"`
}

func main() {
	root := os.Args[1]
	outPath := os.Args[2]
	var fns []fn
	genFiles := 0
	genLines := 0
	total := 0
	sc := bufio.NewScanner(os.Stdin)
	sc.Buffer(make([]byte, 1024*1024), 64*1024*1024)
	fset := token.NewFileSet()
	for sc.Scan() {
		rel := strings.TrimSpace(sc.Text())
		if rel == "" || strings.HasSuffix(rel, "_test.go") {
			continue
		}
		if strings.HasPrefix(rel, "plugins/") || strings.Contains(rel, "node_modules/") || strings.Contains(rel, "/vendor/") || strings.HasPrefix(rel, "vendor/") {
			continue
		}
		data, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(rel)))
		if err != nil {
			continue
		}
		if strings.Contains(string(data[:min(len(data), 512)]), "Code generated") {
			genFiles++
			genLines += strings.Count(string(data), "\n")
			continue
		}
		f, err := parser.ParseFile(fset, rel, data, 0)
		if err != nil {
			fmt.Fprintf(os.Stderr, "parse %s: %v\n", rel, err)
			continue
		}
		pkg := filepath.ToSlash(filepath.Dir(rel))
		total++
		for _, d := range f.Decls {
			fd, ok := d.(*ast.FuncDecl)
			if !ok || fd.Body == nil {
				continue
			}
			x := fn{Pkg: pkg, File: rel, Name: fd.Name.Name, Stmts: 1}
			if fd.Recv != nil && len(fd.Recv.List) > 0 {
				x.Recv = exprName(fd.Recv.List[0].Type)
			}
			start := fset.Position(fd.Pos())
			end := fset.Position(fd.End())
			x.Line = start.Line
			x.NLines = end.Line - start.Line + 1
			x.Branches = -1 // 基路径
			ast.Walk(&counter{x: &x}, fd.Body)
			fns = append(fns, x)
		}
	}
	b, _ := json.MarshalIndent(fns, "", " ")
	if err := os.WriteFile(outPath, b, 0o644); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	sort.Slice(fns, func(i, j int) bool { return fns[i].NLines > fns[j].NLines })
	fmt.Printf("手写非测试文件 %d 个，函数/方法 %d 个；生成文件 %d 个 %d 行\n", total, len(fns), genFiles, genLines)
	buckets := map[int]int{50: 0, 100: 0, 200: 0, 400: 0}
	for _, x := range fns {
		for k := range buckets {
			if x.NLines >= k {
				buckets[k]++
			}
		}
	}
	keys := []int{50, 100, 200, 400}
	sort.Ints(keys)
	for _, k := range keys {
		fmt.Printf("  ≥%d 行：%d 个\n", k, buckets[k])
	}
	fmt.Println("--- ≥200 行的函数")
	for _, x := range fns {
		if x.NLines < 200 {
			break
		}
		fmt.Printf("%d\t分支 %d\t深度 %d\t%s:%d\t%s%s\n", x.NLines, x.Branches, x.MaxDepth, x.File, x.Line, recvPrefix(x.Recv), x.Name)
	}
	fmt.Println("--- 分支数 ≥60 的函数（<200 行的另列）")
	for _, x := range fns {
		if x.Branches >= 60 && x.NLines < 200 {
			fmt.Printf("%d\t分支 %d\t深度 %d\t%s:%d\t%s%s\n", x.NLines, x.Branches, x.MaxDepth, x.File, x.Line, recvPrefix(x.Recv), x.Name)
		}
	}
}

// counter 统计一个函数体的分支数（圈复杂度近似）、语句数与最大嵌套深度。
type counter struct {
	x     *fn
	depth int
}

func (c *counter) Visit(n ast.Node) ast.Visitor {
	if n == nil {
		c.depth--
		return c
	}
	c.depth++
	if c.depth > c.x.MaxDepth {
		c.x.MaxDepth = c.depth
	}
	switch v := n.(type) {
	case *ast.IfStmt, *ast.ForStmt, *ast.RangeStmt:
		c.x.Branches++
		c.x.Stmts++
	case *ast.CaseClause:
		if v.List != nil {
			c.x.Branches++
		}
	case *ast.CommClause:
		c.x.Branches++
	case *ast.BinaryExpr:
		if v.Op == token.LAND || v.Op == token.LOR {
			c.x.Branches++
		}
	case *ast.FuncLit, *ast.ReturnStmt, *ast.AssignStmt, *ast.GoStmt, *ast.DeferStmt,
		*ast.SwitchStmt, *ast.TypeSwitchStmt, *ast.SelectStmt, *ast.ExprStmt, *ast.IncDecStmt,
		*ast.SendStmt, *ast.LabeledStmt, *ast.BranchStmt:
		c.x.Stmts++
	}
	return c
}

func recvPrefix(r string) string {
	if r == "" {
		return ""
	}
	return "(" + r + ")."
}

func exprName(e ast.Expr) string {
	switch v := e.(type) {
	case *ast.StarExpr:
		return "*" + exprName(v.X)
	case *ast.Ident:
		return v.Name
	case *ast.IndexExpr:
		return exprName(v.X)
	case *ast.IndexListExpr:
		return exprName(v.X)
	case *ast.SelectorExpr:
		return exprName(v.X) + "." + v.Sel.Name
	}
	return "?"
}
