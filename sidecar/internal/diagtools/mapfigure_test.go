package diagtools

// mapfigure_test.go — map_figure 的纯单测：slippy 数学（与上游 mapMath.ts 同式
// 的互验）、中国范围判定、瓦片 URL 轮换、Photon 编码、合成冒烟（httptest 假瓦
// 片服务，不打真端点）。
import (
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"math"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gaea-sidecar/internal/wspath"
)

func TestMapProject(t *testing.T) {
	// 经纬→世界坐标的已知值：赤道本初子午线=(0.5,0.5)；北纬 85.05 上限≈y0
	p := mapProject(0, 0)
	if math.Abs(p.x-0.5) > 1e-9 || math.Abs(p.y-0.5) > 1e-9 {
		t.Fatalf("(0,0) 应投影到 (0.5,0.5)： %+v", p)
	}
	p = mapProject(mapMaxLat, 0)
	if math.Abs(p.y) > 1e-6 {
		t.Fatalf("纬度上限 y 应≈0： %v", p.y)
	}
	// 东经 180 → x=1
	if p = mapProject(0, 180); math.Abs(p.x-1) > 1e-9 {
		t.Fatalf("东经180 x 应=1：%v", p.x)
	}
}

func TestMapFitView(t *testing.T) {
	s := mapSize{width: 1400, height: 700}
	// 单点：中心=该点
	v := mapFitView([]mapPoint{mapProject(37.7, 112.5)}, s, 36, 15)
	if v.zoom > 15 {
		t.Fatalf("单点缩放不应超 maxZoom：%v", v.zoom)
	}
	// 两点相距越远 zoom 越小
	close := mapFitView([]mapPoint{mapProject(37.7, 112.5), mapProject(37.71, 112.51)}, s, 36, 15)
	far := mapFitView([]mapPoint{mapProject(37.7, 112.5), mapProject(30.0, 120.0)}, s, 36, 15)
	if far.zoom >= close.zoom {
		t.Fatalf("远距离 zoom 应更小：far=%v close=%v", far.zoom, close.zoom)
	}
}

func TestInsideChina(t *testing.T) {
	// 太原一带（z10 的某瓦片中心）应在中国内；伦敦 (-0.1,51.5) 域外。
	// 直接以经纬算瓦片再判。
	tileOf := func(lat, lng float64) (int, int, int) {
		z := 10
		p := mapProject(lat, lng)
		x := int(math.Floor(p.x * float64(int(1)<<z)))
		y := int(math.Floor(p.y * float64(int(1)<<z)))
		return z, x, y
	}
	z, x, y := tileOf(37.7, 112.5)
	if !insideChina(z, x, y) {
		t.Fatalf("太原瓦片应判在中国内")
	}
	z, x, y = tileOf(51.5, -0.1)
	if insideChina(z, x, y) {
		t.Fatalf("伦敦瓦片应判在域外")
	}
}

func TestAmapTileURLRotation(t *testing.T) {
	// CDN 按 (x+y)%4+1 轮换：同 (x+y) 同主机，不同错开
	u1 := amapTileURL(12, 3300, 1500)
	u2 := amapTileURL(12, 3301, 1500)
	u3 := amapTileURL(12, 3302, 1502)
	if !strings.Contains(u1, "webrd0"+fmt.Sprint((3300+1500)%4+1)) {
		t.Fatalf("轮换不对: %s", u1)
	}
	if strings.Split(u1, "/")[2] == strings.Split(u2, "/")[2] {
		t.Fatalf("相邻 x 的 CDN 应轮换: %s vs %s", u1, u2)
	}
	if strings.Split(u1, "/")[2] != strings.Split(u3, "/")[2] {
		t.Fatalf("(x+y) 相同应同主机: %s vs %s", u1, u3)
	}
}

func TestPhotonEscape(t *testing.T) {
	if got := photonEscape("太原市 小店区"); got != "%E5%A4%AA%E5%8E%9F%E5%B8%82+%E5%B0%8F%E5%BA%97%E5%8C%BA" {
		t.Fatalf("中文编码不对: %s", got)
	}
}

func TestMapFigureComposeSmoke(t *testing.T) {
	// 假瓦片服务（48px 纯色 png），全程不触真端点：改写包级 HTTP 客户端与
	// 瓦片 URL 的走私路径不可取——这里直接走 Execute 前把 mapHTTP 指向桩。
	var hits int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits++
		// 48x48 蓝块
		img := image.NewRGBA(image.Rect(0, 0, 48, 48))
		for yy := 0; yy < 48; yy++ {
			for xx := 0; xx < 48; xx++ {
				img.SetRGBA(xx, yy, color.RGBA{120, 160, 220, 255})
			}
		}
		_ = png.Encode(w, img)
	}))
	defer srv.Close()
	prevClient, prevAmap, prevOSM := mapHTTP, amapTileURL, osmTileURL
	t.Cleanup(func() { mapHTTP, amapTileURL, osmTileURL = prevClient, prevAmap, prevOSM })
	mapHTTP = srv.Client()
	amapTileURL = func(z, x, y int) string { return srv.URL + "/amap" }
	osmTileURL = func(z, x, y int) string { return srv.URL + "/osm" }

	root := t.TempDir()
	tool := NewMapFigure(root)
	// 相对 output / 缺省名要有锚（2026-12-26 审计：新文件落点口径与 chart_gen 同款，
	// 推不出会话工作区即拒、不再静默落启动根）——显式 workspace 指到临时根
	out, err := tool.Execute(nil, json.RawMessage(`{
		"title":"冒烟","route":true,"workspace":`+string(mustJSON(t, root))+`,
		"places":[{"name":"甲","lat":37.75,"lng":112.56},{"name":"乙","lat":37.78,"lng":112.60}]
	}`))
	if err != nil {
		t.Fatalf("compose: %v", err)
	}
	if !strings.Contains(out, "区位图已生成") || !strings.Contains(out, "route=true") {
		t.Fatalf("回执不对: %s", out)
	}
	// 输出文件存在且可解码
	p := filepath.Join(root, "map_figure.png")
	raw, rerr := os.ReadFile(p)
	if rerr != nil {
		t.Fatalf("输出没落盘: %v", rerr)
	}
	if _, _, err := image.Decode(strings.NewReader(string(raw))); err != nil {
		t.Fatalf("PNG 不可解码: %v", err)
	}
	if hits == 0 {
		t.Fatal("没向瓦片服务发请求（桩没生效）")
	}
	// 空点位
	if _, err := tool.Execute(nil, json.RawMessage(`{"places":[]}`)); err == nil {
		t.Fatal("空点位应报错")
	}
	// 经纬越界
	if _, err := tool.Execute(nil, json.RawMessage(`{"places":[{"name":"x","lat":999,"lng":0}]}`)); err == nil {
		t.Fatal("越界经纬应报错")
	}
	// 缺省相对 output 没有锚 → 拒（2026-12-26 审计：不再静默落启动根）
	if _, err := tool.Execute(nil, json.RawMessage(`{"places":[{"name":"x","lat":37.75,"lng":112.56}]}`)); !errors.Is(err, wspath.ErrNoWorkspace) {
		t.Fatalf("缺省 map_figure.png 无锚应拒: %v", err)
	}
}
