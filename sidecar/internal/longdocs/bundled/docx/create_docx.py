#!/usr/bin/env python3
"""Create a polished .docx from Markdown (or a JSON spec) using python-docx.

Primary usage (recommended — the agent already produces Markdown deliverables):
    python create_docx.py input.md output.docx [--title 标题] [--cover] [--toc]
                          [--header 页眉文字] [--footer 页脚文字] [--font 宋体]

JSON spec mode (fine-grained control: images, custom tables, page size):
    python create_docx.py spec.json output.docx --spec

Spec schema (UTF-8 JSON):
    {
      "title": "...", "subtitle": "...", "author": "...",
      "pageSize": "A4" | "Letter",
      "cover": true, "toc": true,
      "header": "...", "footer": "第 {page} 页",
      "font": "宋体", "fontSize": 12, "lineSpacing": 1.5,
      "blocks": [
        {"type": "heading1|heading2|heading3|paragraph", "text": "..."},
        {"type": "list", "ordered": false, "items": ["a", "b"]},
        {"type": "table", "header": ["c1", "c2"], "rows": [["a", "b"]]},
        {"type": "image", "path": "img.png"},
        {"type": "pagebreak"}
      ]
    }

Markdown mode parses: #/##/### headings, paragraphs, |-| tables,
-/1. lists, ``` fenced code, and images ![alt](path).

Image paths: absolute, or relative — resolved in turn against the process
cwd, the output .docx's directory, and --base-dir (the workspace root
office_generate passes), first existing wins. Pictures are placed at their
native printed size (PNG/JPEG dpi metadata) and shrunk only when wider than
the text column.
"""
import argparse
import json
import os
import re
import sys
from datetime import date

try:
    import docx
except ImportError:
    # 与旁车其余 Python 链同口径：缺依赖如实报错，不自动联网 pip 安装。
    sys.stderr.write("[docx] python-docx not installed; run: pip install python-docx\n")
    sys.exit(2)

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor, Twips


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
    # 技术方案两档的版式参数在 BUILTIN_TEMPLATES；这里只放标题色/字体兜底。
    "技术方案（正式）": {"font": "宋体", "heading": (0, 0, 0), "headingFont": "黑体", "fill": "E8EEF5"},
    "技术方案（精简）": {"font": "宋体", "heading": (0, 0, 0), "headingFont": "黑体", "fill": "EEF2F6"},
}

# 标题多级编号（2026-11-24：编号从标题字面文本改为 WPS/Word 原生多级列表——
# Heading 1/2/3 样式层挂 numPr 链接 multilevel abstractNum，WPS 里插删章节编号
# 自动重排；解析时剥标题字面前缀，渲染外观不变（lvlText 同款）。None=不挂自动
# 编号：公文走 GB/T 9704 字面口径（一、/（一）/1. 是规范的一部分，不联动）。
_NUM_STD = ["第%1章", "%1.%2", "%1.%2.%3"]
# 内置「技术方案」两档（2026-12-24 太化南厂基坑支护实测反馈 2.1）。原五模板里没有
# 正式技术方案版式：报告/通用是 1.5 行距 12pt 蓝标题（成册 45~50 页），标书带
# 正本/投标人与页眉下框线——一线只能手写模板压页数。两档与登记模板同一套字段
# （BUILTIN_TEMPLATES 是 normalize_template 的缺省层，单一事实源；登记模板写
# "base": "技术方案（正式）" 即可只改个别项）：
#   技术方案（正式）：宋体五号 10.5pt / 1.25 行距 / 黑体黑标题 16-13-11pt /
#     章另起页 / 页边距 2.2-2.1-2.2-2.2cm（A4 版心宽 16.6cm）/ 表头浅蓝灰 /
#     图片满版心——专项方案、可研、技术报告。
#   技术方案（精简）：10pt / 1.08 / 14-11.5-10pt / 章不另起页 / 边距 1.6cm——
#     内部讨论稿。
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
}

HEADING_NUMBERING = {
    "通用": _NUM_STD,
    "报告": _NUM_STD,
    "合同": _NUM_STD,
    "标书": _NUM_STD,
    "技术方案（正式）": _NUM_STD,
    "技术方案（精简）": _NUM_STD,
    "公文": None,
}

# 标题字面编号前缀（与 internal/app office 侧 longdocStripHeadingNumber 同源镜像；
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


# 题注行（与 longdoc_verify ldvCaptionRe 同源口径：行首 图/表N-M[字母]，索引区
# 行是列表项、以「-」开头不落此匹配；"> " 引用前缀兼容）。
CAPTION_LINE_RE = re.compile(r"^(?:>\s*)?(图|表)\s*([0-9]+)\s*[-–—]\s*([0-9]+)([A-Za-z])?\s+(.+)$")
# 正文引用 token（与 ldvRefRe 同源：行中 图/表N-M[字母]）。
REF_TOKEN_RE = re.compile(r"(图|表)\s*([0-9]+)\s*[-–—]\s*([0-9]+)([A-Za-z])?")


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


# Heading 1/2/3 样式级挂多级编号：multilevel abstractNum（lvl 内 pStyle 链接对应
# 标题样式——这正是 Word/WPS「链接到标题的多级列表」的存储形态）+ 样式 numPr。
# 层内元素顺序按 CT_Lvl 序：start, numFmt, pStyle, suff, lvlText, lvlJc。
def apply_heading_numbering(doc, fmts):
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
    style_ids = ["Heading1", "Heading2", "Heading3"]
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
        st = doc.styles[f"Heading {lvl + 1}"]  # 样式名查找；pStyle 链接用 styleId
        ppr = st.element.get_or_add_pPr()
        ppr.insert_element_before(_make_numpr(lvl, num_id), *_PPR_NUMPR_SUCCESSORS)
    return num_id


# 段落级 numId=0 覆写：把该段落从编号序列摘出（整册大标题在册但不编号，
# 章号从第 1 章起算——与静态目录计数同口径）。
def unnumber_paragraph(p):
    ppr = p._p.get_or_add_pPr()
    ppr.insert_element_before(_make_numpr(0, 0), *_PPR_NUMPR_SUCCESSORS)


# 单结果域（fldSimple）：缓存值=构建期实况，WPS/Word 打开或 F9 时重算。
def add_field_simple(paragraph, instr, cached, font, size, bold=False):
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), instr)
    run = paragraph.add_run(cached)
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


def add_caption(doc, b, font, size, caption_marks, caption_style=None):
    """题注：章内序=SEQ 域且**序列名编码章号**（SEQ 图2——按章独立计数，不用
    \\s 1 重启开关：LO 无视该开关会连排成 图2-2，实测坑）。WPS/Word 里插删
    图表 F9 同章重排；章号=字面缓存值（LO 对 STYLEREF 1 \\s 只回显标题文本，
    实测弃用——章插删时题注章号不随动，重出整册即同步）。书签只套编号标签，
    供正文 REF 域回显（LO Reference 按书签内容实时求值，缓存字面兜底）。
    模板可给 caption={font,size,bold,center} 定题注形态（如黑体 12 居中）。"""
    # JSON spec 直给的 caption 块里 chap/seq 可能是数字（Markdown 解析来的恒为
    # 字符串）——归一，免得 add_run 拿到 int 抛 TypeError。
    b = dict(b, chap=str(b.get("chap", "")), seq=str(b.get("seq", "")), suffix=str(b.get("suffix") or ""))
    p = doc.add_paragraph()
    if caption_style and caption_style.get("center"):
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cfont = (caption_style or {}).get("font") or font
    csize = (caption_style or {}).get("size") or size
    cbold = bool((caption_style or {}).get("bold", False))
    name = (caption_marks or {}).get(caption_key(b))
    if not name:
        set_run_font(p.add_run(f"{b['kind']}{b['chap']}-{b['seq']}{b['suffix']} {b['title']}"), cfont, csize, bold=cbold)
        return p
    bid = bookmark_start(p, name)
    set_run_font(p.add_run(f"{b['kind']}{b['chap']}-"), cfont, csize, bold=cbold)
    add_field_simple(p, f"SEQ {b['kind']}{b['chap']} \\* ARABIC", b["seq"], cfont, csize, bold=cbold)
    if b["suffix"]:
        set_run_font(p.add_run(b["suffix"]), cfont, csize, bold=cbold)
    bookmark_end(p, bid)
    set_run_font(p.add_run(" " + b["title"]), cfont, csize, bold=cbold)
    return p


def emit_with_refs(p, text, font, size, caption_marks):
    """正文渲染：图/表N-M 引用 token（有对应题注的）包成 REF 域（缓存=原字面），
    其余原样——书签不存在的不动，避免把年份区间之类的数字误接域。"""
    if not caption_marks:
        set_run_font(p.add_run(text), font, size)
        return
    pos = 0
    for m in REF_TOKEN_RE.finditer(text):
        name = caption_marks.get(f"{m.group(1)}{m.group(2)}-{m.group(3)}")
        if not name:
            continue
        if m.start() > pos:
            set_run_font(p.add_run(text[pos:m.start()]), font, size)
        run = p.add_run(m.group(0))
        set_run_font(run, font, size)
        fld = OxmlElement("w:fldSimple")
        fld.set(qn("w:instr"), f"REF {name} \\h")
        fld.append(run._r)
        p._p.append(fld)
        pos = m.end()
    if pos < len(text):
        set_run_font(p.add_run(text[pos:]), font, size)


def find_title_block_index(blocks, title):
    """与文档标题同文的首个一级标题块位次（整册大标题不进编号序列）。
    块文本按原文比对（剥前缀在两侧对称做）。"""
    t = strip_heading_number((title or "").strip())
    if not t:
        return -1
    for idx, b in enumerate(blocks):
        if b.get("type") == "heading1" and strip_heading_number(b.get("text", "")) == t:
            return idx
    return -1


def decorate_toc_entries(entries, fmts, title):
    """静态目录条目编号与正文多级编号同源计算：剥字面前缀、按 1~2 级计数器
    重新拼编号（编号引擎渲染什么，目录就写什么）。文档标题条目不带编号
    （正文里它也不编号）。"""
    if not fmts or not entries:
        return entries
    title_key = strip_heading_number((title or "").strip())
    c1 = c2 = 0
    title_done = False
    out = []
    for e in entries:
        e = dict(e)
        lvl = int(e.get("level") or 1)
        text = strip_heading_number(str(e.get("text", "")).strip())
        numbered = True
        if lvl == 1 and text == title_key and not title_done:
            title_done = True
            numbered = False
        if numbered and lvl == 1:
            c1 += 1
            c2 = 0
            text = fmts[0].replace("%1", str(c1)) + " " + text
        elif numbered and lvl == 2 and len(fmts) > 1:
            c2 += 1
            text = fmts[1].replace("%1", str(c1)).replace("%2", str(c2)) + " " + text
        # 层级不足的条目不编号（2026-12-26 审计 B7）：模板 schema 允许 numbering
        # 只给 1~3 层，1 层 + 目录含 level-2 条目时 fmts[1] 越界裸 traceback——
        # 改沿用剥前缀后的字面（与正文同层级的缺省编号行为一致）。
        e["text"] = text
        out.append(e)
    return out


def setup_section(doc, page_size, margins_cm):
    sec = doc.sections[0]
    if page_size == "Letter":
        sec.page_width, sec.page_height = Inches(8.5), Inches(11)
    else:
        sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
    sec.top_margin = Cm(margins_cm[0])
    sec.bottom_margin = Cm(margins_cm[1])
    sec.left_margin = Cm(margins_cm[2])
    sec.right_margin = Cm(margins_cm[3])
    return sec


def add_header_footer(sec, header_text, footer_text, font, size, header_border=False):
    if header_text:
        p = sec.header.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_run_font(p.add_run(header_text), font, size - 2, color=(0x60, 0x60, 0x60))
        if header_border:
            # 标书口径：页眉带下框线（P0-2）。
            pPr = p._p.get_or_add_pPr()
            pBdr = OxmlElement("w:pBdr")
            bottom = OxmlElement("w:bottom")
            bottom.set(qn("w:val"), "single")
            bottom.set(qn("w:sz"), "6")
            bottom.set(qn("w:space"), "1")
            bottom.set(qn("w:color"), "000000")
            pBdr.append(bottom)
            pPr.append(pBdr)
    if footer_text:
        p = sec.footer.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        if "{page}" in footer_text:
            before, after = footer_text.split("{page}", 1)
            if before:
                set_run_font(p.add_run(before), font, size - 2, color=(0x60, 0x60, 0x60))
            add_field(p, "PAGE")
            if after:
                set_run_font(p.add_run(after), font, size - 2, color=(0x60, 0x60, 0x60))
        else:
            set_run_font(p.add_run(footer_text), font, size - 2, color=(0x60, 0x60, 0x60))


def add_toc(doc, font, size):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(p.add_run("目 录"), font, size + 4, bold=True)
    toc = doc.add_paragraph()
    add_field(toc, r'TOC \o "1-3" \h \z \u')
    # TOC needs a page break after it
    doc.add_page_break()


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


# 目录=TOC 域带实测缓存（2026-11-24 联动化）：复杂域跨段——首条目段携带
# begin/instr/separate、末条目段携带 end，中间段落即域缓存结果。打开文档看到的
# 缓存=两遍法实测的真实条目+页码（打开即准确，不吃「旧页码」坑）；WPS/Word 里
# F9 或打印预览时域重算，条目/编号/页码从标题全联动重排。LibreOffice 渲染链
# 显示缓存结果，doc_render 预览不受影响。
def add_toc_static(doc, entries, font, size, tab_at=None):
    from docx.enum.text import WD_TAB_ALIGNMENT, WD_TAB_LEADER
    if not entries:
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(p.add_run("目 录"), font, size + 4, bold=True)
    last = len(entries) - 1
    # 页码右对齐位=版心右缘（tab_at=版心宽 EMU）。此前写死 15.0cm：宽边距模板里
    # 超出版心、窄边距模板里页码离右缘一大截（2026-12-24 太化南厂实测顺带）。
    if not tab_at or tab_at <= 0:
        tab_at = int(Cm(15.0))
    for i, e in enumerate(entries):
        p = doc.add_paragraph()
        lvl = int(e.get("level") or 1)
        if lvl >= 2:
            p.paragraph_format.left_indent = Cm(0.74 * (lvl - 1))
        ts = p.paragraph_format.tab_stops
        ts.add_tab_stop(tab_at, WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
        if i == 0:
            _fld_char_run(p, "begin")
            _fld_instr_run(p, r'TOC \o "1-2" \h \z \u')
            _fld_char_run(p, "separate")
        page = str(e.get("page", "—"))
        set_run_font(p.add_run(e.get("text", "") + "\t" + page), font, size if lvl == 1 else size - 0.5, bold=(lvl == 1))
        if i == last:
            _fld_char_run(p, "end")
    doc.add_page_break()



def add_cover(doc, title, subtitle, author, font, size, heading_color):
    for _ in range(6):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(p.add_run(title), font, size + 10, bold=True, color=heading_color)
    if subtitle:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_run_font(p.add_run(subtitle), font, size + 2, color=(0x40, 0x40, 0x40))
    if author:
        for _ in range(4):
            doc.add_paragraph()
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_run_font(p.add_run(author), font, size - 1, color=(0x60, 0x60, 0x60))
    doc.add_page_break()


# 标书封面（P0-2：不留占位文字，封面五要素=正本标记/项目名/包号/投标人/日期）。
def add_cover_bid(doc, title, package, bidder, copy_mark, date_text, font, size):
    # 右上角正本/副本标记。
    if copy_mark:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        set_run_font(p.add_run(copy_mark), font, size + 2, bold=True)
    for _ in range(5):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(p.add_run(title), "黑体", size + 14, bold=True)
    if package:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_run_font(p.add_run(package), font, size + 4)
    for _ in range(6):
        doc.add_paragraph()
    if bidder:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_run_font(p.add_run("投标人：" + bidder), font, size + 1)
    if date_text:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_run_font(p.add_run(date_text), font, size + 1)
    doc.add_page_break()


def _table_col_widths(header, rows, total_twips, em):
    # 列宽按内容权重分配（V5 修订 2026-12-23 太化南厂反馈 3.4：此前只有
    # Table Grid + 等宽 tblGrid，LibreOffice 把长文本列压成多行）。权重=各列
    # 最大单元格字符数（CJK 记 2），下限 4；权重和归一到版心宽。
    # 列宽下限（2026-12-24 丰宁实测）：纯按权重分配时短标签列 / 数值列被压到
    # 277~800 twips，扣掉内边距连「等级」「43.50%」都放不下（约 50 列里 12 列
    # 装不下自己的内容）。下限=列内最大单元格需求（_cell_need）+ 内边距；不足
    # 的列钉在下限，余宽按权重分给其余列。em=字宽（twips）。
    ncols = len(header)
    weights, floors = [], []
    # 单列下限封顶：给其余各列至少留一个字宽 + 内边距。
    cap = max(total_twips - (ncols - 1) * (em + _TABLE_CELL_PAD_TWIPS), em + _TABLE_CELL_PAD_TWIPS)
    for i in range(ncols):
        w, need = 0.0, 1.0
        for c in _col_cells(header, rows, i):
            cw = sum(2 if ord(ch) > 0x2E7F else 1 for ch in c[:40])
            w = max(w, cw)
            need = max(need, _cell_need(c))
        weights.append(max(w, 4.0))
        floors.append(min(need * em * 1.08 + _TABLE_CELL_PAD_TWIPS, cap))
    total = sum(weights)
    widths = [total_twips * w / total for w in weights]
    fixed = [False] * ncols
    for _ in range(ncols):
        below = [i for i in range(ncols) if not fixed[i] and widths[i] < floors[i]]
        if not below:
            break
        for i in below:
            fixed[i] = True
        rest = total_twips - sum(floors[i] for i in range(ncols) if fixed[i])
        free_w = sum(weights[i] for i in range(ncols) if not fixed[i])
        if rest <= 0 or free_w <= 0:
            break
        for i in range(ncols):
            if not fixed[i]:
                widths[i] = rest * weights[i] / free_w
    for i in range(ncols):
        if fixed[i]:
            widths[i] = floors[i]
    # 下限之和超出版心（窄版心多列）：水线法——小需求的列先足额，其余的平分余宽。
    # 等比压缩会把只要一个字宽的列也压到放不下一个字，不可取。
    if sum(widths) > total_twips:
        order = sorted(range(ncols), key=lambda i: floors[i])
        left, count = float(total_twips), ncols
        for j, i in enumerate(order):
            if floors[i] * count <= left:
                widths[i] = floors[i]
                left -= floors[i]
                count -= 1
            else:
                for k in order[j:]:
                    widths[k] = left / count
                break
    ints = [int(w) for w in widths]
    # 截断的舍入余数给最宽列：列宽和严格等于版心宽。
    widest = max(range(ncols), key=lambda i: weights[i])
    ints[widest] += total_twips - sum(ints)
    return ints


def _col_cells(header, rows, i):
    yield str(header[i])
    for r in rows:
        if i < len(r):
            yield str(r[i])


# 单元格左右内边距（twips）：Table Grid 缺省各 108（0.19cm）。
_TABLE_CELL_PAD_TWIPS = 216
# 短单元格阈值（字宽单位）：整格不超过这么多就不折行——「序号」「839.85」一行放下。
_TABLE_SHORT_UNITS = 5.0


def _is_cjk(ch):
    return ord(ch) > 0x2E7F


def _char_units(ch):
    """一个字符的宽度（字宽 em）：CJK 一个字宽；符号区（≥ U+2000：≥ ≤ → ± ℃ 等，
    中文字体里是全宽）一个字宽；其余 ASCII 记 0.6。"""
    o = ord(ch)
    return 1.0 if o > 0x2E7F or o >= 0x2000 else 0.6


def _breakable_side(ch):
    return ch == "" or ch.isspace() or _is_cjk(ch)


def _cell_need(text):
    """单元格内容的宽度需求（单位：字宽 em）。取「最宽的不可断片段」与「短单元格的
    整格宽」的较大值：CJK 逐字可断按一个字宽计，ASCII 词 / 数字串不可断；空格后
    可断；连字符仅当一侧是 CJK 或空白（词间连字符）才可断。
    整格是编码/数字格（不含 CJK、不含空白——XCTMMM-311、1,511.9、2026-12-24、
    ≥0.85）时整格是一个不可断片段：此前连字符后一律可断，下限只按「XCTMMM-」计，
    LibreOffice 就在连字符后折行把编号拆成两行（2026-12-24 太化南厂基坑支护实测
    反馈 3.1）。"""
    s = str(text)
    if s and not any(_is_cjk(c) for c in s) and not any(c.isspace() for c in s):
        return sum(_char_units(c) for c in s)
    token = whole = widest = 0.0
    chars = list(s)
    for i, ch in enumerate(chars):
        if _is_cjk(ch):
            widest = max(widest, token, 1.0)
            token = 0.0
            whole += 1.0
        elif ch.isspace():
            widest = max(widest, token)
            token = 0.0
        else:
            u = _char_units(ch)
            token += u
            whole += u
            if ch in "-/·":
                if ch != "-" or _breakable_side(chars[i - 1] if i else "") or _breakable_side(chars[i + 1] if i + 1 < len(chars) else ""):
                    widest = max(widest, token)
                    token = 0.0
    widest = max(widest, token)
    return widest if whole > _TABLE_SHORT_UNITS else max(widest, whole)



def _row_no_split(tr):
    # 行不跨页拆分（w:cantSplit）：表行被硬拆到两页是打印缺陷。
    trPr = tr.get_or_add_trPr()
    cant = OxmlElement("w:cantSplit")
    trPr.append(cant)


# 版心宽兜底值（twips）：A4 页宽 11906 twips − 3.17cm×2（1797×2）= 8312，取整留余。
# （12240 是 Letter 的页宽——2026-12-26 审计 B13 改注释，常量本身不动。）
FALLBACK_TEXT_WIDTH_TWIPS = 9000


def _text_width_twips(sec):
    """版心宽（twips）= 页宽 − 左右页边距；逐项转 int 再算。

    python-docx 的 Length 虽是 int 子类却不定义 __sub__：两个 Length 相减的
    结果已是普通 int，再取 .twips 就是 AttributeError（2026-12-24 丰宁反馈：
    「(page_width - left_margin - right_margin).twips」让含表 Markdown 导 docx
    必崩，三旁车的 docx / pdf 导出整链不可用）。页宽 / 页边距未显式设置
    （None）或算出非正值时取兜底值。
    """
    if sec is None:
        return FALLBACK_TEXT_WIDTH_TWIPS
    page_w, left, right = sec.page_width, sec.left_margin, sec.right_margin
    if page_w is None or left is None or right is None:
        return FALLBACK_TEXT_WIDTH_TWIPS
    twips = (int(page_w) - int(left) - int(right)) // 635
    return twips if twips > 0 else FALLBACK_TEXT_WIDTH_TWIPS


# 小表阈值（表头+数据行合计）：不超过即整表同页（2026-12-24 太化南厂基坑支护实测
# 反馈 3.2：表 4-1 跨页后新页只剩「合计」一行、表 7-1 新页只剩 2 行——cantSplit 只管
# 单行不被拆开，管不住整表被分页切开）。
_TABLE_KEEP_ROWS = 15


def _keep_row_with_next(row):
    """行内各格段落 keepNext：Word/WPS/LibreOffice 都据此把该行与下一行绑在同一页。
    合并单元格会重复出现，按 tc 去重。"""
    seen = set()
    for cell in row.cells:
        if id(cell._tc) in seen:
            continue
        seen.add(id(cell._tc))
        for para in cell.paragraphs:
            para.paragraph_format.keep_with_next = True


def add_table(doc, header, rows, font, size, fill, spacer=True):
    ncols = len(header)
    if ncols == 0:
        return None
    table = doc.add_table(rows=1, cols=ncols)
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    # 列宽按内容权重写进 tblGrid（python-docx 对 column.width 赋值会同步写
    # gridCol 与各格 tcW）。
    sec = doc.sections[-1] if doc.sections else None
    usable = _text_width_twips(sec)
    # 字宽（em，twips）= 表头字号 × 20：列宽下限按它估单元格内容宽度。
    widths = _table_col_widths(header, rows, usable, int(round(size * 20)))
    for i, col in enumerate(table.columns):
        col.width = Twips(widths[i])
    # 表头跨页重复（w:tblHeader）+ 全部行不拆分（w:cantSplit）。
    trPr = table.rows[0]._tr.get_or_add_trPr()
    trPr.append(OxmlElement("w:tblHeader"))
    for row in table.rows:
        _row_no_split(row._tr)
    hdr = table.rows[0].cells
    for i, h in enumerate(header):
        hdr[i].text = ""
        p = hdr[i].paragraphs[0]
        set_run_font(p.add_run(str(h)), font, size, bold=True)
        # light shading on header row
        tcPr = hdr[i]._tc.get_or_add_tcPr()
        shd = OxmlElement("w:shd")
        shd.set(qn("w:val"), "clear")
        shd.set(qn("w:fill"), fill)
        tcPr.append(shd)
    for row in rows:
        new_row = table.add_row()
        _row_no_split(new_row._tr)
        cells = new_row.cells
        for i, val in enumerate(row):
            if i >= ncols:
                break
            cells[i].text = ""
            p = cells[i].paragraphs[0]
            set_run_font(p.add_run(str(val)), font, size - 0.5)
    # 表头行恒与下一行同页（长表页底不留孤表头）；小表整表同页。
    _keep_row_with_next(table.rows[0])
    if len(table.rows) <= _TABLE_KEEP_ROWS:
        for row in table.rows[1:-1]:
            _keep_row_with_next(row)
    # 表后衬底空段落：只在后面紧跟另一张表（相邻表无段落会被合并）或表是全文最后
    # 一块（body 须以段落收尾）时保留。此前每表必加——章标题另起页的模板里，表后
    # 空段被挤到新页顶部、标题再另起一页，就成了只有页码的空白页；LibreOffice 还
    # 把它画成带框空行（2026-12-24 太化南厂基坑支护实测反馈 4.4）。
    if spacer:
        doc.add_paragraph()
    return table



def render_blocks(doc, blocks, font, size, line_spacing, style,
                  number_headings=True, unnumber_idx=-1, caption_marks=None, no_break_first=False):
    table_fill = style["table_fill"]
    heading_styles = style["headingStyles"]
    first_heading = True
    for bidx, b in enumerate(blocks):
        # 当前块记账（2026-12-26 审计 B10）：构建中途炸掉时 main 的人话闸报
        # 「第 N 块附近」，不再让模型对着无定位的裸堆栈猜。
        _RENDER_BLOCK_NO[0] = bidx + 1
        btype = b.get("type", "paragraph")
        nxt = blocks[bidx + 1] if bidx + 1 < len(blocks) else None
        nxt_type = nxt.get("type") if nxt is not None else None
        after_table = bidx > 0 and blocks[bidx - 1].get("type") == "table"
        if btype in ("heading1", "heading2", "heading3"):
            level = int(btype[-1])
            hs = heading_styles[level]
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(hs["spaceBefore"])
            p.paragraph_format.space_after = Pt(hs["spaceAfter"])
            # 联动开=剥字面前缀（编号由多级列表引擎渲染）；联动关=字面原样。
            htext = strip_heading_number(b.get("text", "")) if number_headings else b.get("text", "")
            set_run_font(p.add_run(htext), hs["font"], hs["size"], bold=hs["bold"], color=hs["color"])
            p.style = doc.styles[f"Heading {level}"]
            for r in p.runs:
                set_run_font(r, hs["font"], hs["size"], bold=hs["bold"], color=hs["color"])
            # 正文首行有文档标题时，首个标题不另起页（标题与第 1 章同处正文首页；
            # 段落级直格式压过样式层的 pageBreakBefore）。
            if no_break_first and first_heading:
                p.paragraph_format.page_break_before = False
            first_heading = False
            # 整册大标题（与 --title 同文的首个一级标题）：在册但不进编号序列
            if number_headings and bidx == unnumber_idx:
                unnumber_paragraph(p)
        elif btype == "paragraph":
            p = doc.add_paragraph()
            p.paragraph_format.line_spacing = line_spacing
            if after_table:
                p.paragraph_format.space_before = Pt(6)
            emit_with_refs(p, b.get("text", ""), font, size, caption_marks if number_headings else None)
        elif btype == "list":
            for item in b.get("items", []):
                p = doc.add_paragraph(style="List Number" if b.get("ordered") else "List Bullet")
                p.paragraph_format.line_spacing = line_spacing
                if after_table:
                    p.paragraph_format.space_before = Pt(6)
                    after_table = False
                set_run_font(p.add_run(str(item)), font, size)
        elif btype == "table":
            add_table(doc, b.get("header", []), b.get("rows", []), font, size, table_fill,
                      spacer=(nxt_type == "table" or nxt_type is None))
        elif btype == "image":
            # 2026-11-21 复盘 A3：图片路径解析失败不再静默降级为占位文字（旧形态
            # 回执仍报成功、机检全绿，交付过 18 张图全是失败提示的整册）。改为
            # 记账，main 里统一硬失败（exit 2），不产出残缺交付物。
            resolved = resolve_image_path(b["path"])
            if resolved is None:
                FAILED_IMAGES.append(f"{b['path']} (相对路径按输出目录/工作区根均未找到)")
            else:
                try:
                    add_doc_picture(doc, resolved, style.get("imageWidth", "max"))
                    doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
                    if after_table:
                        doc.paragraphs[-1].paragraph_format.space_before = Pt(6)
                    # 图后紧跟题注时，图段落 keepNext——图与题注同页（太化南厂
                    # 反馈 3.4：题注/表注孤行靠渲染图逐页人眼发现）。
                    if nxt is not None and nxt.get("type") == "caption":
                        doc.paragraphs[-1].paragraph_format.keep_with_next = True
                except Exception as e:
                    FAILED_IMAGES.append(f"{b['path']} ({e})")
        elif btype == "pagebreak":
            doc.add_page_break()
        elif btype == "caption":
            cp = add_caption(doc, b, font, size, caption_marks if number_headings else None,
                             caption_style=style.get("caption"))
            if after_table:
                cp.paragraph_format.space_before = Pt(6)
            # 表题注在表前：keepNext 让题注跟表体同页（表注孤行缺陷收口）。
            if nxt is not None and nxt.get("type") == "table":
                cp.paragraph_format.keep_with_next = True
        elif btype == "code":
            p = doc.add_paragraph()
            p.paragraph_format.line_spacing = 1.15
            if after_table:
                p.paragraph_format.space_before = Pt(6)
            set_run_font(p.add_run(b.get("text", "")), "Consolas", size - 1)
            pPr = p._p.get_or_add_pPr()
            shd = OxmlElement("w:shd")
            shd.set(qn("w:val"), "clear")
            shd.set(qn("w:fill"), "F2F2F2")
            pPr.append(shd)
    _RENDER_BLOCK_NO[0] = 0



MARKDOWN_TABLE_RE = re.compile(r"^\s*\|.*\|\s*$")
# 独占一行的图引；容忍引用前缀「> 」（题注行同款：引用块里的图也是图）。
IMAGE_LINE_RE = re.compile(r"^(?:>\s*)*!\[([^\]]*)\]\(([^)]+)\)\s*$")

# GFM 分隔行形态：每个格子都是 :?-+:?（收集时已剥空白；容忍 :---: 与 ---）。
_TABLE_SEPARATOR_CELL_RE = re.compile(r"^:?-+:?$")


def _is_table_separator(cells):
    return bool(cells) and all(_TABLE_SEPARATOR_CELL_RE.match(c) for c in cells)


# XML 1.0 不收的控制字符（\t \n \r 合法，保留）：PDF 复制粘贴常见的 \x0c 换页符
# 等混进正文时，python-docx/lxml 在 add_run 处抛 ValueError 裸堆栈、无从定位
# （2026-12-26 审计 B10）。顺带剥 JSON 允许、XML 不收的孤立代理对。
_XML_CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff]")


def xml_safe(s):
    return _XML_CTRL_RE.sub("", s)


def sanitize_json_strings(obj):
    """递归剥 JSON spec 全部字符串值里的 XML 控制字符（2026-12-26 审计 B10）：
    title/header/footer/blocks[].text/表格单元格/list 项/目录条目最终全部经
    add_run 进 XML。键名不剥（键是 schema 语义，剥了会改结构）。"""
    if isinstance(obj, str):
        return xml_safe(obj)
    if isinstance(obj, list):
        return [sanitize_json_strings(x) for x in obj]
    if isinstance(obj, dict):
        return {k: sanitize_json_strings(v) for k, v in obj.items()}
    return obj


# 非致命告警（2026-12-26 审计 B8）：进收尾回执的 warnings，Go 侧透传不解析。
WARNINGS = []


def parse_markdown(md_text):
    """Parse Markdown into blocks: headings, paragraphs, lists, tables, code."""
    blocks = []
    lines = md_text.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if not stripped:
            i += 1
            continue
        # fenced code
        if stripped.startswith("```"):
            code = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code.append(lines[i])
                i += 1
            i += 1
            blocks.append({"type": "code", "text": xml_safe("\n".join(code))})
            continue
        # headings（字面编号前缀在渲染层按联动开关剥——off 模式必须原样保留，
        # 剥了没引擎接管=编号凭空消失）
        m = re.match(r"^(#{1,3})\s+(.*)$", stripped)
        if m:
            blocks.append({"type": f"heading{len(m.group(1))}", "text": xml_safe(m.group(2).strip())})
            i += 1
            continue
        m = re.match(r"^(#{4,})\s+(.*)$", stripped)
        if m:
            # 四级以下标题（2026-12-26 审计 B1）：块 schema 只有三级标题样式，
            # 按 heading3 处理——此前落进下面的段落累积分支后，内层 while 的
            # break 条件含 startswith("#") 对当前行立即 break、i 不前进，外层
            # 原行重跑 → 死循环（python 100% CPU，Go 侧 300s 超时，整册导出失败）。
            blocks.append({"type": "heading3", "text": xml_safe(m.group(2).strip())})
            i += 1
            continue
        # table (collect consecutive |-| rows)
        if MARKDOWN_TABLE_RE.match(stripped):
            start = i
            rows = []
            while i < len(lines) and MARKDOWN_TABLE_RE.match(lines[i].strip()):
                cells = [xml_safe(c.strip()) for c in lines[i].strip().strip("|").split("|")]
                rows.append(cells)
                i += 1
            if len(rows) >= 2 and _is_table_separator(rows[1]):
                # row 1 = header, row 2 = separator (---) — drop it
                header = rows[0]
                data = [r for r in rows[2:]] if len(rows) > 2 else []
                blocks.append({"type": "table", "header": header, "rows": data})
            else:
                # GFM 口径（2026-12-26 审计 B8）：没有分隔行的 |-| 块不是表——
                # 此前 `if len(rows) >= 2` 之外整块静默丢弃，且 data=rows[2:] 无条件
                # 把第 2 行当分隔行吃掉（两行表丢一行数据且回执照报成功）。改按
                # 段落文本原样保留（诚实：模型写什么就渲染什么，不擅自编造表格
                # 结构），并进收尾回执的告警清单供对账。
                WARNINGS.append("Markdown 表缺分隔行（| --- |），未按表格渲染、按段落文本保留（%d 行）" % len(rows))
                blocks.append({"type": "paragraph", "text": "\n".join(l.strip() for l in lines[start:i])})
            continue
        # list (bulleted or numbered), collect consecutive
        list_m = re.match(r"^(\s*)([-*+]|\d+[.)])\s+(.*)$", stripped)
        if list_m and (list_m.group(2) in ("-", "*", "+") or list_m.group(2)[0].isdigit()):
            ordered = list_m.group(2)[0].isdigit()
            items = []
            while i < len(lines):
                lm = re.match(r"^\s*([-*+]|\d+[.)])\s+(.*)$", lines[i].strip())
                if not lm:
                    break
                items.append(xml_safe(lm.group(2)))
                i += 1
            blocks.append({"type": "list", "ordered": ordered, "items": items})
            continue
        # image line。此前两处会静默丢图（2026-12-24 丰宁实测 4 处图引只嵌进 3 张）：
        # ① 带引用前缀「> 」的图行不认；② 图行紧跟在正文行后面（中间无空行）被下面
        # 的段落累积吃进上一段——两种都把 Markdown 原样印进交付物，图引对账也数不到。
        img = IMAGE_LINE_RE.match(stripped)
        if img:
            blocks.append({"type": "image", "path": img.group(2), "alt": xml_safe(img.group(1))})
            i += 1
            continue
        # paragraph — merge consecutive non-empty lines; 题注行单独拆出（转域）
        buf = []
        enter = i
        while i < len(lines):
            s = lines[i].strip()
            if (not s or s.startswith("#") or s.startswith("```") or MARKDOWN_TABLE_RE.match(s)
                    or re.match(r"^([-*+]|\d+[.)])\s+", s) or IMAGE_LINE_RE.match(s)):
                break
            if CAPTION_LINE_RE.match(s):
                flush_para(blocks, buf)
                blocks.append(caption_block(s))
            else:
                buf.append(xml_safe(s))
            i += 1
        if i == enter:
            # 进度保证（2026-12-26 审计 B1 第二层）：当前行不满足任何 break 条件
            # 却一行未消费（i 未前进）——无条件把当前行吃进 buf 前进一行，杜绝任何
            # 未来新形态的原地重跑死循环（`##无空格标签` 这类 # 开头但不满足标题
            # 形态的行按普通段落文本从这里走）。
            buf.append(xml_safe(lines[i].strip()))
            i += 1
        flush_para(blocks, buf)
        continue
    return blocks


def flush_para(blocks, buf):
    if buf:
        blocks.append({"type": "paragraph", "text": "\n".join(buf)})
        buf.clear()


def caption_block(line):
    m = CAPTION_LINE_RE.match(line.strip())
    return {"type": "caption", "kind": m.group(1), "chap": m.group(2),
            "seq": m.group(3), "suffix": m.group(4) or "",
            "title": xml_safe(m.group(5).strip())}


def caption_key(b):
    return f"{b['kind']}{b['chap']}-{b['seq']}"


def caption_bookmark_name(b):
    # 书签名禁连字符；首字母须为字母（下划线前缀同 Word _Ref 习惯）。
    return f"_Gaea{b['kind']}{b['chap']}_{b['seq']}"


# ── 格式模板（2026-11-24 方案格式模板线）────────────────────────────
# 登记模板=JSON 文件（格式参数一次性登记，方案编写直接引用，不再每次调格式）。
# 解析优先级由 Go 侧 resolveDocxTemplate 定（工作区 .gaea/templates/docx/ >
# 技能 format_templates/），python 只收 --template-file <绝对路径>。
# schema（v1）：base=内置模板继承面；font/fontSize/lineSpacing/pageSize/
# marginsCm/tableFill 全局；headings={"1".."3":{font,size,bold,color,
# pageBreakBefore,spaceBefore,spaceAfter}}（缺省级推 base+内置偏移）；
# numbering=false 字面 | ["第%1章","%1.%2","%1.%2.%3"] 自定层级 | 缺省继承 base；
# headerBorder/coverStyle("bid"|"standard") 页眉框线与封面形态。
# 模板字段清单（校验与 --print-schema 的单一事实源）。2026-12-24 太化南厂基坑支护
# 实测反馈 2.2：schema 只写「见 normalize_template」、没文档没校验——marginsCm 写成
# 对象直接 KeyError: 0 堆栈，tableFontSize 写了被静默忽略，coverStyle 写 simple
# 实际按 standard。现在字段级报错、不认识的字段点名。
_TEMPLATE_TOP_KEYS = {
    "base": "继承的内置模板名：通用/公文/报告/合同/标书/技术方案（正式）/技术方案（精简）",
    "description": "模板说明（文字，不参与排版）",
    "font": "正文字体名，如 宋体",
    "headingFont": "各级标题字体（headings 里单独给了以它为准）",
    "fontSize": "正文字号 pt（数字，6~30）",
    "lineSpacing": "行距倍数（数字，0.8~3）",
    "pageSize": "A4 或 Letter",
    "marginsCm": "页边距 [上, 下, 左, 右]——4 个数字的数组，单位 cm",
    "tableFill": "表头底色，6 位十六进制（不带 #），如 E8EEF5",
    "headings": "标题样式：{\"1\"|\"2\"|\"3\": {font, size, bold, color, pageBreakBefore, spaceBefore, spaceAfter}}",
    "numbering": "false=标题用字面编号不联动；或层级格式数组 [\"第%1章\", \"%1.%2\", \"%1.%2.%3\"]",
    "caption": "题注样式 {font, size, bold, center}",
    "coverStyle": "封面形态：standard（标题+副题+署名）或 bid（标书五要素）",
    "headerBorder": "页眉下框线（true/false）",
    "headerText": "页眉缺省文字（调用传参优先）",
    "footerText": "页脚缺省文字（调用传参优先；可含 {page}）",
    "bid": "标书语义 true/false（封面/页眉/章另起页的缺省随标书）",
    "imageWidth": "插图宽度：text=满版心（放大以有效分辨率≥150ppi 为限）或 max=原生宽度、只在超版心时缩",
}
_HEADING_KEYS = {
    "font": "字体名", "size": "字号 pt（数字）", "bold": "是否加粗（true/false）",
    "color": "颜色：6 位十六进制字符串或 [r, g, b]", "pageBreakBefore": "是否另起页（true/false）",
    "spaceBefore": "段前 pt（数字）", "spaceAfter": "段后 pt（数字）",
}
_CAPTION_KEYS = {"font": "字体名", "size": "字号 pt（数字）", "bold": "是否加粗（true/false）", "center": "是否居中（true/false）"}


class TemplateError(Exception):
    """登记格式模板的字段级错误（人话消息，不带堆栈）。"""


class BuildError(Exception):
    """文档构建失败的块级人话错误（2026-12-26 审计 B10）：带块序号，main 里进
    人话闸——此前 lxml 的 ValueError / JSONDecodeError 全裸堆栈到 stderr，
    「哪块哪行」无从定位。"""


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


def validate_template(raw):
    """登记格式模板的字段级校验，返回错误清单（空=通过）。类型错误指明期望类型，
    不认识的字段点名——不再等到 python-docx 深处抛堆栈。"""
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
        if v is not None and not isinstance(v, bool):
            errs.append("%s：期望 true/false，收到 %s" % (k, _show(v)))
    for k in ("font", "headingFont", "tableFill", "headerText", "footerText"):
        v = raw.get(k)
        if v is not None and not isinstance(v, str):
            errs.append("%s：期望字符串，收到 %s" % (k, _show(v)))
    if not _color_ok(raw.get("tableFill", "D5E8F0")):
        errs.append("tableFill：期望 6 位十六进制颜色（如 E8EEF5），收到 %s" % _show(raw.get("tableFill")))
    n = raw.get("numbering")
    if n is not None and n is not False and not (isinstance(n, list) and 1 <= len(n) <= 3 and all(isinstance(x, str) and x.strip() for x in n)):
        errs.append("numbering：期望 false 或 1~3 个层级格式字符串的数组（如 [\"第%1章\", \"%1.%2\"]），收到 %s" % _show(n))
    for k in ("font", "headerText", "footerText"):
        v = raw.get(k)
        if isinstance(v, str) and not v.strip():
            errs.append("%s：空串——不想要这个字段就删掉它" % k)
    hs = raw.get("headings")
    if hs is not None:
        if not isinstance(hs, dict):
            errs.append("headings：期望对象 {\"1\": {...}, \"2\": {...}, \"3\": {...}}，收到 %s" % _show(hs))
        else:
            for lvl, d in hs.items():
                if str(lvl) not in ("1", "2", "3"):
                    errs.append("headings.%s：层级键只能是 \"1\"/\"2\"/\"3\"（字符串）" % _show(lvl))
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
    return errs


class _InheritSentinel(object):
    """numbering 缺省哨兵（继承 base）——fbmyb6zf88-0：裸 object() 的 str 是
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


def normalize_template(raw, base_key):
    """登记模板 JSON → 归一规格（builtin 键走 TEMPLATES 同一出口）。缺省层=
    内置同名规格（BUILTIN_TEMPLATES）——登记模板写 base 继承、只改个别项；
    显式写了的（含 false/0）压过缺省。"""
    base = TEMPLATES.get(base_key) or TEMPLATES["通用"]
    merged = dict(BUILTIN_TEMPLATES.get(base_key) or {})
    merged.update(raw or {})
    size = float(merged.get("fontSize") or 12)
    base_sizes = {1: size + 4, 2: size + 2, 3: size + 0.5}
    font = merged.get("font") or base["font"] or FALLBACK_FONT
    heading_font_default = merged.get("headingFont") or base.get("headingFont") or ""
    headings_raw = merged.get("headings") or {}
    cap = merged.get("caption") or {}
    spec = {
        "bid": bool(merged.get("bid", base_key == "标书")),
        # 编号缺省层的事实源（2026-12-26 审计 B4）：模板自己的 base——build 按
        # bid 反推伪 base 会把 {"base":"公文"} 的登记模板当成通用，标题挂上
        # 「第1章/1.1」叠在公文字面编号上（HEADING_NUMBERING 注释点名的「内容
        # 损伤」形态）。build 只读这个键，不再自算。
        "numberingBase": base_key,
        "font": font,
        "fontSize": size,
        "lineSpacing": float(merged.get("lineSpacing") or 1.5),
        "pageSize": merged.get("pageSize") or "A4",
        "marginsCm": merged.get("marginsCm") or [2.54, 2.54, 3.17, 3.17],
        "tableFill": merged.get("tableFill") or base.get("fill") or "D5E8F0",
        "coverStyle": merged.get("coverStyle") or ("bid" if base_key == "标书" else "standard"),
        "headerBorder": bool(merged.get("headerBorder", base_key == "标书")),
        "imageWidth": merged.get("imageWidth") or "max",
        # 页眉/页脚文本缺省（调用时传参优先；页脚 Go 链恒传「第 {page} 页」，此
        # 字段主要给 CLI 直用面）。
        "headerText": merged.get("headerText") or "",
        "footerText": merged.get("footerText") or "",
        "numbering": merged.get("numbering", _INHERIT),
        "caption": None,
        "headingStyles": {},
    }
    if cap:
        spec["caption"] = {
            "font": cap.get("font") or font,
            "size": float(cap["size"]) if cap.get("size") is not None else size,
            "bold": bool(cap.get("bold", False)),
            "center": bool(cap.get("center", True)),
        }
    for lvl in (1, 2, 3):
        d = headings_raw.get(str(lvl)) or {}
        spec["headingStyles"][lvl] = {
            "font": d.get("font") or heading_font_default or font,
            "size": float(d["size"]) if d.get("size") is not None else base_sizes[lvl],
            "bold": bool(d.get("bold", True)),
            "color": _parse_color(d.get("color"), base.get("heading", (0, 0, 0))),
            "pageBreakBefore": bool(d.get("pageBreakBefore", lvl == 1 and base_key == "标书")),
            "spaceBefore": float(d.get("spaceBefore", 12 if lvl <= 2 else 8)),
            "spaceAfter": float(d.get("spaceAfter", 6)),
        }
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



# 标题样式落样式表层（run 直接格式同款双保险；章标题另起页按模板）——样式层
# 的 pageBreakBefore/字体正是 longdoc_verify book 读数所查面，生成端与验证端同源。
def apply_heading_styles(doc, spec):
    for lvl in (1, 2, 3):
        hs = spec["headingStyles"][lvl]
        st = doc.styles[f"Heading {lvl}"]
        st.font.name = hs["font"]
        st.font.size = Pt(hs["size"])
        st.font.bold = hs["bold"]
        st.font.color.rgb = RGBColor(*hs["color"])
        rPr = st.element.get_or_add_rPr()
        rFonts = rPr.find(qn("w:rFonts"))
        if rFonts is None:
            rFonts = OxmlElement("w:rFonts")
            rPr.append(rFonts)
        rFonts.set(qn("w:ascii"), hs["font"])
        rFonts.set(qn("w:hAnsi"), hs["font"])
        rFonts.set(qn("w:eastAsia"), hs["font"])
        if hs["pageBreakBefore"]:
            st.paragraph_format.page_break_before = True


def add_body_title(doc, title, spec):
    """正文首行的文档标题（--title-in-body）：普通段落——居中、加粗、取一级标题的
    字体字号与颜色，不用标题样式，所以不进目录域、不进编号序列；其后首个标题不
    另起页（render_blocks no_break_first），标题与第 1 章同处正文首页。
    2026-12-24 太化南厂基坑支护实测反馈 4.1：此前整册标题被当一级标题拼在正文
    前——章另起页的模板里它独占一页，目录还多出一条。"""
    hs = spec["headingStyles"][1]
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(hs["spaceAfter"] or 12)
    set_run_font(p.add_run(title), hs["font"], hs["size"], bold=True, color=hs["color"])


def build(doc, title, subtitle, author, opts, blocks):
    template_file = opts.get("templateFile") or ""
    if template_file:
        spec = load_format_template(template_file)
    else:
        tmpl_key = opts.get("template") or "通用"
        spec = builtin_spec(tmpl_key)
    bid = spec["bid"]
    n = spec["numbering"]
    # 编号缺省层按模板自己的 base 查（2026-12-26 审计 B4，normalize_template
    # 带进 spec 的 numberingBase）——此前按 bid 反推伪 base，「公文」这一特例
    # 失效、登记 base=公文 的模板被当通用挂多级编号。
    if n is _INHERIT or n is None:
        numbering_fmts = HEADING_NUMBERING.get(spec.get("numberingBase") or "通用", _NUM_STD)
    elif n is False:
        numbering_fmts = None
    else:
        numbering_fmts = [str(x) for x in n]
    # 显式开关压过模板缺省（auto=按模板；off=文学成册等字面口径——「序章」这类
    # 无编号章名被挂上「第1章」是内容损伤）。
    hn = str(opts.get("headingNumbering") or "auto").lower()
    if hn == "off":
        numbering_fmts = None
    elif hn == "on" and numbering_fmts is None:
        numbering_fmts = _NUM_STD
    font = opts.get("font") or spec["font"] or FALLBACK_FONT
    style = {
        "table_fill": spec["tableFill"],
        "headingStyles": spec["headingStyles"],
        "caption": spec["caption"],
        "imageWidth": spec.get("imageWidth", "max"),
    }
    size = float(opts.get("fontSize") or spec["fontSize"] or 12)
    line_spacing = float(opts.get("lineSpacing") or spec["lineSpacing"])
    sec = setup_section(doc, opts.get("pageSize") or spec["pageSize"],
                        opts.get("marginsCm") or spec["marginsCm"])
    # 页眉缺省序：调用传参 > 模板登记 > 标书取投标人（P0-2 建议④）。
    header_text = opts.get("header") or spec["headerText"]
    if not header_text and bid and author:
        header_text = author
    footer_text = opts.get("footer")
    if footer_text in (None, "") and spec["footerText"]:
        footer_text = spec["footerText"]
    add_header_footer(sec, header_text, footer_text, font, size, header_border=spec["headerBorder"])
    cover_color = spec["headingStyles"][1]["color"]
    if opts.get("cover"):
        if spec["coverStyle"] == "bid":
            add_cover_bid(doc, title, subtitle, author,
                          opts.get("bidCopy") or "正本",
                          opts.get("bidDate") or date.today().strftime("%Y 年 %m 月 %d 日"),
                          font, size)
        else:
            add_cover(doc, title, subtitle, author, font, size, cover_color)
    if opts.get("toc"):
        tab_at = int(sec.page_width or 0) - int(sec.left_margin or 0) - int(sec.right_margin or 0)
        if opts.get("tocEntries"):
            add_toc_static(doc, decorate_toc_entries(opts["tocEntries"], numbering_fmts, title), font, size, tab_at)
        else:
            add_toc(doc, font, size)
    apply_heading_styles(doc, spec)
    if numbering_fmts:
        apply_heading_numbering(doc, numbering_fmts)
    # 文档标题进正文首行（longdoc_build 无封面时的缺省）：普通段落，见 add_body_title。
    title_in_body = bool(opts.get("titleInBody")) and bool((title or "").strip())
    if title_in_body:
        add_body_title(doc, title.strip(), spec)
    # 题注书签表：撞号时首题注持签（撞号本身由 longdoc_verify 机检拦）。
    caption_marks = {}
    if numbering_fmts:
        for b in blocks:
            if b.get("type") == "caption":
                caption_marks.setdefault(caption_key(b), caption_bookmark_name(b))
    render_blocks(doc, blocks, font, size, line_spacing, style,
                  number_headings=numbering_fmts is not None,
                  unnumber_idx=find_title_block_index(blocks, title),
                  caption_marks=caption_marks,
                  no_break_first=title_in_body)
    # default style so hand-added paragraphs use the same font
    normal = doc.styles["Normal"]
    normal.font.name = font
    normal.font.size = Pt(size)
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), font)



# 图片加载失败记账（A3：失败即整体拒绝导出，见 main 的硬失败闸）。
FAILED_IMAGES = []

# 当前渲染中的块序号（1-based；render_blocks 每 block 记账、收尾归零）——
# 构建错误人话闸的定位线索（2026-12-26 审计 B10）。
_RENDER_BLOCK_NO = [0]

# 图片相对路径的解析基点（main 里按 --output/--base-dir 赋值）。
OUTPUT_PATH = ""
BASE_DIR = ""


def resolve_image_path(p):
    """图片路径解析（2026-12-03 echart→docx 四坑之②）：绝对路径原样；相对路径
    依次按进程 cwd、输出 docx 同目录、--base-dir（工作区根，与 office_generate
    的 output_path 口径一致）解析，取第一个存在的。都不在返回 None。

    旧实现把相对路径直接交给 python-docx，按进程 cwd（gaea.exe 的工作目录）
    解析——工作区相对与输出目录相对两种写法全都找不到，模型只能改绝对路径。
    """
    if not p or os.path.isabs(p):
        return p
    for root in (os.getcwd(), os.path.dirname(os.path.abspath(OUTPUT_PATH)), BASE_DIR):
        if not root:
            continue
        cand = os.path.join(root, p)
        if os.path.isfile(cand):
            return cand
    return None


# 各图落纸读数（create_docx.py 收尾回执的 images_detail；Go 侧据此告警）。
IMAGE_METRICS = []
# 满版心放大时的有效分辨率下限：低于它就不放大（放大也只会更糊）。
_IMAGE_MIN_PPI = 150.0


def _png_has_phys(path):
    """PNG 是否带 pHYs（dpi 元数据）。python-docx 对没有 pHYs 的 PNG 按 72dpi 估
    原生尺寸——1654px 的图会被当成 23 英寸宽，「原生宽/缩放比例」全是假数，
    这时不报缩放读数（matplotlib 出的 PNG 都带 pHYs，不受影响）。"""
    try:
        with open(path, "rb") as f:
            if f.read(8) != b"\x89PNG\r\n\x1a\n":
                return True  # 非 PNG：按 python-docx 读到的 dpi 算
            while True:
                lenb = f.read(4)
                typ = f.read(4)
                if len(lenb) < 4 or len(typ) < 4:
                    return False
                if typ == b"pHYs":
                    return True
                if typ in (b"IDAT", b"IEND"):
                    return False
                f.seek(4 + int.from_bytes(lenb, "big"), 1)  # 数据 + CRC
    except Exception:
        return True


def _image_native(shape, doc):
    """内嵌图的原生像素、横向 dpi、原生尺寸是否可信（带 dpi 元数据）。"""
    try:
        blip = shape._inline.graphic.graphicData.pic.blipFill.blip
        img = doc.part.related_parts[blip.embed].image
        return int(img.px_width or 0), int(img.px_height or 0), float(img.horz_dpi or 72)
    except Exception:
        return 0, 0, 0.0


def add_doc_picture(doc, path, mode="max"):
    """插图宽度。mode="max"：按原生印刷宽度插，超过版心宽才缩到版心宽（旧行为）。
    mode="text"（模板 imageWidth:text，技术方案两档缺省）：满版心插入——图按 7~10
    英寸画布出、插进 14~15cm 版心后图内字缩到 5pt 是实测两轮返工的根源
    （2026-12-24 太化南厂基坑支护实测反馈 5.1）；放大以有效分辨率不低于
    _IMAGE_MIN_PPI 为限。每图记一条落纸读数（IMAGE_METRICS）。"""
    sec = doc.sections[-1]
    avail = int(sec.page_width or 0) - int(sec.left_margin or 0) - int(sec.right_margin or 0)
    shape = doc.add_picture(path)
    native = int(shape.width)
    px_w, px_h, _dpi = _image_native(shape, doc)
    native_known = native > 0 and _png_has_phys(path)
    target = None
    if avail > 0:
        if native > avail:
            target = avail
        elif mode == "text" and native < avail and px_w:
            cap = int(px_w / _IMAGE_MIN_PPI * 914400)
            target = max(native, min(avail, cap))
    if target and target != native:
        ratio = target / native
        shape.width = target
        shape.height = int(int(shape.height) * ratio)
    width = int(shape.width)
    IMAGE_METRICS.append({
        "path": path,
        "px_w": px_w,
        "px_h": px_h,
        "native_in": round(native / 914400, 2) if native_known else 0,
        "inserted_cm": round(width / 360000, 2),
        "eff_ppi": round(px_w / (width / 914400)) if px_w and width else 0,
        "scale": round(width / native, 3) if native_known else 0,
    })
    return shape



TEMPLATE_SCHEMA_DOC = """格式模板 JSON 字段（--template-file / 工作区 .gaea/templates/docx/<名>.json）
""" + "".join("  %-14s %s\n" % (k, v) for k, v in _TEMPLATE_TOP_KEYS.items()) + \
    "  headings 每级可写：" + "，".join("%s=%s" % (k, v) for k, v in _HEADING_KEYS.items()) + """
示例（正式技术方案，可直接抄）：
{
  "base": "技术方案（正式）",
  "description": "XX 类技术方案版式",
  "font": "宋体", "fontSize": 10.5, "lineSpacing": 1.25, "pageSize": "A4",
  "marginsCm": [2.2, 2.1, 2.2, 2.2], "tableFill": "E8EEF5",
  "coverStyle": "standard", "headerBorder": false, "imageWidth": "text",
  "headings": {
    "1": {"font": "黑体", "size": 16, "bold": true, "color": "000000", "pageBreakBefore": true, "spaceBefore": 0, "spaceAfter": 12},
    "2": {"font": "黑体", "size": 13, "bold": true, "color": "000000", "spaceBefore": 10, "spaceAfter": 4},
    "3": {"font": "黑体", "size": 11, "bold": true, "color": "000000", "spaceBefore": 6, "spaceAfter": 2}
  }
}
内置模板（template 直接传名）：""" + " / ".join(TEMPLATES) + """
校验单个模板文件：python create_docx.py --check-template <模板.json>（通过打印归一后的规格，字段有误逐条列出、退出码 3）
"""


def main():
    ap = argparse.ArgumentParser(description="Create a .docx from Markdown or JSON spec")
    ap.add_argument("input", nargs="?", help="Markdown (.md) or JSON spec file")
    ap.add_argument("output", nargs="?", help="output .docx path")
    ap.add_argument("--spec", action="store_true", help="input is a JSON spec")
    ap.add_argument("--title", default="")
    ap.add_argument("--cover", action="store_true")
    ap.add_argument("--toc", action="store_true")
    ap.add_argument("--header", default="")
    ap.add_argument("--footer", default="第 {page} 页")
    ap.add_argument("--font", default="")
    ap.add_argument("--template", default="通用", help="通用|公文|报告|合同|标书|技术方案（正式）|技术方案（精简）")
    ap.add_argument("--subtitle", default="", help="副题（标书=包号）")
    ap.add_argument("--author", default="", help="署名（标书=投标人）")
    ap.add_argument("--bid-copy", default="正本", help="标书封面正本/副本标记")
    ap.add_argument("--bid-date", default="", help="标书封面日期（缺省=今天）")
    ap.add_argument("--toc-spec", default="", help="静态目录 JSON 文件：[{text,level,page}]，代替 TOC 域（页码由两遍法回填）")
    ap.add_argument("--heading-numbering", default="auto", choices=["auto", "on", "off"], help="标题/图表编号联动：auto=按模板（公文 off），off=全字面（文学成册）")
    ap.add_argument("--template-file", default="", help="登记格式模板 JSON（格式参数一次性登记：字体/标题层级/编号/页眉框线/封面形态）；给定时代替 --template")
    ap.add_argument("--base-dir", default="", help="图片相对路径的第三解析基点（工作区根；office_generate 传入）。前两个基点恒为进程 cwd 与输出 docx 同目录")
    ap.add_argument("--title-in-body", action="store_true", help="文档标题进正文首行（普通居中段落，不进目录不编号，其后首个标题不另起页）；不给则标题只上封面/页眉")
    ap.add_argument("--check-template", default="", help="只校验这份格式模板 JSON（字段级报错；通过则打印归一后的规格），不生成文档")
    ap.add_argument("--print-schema", action="store_true", help="打印格式模板字段说明与示例后退出")
    args = ap.parse_args()

    if args.print_schema:
        print(TEMPLATE_SCHEMA_DOC)
        return 0
    if args.check_template:
        try:
            spec = load_format_template(args.check_template)
        except TemplateError as e:
            print(str(e), file=sys.stderr)
            return 3
        except OSError as e:
            print("读不到模板文件：%s" % e, file=sys.stderr)
            return 3
        print(json.dumps(spec, ensure_ascii=False, indent=2, default=str))
        return 0
    if not args.input or not args.output:
        ap.error("需要 input 与 output（只校验模板用 --check-template，看字段用 --print-schema）")

    global OUTPUT_PATH, BASE_DIR
    OUTPUT_PATH = os.path.abspath(args.output)
    BASE_DIR = os.path.abspath(args.base_dir) if args.base_dir else ""

    with open(args.input, encoding="utf-8") as f:
        raw = f.read()

    if args.spec:
        try:
            spec = json.loads(raw)
        except json.JSONDecodeError as e:
            # 坏 spec 人话闸（2026-12-26 审计 B10）：JSONDecodeError 裸堆栈不带
            # 文件名，模型对着堆栈猜；行号列号 JSONDecodeError 自带。
            print("文档 spec 不是合法 JSON：%s（第 %d 行第 %d 列）——检查引号/逗号/截断后重试"
                  % (args.input, e.lineno, e.colno), file=sys.stderr)
            return 3
        spec = sanitize_json_strings(spec)
        opts = spec
        title = spec.get("title") or "未命名文档"
        subtitle = spec.get("subtitle") or ""
        author = spec.get("author") or ""
        blocks = spec.get("blocks", [])
    else:
        blocks = parse_markdown(raw)
        title = xml_safe(args.title) or next((b["text"] for b in blocks if b["type"] == "heading1"), "未命名文档")
        subtitle = xml_safe(args.subtitle)
        author = xml_safe(args.author)
        opts = {
            "cover": args.cover,
            "toc": args.toc,
            "header": xml_safe(args.header),
            "footer": xml_safe(args.footer),
            "font": args.font,
            "template": args.template,
            "bidCopy": xml_safe(args.bid_copy),
            "bidDate": xml_safe(args.bid_date),
            "headingNumbering": args.heading_numbering,
            "templateFile": args.template_file,
            "titleInBody": args.title_in_body,
        }
        if args.toc_spec:
            with open(args.toc_spec, encoding="utf-8") as tf:
                opts["tocEntries"] = sanitize_json_strings(json.load(tf))

    doc = Document()
    try:
        build(doc, title, subtitle, author, opts, blocks)
    except TemplateError as e:
        # 模板字段级错误：人话消息、不带堆栈（此前 KeyError: 0 一路抛到 python-docx 深处）。
        print(str(e), file=sys.stderr)
        return 3
    except BuildError as e:
        print(str(e), file=sys.stderr)
        return 3
    except Exception as e:
        # 未预期构建错误也进人话闸（2026-12-26 审计 B10）：裸堆栈对模型无用，
        # 报异常类型+消息+当前块号；排查时设 GAEA_DOCX_DEBUG=1 重跑看完整堆栈。
        if os.environ.get("GAEA_DOCX_DEBUG") == "1":
            raise
        at = "（第 %d 块附近）" % _RENDER_BLOCK_NO[0] if _RENDER_BLOCK_NO[0] else ""
        print("文档构建失败%s：%s：%s——先查这块内容是否含特殊字符/字段是否合 spec；设 GAEA_DOCX_DEBUG=1 重跑可看完整堆栈"
              % (at, type(e).__name__, e), file=sys.stderr)
        return 3
    # A3 硬失败闸：有图片没嵌进去就拒绝产出——绝不导出「图全是失败提示」的整册。
    if FAILED_IMAGES:
        print("[docx] 图片加载失败 %d 处，拒绝导出（相对路径按输出目录/工作区根解析；检查路径或改绝对路径后重试）: %s"
              % (len(FAILED_IMAGES), "; ".join(FAILED_IMAGES)), file=sys.stderr)
        return 2
    doc.save(args.output)

    # verify by reopening
    check = Document(args.output)
    receipt = {"ok": True, "path": args.output, "paragraphs": len(check.paragraphs),
               "tables": len(check.tables), "images": len(check.inline_shapes),
               "images_detail": IMAGE_METRICS}
    if WARNINGS:
        # 非致命告警（B8：缺分隔行的 Markdown 表等）——如实记账，不静默。
        receipt["warnings"] = list(WARNINGS)
    print(json.dumps(receipt, ensure_ascii=False))
    return 0



if __name__ == "__main__":
    sys.exit(main())
