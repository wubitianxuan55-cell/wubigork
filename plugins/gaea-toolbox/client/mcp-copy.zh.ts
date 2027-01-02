// 工具箱展示层的 MCP 工具说明译文：覆盖我们自己的旁车（gaea-cost / gaea-proposal / wenxue）
// 与已接的外部件（sculta / gis，2026-12-31 用户令「外部件也显示中文，方便查看」）。
// 后端（旁车 Go 源码、外部服务的 manifest）一律不动，模型看到的仍是英文原文；未收录的旁车或工具原样回退。
// 三个旁车共享同一份 Go 源（sidecar/internal/filetools），同名工具语义一致，故按工具名一张表；
// sculta / gis 是外部件，描述自成一格，按服务器各一张整表。
const GAEA_SIDECAR_SERVERS: ReadonlySet<string> = new Set(['gaea-cost', 'gaea-proposal', 'wenxue'])

export const MCP_TOOL_DESCRIPTION_ZH: Readonly<Record<string, string>> = {
  bash: '在 Windows 的 Git Bash 里执行命令（本工作区的 shell；bash 语法，非 PowerShell）。整条命令作一个 `cmd` 字符串传入、建议绝对路径；`cwd` 传会话工作目录的盘符绝对路径——不给时在旁车启动根（宿主仓库根，不是会话工作区）执行。长命令（超 6000 字符）自动落临时 .sh 脚本；合并输出上限 128KB（留头 16KB＋尾 112KB，中间省略标记）；非 UTF-8 输出按 GB18030 解码；超时默认 300 秒（上限 600 秒），返回或超时整棵进程树收尾。无沙箱、无写域围栏（本进程完整权限）：递归删除（rm -rf / rm -r / find -delete 类）被静态分类器硬拦——盘/卷根、用户主目录本身、cwd 及其祖先、cwd 内任何路径一律拒绝执行；cwd 外的临时目录自行清理，字面文件可逐个删；带变量或通配的目标按失败关闭拒绝。heredoc 未闭合升级为硬失败，绝不按成功上报。',
  edit_file: '用 JSON 参数在文件里做精确原文替换（不经 shell，嵌套引号、反斜杠、字面 \\n/\\t 原样到达）。替换文本可为空即删除；old_string 缺失或多处命中即失败（全量替换传 replace_all:true），找不到原文时错误列出最接近的候选行。insert_before/insert_after 在唯一锚点前后插入（锚点保留），append_end 追加到文件尾。保留原编码（GB18030/UTF-16）与文件权限，插入文本按文件原有换行风格；二进制文件拒绝。多写者并发（并行子代理、工作流）改同一文件必须传 expected_revision（read_file 回执 trailer 里的 sha256）——不传时别人在读取后的改动会被静默叠加或覆盖，双方都无感知。',
  file_search: '在给定文件与目录里做全文检索（大小写不敏感的字面匹配，只读）。文本文件（.md/.txt/.json/.csv/代码等；UTF-8/GB18030/UTF-16）直接搜，.docx 转文本后搜，.pdf 走文字层（扫描件如实报未搜）；表格/PPT/二进制/超大文件跳过并在回执点名。跨模式工作空间里检索造价清单整理表、方案章节就用它——比 bash grep 多结构化行号与多文件汇总；要正则用 bash grep。命中默认截断 50 条，更多时回执注明；不存在的路径会列出，绝不静默丢弃。',
  list_files: '列出路径下的文件与目录（确定性、只读、递归子目录）。目录也列出（带 / 标记）——素材文件夹的存在性检查用它而不是 glob。pattern 是相对 path 的 glob（/ 分隔）：`图件/*.png` 匹配一层、`图纸/明细/*.md` 匹配多级路径、`**/*.png` 任意深度、`方案/**` 整棵子树、`*assets*`（无斜杠）匹配任意深度的条目名；匹配忽略大小写。include_dirs 只控制目录列不列（默认列），文件恒列。输出上限 500 条（缩小 pattern 或路径）。建议绝对路径。',
  move_file: '移动或重命名文件；目标父目录按需创建。目标已存在即失败，除非传 overwrite:true。可跨卷（改名不可时回退复制＋删除）。源在工作空间内（带 .gaea/ 标记的目录）时目标必须留在同一工作空间——往外搬（桌面、下载、别的项目）被拒，除非 confirm:true；系统临时目录的源搬进工作空间不受限。覆盖正式交付面的 Office 件（docx/xlsx/pptx）时旧文件自动留快照到 .gaea/versions/（按原相对路径分目录、文件名取旧文件修改时间），回执给快照路径——同名文件反复交付也有版本可回退。',
  read_file: '读文本文件，可选行偏移与行数上限。默认每行带绝对 1 起行号前缀（如 `   42→…`）；非负 offset 向后翻页，负 offset 从文件尾起（offset=-30 返回倒数 30 行起的内容），limit 仍封顶返回行数；line_numbers=false 出原文。Markdown 传 `section`（标题号或标题文字，如 "3.2" 或 "风险评估"）按结构整节返回——不采样、数字精确；offset（非负）随后在节内翻页。无命中标题时报错并列出全部标题与行号，一次调用看清全文档大纲。',
  write_file: '把内容写到指定路径（覆盖已有内容），父目录按需创建。传 expected_revision（read_file 回执 trailer 里的 sha256；新建传 "absent"）在文件自读取后被改动时拒绝写入；覆盖已存在文件时保留原编码（GB18030/UTF-16）。重复行退化输出默认拒绝，歌词/叠句类传 allow_repeats:true。',
}

// sculta（Sculta-Pipe 参数化建模）——外部件整表；DSL 的函数与旗标是标识符，保留原文写法。
export const SCULTA_TOOL_DESCRIPTION_ZH: Readonly<Record<string, string>> = {
  eval: '运行 Sculta-Pipe 参数化建模脚本（Z-up、水密实体、默认米制；变量赋值跨行持久，# 注释，// 整除；支持三元/推导式与 mesh 列表联合）。strict=true 出错自动回滚；自动 lint；out[] 导出；inline=false 跳过 .png 内嵌。基本体：box / cyl / cone / sphere / icosphere / torus / pipe / revolve / extrude2d / loft / sheet / gear / arc_tube / tube / thread / text3d；操作：add / cut / intersect / mirror / array / radial / shell / subsurf / bevel / inset / move / rot / scale / align / on / mat / color / smooth / flat / group / inst / units / clearance / section / features；曲线（bezier/nurbs/sweep）、变形与网格重建（remesh/repair 等）、UV 走 topics 主题查。上限：4096 语句、单件 20 万面、512 range/at/batch、array 256；复制用 inst()。完整 DSL 语法以原文为准。',
  inspect: '检查场景不变量、单件特征，或跑完整 lint 与接触检查；也可传主题（topic spec）做定向检查。',
  tx: '写时复制（CoW）快照；eval 传 strict=true 时出错自动回滚。',
  export: '导出 .glb / .step / .3mf / .stl / .obj / .svg / .blend / .png；inline=false 跳过图片内嵌。',
}

// gis（gis-mcp 0.18.0 + Gaea 适配桥，方案板块 GIS 引擎；0.18.0 新增地形 / 插值 / 镶嵌 / 波段运算 / 分割 13 件，2027-01-02）
// ——外部件整表；函数名与参数枚举保留原文。
export const GIS_TOOL_DESCRIPTION_ZH: Readonly<Record<string, string>> = {
  read_file_gpd: '读矢量文件并给摘要：行数、字段列、CRS、范围（bounds），以及含 WKT 的 5 行预览；include_geometry=false 可不带几何。',
  append_gpd: '把两个矢量文件纵向拼接并另存为 shapefile。',
  merge_gpd: '两个矢量文件按字段做属性连接（join）：保留第一个文件的几何，对同名列做 inner join。',
  overlay_gpd: '两个矢量文件做空间叠加（overlay）：how 取 intersection / union / identity / symmetric_difference / difference。',
  dissolve_gpd: '融合（dissolve）矢量要素，可按一个属性列分组。',
  explode_gpd: '把多部件（multi-part）几何拆成单部件要素。',
  clip_vector: '把矢量要素裁剪到另一矢量文件的多边形范围内。',
  sjoin_gpd: '两个矢量文件做空间连接（spatial join）：how 取 left / right / inner；predicate 取 intersects / within / contains / crosses / overlaps / touches。',
  sjoin_nearest_gpd: '把每个要素连接到另一文件里最近的要素；可选 max_distance 按 CRS 原生单位计。',
  point_in_polygon: '给每个点赋上包含它的多边形的属性。',
  write_file_gpd: '把矢量文件导出到另一个路径；driver 可取 ESRI Shapefile、GeoJSON 或 GPKG。',
  buffer: '围绕几何生成缓冲区（buffer）。',
  intersection: '求两个几何的交集。',
  union: '合并两个几何。',
  difference: '求两个几何的差集。',
  symmetric_difference: '求两个几何的对称差。',
  convex_hull: '计算几何的凸包。',
  envelope: '取几何的外包矩形（bounding box）。',
  minimum_rotated_rectangle: '取几何的最小旋转矩形。',
  get_centroid: '取几何的质心。',
  get_bounds: '取几何的范围（bounds）。',
  get_coordinates: '列出点或线的坐标；precision 控制小数位；长线用 max_coords 与 offset 翻页。',
  get_geometry_type: '取几何类型。',
  rotate_geometry: '旋转几何。',
  scale_geometry: '缩放几何。',
  translate_geometry: '平移几何。',
  triangulate_geometry: '对几何做三角剖分。',
  voronoi: '由点集生成 Voronoi 图（泰森多边形）。',
  unary_union_geometries: '对多个几何做联合（union）。',
  get_length: '取几何的长度。',
  get_area: '取几何的面积。',
  is_valid: '检查几何是否有效（valid）。',
  make_valid: '修复无效几何使其有效。',
  simplify: '简化几何。',
  snap_geometry: '把一个几何吸附（snap）到另一个几何（shapely.ops.snap）：两个几何传 WKT，tolerance 是吸附容差，返回吸附后的 WKT。',
  nearest_point_on_geometry: '求 geometry2 上距 geometry1 最近的点（shapely.ops.nearest_points）；两个几何传 WKT，返回最近点 WKT。',
  normalize_geometry: '按 shapely.normalize 规整几何的朝向与顶点顺序；传 WKT，返回规整后的 WKT。',
  geometry_to_geojson: '把 Shapely 几何（WKT）转成 GeoJSON。',
  geojson_to_geometry: '把 GeoJSON 转成 Shapely 几何（WKT）。',
  zonal_statistics: '按多边形逐个汇总栅格值（分区统计）：stats 可含 mean / min / max / std / count。',
  reclassify_raster: '按「旧值→新值」映射替换栅格像元值并保存栅格。',
  focal_statistics: '对栅格做移动窗口统计：statistic 取 mean / min / max / std；size 是窗口宽度（像素）。',
  hillshade: '由高程栅格生成山体阴影（hillshade）栅格。',
  write_raster: '把二维数组按参考栅格的网格写成栅格。',
  metadata_raster: '读栅格网格元数据：尺寸、波段数、dtype、nodata、CRS、bounds 与仿射变换；接受本地路径或 HTTPS URL。',
  get_raster_crs: '读栅格 CRS（PROJ 字典与 WKT 两种形态）；接受本地路径或 HTTPS URL。',
  clip_raster_with_shapefile: '按 shapefile 多边形裁剪栅格并保存；需要时 shapefile 会先重投影到栅格 CRS。',
  resample_raster: '按比例因子重采样栅格并保存结果。',
  reproject_raster: '把栅格重投影到目标 CRS 并保存结果。',
  extract_band: '按索引取出一个波段，保存为单波段栅格。',
  raster_band_statistics: '逐波段给出最小、最大、均值与标准差。',
  tile_raster: '把栅格切成 tile_size 像素的方形瓦片并保存。',
  raster_histogram: '逐波段像素直方图；默认按请求的 bins；compact=true 最多 32 个分箱。',
  compute_ndvi: '由红光与近红外波段索引计算 NDVI 并保存 GeoTIFF。',
  raster_algebra: '两个栅格波段相加或相减并保存结果。',
  concat_bands: '把多个单波段栅格叠成一个多波段栅格。',
  weighted_band_sum: '栅格波段的加权和，保存为单波段。',
  transform_coordinates: '在 CRS 之间变换坐标。',
  project_geometry: '在 CRS 之间投影几何。',
  get_crs_info: '取某个 CRS 的信息。',
  get_available_crs: '列出 EPSG 坐标系（默认 100 条）：query 按代码或名称过滤，limit 封顶条数。',
  get_geod_info: '取大地测算（geodetic）参数的信息。',
  calculate_geodetic_distance: '计算两点间的大地距离（测地线）。',
  calculate_geodetic_point: '按给定距离与方位角计算目标点。',
  calculate_geodetic_area: '用大地测算计算多边形面积。',
  get_utm_zone: '按坐标取 UTM 分带号。',
  get_utm_crs: '按坐标取对应的 UTM CRS。',
  get_geocentric_crs: '按坐标取地心 CRS。',
  getis_ord_g: '计算 Getis-Ord G 全局热点统计。',
  morans_i: "计算 Moran's I 全局空间自相关统计。",
  gearys_c: "计算 Geary's C 全局空间自相关统计。",
  gamma_statistic: '计算空间自相关 Gamma 统计。',
  moran_local: "计算局部 Moran's I（LISA）；max_records 可封顶逐要素数组的长度。",
  getis_ord_g_local: '计算局部 Getis-Ord G；max_records 可封顶逐要素数组的长度。',
  join_counts: '二元属性的全局连接计数（Join Counts）。',
  join_counts_local: '二元属性的局部连接计数；max_records 可封顶逐要素数组。',
  adbscan: '自适应 DBSCAN 聚类（只需坐标，不带 dependent_var）。',
  weights_from_shapefile: '构建 queen / rook 邻接空间权重；返回邻居概要而非完整权重矩阵。',
  distance_band_weights: '由点坐标构建距离波段空间权重；threshold 按 CRS 原生单位计。',
  knn_weights: '由点坐标构建 k 近邻空间权重。',
  build_transform_and_save_weights: '构建空间权重（可选变换）并保存为 GAL / GWT 文件；method 取 queen / rook / distance_band / knn。',
  ols_with_spatial_diagnostics_safe: '普通最小二乘回归带空间诊断；weights_method 取 queen / rook / distance_band / knn。',
  build_and_transform_weights: '在内存里构建并变换空间权重；method 取 queen / rook / distance_band / knn。',
  spatial_markov: '对按列存放的区域面板值计算空间马尔可夫（Spatial Markov）转移矩阵。',
  dynamic_lisa: '对区域面板值计算方向 LISA（玫瑰图 / Rose diagram）。',
  gm_lag: '空间滞后回归（GM/GMM）；返回系数、标准误与拟合统计。',
  save_results: '把此前工具返回的结果字典保存到存储目录（storage folder）下的文件。',
  show_map: '在会话内的交互地图上显示矢量文件或 WKT 几何；返回图层名、要素数与 EPSG:4326 范围。',
  create_map: '由矢量文件、栅格或 WKT 几何渲染静态地图图片。',
  create_web_map: '由矢量文件或 WKT 几何渲染交互式 HTML 地图。',
  // —— gis-mcp 0.18.0 新增 13 件（2027-01-02）：地形六件 / 地统计插值四件 / 栅格两件 / 矢量分割一件。
  slope: '由高程栅格计算坡度（slope）；units 取 degrees / percent。',
  aspect: '由高程栅格计算坡向（aspect），自北起顺时针角度计；平地像元为 -1。',
  contour_lines: '由高程栅格生成等高线并保存为矢量要素；interval / levels 定等高距或指定高程值，max_features 与 offset 翻页。',
  viewshed: '由高程栅格上观察点（observer_x / observer_y）计算二值通视域（viewshed）；observer_height / target_height / max_distance 可调。',
  terrain_ruggedness_index: '由高程栅格计算 Riley 地形崎岖度指数（Terrain Ruggedness Index）。',
  topographic_position_index: '计算地形位置指数（Topographic Position Index）：像元高程减邻域均值；size 定邻域窗口。',
  interpolate_idw: '对点要素做反距离加权（IDW）插值并保存栅格；points_path 与 value_field 定输入，power / radius / neighborhood 可调。',
  interpolate_spline: '对点要素做径向基样条（spline）插值并保存栅格；kernel 定核函数，smoothing 控制平滑。',
  interpolate_kriging: '对点要素做克里金插值（method 取 ordinary / universal）并保存栅格；需 gis-mcp[geostatistics] 附加依赖，variogram_model / nlags 可调。',
  variogram_analysis: '由点样本计算经验变异函数（variogram）并拟合模型；n_lags / max_distance 定滞后距离。',
  mosaic_rasters: '把多个栅格镶嵌（mosaic）到同一网格并保存；method 取 first / last / min / max / mean。',
  raster_calculator: '按表达式对命名栅格输入做波段运算（如 (nir-red)/(nir+red)）并保存结果。',
  split_vector: '用线或面图层分割（split）面 / 线要素并保留原属性；max_features 与 offset 翻页。',
}

// 外部件按服务器整表（先查）；其余仍走旁车 allowlist + 共享名表。
const SERVER_TOOL_DESCRIPTION_ZH: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  sculta: SCULTA_TOOL_DESCRIPTION_ZH,
  gis: GIS_TOOL_DESCRIPTION_ZH,
}

export function mcpToolDescriptionZh(server: string, name: string, original: string) {
  const lower = server.toLowerCase()
  const perServer = SERVER_TOOL_DESCRIPTION_ZH[lower]
  if (perServer) return perServer[name] || original
  if (!GAEA_SIDECAR_SERVERS.has(lower)) return original
  return MCP_TOOL_DESCRIPTION_ZH[name] || original
}
