#!/usr/bin/env node
// build-patch-gis.mjs — 从现行 preset-proposal 幂等再生 preset-proposal-gis（方案 · GIS 变体）。
//
// 背景（2026-12-30 用户令「安装在方案模式下，在输入框区域增加 gis 按钮，勾选后可以在当前会话
// 使用」）：GIS 开关=上游预设切换通道（首回合发出前 proposal ↔ proposal-gis 互切，首条
// turn/start 落地即锁死——用户口径：新建会话时勾选，不做中途切换）。GIS 变体=preset-proposal
// 全集复刻（同 preset-code 复刻纪律）+ ①mcp-gis 行（全量 gis-mcp 90 件）+ ②persona 工具面
// 说明行后追加【GIS 工具面】段。
//
// 用法:
//   node scripts/build-patch-gis.mjs          再生（已有 gis 块则先摘旧再插新）
//   node scripts/build-patch-gis.mjs --check  只对账：现行 gis 块与再生结果逐字一致才绿（verify-all）
//
// 纪律：改 preset-proposal 后必须重跑本脚本，否则 check-patch-yaml 的 GIS 漂移守门会红。
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const PATCH = join(root, 'home', 'profiles', 'web', 'cordis.patch.yml')
const checkOnly = process.argv.includes('--check')

const text = readFileSync(PATCH, 'utf8')
const lines = text.split('\n')

const findStart = (pattern) => {
  const at = lines.findIndex((l) => l === pattern)
  if (at < 0) throw new Error(`锚点没找到: ${pattern}`)
  return at
}
const propStart = findStart('    - id: preset-proposal')
const litStart = lines.findIndex((l) => l.startsWith('    # 文学预设'))
if (litStart < 0 || litStart <= propStart) throw new Error('preset-proposal 块尾锚点（文学预设注释）没找到')

// 旧 gis 块（若有）：起点=头注释首行（id 行之前还有 7 行注释），终点同一文学预设注释行。
const gisStart = lines.findIndex((l) => l.startsWith('    # 方案 · GIS 变体（2026-12-30 用户令'))
const existingEnd = gisStart >= 0 ? litStart : -1

// —— 从 proposal 块构造 gis 块（源切片终点：有旧 gis 块时=旧块头，否则=文学预设注释行）——
const propEnd = gisStart >= 0 ? gisStart : litStart
if (propEnd <= propStart) throw new Error('preset-proposal 块终点异常')
const src = lines.slice(propStart, propEnd)
const blk = [...src]
const rel = (needle) => blk.findIndex((l) => l === needle)
const relStartsWith = (needle) => blk.findIndex((l) => l.startsWith(needle))

const headAt = rel('    - id: preset-proposal')
if (headAt !== 0) throw new Error(`preset-proposal 块首不在第 0 行（偏移 ${headAt}），脚本假设失效`)

// 头注释 + id 行
const header = [
  '    # 方案 · GIS 变体（2026-12-30 用户令「安装在方案模式下，在输入框区域增加 gis 按钮」）：',
  '    # 本节由 scripts/build-patch-gis.mjs 从 preset-proposal 幂等再生——**手改无效**，改方案预设后',
  '    # 重跑该脚本；check-patch-yaml 守两预设行清单一致（除 mcp-gis）与 persona 包含关系。',
  '    # 开关语义=上游预设切换：新建方案会话在首回合发出前 proposal ↔ proposal-gis 互切，',
  '    # 首条 turn/start 落地即永久锁死（agentPresetSelectable recorded→started，上游契约）——',
  '    # 用户口径：新建会话时勾选，不做中途切换；切换 UI=gaea-proposal 客户端输入框区「GIS」钮。',
  '    - id: preset-proposal-gis',
]
blk[headAt] = header.join('\n')

// id / name / description / order
const idAt = rel('        id: proposal')
if (idAt < 0) throw new Error('块内 `        id: proposal` 没找到')
blk[idAt] = '        id: proposal-gis'
const nameAt = rel('        name: 方案')
if (nameAt < 0) throw new Error('块内 `        name: 方案` 没找到')
blk[nameAt] = '        name: 方案 · GIS'
const descAt = relStartsWith('        description: ')
const orderAt = rel('        order: 4')
if (descAt < 0 || orderAt < 0 || orderAt <= descAt) throw new Error('description/order 锚点没找到或次序异常')
blk.splice(descAt, orderAt - descAt, [
  '        description: 方案工作台 + GIS 制图：在方案全部工具之外挂 GIS 引擎 MCP 族（全量 103 件，folium 交互地图带图例/比例尺/图层控制/高德中文底图，几何/CRS/栅格/空间统计/地形/地统计），由输入框 GIS 按钮在首回合发出前勾选启用；方案域工具、技能与纪律与「方案」预设完全一致。适合需要真实地理数据图层与空间处理的方案编制。',
].join('\n'))

// persona：工具面说明行后插【GIS 工具面】段
const faceAt = relStartsWith('                【工具面说明】本会话的方案域工具走 MCP')
if (faceAt < 0) throw new Error('persona 工具面说明行没找到')
const gisFace = `                【GIS 工具面（本变体独有，2026-12-30 用户令「输入框 GIS 开关」）】本会话在方案全部工具之外，额外挂 GIS 引擎 MCP 族（前缀 mcp__gis__，全名=前缀+短名，如 mcp__gis__create_web_map，全量 103 件；引擎=gis-mcp 0.18.0 + Gaea 适配桥，上游零改动钉版消费）。主力=create_web_map（folium 交互地图：图层控制开关、左下图例、右下公制比例尺、minimap、标题、tooltip 全内建；layers=[{data:<.shp/.geojson/.gpkg 绝对路径>, style:{label,color}}]，多图层即多元素；按字段单列分色 style:{column:<字段名>,cmap:<matplotlib 色带>}；**中文底图 basemap="Gaode"**（路网）/ "Gaode-Satellite"（卫星影像），缺省 OpenStreetMap）——这是「交互地图上做带图例/比例尺/多图层制图」的主工具，交付形态=HTML 文件（落工作区 .gaea/renders/gis/，回执带绝对路径，提示用户浏览器打开）；静态出图 create_map（matplotlib PNG/PDF：多图层+图例+标题，**无比例尺/指北针**——排版级成图需求如实告知改用交互图或人工 CAD）；数据读写 read_file_gpd / write_file_gpd（shapefile/GeoJSON/GPKG）与 save_results；几何算子 geometry 组（buffer/交集/并/差/凸包/简化/voronoi 等）；坐标 CRS 组（transform_coordinates/project_geometry/get_utm_crs 等）；栅格 raster 组（裁剪/重采样/NDVI/zonal 统计/hillshade）；空间统计 statistics 组（Moran's I/LISA/空间回归）；地形 terrain 组（slope 坡度 / aspect 坡向 / contour_lines 等值线 / viewshed 视域 / terrain_ruggedness_index 起伏度 / topographic_position_index 地形位置指数，输入高程栅格）；地统计 geostatistics 组（interpolate_idw / interpolate_spline / interpolate_kriging 克里金 / variogram_analysis 变异函数——离散点插成连续栅格面）；栅格代数 raster_calculator（如 NDVI=(nir-red)/(nir+red)）与拼接 mosaic_rasters；矢量切分 split_vector（面/线图层按线或面切分、保留原属性）。**纪律四条**：① 路径一律绝对路径（引擎起在宿主、拿不到会话工作目录）；② 距离/长度类工具按 CRS 原生单位工作——经纬度（EPSG:4326）数据先 transform_coordinates/project_geometry 到米制（EPSG:3857 或目标 UTM）再量算/buffer（直接对经纬度 buffer 500=500 度）；③ create_web_map 的 layers.data 一律给文件路径（WKT 串上游有 abspath 污染缺陷、适配桥虽已修也统一走文件）；④ **禁用 AI 生图（image_gen）冒充地理图件**——点位/分区/规划图要真实坐标数据驱动；与 map_figure 分工：map_figure=高德底图的区位/点位/路线示意合成图，create_web_map=真实数据图层的交互制图。数据下载类工具（boundaries/climate/ecology/movement/satellite/landcover 组）未安装、不在面内，需要时如实说明。`
blk.splice(faceAt + 1, 0, ['', gisFace].join('\n'))

// mcp-gis 行追加在块尾（mcp-proposal 行之后）
const tail = [
  '',
  '          # GIS 引擎（2026-12-30 用户令「输入框 GIS 开关」）：全量 gis-mcp 0.18.0（MIT；2027-01-02 自 0.17.0',
  '          # 升级，工具面 90 → 103，新增地形 / 地统计两组——geostatistics 可选件 pykrige 随装）+ Gaea 适配桥',
  '          # plugins/gaea-proposal/gis/gaea-server.py——只替换 create_web_map（上游缺比例尺、WKT 被',
  '          # abspath 污染、无中文底图，0.18.0 三条仍成立），其余 102 件原样上游；升级=改 scripts/install-gis-mcp.mjs',
  '          # 的钉版重跑。venv 不入库（runtime/gis-mcp/.venv，uv 3.12——fiona/rasterio/numpy 钉选族无 cp313 轮子）。',
  '          - id: mcp-gis',
  "            name: '@deepseek-ai/dsh-mcp-client'",
  '            config:',
  '              serverName: gis',
  '              transport: stdio',
  "              command: 'C:\\AI\\Gaea\\runtime\\gis-mcp\\.venv\\Scripts\\python.exe'",
  '              args:',
  "                - 'C:\\AI\\Gaea\\plugins\\gaea-proposal\\gis\\gaea-server.py'",
  '              # 制图数秒；大面数据与统计更长，5 分钟封顶',
  '              toolCallTimeoutMs: 300000',
  '              # 可选增强件：venv 缺失不拦会话启动（persona 口径要求如实报告）',
  '              failOnStartupError: false',
]
blk.push(tail.join('\n'))

const built = blk.join('\n')

// —— 断言：构造结果必含全部关键标记 ——
for (const needle of [
  '    - id: preset-proposal-gis', '        id: proposal-gis', '        name: 方案 · GIS',
  '【GIS 工具面（本变体独有', 'mcp__gis__create_web_map', 'basemap="Gaode"', 'CRS 原生单位',
  '禁用 AI 生图（image_gen）冒充地理图件', '- id: mcp-gis', 'serverName: gis', 'gaea-server.py',
  'failOnStartupError: false',
]) {
  if (!built.includes(needle)) throw new Error(`构造结果缺关键标记: ${needle}`)
}
// persona 工具面说明行必须与 proposal 逐字一致（漂移守门的对账基线）
const srcFace = src.find((l) => l.startsWith('                【工具面说明】本会话的方案域工具走 MCP'))
if (!built.includes(srcFace)) throw new Error('工具面说明行与 proposal 不一致')

if (checkOnly) {
  const current = existingEnd >= 0 ? lines.slice(gisStart, existingEnd).join('\n') : '(missing)'
  if (current !== built) {
    console.error('FAIL: preset-proposal-gis 块与再生结果漂移——改过 preset-proposal 后没重跑 scripts/build-patch-gis.mjs')
    process.exit(1)
  }
  console.log('build-patch-gis: check OK（gis 块与再生结果逐字一致）')
  process.exit(0)
}

// —— 写盘：摘旧 gis 块（若有），在文学预设注释前插新块 ——
const out = [...lines]
if (existingEnd >= 0) out.splice(gisStart, existingEnd - gisStart)
const insertAt = out.findIndex((l) => l.startsWith('    # 文学预设'))
out.splice(insertAt, 0, built)
writeFileSync(PATCH, out.join('\n'), 'utf8')
console.log(`build-patch-gis: preset-proposal-gis 已再生（${insertAt === insertAt ? '插入文学预设注释之前' : ''}，共 ${blk.length} 行）`)
