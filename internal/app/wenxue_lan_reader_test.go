package app

// wenxue_lan_reader_test.go — LAN 手机阅读（wenxue_lan_reader.go）回归：
// 生命周期/令牌门禁/清单与章节页渲染/定稿空拒。走 :0 随机端口缝
//（wenxueLanReaderStart(addr)），不碰真实 18130。

import (
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"
)

func TestWenxueLanReaderLifecycleAndPages(t *testing.T) {
	root := wenxueToolsTestRoot(t)
	writeBookFile(t, root, "定稿/001-开局.md", "# 开局\n\n薛昶握紧了刀。\n")
	writeBookFile(t, root, "定稿/002-落潮.md", "# 落潮\n\n翌日清晨，潮声先至。\n")

	status, err := wenxueLanReaderStart("127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = wenxueLanReaderStop() }()
	if status["running"] != true {
		t.Fatalf("start 后必须 running，got %v", status)
	}
	token, _ := status["token"].(string)
	port, _ := status["port"].(string)
	if token == "" || port == "" {
		t.Fatalf("status 必须带 token/port，got %v", status)
	}
	base := fmt.Sprintf("http://127.0.0.1:%s/r/%s", port, token)

	// 清单页：书名（工作目录名）与两章链接。
	resp, err := http.Get(base + "/")
	if err != nil {
		t.Fatal(err)
	}
	page, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if resp.StatusCode != 200 {
		t.Fatalf("清单页应 200，got %d", resp.StatusCode)
	}
	index := string(page)
	if !strings.Contains(index, "开局") || !strings.Contains(index, "落潮") {
		t.Fatalf("清单页应含两章，got %s", index)
	}
	if !strings.Contains(index, `c/1`) || !strings.Contains(index, `c/2`) {
		t.Fatalf("清单页应含章节链接，got %s", index)
	}

	// 章节页：正文转义渲染 + 上一/下一章导航。
	resp2, err := http.Get(base + "/c/1")
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(resp2.Body)
	_ = resp2.Body.Close()
	chapter := string(body)
	if resp2.StatusCode != 200 || !strings.Contains(chapter, "薛昶握紧了刀。") {
		t.Fatalf("章节页应含正文，got %d %s", resp2.StatusCode, chapter)
	}
	if !strings.Contains(chapter, `href="../c/2"`) || !strings.Contains(chapter, `href="../"`) {
		t.Fatalf("章节页应带下一章/目录导航，got %s", chapter)
	}

	// 错令牌恒 404（不回正确性提示）。
	bad, err := http.Get(fmt.Sprintf("http://127.0.0.1:%s/r/wrongtoken/", port))
	if err != nil {
		t.Fatal(err)
	}
	_ = bad.Body.Close()
	if bad.StatusCode != 404 {
		t.Fatalf("错令牌应 404，got %d", bad.StatusCode)
	}
	// 非法章号 404。
	miss, err := http.Get(base + "/c/999")
	if err != nil {
		t.Fatal(err)
	}
	_ = miss.Body.Close()
	if miss.StatusCode != 404 {
		t.Fatalf("未知章号应 404，got %d", miss.StatusCode)
	}

	// 重复 Start 报错（防覆盖分享态）。
	if _, err := wenxueLanReaderStart("127.0.0.1:0"); err == nil || !strings.Contains(err.Error(), "已在分享") {
		t.Fatalf("重复 Start 应报已在分享，got %v", err)
	}

	// Stop 后 running=false，再 Stop 幂等。
	if err := wenxueLanReaderStop(); err != nil {
		t.Fatal(err)
	}
	st := wenxueLanReaderStatus()
	if st["running"] != false {
		t.Fatalf("stop 后必须 running=false，got %v", st)
	}
	if err := wenxueLanReaderStop(); err != nil {
		t.Fatalf("重复 Stop 必须幂等: %v", err)
	}
}

// 定稿为空如实拒绝（分享一个空目录没有意义）。
func TestWenxueLanReaderEmptyFinalRejected(t *testing.T) {
	_ = wenxueToolsTestRoot(t)
	if _, err := wenxueLanReaderStart("127.0.0.1:0"); err == nil || !strings.Contains(err.Error(), "定稿目录为空") {
		t.Fatalf("定稿为空应拒，got %v", err)
	}
}
