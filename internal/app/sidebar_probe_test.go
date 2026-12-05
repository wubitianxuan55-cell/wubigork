package app

import (
	"testing"

	"github.com/gaea/gaea/internal/gaea/sidebarhost"
)

// 真壳自检把信任闸快照翻成断言。同一条性质要在两种传输下都成立：
//   - 会透传 Fetch Metadata 的传输：沙箱请求到宿主是 Sec-Fetch-Site: cross-site；
//   - 生产壳（Wails 资源服务，2026-12-05 真壳实测）：Sec-Fetch-* 到不了宿主，沙箱
//     请求的长相是 Origin: null 且无 Referer，壳页面自己的请求带同源 Referer。
//
// 每个阶段尾部几条请求的次序是约定（见 frontend/src/gaea/betterSidebar/hostProbe.ts），
// 这里按同样的次序造快照：形状对不上就得红。
func TestSidebarProbeSignalChecks(t *testing.T) {
	signal := func(method, path, site, origin, referer string) *sidebarhost.RequestSignal {
		return &sidebarhost.RequestSignal{Method: method, Path: path, SecFetchSite: site, Origin: origin, Referer: referer}
	}
	const (
		file    = "/sidebar/file?sessionId=__sidebar_probe__&path=x"
		api     = "/sidebar/api/session.cwd"
		token   = "/sidebar/html/__sidebar_probe__.AbCdEf0123456789/C%3A/tmp/page.html"
		bare    = "/sidebar/html/__sidebar_probe__/C%3A/tmp/page.html"
		same    = "same-origin"
		cross   = "cross-site"
		origin  = "http://wails.localhost"
		pageRef = origin + "/"
	)
	cases := []struct {
		name  string
		stage string
		after sidebarhost.Diagnostics
		want  []bool
	}{
		// fence 段三条：沙箱 POST 被拒 / 最后一条放行不是沙箱请求 / 无信号请求只在宿主
		// 看得到 Sec-Fetch-Site 时放行。段内请求序：Range GET、不带 Referer 的 GET、沙箱 POST。
		{
			name:  "fence 透传传输全对：不带 Referer 的同源 GET 凭 Sec-Fetch-Site 放行，沙箱 POST 被拒",
			stage: "fence",
			after: sidebarhost.Diagnostics{Allowed: 3, Refused: 1, LastAllowed: signal("GET", file, same, "", ""), LastRefused: signal("POST", api, cross, "null", "")},
			want:  []bool{true, true, true},
		},
		{
			name:  "fence 生产壳全对：不带 Referer 的同源 GET 失败关闭，沙箱 POST 被拒",
			stage: "fence",
			after: sidebarhost.Diagnostics{Allowed: 2, Refused: 2, LastAllowed: signal("GET", file, "", "", pageRef), LastRefused: signal("POST", api, "", "null", "")},
			want:  []bool{true, true, true},
		},
		{
			name:  "fence 生产壳：不带任何信号的 GET 被放行而宿主没看到 Sec-Fetch-Site（闸漏）",
			stage: "fence",
			after: sidebarhost.Diagnostics{Allowed: 3, Refused: 1, LastAllowed: signal("GET", file, "", "", ""), LastRefused: signal("POST", api, "", "null", "")},
			want:  []bool{true, true, false},
		},
		{
			name:  "fence 生产壳：不带 Referer 的同源 GET 是靠 Referer 放行的（探针没发出不带 Referer 的请求）",
			stage: "fence",
			after: sidebarhost.Diagnostics{Allowed: 3, Refused: 1, LastAllowed: signal("GET", file, "", "", pageRef), LastRefused: signal("POST", api, "", "null", "")},
			want:  []bool{true, true, false},
		},
		{
			name:  "fence 生产壳：沙箱 POST 没被拒（成了最后一条放行）",
			stage: "fence",
			after: sidebarhost.Diagnostics{Allowed: 3, Refused: 1, LastAllowed: signal("POST", api, "", "null", ""), LastRefused: signal("GET", file, "", "", "")},
			want:  []bool{false, false, false},
		},
		{
			name:  "fence 透传传输：沙箱 POST 没被拒（一条拒绝都没有）",
			stage: "fence",
			after: sidebarhost.Diagnostics{Allowed: 4, Refused: 0, LastAllowed: signal("POST", api, cross, "null", ""), LastRefused: nil},
			want:  []bool{false, false, false},
		},
		// html 段两条：带令牌的沙箱请求放行 / 不带令牌的沙箱请求被拒。
		// 段内请求序：同源首载、沙箱取带令牌的页面、带令牌的相对脚本、不带令牌的地址。
		{
			name:  "html 生产壳全对：带令牌的沙箱请求放行，不带令牌的被拒",
			stage: "html",
			after: sidebarhost.Diagnostics{Allowed: 6, Refused: 2, LastAllowed: signal("GET", token, "", "null", ""), LastRefused: signal("GET", bare, "", "null", "")},
			want:  []bool{true, true},
		},
		{
			name:  "html 透传传输全对：带令牌的沙箱请求放行，不带令牌的被拒",
			stage: "html",
			after: sidebarhost.Diagnostics{Allowed: 6, Refused: 2, LastAllowed: signal("GET", token, cross, "", ""), LastRefused: signal("GET", bare, cross, "", "")},
			want:  []bool{true, true},
		},
		{
			name:  "html：最后一条放行是壳页面自己的同源请求（沙箱带令牌的请求没放行）",
			stage: "html",
			after: sidebarhost.Diagnostics{Allowed: 6, Refused: 4, LastAllowed: signal("GET", token, same, origin, pageRef), LastRefused: signal("GET", token, cross, "", "")},
			want:  []bool{false, false},
		},
		{
			name:  "html：最后一条放行是不带令牌的地址（令牌没起作用或闸没拒）",
			stage: "html",
			after: sidebarhost.Diagnostics{Allowed: 6, Refused: 1, LastAllowed: signal("GET", bare, "", "null", ""), LastRefused: signal("GET", token, "", "null", "")},
			want:  []bool{false, false},
		},
		{
			name:  "html：一条拒绝都没有",
			stage: "html",
			after: sidebarhost.Diagnostics{Allowed: 6, LastAllowed: signal("GET", token, cross, "null", "")},
			want:  []bool{true, false},
		},
	}
	for _, tc := range cases {
		got := sidebarProbeSignalChecks(tc.stage, sidebarhost.Diagnostics{}, tc.after)
		if len(got) != len(tc.want) {
			t.Fatalf("%s：断言数 = %d，要 %d", tc.name, len(got), len(tc.want))
		}
		for i, check := range got {
			if check.OK != tc.want[i] {
				t.Errorf("%s：第 %d 条 %q = %v（要 %v）；%s", tc.name, i, check.Name, check.OK, tc.want[i], check.Detail)
			}
		}
	}
	for _, stage := range []string{"api", "assets", "ws", "done"} {
		if got := sidebarProbeSignalChecks(stage, sidebarhost.Diagnostics{}, sidebarhost.Diagnostics{}); got != nil {
			t.Errorf("阶段 %s 不该产断言，得 %v", stage, got)
		}
	}
}
