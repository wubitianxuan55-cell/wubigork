(async () => {
  // Page load ledger for the Gaea shell's WebView (ONE expression; run with
  //   powershell -File scripts\mobile-shell-phone.ps1 -Server 127.0.0.1:8900 evalfile -File scripts\mobile-shell-probes\load-timing.js
  // ). Reads only. transferSize 0 = served from cache.
  const nav = performance.getEntriesByType('navigation')[0]
  const res = performance.getEntriesByType('resource')
  const fmt = (ms) => (ms / 1000).toFixed(1)
  const top = res.map((r) => ({
    name: r.name.replace(location.origin, '').slice(0, 60),
    start: fmt(r.startTime),
    end: fmt(r.responseEnd),
    wireKB: Math.round(r.transferSize / 1024),
    bodyKB: Math.round(r.decodedBodySize / 1024),
    cached: r.transferSize === 0
  })).sort((a, b) => b.bodyKB - a.bodyKB).slice(0, 8)
  return {
    origin: location.origin,
    navStart: new Date(performance.timeOrigin).toLocaleTimeString('zh-CN', { hour12: false }),
    navType: nav && nav.type,
    nav: nav ? { ttfbS: fmt(nav.responseStart), dclS: fmt(nav.domContentLoadedEventEnd), loadS: fmt(nav.loadEventEnd) } : null,
    nowS: fmt(performance.now()),
    resourceCount: res.length,
    wireMB: +(res.reduce((s, r) => s + r.transferSize, 0) / 1048576).toFixed(2),
    firstApiCallS: fmt(Math.min(...res.filter((r) => r.name.includes('/api/')).map((r) => r.startTime), Infinity)),
    visibility: document.visibilityState,
    startupSkipped: window.__DSH_STARTUP_SKIP__ === true,
    top
  }
})()
