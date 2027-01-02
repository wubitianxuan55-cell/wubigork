// 安装 Gaea GIS 适配桥的供应商依赖（本机一次性，产物不入库）：
//   venv: runtime/gis-mcp/.venv  （uv venv，Python 3.12 —— gis-mcp 的钉选族
//          fiona 1.9.6 / rasterio 1.3.9 / numpy<2 无 cp313 轮子，3.13 装不上（2026-12-30 实证，
//          0.18.0 同族复核不变，2027-01-02）；0.18.0 已并排预建于 .venv-0.18.0，换名在停机窗口）
//   依赖: gis-mcp[visualize,geostatistics]==0.18.0 + matplotlib（create_map 需要；
//          visualize extra = folium/pydeck；geostatistics extra = pykrige 1.7.3；
//          scipy 0.17.0 起经 esda/spreg 传递在场，0.18.0 起是直接核心依赖且钉 <1.14，落 1.13.1）
//   工具面: 103 件（0.17.0 为 90，新增 13 = TERRAIN 6 / GEOSTATISTICS 4 / RASTER 2 / VECTOR 1，2027-01-02 实测）
//   入口: plugins/gaea-proposal/gis/gaea-server.py（适配桥，只替换 create_web_map，其余原样上游）
// 用法: node scripts/install-gis-mcp.mjs [--force]
// 镜像: PyPI 直连在本机被掐（SSL EOF），钉清华源；uv 拉 python 走本机已装的 uv-managed 3.12，不下载。
import { spawnSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const VENV = join(root, 'runtime', 'gis-mcp', '.venv')
const ENTRY = join(root, 'plugins', 'gaea-proposal', 'gis', 'gaea-server.py')
const PIN = ['gis-mcp[visualize,geostatistics]==0.18.0', 'matplotlib']
const INDEX = 'https://pypi.tuna.tsinghua.edu.cn/simple'
const PY = join(VENV, 'Scripts', 'python.exe')
const force = process.argv.includes('--force')

function run(cmd, args, label) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: false })
  if (r.status !== 0) {
    console.error(`[install-gis-mcp] ${label} failed (exit ${r.status})`)
    process.exit(r.status ?? 1)
  }
}

function uvPath() {
  for (const candidate of ['uv.exe', 'uv']) {
    const probe = spawnSync(candidate, ['--version'], { encoding: 'utf8', shell: false })
    if (probe.status === 0) return candidate
  }
  return null
}

if (!existsSync(ENTRY)) {
  console.error(`[install-gis-mcp] adapter entry missing: ${ENTRY}`)
  process.exit(1)
}

const uv = uvPath()
if (!uv) {
  console.error('[install-gis-mcp] uv not found on PATH —— gis-mcp 依赖族需要 Python 3.12 venv，请先装 uv 或手工建 3.12 venv')
  process.exit(1)
}

if (force && existsSync(VENV)) {
  rmSync(VENV, { recursive: true, force: true })
}

if (!existsSync(PY)) {
  console.log('[install-gis-mcp] creating venv (python 3.12, uv-managed)')
  run(uv, ['venv', '--python', '3.12', VENV], 'venv create')
  console.log('[install-gis-mcp] installing pinned deps (tsinghua index)')
  run(uv, ['pip', 'install', '--python', PY, '--index-url', INDEX, ...PIN], 'pip install')
} else {
  console.log('[install-gis-mcp] venv already present, skipping install (use --force to rebuild)')
}

// 量具自检（eval-harness-self-check-first）：适配桥可导入、注册面 ≥100（0.18.0 实测 103）
// 且关键件在场——基础四件 + 0.18.0 新增 13 件（TERRAIN 6 / GEOSTATISTICS 4 / RASTER 2 / VECTOR 1）。
const probe = spawnSync(PY, ['-c', [
  'import gis_mcp.mcp as m;',
  'import pykrige;',
  'from gis_mcp.visualize import map_tool, web_map_tool;',
  'tools = m.gis_mcp._tool_manager._tools;',
  'assert len(tools) >= 100, len(tools);',
  "assert {'create_web_map','create_map','read_file_gpd','transform_coordinates',",
  "  'slope','aspect','contour_lines','viewshed','terrain_ruggedness_index','topographic_position_index',",
  "  'interpolate_idw','interpolate_spline','interpolate_kriging','variogram_analysis',",
  "  'mosaic_rasters','raster_calculator','split_vector'} <= set(tools), sorted(tools)[:8];",
  "print('VENDOR_OK', len(tools))",
].join(' ')], { encoding: 'utf8' })
if (probe.status !== 0) {
  console.error(`[install-gis-mcp] vendor self-check failed:\n${probe.stdout || ''}${probe.stderr || ''}`)
  process.exit(1)
}
console.log(`[install-gis-mcp] ${probe.stdout.trim().replace('VENDOR_OK', 'vendor tools OK —')}`)
console.log('[install-gis-mcp] done. smoke: work/tmp-gis-mcp/smoke-e2e.py')
