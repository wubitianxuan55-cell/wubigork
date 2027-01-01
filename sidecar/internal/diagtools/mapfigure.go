package diagtools

// mapfigure.go — map_figure（地图底图/区位图生成器）的旁车工具（纯 Go 合成，
// 无 python 依赖）。
//
// **蒸馏来源**：liuxing7954/dsh-plugin-genui（Apache-2.0；上游
// anh-chu/paseo-plugin-genui，用户 2026-12-14 指路「解决方案模式国内地图底图
// 绘制平面图的难题，蒸馏吸收进方案插件」）。吸收的是整套底图机制：
//   - 高德标准中文瓦片直连（免 key）：`webrd0{1-4}.is.autonavi.com/appmaptile
//     ?lang=zh_cn&size=1&scale=1&style=8`，CDN 按 (x+y)%4 轮换；中国大陆范围
//     判定（73~135.5E / 17.5~54.5N）内走高德、域外 OSM 兜底；空白瓦片
//     （<512 字节的空白 png）视为未命中切下家；
//   - Web Mercator slippy 数学（瓦片坐标系 project/fitView/visibleTiles，
//     与上游 shared/logic/mapMath.ts 同式）；
//   - Photon（OSM）地理编码（1.1s 限速 + 邻近偏置；地名→经纬，fair use）。
// 上游的浏览器交互面（拖拽/滚轮缩放）不迁——旁车出的是定稿图片（区位图落
// 工作区，进方案库/文档）；V5 增强：route=true 画顺序连线（交通区位线）。
//
// 中文标注：freetype + 系统字体（simhei.ttf → msyh.ttc 兜底），字体缺席降级
// 为「无文字标注」（序号圆点仍画，地名走回执清单，如实说明）。

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	_ "image/jpeg"
	"image/png"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/golang/freetype"
	"github.com/golang/freetype/truetype"
	xdraw "golang.org/x/image/draw"

	"gaea-sidecar/internal/wspath"
)

// ── Web Mercator slippy 数学（上游 mapMath.ts 同式）──────────────────────

const (
	mapTileSize  = 256
	mapMinZoom   = 1
	mapMaxZoom   = 18 // OSM 供到 z19，z18 已是街道级且瓦片量可控
	mapMaxLat    = 85.05112878
	tileTTL      = 7 * 24 * time.Hour
	tileTimeout  = 6 * time.Second
	tileFetchMax = 4
	geoSpacing   = 1100 * time.Millisecond
)

type mapPoint struct{ x, y float64 }

type mapView struct {
	x, y, zoom float64
}

type mapSize struct {
	width, height int
}

type mapTile struct {
	z, x, y   int
	left, top int
	size      float64
}

func mapWorldSize(zoom float64) float64 { return mapTileSize * math.Pow(2, zoom) }

func mapProject(lat, lng float64) mapPoint {
	sin := math.Sin(clampFloat(lat, -mapMaxLat, mapMaxLat) * math.Pi / 180)
	return mapPoint{
		x: (lng + 180) / 360,
		y: 0.5 - math.Log((1+sin)/(1-sin))/(4*math.Pi),
	}
}

func mapClampView(v mapView, s mapSize) mapView {
	zoom := clampFloat(v.zoom, mapMinZoom, mapMaxZoom)
	half := float64(s.height) / 2 / mapWorldSize(zoom)
	y := v.y
	if half >= 0.5 {
		y = 0.5
	} else {
		y = clampFloat(v.y, half, 1-half)
	}
	return mapView{x: v.x - math.Floor(v.x), y: y, zoom: zoom}
}

func mapFitView(pts []mapPoint, s mapSize, padding int, maxZoom float64) mapView {
	if len(pts) == 0 {
		return mapClampView(mapView{x: 0.5, y: 0.5, zoom: mapMinZoom}, s)
	}
	minX, maxX := pts[0].x, pts[0].x
	minY, maxY := pts[0].y, pts[0].y
	for _, p := range pts[1:] {
		minX = math.Min(minX, p.x)
		maxX = math.Max(maxX, p.x)
		minY = math.Min(minY, p.y)
		maxY = math.Max(maxY, p.y)
	}
	width := math.Max(1, float64(s.width-2*padding))
	height := math.Max(1, float64(s.height-2*padding))
	zoomFor := func(span float64, pixels float64) float64 {
		if span == 0 {
			return maxZoom
		}
		return math.Log2(pixels / (span * mapTileSize))
	}
	zoom := math.Min(maxZoom, math.Min(zoomFor(maxX-minX, width), zoomFor(maxY-minY, height)))
	return mapClampView(mapView{x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom: zoom}, s)
}

func mapToScreen(p mapPoint, v mapView, s mapSize) (int, int) {
	scale := mapWorldSize(v.zoom)
	dx := p.x - v.x
	left := int((dx-math.Round(dx))*scale + float64(s.width)/2)
	top := int((p.y-v.y)*scale + float64(s.height)/2)
	return left, top
}

func mapVisibleTiles(v mapView, s mapSize) []mapTile {
	z := int(math.Round(math.Min(math.Max(v.zoom, 0), mapMaxZoom)))
	count := 1 << z
	scale := mapWorldSize(v.zoom)
	tileSize := scale / float64(count)
	left := v.x - float64(s.width)/2/scale
	right := v.x + float64(s.width)/2/scale
	top := v.y - float64(s.height)/2/scale
	bottom := v.y + float64(s.height)/2/scale
	var tiles []mapTile
	for ty := int(math.Max(0, math.Floor(top*float64(count)))); ty <= int(math.Min(float64(count-1), math.Floor(bottom*float64(count)))); ty++ {
		for tx := int(math.Floor(left * float64(count))); tx <= int(math.Floor(right*float64(count))); tx++ {
			tiles = append(tiles, mapTile{
				z:    z,
				x:    ((tx % count) + count) % count,
				y:    ty,
				left: int((float64(tx)/float64(count)-v.x)*scale + float64(s.width)/2),
				top:  int((float64(ty)/float64(count)-v.y)*scale + float64(s.height)/2),
				size: tileSize,
			})
		}
	}
	return tiles
}

func clampFloat(v, lo, hi float64) float64 { return math.Min(hi, math.Max(lo, v)) }

// ── 瓦片来源（上游 TILE_SOURCES 同源同式）──────────────────────────────

const mapChinaWest, mapChinaEast, mapChinaSouth, mapChinaNorth = 73.0, 135.5, 17.5, 54.5

// insideChina 瓦片中心是否在中国大陆范围（高德域外以 ~180 字节空白 png 应答，
// 视为未命中）。
func insideChina(z, x, y int) bool {
	span := float64(int(1) << z)
	lng := ((float64(x)+0.5)/span)*360 - 180
	lat := math.Atan(math.Sinh(math.Pi*(1-(2*(float64(y)+0.5))/span))) * 180 / math.Pi
	return lng >= mapChinaWest && lng <= mapChinaEast && lat >= mapChinaSouth && lat <= mapChinaNorth
}

// 瓦片 URL（var=测试打桩缝；CDN 轮换 (x+y)%4+1）。
var amapTileURL = func(z, x, y int) string {
	return fmt.Sprintf("https://webrd0%d.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x=%d&y=%d&z=%d",
		(x+y)%4+1, x, y, z)
}

var osmTileURL = func(z, x, y int) string {
	return fmt.Sprintf("https://tile.openstreetmap.org/%d/%d/%d.png", z, x, y)
}

var mapHTTP = &http.Client{Timeout: tileTimeout}

// fetchTile 取单张瓦片：中国范围内走高德（直连）、域外 OSM 兜底；空白瓦片
// 视为未命中切下家（上游同式）。7 天磁盘缓存（.gaea/work/map-tiles/）。
func fetchTile(cacheDir string, z, x, y int) (image.Image, error) {
	cache := filepath.Join(cacheDir, fmt.Sprintf("%d/%d/%d.png", z, x, y))
	if fi, err := os.Stat(cache); err == nil && time.Since(fi.ModTime()) < tileTTL {
		if raw, rerr := os.ReadFile(cache); rerr == nil {
			if img, _, derr := decodeImage(raw); derr == nil {
				return img, nil
			}
		}
	}
	var lastErr error
	sources := []struct {
		applies func(z, x, y int) bool
		url     func(z, x, y int) string
	}{
		{func(z, x, y int) bool { return insideChina(z, x, y) }, amapTileURL},
		{nil, osmTileURL},
	}
	for i, src := range sources {
		if src.applies != nil && !src.applies(z, x, y) {
			continue
		}
		req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, src.url(z, x, y), nil)
		if err != nil {
			lastErr = err
			continue
		}
		req.Header.Set("Accept", "image/png,image/jpeg,image/webp")
		req.Header.Set("User-Agent", "gaea-sidecar map_figure (proposal figure generator)")
		resp, err := mapHTTP.Do(req)
		if err != nil {
			lastErr = err
			continue
		}
		raw := make([]byte, 0, 64<<10)
		buf := make([]byte, 32*1024)
		for {
			n, rerr := resp.Body.Read(buf)
			raw = append(raw, buf[:n]...)
			if rerr != nil {
				break
			}
			if len(raw) > 2<<20 {
				break
			}
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			lastErr = fmt.Errorf("HTTP %d", resp.StatusCode)
			continue
		}
		img, _, err := decodeImage(raw)
		if err != nil {
			lastErr = err
			continue
		}
		// 空白瓦片=未命中（高德域外以空白应答）：切下家（上游 BLANK_TILE_BYTES 同式）。
		if i < len(sources)-1 && len(raw) < 512 {
			lastErr = fmt.Errorf("空白瓦片")
			continue
		}
		if cf := filepath.Dir(cache); mkAll(cf) == nil {
			_ = os.WriteFile(cache, raw, 0o644)
		}
		return img, nil
	}
	if lastErr == nil {
		lastErr = fmt.Errorf("没有瓦片服务应答")
	}
	return nil, lastErr
}

// fetchTiles 并发取可见瓦片（并发 4，上游 tiles limiter 同量级），返回
// 失败清单（如实回执；合成照常，缺瓦片处露底色）。
func fetchTiles(cacheDir string, tiles []mapTile) (map[string]image.Image, []string) {
	var mu sync.Mutex
	out := map[string]image.Image{}
	var failures []string
	sem := make(chan struct{}, tileFetchMax)
	var wg sync.WaitGroup
	for _, t := range tiles {
		wg.Add(1)
		go func(t mapTile) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			img, err := fetchTile(cacheDir, t.z, t.x, t.y)
			mu.Lock()
			defer mu.Unlock()
			if err != nil {
				failures = append(failures, fmt.Sprintf("%d/%d/%d: %v", t.z, t.x, t.y, err))
				return
			}
			out[fmt.Sprintf("%d/%d/%d", t.z, t.x, t.y)] = img
		}(t)
	}
	wg.Wait()
	return out, failures
}

// ── 地理编码（Photon，上游 geocode.ts 同源；1.1s 限速 + 邻近偏置）──────

type mapLocated struct {
	lat, lng float64
}

// lastGeocodeMu 护 lastGeocodeAt（2026-12-19 审计）：包级变量被并发工具调用
// 无同步读写（数据竞态），限速判定+落账整段进锁，顺带保证限速间隔不被并发
// 绕过。
var (
	lastGeocodeMu sync.Mutex
	lastGeocodeAt time.Time
)

func photonGeocode(name string, near *mapLocated) (mapLocated, error) {
	url := fmt.Sprintf("https://photon.komoot.io/api/?q=%s&limit=1", photonEscape(name))
	if near != nil {
		url += fmt.Sprintf("&lat=%.3f&lon=%.3f&zoom=8&location_bias_scale=0.3", near.lat, near.lng)
	}
	// fair use：相邻请求至少隔 1.1s（上游 GEOCODE_SPACING_MS 同式）。
	lastGeocodeMu.Lock()
	if gap := geoSpacing - time.Since(lastGeocodeAt); gap > 0 {
		time.Sleep(gap)
	}
	lastGeocodeAt = time.Now()
	lastGeocodeMu.Unlock()
	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, url, nil)
	if err != nil {
		return mapLocated{}, err
	}
	req.Header.Set("User-Agent", "gaea-sidecar map_figure")
	resp, err := mapHTTP.Do(req)
	if err != nil {
		return mapLocated{}, fmt.Errorf("地理编码服务不可用: %w", err)
	}
	defer resp.Body.Close()
	var parsed struct {
		Features []struct {
			Geometry struct {
				Coordinates []float64 `json:"coordinates"`
			} `json:"geometry"`
		} `json:"features"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return mapLocated{}, err
	}
	if len(parsed.Features) == 0 || len(parsed.Features[0].Geometry.Coordinates) < 2 {
		return mapLocated{}, fmt.Errorf("地名「%s」没能定位（换更具体的写法，或直接给 lat/lng）", name)
	}
	c := parsed.Features[0].Geometry.Coordinates
	return mapLocated{lat: c[1], lng: c[0]}, nil
}

func photonEscape(s string) string {
	var b strings.Builder
	for _, r := range s {
		switch {
		case r == ' ':
			b.WriteByte('+')
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9',
			strings.ContainsRune("-._~", r):
			b.WriteRune(r)
		default:
			for _, bb := range []byte(string(r)) {
				fmt.Fprintf(&b, "%%%02X", bb)
			}
		}
	}
	return b.String()
}

// ── 中文标注（freetype + 系统字体）───────────────────────────────────────

var (
	mapFontMu     sync.Mutex
	mapFontCached *truetype.Font
)

// loadCNFont 载入中文字体（纯 .ttf——这版 freetype 不解析 .ttc 集合）：
// simhei.ttf 优先（Windows 全机标配），msyh.ttf 兜底；全缺返回 nil
// （降级无文字标注，如实说明）。
func loadCNFont() *truetype.Font {
	mapFontMu.Lock()
	defer mapFontMu.Unlock()
	if mapFontCached != nil {
		return mapFontCached
	}
	for _, name := range []string{"simhei.ttf", "msyh.ttf"} {
		raw, err := os.ReadFile(filepath.Join(os.Getenv("WINDIR"), "Fonts", name))
		if err != nil {
			continue
		}
		if f, err := truetype.Parse(raw); err == nil {
			mapFontCached = f
			return mapFontCached
		}
	}
	return nil
}

// drawText 在画布上画文字（白描边四向偏移一遍再画主色——简易 halo，保证
// 底图上可读）。freetype 以 baseline 定位，y 即文字基线。
func drawText(canvas *image.RGBA, f *truetype.Font, size float64, x, y int, s string, fg color.RGBA) {
	if f == nil || s == "" {
		return
	}
	ctx := freetype.NewContext()
	ctx.SetFont(f)
	ctx.SetFontSize(size)
	ctx.SetClip(canvas.Bounds())
	ctx.SetDst(canvas)
	for _, off := range [][2]int{{-1, 0}, {1, 0}, {0, -1}, {0, 1}} {
		ctx.SetSrc(image.NewUniform(color.RGBA{255, 255, 255, 220}))
		_, _ = ctx.DrawString(s, freetype.Pt(x+off[0], y+off[1]))
	}
	ctx.SetSrc(image.NewUniform(fg))
	_, _ = ctx.DrawString(s, freetype.Pt(x, y))
}

// ── 工具壳 ────────────────────────────────────────────────────────────────

type mapPlace struct {
	Name string   `json:"name"`
	Lat  *float64 `json:"lat,omitempty"`
	Lng  *float64 `json:"lng,omitempty"`
	Note string   `json:"note,omitempty"`
}

type mapFigureTool struct{ workRoot string }

// NewMapFigure 构造 map_figure 工具。
func NewMapFigure(workRoot string) mapFigureTool { return mapFigureTool{workRoot: workRoot} }

func (t mapFigureTool) Name() string { return "map_figure" }

func (t mapFigureTool) Description() string {
	return "生成地图底图类图件（区位图/交通区位/多点位分布，PNG）：高德中文标准底图直连（免 key，域外 OSM 兜底）合成定稿图。places 给点{名字, lat?, lng?, note?}——经纬缺省自动按地名定位（OSM 地理编码；定位失败如实回报），route=true 按顺序画交通连线；图内序号标记与回执清单一一对应；自动适配缩放给标注留足安全边距，回执逐点带图内坐标、标注可能被裁切时醒目预警。用途：投标方案的区位图、多点分布示意图、运输/服务路线示意。注意：这是地理底图上的示意图（标点+连线+序号），不是带红线坐标的规划总平面——场地布置图请用 site_plan（项目实际底图）。输出 PNG 落工作区（output 相对/绝对路径）。"
}

func (t mapFigureTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"required":["places"],
"properties":{
  "places":{"type":"array","items":{"type":"object","properties":{
    "name":{"type":"string","description":"地点名（图内标注与回执清单用；也是缺省定位输入）"},
    "lat":{"type":"number","description":"纬度（给了 lat/lng 就不再按地名定位）"},
    "lng":{"type":"number","description":"经度"},
    "note":{"type":"string","description":"补充说明（回执清单展示，不进图）"}
  }},"description":"点位清单（至少 1 个；顺序=序号，route=true 时也是连线顺序）"},
  "route":{"type":"boolean","description":"true=按点位顺序画交通连线（运输/服务路线示意）"},
  "title":{"type":"string","description":"图名（画在图顶部）"},
  "output":{"type":"string","description":"输出图片路径（.png，建议绝对路径）。相对路径按会话工作区解析（锚=workspace），推不出即拒绝——不再静默落旁车启动根（2026-12-26 审计，与 chart_gen / diagram_gen / site_plan 同口径）；缺省 map_figure.png 同口径","default":"map_figure.png"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——output 写相对路径时用它作锚"},
  "width":{"type":"integer","description":"图宽像素（缺省 1400，300~4000）"},
  "height":{"type":"integer","description":"图高像素（缺省 700，300~3000）"},
  "zoom":{"type":"integer","description":"固定缩放级别（3~17；缺省按点位自动适配，上限 15）"},
  "prompt_note":{"type":"string","description":"占位（不用传）"}
}
}`)
}

// ── 出图参数的缺省与越界回落 ──────────────────────────────────────────────

// 画布与缩放参数的缺省与合法域（schema 同口径）。越界不钳到边界，而是该参数
// 整体回落缺省：width/height→1400/700，zoom→按点位自适应、上限 15。
const (
	mapDefaultWidth   = 1400
	mapDefaultHeight  = 700
	mapMinWidthPx     = 300
	mapMaxWidthPx     = 4000
	mapMinHeightPx    = 300
	mapMaxHeightPx    = 3000
	mapZoomParamMin   = 3
	mapZoomParamMax   = 17
	mapDefaultMaxZoom = 15.0
)

// mapViewParams 出图画布与自适应缩放上限的生效值 + 越界提示（空串=没越界）。
type mapViewParams struct {
	width, height int
	maxZoom       float64
	clampNote     string
}

// mapResolveViewParams width/height/zoom 的缺省与越界回落（生效值与提示一处算，
// 回执直接用同一份结论）。given* 区分「没给→走缺省、不提示」与「给了越界值→
// 回落缺省、回执提示」（int 零值区分不了，指针重读）。zoom 的参数语义是自适应
// 上限（mapFitView 的 maxZoom），越界回落=按点位自适应、上限 15——实际级别随
// 点位跨度，由回执第一行的「自适应 z%.1f」如实给出，这里不代答。
func mapResolveViewParams(givenW, givenH, givenZ bool, width, height, zoom int) mapViewParams {
	out := mapViewParams{width: mapDefaultWidth, height: mapDefaultHeight, maxZoom: mapDefaultMaxZoom}
	var parts []string
	if width >= mapMinWidthPx && width <= mapMaxWidthPx {
		out.width = width
	} else if givenW {
		parts = append(parts, fmt.Sprintf("width %d→%d", width, mapDefaultWidth))
	}
	if height >= mapMinHeightPx && height <= mapMaxHeightPx {
		out.height = height
	} else if givenH {
		parts = append(parts, fmt.Sprintf("height %d→%d", height, mapDefaultHeight))
	}
	if zoom >= mapZoomParamMin && zoom <= mapZoomParamMax {
		out.maxZoom = float64(zoom)
	} else if givenZ {
		parts = append(parts, fmt.Sprintf("zoom %d→按点位自适应（上限 %.0f）", zoom, mapDefaultMaxZoom))
	}
	if len(parts) > 0 {
		out.clampNote = "参数越界，已回落缺省出图：" + strings.Join(parts, "，")
	}
	return out
}

func (t mapFigureTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Places []mapPlace `json:"places"`
		Route  bool       `json:"route"`
		Title  string     `json:"title"`
		Output string     `json:"output,omitempty"`
		Width  int        `json:"width,omitempty"`
		Height int        `json:"height,omitempty"`
		Zoom   int        `json:"zoom,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("map_figure 参数解析失败: %w", err)
	}
	// 给定标记：区分「没给→走缺省、不提示」与「给了越界值→回落缺省、要提示」
	//（int 零值区分不了；显式 null 同缺席）。
	var given struct {
		Width  *int `json:"width"`
		Height *int `json:"height"`
		Zoom   *int `json:"zoom"`
	}
	_ = json.Unmarshal(args, &given)
	if len(p.Places) == 0 {
		return "", fmt.Errorf("places 为空：至少一个点位")
	}
	// 定位：给了经纬直接用；缺省走 Photon（邻近偏置=上一个已定位点）。
	var near *mapLocated
	type placed struct {
		name    string
		latlng  mapLocated
		note    string
		geocded bool
	}
	pts := make([]placed, 0, len(p.Places))
	var geoFails []string
	for _, pl := range p.Places {
		name := strings.TrimSpace(pl.Name)
		if name == "" {
			return "", fmt.Errorf("places 里有缺 name 的点位")
		}
		if pl.Lat != nil && pl.Lng != nil {
			ll := mapLocated{lat: *pl.Lat, lng: *pl.Lng}
			if ll.lat < -90 || ll.lat > 90 || ll.lng < -180 || ll.lng > 180 {
				return "", fmt.Errorf("点位「%s」经纬越界：lat±90 / lng±180", name)
			}
			near = &ll
			pts = append(pts, placed{name: name, latlng: ll, note: pl.Note})
			continue
		}
		ll, err := photonGeocode(name, near)
		if err != nil {
			geoFails = append(geoFails, fmt.Sprintf("%s: %v", name, err))
			continue
		}
		n := ll
		near = &n
		pts = append(pts, placed{name: name, latlng: ll, note: pl.Note, geocded: true})
	}
	if len(pts) == 0 {
		return "", fmt.Errorf("所有点位都没能定位：%s（建议直接给 lat/lng）", strings.Join(geoFails, "；"))
	}

	// 视野与瓦片（缺省/越界回落与提示由 mapResolveViewParams 一处算）。
	vp := mapResolveViewParams(given.Width != nil, given.Height != nil, given.Zoom != nil,
		p.Width, p.Height, p.Zoom)
	width, height := vp.width, vp.height
	size := mapSize{width: width, height: height}
	world := make([]mapPoint, len(pts))
	for i, pt := range pts {
		world[i] = mapProject(pt.latlng.lat, pt.latlng.lng)
	}
	screenPos := make([][2]int, len(pts))
	// 适配边距（fbmya7toiw-0）：标注画在标记右上方（基线=标记上方 22px，字高
	// 约 15px），此前 padding=36 时顶点标记 y≈36、标签顶部≈-1 直接出顶被裁，
	// 回执毫无提示。加大到 72（标签顶≈标记上方 37px，留 35px 余量）。
	view := mapFitView(world, size, 72, vp.maxZoom)
	tiles := mapVisibleTiles(view, size)

	cacheDir := filepath.Join(t.workRoot, ".gaea", "work", "map-tiles")
	canvas := image.NewRGBA(image.Rect(0, 0, width, height))
	draw.Draw(canvas, canvas.Bounds(), image.NewUniform(color.RGBA{238, 238, 238, 255}), image.Point{}, draw.Src)
	tileImgs, tileFails := fetchTiles(cacheDir, tiles)
	for _, tl := range tiles {
		img, ok := tileImgs[fmt.Sprintf("%d/%d/%d", tl.z, tl.x, tl.y)]
		if !ok {
			continue
		}
		// 瓦片按视野尺寸缩放绘制（fractional zoom：CatmullRom 重采样防锯齿）。
		dst := image.Rect(tl.left, tl.top, tl.left+int(math.Ceil(tl.size)), tl.top+int(math.Ceil(tl.size)))
		xdraw.CatmullRom.Scale(canvas, dst, img, img.Bounds(), xdraw.Over, nil)
	}

	// 叠加：连线 → 标记 → 文字。
	font := loadCNFont()
	accent := color.RGBA{37, 99, 235, 255}
	if p.Route && len(pts) >= 2 {
		for i := 0; i < len(pts)-1; i++ {
			x1, y1 := mapToScreen(world[i], view, size)
			x2, y2 := mapToScreen(world[i+1], view, size)
			drawLine(canvas, x1, y1, x2, y2, accent)
		}
	}
	for i, pt := range pts {
		sx, sy := mapToScreen(world[i], view, size)
		screenPos[i] = [2]int{sx, sy}
		drawMarker(canvas, sx, sy, accent)
		drawText(canvas, font, 11, sx-5, sy+3, fmt.Sprint(i+1), color.RGBA{255, 255, 255, 255})
		if font != nil {
			drawText(canvas, font, 15, sx+14, sy-22, pt.name, color.RGBA{20, 20, 20, 255})
		}
	}
	if font != nil && strings.TrimSpace(p.Title) != "" {
		drawText(canvas, font, 24, 14, 34, strings.TrimSpace(p.Title), color.RGBA{20, 20, 20, 255})
	}

	// 落盘。新文件落点与 chart_gen / diagram_gen / site_plan 同口径（2026-12-26 审计）：
	// 相对 output 推不出会话工作区即拒——不再静默落启动根。
	output := strings.TrimSpace(p.Output)
	if output == "" {
		output = "map_figure.png"
	}
	outPath, rerr := wspath.ResolveNewFile(t.workRoot, args, output, "output")
	if rerr != nil {
		return "", rerr
	}
	if dir := filepath.Dir(outPath); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return "", fmt.Errorf("创建输出目录失败: %w", err)
		}
	}
	f, err := os.Create(outPath)
	if err != nil {
		return "", fmt.Errorf("写入输出失败: %w", err)
	}
	if err := png.Encode(f, canvas); err != nil {
		f.Close()
		return "", fmt.Errorf("PNG 编码失败: %w", err)
	}
	f.Close()

	// 回执。
	var b strings.Builder
	fmt.Fprintf(&b, "区位图已生成：%s（%dx%d，瓦片 %d 张合成", outPath, width, height, len(tileImgs))
	if p.Zoom >= mapZoomParamMin && p.Zoom <= mapZoomParamMax {
		fmt.Fprintf(&b, "，固定级别 z%d", p.Zoom)
	} else {
		fmt.Fprintf(&b, "，自适应 z%.1f", view.zoom)
	}
	b.WriteString("）\n")
	if vp.clampNote != "" {
		// 越界参数回执明示（2026-12-27 批：此前 zoom=18 / width=200 这类请求
		// 静默整体回落缺省，回执看不出参数没被采纳）。
		fmt.Fprintf(&b, "⚠ %s\n", vp.clampNote)
	}
	if len(tileFails) > 0 {
		fmt.Fprintf(&b, "⚠ 瓦片缺失 %d 张（缺处露底色，可重跑重试）：%s\n", len(tileFails), strings.Join(tileFails[:minInt(len(tileFails), 3)], "；"))
	}
	if len(geoFails) > 0 {
		fmt.Fprintf(&b, "⚠ 按地名定位失败 %d 个：%s\n", len(geoFails), strings.Join(geoFails, "；"))
	}
	fmt.Fprintf(&b, "\n〔点位清单〕（图内序号对应）\n")
	var labelWarns []string
	for i, pt := range pts {
		line := fmt.Sprintf("%d. %s（%.5f, %.5f%s）[图内 %d,%d]", i+1, pt.name, pt.latlng.lat, pt.latlng.lng, mapSrcNote(pt.geocded), screenPos[i][0], screenPos[i][1])
		if pt.note != "" {
			line += "——" + pt.note
		}
		b.WriteString(line + "\n")
		// 标注越界预警（fbmya7toiw-0）：标签在标记右上方（基线 sy-22、右移 14px
		// 起，字高约 15px），标签顶部 ≈ sy-37；顶点贴边时被裁此前毫无提示。固定
		// zoom 下点位贴边仍会发生（自动适配已加大边距兜不住固定级别）。
		sx, sy := screenPos[i][0], screenPos[i][1]
		if sx < 0 || sx > width || sy < 0 || sy > height {
			labelWarns = append(labelWarns, fmt.Sprintf("点位%d「%s」标记在画布外", i+1, pt.name))
			continue
		}
		if lw := mapTextWidthPx(15, pt.name); font != nil && (sy-37 < 0 || sx+14+lw > width) {
			labelWarns = append(labelWarns, fmt.Sprintf("点位%d「%s」标注可能被裁切", i+1, pt.name))
		}
	}
	if len(labelWarns) > 0 {
		fmt.Fprintf(&b, "⚠ %s——改大 zoom 数值缩小跨度、加大 width/height，或缩短点位名，让标注回到画布内。\n", strings.Join(labelWarns, "；"))
	}
	if p.Route && len(pts) >= 2 {
		fmt.Fprintf(&b, "route=true：已按序画交通连线 %d 段。\n", len(pts)-1)
	}
	if font == nil {
		b.WriteString("⚠ 本机没有可用中文字体（simhei/msyh），图内未画文字标注——地名见上方清单。\n")
	}
	return b.String(), nil
}

func mapSrcNote(geocoded bool) string {
	if geocoded {
		return "，地名定位"
	}
	return ""
}

// mapTextWidthPx 标注宽度估算（px）：CJK 全角 ≈ size，其余 ≈ 0.55×size。
// 只供回执越界预警用，不参与绘制。
func mapTextWidthPx(size float64, s string) int {
	w := 0.0
	for _, r := range s {
		if r > 0x2E7F {
			w += size
		} else {
			w += size * 0.55
		}
	}
	return int(math.Ceil(w))
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}

func mkAll(dir string) error { return os.MkdirAll(dir, 0o755) }

func decodeImage(raw []byte) (image.Image, string, error) {
	return image.Decode(bytes.NewReader(raw))
}

// drawLine Bresenham 直线（route 连线）。
func drawLine(canvas *image.RGBA, x1, y1, x2, y2 int, c color.RGBA) {
	dx := absInt(x2 - x1)
	dy := absInt(y2 - y1)
	sx, sy := 1, 1
	if x1 > x2 {
		sx = -1
	}
	if y1 > y2 {
		sy = -1
	}
	err := dx - dy
	for {
		drawDot(canvas, x1, y1, c, 2)
		if x1 == x2 && y1 == y2 {
			break
		}
		e2 := 2 * err
		if e2 > -dy {
			err -= dy
			x1 += sx
		}
		if e2 < dx {
			err += dx
			y1 += sy
		}
	}
}

func drawDot(canvas *image.RGBA, x, y int, c color.RGBA, r int) {
	for dy := -r; dy <= r; dy++ {
		for dx := -r; dx <= r; dx++ {
			if dx*dx+dy*dy <= r*r {
				px := x + dx
				py := y + dy
				if px >= 0 && py >= 0 && px < canvas.Bounds().Dx() && py < canvas.Bounds().Dy() {
					canvas.SetRGBA(px, py, c)
				}
			}
		}
	}
}

func drawMarker(canvas *image.RGBA, x, y int, c color.RGBA) {
	// 白描边圆点（序号文字后画）。
	drawDot(canvas, x, y, color.RGBA{255, 255, 255, 255}, 12)
	drawDot(canvas, x, y, c, 10)
}

func absInt(v int) int {
	if v < 0 {
		return -v
	}
	return v
}
