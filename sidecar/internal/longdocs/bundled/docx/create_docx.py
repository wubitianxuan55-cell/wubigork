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

Markdown mode parses: #/##/###/####/##### headings（六级及更深按五级）, paragraphs,
|-| tables, -/1. lists, ``` fenced code, and images ![alt](path)——连续图引行
（中间无空行/无题注行/无其他块）成同排图组（imagegroup），单张仍是 image。

Image paths: absolute, or relative — resolved in turn against the process
cwd, the output .docx's directory, and --base-dir (the workspace root
office_generate passes), first existing wins. Pictures are placed at their
native printed size (PNG/JPEG dpi metadata) and shrunk only when wider than
the text column.

格式模板（schema v2）与具名样式体系在 docx_style_engine（同目录成套，纯库）——
本文件是 md → docx 生成器；--template-spec 打印归一后的 v2 规格 JSON（Go 侧
读 toc.levels / sections 的单一出口）。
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

# 样式引擎（同目录成套）：模板 v2 校验/归一、具名样式、多级编号、<red> 切分、
# 表格样式、题注/目录/分节构建。物化按整目录成套（Go 侧 bundledSkillDirs 目录
# 映射）——缺件即整体失败，单跑一个文件没有意义。
try:
    import docx_style_engine as _engine
except ImportError:
    sys.stderr.write("[docx] 内嵌脚本未成套物化：缺 docx_style_engine.py（须与 create_docx.py 同目录成套）"
                     "——重新物化内嵌技能目录后重试\n")
    sys.exit(2)

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor, Twips

# 同名转发（生成器内部照旧按本模块名引用；单一实现在引擎）。
from docx_style_engine import (
    BUILTIN_TEMPLATES,
    HEADING_NUMBERING,
    TEMPLATES,
    TEMPLATE_SCHEMA_DOC,
    TemplateError,
    _NUM_STD,
    _INHERIT,
    add_caption,
    add_field,
    add_field_simple,
    add_toc_static,
    apply_heading_numbering,
    apply_table_style,
    bookmark_end,
    bookmark_start,
    builtin_spec,
    caption_bookmark_name,
    caption_key,
    clear_core_props,
    decorate_toc_entries,
    ensure_style_system,
    load_format_template,
    match_col_widths,
    normalize_template,
    set_run_font,
    setup_sections,
    split_inline_runs,
    strip_heading_number,
    unnumber_paragraph,
    validate_template,
    write_header_footer,
)


FALLBACK_FONT = "宋体"

# 内置模板名（带引号落源码不是装饰：docxscriptcaps.go 的 scanDocxScript 按
# 「带引号的整名」探测工作区播种的旧脚本认不认后加的内置模板——模板字典搬到
# docx_style_engine 后，这份名册是生成器侧的探测面）。
_BUILTIN_TEMPLATE_NAMES = ["通用", "公文", "报告", "合同", "标书", "技术方案（正式）", "技术方案（精简）", "报告（规范字号版）"]


# 题注行（与 longdoc_verify ldvCaptionRe 同源口径：行首 图/表N-M[字母]，索引区
# 行是列表项、以「-」开头不落此匹配；"> " 引用前缀兼容）。
CAPTION_LINE_RE = re.compile(r"^(?:>\s*)?(图|表)\s*([0-9]+)\s*[-–—]\s*([0-9]+)([A-Za-z])?\s+(.+)$")
# 正文引用 token（与 ldvRefRe 同源：行中 图/表N-M[字母]）。
REF_TOKEN_RE = re.compile(r"(图|表)\s*([0-9]+)\s*[-–—]\s*([0-9]+)([A-Za-z])?")


class BuildError(Exception):
    """文档构建失败的块级人话错误（2026-12-26 审计 B10）：带块序号，main 里进
    人话闸——此前 lxml 的 ValueError / JSONDecodeError 全裸堆栈到 stderr，
    「哪块哪行」无从定位。"""


def add_plain_run(p, text, font, size, bold=False, color=None):
    """run 落段：font=None（样式层模式）→ 素 run、只带红字颜色；否则直接格式
    （旧路径）。红字 FF0000 两种模式都落 run 颜色（占位红字要显眼）。"""
    r = p.add_run(text)
    if font is not None:
        set_run_font(r, font, size, bold=bold, color=color)
    elif color is not None:
        r.font.color.rgb = RGBColor(*color)
    return r


def emit_with_refs(p, text, font, size, caption_marks, color=None):
    """正文渲染：图/表N-M 引用 token（有对应题注的）包成 REF 域（缓存=原字面），
    其余原样——书签不存在的不动，避免把年份区间之类的数字误接域。
    （<red> 切分在 emit_text 先做——本函数只管一个片段内的 REF 域叠加。）"""
    if not caption_marks:
        add_plain_run(p, text, font, size, color=color)
        return
    pos = 0
    for m in REF_TOKEN_RE.finditer(text):
        name = caption_marks.get(f"{m.group(1)}{m.group(2)}-{m.group(3)}")
        if not name:
            continue
        if m.start() > pos:
            add_plain_run(p, text[pos:m.start()], font, size, color=color)
        run = p.add_run(m.group(0))
        if font is not None:
            set_run_font(run, font, size, color=color)
        elif color is not None:
            run.font.color.rgb = RGBColor(*color)
        fld = OxmlElement("w:fldSimple")
        fld.set(qn("w:instr"), f"REF {name} \\h")
        fld.append(run._r)
        p._p.append(fld)
        pos = m.end()
    if pos < len(text):
        add_plain_run(p, text[pos:], font, size, color=color)


def emit_text(p, text, font, size, caption_marks):
    """先切 <red>…</red> 红字片段，再在各片段里做 REF 域叠加；未闭合的 <red>
    按普通文本原样保留并记 WARNINGS。题注不切（add_caption 自理）。"""
    parts, unclosed = split_inline_runs(text)
    if unclosed:
        WARNINGS.append("未闭合的 <red> 标记（缺 </red>），按普通文本原样保留：%s"
                        % (text[:40] + ("…" if len(text) > 40 else "")))
    for seg, color in parts:
        emit_with_refs(p, seg, font, size, caption_marks, color=color)


def emit_table_cell(p, text, font, size, bold=False):
    """表格单元格文本：切 <red>（红字占位在单元格里同样成立）；font=None（样式
    层）→ 素 run 带红字颜色。"""
    parts, unclosed = split_inline_runs(text)
    if unclosed:
        WARNINGS.append("未闭合的 <red> 标记（缺 </red>），按普通文本原样保留：%s"
                        % (text[:40] + ("…" if len(text) > 40 else "")))
    for seg, color in parts:
        add_plain_run(p, seg, font, size, bold=bold, color=color)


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


def unnumbered_flags(blocks, unnumbered, unnumber_idx):
    """unnumbered 传播（v2 numbering 对象形态）：命中的 H1 及其后直到下一个
    「被编号的 H1」之前的所有下级标题都不编号——段落级 numId=0 摘出、字面前缀
    不剥（保留字面）、章计数器不前进。返回块序号集合。"""
    prefixes = [str(p) for p in (unnumbered or [])]
    flags = set()
    current = False
    for idx, b in enumerate(blocks):
        btype = b.get("type", "")
        if not btype.startswith("heading"):
            continue
        try:
            lvl = int(btype[len("heading"):])
        except ValueError:
            continue
        if lvl == 1:
            current = (idx != unnumber_idx and
                       any(strip_heading_number(str(b.get("text", "")).strip()).startswith(p)
                           for p in prefixes))
            if idx == unnumber_idx or current:
                flags.add(idx)
        elif current:
            flags.add(idx)
    return flags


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


def add_toc(doc, font, size):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(p.add_run("目 录"), font, size + 4, bold=True)
    toc = doc.add_paragraph()
    add_field(toc, r'TOC \o "1-3" \h \z \u')
    # TOC needs a page break after it
    doc.add_page_break()


def add_cover(doc, title, subtitle, author, font, size, heading_color,
              cover_styles=None, cover_cfg=None, end_break="page"):
    """standard 封面。cover_styles（v2 cover 块在场的具名样式表）给出行样式
    （Cover*，run 不带直接格式）；showDate=true 时按 cover.date 追加日期行。
    end_break="section"（三节版式）以分节符收尾（由调用方 add_section），
    不再 page break——避免多出空白页。"""
    st_title = (cover_styles or {}).get("coverTitle")
    st_sub = (cover_styles or {}).get("coverSubtitle")
    st_author = (cover_styles or {}).get("coverAuthor")
    st_date = (cover_styles or {}).get("coverDate")
    for _ in range(6):
        doc.add_paragraph()
    p = doc.add_paragraph()
    if st_title is not None:
        p.style = st_title
        p.add_run(title)
    else:
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_run_font(p.add_run(title), font, size + 10, bold=True, color=heading_color)
    if subtitle:
        p = doc.add_paragraph()
        if st_sub is not None:
            p.style = st_sub
            p.add_run(subtitle)
        else:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            set_run_font(p.add_run(subtitle), font, size + 2, color=(0x40, 0x40, 0x40))
    if author:
        for _ in range(4):
            doc.add_paragraph()
        p = doc.add_paragraph()
        if st_author is not None:
            p.style = st_author
            p.add_run(author)
        else:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            set_run_font(p.add_run(author), font, size - 1, color=(0x60, 0x60, 0x60))
    if cover_cfg and cover_cfg.get("showDate") and cover_cfg.get("date"):
        p = doc.add_paragraph()
        if st_date is not None:
            p.style = st_date
            p.add_run(date.today().strftime("%Y 年 %m 月 %d 日"))
        else:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            dc = cover_cfg.get("date") or {}
            set_run_font(p.add_run(date.today().strftime("%Y 年 %m 月 %d 日")),
                         dc.get("font") or font, float(dc.get("size") or size))
    if end_break != "section":
        doc.add_page_break()


# 标书封面（P0-2：不留占位文字，封面五要素=正本标记/项目名/包号/投标人/日期）。
def add_cover_bid(doc, title, package, bidder, copy_mark, date_text, font, size,
                  end_break="page"):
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
    if end_break != "section":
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
# 单行不被拆开，管不住整表被分页切开）。模板 table.keepTogetherRows 可覆盖。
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


def add_table(doc, header, rows, font, size, fill, spacer=True,
              tbl_idx=0, table_cfg=None, sctx=None):
    """出表。v2 table 块在场（sctx 带表格样式）→ 挂表格样式（首行底纹/加粗/
    下边线由 tblStylePr firstRow 条件提供，单元格不再写直接底纹）、单元格段落
    走 TableHeader/TableText、vAlign 居中；否则 Table Grid + 直接格式（旧行为）。
    colWidths 表头签名命中用给定列宽，未命中照内容权重自动分配并记 WARNINGS。"""
    ncols = len(header)
    if ncols == 0:
        return None
    table = doc.add_table(rows=1, cols=ncols)
    tstyles = (sctx or {}).get("styles") or {}
    tstyle = tstyles.get("table")
    if tstyle is not None:
        apply_table_style(table, table_cfg, tstyle)
    else:
        table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    # 列宽写进 tblGrid（python-docx 对 column.width 赋值会同步写 gridCol 与各格
    # tcW）。签名命中=给定列宽（cm→twips）；未命中=内容权重分配。
    sec = doc.sections[-1] if doc.sections else None
    usable = _text_width_twips(sec)
    given = None
    if table_cfg:
        given = match_col_widths(header, table_cfg)
        if given is None and (table_cfg.get("colWidths") or []):
            WARNINGS.append("表 %d 列宽未命中签名、按内容自动分配（colWidths.header 须与表头各列 trim 后全等）" % tbl_idx)
    if given:
        widths = [int(round(Cm(w).twips)) for w in given]
        if len(widths) < ncols:
            widths += [0] * (ncols - len(widths))
    else:
        # 字宽（em，twips）= 表头字号 × 20：列宽下限按它估单元格内容宽度。
        widths = _table_col_widths(header, rows, usable, int(round(size * 20)))
    for i, col in enumerate(table.columns):
        col.width = Twips(widths[i])
    # 表头跨页重复（w:tblHeader）+ 全部行不拆分（w:cantSplit）。
    trPr = table.rows[0]._tr.get_or_add_trPr()
    trPr.append(OxmlElement("w:tblHeader"))
    for row in table.rows:
        _row_no_split(row._tr)
    hdr_para_style = tstyles.get("tableHeader")
    cell_para_style = tstyles.get("tableText")
    keep_rows = _TABLE_KEEP_ROWS
    if table_cfg and table_cfg.get("keepTogetherRows"):
        keep_rows = int(table_cfg["keepTogetherRows"])
    hdr = table.rows[0].cells
    for i, h in enumerate(header):
        hdr[i].text = ""
        p = hdr[i].paragraphs[0]
        if hdr_para_style is not None:
            p.style = hdr_para_style
            emit_table_cell(p, str(h), None, None)
        else:
            emit_table_cell(p, str(h), font, size, bold=True)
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
            if cell_para_style is not None:
                p.style = cell_para_style
                emit_table_cell(p, str(val), None, None)
            else:
                emit_table_cell(p, str(val), font, size - 0.5)
    # 表头行恒与下一行同页（长表页底不留孤表头）；小表整表同页。
    _keep_row_with_next(table.rows[0])
    if len(table.rows) <= keep_rows:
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
                  number_headings=True, unnumber_idx=-1, caption_marks=None,
                  no_break_first=False, unnumbered_flags_set=None):
    table_fill = style["table_fill"]
    heading_styles = style["headingStyles"]
    sctx = style.get("ctx") or {}
    styled = bool(sctx.get("styled"))
    body_style = (sctx.get("styles") or {}).get("body")
    unnumbered_flags_set = unnumbered_flags_set or set()
    first_heading = True
    for bidx, b in enumerate(blocks):
        # 当前块记账（2026-12-26 审计 B10）：构建中途炸掉时 main 的人话闸报
        # 「第 N 块附近」，不再让模型对着无定位的裸堆栈猜。
        _RENDER_BLOCK_NO[0] = bidx + 1
        btype = b.get("type", "paragraph")
        nxt = blocks[bidx + 1] if bidx + 1 < len(blocks) else None
        nxt_type = nxt.get("type") if nxt is not None else None
        after_table = bidx > 0 and blocks[bidx - 1].get("type") == "table"
        if btype[:7] == "heading" and btype[7:].isdigit():
            level = min(int(btype[7:]), 5)  # 六级及更深解析层已按五级；spec 直给的超深钳到 5
            hs = heading_styles[level]
            p = doc.add_paragraph()
            # 联动开=剥字面前缀（编号由多级列表引擎渲染）；unnumbered 命中的标题
            # 与整册大标题保留字面、段落级摘出（numId=0）；联动关=字面原样。
            numbered = number_headings and bidx not in unnumbered_flags_set
            htext = strip_heading_number(b.get("text", "")) if numbered else b.get("text", "")
            if styled:
                p.style = doc.styles[f"Heading {level}"]
                p.add_run(htext)
            else:
                p.paragraph_format.space_before = Pt(hs["spaceBefore"])
                p.paragraph_format.space_after = Pt(hs["spaceAfter"])
                # 联动开=剥字面前缀（编号由多级列表引擎渲染）；联动关=字面原样。
                set_run_font(p.add_run(htext), hs["font"], hs["size"], bold=hs["bold"], color=hs["color"])
                p.style = doc.styles[f"Heading {level}"]
                for r in p.runs:
                    set_run_font(r, hs["font"], hs["size"], bold=hs["bold"], color=hs["color"])
            # 正文首行有文档标题时，首个标题不另起页（标题与第 1 章同处正文首页；
            # 段落级直格式压过样式层的 pageBreakBefore）。
            if no_break_first and first_heading:
                p.paragraph_format.page_break_before = False
            first_heading = False
            # 整册大标题与 unnumbered 命中的标题：在册但不进编号序列
            if number_headings and not numbered:
                unnumber_paragraph(p)
        elif btype == "paragraph":
            p = doc.add_paragraph()
            para_style = body_style
            # 表注（v2 tableNote 块在场）：段首命中前缀的段落用表注样式（不缩进，
            # 字体字号/颜色由样式携带）。
            if styled and sctx.get("blocks", {}).get("tableNote"):
                text0 = str(b.get("text", "")).lstrip()
                prefixes = sctx["blocks"]["tableNote"].get("prefixes") or []
                if prefixes and any(text0.startswith(px) for px in prefixes):
                    para_style = (sctx.get("styles") or {}).get("tblNote")
            if para_style is not None:
                p.style = para_style
            else:
                p.paragraph_format.line_spacing = line_spacing
            if after_table:
                p.paragraph_format.space_before = Pt(6)
            emit_text(p, b.get("text", ""), font if para_style is None else None,
                      size if para_style is None else None,
                      caption_marks if number_headings else None)
        elif btype == "list":
            for item in b.get("items", []):
                p = doc.add_paragraph(style="List Number" if b.get("ordered") else "List Bullet")
                if body_style is None:
                    p.paragraph_format.line_spacing = line_spacing
                if after_table:
                    p.paragraph_format.space_before = Pt(6)
                    after_table = False
                emit_text(p, str(item), font if body_style is None else None,
                          size if body_style is None else None, None)
        elif btype == "table":
            style["tblIdx"][0] += 1
            add_table(doc, b.get("header", []), b.get("rows", []), font, size, table_fill,
                      spacer=(nxt_type == "table" or nxt_type is None),
                      tbl_idx=style["tblIdx"][0], table_cfg=style.get("tableCfg"),
                      sctx=sctx)
        elif btype == "imagegroup":
            render_image_group(doc, b, nxt, style, sctx, font, size, after_table)
        elif btype == "image":
            # 2026-11-21 复盘 A3：图片路径解析失败不再静默降级为占位文字（旧形态
            # 回执仍报成功、机检全绿，交付过 18 张图全是失败提示的整册）。改为
            # 记账，main 里统一硬失败（exit 2），不产出残缺交付物。
            resolved = resolve_image_path(b["path"])
            if resolved is None:
                FAILED_IMAGES.append(f"{b['path']} (相对路径按输出目录/工作区根均未找到)")
            else:
                try:
                    add_doc_picture(doc, resolved, style.get("imageWidth", "max"),
                                    para_style=(sctx.get("styles") or {}).get("figure") if styled else None)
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
            cap_styles = (sctx.get("styles") or {})
            sid = None
            if styled:
                sid = cap_styles.get("tblCaption") if b.get("kind") == "表" else cap_styles.get("figCaption")
            cp = add_caption(doc, b, font, size, caption_marks if number_headings else None,
                             caption_style=style.get("caption"),
                             style_id=sid)
            if after_table:
                cp.paragraph_format.space_before = Pt(6)
            # 表题注在表前：keepNext 让题注跟表体同页（表注孤行缺陷收口）。
            if nxt is not None and nxt.get("type") == "table":
                cp.paragraph_format.keep_with_next = True
        elif btype == "code":
            p = doc.add_paragraph()
            if body_style is not None:
                p.style = body_style
            else:
                p.paragraph_format.line_spacing = 1.15
            if after_table:
                p.paragraph_format.space_before = Pt(6)
            add_plain_run(p, b.get("text", ""), "Consolas" if body_style is None else None,
                          size - 1 if body_style is None else None)
            pPr = p._p.get_or_add_pPr()
            shd = OxmlElement("w:shd")
            shd.set(qn("w:val"), "clear")
            shd.set(qn("w:fill"), "F2F2F2")
            pPr.append(shd)
    _RENDER_BLOCK_NO[0] = 0


def render_image_group(doc, b, nxt, style, sctx, font, size, after_table):
    """图组（v2，V8 形态）：连续图引行=同一段落里 N 张 inline picture。两件
    LibreOffice 事实（对照实验 exp2.py/exp2 第二轮钉死）：
      ① python-docx 1.2.0 的 inline 模板不写 dist 属性，LO 给缺省环绕距离记
         0.32cm/侧（Word 缺省 0）——相邻图净空 0.64cm，去不去空格 run 一样，
         三图总占 16.98cm > 版心必折行 → 组内每张图的 wp:inline 显式写
         distT/B/L/R=0；
      ② 几何由制表位定、不靠空格宽度：段落加**居中式制表位**于 (k+0.5)×slot0
         （slot0=版心宽/n，k=0..n−1），每张图前一个制表符 run（首张也要），
         图宽上限 = slot0 − groupGap。V8 实测：三图 [2.62–7.78][8.02–13.17]
         [13.42–18.58]cm，间隙 0.24cm，全部同排、按槽居中。
    后随题注行时图组段 keepNext；每张图记一条落纸读数（带 group 序号）；无题注
    的图组记 WARNINGS。任一图解析失败 → FAILED_IMAGES（main 硬失败），不产出
    半组图。只动图组路径——单图路径（add_doc_picture）一个字节不动（零漂移）。"""
    paths = [str(p) for p in b.get("paths") or []]
    resolved = []
    for path in paths:
        r = resolve_image_path(path)
        if r is None:
            FAILED_IMAGES.append(f"{path} (相对路径按输出目录/工作区根均未找到)")
        else:
            resolved.append(r)
    if not resolved:
        return
    fig_styles = (sctx.get("styles") or {})
    fig_style = fig_styles.get("figure")
    gap_cm = 0.25
    if sctx.get("blocks", {}).get("figure"):
        gap_cm = float(sctx["blocks"]["figure"].get("groupGapCm", 0.25))
    sec = doc.sections[-1] if doc.sections else None
    avail = _text_width_twips(sec) * 635  # twips → EMU
    n = len(resolved)
    slot0 = max(914400 // 10, avail // n)
    cap = max(914400 // 10, slot0 - int(Cm(gap_cm)))
    mode = style.get("imageWidth", "max")
    style["groupNo"][0] += 1
    gno = style["groupNo"][0]
    p = doc.add_paragraph()
    if fig_style is not None:
        p.style = fig_style
    if after_table:
        p.paragraph_format.space_before = Pt(6)
    # 居中式制表位槽：第 k 张的槽心在 (k+0.5)×slot0，图在槽内居中、不靠空格宽。
    ts = p.paragraph_format.tab_stops
    for k in range(n):
        ts.add_tab_stop(int(slot0 * (k + 0.5)), WD_TAB_ALIGNMENT.CENTER)
    for i, rpath in enumerate(resolved):
        p.add_run("\t")
        run = p.add_run()
        try:
            shape = run.add_picture(rpath)
        except Exception as e:
            FAILED_IMAGES.append(f"{rpath} ({e})")
            return
        # LO 对缺省 inline 的环绕距离记 0.32cm/侧——显式 dist=0 压掉。
        inl = shape._inline
        for a in ("distT", "distB", "distL", "distR"):
            inl.set(a, "0")
        _fit_picture(shape, rpath, doc, cap, allow_upscale=(mode == "text"), group=gno)
    if nxt is not None and nxt.get("type") == "caption":
        p.paragraph_format.keep_with_next = True
    else:
        WARNINGS.append("第 %d 组图（%d 张）后无题注行——图组建议配题注（图 X-Y 形式）" % (gno, n))
    if fig_style is None:
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    IMAGE_GROUP_COUNT[0] += 1


def _fit_picture(shape, path, doc, cap_emu, allow_upscale, group=None):
    """把已插入的图缩放进 cap_emu（组内槽宽）：原生宽度上限（原生更窄不放大，
    除非 allow_upscale 且有效分辨率≥150ppi 支撑）+ 超宽缩到槽宽。每图记一条
    落纸读数（IMAGE_METRICS，group 序号可选）。"""
    native = int(shape.width)
    px_w, px_h, _dpi = _image_native(shape, doc)
    native_known = native > 0 and _png_has_phys(path)
    target = None
    if native > cap_emu:
        target = cap_emu
    elif allow_upscale and native < cap_emu and px_w:
        cap_ppi = int(px_w / _IMAGE_MIN_PPI * 914400)
        target = max(native, min(cap_emu, cap_ppi))
    if target and target != native:
        ratio = target / native
        shape.width = target
        shape.height = int(int(shape.height) * ratio)
    width = int(shape.width)
    metric = {
        "path": path,
        "px_w": px_w,
        "px_h": px_h,
        "native_in": round(native / 914400, 2) if native_known else 0,
        "inserted_cm": round(width / 360000, 2),
        "eff_ppi": round(px_w / (width / 914400)) if px_w and width else 0,
        "scale": round(width / native, 3) if native_known else 0,
    }
    if group is not None:
        metric["group"] = group
    IMAGE_METRICS.append(metric)
    return shape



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
    """Parse Markdown into blocks: headings, paragraphs, lists, tables, code,
    images（连续图引行成 imagegroup）."""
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
        # 剥了没引擎接管=编号凭空消失）。####→4 级、##### 及更深→5 级是解析
        # 恒等式（v2）；没写 4/5 级样式的模板按三级字号递减出缺省。
        m = re.match(r"^(#{1,5})\s+(.*)$", stripped)
        if m:
            blocks.append({"type": f"heading{len(m.group(1))}", "text": xml_safe(m.group(2).strip())})
            i += 1
            continue
        m = re.match(r"^(#{6,})\s+(.*)$", stripped)
        if m:
            # 六级及更深按五级；「##无空格标签」走下面的进度保证分支按段落文本
            # 保留（2026-12-26 审计 B1：任何新形态都不许原地重跑死循环）。
            blocks.append({"type": "heading5", "text": xml_safe(m.group(2).strip())})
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
        # v2：连续图引行（中间无空行/无题注行/无其他块）= 同排图组（imagegroup），
        # 单张仍是 image 块——md_validate / fig_inventory 的逐张口径不受影响。
        img = IMAGE_LINE_RE.match(stripped)
        if img:
            paths = [img.group(2)]
            alts = [img.group(1)]
            j = i + 1
            while j < len(lines):
                m2 = IMAGE_LINE_RE.match(lines[j].strip())
                if not m2:
                    break
                paths.append(m2.group(2))
                alts.append(m2.group(1))
                j += 1
            if len(paths) > 1:
                blocks.append({"type": "imagegroup",
                               "paths": [xml_safe(p) for p in paths],
                               "alts": [xml_safe(a) for a in alts]})
                i = j
            else:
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


def _numbering_fmts(spec, opts):
    """模板 numbering → 编号格式数组（None=字面）。缺省层按模板自己的 base 查
    （2026-12-26 审计 B4，normalize_template 带进 spec 的 numberingBase）——
    按 bid 反推伪 base 会把 {"base":"公文"} 的登记模板当成通用；v2 对象形态取
    levels（≤5 层）；显式开关压过模板缺省（auto=按模板；off=文学成册等字面
    口径；on 强制标准三层）。"""
    n = spec["numbering"]
    if n is _INHERIT or n is None:
        fmts = HEADING_NUMBERING.get(spec.get("numberingBase") or "通用", _NUM_STD)
    elif n is False:
        fmts = None
    else:
        fmts = [str(x) for x in n]
    hn = str(opts.get("headingNumbering") or "auto").lower()
    if hn == "off":
        return None
    if hn == "on" and fmts is None:
        return _NUM_STD
    return fmts


def build(doc, title, subtitle, author, opts, blocks):
    template_file = opts.get("templateFile") or ""
    if template_file:
        spec = load_format_template(template_file)
    else:
        tmpl_key = opts.get("template") or "通用"
        spec = builtin_spec(tmpl_key)
    bid = spec["bid"]
    numbering_fmts = _numbering_fmts(spec, opts)
    unnumbered = spec.get("unnumbered") or []
    font = opts.get("font") or spec["font"] or FALLBACK_FONT
    style = {
        "table_fill": spec["tableFill"],
        "headingStyles": spec["headingStyles"],
        "caption": spec["caption"],
        "imageWidth": spec.get("imageWidth", "max"),
        "ctx": None,
        "tableCfg": spec.get("table"),
        "tblIdx": [0],
        "groupNo": [0],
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
    # 具名样式体系（v2 块在场才建——零漂移）与三节版式控制器（sections+封面+
    # 目录齐备才生效；生效时封面/目录后以分节符替代 page break，避免空白页）。
    used_levels = set()
    for b in blocks:
        btype = b.get("type", "")
        if btype.startswith("heading") and btype[7:].isdigit():
            used_levels.add(int(btype[7:]))
    sctx = ensure_style_system(doc, spec, used_heading_levels=used_levels)
    style["ctx"] = sctx
    ctl = setup_sections(doc, spec, bool(opts.get("cover")), bool(opts.get("toc")),
                         style_ctx=sctx, header_text=header_text)
    if not ctl:
        write_header_footer(sec, header_text, footer_text, font, size,
                            header_border=spec["headerBorder"])
    cover_color = spec["headingStyles"][1]["color"]
    if opts.get("cover"):
        end_break = "section" if ctl else "page"
        if spec["coverStyle"] == "bid":
            add_cover_bid(doc, title, subtitle, author,
                          opts.get("bidCopy") or "正本",
                          opts.get("bidDate") or date.today().strftime("%Y 年 %m 月 %d 日"),
                          font, size, end_break=end_break)
        else:
            add_cover(doc, title, subtitle, author, font, size, cover_color,
                      cover_styles=sctx.get("styles") if sctx.get("styled") else None,
                      cover_cfg=sctx.get("blocks", {}).get("cover"),
                      end_break=end_break)
        if ctl:
            ctl["after_cover"]()
    if opts.get("toc"):
        tab_at = int(sec.page_width or 0) - int(sec.left_margin or 0) - int(sec.right_margin or 0)
        if opts.get("tocEntries"):
            add_toc_static(doc, decorate_toc_entries(opts["tocEntries"], numbering_fmts, title,
                                                     unnumbered=unnumbered),
                           font, size, tab_at,
                           toc_cfg=sctx.get("blocks", {}).get("toc"),
                           toc_styles=sctx.get("styles") or {},
                           page_break_after=not ctl)
        else:
            add_toc(doc, font, size)
        if ctl:
            ctl["after_toc"]()
    if numbering_fmts:
        # 编号标签字体随该级标题（返修 #3）——只在样式层模式传（v1 调用口径
        # 不带后两个参数，numbering.xml 逐字节不变）。
        apply_heading_numbering(doc, numbering_fmts,
                                heading_styles=spec["headingStyles"] if sctx.get("styled") else None,
                                font_latin=spec.get("fontLatin") or None)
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
                  no_break_first=title_in_body,
                  unnumbered_flags_set=unnumbered_flags(blocks, unnumbered,
                                                        find_title_block_index(blocks, title)))
    # default style so hand-added paragraphs use the same font
    normal = doc.styles["Normal"]
    normal.font.name = font
    normal.font.size = Pt(size)
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), font)
    # docProps：清 python-docx 残留；metadata 块有则写（v2 纪律——恒执行）。
    clear_core_props(doc, spec.get("metadata"))


# 标题样式落样式表层（run 直接格式同款双保险；章标题另起页按模板）——样式层
# 的 pageBreakBefore/字体正是 longdoc_verify book 读数所查面，生成端与验证端同源。
#（2027-01-02 起并入引擎 ensure_style_system：1~3 级恒配同款操作、4~5 级按需。）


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
# 图组数（回执 image_groups）：同一段落里 N≥2 张 inline picture 的段落个数
# （构建期计数；Go 侧回执图片对账行用它报「图组 G 组并排」）。
IMAGE_GROUP_COUNT = [0]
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


def add_doc_picture(doc, path, mode="max", para_style=None):
    """插图宽度。mode="max"：按原生印刷宽度插，超过版心宽才缩到版心宽（旧行为）。
    mode="text"（模板 imageWidth:text，技术方案两档缺省）：满版心插入——图按 7~10
    英寸画布出、插进 14~15cm 版心后图内字缩到 5pt 是实测两轮返工的根源
    （2026-12-24 太化南厂基坑支护实测反馈 5.1）；放大以有效分辨率不低于
    _IMAGE_MIN_PPI 为限。每图记一条落纸读数（IMAGE_METRICS）。v2 样式层：
    para_style=报告插图样式（居中/与题注同页由样式携带）。"""
    sec = doc.sections[-1]
    avail = int(sec.page_width or 0) - int(sec.left_margin or 0) - int(sec.right_margin or 0)
    shape = doc.add_picture(path)
    if para_style is not None:
        doc.paragraphs[-1].style = para_style
    _fit_picture(shape, path, doc, avail, allow_upscale=(mode == "text"))
    return shape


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
    ap.add_argument("--template", default="通用", help="通用|公文|报告|合同|标书|技术方案（正式）|技术方案（精简）|报告（规范字号版）")
    ap.add_argument("--subtitle", default="", help="副题（标书=包号）")
    ap.add_argument("--author", default="", help="署名（标书=投标人）")
    ap.add_argument("--bid-copy", default="正本", help="标书封面正本/副本标记")
    ap.add_argument("--bid-date", default="", help="标书封面日期（缺省=今天）")
    ap.add_argument("--toc-spec", default="", help="静态目录 JSON 文件：[{text,level,page}]，代替 TOC 域（页码由两遍法回填）")
    ap.add_argument("--heading-numbering", default="auto", choices=["auto", "on", "off"], help="标题/图表编号联动：auto=按模板（公文 off），off=全字面（文学成册）")
    ap.add_argument("--template-file", default="", help="登记格式模板 JSON（格式参数一次性登记：字体/标题层级/编号/页眉框线/封面形态）；给定时代替 --template")
    ap.add_argument("--template-spec", default="", help="打印归一后的 v2 模板规格 JSON（内置名或模板 JSON 文件路径），不生成文档——Go 侧读 toc.levels / sections 的单一出口")
    ap.add_argument("--base-dir", default="", help="图片相对路径的第三解析基点（工作区根；office_generate 传入）。前两个基点恒为进程 cwd 与输出 docx 同目录")
    ap.add_argument("--title-in-body", action="store_true", help="文档标题进正文首行（普通居中段落，不进目录不编号，其后首个标题不另起页）；不给则标题只上封面/页眉")
    ap.add_argument("--check-template", default="", help="只校验这份格式模板 JSON（字段级报错；通过则打印归一后的规格），不生成文档")
    ap.add_argument("--print-schema", action="store_true", help="打印格式模板字段说明与示例后退出")
    args = ap.parse_args()

    if args.print_schema:
        print(TEMPLATE_SCHEMA_DOC)
        return 0
    if args.template_spec:
        name = args.template_spec.strip()
        try:
            if os.path.isfile(name):
                spec = load_format_template(name)
            elif name in TEMPLATES:
                spec = builtin_spec(name)
            else:
                print("未知模板名 %s（内置：%s；或给模板 JSON 文件路径）"
                      % (name, " / ".join(TEMPLATES)), file=sys.stderr)
                return 3
        except TemplateError as e:
            print(str(e), file=sys.stderr)
            return 3
        except OSError as e:
            print("读不到模板文件：%s" % e, file=sys.stderr)
            return 3
        print(json.dumps(spec, ensure_ascii=False, indent=2, default=str))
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
               "images_detail": IMAGE_METRICS,
               "image_groups": IMAGE_GROUP_COUNT[0]}
    if WARNINGS:
        # 非致命告警（B8：缺分隔行的 Markdown 表等）——如实记账，不静默。
        receipt["warnings"] = list(WARNINGS)
    print(json.dumps(receipt, ensure_ascii=False))
    return 0



if __name__ == "__main__":
    sys.exit(main())
