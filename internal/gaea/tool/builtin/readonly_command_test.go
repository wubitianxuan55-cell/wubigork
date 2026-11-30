package builtin

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// incidentCommand 2026-11-30 太化南厂实弹里被误判成越界改写的那条命令（原样）：
// 纯只读的 openpyxl 核对。它执行的那一两秒里用户保存了手改。
const incidentCommand = `python << 'EOF'
import openpyxl
p = '.gaea/exports/太化南厂区025B成本测算-第13轮修订(收集池实量).xlsx'
wb = openpyxl.load_workbook(p, data_only=True)
u = wb['综合单价']
print('现盘 行100-106 (污染土壤开挖块):')
for r in range(100, 107):
    b = u.cell(row=r, column=2).value
    if b in ('清单','定额'):
        print(f'行{r} [{b}] {u.cell(row=r,column=4).value} 系数={u.cell(row=r,column=6).value} 金额={u.cell(row=r,column=8).value}')
    elif b in ('人工','材料','机械','外委'):
        print(f'行{r}   {b} {u.cell(row=r,column=4).value} 含量={u.cell(row=r,column=6).value} 单价={u.cell(row=r,column=7).value} 金额={u.cell(row=r,column=8).value}')
wb2 = openpyxl.load_workbook(p)
u2 = wb2['综合单价']
print()
print('行102-104 备注(N列):')
for r in (102,103,104):
    print(f'行{r}:', str(u2.cell(row=r, column=14).value)[:80])
EOF`

func TestCommandReadOnly(t *testing.T) {
	yes := []struct {
		name string
		cmd  string
	}{
		{"实弹：只读 openpyxl 核对", incidentCommand},
		{"ls", "ls -la .gaea/exports"},
		{"管道与 /dev/null 重定向", "cat out.txt 2>/dev/null | grep -c BT"},
		{"句柄复制", "python -c \"print(1)\" 2>&1 | tail -5"},
		{"python -c 只读", "python -c \"import openpyxl; wb = openpyxl.load_workbook('a.xlsx', data_only=True); print(wb['综合单价']['A1'].value)\""},
		{"引号里命令替换内层只读", "echo \"$(ls .gaea/exports)\""},
		{"反引号替换内层只读", "echo `cygpath -w /tmp`"},
		{"sed 只读", "sed -n '12,34p' file.md"},
		{"sed 替换到标准输出", "sed 's/a/b/g' file.md | head"},
		{"awk 只读", "awk -F'\\t' '{print $2}' file.tsv"},
		{"find 只读", "find . -name \"*.xlsx\" -newer a.txt"},
		{"cd 前缀 + pandas heredoc", "cd . && python - <<'PYEOF'\nimport pandas as pd\nprint(pd.read_excel('a.xlsx').head())\nprint(pd.read_excel('a.xlsx').to_string())\nPYEOF"},
		{"re.compile 不算写", "python - <<'EOF'\nimport re\npat = re.compile(r'表\\s*-\\s*(\\d+)')\nprint(pat.findall(open('.gaea/work/toubiao/行摘要.txt', encoding='utf-8').read()))\nEOF"},
		{"cat heredoc 当数据", "cat <<'EOF' | grep -c BT\nthis data mentions save( and > signs and import shutil\nEOF"},
		{"结构关键字包裹", "if [ -f a.xlsx ]; then\n  ls -la a.xlsx\nfi"},
		{"算术展开", "n=3; echo $((n > 2))"},
		{"注释", "# 把结果写回 save(x)\nls"},
		{"时间前缀", "time python -V"},
	}
	no := []struct {
		name string
		cmd  string
	}{
		{"脚本文件", "python build_wb.py"},
		{"-m 模块", "python -m http.server"},
		{"重定向喂脚本", "python - < gen.py"},
		{"mv", "mv a.xlsx .gaea/exports/a.xlsx"},
		{"cp", "cp a b && ls"},
		{"重定向写", "cat a > b.txt"},
		{"追加重定向", "echo x >> .gaea/exports/note.md"},
		{"&> 文件", "python x.py &> log.txt"},
		{"wb.save", "python - <<'EOF'\nimport openpyxl\nwb = openpyxl.load_workbook(p)\nwb.save(p)\nEOF"},
		{"open 写模式", "python -c \"f = open('a.txt', 'w')\""},
		{"open 追加模式", "python -c \"open(p, mode='a').close()\""},
		{"shutil", "python -c \"import shutil; shutil.copy('a','b')\""},
		{"本地模块", "python -c \"import build_wb\""},
		{"pandas 导出", "python -c \"import pandas as pd; pd.read_excel('a.xlsx').to_excel('b.xlsx')\""},
		{"exec", "python - <<'EOF'\nexec(\"import os; os.remove('x')\")\nEOF"},
		{"os.system", "python -c \"import os; os.system('del x')\""},
		{"Path 写", "python -c \"from pathlib import Path; Path('a').write_text('x')\""},
		{"Path.replace 单参", "python -c \"from pathlib import Path; Path('a').replace('b')\""},
		{"裸 compile", "python -c \"compile(open('x.py').read(), 'x', 'exec')\""},
		{"sed -i", "sed -i s/a/b/ f.txt"},
		{"sed w 写文件", "sed -n '1,5w out.txt' in.txt"},
		{"awk 重定向写", "awk '{print > \"out.txt\"}' in.txt"},
		{"awk system", "awk 'BEGIN { system(\"ls\") }'"},
		{"awk -f 程序文件", "awk -f prog.awk in.txt"},
		{"find -delete", "find . -name \"*.xlsx\" -delete"},
		{"find -exec", "find . -name \"*.xlsx\" -exec cp {} /tmp/ ;"},
		{"sort -o", "sort -o out.txt in.txt"},
		{"tee", "cat a | tee out.txt"},
		{"xargs", "ls *.xlsx | xargs rm"},
		{"引号里命令替换内层写", "echo \"$(python x.py)\""},
		{"source", "source ./env.sh"},
		{"git", "git checkout -- ."},
		{"curl", "curl -o a.xlsx http://example.invalid/a"},
		{"heredoc 没有结束符", "python <<'EOF'\nprint(1)\n"},
		{"消费方看不懂的 heredoc", "foo <<'EOF'\nbar\nEOF"},
		{"空命令", "   "},
		{"算术里的 > 在括号外", "(( n > 2 ))"},
	}
	for _, c := range yes {
		if !commandReadOnly(c.cmd) {
			t.Errorf("%s: 应判只读\n%s", c.name, c.cmd)
		}
	}
	for _, c := range no {
		if commandReadOnly(c.cmd) {
			t.Errorf("%s: 不应判只读\n%s", c.name, c.cmd)
		}
	}
}

// TestPublishCheck_ReadOnlyCommandAttributesChangeToUser 守卫级：只读命令窗口内
// 正式件被改写 → 判外部改写，不隔离、原件留在原位、回执说明。
func TestPublishCheck_ReadOnlyCommandAttributesChangeToUser(t *testing.T) {
	dir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(dir, ".gaea", "exports"), 0o755); err != nil {
		t.Fatal(err)
	}
	target := filepath.Join(dir, ".gaea", "exports", "成本测算.xlsx")
	if err := os.WriteFile(target, []byte("v1"), 0o644); err != nil {
		t.Fatal(err)
	}
	b := bash{workDir: dir}
	g := b.newPublishGuard().WithSource("foreground", incidentCommand)
	if err := g.Begin(); err != nil {
		t.Fatal(err)
	}
	time.Sleep(10 * time.Millisecond)
	// 命令窗口内：用户保存了手改（size 与 mtime 都变）。
	if err := os.WriteFile(target, []byte("v2 用户手改后保存的内容"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := b.publishCheck(g); err != nil {
		t.Fatalf("只读命令：外部改写不应拦截：%v", err)
	}
	if got, err := os.ReadFile(target); err != nil || !strings.Contains(string(got), "用户手改") {
		t.Fatalf("原件应留在原位：%v %q", err, got)
	}
	if n := len(g.External()); n != 1 || g.External()[0].Kind != "modified" {
		t.Fatalf("External() = %+v", g.External())
	}
	note := publishNotes(g, true)
	if !strings.Contains(note, "未隔离") || !strings.Contains(note, "成本测算.xlsx") || !strings.Contains(note, "已改写") {
		t.Fatalf("回执应说明外部改写：%q", note)
	}
	if _, err := os.Stat(filepath.Join(dir, ".gaea", "publish-quarantine")); !os.IsNotExist(err) {
		t.Fatalf("不应产生隔离目录：%v", err)
	}
}

// TestPublishCheck_WritingCommandStillQuarantines 对照：含写操作的命令照旧拦截并
// 隔离；改写件自动放回过程目录时平铺成 .gaea/work/<文件名>，不再双层 .gaea。
func TestPublishCheck_WritingCommandStillQuarantines(t *testing.T) {
	dir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(dir, ".gaea", "exports"), 0o755); err != nil {
		t.Fatal(err)
	}
	target := filepath.Join(dir, ".gaea", "exports", "成本测算.xlsx")
	if err := os.WriteFile(target, []byte("v1"), 0o644); err != nil {
		t.Fatal(err)
	}
	b := bash{workDir: dir}
	g := b.newPublishGuard().WithSource("foreground", "python gen.py && cp gen.xlsx .gaea/exports/成本测算.xlsx")
	if err := g.Begin(); err != nil {
		t.Fatal(err)
	}
	time.Sleep(10 * time.Millisecond)
	if err := os.WriteFile(target, []byte("v2 脚本覆盖后的内容"), 0o644); err != nil {
		t.Fatal(err)
	}
	err := b.publishCheck(g)
	if err == nil || !strings.Contains(err.Error(), "发布边界拦截") {
		t.Fatalf("越界改写应拦截：%v", err)
	}
	if _, serr := os.Stat(target); !os.IsNotExist(serr) {
		t.Fatalf("越界改写件应被移出正式位：%v", serr)
	}
	restaged := filepath.Join(dir, ".gaea", "work", "成本测算.xlsx")
	data, serr := os.ReadFile(restaged)
	if serr != nil || !strings.Contains(string(data), "v2") {
		t.Fatalf("隔离件应自动放回 .gaea/work/<文件名>：%v %q", serr, data)
	}
	if _, serr := os.Stat(filepath.Join(dir, ".gaea", "work", ".gaea")); !os.IsNotExist(serr) {
		t.Fatalf("不得镜像相对路径放出双层 .gaea：%v", serr)
	}
	if !strings.Contains(err.Error(), ".gaea/work/成本测算.xlsx") {
		t.Fatalf("拦截回执应写明放回路径：%v", err)
	}
}
