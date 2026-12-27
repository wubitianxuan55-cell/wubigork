package costlib_test

// 回滚与写入闸的回归测试（2026-12-13 审查补）：全部落在 t.TempDir() 的临时库与
// 临时工作区上，不读写任何生产数据。覆盖：嵌套 dict 写法的确认闸、批量清单写入的
// 预演/确认同口径、自动编号行回滚、费率卡两种形状、面板清单行/定额强删卡的回滚与守卫、
// xlsx 证据卡落账与文件回滚、源库只读 DSN、迁移同文件守卫。
// 运行：cd sidecar && go test ./internal/costlib/

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"

	"gaea-sidecar/internal/costlib"
	"gaea-sidecar/internal/costtools"
	"gaea-sidecar/internal/db"
	"gaea-sidecar/internal/dbcopy"
	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/officetools"
	"gaea-sidecar/internal/workcost"
)

type runner struct {
	t      *testing.T
	lib    *costlib.LibraryTool
	apply  *costtools.ApplyTool
	panel  *evidence.Recorder
	sess   *evidence.Recorder
	store  *workcost.Store
	work   string
	failNs int
}

func (r *runner) call(tool interface {
	Execute(context.Context, json.RawMessage) (string, error)
}, args string) (string, error) {
	return tool.Execute(context.Background(), json.RawMessage(args))
}

func (r *runner) ok(step, args string) string {
	r.t.Helper()
	out, err := r.call(r.lib, args)
	if err != nil {
		r.failNs++
		r.t.Errorf("FAIL %s: %v\n%s", step, err, out)
		return out
	}
	r.t.Logf("pass %s: %.160s", step, strings.ReplaceAll(out, "\n", " "))
	return out
}

func (r *runner) okA(step, args string) string {
	r.t.Helper()
	out, err := r.call(r.apply, args)
	if err != nil {
		r.failNs++
		r.t.Errorf("FAIL %s: %v\n%s", step, err, out)
	}
	r.t.Logf("pass %s: %.160s", step, strings.ReplaceAll(out, "\n", " "))
	return out
}

func (r *runner) wantErr(step, args, contains string) {
	r.t.Helper()
	_, err := r.call(r.lib, args)
	if err == nil || !strings.Contains(err.Error(), contains) {
		r.failNs++
		r.t.Errorf("FAIL %s: want error containing %q, got %v", step, contains, err)
		return
	}
	r.t.Logf("pass %s: %.160s", step, err.Error())
}

func (r *runner) lastID(tool, action string) string {
	r.t.Helper()
	recs, err := r.sess.LoadRecords()
	if err != nil {
		r.t.Fatal(err)
	}
	best, bestN := "", int64(0)
	for _, rec := range recs {
		if rec.Tool != tool || rec.Action != action {
			continue
		}
		n, _ := strconv.ParseInt(strings.TrimPrefix(rec.ID, "ev-"), 10, 64)
		if n > bestN {
			best, bestN = rec.ID, n
		}
	}
	if best == "" {
		r.t.Fatalf("no card for %s/%s", tool, action)
	}
	return best
}

func TestAuditRegression(t *testing.T) {
	dir := t.TempDir()
	dbh := db.GetDatabase(dir)
	if dbh == nil {
		t.Fatal("temp db not created")
	}
	store := workcost.Open(dbh)
	if !store.Available() {
		t.Fatal("store unavailable")
	}
	defer db.CloseDatabase(dir)
	work := t.TempDir()
	r := &runner{t: t, lib: costlib.NewLibraryTool(store, work), apply: costtools.NewApplyTool(store, work),
		panel: evidence.NewRecorder(work, "panel"), sess: evidence.NewRecorder(work, "session"), store: store, work: work}
	rollback := func(id string) (string, error) {
		return r.call(r.lib, fmt.Sprintf(`{"action":"rollback","record_id":%q,"confirm":true}`, id))
	}
	projCount := func() int {
		ps, _ := store.BillProjects()
		return len(ps)
	}
	pidOf := func(out string) int64 {
		m := regexp.MustCompile(`#(\d+)`).FindStringSubmatch(out)
		if m == nil {
			t.Fatalf("no project id in %q", out)
		}
		v, _ := strconv.ParseInt(m[1], 10, 64)
		return v
	}

	// A. 嵌套 dict 写法必须过闸：未 confirm 一律演练——不写库、回执带 V5 预演尾注。
	//    2026-12-27 起扁平 dict_add/update/delete 未 confirm 也是演练而非拒写
	//    （造价场自测 fbmy5fbdbc-0：实现里本就有演练分支），嵌套写法与它同闸。
	for _, step := range []struct{ what, args, want string }{
		{"add", `{"action":"dict","dict":{"op":"add","kind":"specialty","name":"审计专业"}}`, "将新增"},
		{"delete", `{"action":"dict","dict":{"op":"delete","kind":"specialty","name":"x"}}`, "将删除"},
	} {
		out, err := r.call(r.lib, step.args)
		if err != nil || !strings.Contains(out, step.want) || !strings.Contains(out, "演练未写库") || !strings.Contains(out, "V5 预演") {
			r.failNs++
			r.t.Errorf("FAIL A dict nested %s w/o confirm should dry-run: err=%v out=%.160s", step.what, err, strings.ReplaceAll(out, "\n", " "))
		} else {
			r.t.Logf("pass A %s", step.what)
		}
	}
	if ok, _ := store.DictHas(workcost.DictSpecialty, "审计专业"); ok {
		r.failNs++
		r.t.Errorf("FAIL A nested add wrote without confirm")
	}

	// B. 新建项目的卡：空项目可回滚（删除）
	out, err := r.call(r.apply, `{"action":"create_project","confirm":true,"name":"审计项目"}`)
	if err != nil {
		t.Fatalf("create project: %v", err)
	}
	pid := pidOf(out)
	if _, err = rollback(r.lastID("cost_project_apply", "create_project")); err != nil {
		t.Errorf("FAIL B rollback create_project (empty): %v", err)
	} else if projCount() != 0 {
		t.Errorf("FAIL B project still there")
	} else {
		t.Logf("pass B")
	}
	out, _ = r.call(r.apply, `{"action":"create_project","confirm":true,"name":"审计项目"}`)
	pid = pidOf(out)

	// 资源 + 定额 + 两条清单行
	r.ok("C save_resource", `{"action":"save_resource","confirm":true,"resource":{"code":"R-AUDIT","kind":"人工","title":"审计人工","unit":"工日","base_price":100,"current_price":100}}`)
	r.ok("C save_quota", `{"action":"save_quota","confirm":true,"quota":{"code":"D-AUDIT","title":"审计定额","unit":"m","items":[{"resource_code":"R-AUDIT","quantity":1}]}}`)

	// D. save_items 预演与确认同口径：第 2 行专业不在字典 → 整批拒，一行不落
	rows0 := 0
	if items, _ := store.BillItems(pid); items != nil {
		rows0 = len(items)
	}
	if _, err := r.call(r.apply, fmt.Sprintf(`{"action":"save_items","confirm":true,"project_id":%d,"items":[{"title":"行一","unit":"m","quantity":10,"quota_code":"D-AUDIT"},{"title":"行二","unit":"m","quantity":2,"quota_code":"D-AUDIT","specialty":"不存在的专业AX"}]}`, pid)); err == nil || !strings.Contains(err.Error(), "专业字典里") {
		t.Errorf("FAIL D1 bad specialty should be rejected before writing: %v", err)
	} else {
		t.Logf("pass D1")
	}
	if items, _ := store.BillItems(pid); len(items) != rows0 {
		t.Errorf("FAIL D2 rows written despite rejection: %d", len(items))
	} else {
		t.Logf("pass D2 (0 rows written)")
	}
	r.okA("E save_items 2 rows (auto codes)", fmt.Sprintf(`{"action":"save_items","confirm":true,"project_id":%d,"items":[{"title":"行一","unit":"m","quantity":10,"quota_code":"D-AUDIT"},{"title":"行二","unit":"m","quantity":2,"quota_code":"D-AUDIT"}]}`, pid))
	items, _ := store.BillItems(pid)
	if len(items) != 2 {
		t.Fatalf("expected 2 rows, got %d", len(items))
	}
	t.Logf("rows: %s / %s", items[0].Code, items[1].Code)

	// F. 新建定额卡：已被引用时回滚（=删除）被拒，不留悬空挂接
	if _, err := rollback(r.lastID("cost_library", "save_quota")); err == nil || !strings.Contains(err.Error(), "引用") {
		t.Errorf("FAIL F new-quota rollback should be refused while referenced: %v", err)
	} else {
		t.Logf("pass F")
	}

	// G. save_items 卡回滚：自动编号的新行也能删掉
	if out, err := rollback(r.lastID("cost_project_apply", "save_items")); err != nil {
		t.Errorf("FAIL G rollback save_items: %v", err)
	} else if items, _ = store.BillItems(pid); len(items) != 0 {
		t.Errorf("FAIL G rows remain: %d", len(items))
	} else {
		t.Logf("pass G: %s", strings.ReplaceAll(out, "\n", " "))
	}
	// 引用清掉后，新建定额卡可回滚
	if _, err := rollback(r.lastID("cost_library", "save_quota")); err != nil {
		t.Errorf("FAIL G2 rollback new quota: %v", err)
	} else {
		t.Logf("pass G2")
	}

	// H. confirm + dry_run 同传：只预演
	out, _ = r.call(r.apply, fmt.Sprintf(`{"action":"update_rates","confirm":true,"dry_run":true,"project_id":%d,"management_rate":0.5}`, pid))
	ps, _ := store.BillProjects()
	if !strings.Contains(out, "预演") || ps[0].ManagementRate != 0 {
		t.Errorf("FAIL H confirm+dry_run wrote: rate=%v out=%.80s", ps[0].ManagementRate, out)
	} else {
		t.Logf("pass H")
	}

	// I. 会话费率卡：存费率后又加了清单行，回滚不该被拒
	r.okA("I update_rates", fmt.Sprintf(`{"action":"update_rates","confirm":true,"project_id":%d,"management_rate":0.12}`, pid))
	r.ok("I save_resource again", `{"action":"save_resource","confirm":true,"resource":{"code":"R-AUDIT","kind":"人工","title":"审计人工","unit":"工日","base_price":100,"current_price":100}}`)
	r.ok("I save_quota again", `{"action":"save_quota","confirm":true,"quota":{"code":"D-AUDIT","title":"审计定额","unit":"m","items":[{"resource_code":"R-AUDIT","quantity":1}]}}`)
	r.okA("I save_items 1 row", fmt.Sprintf(`{"action":"save_items","confirm":true,"project_id":%d,"items":[{"code":"A1","title":"行甲","unit":"m","quantity":3,"quota_code":"D-AUDIT"}]}`, pid))
	if out, err := rollback(r.lastID("cost_project_apply", "update_rates")); err != nil {
		t.Errorf("FAIL I session update_rates rollback: %v", err)
	} else {
		ps, _ = store.BillProjects()
		if ps[0].ManagementRate != 0 {
			t.Errorf("FAIL I rate not restored: %v", ps[0].ManagementRate)
		} else {
			t.Logf("pass I: %s", strings.ReplaceAll(out, "\n", " "))
		}
	}

	// J. 面板费率卡（项目封面形状）
	before, _ := store.BillProjects()
	bp := before[0]
	store.UpdateBillProjectRates(pid, workcost.RateSet{ManagementRate: 0.2, RegulatoryRate: 0, ProfitRate: 0, TaxRate: 0}, false, 0)
	after, _ := store.BillProjects()
	id, _ := r.panel.RecordWrite("panel", "update_rates", fmt.Sprintf("project:#%d", pid), &bp, &after[0], "")
	if out, err := rollback(id); err != nil {
		t.Errorf("FAIL J panel update_rates rollback: %v", err)
	} else {
		ps, _ = store.BillProjects()
		if ps[0].ManagementRate != bp.ManagementRate {
			t.Errorf("FAIL J rate not restored: %v", ps[0].ManagementRate)
		} else {
			t.Logf("pass J: %s", strings.ReplaceAll(out, "\n", " "))
		}
	}

	// K. 面板清单行卡：改后被再改 → 拒；还原后 → 可回滚
	items, _ = store.BillItems(pid)
	row := items[0]
	stBefore := costlib.CaptureBillState(store, pid, row.ID)
	row.Title = "面板改过的标题"
	saved, err := store.SaveBillItem(row)
	if err != nil {
		t.Fatal(err)
	}
	stAfter := costlib.CaptureBillState(store, saved.ProjectID, saved.ID)
	id, _ = r.panel.RecordWrite("panel", "save_bill", fmt.Sprintf("project:#%d[%s]", saved.ProjectID, saved.Code), stBefore, stAfter, "")
	row2 := saved
	row2.Title = "后来又被改了"
	store.SaveBillItem(row2)
	if _, err := rollback(id); err == nil || !strings.Contains(err.Error(), "又改过") {
		t.Errorf("FAIL K1 save_bill guard should refuse after later edit: %v", err)
	} else {
		t.Logf("pass K1")
	}
	store.SaveBillItem(saved) // 回到卡记录时的状态
	if out, err := rollback(id); err != nil {
		t.Errorf("FAIL K2 save_bill rollback: %v", err)
	} else {
		items, _ = store.BillItems(pid)
		if items[0].Title != "行甲" {
			t.Errorf("FAIL K2 title not restored: %q", items[0].Title)
		} else {
			t.Logf("pass K2: %s", strings.ReplaceAll(out, "\n", " "))
		}
	}

	// L. 面板删除清单行卡：回滚恢复行与挂接
	items, _ = store.BillItems(pid)
	stBefore = costlib.CaptureBillState(store, pid, items[0].ID)
	if len(stBefore.Links) == 0 {
		t.Fatalf("expected links on the row")
	}
	store.DeleteBillItem(items[0].ID)
	id, _ = r.panel.RecordWrite("panel", "delete_bill", fmt.Sprintf("bill:#%d", items[0].ID), stBefore, nil, "")
	if out, err := rollback(id); err != nil {
		t.Errorf("FAIL L delete_bill rollback: %v", err)
	} else {
		items, _ = store.BillItems(pid)
		links, _ := store.BillQuotaLinks(items[0].ID)
		if len(items) != 1 || items[0].Title != "行甲" || len(links) != len(stBefore.Links) {
			t.Errorf("FAIL L row not restored: items=%d title=%q links=%d", len(items), items[0].Title, len(links))
		} else {
			t.Logf("pass L: %s", strings.ReplaceAll(out, "\n", " "))
		}
	}

	// M. 面板强删定额卡：回滚恢复定额并补挂
	q, _ := store.GetQuota("D-AUDIT")
	usage, _ := store.QuotaUsage("D-AUDIT")
	if len(usage) == 0 {
		t.Fatalf("expected usage")
	}
	store.DetachQuotaEverywhere("D-AUDIT")
	store.DeleteQuota("D-AUDIT")
	id, _ = r.panel.RecordWrite("panel", "delete_quota", "quota:D-AUDIT", costlib.QuotaState{Quota: q, Usage: usage}, nil, "面板删除定额")
	if out, err := rollback(id); err != nil {
		t.Errorf("FAIL M force delete quota rollback: %v", err)
	} else {
		items, _ = store.BillItems(pid)
		links, _ := store.BillQuotaLinks(items[0].ID)
		if _, gerr := store.GetQuota("D-AUDIT"); gerr != nil || len(links) != 1 || links[0].QuotaCode != "D-AUDIT" {
			t.Errorf("FAIL M quota/links not restored: err=%v links=%+v", gerr, links)
		} else {
			t.Logf("pass M: %s", strings.ReplaceAll(out, "\n", " "))
		}
	}

	// N. 有清单行的项目：回滚「建项目」卡被拒（不连带删清单）
	if _, err := rollback(r.lastID("cost_project_apply", "create_project")); err == nil || !strings.Contains(err.Error(), "已有") {
		t.Errorf("FAIL N create_project rollback should be refused with rows present: %v", err)
	} else {
		t.Logf("pass N")
	}

	// O. xlsx_apply：证据卡真的落账；回滚把文件还原
	xdir := t.TempDir()
	xpath := filepath.Join(xdir, "book.xlsx")
	f := excelize.NewFile()
	_ = f.SetCellValue("Sheet1", "B2", "old")
	if err := f.SaveAs(xpath); err != nil {
		t.Fatal(err)
	}
	f.Close()
	origHash := evidence.FileHash(xpath)
	xt := officetools.NewXlsxApplyTool(work, r.sess)
	xout, xerr := r.call(xt, fmt.Sprintf(`{"path":%q,"ops_json":"[{\"sheet\":\"Sheet1\",\"target\":\"B2\",\"type\":\"set_value\",\"value\":42}]"}`, filepath.ToSlash(xpath)))
	if xerr != nil {
		t.Fatalf("xlsx_apply: %v", xerr)
	}
	if !strings.Contains(xout, "已落账") {
		t.Errorf("FAIL O1 card not written: %s", xout)
	} else if evidence.FileHash(xpath) == origHash {
		t.Errorf("FAIL O1 file unchanged")
	} else {
		t.Logf("pass O1: %.200s", xout)
	}
	if out, err := rollback(r.lastID("xlsx_apply", "apply")); err != nil {
		t.Errorf("FAIL O2 xlsx rollback: %v", err)
	} else if evidence.FileHash(xpath) != origHash {
		t.Errorf("FAIL O2 file not restored")
	} else {
		t.Logf("pass O2: %s", strings.ReplaceAll(out, "\n", " "))
	}

	// Q. 会话 save_items 更新既有行：守卫放行，回滚还原字段
	items, _ = store.BillItems(pid)
	r.okA("Q update existing row", fmt.Sprintf(`{"action":"save_items","confirm":true,"project_id":%d,"items":[{"code":"A1","quantity":5}]}`, pid))
	items2, _ := store.BillItems(pid)
	if items2[0].Quantity != 5 {
		t.Fatalf("Q setup: quantity not updated: %v", items2[0].Quantity)
	}
	if out, err := rollback(r.lastID("cost_project_apply", "save_items")); err != nil {
		t.Errorf("FAIL Q rollback save_items (update): %v", err)
	} else {
		items3, _ := store.BillItems(pid)
		if items3[0].Quantity != items[0].Quantity {
			t.Errorf("FAIL Q quantity not restored: %v (want %v)", items3[0].Quantity, items[0].Quantity)
		} else {
			t.Logf("pass Q: %s", strings.ReplaceAll(out, "\n", " "))
		}
	}

	// P. 源库只读 DSN：真的只读；同文件守卫
	p := filepath.Join(t.TempDir(), "src.db")
	os.WriteFile(p, []byte{}, 0o644)
	ro, _ := sql.Open("sqlite", dbcopy.ReadOnlyDSN(p))
	if _, e := ro.Exec("CREATE TABLE t(x)"); e == nil {
		t.Errorf("FAIL P1 read-only DSN allowed a write")
	} else {
		t.Logf("pass P1: %v", e)
	}
	ro.Close()
	if !dbcopy.SameFile(p, p) || dbcopy.SameFile(p, p+".other") {
		t.Errorf("FAIL P2 SameFile")
	} else {
		t.Logf("pass P2")
	}

	if r.failNs > 0 {
		t.Fatalf("%d regression check(s) failed", r.failNs)
	}
}
