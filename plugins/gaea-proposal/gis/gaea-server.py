# -*- coding: utf-8 -*-
"""Gaea GIS 适配桥入口：全量装载 gis-mcp（钉版依赖，零改动），仅替换 create_web_map 一件。

替换原因（2026-12-30 真跑实证的三个上游缺口，其余 87 件原样用上游）：
  1) 比例尺缺失——README 宣称 scale bars，实际 HTML 只有缩放按钮，没有 L.control.scale；
  2) WKT 字符串被 os.path.abspath 污染——layers.data 给 WKT 串会拼上当前目录后 ParseException；
  3) 无中文底图选项——补 basemap='Gaode' / 'Gaode-Satellite'（xyzservices 自带高德，交付图件中文标注）。

用法（cordis.patch.yml 的 mcp-gis 行）：
  runtime/gis-mcp/.venv/Scripts/python.exe  plugins/gaea-proposal/gis/gaea-server.py
环境由 scripts/install-gis-mcp.mjs 安装（uv venv 3.12 + gis-mcp[visualize]==0.17.0 + matplotlib）。

升级口径：上游若补齐比例尺/高德，删除本文件里的替换件即回退原版；版本钉在安装脚本里。
"""
import os
import re
import sys
import warnings

warnings.filterwarnings("ignore")

HERE = os.path.dirname(os.path.abspath(__file__))
VENDOR_HINT = "runtime/gis-mcp/.venv"

import gis_mcp.mcp as _m  # noqa: E402  注册基础工具族（geometry/vector/raster/crs/statistics/io）
from gis_mcp.visualize import map_tool as _map_tool  # noqa: E402,F401  注册 create_map
from gis_mcp.visualize import web_map_tool as _web_map_tool  # noqa: E402,F401  注册上游 create_web_map（随即摘除）
from gis_mcp.mcp import gis_mcp  # noqa: E402  FastMCP 实例
from gis_mcp.catalog import finalize_catalog  # noqa: E402
from gis_mcp.tool_groups import apply_module_filter  # noqa: E402

import folium  # noqa: E402
import geopandas as gpd  # noqa: E402
import xyzservices  # noqa: E402
from matplotlib import cm, colors  # noqa: E402
from shapely import wkt as _wkt  # noqa: E402

# ---- 摘除上游 create_web_map，腾出同名注册位 --------------------------------
gis_mcp._tool_manager._tools.pop("create_web_map", None)

# 高德底图别名（xyzservices 内置：lang=zh_cn 中文标注；交付图件常用）
_GAODE_ALIASES = {
    "gaode": ("Normal", "高德底图"),
    "gaode-normal": ("Normal", "高德底图"),
    "gaode-satellite": ("Satellite", "高德卫星影像"),
}


def _resolve_basemap(name):
    """'Gaode' / 'Gaode-Satellite' 走 xyzservices 高德 TileProvider；其余原样透传给 folium。"""
    key = str(name).strip().lower()
    if key in _GAODE_ALIASES:
        sub = _GAODE_ALIASES[key][0]
        try:
            return xyzservices.providers.Gaode[sub]
        except KeyError:
            return "OpenStreetMap"
    return name


def _to_geodataframe(data):
    """文件路径（.shp/.geojson/.gpkg/.gpkg-wal 无关，交 geopandas）或 WKT 串。

    上游缺陷修复：WKT 分支绝不做 abspath（上游先 abspath 再 wkt.loads，必炸）。
    """
    if isinstance(data, gpd.GeoDataFrame):
        return data
    if isinstance(data, str):
        probe = data.lower()
        if probe.endswith((".shp", ".geojson", ".gpkg", ".json")):
            return gpd.read_file(os.path.abspath(data))
        return gpd.GeoDataFrame(geometry=[_wkt.loads(data)], crs="EPSG:4326")
    raise ValueError(f"Unsupported data type: {type(data)!r}")


def _scale_control_script(map_var):
    return (
        f'<script>{map_var}.addControl(L.control.scale('
        '{"imperial":false,"metric":true,"position":"bottomright"}));</script>'
    )


@gis_mcp.tool()
def create_web_map(
    layers,
    filename: str = "map.html",
    title: str = "My Map",
    output_dir: str = "outputs",
    show_grid: bool = True,
    add_legend: bool = True,
    basemap: str = "OpenStreetMap",
    add_minimap: bool = True,
):
    """Create an interactive HTML map (folium) with layer control, legend, metric scale bar and optional minimap.

    Gaea enhanced replacement of the upstream tool: adds a metric scale bar (missing upstream),
    accepts WKT strings without path corruption, and supports Chinese basemaps via basemap="Gaode"
    (road map) or "Gaode-Satellite". layers: list of {"data": <absolute .shp/.geojson/.gpkg path or WKT>,
    "style": {"label": ..., "color": ...} or {"column": ..., "cmap": ...} for per-feature coloring}.
    Give file paths as absolute paths.
    """
    try:
        m = folium.Map(location=[20, 0], zoom_start=2, tiles=_resolve_basemap(basemap))
        # 高德瓦片显式钉缩放级别（fbmy9sjx1p-0：卫星影像原生 18 级，不钉时地图
        # 允许放大到无瓦片档，比例尺/级别标注跟着错）。
        if str(basemap).strip().lower() in _GAODE_ALIASES:
            try:
                prov = _resolve_basemap(basemap)
                m = folium.Map(
                    location=[20, 0], zoom_start=2, tiles=None,
                    max_zoom=int(getattr(prov, 'max_zoom', 18)) + 1,
                )
                folium.raster_layers.TileLayer(
                    tiles=prov.build_url(),
                    attr=prov.get('attr', ''),
                    name=prov.get('name', basemap),
                    max_zoom=int(getattr(prov, 'max_zoom', 18)),
                    max_native_zoom=int(getattr(prov, 'max_native_zoom', getattr(prov, 'max_zoom', 18))),
                    show=True, control=True,
                ).add_to(m)
            except Exception:
                m = folium.Map(location=[20, 0], zoom_start=2, tiles=_resolve_basemap(basemap))
        layer_bounds = []
        legend_items = []

        for layer in layers:
            style = layer.get("style", {})
            label = style.get("label", "Layer")
            gdf = _to_geodataframe(layer.get("data"))
            if gdf.crs is not None and gdf.crs.to_epsg() != 4326:
                gdf = gdf.to_crs("EPSG:4326")
            fields = [c for c in gdf.columns if c != gdf.geometry.name]
            try:
                minx, miny, maxx, maxy = gdf.total_bounds
                layer_bounds.append((miny, minx, maxy, maxx))
            except Exception:
                pass

            if "column" in style:
                column = style["column"]
                uniq = sorted(gdf[column].unique())
                cmap = cm.get_cmap(style.get("cmap", "tab20"), len(uniq))
                norm = colors.Normalize(vmin=0, vmax=max(len(uniq) - 1, 0))
                color_map = {val: colors.to_hex(cmap(i)) for i, val in enumerate(uniq)}

                def style_func(feature, _col=column, _map=color_map):
                    val = feature["properties"].get(_col, "Unknown")
                    col = _map.get(val, "#000000")
                    return {"color": "black", "fillColor": col, "weight": 1, "fillOpacity": 0.7}

                folium.GeoJson(
                    gdf,
                    name=label,
                    style_function=style_func,
                    tooltip=folium.GeoJsonTooltip(fields=[column], aliases=[column]),
                ).add_to(m)
                legend_items.extend(color_map.items())
            else:
                color = style.get("color", "blue")
                _weight = style.get("weight", 2)
                _opacity = style.get("fillOpacity", 0.5)
                _dash = style.get("dashArray")
                folium.GeoJson(
                    gdf,
                    name=label,
                    style_function=lambda x, col=color, w=_weight, op=_opacity, dash=_dash: {
                        "color": col, "fillColor": col, "weight": w, "fillOpacity": op,
                        **({"dashArray": dash} if dash else {}),
                    },
                    tooltip=folium.GeoJsonTooltip(fields=fields, aliases=fields) if fields else None,
                ).add_to(m)
                legend_items.append((label, color))

        if layer_bounds:
            min_lat = min(b[0] for b in layer_bounds)
            min_lon = min(b[1] for b in layer_bounds)
            max_lat = max(b[2] for b in layer_bounds)
            max_lon = max(b[3] for b in layer_bounds)
            m.fit_bounds([[min_lat, min_lon], [max_lat, max_lon]])
        folium.LayerControl().add_to(m)
        if show_grid:
            folium.LatLngPopup().add_to(m)
        if add_minimap:
            from folium.plugins import MiniMap
            MiniMap(toggle_display=True, position="bottomright").add_to(m)

        if add_legend and legend_items:
            legend_html = (
                '<div style="position:fixed;bottom:50px;left:50px;width:220px;background-color:white;'
                'border:2px solid grey;z-index:9999;font-size:14px;padding:10px;max-height:300px;overflow-y:auto;">'
                "<b>Legend</b><br>"
            )
            for text, col in legend_items:
                legend_html += (
                    f"<i style='background:{col};width:18px;height:18px;float:left;margin-right:8px;'></i>{text}<br>"
                )
            legend_html += "</div>"
            m.get_root().html.add_child(folium.Element(legend_html))

        if title:
            title_html = (
                '<div id="mapTitle" style="position:fixed;top:10px;left:50%;transform:translateX(-50%);'
                "z-index:9999;font-size:20px;font-weight:bold;background-color:rgba(255,255,255,0.7);"
                'padding:5px 10px;border-radius:5px;text-align:center;">'
                f"{title}</div>"
            )
            m.get_root().html.add_child(folium.Element(title_html))

        os.makedirs(output_dir, exist_ok=True)
        output_path = os.path.abspath(os.path.join(output_dir, filename))

        # 渲染后补比例尺：从渲染 HTML 反查 folium 的地图变量名（map_<hex>），把
        # L.control.scale 注入在 </body> 前——内联脚本此时已建图，无需等定时器。
        html = m.get_root().render()
        match = re.search(r"var\s+(map_[0-9a-f]{8,})\s*=\s*L\.map", html)
        if match:
            html = html.replace("</body>", _scale_control_script(match.group(1)) + "</body>", 1)
        with open(output_path, "w", encoding="utf-8") as f:
            f.write(html)

        return {"status": "success", "message": f"Map created: {output_path}", "output_path": output_path}
    except Exception as e:  # noqa: BLE001 上游同款：错误进回执不抛断
        return {"status": "error", "message": f"create_web_map failed: {e}"}


# ---- 与上游 main() 同款收尾：打组标签 → 全量放行（用户定案不挑模块）→ stdio 服务 ----
finalize_catalog(gis_mcp)
apply_module_filter(gis_mcp)  # 无 --modules / 环境变量 = all（2026-12-30 用户令：全带）

if __name__ == "__main__":
    import logging

    logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
    logging.getLogger("gaea-gis").info("gis-mcp gaea adapter serving on stdio (vendor=%s)", VENDOR_HINT)
    gis_mcp.run()  # fastmcp 默认 stdio
