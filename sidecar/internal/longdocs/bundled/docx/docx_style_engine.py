#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""docx_style_engine — create_docx / docx_retypeset 共用的样式引擎（纯库，无 CLI）。

单一事实源 = 格式模板 JSON（schema v2）：longdoc_build（从 md 生成）、
docx_retypeset（把既有 docx 规范化）、longdoc_verify（读数对账）三件消费同一份
模板。本模块负责：

  - 模板 v2 的字段级校验与归一（validate_template / normalize_template /
    load_format_template / builtin_spec / TEMPLATE_SCHEMA_DOC）；
  - 具名样式体系构建（ensure_style_system：报告正文 / Heading1~5 / 题注族 /
    表格文字与表头 / 表格样式 / 报告插图 / 封面各行 / 目录 TOC1~N / 页眉页脚）；
  - 标题多级编号（apply_heading_numbering，1~5 层）与段落级摘出（unnumber_paragraph）；
  - 行内 <red>…</red> 红字切分（split_inline_runs）；
  - 表格样式应用与列宽签名匹配（apply_table_style / match_col_widths）；
  - 题注 SEQ 域（add_caption）与静态目录（add_toc_static，域收级数随 toc.levels）；
  - 三节版式与页码格式（setup_sections：封面节无页眉页脚 / 目录节罗马 /
    正文节阿拉伯；w:pgNumType 在 CT_SectPr 里的位置=pgMar/pgBorders 之后、cols 之前）；
  - docProps 清理（clear_core_props）。

**零漂移纪律**：模板没写 v2 新块的归一规格与 v1 完全一致、只多出空/缺省的新键；
生成器只建「规格里出现过的块」对应的样式——旧模板的产物逐部件不变（唯一例外
docProps/core.xml 清 python-docx 残留，有意为之）。

蓝本：黄甲《报告排版规范化》styles_def.py（2026-12-31 实测版，只读参考）——
样式 id（ReportBody/TableText/FigCaption/TblCaption/TblNote/FigImage/TOC1~N/
Cover*/ReportTable）、tblStylePr firstRow 条件、TOC 点线制表位对齐版心右缘、
页眉下框线形态照它学；项目耦合项（文档属性内容、附录表补题注）不搬。
"""
import json
import re

from docx.enum.section import WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor, Twips

FALLBACK_FONT = "宋体"

# 模板预设：字体 / 标题色 / 标题字体 / 表头底色。
# 通用 = 宋体 + 深蓝标题；公文 = 仿宋正文 + 黑体标题（黑色）；
# 报告 = 微软雅黑 + 蓝标题；合同 = 宋体 + 黑色标题；
# 标书 = 宋体正文 + 黑体黑标题 + 章标题另起页 + 页眉下框线 + 封面五要素
# （2026-11-21 反馈 P0-2：中文标书口径——微软雅黑直接改变页数口径（实测
# 472→419 页），字体是投标显性指标；标题黑、章另起页、页眉带框线）。
TEMPLATES = {
    "通用": {"font": "宋体", "heading": (0x1F, 0x38, 0x64), "headingFont": "", "fill": "D5E8F0"},
    "公文": {"font": "仿宋", "heading": (0, 0, 0), "headingFont": "黑体", "fill": "F2F2F2"},
    "报告": {"font": "微软雅黑", "heading": (0x2E, 0x74, 0xB5), "headingFont": "", "fill": "DCE6F1"},
    "合同": {"font": "宋体", "heading": (0, 0, 0), "headingFont": "", "fill": "F2F2F2"},
    "标书": {"font": "宋体", "heading": (0, 0, 0), "headingFont": "黑体", "fill": "F2F2F2"},
    # 技术方案两档与「报告（规范字号版）」的版式参数在 BUILTIN_TEMPLATES；
    # 这里只放标题色/字体兜底。
    "技术方案（正式）": {"font": "宋体", "heading": (0, 0, 0), "headingFont": "黑体", "fill": "E8EEF5"},
    "技术方案（精简）": {"font": "宋体", "heading": (0, 0, 0), "headingFont": "黑体", "fill": "EEF2F6"},
    "报告（规范字号版）": {"font": "宋体", "heading": (0, 0, 0), "headingFont": "黑体", "fill": "D9E2F3"},
}

# 标题多级编号（2026-11-24：编号从标题字面文本改为 WPS/Word 原生多级列表——
# Heading 样式层挂 numPr 链接 multilevel abstractNum，WPS 里插删章节编号
# 自动重排；解析时剥标题字面前缀，渲染外观不变（lvlText 同款）。None=不挂自动
# 编号：公文走 GB/T 9704 字面口径（一、/（一）/1. 是规范的一部分，不联动）。
_NUM_STD = ["第%1章", "%1.%2", "%1.%2.%3"]
# 内置版式档（2026-12-24 太化南厂基坑支护实测反馈 2.1；2027-01-02 schema v2 增
# 「报告（规范字号版）」）。BUILTIN_TEMPLATES 是 normalize_template 的缺省层，
# 单一事实源；登记模板写 "base": "<名>" 即可只改个别项。
#   技术方案（正式）：宋体五号 10.5pt / 1.25 行距 / 黑体黑标题 16-13-11pt /
#     章另起页 / 页边距 2.2-2.1-2.2-2.2cm（A4 版心宽 16.6cm）/ 表头浅蓝灰 /
#     图片满版心——专项方案、可研、技术报告。
#   技术方案（精简）：10pt / 1.08 / 14-11.5-10pt / 章不另起页 / 边距 1.6cm——
#     内部讨论稿。
#   报告（规范字号版）：数值取自黄甲 styles_def.py（2026-12-31 实测版）——
#     宋体+TNR 小四 12pt / 1.5 行距 / 首行缩进 2 字符 / 两端对齐；H1~H5 黑体
#     16/14/12/10.5/10.5（H5 宋体）加粗、段前 12/12/10/8/6、段后 12/6/4/3/3；
#     五层编号、摘要/目录/参考文献/致谢/附录不编号；题注黑体+TNR 小五 9 居中
#     （图题段前 3 段后 12、表题段前 9 段后 3 且 keepNext）；表注宋体 9 色
#     262626；表格宋体+TNR 9 / 行距 1.08 / 上下外框 1.5pt 黑、左右外框与内线
#     0.5pt（内线灰 595959）/ 首行底纹 D9E2F3 加粗下边线 1pt / 边距 40/85tw /
#     vAlign 居中；插图段前 6 段后 2 居中 keepNext、图组间隙 0.25cm；目录收
#     1~4 级、五号 10.5（一级加粗）、每级缩进 0.74cm；三节版式（封面无页眉页脚 /
#     目录 upperRoman / 正文 decimal 从 1 起、页脚「第 {page} 页」）；页眉宋体
#     9 灰 595959 右对齐 + 0.5pt 下框线 A6A6A6；封面 黑体 24/18 + 宋体 15 加粗/14
#     （蓝本 CoverType 26 的「报告类型」行本生成器不渲染，subtitle 取 CoverDraft
#     18 一档）；A4、边距 2.4/2.2/2.5/2.3、图满版心。
BUILTIN_TEMPLATES = {
    "技术方案（正式）": {
        "font": "宋体", "fontSize": 10.5, "lineSpacing": 1.25, "pageSize": "A4",
        "marginsCm": [2.2, 2.1, 2.2, 2.2], "tableFill": "E8EEF5",
        "coverStyle": "standard", "headerBorder": False, "imageWidth": "text",
        "headings": {
            "1": {"font": "黑体", "size": 16, "bold": True, "color": "000000", "pageBreakBefore": True, "spaceBefore": 0, "spaceAfter": 12},
            "2": {"font": "黑体", "size": 13, "bold": True, "color": "000000", "spaceBefore": 10, "spaceAfter": 4},
            "3": {"font": "黑体", "size": 11, "bold": True, "color": "000000", "spaceBefore": 6, "spaceAfter": 2},
        },
    },
    "技术方案（精简）": {
        "font": "宋体", "fontSize": 10, "lineSpacing": 1.08, "pageSize": "A4",
        "marginsCm": [1.6, 1.5, 1.8, 1.8], "tableFill": "EEF2F6",
        "coverStyle": "standard", "headerBorder": False, "imageWidth": "text",
        "headings": {
            "1": {"font": "黑体", "size": 14, "bold": True, "color": "000000", "pageBreakBefore": False, "spaceBefore": 8, "spaceAfter": 4},
            "2": {"font": "黑体", "size": 11.5, "bold": True, "color": "000000", "spaceBefore": 6, "spaceAfter": 2},
            "3": {"font": "黑体", "size": 10, "bold": True, "color": "000000", "spaceBefore": 3, "spaceAfter": 1},
        },
    },
    "报告（规范字号版）": {
        "font": "宋体", "fontLatin": "Times New Roman", "fontSize": 12, "lineSpacing": 1.5,
        "pageSize": "A4", "marginsCm": [2.4, 2.2, 2.5, 2.3], "tableFill": "D9E2F3",
        "coverStyle": "standard", "headerBorder": {"sz": 4, "color": "A6A6A6"}, "imageWidth": "text",
        "headings": {
            "1": {"font": "黑体", "size": 16, "bold": True, "color": "000000", "pageBreakBefore": False, "spaceBefore": 12, "spaceAfter": 12},
            "2": {"font": "黑体", "size": 14, "bold": True, "color": "000000", "spaceBefore": 12, "spaceAfter": 6},
            "3": {"font": "黑体", "size": 12, "bold": True, "color": "000000", "spaceBefore": 10, "spaceAfter": 4},
            "4": {"font": "黑体", "size": 10.5, "bold": True, "color": "000000", "spaceBefore": 8, "spaceAfter": 3},
            "5": {"font": "宋体", "size": 10.5, "bold": True, "color": "000000", "spaceBefore": 6, "spaceAfter": 3},
        },
        "numbering": {
            "levels": ["第%1章", "%1.%2", "%1.%2.%3", "%1.%2.%3.%4", "%1.%2.%3.%4.%5"],
            "unnumbered": ["摘要", "目录", "参考文献", "致谢", "附录"],
        },
        "body": {"size": 12, "font": "宋体", "fontLatin": "Times New Roman",
                 "firstLineIndentChars": 2, "align": "both", "spaceBefore": 0, "spaceAfter": 0},
        "tableNote": {"font": "宋体", "size": 9, "color": "262626", "spaceBefore": 3, "spaceAfter": 9},
        "table": {"styleName": "报告表格", "font": "宋体", "fontLatin": "Times New Roman",
                  "fontSize": 9, "lineSpacing": 1.08, "headerBold": True, "headerAlign": "center",
                  "cellAlign": "left", "vAlign": "center", "cellPadding": [40, 85, 40, 85],
                  "borders": {"top": [12, "000000"], "bottom": [12, "000000"],
                              "left": [4, "000000"], "right": [4, "000000"],
                              "insideH": [4, "595959"], "insideV": [4, "595959"]},
                  "headerBottomBorder": [8, "000000"], "headerFill": "D9E2F3",
                  "cantSplit": True, "keepTogetherRows": 15},
        "figure": {"spaceBefore": 6, "spaceAfter": 2, "groupGapCm": 0.25},
        "toc": {"levels": 4, "size": 10.5, "font": "宋体", "boldLevel1": True,
                "indentPerLevelCm": 0.74, "title": "目 录", "titleFont": "黑体", "titleSize": 16},
        "sections": {"cover": {"header": False, "footer": False},
                     "toc": {"pageNumbers": "upperRoman", "restart": True},
                     "body": {"pageNumbers": "decimal", "restart": True, "footer": "第 {page} 页"}},
        "cover": {"title": {"font": "黑体", "size": 24, "bold": True},
                  "subtitle": {"font": "黑体", "size": 18, "bold": False},
                  "author": {"font": "宋体", "size": 15, "bold": True},
                  "date": {"font": "宋体", "size": 14, "bold": False},
                  "showDate": True},
        "header": {"size": 9, "color": "595959", "align": "right", "font": "宋体"},
        "footer": {"size": 9, "color": "595959", "align": "center", "font": "宋体"},
    },
}

HEADING_NUMBERING = {
    "通用": _NUM_STD,
    "报告": _NUM_STD,
    "合同": _NUM_STD,
    "标书": _NUM_STD,
    "技术方案（正式）": _NUM_STD,
    "技术方案（精简）": _NUM_STD,
    "报告（规范字号版）": _NUM_STD,
    "公文": None,
}

# 标题字面编号前缀（与 Go 侧 longdocStripHeadingNumber 同源镜像；
# 顺序即剥离优先级，循环最多两遍吃「第1章 1.1」）。裸数字空格层（「1 概述」）
# 单列并带语义后过滤——「2026 年度」「12 月进度」这类以数字开头的非编号标题
# 不许误剥（Go RE2 无先行断言，两边都用「剥后看首字」实现）。
HEADING_PREFIX_RES = [
    re.compile(r"^第\s*[0-9０-９一二三四五六七八九十百]+\s*[章篇部]\s*"),
    re.compile(r"^[0-9０-９]+(?:\s*[.、]\s*[0-9０-９]+)+\s+"),
    re.compile(r"^[0-9０-９]+(?:\s*[.、]\s*[0-9０-９]+)*[、]\s*"),
    re.compile(r"^[（(]\s*[0-9０-９一二三四五六七八九十]+\s*[)）]\s*"),
    re.compile(r"^[一二三四五六七八九十百]+\s*[、.]\s*"),
]
_HEADING_BARE_NUM_RE = re.compile(r"^[0-9０-９]{1,3}\s+")
# 裸数字后接这些字=日期/量纲/序次语义，不剥（「2026 年度工作计划」「12 月进度」）。
_HEADING_BARE_NUM_KEEP = set("年月日号度第周")


def strip_heading_number(text):
    """剥标题字面编号前缀，只留纯题名（题注/正文不动——联动编号只在标题层）。"""
    for _ in range(2):
        t = text
        for rx in HEADING_PREFIX_RES:
            m = rx.match(t)
            if m:
                t = t[m.end():]
                break
        else:
            m = _HEADING_BARE_NUM_RE.match(t)
            if m and m.end() < len(t) and t[m.end()] not in _HEADING_BARE_NUM_KEEP:
                t = t[m.end():]
        if t == text:
            break
        text = t
    return text.strip()


def set_run_font(run, name, size, bold=False, color=None):
    run.font.name = name
    run.font.size = Pt(size)
    run.font.bold = bold
    if color:
        run.font.color.rgb = RGBColor(*color)
    # East-Asian font must be set explicitly or Chinese renders in the fallback face
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.append(rFonts)
    rFonts.set(qn("w:ascii"), name)
    rFonts.set(qn("w:hAnsi"), name)
    rFonts.set(qn("w:eastAsia"), name)


def _add_text_run(p, text, font, size, bold=False, color=None):
    """按模式补 run：font=None（样式层模式）→ 素 run，只带红字颜色；否则直接
    格式（旧路径）。红字 FF0000 在两种模式下都落 run 颜色（占位红字要显眼）。"""
    r = p.add_run(text)
    if font is not None:
        set_run_font(r, font, size, bold=bold, color=color)
    elif color is not None:
        r.font.color.rgb = RGBColor(*color)
    return r


def add_field(paragraph, instr):
    """Insert a Word field (e.g. PAGE) into a paragraph."""
    r = paragraph.add_run()
    fldChar1 = OxmlElement("w:fldChar")
    fldChar1.set(qn("w:fldCharType"), "begin")
    instrText = OxmlElement("w:instrText")
    instrText.set(qn("xml:space"), "preserve")
    instrText.text = instr
    fldChar2 = OxmlElement("w:fldChar")
    fldChar2.set(qn("w:fldCharType"), "end")
    r._r.append(fldChar1)
    r._r.append(instrText)
    r._r.append(fldChar2)
    return r


# numPr 在 pPr 里的合法后继（CT_PPr 序；插错位 WPS 可能拒读）。
_PPR_NUMPR_SUCCESSORS = (
    "w:suppressLineNumbers", "w:pBdr", "w:shd", "w:tabs", "w:suppressAutoHyphens",
    "w:kinsoku", "w:wordWrap", "w:overflowPunct", "w:topLinePunct", "w:autoSpaceDE",
    "w:autoSpaceDN", "w:bidi", "w:adjustRightInd", "w:snapToGrid", "w:spacing",
    "w:ind", "w:contextualSpacing", "w:mirrorIndents", "w:suppressOverlap", "w:jc",
    "w:textDirection", "w:textAlignment", "w:textboxTightWrap", "w:outlineLvl",
    "w:divId", "w:cnfStyle", "w:rPr", "w:sectPr", "w:pPrChange",
)


def _make_numpr(ilvl, num_id):
    numpr = OxmlElement("w:numPr")
    il = OxmlElement("w:ilvl")
    il.set(qn("w:val"), str(ilvl))
    numpr.append(il)
    ni = OxmlElement("w:numId")
    ni.set(qn("w:val"), str(num_id))
    numpr.append(ni)
    return numpr


# Heading 样式级挂多级编号：multilevel abstractNum（lvl 内 pStyle 链接对应
# 标题样式——这正是 Word/WPS「链接到标题的多级列表」的存储形态）+ 样式 numPr。
# 层内元素顺序按 CT_Lvl 序：start, numFmt, pStyle, suff, lvlText, lvlJc, pPr, rPr。
# 2027-01-02 schema v2：层数随编号格式数组（1~5 层，style_ids 按层数取 Heading1..N）；
# 返修 #3：样式层模式给每层 lvl 写 rPr（rFonts/加粗/字号随该级标题），让「第1章」
# 「1.1」编号标签与标题同字体——v1 调用方不传 heading_styles、产物逐字节不变。
def _xml_attr(v):
    """模板字符串进 XML 属性值：校验只保证是字符串，带引号/& 的名字要转义。"""
    return '"' + str(v).replace("&", "&amp;").replace("<", "&lt;").replace('"', "&quot;") + '"'


def apply_heading_numbering(doc, fmts, heading_styles=None, font_latin=None):
    if not fmts or len(fmts) > 5:
        fmts = list(fmts or [])[:5]
    numbering = doc.part.numbering_part.element
    abs_ids = [int(e.get(qn("w:abstractNumId"))) for e in numbering.findall(qn("w:abstractNum"))]
    num_ids = [int(e.get(qn("w:numId"))) for e in numbering.findall(qn("w:num"))]
    abs_id = (max(abs_ids) if abs_ids else -1) + 1
    num_id = (max(num_ids) if num_ids else 0) + 1
    absnum = OxmlElement("w:abstractNum")
    absnum.set(qn("w:abstractNumId"), str(abs_id))
    mlt = OxmlElement("w:multiLevelType")
    mlt.set(qn("w:val"), "multilevel")
    absnum.append(mlt)
    style_ids = ["Heading%d" % (lvl + 1) for lvl in range(len(fmts))]
    for lvl in range(len(fmts)):
        el = OxmlElement("w:lvl")
        el.set(qn("w:ilvl"), str(lvl))
        start = OxmlElement("w:start")
        start.set(qn("w:val"), "1")
        el.append(start)
        fmt = OxmlElement("w:numFmt")
        fmt.set(qn("w:val"), "decimal")
        el.append(fmt)
        pst = OxmlElement("w:pStyle")
        pst.set(qn("w:val"), style_ids[lvl])
        el.append(pst)
        suff = OxmlElement("w:suff")
        suff.set(qn("w:val"), "space")
        el.append(suff)
        txt = OxmlElement("w:lvlText")
        txt.set(qn("w:val"), fmts[lvl])
        el.append(txt)
        jc = OxmlElement("w:lvlJc")
        jc.set(qn("w:val"), "left")
        el.append(jc)
        if heading_styles:
            # 编号标签的字体随该级标题（CT_Lvl 序：rPr 在 lvlJc 之后）。字体名进 XML
            # 属性前转义——模板校验只保证它是字符串，带引号/& 的名字不能撑坏 numbering.xml。
            hs = heading_styles[lvl + 1]
            latin = font_latin or hs["font"]
            sz_half = int(round(float(hs["size"]) * 2))
            el.append(parse_xml(
                '<w:rPr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
                '<w:rFonts w:ascii=%s w:hAnsi=%s w:eastAsia=%s w:cs=%s/>%s'
                '<w:sz w:val="%d"/><w:szCs w:val="%d"/></w:rPr>'
                % (_xml_attr(latin), _xml_attr(latin), _xml_attr(hs["font"]), _xml_attr(latin),
                   ('<w:b/><w:bCs/>' if hs["bold"] else '') + '<w:i w:val="0"/><w:iCs w:val="0"/>',
                    sz_half, sz_half)))
        absnum.append(el)
    # abstractNum 必须全部位于 num 之前（CT_Numbering 序）。
    nums = numbering.findall(qn("w:num"))
    if nums:
        nums[0].addprevious(absnum)
    else:
        numbering.append(absnum)
    num = OxmlElement("w:num")
    num.set(qn("w:numId"), str(num_id))
    aref = OxmlElement("w:abstractNumId")
    aref.set(qn("w:val"), str(abs_id))
    num.append(aref)
    numbering.append(num)
    for lvl in range(len(fmts)):
        st = _heading_style_ref(doc, lvl + 1)  # 样式名查找；pStyle 链接用 styleId
        ppr = st.element.get_or_add_pPr()
        ppr.insert_element_before(_make_numpr(lvl, num_id), *_PPR_NUMPR_SUCCESSORS)
    return num_id


def _heading_style_ref(doc, lvl):
    """Heading N 样式引用：默认模板带 Heading 1~9 在册（真解释器核过），直接取；
    裸文档缺时按 Word 内置形态补（styleId HeadingN、w:name 小写 heading N）。"""
    name = "Heading %d" % lvl
    try:
        return doc.styles[name]
    except KeyError:
        st = doc.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
        st.element.set(qn("w:styleId"), "Heading%d" % lvl)
        nm = st.element.find(qn("w:name"))
        if nm is not None:
            nm.set(qn("w:val"), "heading %d" % lvl)
        return st


# 段落级 numId=0 覆写：把该段落从编号序列摘出（整册大标题 / unnumbered 命中的
# 标题在册但不编号——unnumbered 的下级标题同口径，章计数器不前进）。
def unnumber_paragraph(p):
    ppr = p._p.get_or_add_pPr()
    ppr.insert_element_before(_make_numpr(0, 0), *_PPR_NUMPR_SUCCESSORS)


# 单结果域（fldSimple）：缓存值=构建期实况，WPS/Word 打开或 F9 时重算。
def add_field_simple(paragraph, instr, cached, font, size, bold=False):
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), instr)
    run = paragraph.add_run(cached)
    if font is not None:
        set_run_font(run, font, size, bold=bold)
    fld.append(run._r)
    paragraph._p.append(fld)
    return fld


_BOOKMARK_SEQ = [100]


def bookmark_start(p, name):
    """书签起点：落 pPr 之后（段落内容最前）。配对 bookmark_end 在标签 run
    群之后调用——REF 域回显只吞编号标签，不吞题名。"""
    bid = _BOOKMARK_SEQ[0]
    _BOOKMARK_SEQ[0] += 1
    bs = OxmlElement("w:bookmarkStart")
    bs.set(qn("w:id"), str(bid))
    bs.set(qn("w:name"), name)
    ppr = p._p.find(qn("w:pPr"))
    p._p.insert(list(p._p).index(ppr) + 1 if ppr is not None else 0, bs)
    return bid


def bookmark_end(p, bid):
    be = OxmlElement("w:bookmarkEnd")
    be.set(qn("w:id"), str(bid))
    p._p.append(be)


def caption_key(b):
    return f"{b['kind']}{b['chap']}-{b['seq']}"


def caption_bookmark_name(b):
    # 书签名禁连字符；首字母须为字母（下划线前缀同 Word _Ref 习惯）。
    return f"_Gaea{b['kind']}{b['chap']}_{b['seq']}"


def add_caption(doc, b, font, size, caption_marks, caption_style=None, style_id=None):
    """题注：章内序=SEQ 域且**序列名编码章号**（SEQ 图2——按章独立计数，不用
    \\s 1 重启开关：LO 无视该开关会连排成 图2-2，实测坑）。WPS/Word 里插删
    图表 F9 同章重排；章号=字面缓存值。书签只套编号标签，供正文 REF 域回显。
    模板可给 caption={font,size,bold,center} 定题注形态；v2 样式层模式给
    style_id（FigCaption/TblCaption）——段落走具名样式、run 不带直接格式。
    行内 <red> 不切（题注是编号标签+题名，不占位）。"""
    # JSON spec 直给的 caption 块里 chap/seq 可能是数字（Markdown 解析来的恒为
    # 字符串）——归一，免得 add_run 拿到 int 抛 TypeError。
    b = dict(b, chap=str(b.get("chap", "")), seq=str(b.get("seq", "")), suffix=str(b.get("suffix") or ""))
    p = doc.add_paragraph()
    if style_id is not None:
        p.style = style_id
        cfont = csize = None  # 样式层：run 不带直接格式
        cbold = False
    else:
        if caption_style and caption_style.get("center"):
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        cfont = (caption_style or {}).get("font") or font
        csize = (caption_style or {}).get("size") or size
        cbold = bool((caption_style or {}).get("bold", False))
    name = (caption_marks or {}).get(caption_key(b))
    if not name:
        _add_text_run(p, f"{b['kind']}{b['chap']}-{b['seq']}{b['suffix']} {b['title']}", cfont, csize, bold=cbold)
        return p
    bid = bookmark_start(p, name)
    _add_text_run(p, f"{b['kind']}{b['chap']}-", cfont, csize, bold=cbold)
    add_field_simple(p, f"SEQ {b['kind']}{b['chap']} \\* ARABIC", b["seq"], cfont, csize, bold=cbold)
    if b["suffix"]:
        _add_text_run(p, b["suffix"], cfont, csize, bold=cbold)
    bookmark_end(p, bid)
    _add_text_run(p, " " + b["title"], cfont, csize, bold=cbold)
    return p


def find_style_by_id(doc, style_id):
    """按 styleId 找样式（python-docx 的 doc.styles[名] 走 BabelFish 名字映射，
    自建样式按 id 取更稳）。不在返回 None。"""
    if not style_id:
        return None
    for st in doc.styles:
        try:
            if st.style_id == style_id:
                return st
        except Exception:
            continue
    return None


def _add_para_style(doc, style_id, name, based_on=None, next_id=None):
    """新建段落自定义样式（w:customStyle），钉 styleId；basedOn/next 萰 XML
    （python-docx 的 add_style 不给这两口）。已存在按 id 取回。"""
    st = find_style_by_id(doc, style_id)
    if st is not None:
        return st
    st = doc.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
    st.element.set(qn("w:styleId"), style_id)
    el = st.element
    name_el = el.find(qn("w:name"))
    pos = list(el).index(name_el) + 1 if name_el is not None else 0
    if based_on:
        bo = OxmlElement("w:basedOn")
        bo.set(qn("w:val"), based_on)
        el.insert(pos, bo)
        pos += 1
    if next_id:
        nx = OxmlElement("w:next")
        nx.set(qn("w:val"), next_id)
        el.insert(pos, nx)
    return st


def _style_rfonts(st, font, font_latin=None, set_cs=True, drop_theme=False):
    """样式层东亚/西文字体：eastAsia=font，ascii/hAnsi=fontLatin 或 font；
    cs（complex script）默认同写——Heading 1~3 的 v1 兼容路径传 set_cs=False
    （v1 的 apply_heading_styles 不写 cs，零漂移要求逐属性一致）。
    drop_theme（返修 #3）：删掉 rFonts 上的四个 *Theme 属性——默认模板 Heading N
    的 rFonts 同时带 asciiTheme/eastAsiaTheme/hAnsiTheme/cstheme，Word/WPS/
    LibreOffice 都是**主题属性优先**；样式层模式 run 不带直接格式，不删就全落回
    主题字体（活体实测渲染成 MS-Gothic+Calibri 混排）。v1 模式不删（黄金件的
    主题属性原样保留）。"""
    rPr = st.element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    latin = font_latin or font
    rFonts.set(qn("w:ascii"), latin)
    rFonts.set(qn("w:hAnsi"), latin)
    rFonts.set(qn("w:eastAsia"), font)
    if set_cs:
        rFonts.set(qn("w:cs"), latin)
    if drop_theme:
        for a in ("w:asciiTheme", "w:eastAsiaTheme", "w:hAnsiTheme", "w:cstheme"):
            if rFonts.get(qn(a)) is not None:
                del rFonts.attrib[qn(a)]


def _style_first_line_chars(st, chars, size_pt):
    """首行缩进按字符数：w:firstLineChars（1/100 字符）+ w:firstLine（twips 兜底）。"""
    pf = st.paragraph_format
    pf.first_line_indent = Pt(size_pt * chars)
    ind = st.element.get_or_add_pPr().find(qn("w:ind"))
    if ind is not None:
        ind.set(qn("w:firstLineChars"), str(int(chars * 100)))


def _style_ppr_flags(st, keep_next=False, keep_lines=False, outline=None):
    ppr = st.element.get_or_add_pPr()
    if keep_next and ppr.find(qn("w:keepNext")) is None:
        ppr.insert(0, OxmlElement("w:keepNext"))
    if keep_lines and ppr.find(qn("w:keepLines")) is None:
        kn = ppr.find(qn("w:keepNext"))
        ppr.insert(list(ppr).index(kn) + 1 if kn is not None else 0, OxmlElement("w:keepLines"))
    if outline is not None and ppr.find(qn("w:outlineLvl")) is None:
        ol = OxmlElement("w:outlineLvl")
        ol.set(qn("w:val"), str(outline))
        ppr.insert_element_before(ol, "w:divId", "w:cnfStyle", "w:rPr", "w:sectPr", "w:pPrChange")


def split_inline_runs(text):
    """切 <red>…</red> 红字片段 → ([(片段, 颜色或 None)], 是否未闭合)。
    颜色=FF0000 的 (255,0,0) 元组。未闭合的 <red> 按普通文本原样保留（含字面
    标记），unclosed=True 由调用方记 WARNINGS。REF 域逻辑在切出的各片段里照旧
    叠加（先切红字、再做图/表引用域）。"""
    out = []
    unclosed = False
    pos = 0
    while True:
        i = text.find("<red>", pos)
        if i < 0:
            if pos < len(text):
                out.append((text[pos:], None))
            break
        j = text.find("</red>", i + 5)
        if j < 0:
            unclosed = True
            if pos < len(text):
                out.append((text[pos:], None))
            break
        if i > pos:
            out.append((text[pos:i], None))
        out.append((text[i + 5:j], (255, 0, 0)))
        pos = j + 6
    return out, unclosed


def text_width_twips(spec):
    """版心宽（twips）= 页宽 − 左右页边距（按模板规格算，样式制表位/列宽用）。"""
    page_w = 12240 if (spec or {}).get("pageSize") == "Letter" else 11906
    m = (spec or {}).get("marginsCm") or [2.54, 2.54, 3.17, 3.17]
    return page_w - int(Cm(m[2]).twips) - int(Cm(m[3]).twips)


# ── 表格样式与列宽签名 ───────────────────────────────────────────────────────

def match_col_widths(header, table_cfg):
    """列宽签名匹配：colWidths 条目的 header（各列 trim 后全等序列）与表头命中
    → cm 列表；未命中（或 cm 数目与列数不符）→ None（调用方照内容权重自动分配
    并记 warning）。签名=表头各列 trim 后全等——列序/列数/文字任一不同即不命中。"""
    if not isinstance(header, (list, tuple)):
        return None
    want = [str(x).strip() for x in header]
    for item in (table_cfg or {}).get("colWidths") or []:
        sig = [str(x).strip() for x in (item.get("header") or [])]
        cms = item.get("cm") or []
        if sig == want and isinstance(cms, (list, tuple)) and len(cms) == len(want):
            try:
                return [float(x) for x in cms]
            except (TypeError, ValueError):
                continue
    return None


def _edge_xml(tag, spec):
    """一条 tblBorders 边：spec=[八分之一磅, 颜色]。"""
    sz, color = int(spec[0]), str(spec[1])
    return '<w:%s w:val="single" w:sz="%d" w:space="0" w:color="%s"/>' % (tag, sz, color)


def _table_style_xml(style_id, name, cfg):
    """表格样式（table style）XML：tblBorders/tblCellMar + tblStylePr firstRow
    （底纹/加粗/下边线按 cfg；首行条件由表格 tblLook firstRow 开关点亮）。
    形态照黄甲 styles_def.py 的 ReportTable（元素序按 CT_Style：name/basedOn/
    uiPriority/qFormat/pPr/rPr/tblPr/tblStylePr）。"""
    sz_half = int(round(cfg["fontSize"] * 2))
    line = int(round(cfg["lineSpacing"] * 240))
    latin = cfg.get("fontLatin") or cfg["font"]
    borders = cfg.get("borders") or {}
    edges = "".join(_edge_xml(t, borders[t]) for t in
                    ("top", "left", "bottom", "right", "insideH", "insideV") if t in borders)
    pad = cfg.get("cellPadding") or [40, 85, 40, 85]
    cellmar = "".join('<w:%s w:w="%d" w:type="dxa"/>' % (t, v) for t, v in
                      zip(("top", "left", "bottom", "right"), pad))
    cond_rpr, cond_tcpr = "", ""
    if cfg.get("headerBold"):
        cond_rpr += "<w:b/><w:bCs/>"
    tc_bits = ""
    if cfg.get("headerFill"):
        tc_bits += '<w:shd w:val="clear" w:color="auto" w:fill="%s"/>' % cfg["headerFill"]
    if cfg.get("headerBottomBorder"):
        tc_bits += "<w:tcBorders>%s</w:tcBorders>" % _edge_xml("bottom", cfg["headerBottomBorder"])
    if tc_bits:
        cond_tcpr = "<w:tcPr>%s</w:tcPr>" % tc_bits
    cond = ("<w:tblStylePr w:type=\"firstRow\"><w:rPr>%s</w:rPr>%s</w:tblStylePr>"
            % (cond_rpr, cond_tcpr)) if (cond_rpr or cond_tcpr) else ""
    return (
        '<w:style xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
        'w:type="table" w:customStyle="1" w:styleId="%s">'
        '<w:name w:val="%s"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="59"/><w:qFormat/>'
        '<w:pPr><w:spacing w:before="20" w:after="20" w:line="%d" w:lineRule="auto"/></w:pPr>'
        '<w:rPr><w:rFonts w:ascii="%s" w:hAnsi="%s" w:eastAsia="%s" w:cs="%s"/>'
        '<w:color w:val="000000"/><w:sz w:val="%d"/><w:szCs w:val="%d"/></w:rPr>'
        '<w:tblPr>%s<w:tblCellMar>%s</w:tblCellMar></w:tblPr>%s</w:style>'
        % (style_id, name, line, latin, latin, cfg["font"], latin,
           sz_half, sz_half,
           ("<w:tblBorders>%s</w:tblBorders>" % edges) if edges else "",
           cellmar, cond)
    )


def apply_table_style(table, table_cfg, table_style=None):
    """把模板 table 块落到一张表上（ensure_style_system 建好样式后逐表调用）：
    挂表格样式、tblLook firstRow 开（tblStylePr firstRow 条件才生效）、单元格
    段落样式（表头 TableHeader / 数据 TableText）与 vAlign。table_cfg=None 不动。"""
    if not table_cfg:
        return
    if table_style is not None:
        table.style = table_style
    # tblLook firstRow 显式开（python-docx 新表缺省已是 1——真解释器核过，钉住
    # 防上游模板变化让首行条件失效）。
    tbl_pr = table._tbl.tblPr
    look = tbl_pr.find(qn("w:tblLook"))
    if look is None:
        look = OxmlElement("w:tblLook")
        tbl_pr.append(look)
    look.set(qn("w:firstRow"), "1")
    # 单元格竖直对齐（vAlign 缺省 center）。
    va = {"top": WD_CELL_VERTICAL_ALIGNMENT.TOP,
          "center": WD_CELL_VERTICAL_ALIGNMENT.CENTER,
          "bottom": WD_CELL_VERTICAL_ALIGNMENT.BOTTOM}.get(table_cfg.get("vAlign") or "center")
    if va is not None:
        for row in table.rows:
            for cell in row.cells:
                cell.vertical_alignment = va


# ── 具名样式体系 ─────────────────────────────────────────────────────────────

def _heading_synthesized(spec):
    """四/五级标题缺省（模板没写 headings."4"/"5" 时才填——显式定义过的键不动）：
    按三级字号递减出缺省（floor 9pt），解析层 ####→4 级、#####→5 级是恒等式，
    缺省只管样式形态。"""
    defined = set(str(l) for l in (spec.get("headingsRaw") or {}))
    hs3 = spec["headingStyles"][3]
    if "4" not in defined:
        spec["headingStyles"][4] = {
            "font": hs3["font"], "size": max(9.0, float(hs3["size"]) - 1.0), "bold": hs3["bold"],
            "color": hs3["color"], "pageBreakBefore": False,
            "spaceBefore": max(0.0, float(hs3["spaceBefore"]) - 2.0),
            "spaceAfter": max(0.0, float(hs3["spaceAfter"]) - 1.0),
        }
    if "5" not in defined:
        spec["headingStyles"][5] = {
            "font": hs3["font"], "size": max(9.0, float(hs3["size"]) - 2.0), "bold": hs3["bold"],
            "color": hs3["color"], "pageBreakBefore": False,
            "spaceBefore": max(0.0, float(hs3["spaceBefore"]) - 4.0),
            "spaceAfter": max(0.0, float(hs3["spaceAfter"]) - 2.0),
        }


def _configure_heading_style(doc, lvl, hs, styled, font_latin):
    """配置 Heading N 样式：1~3 级恒配（v1 apply_heading_styles 同款操作序——
    font/size/bold/color/rFonts + pageBreakBefore），4~5 级只在模板定义或文档
    用到时配（零漂移：不用 #### 的旧模板 styles.xml 不多出 Heading4/5 改动）。
    styled（样式层模式）加：段前段后进样式、keepNext/keepLines、outlineLvl、
    next=ReportBody——run 不再带直接格式。"""
    st = _heading_style_ref(doc, lvl)
    st.font.name = hs["font"]
    st.font.size = Pt(hs["size"])
    st.font.bold = hs["bold"]
    st.font.color.rgb = RGBColor(*hs["color"])
    # cs 属性只在样式层模式写（v1 apply_heading_styles 不写 cs——零漂移逐属性一致）。
    # 主题字体属性只在样式层模式删（返修 #3：run 不带直接格式时主题属性会压过
    # 显式字体）；v1 模式黄金件的主题属性原样保留（零漂移逐属性一致）。
    _style_rfonts(st, hs["font"], font_latin, set_cs=styled, drop_theme=styled)
    if hs["pageBreakBefore"]:
        st.paragraph_format.page_break_before = True
    if styled:
        st.paragraph_format.space_before = Pt(hs["spaceBefore"])
        st.paragraph_format.space_after = Pt(hs["spaceAfter"])
        # 内置 Heading 4 带斜体（Word 缺省形态）：样式层模式 run 不带直接格式，
        # 不显式关掉四/五级标题就连编号标签一起斜体（2027-01-02 真渲染活体审出）。
        st.font.italic = False
        _style_ppr_flags(st, keep_next=True, keep_lines=True, outline=lvl - 1)
        nx = st.element.find(qn("w:next"))
        if nx is None:
            nx = OxmlElement("w:next")
            # w:next 的位置：w:name/w:basedOn 之后（CT_Style 序）。
            anchor = st.element.find(qn("w:basedOn")) or st.element.find(qn("w:name"))
            st.element.insert(list(st.element).index(anchor) + 1 if anchor is not None else 0, nx)
        nx.set(qn("w:val"), "ReportBody")
    return st


def ensure_style_system(doc, spec, used_heading_levels=()):
    """按归一规格建/改具名样式，返回样式上下文（供生成器渲染与 retypeset 复用）。

    **只建「规格里出现过的块」对应的样式**（旧模板不写新块 → 不建新样式，这是
    零漂移的保证）；Heading 1~3 恒配（v1 行为），4~5 级只在模板定义或文档用到
    （used_heading_levels）时配。

    返回 dict：
      styled        bool  是否进入了样式层模式（任一 v2 版式块在场）
      styles        dict  角色 → python-docx 样式对象或 None
                          （body/tableText/tableHeader/table/tblNote/figCaption/
                           tblCaption/figure/tocHeading/toc[1..5]/coverTitle/
                           coverSubtitle/coverAuthor/coverDate/header/footer）
      blocks        dict  归一后的各块配置（body/table/tableNote/figure/toc/
                           sections/cover/header/footer，None=未写）
      font/fontSize 西文/东亚字体与正文字号（样式层回退用）
      textWidthTwips int  版心宽（TOC 点线制表位对齐版心右缘）
      tocLevels     int   目录收级数（toc 块缺省 2）
    """
    blocks = {k: spec.get(k) for k in
              ("body", "table", "tableNote", "figure", "toc", "sections", "cover",
               "header", "footer")}
    styled = any(v is not None for v in blocks.values())
    ctx = {
        "styled": styled,
        "styles": {},
        "blocks": blocks,
        "font": spec.get("font") or FALLBACK_FONT,
        "fontSize": float(spec.get("fontSize") or 12),
        "fontLatin": spec.get("fontLatin") or "",
        "textWidthTwips": text_width_twips(spec),
        "tocLevels": 2,
    }
    styles = ctx["styles"]

    # ── Heading 1~5（1~3 恒配；4~5 按需）──
    defined = set(str(lvl) for lvl in (spec.get("headingsRaw") or {}))
    for lvl in (1, 2, 3):
        _configure_heading_style(doc, lvl, spec["headingStyles"][lvl], styled, ctx["fontLatin"])
    if "4" in defined or 4 in used_heading_levels or "5" in defined or 5 in used_heading_levels:
        for lvl in (4, 5):
            _configure_heading_style(doc, lvl, spec["headingStyles"][lvl], styled, ctx["fontLatin"])

    if not styled:
        return ctx

    font, flatin, size = ctx["font"], ctx["fontLatin"], ctx["fontSize"]

    # ── 报告正文（body）──
    if blocks["body"]:
        b = blocks["body"]
        st = _add_para_style(doc, "ReportBody", "报告正文", based_on="Normal", next_id="ReportBody")
        st.font.size = Pt(b["size"])
        _style_rfonts(st, b["font"], b.get("fontLatin"))
        pf = st.paragraph_format
        pf.space_before = Pt(b["spaceBefore"])
        pf.space_after = Pt(b["spaceAfter"])
        pf.line_spacing = float(spec.get("lineSpacing") or 1.5)
        pf.alignment = {"both": WD_ALIGN_PARAGRAPH.JUSTIFY, "left": WD_ALIGN_PARAGRAPH.LEFT,
                        "center": WD_ALIGN_PARAGRAPH.CENTER}.get(b["align"] or "both",
                                                                 WD_ALIGN_PARAGRAPH.JUSTIFY)
        if b["firstLineIndentChars"]:
            _style_first_line_chars(st, b["firstLineIndentChars"], b["size"])
        styles["body"] = st

    # ── 表注（tableNote）──
    if blocks["tableNote"]:
        tn = blocks["tableNote"]
        st = _add_para_style(doc, "TblNote", "表注", based_on="Normal", next_id="ReportBody")
        st.font.size = Pt(tn["size"])
        st.font.color.rgb = RGBColor(*(tn["color"] if isinstance(tn["color"], (list, tuple))
                                       else _hex_tuple(tn["color"])))
        _style_rfonts(st, tn["font"], None)
        pf = st.paragraph_format
        pf.space_before = Pt(tn["spaceBefore"])
        pf.space_after = Pt(tn["spaceAfter"])
        pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
        styles["tblNote"] = st

    # ── 表格族（table）：表格样式 + 表格文字/表头段落样式 ──
    if blocks["table"]:
        tc = blocks["table"]
        # 段落样式先行（表格样式 firstRow 条件的 rPr 是补充，不是替代——格内段落
        # 仍要走 TableText/TableHeader 才有行距与对齐）。
        stt = _add_para_style(doc, "TableText", "表格文字", based_on="Normal", next_id="TableText")
        stt.font.size = Pt(tc["fontSize"])
        _style_rfonts(stt, tc["font"], tc.get("fontLatin"))
        pft = stt.paragraph_format
        pft.space_before = Pt(1)
        pft.space_after = Pt(1)
        pft.line_spacing = float(tc["lineSpacing"])
        pft.alignment = {"left": WD_ALIGN_PARAGRAPH.LEFT, "center": WD_ALIGN_PARAGRAPH.CENTER,
                         "right": WD_ALIGN_PARAGRAPH.RIGHT}.get(tc["cellAlign"] or "left",
                                                                WD_ALIGN_PARAGRAPH.LEFT)
        styles["tableText"] = stt
        sth = _add_para_style(doc, "TableHeader", "表格表头", based_on="TableText", next_id="TableText")
        sth.font.bold = bool(tc["headerBold"])
        pfh = sth.paragraph_format
        pfh.alignment = {"left": WD_ALIGN_PARAGRAPH.LEFT, "center": WD_ALIGN_PARAGRAPH.CENTER,
                         "right": WD_ALIGN_PARAGRAPH.RIGHT}.get(tc["headerAlign"] or "center",
                                                                WD_ALIGN_PARAGRAPH.CENTER)
        _style_ppr_flags(sth, keep_next=True)
        styles["tableHeader"] = sth
        # 表格样式（table style）：tblBorders/tblCellMar/tblStylePr firstRow。
        # styleId 恒用稳定拉丁 id（蓝本 ReportTable；中文名只作 w:name——Word 样式
        # 窗格显示名），styleName 里的 ASCII 词才是 id 的变化来源。
        raw_name = tc.get("styleName") or "报告表格"
        sid = re.sub(r"\s+", "", raw_name)
        if not sid or not all(ord(c) < 128 for c in sid):
            sid = "ReportTable"
        doc.styles.element.append(parse_xml(_table_style_xml(sid, raw_name, tc)))
        styles["table"] = find_style_by_id(doc, sid)

    # ── 题注族：Caption 基样式 + 图题注/表题注 ──
    if blocks["figure"] or blocks["table"]:
        cap_cfg = spec.get("caption") or {}
        stc = doc.styles["Caption"]  # 默认模板在册（真解释器核过）
        stc.font.size = Pt((cap_cfg.get("size") or 9))
        _style_rfonts(stc, cap_cfg.get("font") or "黑体", flatin)
        # 内置 Caption 自带主题蓝 4F81BD（Word 2007 缺省）与加粗——样式层模式 run
        # 不带直接格式，不压掉题注就渲染成蓝字（2027-01-02 真渲染活体审出）；
        # 颜色恒黑、加粗随模板 caption.bold、斜体恒关。
        stc.font.color.rgb = RGBColor(0, 0, 0)
        stc.font.bold = bool(cap_cfg.get("bold", False))
        stc.font.italic = False
        stc.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
        fig = _add_para_style(doc, "FigCaption", "图题注", based_on="Caption", next_id="ReportBody")
        fig.paragraph_format.space_before = Pt(3)   # 图题段前 3 / 段后 12（蓝本实测口径）
        fig.paragraph_format.space_after = Pt(12)
        styles["figCaption"] = fig
        tbl = _add_para_style(doc, "TblCaption", "表题注", based_on="Caption", next_id="Normal")
        tbl.paragraph_format.space_before = Pt(9)   # 表题段前 9 / 段后 3 且与表同页
        tbl.paragraph_format.space_after = Pt(3)
        _style_ppr_flags(tbl, keep_next=True)
        styles["tblCaption"] = tbl

    # ── 报告插图（figure）──
    if blocks["figure"]:
        fg = blocks["figure"]
        stf = _add_para_style(doc, "FigImage", "报告插图", based_on="Normal", next_id="FigCaption")
        stf.paragraph_format.space_before = Pt(fg["spaceBefore"])
        stf.paragraph_format.space_after = Pt(fg["spaceAfter"])
        stf.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
        _style_ppr_flags(stf, keep_next=True, keep_lines=True)
        styles["figure"] = stf

    # ── 目录：TOCHeading + TOC1~N（点线制表位对齐版心右缘）──
    toc = blocks["toc"]
    if toc:
        levels = max(1, min(5, int(toc["levels"])))
        ctx["tocLevels"] = levels
        sth = doc.styles["TOC Heading"]  # 默认模板在册（真解释器核过）
        sth.font.size = Pt(toc["titleSize"])
        _style_rfonts(sth, toc["titleFont"], flatin)
        sth.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
        # 返修 #2：默认模板的 TOC Heading basedOn=Heading1，编号开时它继承一级
        # 编号——渲染成「第1章 目 录」且吃掉章号（正文首章变第2章、目录页码
        # 全错位）。样式层 numId=0 摘出；段落层在 add_toc_static 再双保险。
        sth_ppr = sth.element.get_or_add_pPr()
        if sth_ppr.find(qn("w:numPr")) is None:
            sth_ppr.insert_element_before(_make_numpr(0, 0), *_PPR_NUMPR_SUCCESSORS)
        styles["tocHeading"] = sth
        tab_pos = ctx["textWidthTwips"]
        for lv in range(1, levels + 1):
            st = _add_para_style(doc, "TOC%d" % lv, "toc %d" % lv, based_on="Normal", next_id="Normal")
            st.font.size = Pt(toc["size"])
            st.font.bold = bool(toc["boldLevel1"]) and lv == 1
            _style_rfonts(st, toc["font"], flatin)
            pf = st.paragraph_format
            pf.left_indent = Cm(float(toc["indentPerLevelCm"]) * (lv - 1))
            pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
            pf.tab_stops.add_tab_stop(Twips(tab_pos), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
            styles["toc%d" % lv] = st

    # ── 封面各行（cover）──
    if blocks["cover"]:
        cv = blocks["cover"]
        for role, sid, nm, fallback in (
            ("title", "CoverTitle", "封面·标题", ("黑体", 24, True)),
            ("subtitle", "CoverSubtitle", "封面·副题", ("黑体", 18, False)),
            ("author", "CoverAuthor", "封面·署名", (font, 15, True)),
            ("date", "CoverDate", "封面·日期", (font, 14, False)),
        ):
            line = cv.get(role) or {}
            st = _add_para_style(doc, sid, nm, based_on="Normal", next_id="Normal")
            st.font.size = Pt(line.get("size") or fallback[1])
            st.font.bold = bool(line.get("bold", fallback[2]))
            _style_rfonts(st, line.get("font") or fallback[0], flatin)
            st.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
            styles["cover%s%s" % (role[0].upper(), role[1:])] = st

    # ── 页眉页脚样式（header / footer）──
    for role, sid_cfg in (("header", blocks["header"]), ("footer", blocks["footer"])):
        if not sid_cfg:
            continue
        st = doc.styles[role.capitalize()]  # Header/Footer 默认模板在册
        st.font.size = Pt(sid_cfg["size"])
        st.font.color.rgb = RGBColor(*_hex_tuple(sid_cfg["color"]))
        _style_rfonts(st, sid_cfg["font"] or font, flatin)
        st.paragraph_format.alignment = {"left": WD_ALIGN_PARAGRAPH.LEFT,
                                         "center": WD_ALIGN_PARAGRAPH.CENTER,
                                         "right": WD_ALIGN_PARAGRAPH.RIGHT}.get(
            sid_cfg["align"] or "center", WD_ALIGN_PARAGRAPH.CENTER)
        if role == "header":
            hb = spec.get("headerBorder")
            if hb:
                sz, color = (6, "000000") if hb is True else (int(hb.get("sz", 6)), str(hb.get("color", "000000")))
                ppr = st.element.get_or_add_pPr()
                pBdr = OxmlElement("w:pBdr")
                bottom = OxmlElement("w:bottom")
                bottom.set(qn("w:val"), "single")
                bottom.set(qn("w:sz"), str(sz))
                bottom.set(qn("w:space"), "1")
                bottom.set(qn("w:color"), color)
                pBdr.append(bottom)
                ppr.insert(0, pBdr)
        styles[role] = st
    return ctx


def _hex_tuple(v):
    """6 位十六进制颜色 → (r, g, b)（样式构建用；校验已保证形态）。"""
    v = str(v).strip().lstrip("#")
    return (int(v[0:2], 16), int(v[2:4], 16), int(v[4:6], 16))


# ── 三节版式与页码 ───────────────────────────────────────────────────────────

# pgNumType 在 CT_SectPr 里的合法后继（位置=pgMar/pgBorders 之后、cols 之前；
# 插错位 Word/WPS 可能拒读）。
_SECTPR_PGNUM_SUCCESSORS = (
    "w:cols", "w:formProt", "w:vAlign", "w:noEndnote", "w:titlePg", "w:textDirection",
    "w:bidi", "w:rtlGutter", "w:docGrid", "w:printerSettings", "w:sectPrChange",
)


def _set_pgnum(sec, fmt, restart):
    """节页码格式（w:pgNumType）：fmt ∈ upperRoman/lowerRoman/decimal/none；
    restart=True 时 start=1。fmt 空/none 也要写 fmt 属性（目录节「无页码」口径）。"""
    if not fmt:
        return
    sect_pr = sec._sectPr
    pgnum = sect_pr.find(qn("w:pgNumType"))
    if pgnum is None:
        pgnum = OxmlElement("w:pgNumType")
        sect_pr.insert_element_before(pgnum, *_SECTPR_PGNUM_SUCCESSORS)
    pgnum.set(qn("w:fmt"), fmt)
    if restart:
        pgnum.set(qn("w:start"), "1")


def write_header_footer(sec, header_text, footer_text, font, size, header_border=False,
                        header_cfg=None, footer_cfg=None, styles=None, first_section=True):
    """节页眉页脚。styles 给出对应样式（样式层模式）→ 段落走 Header/Footer 具名
    样式、run 素（框线由样式携带）；否则 v1 直接格式口径逐字保留（正文字号−2、
    灰 606060、居中；headerBorder=True 时 6/黑 下框线，对象形态用其 sz/color）。
    footer 支持 {page} 占位（PAGE 域）；footer_text=""（空串）且走样式层 = 裸
    PAGE 域（目录节页码，形态随节 pgNumType）；footer_text=None 不写页脚。

    first_section=False（返修 #1，分节路径）：doc.add_section() 的新节不带
    headerReference/footerReference，python-docx 的 sec.footer.paragraphs[0]
    会**回落到前一节的部件**（_get_or_add_definition）——目录/正文节的页码就
    写进了封面节那一份（活体：封面页脚「1第 1 页」、两节共用一份 [PAGE][第 ]
    [PAGE][ 页]）。写哪一节先让哪一节拥有自己的部件（is_linked_to_previous
    置 False 建新部件）；首节本就无前节，不碰——v1 单节路径逐字节不变。"""
    if header_text:
        if not first_section and sec.header.is_linked_to_previous:
            sec.header.is_linked_to_previous = False
        p = sec.header.paragraphs[0]
        hstyle = (styles or {}).get("header")
        if hstyle is not None:
            p.style = hstyle
            _add_text_run(p, header_text, None, None)
        else:
            hcfg = header_cfg or {}
            hsz = hcfg.get("size") or size - 2
            hcolor = _hex_tuple(hcfg.get("color") or "606060")
            hfont = hcfg.get("font") or font
            halign = hcfg.get("align")
            p.alignment = {"left": WD_ALIGN_PARAGRAPH.LEFT, "center": WD_ALIGN_PARAGRAPH.CENTER,
                           "right": WD_ALIGN_PARAGRAPH.RIGHT}.get(halign or "center",
                                                                  WD_ALIGN_PARAGRAPH.CENTER)
            _add_text_run(p, header_text, hfont, hsz, color=hcolor)
            hb = header_border
            if hb:
                if hb is True:
                    sz, color = 6, "000000"
                else:
                    sz, color = int(hb.get("sz", 6)), str(hb.get("color", "000000"))
                pPr = p._p.get_or_add_pPr()
                pBdr = OxmlElement("w:pBdr")
                bottom = OxmlElement("w:bottom")
                bottom.set(qn("w:val"), "single")
                bottom.set(qn("w:sz"), str(sz))
                bottom.set(qn("w:space"), "1")
                bottom.set(qn("w:color"), color)
                pBdr.append(bottom)
                pPr.append(pBdr)
    if footer_text is not None:
        if not first_section and sec.footer.is_linked_to_previous:
            sec.footer.is_linked_to_previous = False
        p = sec.footer.paragraphs[0]
        fstyle = (styles or {}).get("footer")
        if fstyle is not None:
            p.style = fstyle
            if footer_text:
                for kind, val in _page_field_split(footer_text):
                    if kind == "text":
                        _add_text_run(p, val, None, None)
                    else:
                        add_field(p, "PAGE")
            else:
                add_field(p, "PAGE")  # 裸页码：目录节，形态随节 pgNumType
        elif footer_text:
            fcfg = footer_cfg or {}
            fsz = fcfg.get("size") or size - 2
            fcolor = _hex_tuple(fcfg.get("color") or "606060")
            ffont = fcfg.get("font") or font
            falign = fcfg.get("align")
            p.alignment = {"left": WD_ALIGN_PARAGRAPH.LEFT, "center": WD_ALIGN_PARAGRAPH.CENTER,
                           "right": WD_ALIGN_PARAGRAPH.RIGHT}.get(falign or "center",
                                                                  WD_ALIGN_PARAGRAPH.CENTER)
            if "{page}" in footer_text:
                before, after = footer_text.split("{page}", 1)
                if before:
                    _add_text_run(p, before, ffont, fsz, color=fcolor)
                add_field(p, "PAGE")
                if after:
                    _add_text_run(p, after, ffont, fsz, color=fcolor)
            else:
                _add_text_run(p, footer_text, ffont, fsz, color=fcolor)


def _hdr_border_direct(p, header_cfg, styled):
    """headerBorder 对象形态 {sz, color} 且走直接格式（无 Header 样式）时落框线。"""
    if styled or not isinstance(header_cfg, dict):
        return
    pPr = p._p.get_or_add_pPr()
    pBdr = pPr.find(qn("w:pBdr"))
    if pBdr is None:
        pBdr = OxmlElement("w:pBdr")
        pPr.insert(0, pBdr)
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), str(int(header_cfg.get("sz", 6))))
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), str(header_cfg.get("color", "000000")))
    pBdr.append(bottom)


def _page_field_split(text):
    """footer 文本按 {page} 切成 [("text", 前段), ("page", None), ("text", 后段)]。"""
    if "{page}" not in text:
        return [("text", text)]
    before, after = text.split("{page}", 1)
    out = []
    if before:
        out.append(("text", before))
    out.append(("page", None))
    if after:
        out.append(("text", after))
    return out


def setup_sections(doc, spec, has_cover, has_toc, style_ctx=None, header_text=""):
    """三节版式控制器：sections 块 + 封面 + 目录都齐备才生效；否则返回 None
    （调用方走单节旧路径）。生效时返回 {"after_cover": fn, "after_toc": fn}——
    封面/目录内容渲染完各调一次，用分节符（next page）替代原来的 page break，
    避免多出空白页；节内页码与页眉页脚按 sections 配置写。

    封面节：无页眉页脚（从不写入）。目录节：页眉 + 裸 PAGE 域页脚（罗马形态随
    pgNumType）。正文节：页眉 + sections.body.footer 模板（缺省「第 {page} 页」）。"""
    cfg = spec.get("sections") if isinstance(spec, dict) else None
    if not cfg or not (has_cover and has_toc):
        return None
    styles = (style_ctx or {}).get("styles") or {}
    blocks = (style_ctx or {}).get("blocks") or {}
    font = (style_ctx or {}).get("font") or FALLBACK_FONT
    size = (style_ctx or {}).get("fontSize") or 12
    toc_cfg = cfg.get("toc") or {}
    body_cfg = cfg.get("body") or {}
    body_footer = body_cfg.get("footer")
    if body_footer in (None, ""):
        body_footer = "第 {page} 页"

    def after_cover():
        sec = doc.add_section(WD_SECTION.NEW_PAGE)
        # 目录节页眉：与正文同文字（页眉随 header_text；封面节从未写过页眉，
        # add_section 不继承内容——各节页眉页脚显式写）。非首节先断链接
        # （返修 #1：不断链 python-docx 会回落前一节的部件，页码全串到封面节）。
        if header_text:
            write_header_footer(sec, header_text, None, font, size,
                                header_border=spec.get("headerBorder") or False,
                                header_cfg=blocks.get("header"), styles=styles,
                                first_section=False)
        _set_pgnum(sec, toc_cfg.get("pageNumbers") or "upperRoman",
                   bool(toc_cfg.get("restart", True)))
        # 目录节页脚：裸页码（""=只放 PAGE 域，罗马形态随节 fmt 显示）。
        write_header_footer(sec, "", "", font, size, styles=styles,
                            first_section=False)
        return sec

    def after_toc():
        sec = doc.add_section(WD_SECTION.NEW_PAGE)
        if header_text:
            write_header_footer(sec, header_text, None, font, size,
                                header_border=spec.get("headerBorder") or False,
                                header_cfg=blocks.get("header"), styles=styles,
                                first_section=False)
        write_header_footer(sec, "", body_footer, font, size,
                            footer_cfg=blocks.get("footer"),
                            styles=styles, first_section=False)
        _set_pgnum(sec, body_cfg.get("pageNumbers") or "decimal",
                   bool(body_cfg.get("restart", True)))
        return sec

    return {"after_cover": after_cover, "after_toc": after_toc}


# ── docProps ────────────────────────────────────────────────────────────────

def clear_core_props(doc, metadata=None):
    """清 python-docx 的 docProps 残留：author / last_modified_by = "python-docx"
    与默认模板烤在 core.xml 里的 dc:description = "generated by python-docx"
    （python-docx 暴露为 comments，真解释器核过）；metadata 块有则写
    title/subject/creator/keywords/description。无论模板写不写 metadata 都要调用
    （v2 纪律：交付物不再带 python-docx 水印出厂）。"""
    cp = doc.core_properties
    if (cp.author or "") == "python-docx":
        cp.author = ""
    if (cp.last_modified_by or "") == "python-docx":
        cp.last_modified_by = ""
    # dc:description 在 python-docx 里暴露为 comments（真解释器核过——没有
    # description 属性），默认模板烤的值就是 "generated by python-docx"。
    if (cp.comments or "") == "generated by python-docx":
        cp.comments = ""
    if metadata:
        for key in ("title", "subject", "creator", "keywords", "description"):
            v = metadata.get(key)
            if v:
                setattr(cp, key, str(v))


# ── 静态目录（TOC 域带实测缓存）与条目编号 ──────────────────────────────────

def _fld_char_run(p, ftype):
    r = p.add_run()
    fc = OxmlElement("w:fldChar")
    fc.set(qn("w:fldCharType"), ftype)
    r._r.append(fc)


def _fld_instr_run(p, instr):
    r = p.add_run()
    it = OxmlElement("w:instrText")
    it.set(qn("xml:space"), "preserve")
    it.text = instr
    r._r.append(it)


def decorate_toc_entries(entries, fmts, title, unnumbered=None):
    """静态目录条目编号与正文多级编号同源计算：剥字面前缀、按计数器重新拼编号
    （编号引擎渲染什么，目录就写什么）。文档标题条目不带编号（正文里它也不
    编号）。v2：unnumbered 前缀命中的 H1 及其后直到下一个「被编号的 H1」之前的
    所有下级条目都不编号、保留字面（不剥前缀），章计数器不前进；编号层级随
    fmts（1~5 层），层级不足的条目沿用剥前缀后的字面（B7）。"""
    if not fmts or not entries:
        return entries
    prefixes = [str(p) for p in (unnumbered or [])]
    title_key = strip_heading_number((title or "").strip())
    counters = [0, 0, 0, 0, 0]
    title_done = False
    current_unnumbered = False
    out = []
    for e in entries:
        e = dict(e)
        lvl = int(e.get("level") or 1)
        raw = str(e.get("text", "")).strip()
        stripped = strip_heading_number(raw)
        is_title = False
        unnum = False
        if lvl == 1:
            if stripped == title_key and not title_done:
                is_title = True
                title_done = True
                current_unnumbered = False  # 标题单条摘出，不向后传播
            elif prefixes and any(stripped.startswith(p) for p in prefixes):
                unnum = True
                current_unnumbered = True
            else:
                current_unnumbered = False
        else:
            unnum = current_unnumbered
        numbered = not (is_title or unnum)
        if numbered and 1 <= lvl <= len(fmts):
            counters[lvl - 1] += 1
            for k in range(lvl, 5):
                counters[k] = 0
            text = fmts[lvl - 1]
            for k in range(lvl):
                text = text.replace("%%%d" % (k + 1), str(counters[k]))
            text = text + " " + stripped
        elif unnum:
            # unnumbered 命中的 H1 及其后下级：保留字面（不剥前缀——正文里也是字面）。
            text = raw
        else:
            # 文档标题条目与层级不足的条目：沿用剥前缀后的字面（v1 同款）。
            text = stripped
        e["text"] = text
        out.append(e)
    return out


# 目录=TOC 域带实测缓存（2026-11-24 联动化）：复杂域跨段——首条目段携带
# begin/instr/separate、末条目段携带 end，中间段落即域缓存结果。打开文档看到的
# 缓存=两遍法实测的真实条目+页码；WPS/Word 里 F9 或打印预览时域重算。
# v2：toc_cfg（toc 块归一配置）给出域收级数 N（\o "1-N"）与条目样式（TOC1~N，
# 点线制表位/缩进/字号由样式携带）；toc_cfg=None 时与 v1 逐字一致。
def add_toc_static(doc, entries, font, size, tab_at=None, toc_cfg=None, toc_styles=None,
                   page_break_after=True):
    if not entries:
        return
    toc_styles = toc_styles or {}
    levels = 2
    title_text, title_font, title_size = "目 录", font, size + 4
    entry_font, entry_size, bold_l1, indent_cm = font, size, True, 0.74
    if toc_cfg:
        levels = max(1, min(5, int(toc_cfg.get("levels") or 2)))
        title_text = toc_cfg.get("title") or "目 录"
        title_font = toc_cfg.get("titleFont") or font
        title_size = float(toc_cfg.get("titleSize") or (size + 4))
        entry_font = toc_cfg.get("font") or font
        entry_size = float(toc_cfg.get("size") or size)
        bold_l1 = bool(toc_cfg.get("boldLevel1", True))
        indent_cm = float(toc_cfg.get("indentPerLevelCm") or 0.74)
    p = doc.add_paragraph()
    th = toc_styles.get("tocHeading")
    if th is not None:
        p.style = th
        # 返修 #2 双保险：样式层已给 TOC Heading 摘出编号（numId=0），段落级再
        # 覆写一次——WPS 对样式层 numPr 继承链的处理有过差异，两层都钉住。
        unnumber_paragraph(p)
        _add_text_run(p, title_text, None, None)
    else:
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        _add_text_run(p, title_text, title_font, title_size, bold=True)
    last = len(entries) - 1
    # 页码右对齐位=版心右缘（tab_at=版心宽 EMU）。此前写死 15.0cm：宽边距模板里
    # 超出版心、窄边距模板里页码离右缘一大截（2026-12-24 太化南厂实测顺带）。
    if not tab_at or tab_at <= 0:
        tab_at = int(Cm(15.0))
    for i, e in enumerate(entries):
        p = doc.add_paragraph()
        lvl = int(e.get("level") or 1)
        st = toc_styles.get("toc%d" % min(lvl, levels))
        if st is not None:
            p.style = st
        else:
            if lvl >= 2:
                p.paragraph_format.left_indent = Cm(indent_cm * (lvl - 1))
            ts = p.paragraph_format.tab_stops
            ts.add_tab_stop(tab_at, WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
        # 域结构 run 在条目文本 run 之前（v1 逐字口径——首条目段携带
        # begin/instr/separate，末条目段携带 end）。
        if i == 0:
            _fld_char_run(p, "begin")
            _fld_instr_run(p, r'TOC \o "1-%d" \h \z \u' % levels)
            _fld_char_run(p, "separate")
        if st is not None:
            _add_text_run(p, str(e.get("text", "")) + "\t" + str(e.get("page", "—")), None, None)
        else:
            _add_text_run(p, str(e.get("text", "")) + "\t" + str(e.get("page", "—")),
                          entry_font, entry_size if lvl == 1 else entry_size - 0.5,
                          bold=(bold_l1 and lvl == 1))
        if i == last:
            _fld_char_run(p, "end")
    if page_break_after:
        doc.add_page_break()


# ── 模板 schema（v2）────────────────────────────────────────────────────────
# 登记模板=JSON 文件（格式参数一次性登记，方案编写直接引用，不再每次调格式）。
# 解析优先级由 Go 侧 resolveDocxTemplate 定（工作区 .gaea/templates/docx/ >
# 技能 format_templates/），python 只收 --template-file <绝对路径>。
# schema（v2，2027-01-02）：v1 全部字段照旧（缺省=现行行为），新增可选块
# body / tableNote / table / figure / toc / sections / cover / header / footer /
# metadata 与 fontLatin；numbering 增对象形态 {"levels": […≤5], "unnumbered": […]}；
# headings 扩到 "1"~"5"；headerBorder 增对象 {sz, color}。不写新块的模板归一
# 结果与 v1 完全一致（只多出空的新键）——旧模板产物零漂移。
_TEMPLATE_TOP_KEYS = {
    "base": "继承的内置模板名：通用/公文/报告/合同/标书/技术方案（正式）/技术方案（精简）/报告（规范字号版）",
    "description": "模板说明（文字，不参与排版）",
    "font": "正文字体名（东亚字体），如 宋体",
    "fontLatin": "西文字体（w:ascii / w:hAnsi），如 Times New Roman；缺省=与 font 同",
    "fontSize": "正文字号 pt（数字，6~30）",
    "lineSpacing": "行距倍数（数字，0.8~3）",
    "pageSize": "A4 或 Letter",
    "marginsCm": "页边距 [上, 下, 左, 右]——4 个数字的数组，单位 cm",
    "tableFill": "表头底色，6 位十六进制（不带 #），如 E8EEF5",
    "headings": "标题样式：{\"1\"~\"5\": {font, size, bold, color, pageBreakBefore, spaceBefore, spaceAfter}}（4/5 级缺省按三级字号递减）",
    "numbering": "false=字面 | 层级格式数组（≤5 层）| 对象 {\"levels\": [层级格式…≤5], \"unnumbered\": [不编号 H1 标题前缀，如 摘要/附录]}",
    "caption": "题注样式 {font, size, bold, center}",
    "coverStyle": "封面形态：standard（标题+副题+署名）或 bid（标书五要素）",
    "headerBorder": "页眉下框线：true（6/黑）| false | 对象 {sz (八分之一磅), color}",
    "headerText": "页眉缺省文字（调用传参优先）",
    "footerText": "页脚缺省文字（调用传参优先；可含 {page}）",
    "bid": "标书语义 true/false（封面/页眉/章另起页的缺省随标书）",
    "imageWidth": "插图宽度：text=满版心（放大以有效分辨率≥150ppi 为限）或 max=原生宽度、只在超版心时缩",
    "body": "正文样式块 {size, font, fontLatin, firstLineIndentChars (0~4 缺省2), align (both|left|center), spaceBefore, spaceAfter}——建「报告正文」样式（ReportBody），普通段落/列表/代码段以它为底",
    "tableNote": "表注块 {font, size (缺省正文字号−3), color (262626), spaceBefore (3), spaceAfter (9), prefixes ([\"注：\",\"注:\"])}——段首命中前缀的段落用表注样式",
    "table": "表格块 {styleName (报告表格), font, fontLatin, fontSize (9), lineSpacing (1.08), headerBold (true), headerAlign, cellAlign, vAlign, cellPadding [上,左,下,右] twips, borders {top,left,bottom,right,insideH,insideV: [八分之一磅,颜色]}, headerBottomBorder [8,\"000000\"], headerFill (取 tableFill), cantSplit (true), keepTogetherRows (15), colWidths: [{header: [表头各列], cm: [列宽]}]}——建表格样式与「表格文字」「表格表头」样式；colWidths 按表头各列文字序列全等匹配",
    "figure": "插图块 {spaceBefore (6), spaceAfter (2), groupGapCm (0.25)}——建「报告插图」样式（居中、与题注同页）；图组间隙",
    "toc": "目录块 {levels (2；1~5), size, font, boldLevel1 (true), indentPerLevelCm (0.74), title (\"目 录\"), titleFont, titleSize (正文字号+4)}——TOC 域收 levels 级、条目走 TOC1~N 样式（点线制表位对齐版心右缘）",
    "sections": "分节块 {cover:{header (false——封面节固定无页眉页脚，写 true 报错), footer (false——同)}, toc:{pageNumbers (upperRoman|lowerRoman|decimal|none), restart (true), footer}, body:{pageNumbers (decimal), restart (true), footer (\"第 {page} 页\")}}——封面+目录都生成时出三节版式；目录页码回填按显示页码",
    "cover": "封面块 {title/subtitle/author/date: {font, size, bold}, showDate (false)}——standard 封面各行走具名样式（Cover*）",
    "header": "页眉样式块 {size (正文字号−2), color (606060), align (center), font}",
    "footer": "页脚样式块 {size (正文字号−2), color (606060), align (center), font}",
    "metadata": "文档属性块 {title, subject, creator, keywords, description}——写 docProps/core.xml；不写也清 python-docx 残留",
}
_HEADING_KEYS = {
    "font": "字体名", "size": "字号 pt（数字）", "bold": "是否加粗（true/false）",
    "color": "颜色：6 位十六进制字符串或 [r, g, b]", "pageBreakBefore": "是否另起页（true/false）",
    "spaceBefore": "段前 pt（数字）", "spaceAfter": "段后 pt（数字）",
}
_CAPTION_KEYS = {"font": "字体名", "size": "字号 pt（数字）", "bold": "是否加粗（true/false）", "center": "是否居中（true/false）"}

# v2 新块的字段表（校验与归一的单一事实源）：字段名 → 形态标记。
_BLOCK_NUM = "num"
_BLOCK_STR = "str"
_BLOCK_BOOL = "bool"
_BLOCK_COLOR = "color"
_BLOCK_INT = "int"
_BLOCK_FIELD_TABLES = {
    "body": {
        "size": _BLOCK_NUM, "font": _BLOCK_STR, "fontLatin": _BLOCK_STR,
        "firstLineIndentChars": (0, 4), "align": ("both", "left", "center"),
        "spaceBefore": _BLOCK_NUM, "spaceAfter": _BLOCK_NUM,
    },
    "tableNote": {
        "font": _BLOCK_STR, "size": _BLOCK_NUM, "color": _BLOCK_COLOR,
        "spaceBefore": _BLOCK_NUM, "spaceAfter": _BLOCK_NUM, "prefixes": "strlist",
    },
    "table": {
        "styleName": _BLOCK_STR, "font": _BLOCK_STR, "fontLatin": _BLOCK_STR,
        "fontSize": _BLOCK_NUM, "lineSpacing": _BLOCK_NUM, "headerBold": _BLOCK_BOOL,
        "headerAlign": ("left", "center", "right"), "cellAlign": ("left", "center", "right"),
        "vAlign": ("top", "center", "bottom"), "cellPadding": "pad4",
        "borders": "borders", "headerBottomBorder": "edge",
        "headerFill": _BLOCK_COLOR, "cantSplit": _BLOCK_BOOL, "keepTogetherRows": _BLOCK_INT,
        "colWidths": "colwidths",
    },
    "figure": {
        "spaceBefore": _BLOCK_NUM, "spaceAfter": _BLOCK_NUM, "groupGapCm": (0, 3),
    },
    "toc": {
        "levels": (1, 5), "size": _BLOCK_NUM, "font": _BLOCK_STR, "boldLevel1": _BLOCK_BOOL,
        "indentPerLevelCm": _BLOCK_NUM, "title": _BLOCK_STR, "titleFont": _BLOCK_STR,
        "titleSize": _BLOCK_NUM,
    },
    "header": {
        "size": _BLOCK_NUM, "color": _BLOCK_COLOR, "align": ("left", "center", "right"),
        "font": _BLOCK_STR,
    },
    "footer": {
        "size": _BLOCK_NUM, "color": _BLOCK_COLOR, "align": ("left", "center", "right"),
        "font": _BLOCK_STR,
    },
    "metadata": {
        "title": _BLOCK_STR, "subject": _BLOCK_STR, "creator": _BLOCK_STR,
        "keywords": _BLOCK_STR, "description": _BLOCK_STR,
    },
}
# sections 是三层结构（cover/toc/body 各一套字段），单独列表。
_SECTIONS_SUB_FIELDS = {
    "cover": {"header": _BLOCK_BOOL, "footer": _BLOCK_BOOL},
    "toc": {"pageNumbers": ("upperRoman", "lowerRoman", "decimal", "none"),
            "restart": _BLOCK_BOOL, "footer": _BLOCK_STR},
    "body": {"pageNumbers": ("upperRoman", "lowerRoman", "decimal", "none"),
             "restart": _BLOCK_BOOL, "footer": _BLOCK_STR},
}
_COVER_LINE_FIELDS = {"font": _BLOCK_STR, "size": _BLOCK_NUM, "bold": _BLOCK_BOOL}


class TemplateError(Exception):
    """登记格式模板的字段级错误（人话消息，不带堆栈）。"""


def _is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _show(v):
    try:
        return json.dumps(v, ensure_ascii=False)
    except Exception:
        return repr(v)


def _color_ok(v):
    if isinstance(v, (list, tuple)):
        return len(v) == 3 and all(_is_num(x) and 0 <= x <= 255 for x in v)
    return isinstance(v, str) and re.fullmatch(r"#?[0-9A-Fa-f]{6}", v.strip()) is not None


def _validate_block_fields(path, block, fields, errs):
    """v2 新块的通用字段校验：未知字段点名、类型错误说人话（纪律与 v1 相同）。"""
    if not isinstance(block, dict):
        errs.append("%s：期望对象 {...}，收到 %s" % (path, _show(block)))
        return
    for k, v in block.items():
        want = fields.get(k)
        if want is None:
            errs.append("%s.%s：不认识的字段（写了也不生效）" % (path, k))
            continue
        if isinstance(want, tuple) and all(isinstance(x, str) for x in want):
            if v not in want:
                errs.append("%s.%s：只能是 %s，收到 %s" % (path, k, " / ".join(want), _show(v)))
        elif want == _BLOCK_NUM:
            if not _is_num(v):
                errs.append("%s.%s：期望数字，收到 %s" % (path, k, _show(v)))
        elif want == _BLOCK_STR:
            if not isinstance(v, str):
                errs.append("%s.%s：期望字符串，收到 %s" % (path, k, _show(v)))
        elif want == _BLOCK_BOOL:
            if not isinstance(v, bool):
                errs.append("%s.%s：期望 true/false，收到 %s" % (path, k, _show(v)))
        elif want == _BLOCK_COLOR:
            if not _color_ok(v):
                errs.append("%s.%s：期望 6 位十六进制颜色，收到 %s" % (path, k, _show(v)))
        elif isinstance(want, tuple):  # (下限, 上限) 数值区间
            if not (_is_num(v) and want[0] <= v <= want[1]):
                errs.append("%s.%s：期望 %g~%g 的数字，收到 %s" % (path, k, want[0], want[1], _show(v)))
        elif want == "strlist":
            if not (isinstance(v, list) and all(isinstance(x, str) and x.strip() for x in v)):
                errs.append("%s.%s：期望非空字符串数组，收到 %s" % (path, k, _show(v)))
        elif want == "pad4":
            if not (isinstance(v, list) and len(v) == 4 and all(_is_num(x) and 0 <= x <= 2000 for x in v)):
                errs.append("%s.%s：期望 4 个数字的数组 [上, 左, 下, 右]（twips，0~2000），收到 %s" % (path, k, _show(v)))
        elif want == "edge":
            if not (isinstance(v, (list, tuple)) and len(v) == 2 and _is_num(v[0]) and isinstance(v[1], str)):
                errs.append("%s.%s：期望 [八分之一磅, 颜色]（如 [8, \"000000\"]），收到 %s" % (path, k, _show(v)))
        elif want == "borders":
            if not isinstance(v, dict):
                errs.append("%s.%s：期望对象 {top,left,bottom,right,insideH,insideV: [八分之一磅, 颜色]}，收到 %s" % (path, k, _show(v)))
            else:
                for ek, ev in v.items():
                    if ek not in ("top", "left", "bottom", "right", "insideH", "insideV"):
                        errs.append("%s.%s.%s：不认识的边（六边：top/left/bottom/right/insideH/insideV）" % (path, k, ek))
                    elif not (isinstance(ev, (list, tuple)) and len(ev) == 2 and _is_num(ev[0])):
                        errs.append("%s.%s.%s：期望 [八分之一磅, 颜色]，收到 %s" % (path, k, ek, _show(ev)))
        elif want == "colwidths":
            if not isinstance(v, list):
                errs.append("%s.%s：期望数组 [{header: [表头各列], cm: [列宽 cm]}]，收到 %s" % (path, k, _show(v)))
            else:
                for j, item in enumerate(v):
                    if not isinstance(item, dict) or not isinstance(item.get("header"), list) or not isinstance(item.get("cm"), list):
                        errs.append("%s.%s[%d]：期望 {header: [...], cm: [...]}，收到 %s" % (path, k, j, _show(item)))
                    elif len(item.get("cm") or []) != len(item.get("header") or []):
                        errs.append("%s.%s[%d]：header 列数（%d）与 cm 数（%d）不一致" %
                                    (path, k, j, len(item.get("header") or []), len(item.get("cm") or [])))


def validate_template(raw):
    """登记格式模板的字段级校验，返回错误清单（空=通过）。类型错误指明期望类型，
    不认识的字段点名——不再等到 python-docx 深处抛堆栈。v2 新块逐字段同纪律。"""
    if not isinstance(raw, dict):
        return ["模板根必须是 JSON 对象，收到 %s" % _show(raw)[:60]]
    errs = []
    for k in raw:
        if k not in _TEMPLATE_TOP_KEYS:
            errs.append("%s：不认识的字段（写了也不生效）——支持的字段见 --print-schema" % k)
    base = raw.get("base")
    if base is not None and base not in TEMPLATES:
        errs.append("base：只能是内置模板名，收到 %s（可选：%s）" % (_show(base), " / ".join(TEMPLATES)))
    m = raw.get("marginsCm")
    if m is not None and not (isinstance(m, list) and len(m) == 4 and all(_is_num(x) and 0.5 <= x <= 5 for x in m)):
        errs.append("marginsCm：期望 4 个数字的数组 [上, 下, 左, 右]（单位 cm，如 [2.2, 2.1, 2.2, 2.2]），收到 %s" % _show(m))
    for k, lo, hi in (("fontSize", 6, 30), ("lineSpacing", 0.8, 3)):
        v = raw.get(k)
        if v is not None and not (_is_num(v) and lo <= v <= hi):
            errs.append("%s：期望 %g~%g 的数字，收到 %s" % (k, lo, hi, _show(v)))
    for k, want in (("pageSize", ("A4", "Letter")), ("coverStyle", ("standard", "bid")), ("imageWidth", ("text", "max"))):
        v = raw.get(k)
        if v is not None and v not in want:
            errs.append("%s：只能是 %s，收到 %s" % (k, " / ".join(want), _show(v)))
    for k in ("headerBorder", "bid"):
        v = raw.get(k)
        if v is not None and not isinstance(v, bool) and not (k == "headerBorder" and isinstance(v, dict)):
            errs.append("%s：期望 true/false%s，收到 %s" % (k, " 或对象 {sz, color}" if k == "headerBorder" else "", _show(v)))
    hb = raw.get("headerBorder")
    if isinstance(hb, dict):
        for k in hb:
            if k not in ("sz", "color"):
                errs.append("headerBorder.%s：不认识的字段（只认 sz/color）" % k)
        if "sz" in hb and not _is_num(hb["sz"]):
            errs.append("headerBorder.sz：期望数字（八分之一磅，如 6），收到 %s" % _show(hb["sz"]))
        if "color" in hb and not isinstance(hb["color"], str):
            errs.append("headerBorder.color：期望颜色字符串，收到 %s" % _show(hb["color"]))
    for k in ("font", "headingFont", "fontLatin", "tableFill", "headerText", "footerText"):
        v = raw.get(k)
        if v is not None and not isinstance(v, str):
            errs.append("%s：期望字符串，收到 %s" % (k, _show(v)))
    if not _color_ok(raw.get("tableFill", "D5E8F0")):
        errs.append("tableFill：期望 6 位十六进制颜色（如 E8EEF5），收到 %s" % _show(raw.get("tableFill")))
    n = raw.get("numbering")
    if n is not None and n is not False:
        if isinstance(n, dict):
            for k in n:
                if k not in ("levels", "unnumbered"):
                    errs.append("numbering.%s：不认识的字段（对象形态只认 levels/unnumbered）" % k)
            lv = n.get("levels")
            if lv is not None and not (isinstance(lv, list) and 1 <= len(lv) <= 5 and all(isinstance(x, str) and x.strip() for x in lv)):
                errs.append("numbering.levels：期望 1~5 个层级格式字符串的数组（如 [\"第%1章\", \"%1.%2\"]），收到 %s" % _show(lv))
            un = n.get("unnumbered")
            if un is not None and not (isinstance(un, list) and all(isinstance(x, str) and x.strip() for x in un)):
                errs.append("numbering.unnumbered：期望非空字符串数组（H1 标题前缀，如 [\"摘要\", \"附录\"]），收到 %s" % _show(un))
        elif not (isinstance(n, list) and 1 <= len(n) <= 5 and all(isinstance(x, str) and x.strip() for x in n)):
            errs.append("numbering：期望 false、1~5 个层级格式字符串的数组、或对象 {\"levels\": [...], \"unnumbered\": [...]}，收到 %s" % _show(n))
    for k in ("font", "headerText", "footerText"):
        v = raw.get(k)
        if isinstance(v, str) and not v.strip():
            errs.append("%s：空串——不想要这个字段就删掉它" % k)
    hs = raw.get("headings")
    if hs is not None:
        if not isinstance(hs, dict):
            errs.append("headings：期望对象 {\"1\": {...}, ..., \"5\": {...}}，收到 %s" % _show(hs))
        else:
            for lvl, d in hs.items():
                if str(lvl) not in ("1", "2", "3", "4", "5"):
                    errs.append("headings.%s：层级键只能是 \"1\"~\"5\"（字符串）" % _show(lvl))
                    continue
                if not isinstance(d, dict):
                    errs.append("headings.%s：期望对象，收到 %s" % (lvl, _show(d)))
                    continue
                for fk, fv in d.items():
                    if fk not in _HEADING_KEYS:
                        errs.append("headings.%s.%s：不认识的字段（写了也不生效；字号字段名是 size）" % (lvl, fk))
                    elif fk in ("size", "spaceBefore", "spaceAfter"):
                        if not _is_num(fv):
                            errs.append("headings.%s.%s：期望数字（%s），收到 %s" % (lvl, fk, _HEADING_KEYS[fk], _show(fv)))
                    elif fk in ("bold", "pageBreakBefore"):
                        if not isinstance(fv, bool):
                            errs.append("headings.%s.%s：期望 true/false，收到 %s" % (lvl, fk, _show(fv)))
                    elif fk == "color":
                        if not _color_ok(fv):
                            errs.append("headings.%s.color：期望 6 位十六进制或 [r, g, b]，收到 %s" % (lvl, _show(fv)))
                    elif not isinstance(fv, str):
                        errs.append("headings.%s.%s：期望字符串，收到 %s" % (lvl, fk, _show(fv)))
    cap = raw.get("caption")
    if cap is not None:
        if not isinstance(cap, dict):
            errs.append("caption：期望对象 {font, size, bold, center}，收到 %s" % _show(cap))
        else:
            for fk, fv in cap.items():
                if fk not in _CAPTION_KEYS:
                    errs.append("caption.%s：不认识的字段（写了也不生效）" % fk)
                elif fk == "size":
                    if not _is_num(fv):
                        errs.append("caption.size：期望数字（字号 pt），收到 %s" % _show(fv))
                elif fk in ("bold", "center"):
                    if not isinstance(fv, bool):
                        errs.append("caption.%s：期望 true/false，收到 %s" % (fk, _show(fv)))
                elif not isinstance(fv, str):
                    errs.append("caption.%s：期望字符串，收到 %s" % (fk, _show(fv)))
    # v2 新块。
    for key in ("body", "tableNote", "table", "figure", "toc", "header", "footer", "metadata"):
        if raw.get(key) is not None:
            _validate_block_fields(key, raw[key], _BLOCK_FIELD_TABLES[key], errs)
    if raw.get("sections") is not None:
        sec = raw["sections"]
        if not isinstance(sec, dict):
            errs.append("sections：期望对象 {cover, toc, body}，收到 %s" % _show(sec))
        else:
            for sub, subfields in _SECTIONS_SUB_FIELDS.items():
                sv = sec.get(sub)
                if sv is None:
                    continue
                if not isinstance(sv, dict):
                    errs.append("sections.%s：期望对象，收到 %s" % (sub, _show(sv)))
                    continue
                for k, v in sv.items():
                    want = subfields.get(k)
                    if want is None:
                        errs.append("sections.%s.%s：不认识的字段（写了也不生效）" % (sub, k))
                    elif sub == "cover" and k in ("header", "footer") and v is True:
                        # 返修 #4（定案：封面节固定无页眉页脚）——此前校验放行、
                        # 实现没做（封面节从不写入），true 等于静默无效。
                        errs.append("sections.cover.%s：封面节不带页眉页脚（封面节固定无页眉页脚），去掉这两项" % k)
                    elif isinstance(want, tuple):
                        if v not in want:
                            errs.append("sections.%s.%s：只能是 %s，收到 %s" % (sub, k, " / ".join(want), _show(v)))
                    elif want == _BLOCK_BOOL and not isinstance(v, bool):
                        errs.append("sections.%s.%s：期望 true/false，收到 %s" % (sub, k, _show(v)))
                    elif want == _BLOCK_STR and not isinstance(v, str):
                        errs.append("sections.%s.%s：期望字符串，收到 %s" % (sub, k, _show(v)))
    if raw.get("cover") is not None:
        cv = raw["cover"]
        if not isinstance(cv, dict):
            errs.append("cover：期望对象 {title, subtitle, author, date, showDate}，收到 %s" % _show(cv))
        else:
            for k, v in cv.items():
                if k == "showDate":
                    if not isinstance(v, bool):
                        errs.append("cover.showDate：期望 true/false，收到 %s" % _show(v))
                elif k in ("title", "subtitle", "author", "date"):
                    if not isinstance(v, dict):
                        errs.append("cover.%s：期望对象 {font, size, bold}，收到 %s" % (k, _show(v)))
                    else:
                        for fk, fv in v.items():
                            if fk not in _COVER_LINE_FIELDS:
                                errs.append("cover.%s.%s：不认识的字段（只认 font/size/bold）" % (k, fk))
                            elif _COVER_LINE_FIELDS[fk] == _BLOCK_NUM and not _is_num(fv):
                                errs.append("cover.%s.%s：期望数字，收到 %s" % (k, fk, _show(fv)))
                            elif _COVER_LINE_FIELDS[fk] == _BLOCK_BOOL and not isinstance(fv, bool):
                                errs.append("cover.%s.%s：期望 true/false，收到 %s" % (k, fk, _show(fv)))
                            elif _COVER_LINE_FIELDS[fk] == _BLOCK_STR and not isinstance(fv, str):
                                errs.append("cover.%s.%s：期望字符串，收到 %s" % (k, fk, _show(fv)))
                else:
                    errs.append("cover.%s：不认识的字段（只认 title/subtitle/author/date/showDate）" % k)
    return errs


class _InheritSentinel(object):
    """numbering 缺省哨兵（继承 base）——裸 object() 的 str 是
    「<object object at 0x…>」，--check-template 的归一规格打印不可读；给个
    可读 repr。判等恒走 is，身份语义不变。"""

    __slots__ = ()

    def __repr__(self):
        return "inherit"

    __str__ = __repr__


_INHERIT = _InheritSentinel()


def _parse_color(v, fallback):
    if v is None:
        return fallback
    if isinstance(v, (list, tuple)):
        return (int(v[0]), int(v[1]), int(v[2]))
    v = str(v).strip().lstrip("#")
    return (int(v[0:2], 16), int(v[2:4], 16), int(v[4:6], 16))


# v2 新块的归一缺省（写了块才归一——缺省值即块语义的现行口径）。
def _normalize_blocks(merged, font, size, font_latin, table_fill):
    out = {}
    b = merged.get("body")
    if isinstance(b, dict):
        out["body"] = {
            "size": float(b.get("size") or size),
            "font": b.get("font") or font,
            "fontLatin": b.get("fontLatin") or font_latin,
            "firstLineIndentChars": float(b.get("firstLineIndentChars", 2)),
            "align": b.get("align") or "both",
            "spaceBefore": float(b.get("spaceBefore") or 0),
            "spaceAfter": float(b.get("spaceAfter") or 0),
        }
    b = merged.get("tableNote")
    if isinstance(b, dict):
        out["tableNote"] = {
            "font": b.get("font") or font,
            "size": float(b.get("size") or max(6.0, size - 3)),
            "color": b.get("color") or "262626",
            "spaceBefore": float(b.get("spaceBefore", 3)),
            "spaceAfter": float(b.get("spaceAfter", 9)),
            "prefixes": list(b.get("prefixes") or ["注：", "注:"]),
        }
    b = merged.get("table")
    if isinstance(b, dict):
        borders = {
            "top": [4, "000000"], "left": [4, "000000"], "bottom": [4, "000000"],
            "right": [4, "000000"], "insideH": [4, "595959"], "insideV": [4, "595959"],
        }
        for k, v in (b.get("borders") or {}).items():
            borders[k] = [int(v[0]), str(v[1])]
        out["table"] = {
            "styleName": b.get("styleName") or "报告表格",
            "font": b.get("font") or font,
            "fontLatin": b.get("fontLatin") or font_latin,
            "fontSize": float(b.get("fontSize") or 9),
            "lineSpacing": float(b.get("lineSpacing") or 1.08),
            "headerBold": bool(b.get("headerBold", True)),
            "headerAlign": b.get("headerAlign") or "center",
            "cellAlign": b.get("cellAlign") or "left",
            "vAlign": b.get("vAlign") or "center",
            "cellPadding": list(b.get("cellPadding") or [40, 85, 40, 85]),
            "borders": borders,
            "headerBottomBorder": list(b["headerBottomBorder"]) if b.get("headerBottomBorder") else [8, "000000"],
            "headerFill": b.get("headerFill") or table_fill,
            "cantSplit": bool(b.get("cantSplit", True)),
            "keepTogetherRows": int(b.get("keepTogetherRows") or 15),
            "colWidths": list(b.get("colWidths") or []),
        }
    b = merged.get("figure")
    if isinstance(b, dict):
        out["figure"] = {
            "spaceBefore": float(b.get("spaceBefore", 6)),
            "spaceAfter": float(b.get("spaceAfter", 2)),
            "groupGapCm": float(b.get("groupGapCm", 0.25)),
        }
    b = merged.get("toc")
    if isinstance(b, dict):
        out["toc"] = {
            "levels": int(b.get("levels") or 2),
            "size": float(b.get("size") or size),
            "font": b.get("font") or font,
            "boldLevel1": bool(b.get("boldLevel1", True)),
            "indentPerLevelCm": float(b.get("indentPerLevelCm", 0.74)),
            "title": b.get("title") or "目 录",
            "titleFont": b.get("titleFont") or font,
            "titleSize": float(b.get("titleSize") or (size + 4)),
        }
    b = merged.get("sections")
    if isinstance(b, dict):
        cover = b.get("cover") or {}
        tocs = b.get("toc") or {}
        bodys = b.get("body") or {}
        out["sections"] = {
            "cover": {"header": bool(cover.get("header", False)), "footer": bool(cover.get("footer", False))},
            "toc": {"pageNumbers": tocs.get("pageNumbers") or "upperRoman",
                    "restart": bool(tocs.get("restart", True)),
                    "footer": tocs.get("footer") or ""},
            "body": {"pageNumbers": bodys.get("pageNumbers") or "decimal",
                     "restart": bool(bodys.get("restart", True)),
                     "footer": bodys.get("footer") or "第 {page} 页"},
        }
    b = merged.get("cover")
    if isinstance(b, dict):

        def line(key, dfont, dsize, dbold):
            v = b.get(key)
            if not isinstance(v, dict):
                v = {}
            return {"font": v.get("font") or dfont, "size": float(v.get("size") or dsize),
                    "bold": bool(v.get("bold", dbold))}
        out["cover"] = {
            "title": line("title", "黑体", size + 12, True),
            "subtitle": line("subtitle", "黑体", size + 6, False),
            "author": line("author", font, size + 3, True),
            "date": line("date", font, size + 2, False) if b.get("date") is not None or b.get("showDate") else None,
            "showDate": bool(b.get("showDate", False)),
        }
    b = merged.get("header")
    if isinstance(b, dict):
        out["header"] = {
            "size": float(b.get("size") or max(6.0, size - 2)),
            "color": b.get("color") or "606060",
            "align": b.get("align") or "center",
            "font": b.get("font") or font,
        }
    b = merged.get("footer")
    if isinstance(b, dict):
        out["footer"] = {
            "size": float(b.get("size") or max(6.0, size - 2)),
            "color": b.get("color") or "606060",
            "align": b.get("align") or "center",
            "font": b.get("font") or font,
        }
    b = merged.get("metadata")
    if isinstance(b, dict):
        out["metadata"] = {k: str(b[k]) for k in
                           ("title", "subject", "creator", "keywords", "description") if b.get(k)}
    return out


def normalize_template(raw, base_key):
    """登记模板 JSON → 归一规格（builtin 键走 TEMPLATES 同一出口）。缺省层=
    内置同名规格（BUILTIN_TEMPLATES）——登记模板写 base 继承、只改个别项；
    显式写了的（含 false/0）压过缺省。v2：归一结果带全部新键（块未写=None，
    归一值=块语义的现行缺省——旧模板的归一规格与 v1 消费面完全一致）。"""
    base = TEMPLATES.get(base_key) or TEMPLATES["通用"]
    merged = dict(BUILTIN_TEMPLATES.get(base_key) or {})
    merged.update(raw or {})
    size = float(merged.get("fontSize") or 12)
    base_sizes = {1: size + 4, 2: size + 2, 3: size + 0.5}
    font = merged.get("font") or base["font"] or FALLBACK_FONT
    font_latin = merged.get("fontLatin") or ""
    heading_font_default = merged.get("headingFont") or base.get("headingFont") or ""
    headings_raw = merged.get("headings") or {}
    cap = merged.get("caption") or {}
    table_fill = merged.get("tableFill") or base.get("fill") or "D5E8F0"
    spec = {
        "bid": bool(merged.get("bid", base_key == "标书")),
        # 编号缺省层的事实源（2026-12-26 审计 B4）：模板自己的 base——build 按
        # bid 反推伪 base 会把 {"base":"公文"} 的登记模板当成通用，标题挂上
        # 「第1章/1.1」叠在公文字面编号上。build 只读这个键，不再自算。
        "numberingBase": base_key,
        "font": font,
        "fontLatin": font_latin,
        "fontSize": size,
        "lineSpacing": float(merged.get("lineSpacing") or 1.5),
        "pageSize": merged.get("pageSize") or "A4",
        "marginsCm": merged.get("marginsCm") or [2.54, 2.54, 3.17, 3.17],
        "tableFill": table_fill,
        "coverStyle": merged.get("coverStyle") or ("bid" if base_key == "标书" else "standard"),
        "headerBorder": merged.get("headerBorder", base_key == "标书"),
        "imageWidth": merged.get("imageWidth") or "max",
        # 页眉/页脚文本缺省（调用时传参优先；页脚 Go 链恒传「第 {page} 页」，此
        # 字段主要给 CLI 直用面）。
        "headerText": merged.get("headerText") or "",
        "footerText": merged.get("footerText") or "",
        "numbering": merged.get("numbering", _INHERIT),
        "unnumbered": [],
        "caption": None,
        "headingStyles": {},
        # v2 新键：块未写=None（零漂移的判据——生成器只建出现过的块对应的样式）。
        "body": None,
        "tableNote": None,
        "table": None,
        "figure": None,
        "toc": None,
        "sections": None,
        "cover": None,
        "header": None,
        "footer": None,
        "metadata": None,
        # 模板显式写过的 headings 层级（ensure_style_system 给 4/5 级按需配置用）。
        "headingsRaw": dict(headings_raw),
    }
    if isinstance(merged.get("numbering"), dict):
        lv = [str(x) for x in (merged["numbering"].get("levels") or [])]
        if lv:
            spec["numbering"] = lv
        spec["unnumbered"] = [str(x) for x in (merged["numbering"].get("unnumbered") or [])]
    if cap:
        spec["caption"] = {
            "font": cap.get("font") or font,
            "size": float(cap["size"]) if cap.get("size") is not None else size,
            "bold": bool(cap.get("bold", False)),
            "center": bool(cap.get("center", True)),
        }
    for lvl in (1, 2, 3, 4, 5):
        d = headings_raw.get(str(lvl)) or {}
        spec["headingStyles"][lvl] = {
            "font": d.get("font") or heading_font_default or font,
            "size": float(d["size"]) if d.get("size") is not None else base_sizes.get(lvl),
            "bold": bool(d.get("bold", True)),
            "color": _parse_color(d.get("color"), base.get("heading", (0, 0, 0))),
            "pageBreakBefore": bool(d.get("pageBreakBefore", lvl == 1 and base_key == "标书")),
            "spaceBefore": float(d.get("spaceBefore", 12 if lvl <= 2 else 8)),
            "spaceAfter": float(d.get("spaceAfter", 6)),
        }
    _heading_synthesized(spec)  # 4/5 级缺省（显式写过的键已在上面取过值）
    spec.update(_normalize_blocks(merged, font, size, font_latin, table_fill))
    return spec


def builtin_spec(tmpl_key):
    return normalize_template({}, tmpl_key)


def load_format_template(path):
    try:
        with open(path, encoding="utf-8") as f:
            raw = json.load(f)
    except json.JSONDecodeError as e:
        raise TemplateError("格式模板不是合法 JSON：%s（第 %s 行第 %s 列）" % (path, e.lineno, e.colno))
    errs = validate_template(raw)
    if errs:
        raise TemplateError("格式模板有误：%s\n  - %s" % (path, "\n  - ".join(errs)))
    return normalize_template(raw, raw.get("base") or "通用")


TEMPLATE_SCHEMA_DOC = """格式模板 JSON 字段（--template-file / 工作区 .gaea/templates/docx/<名>.json）
""" + "".join("  %-14s %s\n" % (k, v) for k, v in _TEMPLATE_TOP_KEYS.items()) + \
    "  headings 每级可写：" + "，".join("%s=%s" % (k, v) for k, v in _HEADING_KEYS.items()) + """
示例（报告（规范字号版）——可直接抄，或写 base 继承只改个别项）：
{
  "base": "报告（规范字号版）",
  "description": "XX 报告版式（五级标题/表格样式/三节页码）",
  "font": "宋体", "fontLatin": "Times New Roman", "fontSize": 12, "lineSpacing": 1.5,
  "pageSize": "A4", "marginsCm": [2.4, 2.2, 2.5, 2.3], "tableFill": "D9E2F3",
  "coverStyle": "standard", "headerBorder": {"sz": 4, "color": "A6A6A6"}, "imageWidth": "text",
  "headings": {
    "1": {"font": "黑体", "size": 16, "bold": true, "color": "000000", "spaceBefore": 12, "spaceAfter": 12},
    "2": {"font": "黑体", "size": 14, "bold": true, "color": "000000", "spaceBefore": 12, "spaceAfter": 6},
    "3": {"font": "黑体", "size": 12, "bold": true, "color": "000000", "spaceBefore": 10, "spaceAfter": 4}
  },
  "toc": {"levels": 4}, "sections": {}
}
内置模板（template 直接传名）：""" + " / ".join(TEMPLATES) + """
校验单个模板文件：python create_docx.py --check-template <模板.json>（通过打印归一后的规格，字段有误逐条列出、退出码 3）
看某个内置模板/模板文件的归一规格：python create_docx.py --template-spec <内置名|模板文件>
"""
