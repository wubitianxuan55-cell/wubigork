package diagtools

// mapfigure_race_test.go — photonGeocode 并发回归（2026-12-19 审计）：包级
// lastGeocodeAt 此前被并发工具调用无同步读写（数据竞态）。本测与
// mapfigure_test.go 的桩同款：httptest 假 Photon 端点，全程不触真网；配合
// go test -race 验证加锁后并发地理编码无竞态。

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

type photonRoundTripperFunc func(*http.Request) (*http.Response, error)

func (f photonRoundTripperFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestPhotonGeocodeConcurrent(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Photon 假回执：features[0].geometry.coordinates = [lng, lat]
		w.Header().Set("Content-Type", "application/json")
		_, _ = fmt.Fprint(w, `{"features":[{"geometry":{"coordinates":[112.5,37.7]}}]}`)
	}))
	defer srv.Close()

	prev := mapHTTP
	// 忽略原请求里的真端点（photon.komoot.io），全部转发到桩。
	mapHTTP = &http.Client{
		Timeout: 10 * time.Second,
		Transport: photonRoundTripperFunc(func(r *http.Request) (*http.Response, error) {
			return http.Get(srv.URL)
		}),
	}
	t.Cleanup(func() { mapHTTP = prev })

	const n = 4
	var wg sync.WaitGroup
	errs := make([]error, n)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			ll, err := photonGeocode(fmt.Sprintf("地点%d", i), nil)
			if err != nil {
				errs[i] = err
				return
			}
			if ll.lat != 37.7 || ll.lng != 112.5 {
				errs[i] = fmt.Errorf("坐标不对: %+v", ll)
			}
		}(i)
	}
	wg.Wait()
	for i, err := range errs {
		if err != nil {
			t.Fatalf("并发地理编码 %d 失败: %v", i, err)
		}
	}
}
