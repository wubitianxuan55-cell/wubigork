#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""docx_retypeset — 既有 docx 版式规范化（2027-01-02 反馈批 L3，A5 / fbmyb6zf7d-0）。

把「普通初稿 docx」一次性规范成样式分离、域可更新的正式报告排版，不改任何正文
语义与数据。来源不限（长文链生成、python-docx 系生成、WPS/Word 导出的单节稿）；
源稿永不覆盖，产物另存。

单一样式事实源与生成器同源：格式模板 v2 归一规格由 Go 侧经 create_docx.py
--template-spec（单一出口）落成 JSON 文件后传 --template-spec，本脚本只消费归一
规格，不镜像内置模板表。识别规则（13 条，逐条进结构报告）与蓝本口径见
docs/gaea-selfevo-batch-2027-01-02-plan.md §1.6——拿不准的一律「不动 + 计入
未支持」，绝不猜。

两遍法目录在 Go 侧编排：本脚本 pass-1（--emit-toc-entries，页码占位并 stdout 打
条目）→ Go 渲染量页换算显示页码 → pass-2（--toc-entries 带实测页码从源稿重跑）。
渲染链不可用时 Go 不传 --toc-entries，本脚本退回裸 TOC 域（打开后 F9 生成目录，
与 longdoc_build 同口径如实回落）。

内容保全硬闸（pass-2 / dry-run 内自检，pass-1 占位稿不查）：源稿 ↔ 产物的
① 正文段落文本（编号标题按同一剥前缀口径比；题注去空白后全等；其余逐字全等）
② 表格逐格文本 ③ inline drawing 数与内嵌媒体字节哈希——任一缺失不落产物、
退出码 2、报告列前 20 处差异。

退出码：0 成功；2 内容保全对账不过（不落产物）；3 源稿一个标题都认不出（报告
列疑似标题行，不猜）；1 其它错。stdout 只打一份 JSON（结构报告 + 回执字段）；
人话进度走 stderr。
"""
import argparse
import copy
import hashlib
import json
import os
import re
import sys

try:
    import docx  # noqa: F401  依赖在位性检查（真用例在下方 Document）
except ImportError:
    # 与旁车其余 Python 链同口径：缺依赖如实报错，不自动联网 pip 安装。
    sys.stderr.write("[docx] python-docx not installed; run: pip install python-docx\n")
    sys.exit(2)

try:
    import docx_style_engine as _engine  # noqa: F401  成套性检查
except ImportError:
    sys.stderr.write("[docx_retypeset] 内嵌脚本未成套物化：缺 docx_style_engine.py"
                     "（须与 docx_retypeset.py 同目录成套）——重新物化内嵌技能目录后重试\n")
    sys.exit(2)

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

# 样式引擎公开 API（与 create_docx 同一套单一实现）。私有件不 import：
# _set_pgnum / _fld_char_run / _fld_instr_run 在本文件有本地等价实现，
# 待并入引擎后替换。
from docx_style_engine import (
    HEADING_NUMBERING,
    add_field_simple,
    add_toc_static,
    apply_heading_numbering,
    bookmark_end,
    bookmark_start,
    caption_bookmark_name,
    clear_core_props,
    decorate_toc_entries,
    ensure_style_system,
    find_style_by_id,
    set_run_font,
    strip_heading_number,
    unnumber_paragraph,
    write_header_footer,
)

FALLBACK_FONT = "宋体"
_NUM_STD_FALLBACK = ["第%1章", "%1.%2", "%1.%2.%3"]

# 题注行（派单正则逐字：序列名编码章号，字母章=附录族）。
CAPTION_RE = re.compile(r"^(图|表)\s*([0-9A-Z]+)\s*[-–—]\s*([0-9]+)([A-Za-z])?\s+(.+)$")
# 目录标题（蓝本 README §4：目 录 / 目录 / 目  录——全半角空白不拘）。
TOC_TITLE_RE = re.compile(r"^目[\s　]*录$")
# cover_map 的角色值（蓝本五行口径：title=项目名称 / type=报告类型 / draft=稿次 /
# org=编制单位 / date=日期；映射到模板 cover 四样式，type/draft 同落副题）。
COVER_ROLE_ALIASES = {"title": "title", "type": "subtitle", "draft": "subtitle",
                      "org": "author", "date": "date"}
COVER_ROLE_FALLBACK_SIZE = {"title": 24.0, "subtitle": 18.0, "author": 15.0, "date": 14.0}

EXIT_OK, EXIT_ERR, EXIT_CONTENT, EXIT_NO_HEADING = 0, 1, 2, 3

# 清直接格式时移除的 rPr 子元素（字体/字号/加粗/斜体/下划线/删除线/高亮/字距等
# 显性格式；color（彩色文字只保留颜色）与 vertAlign（上下标有语义）保留）。
_RUN_FMT_TAGS = (
    "w:rFonts", "w:b", "w:bCs", "w:i", "w:iCs", "w:caps", "w:smallCaps",
    "w:strike", "w:dstrike", "w:outline", "w:shadow", "w:emboss", "w:imprint",
    "w:noProof", "w:snapToGrid", "w:vanish", "w:webHidden", "w:spacing", "w:w",
    "w:kern", "w:position", "w:sz", "w:szCs", "w:highlight", "w:u", "w:effect",
    "w:bdr", "w:shd", "w:rtl", "w:cs",
)
_RUN_FMT_QN = None  # 惰性 qn 集（clear_run_format 首调时建）


# ── 小件 ────────────────────────────────────────────────────────────────────

def eprint(msg):
    sys.stderr.write("[retypeset] %s\n" % msg)


def emit(payload):
    """stdout 只打一份 JSON（回执/失败报告共用出口）。"""
    sys.stdout.write(json.dumps(payload, ensure_ascii=False, default=str) + "\n")


def fail(code, message, structure=None):
    payload = {"ok": False, "error": message}
    if structure is not None:
        payload["structure"] = structure
    eprint(message)
    emit(payload)
    return code


def para_all_text(p_el):
    """段落全部 w:t 文本（不走 python-docx 封装，空段/删除判据用）。"""
    return "".join(t.text or "" for t in p_el.iter(qn("w:t")))


def para_has_pagebreak(p_el):
    return p_el.find(".//" + qn("w:br")) is not None


def para_has_obj(p_el):
    """段内有没有 drawing/pict（插图与文本框——空段判据与旧目录区删除守卫共用）。"""
    return p_el.find(".//" + qn("w:drawing")) is not None or p_el.find(".//" + qn("w:pict")) is not None


def para_drawing_inline(p_el):
    """段内 inline drawing 数（wp:inline）。"""
    n = 0
    for d in p_el.iter(qn("w:drawing")):
        if d.find(qn("wp:inline")) is not None:
            n += 1
    return n


def para_drawing_anchored(p_el):
    for d in p_el.iter(qn("w:drawing")):
        if d.find(qn("wp:anchor")) is not None:
            return True
    return False


def clear_run_format(r_el, keep_bold=False):
    """清 run 直接格式（保颜色/上下标；keep_bold 时保加粗）。"""
    global _RUN_FMT_QN
    if _RUN_FMT_QN is None:
        _RUN_FMT_QN = {qn(t) for t in _RUN_FMT_TAGS}
    rpr = r_el.find(qn("w:rPr"))
    if rpr is None:
        return
    keep = {qn("w:b"), qn("w:bCs")} if keep_bold else set()
    for child in list(rpr):
        if child.tag in _RUN_FMT_QN and child.tag not in keep:
            rpr.remove(child)


def heading_level_of(p, style_ids):
    """识别规则 1：样式 styleId Heading1~5 或中文稿 1~5，或样式名 heading n /
    标题 n → n 级；直接 outlineLvl 兜底。返回 1~5 或 0。"""
    st = p.style
    if st is not None:
        key = str(getattr(st, "style_id", "") or "")
        if key in style_ids:
            return style_ids[key]
        nm = str(getattr(st, "name", "") or "").strip()
        m = re.match(r"^heading\s*([1-5])$", nm, re.IGNORECASE)
        if m:
            return int(m.group(1))
        m = re.match(r"^标题\s*([1-5])$", nm)
        if m:
            return int(m.group(1))
    ppr = p._p.find(qn("w:pPr"))
    if ppr is not None:
        ol = ppr.find(qn("w:outlineLvl"))
        if ol is not None:
            try:
                v = int(ol.get(qn("w:val")))
            except (TypeError, ValueError):
                v = -1
            if 0 <= v <= 4:
                return v + 1
    return 0


def numbering_fmts_of(spec):
    """模板 numbering → 编号格式数组（None=字面）。归一规格里 numbering 可能是
    数组（对象形态已摊平）/ False / "inherit"（哨兵经 JSON 序列化的字符串形态，
    缺省层随模板自己的 base——与生成器 _numbering_fmts 同口径）。"""
    n = spec.get("numbering")
    if n is None or n == "inherit":
        return HEADING_NUMBERING.get(str(spec.get("numberingBase") or "通用"), _NUM_STD_FALLBACK)
    if n is False:
        return None
    return [str(x) for x in n]


# ── 私有件的本地等价实现（待并入引擎后替换）────────────────────────────────

def _set_pgnum(sec, fmt, restart):
    """节页码格式 w:pgNumType（位置=pgMar/pgBorders 之后、cols 之前）。"""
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


_SECTPR_PGNUM_SUCCESSORS = (
    "w:cols", "w:formProt", "w:vAlign", "w:noEndnote", "w:titlePg", "w:textDirection",
    "w:bidi", "w:rtlGutter", "w:docGrid", "w:printerSettings", "w:sectPrChange",
)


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


def _scan_bookmark_names(doc):
    return {bs.get(qn("w:name")) for bs in doc.element.body.iter(qn("w:bookmarkStart"))
            if bs.get(qn("w:name"))}


# ── 识别（规则 1~13 的判定面；逐条进结构报告）──────────────────────────────

def identify(doc):
    """在未动过的源稿上一次性识别全部分区。model 里的元素身份在整轮变换里保持
    有效（lxml 同文档同节点同代理，且全程持有引用）。"""
    ps = doc.paragraphs
    style_ids = {}
    for n in range(1, 6):
        style_ids["Heading%d" % n] = n
        style_ids[str(n)] = n
    levels, texts, all_ps = {}, {}, []
    first_heading_el = None
    first_h1_el = None
    toc_title_el = None
    for p in ps:
        el = p._p
        all_ps.append(el)
        levels[el] = heading_level_of(p, style_ids)
        texts[el] = para_all_text(el)  # w:t 下钻：已规范化稿的域缓存文本也认得
        if levels[el]:
            if first_heading_el is None:
                first_heading_el = el
            if levels[el] == 1 and first_h1_el is None:
                first_h1_el = el
        elif toc_title_el is None and first_heading_el is None \
                and TOC_TITLE_RE.match((p.text or "").strip()):
            toc_title_el = el  # 目录标题只认首个标题之前的命中，绝不猜后见的

    model = {
        "levels": levels,
        "texts": texts,
        "all_ps": all_ps,
        "first_heading_el": first_heading_el,
        "first_h1_el": first_h1_el,
        "toc_title_el": toc_title_el,
        "toc_region_els": [],
        "toc_region_valid": False,
        "toc_end_el": None,       # 收口标题（旧目录区之后的第一个标题，任意级）
        "cover_end_el": None,     # 封面区收口（目录标题或首个 H1）
        "cover_els": [],
        "unsupported": [],
    }
    if toc_title_el is not None:
        past = False
        for el in all_ps:
            if el is toc_title_el:
                past = True
                continue
            if past:
                if levels.get(el):
                    model["toc_end_el"] = el
                    model["toc_region_valid"] = True
                    break
                model["toc_region_els"].append(el)
        if not model["toc_region_valid"]:
            model["unsupported"].append("目录标题段之后没有找到任何标题——旧目录区边界未定，不重建不删除")
    cover_end = toc_title_el
    if cover_end is None:
        cover_end = first_h1_el
    if cover_end is None:
        cover_end = first_heading_el
    model["cover_end_el"] = cover_end  # 元素不做真值判断（空 <w:p/> 为 falsy）
    if model["cover_end_el"] is not None:
        for el in all_ps:
            if el is model["cover_end_el"]:
                break
            model["cover_els"].append(el)
    return model


def classify_body(model, spec):
    """正文段落逐段分类（规则 3~7）：heading/caption/note/placeholder/figure/
    floating/body/empty；题注连号检查在这里做（规则 3：跳号/撞号硬错）。"""
    prefixes = ["注：", "注:"]
    tn = spec.get("tableNote")
    if isinstance(tn, dict) and tn.get("prefixes"):
        prefixes = [str(x) for x in tn["prefixes"]]
    region_set = set(model["toc_region_els"])
    cover_set = set(model["cover_els"])
    roles = {}
    captions = []
    captions_literal = 0
    for el in model["all_ps"]:
        if el is model["toc_title_el"] or el in region_set or el in cover_set:
            continue
        txt = (model["texts"].get(el) or "").strip()
        if model["levels"].get(el):
            roles[el] = "heading"
            continue
        if para_drawing_inline(el) > 0:
            roles[el] = "figure"
            continue  # 图段往往无文本，判据必须在空段之前
        if not txt:
            roles[el] = "empty"
            continue
        if txt.startswith("【"):
            roles[el] = "placeholder"
            continue
        m = CAPTION_RE.match(txt)
        if m:
            roles[el] = "caption"
            captions.append({"el": el, "kind": m.group(1), "chap": m.group(2),
                             "seq": int(m.group(3)), "suffix": m.group(4) or "",
                             "title": m.group(5)})
            continue
        if txt[0] in ("图", "表"):
            captions_literal += 1  # 模式认不出的题注形态：保留字面（落正文口径处理）
        if any(txt.startswith(px) for px in prefixes):
            roles[el] = "note"
            continue
        if para_drawing_anchored(el):
            roles[el] = "floating"
            continue
        roles[el] = "body"
    # 题注序号连续性：同 (kind, chap) 文档序必须 1..n，撞号/跳号硬错列出位置。
    groups = {}
    for idx, c in enumerate(captions):
        groups.setdefault((c["kind"], c["chap"]), []).append((idx, c))
    errors = []
    for (kind, chap) in sorted(groups):
        for want, (idx, c) in enumerate(groups[(kind, chap)], start=1):
            if c["seq"] != want:
                errors.append("%s%s-%d 应为序号 %d（第 %d 个正文段 %r）——题注跳号/撞号，不静默重排"
                              % (kind, chap, c["seq"], want, idx + 1,
                                 (model["texts"].get(c["el"]) or "")[:40]))
    return roles, captions, captions_literal, errors


def suspect_heading_lines(model, roles):
    """退出码 3 的疑似标题行（报告列出，不猜）：字面像编号标题、又不匹配任何
    识别规则的段落。"""
    region_set = set(model["toc_region_els"])
    cover_set = set(model["cover_els"])
    out = []
    for el in model["all_ps"]:
        if el in region_set or el in cover_set or el is model["toc_title_el"]:
            continue
        if roles.get(el) in ("heading", "caption", "note", "placeholder"):
            continue
        txt = (model["texts"].get(el) or "").strip()
        if not txt or len(txt) > 60:
            continue
        if strip_heading_number(txt) != txt:
            out.append(txt[:60])
    return out[:20]


# ── 内容保全对账（硬闸）────────────────────────────────────────────────────

def _norm_text_by_role(txt, role):
    if role == "heading":
        return strip_heading_number(txt).strip()
    if role == "caption":
        return re.sub(r"\s+", "", txt)
    return txt


def media_hashes(doc):
    out = {}
    try:
        for part in doc.part.package.iter_parts():
            name = str(part.partname)
            if name.startswith("/word/media/"):
                out[name] = hashlib.sha256(part.blob).hexdigest()
    except Exception as exc:  # 包损坏等情况如实上报，不装无事
        out["__error__"] = str(exc)
    return out


def inline_drawing_count(doc):
    return len(doc.element.body.findall(".//" + qn("w:drawing")))


def manifest_of(doc, skip_els, roles):
    """正文段（非空、不在 skip 集）与表格的有序清单。空段双侧排除（删空段是
    本工具的既定变换；空段无内容语义）。取文走 w:t 全下钻而不是 p.text——
    重建后的题注把 SEQ 缓存 run 放在 w:fldSimple 里，p.text（只数直接 run）
    看不见它；源稿侧的域缓存同样在下钻口径里，两侧同口径。"""
    paras = []
    for p in doc.paragraphs:
        el = p._p
        if el in skip_els:
            continue
        txt = para_all_text(el)
        if not txt.strip():
            continue
        paras.append((txt, roles.get(el, "text")))
    tables = []
    for t in doc.tables:
        rows = []
        for row in t.rows:
            rows.append(["".join(x.text or "" for x in c._tc.iter(qn("w:t"))) for c in row.cells])
        tables.append(rows)
    return {"paragraphs": paras, "tables": tables,
            "drawings": inline_drawing_count(doc), "media": media_hashes(doc)}


def check_content(src, prod):
    diffs = []
    sp, pp = src["paragraphs"], prod["paragraphs"]
    if len(sp) != len(pp):
        diffs.append("正文段落序列长度不一致：源 %d ↔ 产物 %d" % (len(sp), len(pp)))
    else:
        for i, ((t1, r1), (t2, r2)) in enumerate(zip(sp, pp)):
            if r1 != r2:
                diffs.append("第 %d 段角色不一致：源 %s ↔ 产物 %s（%r）" % (i + 1, r1, r2, t1[:30]))
                continue
            if _norm_text_by_role(t1, r1) != _norm_text_by_role(t2, r2):
                diffs.append("第 %d 段文本不一致：源 %r ↔ 产物 %r" % (i + 1, t1[:50], t2[:50]))
    st, pt = src["tables"], prod["tables"]
    if len(st) != len(pt):
        diffs.append("表格数不一致：源 %d ↔ 产物 %d" % (len(st), len(pt)))
    else:
        for ti, (rows1, rows2) in enumerate(zip(st, pt)):
            if len(rows1) != len(rows2):
                diffs.append("表 %d 行数不一致：源 %d ↔ 产物 %d" % (ti + 1, len(rows1), len(rows2)))
                continue
            for ri, (c1, c2) in enumerate(zip(rows1, rows2)):
                if c1 != c2:
                    diffs.append("表 %d 第 %d 行不一致：源 %r ↔ 产物 %r" % (ti + 1, ri + 1, c1, c2))
    if src["drawings"] != prod["drawings"]:
        diffs.append("inline drawing 数不一致：源 %d ↔ 产物 %d" % (src["drawings"], prod["drawings"]))
    sm, pm = src["media"], prod["media"]
    if sm != pm:
        gone = sorted(set(sm) - set(pm))
        new = sorted(set(pm) - set(sm))
        changed = sorted(k for k in set(sm) & set(pm) if sm[k] != pm[k] and k != "__error__")
        for k in gone[:5]:
            diffs.append("媒体缺失：%s" % k)
        for k in new[:5]:
            diffs.append("媒体多出：%s" % k)
        for k in changed[:5]:
            diffs.append("媒体字节变化：%s" % k)
        if "__error__" in sm or "__error__" in pm:
            diffs.append("媒体枚举失败：源=%s 产物=%s" % (sm.get("__error__"), pm.get("__error__")))
    return {
        "checked": True,
        "ok": not diffs,
        "paragraphs": len(pp),
        "tables": len(pt),
        "cells": sum(len(r) for rows in pt for r in rows),
        "drawings": prod["drawings"],
        "media": len([k for k in pm if k != "__error__"]),
        "diffs": diffs[:20],
        "diff_total": len(diffs),
    }


# ── 变换 ───────────────────────────────────────────────────────────────────

def heading_state_machine(model, roles, fmts, unnumbered):
    """正文标题的编号判定（与 decorate_toc_entries 同口径）：剥字面前缀转联动
    编号；unnumbered 命中的 H1 及其后直到下一个被编号 H1 的下级保留字面（摘出
    编号序列，章计数器不前进）；numbering=false 全字面；层级不足沿用剥前缀后的
    字面（B7）。"""
    actions = {}
    current_unnum = False
    auto_n = unnum_n = stripped_n = 0
    unnum_titles = []
    for el in model["all_ps"]:
        if roles.get(el) != "heading":
            continue
        lvl = model["levels"].get(el) or 1
        raw = (model["texts"].get(el) or "").strip()
        stripped = strip_heading_number(raw)
        if not fmts:
            actions[el] = {"mode": "literal", "text": raw}
            continue
        if lvl == 1:
            current_unnum = bool(unnumbered) and any(stripped.startswith(p) for p in unnumbered)
        if current_unnum:
            actions[el] = {"mode": "unnumbered", "text": raw}
            unnum_n += 1
            if len(unnum_titles) < 12:
                unnum_titles.append(raw[:40])
        elif 1 <= lvl <= len(fmts):
            actions[el] = {"mode": "numbered", "text": stripped}
            auto_n += 1
        else:
            actions[el] = {"mode": "stripped", "text": stripped}
            stripped_n += 1
    return actions, auto_n, unnum_n, stripped_n, unnum_titles


def apply_headings(doc, model, roles, actions, pmap, fmts, spec, ctx):
    """规则 1/2 落位：标题挂 Heading N 样式；numbered 段剥字面前缀（编号由样式
    层多级列表渲染）；unnumbered 段落级 numId=0 摘出、保字面。"""
    used = set()
    for el in model["all_ps"]:
        if roles.get(el) != "heading":
            continue
        lvl = model["levels"].get(el) or 1
        used.add(lvl)
        p = pmap.get(el)
        if p is None:
            continue
        st = find_style_by_id(doc, "Heading%d" % lvl)
        if st is None:
            try:
                st = doc.styles["Heading %d" % lvl]
            except KeyError:
                st = None
        if st is not None:
            p.style = st
        act = actions.get(el)
        if act and act["mode"] == "numbered" and fmts and 1 <= lvl <= len(fmts):
            pass  # 剥前缀在下方文本重写统一做
        if act:
            want = str(act.get("text") or "")
            if want and p.text != want:
                p.text = want  # 一次成一个素 run（样式层模式 run 不带直接格式）
        if act and act["mode"] == "unnumbered":
            unnumber_paragraph(p)
    return used


def cover_role_for_line(idx, txt, cover_map):
    """封面行 → 角色：显式 cover_map 优先（键=1 基行序号或行文），否则 None
    （由字号就近映射兜）。返回角色名 / "bad:<值>" / None。"""
    if not cover_map:
        return None
    if str(idx) in cover_map:
        v = str(cover_map[str(idx)]).strip().lower()
        return COVER_ROLE_ALIASES.get(v, "bad:" + v)
    if txt in cover_map:
        v = str(cover_map[txt]).strip().lower()
        return COVER_ROLE_ALIASES.get(v, "bad:" + v)
    return None


def nearest_cover_role(size_pt, cover_sizes):
    if size_pt is None or size_pt <= 0:
        return None
    best, best_gap = None, None
    for r in ("title", "subtitle", "author", "date"):
        gap = abs(size_pt - cover_sizes[r])
        if best_gap is None or gap < best_gap:
            best, best_gap = r, gap
    return best


def first_run_size_pt(el):
    """封面行首 run 的字号 pt（无显式 sz → None，映射不上如实计数）。"""
    for r_el in el.iter(qn("w:r")):
        rpr = r_el.find(qn("w:rPr"))
        if rpr is None:
            continue
        sz = rpr.find(qn("w:sz"))
        if sz is not None:
            try:
                return int(sz.get(qn("w:val"))) / 2.0
            except (TypeError, ValueError):
                return None
    return None


def apply_cover(model, ctx, opt, pmap, report):
    """规则 11：封面区非空行按首 run 字号就近映射到模板 cover 各行样式
    （cover_map 显式优先）；空段不动（可能是节载体）。"""
    cv = ctx["blocks"].get("cover") or {}
    cover_sizes = {}
    for r in ("title", "subtitle", "author", "date"):
        line = cv.get(r) or {}
        try:
            cover_sizes[r] = float(line.get("size") or COVER_ROLE_FALLBACK_SIZE[r])
        except (TypeError, ValueError):
            cover_sizes[r] = COVER_ROLE_FALLBACK_SIZE[r]
    style_of = {
        "title": ctx["styles"].get("coverTitle"),
        "subtitle": ctx["styles"].get("coverSubtitle"),
        "author": ctx["styles"].get("coverAuthor"),
        "date": ctx["styles"].get("coverDate"),
    }
    styled = bool(ctx["styled"]) and bool(ctx["styles"].get("coverTitle"))
    counts = {"title": 0, "subtitle": 0, "author": 0, "date": 0, "unmapped": 0}
    idx = 0
    for el in model["cover_els"]:
        txt = (model["texts"].get(el) or "").strip()
        if not txt:
            continue
        idx += 1
        role = cover_role_for_line(idx, txt, opt["cover_map"])
        if role is None:
            role = nearest_cover_role(first_run_size_pt(el), cover_sizes)
        if role is not None and role.startswith("bad:"):
            report["warnings"].append("cover_map 第 %d 行的值 %s 不认识（title/type/draft/org/date）"
                                      % (idx, role[4:]))
            role = None
        if role is None or not styled or style_of.get(role) is None:
            counts["unmapped"] += 1
            continue
        p = pmap.get(el)
        if p is None:
            counts["unmapped"] += 1
            continue
        p.style = style_of[role]
        for r in p.runs:
            clear_run_format(r._r, keep_bold=opt["keep_bold"])
        counts[role] += 1
    report["cover_lines"] = counts
    report["cover_lines_total"] = idx


def rebuild_captions(doc, model, roles, captions, ctx, spec, pmap, report):
    """规则 3 落位：题注重建为 SEQ 域（序列名编码章号，与生成器同款）；书签名
    与生成器同一命名，长文链源稿的正文 REF 域重建后仍可解析；撞名跳过并计
    未支持。"""
    cap_cfg = spec.get("caption") or {}
    fig_style = ctx["styles"].get("figCaption")
    tbl_style = ctx["styles"].get("tblCaption")
    cfont = cap_cfg.get("font") or ctx["font"]
    try:
        csize = float(cap_cfg.get("size") or ctx["fontSize"])
    except (TypeError, ValueError):
        csize = float(ctx["fontSize"])
    cbold = bool(cap_cfg.get("bold", False))
    ccenter = bool(cap_cfg.get("center", True))
    used = _scan_bookmark_names(doc)
    used -= {caption_bookmark_name({"kind": c["kind"], "chap": c["chap"], "seq": c["seq"]})
             for c in captions}
    rebuilt = dup_bm = 0
    for c in captions:
        p = pmap.get(c["el"])
        if p is None:
            continue
        el = p._p
        ppr = el.find(qn("w:pPr"))
        for child in list(el):
            if child is not ppr:
                el.remove(child)  # 旧 run/旧书签/旧域一并清掉，只留段属性
        name = caption_bookmark_name({"kind": c["kind"], "chap": c["chap"], "seq": c["seq"]})
        have_bm = name not in used
        if have_bm:
            used.add(name)
        else:
            dup_bm += 1
            model["unsupported"].append("题注书签名撞名，跳过书签（%s）" % name)
        st = fig_style if c["kind"] == "图" else tbl_style
        if st is not None:
            p.style = st
            f, s, b = None, None, False
        else:
            if ccenter:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            f, s, b = cfont, csize, cbold
        if have_bm:
            bid = bookmark_start(p, name)
        set_run_font_or_plain(p.add_run("%s%s-" % (c["kind"], c["chap"])), f, s, b)
        add_field_simple(p, "SEQ %s%s \\* ARABIC" % (c["kind"], c["chap"]),
                         str(c["seq"]), f, s, bold=b)
        if c["suffix"]:
            set_run_font_or_plain(p.add_run(c["suffix"]), f, s, b)
        if have_bm:
            bookmark_end(p, bid)
        set_run_font_or_plain(p.add_run(" " + c["title"]), f, s, b)
        rebuilt += 1
    fig_n = sum(1 for c in captions if c["kind"] == "图")
    report["fig_captions"] = fig_n
    report["tbl_captions"] = len(captions) - fig_n
    return rebuilt, dup_bm


def set_run_font_or_plain(run, font, size, bold=False):
    """样式层（font=None）→ 素 run；直接格式 → 引擎 set_run_font。"""
    if font is None:
        return run
    set_run_font(run, font, size, bold=bold)
    return run


def apply_tables(doc, model, ctx, opt, report):
    """规则 8：全部表（封面区内的表不动）→ 模板表格样式；首行表头、其余表格
    文字；去表头单元格直接底纹（由表格样式 firstRow 条件提供）；单元格 vAlign
    居中；清单元格 run 直接格式（保色）。"""
    styled = bool(ctx["styled"])
    ts = ctx["styles"].get("table")
    th = ctx["styles"].get("tableHeader")
    tt = ctx["styles"].get("tableText")
    cover_end = model["cover_end_el"]
    body_children = list(doc.element.body)
    end_pos = body_children.index(cover_end) if cover_end is not None and cover_end in body_children else -1
    n_tables = n_cells = n_head = n_data = 0
    for tbl in doc.tables:
        el = tbl._tbl
        if end_pos >= 0:
            try:
                pos = body_children.index(el)
            except ValueError:
                pos = -1
            if 0 <= pos < end_pos:
                continue  # 封面区内的表不动
        n_tables += 1
        if styled and ts is not None:
            tbl.style = ts  # 全部表 → 模板表格样式（边框/底纹条件/边距随样式）
        seen_tc = set()
        for ri, row in enumerate(tbl.rows):
            for tc in row.cells:
                if tc._tc in seen_tc:
                    continue  # 合并格重复出现只处理一次（元素做成员，持引用防 id 回收）
                seen_tc.add(tc._tc)
                n_cells += 1
                tcpr = tc._tc.get_or_add_tcPr()
                if ri == 0:
                    n_head += 1
                    shd = tcpr.find(qn("w:shd"))
                    if shd is not None:
                        tcpr.remove(shd)  # 表头底纹改由表格样式 firstRow 条件提供
                else:
                    n_data += 1
                if not styled:
                    continue
                try:
                    tc.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
                except Exception:
                    pass
                st = th if ri == 0 else tt
                for p in tc.paragraphs:
                    if st is not None:
                        p.style = st
                    for r in p.runs:
                        clear_run_format(r._r, keep_bold=opt["keep_bold"])
    report["tables"] = n_tables
    report["table_cells"] = n_cells
    report["table_header_cells"] = n_head
    report["table_data_cells"] = n_data


def is_removable_empty(el):
    """正文区可删空段：无文本、无图无分页符、无样式（Normal 除外）、无编号。"""
    if para_all_text(el).strip():
        return False
    if para_has_obj(el) or para_has_pagebreak(el):
        return False
    ppr = el.find(qn("w:pPr"))
    if ppr is not None:
        st = ppr.find(qn("w:pStyle"))
        if st is not None and (st.get(qn("w:val")) or "") not in ("", "Normal"):
            return False
        if ppr.find(qn("w:numPr")) is not None:
            return False
    return True


def prune_empty_paragraphs(doc, model, report):
    """规则 9：正文区（第一个标题之后）无样式无图的空段清除；相邻两表之间与
    文末表后各留一个（表合并约束 / body 须以段落收尾）。分页符空段是版面设备，
    保留并计数。"""
    body = doc.element.body
    children = list(body)
    start = 0
    if model["first_heading_el"] is not None:
        start = children.index(model["first_heading_el"]) + 1
    W_TBL, W_P, W_SECT = qn("w:tbl"), qn("w:p"), qn("w:sectPr")
    to_remove = []
    kept_break = 0
    run_els = []  # 连续可删空段的一串
    def flush_run():
        if not run_els:
            return
        nxt = run_els[-1].getnext()
        nxt_tbl = nxt is not None and nxt.tag == W_TBL
        nxt_end = nxt is None or nxt.tag == W_SECT
        if nxt_tbl or nxt_end:
            to_remove.extend(run_els[:-1])  # 留最后一个（紧邻表格/文末的那个）
        else:
            to_remove.extend(run_els)       # 不挨着表格/文末的空段串全删
        del run_els[:]
    for i in range(start, len(children)):
        el = children[i]
        if el.tag != W_P:
            flush_run()
            continue
        if para_all_text(el).strip() == "" and para_has_pagebreak(el):
            kept_break += 1
        if is_removable_empty(el):
            run_els.append(el)
        else:
            flush_run()
    flush_run()
    # 文末（sectPr 之前）最后一块内容是表 → 插一个空段（body 须以段落收尾）
    inserted = 0
    content_els = [e for e in children if e.tag in (W_P, W_TBL)]
    if content_els and content_els[-1].tag == W_TBL:
        sect = body.find(W_SECT)
        p = OxmlElement("w:p")
        if sect is not None:
            sect.addprevious(p)
        else:
            body.append(p)
        inserted = 1
    for el in to_remove:
        body.remove(el)
    report["empty_removed"] = len(to_remove)
    report["empty_kept_pagebreak"] = kept_break
    report["empty_inserted_table_tail"] = inserted
    return len(to_remove)


def add_toc_bare(doc, toc_cfg, toc_styles):
    """裸 TOC 域（渲染链不可用或条目为空时的回落，与 longdoc_build 同口径）：
    标题段 + 一条域缓存占位段（打开后 F9 / 打印预览自动生成）。"""
    levels = 2
    title_text = "目 录"
    if toc_cfg:
        try:
            levels = max(1, min(5, int(toc_cfg.get("levels") or 2)))
        except (TypeError, ValueError):
            levels = 2
        title_text = toc_cfg.get("title") or "目 录"
    styles = toc_styles or {}
    p = doc.add_paragraph()
    th = styles.get("tocHeading")
    if th is not None:
        p.style = th
    else:
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run(title_text)
    p2 = doc.add_paragraph()
    st = styles.get("toc1")
    if st is not None:
        p2.style = st
    _fld_char_run(p2, "begin")
    _fld_instr_run(p2, 'TOC \\o "1-%d" \\h \\z \\u' % levels)
    _fld_char_run(p2, "separate")
    p2.add_run("（目录页码待生成：打开文档后全选按 F9 或打印预览自动更新）")
    _fld_char_run(p2, "end")


def rebuild_toc_region(doc, model, spec, ctx, entries, opt, report, created_els):
    """规则 10/12：旧目录区（标题段 + 条目段）整体替换为 TOC 域 + 缓存条目；
    节载体 = 紧邻目录标题之前的那一个元素（封面节尾）/ 旧目录区最后一个元素
    （目录节尾）——是空段（含带分页符的）就用它，否则在收口处新插一个空段；
    载体上的分页痕迹清掉（分节符自己起新页）。源稿恰为单节且识别到目录区时按
    模板 sections 出三节；源稿已多节 → 分节与页眉页脚结构不动，只把页眉页脚
    段落交样式。"""
    body = doc.element.body
    W_P, W_TBL, W_SECT = qn("w:p"), qn("w:tbl"), qn("w:sectPr")
    report["toc_region_found"] = bool(model["toc_region_valid"])
    report["toc_old_lines"] = len(model["toc_region_els"])
    if not model["toc_region_valid"]:
        report["toc_rebuilt"] = False
        report["toc_entries_count"] = 0
        report["toc_mode"] = "none"
        report["sectioned"] = False
        report["sections_after"] = report["sections_before"]
        style_header_footer_parts(doc, ctx)
        return

    toc_title = model["toc_title_el"]
    region = model["toc_region_els"]
    # 节载体只认「紧邻收口元素之前的那一个元素」（L3 返修 #1：倒着找「可删空段」
    # 会越过封面文字落到文档开头的前导空段上——分节点跑到封面文字之前，封面节
    # 变成一张空白页、封面文字落进目录节）。载体上的分页痕迹清掉：分节符
    # （next page）自己起新页，留着会多出一张空白页。
    carrier_toc = _carrier_before(model["toc_end_el"], created_els, report, "旧目录区尾部")
    carrier_cover = _carrier_before(toc_title, created_els, report, "目录标题前")

    # 删除旧目录区（标题段 + 条目段；目录节载体与带图段除外——带图段计未支持保留）
    if opt["rebuild_toc"]:
        doomed = ([toc_title] if toc_title is not None else []) + list(region)
        removed = 0
        for el in doomed:
            if el is carrier_toc:
                continue
            if para_has_obj(el):
                model["unsupported"].append("旧目录区里的段落含图/文本框，保留未删（%r）"
                                            % para_all_text(el)[:30])
                continue
            body.remove(el)
            removed += 1
        report["toc_old_lines"] = removed

    # 生成 TOC 块（add_toc_static 只往 body 末尾追加——生成后整体搬到载体之前）
    if opt["rebuild_toc"]:
        sec = doc.sections[-1]
        tab_at = int(sec.page_width or 0) - int(sec.left_margin or 0) - int(sec.right_margin or 0)
        toc_cfg = ctx["blocks"].get("toc")
        toc_styles = ctx["styles"]
        before = set(body)
        if entries:
            add_toc_static(doc, entries, ctx["font"], ctx["fontSize"], tab_at,
                           toc_cfg=toc_cfg, toc_styles=toc_styles,
                           page_break_after=not opt["sectioned_now"])
        else:
            add_toc_bare(doc, toc_cfg, toc_styles)
        for e in list(body):
            if e not in before:
                created_els.add(e)
                carrier_toc.addprevious(e)
        report["toc_rebuilt"] = True
        report["toc_entries_count"] = len(entries) if entries else 0
        report["toc_mode"] = "static" if entries else "bare_field"
    else:
        report["toc_rebuilt"] = False
        report["toc_entries_count"] = 0
        report["toc_mode"] = "kept_old"

    # 分节（规则 12）：源稿恰为单节 + 识别到目录区 + 模板 sections 块 + 封面区非空
    sections_block = ctx["blocks"].get("sections")
    has_cover = any((model["texts"].get(el) or "").strip() for el in model["cover_els"])
    can_section = (report["sections_before"] == 1 and sections_block and has_cover
                   and carrier_cover is not None and carrier_cover.tag == W_P
                   and carrier_toc is not None and carrier_toc.tag == W_P)
    if can_section:
        body_sect = body.find(W_SECT)
        ok = False
        if body_sect is not None:
            for carrier in (carrier_cover, carrier_toc):
                ppr = carrier.find(qn("w:pPr"))
                if ppr is None:
                    ppr = OxmlElement("w:pPr")
                    carrier.insert(0, ppr)
                if ppr.find(qn("w:sectPr")) is None:
                    cp = copy.deepcopy(body_sect)
                    chg = ppr.find(qn("w:pPrChange"))
                    if chg is not None:
                        chg.addprevious(cp)
                    else:
                        ppr.append(cp)  # CT_PPr 序：sectPr 最后（pPrChange 前）
            secs = doc.sections
            if len(secs) == 3:
                wire_sections(secs, spec, ctx, doc)
                ok = True
        report["sectioned"] = ok
        report["sections_after"] = 3 if ok else report["sections_before"]
        if not ok:
            report["warnings"].append("分节未生效（body 末尾没有 sectPr 或节区未落三节）")
    else:
        report["sectioned"] = False
        report["sections_after"] = report["sections_before"]
        if report["sections_before"] > 1:
            report["warnings"].append("源稿已多节：分节与页眉页脚结构不动，只把页眉页脚段落交样式")
        elif not sections_block:
            report["warnings"].append("模板没有 sections 块——不做分节（三节页码需 v2 块模板）")
        elif not has_cover:
            report["warnings"].append("封面区没有非空行——不做分节（空封面会白出一页）")
    style_header_footer_parts(doc, ctx)


def _carrier_before(anchor_el, created_els, report, where):
    """节载体 = 紧邻 anchor 之前的那一个元素：空段（含带分页符的）就用它，否则
    在 anchor 前新插一个空段。返回载体元素。"""
    prev = anchor_el.getprevious()
    if prev is not None and prev.tag == qn("w:p") \
            and not para_all_text(prev).strip() and not para_has_obj(prev):
        carrier = prev
    else:
        carrier = OxmlElement("w:p")
        anchor_el.addprevious(carrier)
        created_els.add(carrier)
        report["warnings"].append("%s没有空段作节载体，插入了一个" % where)
    _clear_pagebreak_traces(carrier)
    return carrier


def _clear_pagebreak_traces(p_el):
    """载体段的分页痕迹清掉（run 里的 w:br type="page"、pPr 的 w:pageBreakBefore）
    ——分节符自己起新页，留着会多出一张空白页。"""
    for br in p_el.findall(".//" + qn("w:br")):
        if (br.get(qn("w:type")) or "") == "page":
            br.getparent().remove(br)
    ppr = p_el.find(qn("w:pPr"))
    if ppr is not None:
        pbb = ppr.find(qn("w:pageBreakBefore"))
        if pbb is not None:
            ppr.remove(pbb)


def _sect_header_text(doc, sect_pr):
    """某节页眉部件（headerReference → rels → 部件）首个非空段文本；引用不在册
    或读不到 → 空串。直接读部件内容，不走 is_linked_to_previous 语义（那会
    在链接态创建/回落部件）；取文走 w:t 下钻（这个 python-docx 版本的
    HeaderPart 没有 .paragraphs）。"""
    for ref in sect_pr.findall(qn("w:headerReference")):
        rid = ref.get(qn("r:id"))
        if not rid:
            continue
        try:
            part = doc.part.rels[rid].target_part
            root = part.element
        except Exception:
            continue
        for p_el in root.findall(qn("w:p")):
            t = "".join(t.text or "" for t in p_el.iter(qn("w:t"))).strip()
            if t:
                return t
    return ""


def _new_hf_part(doc, kind):
    """新建一个页眉/页脚部件，返回 (part, rId)。绕开 is_linked_to_previous
    的 True→False 舞步：那条路先 drop_rel（按 XML 引用计数删共享 rel）再建，
    而 relate_to 会复用刚释放的 rId——目录节与正文节的引用会先后塌到同一份
    部件上（L3 返修 #2）。先建新部件（rId 只增不重用），再由 _swap_hf_reference
    把节的引用直接换过去。"""
    if kind == "header":
        return doc.part.add_header_part()
    return doc.part.add_footer_part()


def _swap_hf_reference(sect_pr, kind, new_rid):
    """把节上的 header/footerReference 换成 new_rid：有则改 r:id，无则新建元素
    （CT_SectPr 序：header/footerReference 在最前，insert(0)）。"""
    ref = sect_pr.find(qn("w:%sReference" % kind))
    if ref is None:
        ref = OxmlElement("w:%sReference" % kind)
        sect_pr.insert(0, ref)
    ref.set(qn("w:type"), "default")
    ref.set(qn("r:id"), new_rid)


def wire_sections(secs, spec, ctx, doc):
    """封面节无页眉页脚；目录节页眉+裸 PAGE 页脚（形态随节 pgNumType）；正文节
    页眉 + sections.body.footer。页眉文字 = 源稿 body 节页眉首个非空段文本
    （保留源稿页眉，L3 返修 #2），缺省回落模板 headerText；两者都没有就不写
    页眉（保留拷贝来的源稿引用，两节同文显示）。页眉（在写时）与页脚一律
    新建部件并经 _swap_hf_reference 换引用——绝不写进源稿部件。"""
    src_header = _sect_header_text(doc, secs[2]._sectPr)
    header_text = src_header or str(spec.get("headerText") or "")
    for part in (secs[0].header, secs[0].footer):
        try:
            part.is_linked_to_previous = True  # 封面节：摘掉拷来的引用 = 空白
        except Exception:
            pass
    sec_cfg = ctx["blocks"].get("sections") or {}
    toc_cfg = sec_cfg.get("toc") or {}
    body_cfg = sec_cfg.get("body") or {}
    font, size, styles = ctx["font"], ctx["fontSize"], ctx["styles"]
    hcfg = ctx["blocks"].get("header")
    border = spec.get("headerBorder") or False
    if header_text:
        _swap_hf_reference(secs[1]._sectPr, "header", _new_hf_part(doc, "header")[1])
        write_header_footer(secs[1], header_text, None, font, size,
                            header_border=border, header_cfg=hcfg, styles=styles)
    _swap_hf_reference(secs[1]._sectPr, "footer", _new_hf_part(doc, "footer")[1])
    write_header_footer(secs[1], "", "", font, size, styles=styles)  # 裸 PAGE 页脚
    _set_pgnum(secs[1], str(toc_cfg.get("pageNumbers") or "upperRoman"),
               bool(toc_cfg.get("restart", True)))
    if header_text:
        _swap_hf_reference(secs[2]._sectPr, "header", _new_hf_part(doc, "header")[1])
        write_header_footer(secs[2], header_text, None, font, size,
                            header_border=border, header_cfg=hcfg, styles=styles)
    _swap_hf_reference(secs[2]._sectPr, "footer", _new_hf_part(doc, "footer")[1])
    body_footer = body_cfg.get("footer")
    if body_footer in (None, ""):
        body_footer = "第 {page} 页"
    write_header_footer(secs[2], "", str(body_footer), font, size,
                        footer_cfg=ctx["blocks"].get("footer"), styles=styles)
    _set_pgnum(secs[2], str(body_cfg.get("pageNumbers") or "decimal"),
               bool(body_cfg.get("restart", True)))


def style_header_footer_parts(doc, ctx):
    """规则 12（多节源稿与残留部件）：已有自己的页眉/页脚部件的段落交
    Header/Footer 样式并清直接格式。链接前节的部件不动（写它会改到前节）。"""
    styles = ctx["styles"]
    for sec in doc.sections:
        for kind, hf in (("header", sec.header), ("footer", sec.footer)):
            try:
                if hf.is_linked_to_previous:
                    continue
            except Exception:
                continue
            st = styles.get(kind)
            for p in hf.paragraphs:
                if st is not None:
                    p.style = st
                for r in p.runs:
                    clear_run_format(r._r, keep_bold=False)


def apply_theme_font_lang(doc):
    """规则 13：settings.xml 补 themeFontLang eastAsia=zh-CN；不写 updateFields
    （两遍法缓存已准，免去 Word 打开时的更新域弹问；F9 / 打印预览全联动重算）。"""
    settings = doc.settings.element
    tfl = settings.find(qn("w:themeFontLang"))
    if tfl is None:
        tfl = OxmlElement("w:themeFontLang")
        anchor = settings.find(qn("w:clrSchemeMapping"))
        if anchor is not None:
            anchor.addprevious(tfl)
        else:
            settings.append(tfl)
    tfl.set(qn("w:eastAsia"), "zh-CN")


# ── 主流程 ─────────────────────────────────────────────────────────────────

def load_opt(args):
    opt = {
        "rebuild_toc": not args.no_toc,
        "keep_bold": bool(args.keep_bold),
        "cover_map": {},
        "metadata": None,
        "unnumbered_extra": [],
        "sectioned_now": False,  # rebuild_toc_region 内回填（分节生效→目录后不再加分页符）
    }
    if args.unnumbered:
        for piece in re.split(r"[,，、\s]+", args.unnumbered):
            piece = piece.strip()
            if piece:
                opt["unnumbered_extra"].append(piece)
    if args.cover_map:
        with open(args.cover_map, encoding="utf-8") as f:
            raw = json.load(f)
        if not isinstance(raw, dict):
            raise ValueError('--cover-map 应是 JSON 对象（{"行序号或行文": "title|type|draft|org|date"}）')
        opt["cover_map"] = {str(k).strip(): str(v) for k, v in raw.items()}
    if args.metadata:
        with open(args.metadata, encoding="utf-8") as f:
            raw = json.load(f)
        if not isinstance(raw, dict):
            raise ValueError("--metadata 应是 JSON 对象（title/subject/creator/keywords/description）")
        opt["metadata"] = {k: str(v) for k, v in raw.items() if v}
    return opt


def fix_spec_json(spec):
    """--template-spec 落盘经 JSON 往返：headingStyles 的整键变字符串（JSON 对象
    键恒为字符串）——引擎 ensure_style_system / apply_heading_numbering 按整键取
    （spec["headingStyles"][lvl]）。这里还原整键。"""
    hs = spec.get("headingStyles")
    if isinstance(hs, dict):
        spec["headingStyles"] = {int(k) if str(k).isdigit() else k: v for k, v in hs.items()}
    return spec


def run(args):
    try:
        with open(args.template_spec, encoding="utf-8") as f:
            spec = json.load(f)
    except (OSError, json.JSONDecodeError) as exc:
        return fail(EXIT_ERR, "模板规格读取失败：%s" % exc)
    if not isinstance(spec, dict) or not isinstance(spec.get("headingStyles"), dict):
        return fail(EXIT_ERR, "--template-spec 应是 create_docx.py --template-spec 打印的归一 v2 规格"
                              " JSON（收到的东西不是规格形态）")
    fix_spec_json(spec)
    try:
        opt = load_opt(args)
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        return fail(EXIT_ERR, "参数文件读取失败：%s" % exc)
    if args.emit_toc_entries and args.toc_entries:
        return fail(EXIT_ERR, "--emit-toc-entries 与 --toc-entries 互斥（一个进程只跑一个 pass）")

    eprint("打开源稿 %s" % args.input)
    try:
        doc = Document(args.input)
    except Exception as exc:
        return fail(EXIT_ERR, "源稿打不开（不是合法 docx？）：%s" % exc)

    sections_before = len(doc.sections)
    report = {"warnings": [], "unsupported": [], "sections_before": sections_before}
    model = identify(doc)
    roles, captions, captions_literal, caption_errors = classify_body(model, spec)
    heading_total = sum(1 for el in model["all_ps"] if roles.get(el) == "heading")
    if heading_total == 0:
        structure = {
            "headings_by_level": {},
            "headings_total": 0,
            "suspected_headings": suspect_heading_lines(model, roles),
            "unsupported": model["unsupported"],
        }
        return fail(EXIT_NO_HEADING,
                    "源稿一个标题都认不出（样式 styleId / 样式名 / outlineLvl 都没有命中）——不猜。"
                    "疑似标题行见 structure.suspected_headings；建议用长文链重出，"
                    "或人工套标题样式后重跑", structure)

    fmts = numbering_fmts_of(spec)
    unnumbered = [str(x) for x in (spec.get("unnumbered") or [])]
    for extra in opt["unnumbered_extra"]:
        if extra not in unnumbered:
            unnumbered.append(extra)

    # 内容保全的源侧清单（变换前抓；旧目录区按「会重建」与否排除）
    skip = set()
    if opt["rebuild_toc"] and model["toc_region_valid"]:
        skip.add(model["toc_title_el"])
        skip.update(model["toc_region_els"])
    src_manifest = manifest_of(doc, skip, roles)

    styled_levels = {model["levels"].get(el) for el in model["all_ps"] if roles.get(el) == "heading"}
    eprint("建样式体系（标题用到级=%s）" % sorted(l for l in styled_levels if l))
    ctx = ensure_style_system(doc, spec, used_heading_levels=styled_levels)
    report["styled"] = bool(ctx["styled"])
    if not ctx["styled"]:
        report["warnings"].append("模板没有 v2 版式块（body/table/figure 等全缺）——只做结构识别、"
                                  "标题编号与目录重建；样式分离需 v2 块模板（如 报告（规范字号版））")

    pmap = {p._p: p for p in doc.paragraphs}
    actions, auto_n, unnum_n, stripped_n, unnum_titles = \
        heading_state_machine(model, roles, fmts, unnumbered)
    if fmts:
        apply_heading_numbering(doc, fmts,
                                heading_styles=spec["headingStyles"] if ctx["styled"] else None,
                                font_latin=spec.get("fontLatin") or None)
    apply_headings(doc, model, roles, actions, pmap, fmts, spec, ctx)
    apply_cover(model, ctx, opt, pmap, report)
    if caption_errors:
        structure = {"caption_errors": caption_errors[:20], "unsupported": model["unsupported"]}
        return fail(EXIT_ERR, "题注序号连续性检查失败（%d 处）：%s" % (len(caption_errors), caption_errors[0]),
                    structure)
    rebuilt, dup_bm = rebuild_captions(doc, model, roles, captions, ctx, spec, pmap, report)
    report["captions_rebuilt"] = rebuilt
    report["captions_literal"] = captions_literal
    report["captions_bookmark_skipped"] = dup_bm

    # 表注 / 插图 / 预留位 / 正文段（规则 5/4/6/7）
    notes = figures = floating = placeholders = body_n = 0
    body_style = ctx["styles"].get("body")
    fig_style = ctx["styles"].get("figure")
    note_style = ctx["styles"].get("tblNote")
    region_set = set(model["toc_region_els"])
    cover_set = set(model["cover_els"])
    for el in model["all_ps"]:
        role = roles.get(el)
        if role in (None, "empty", "heading", "caption"):
            continue
        if el in region_set or el in cover_set or el is model["toc_title_el"]:
            continue
        target = None
        if role == "note":
            notes += 1
            target = note_style
        elif role == "figure":
            figures += 1
            target = fig_style
        elif role == "floating":
            floating += 1
            model["unsupported"].append("锚定浮动图/文本框段不动（%r）"
                                        % (model["texts"].get(el) or "")[:30])
        elif role == "placeholder":
            placeholders += 1  # 规则 6：逐字节不动
            continue
        else:
            body_n += 1
            target = body_style
        if target is None:
            continue  # 非样式层模式或模板无对应块：保持原样（warning 已在前面记）
        p = pmap.get(el)
        if p is None:
            continue
        p.style = target
        for r in p.runs:
            clear_run_format(r._r, keep_bold=opt["keep_bold"])
    report["body_paragraphs"] = body_n
    report["table_notes"] = notes
    report["figures"] = figures
    report["floating_unsupported"] = floating
    report["placeholders"] = placeholders
    report["headings_by_level"] = {}
    for el in model["all_ps"]:
        if roles.get(el) == "heading":
            lvl = str(model["levels"].get(el) or 1)
            report["headings_by_level"][lvl] = report["headings_by_level"].get(lvl, 0) + 1
    report["headings_total"] = heading_total
    report["headings_numbered"] = auto_n
    report["headings_unnumbered"] = unnum_n
    report["headings_stripped_no_number"] = stripped_n
    report["unnumbered_titles"] = unnum_titles
    apply_tables(doc, model, ctx, opt, report)

    # 目录与分节（规则 10/12；两遍法条目装配）
    entries = []
    if args.toc_entries:
        try:
            with open(args.toc_entries, encoding="utf-8") as f:
                entries = json.load(f)
        except (OSError, json.JSONDecodeError) as exc:
            return fail(EXIT_ERR, "--toc-entries 读取失败：%s" % exc)
        if not isinstance(entries, list):
            return fail(EXIT_ERR, "--toc-entries 应是 JSON 数组（[{level,text,page}]）")
        entries = [{"level": int(e.get("level") or 1), "text": str(e.get("text") or ""),
                    "page": str(e.get("page") or "—")} for e in entries]
    elif args.emit_toc_entries and model["toc_region_valid"] and opt["rebuild_toc"]:
        toc_levels = 2
        if ctx["blocks"].get("toc"):
            toc_levels = max(1, min(5, int(ctx["blocks"]["toc"].get("levels") or 2)))
        raw = [{"level": model["levels"].get(el) or 1, "text": (model["texts"].get(el) or "").strip(),
                "page": "—"}
               for el in model["all_ps"]
               if roles.get(el) == "heading" and (model["levels"].get(el) or 1) <= toc_levels]
        entries = decorate_toc_entries(raw, fmts, "", unnumbered=unnumbered)

    created_els = set()
    opt["sectioned_now"] = (sections_before == 1 and bool(ctx["blocks"].get("sections"))
                            and model["toc_region_valid"]
                            and any((model["texts"].get(el) or "").strip() for el in model["cover_els"]))
    rebuild_toc_region(doc, model, spec, ctx, entries, opt, report, created_els)
    prune_empty_paragraphs(doc, model, report)
    apply_theme_font_lang(doc)
    clear_core_props(doc, opt["metadata"])
    report["unsupported"] = model["unsupported"]
    report["toc_levels"] = (ctx["blocks"].get("toc") or {}).get("levels") if ctx["blocks"].get("toc") else 2

    # 内容保全硬闸（pass-1 占位稿不查；dry-run / pass-2 必查，不过不落产物）
    content = {"checked": False}
    if not args.emit_toc_entries:
        prod_manifest = manifest_of(doc, created_els, roles)
        content = check_content(src_manifest, prod_manifest)
        if not content["ok"]:
            payload = {"ok": False,
                       "error": "内容保全对账不过（%d 处差异，列前 %d）——不落产物"
                                % (content.get("diff_total", 0), len(content.get("diffs", []))),
                       "content_check": content}
            eprint(payload["error"])
            for d in content.get("diffs", []):
                eprint("  - %s" % d)
            emit(payload)
            return EXIT_CONTENT

    if args.dry_run:
        report["dry_run"] = True
        eprint("dry-run：不落盘")
    else:
        try:
            doc.save(args.output)
        except Exception as exc:
            return fail(EXIT_ERR, "产物保存失败（%s）：%s" % (args.output, exc))
        eprint("已保存 %s" % args.output)
        try:
            check = Document(args.output)
            report["reopened"] = {"paragraphs": len(check.paragraphs), "tables": len(check.tables),
                                  "images": len(check.inline_shapes)}
        except Exception as exc:
            return fail(EXIT_ERR, "产物重开校验失败（文件可能已损坏）：%s" % exc)

    payload = {"ok": True,
               "mode": "dry" if args.dry_run else ("emit" if args.emit_toc_entries else "final"),
               "input": os.path.abspath(args.input),
               "output": None if args.dry_run else os.path.abspath(args.output),
               "structure": report,
               "toc_entries": entries,
               "content_check": content}
    emit(payload)
    return EXIT_OK


def main():
    ap = argparse.ArgumentParser(description="既有 docx 版式规范化（样式分离 / 域可更新，不改正文语义）")
    ap.add_argument("--input", required=True, help="源 docx 绝对路径（永不覆盖）")
    ap.add_argument("--output", required=True, help="产物 docx 绝对路径（不得等于源稿）")
    ap.add_argument("--template-spec", required=True,
                    help="归一后的 v2 模板规格 JSON 文件（Go 侧经 create_docx.py --template-spec 单一出口落盘）")
    ap.add_argument("--emit-toc-entries", action="store_true",
                    help="pass-1：目录页码占位，stdout 打 toc_entries（Go 渲染量页用）")
    ap.add_argument("--toc-entries", default="",
                    help="pass-2：带实测页码的目录条目 JSON 文件（[{level,text,page}]）")
    ap.add_argument("--no-toc", action="store_true", help="不重建目录区（保留旧静态目录）")
    ap.add_argument("--keep-bold", action="store_true", help="清直接格式时保留加粗")
    ap.add_argument("--unnumbered", default="", help="追加不编号 H1 前缀（逗号/顿号分隔，追加到模板的 unnumbered）")
    ap.add_argument("--cover-map", default="",
                    help='封面行→角色显式映射 JSON 文件（{"行序号或行文":"title|type|draft|org|date"}）')
    ap.add_argument("--metadata", default="", help="文档属性 JSON 文件（title/subject/creator/keywords/description）")
    ap.add_argument("--dry-run", action="store_true", help="只出结构报告与内容保全对账，不落盘")
    args = ap.parse_args()
    if not os.path.isfile(args.input):
        return fail(EXIT_ERR, "源稿不存在：%s" % args.input)
    if os.path.normcase(os.path.abspath(args.input)) == os.path.normcase(os.path.abspath(args.output)):
        return fail(EXIT_ERR, "产物路径不得等于源稿（源稿永不覆盖）")
    return run(args)


if __name__ == "__main__":
    sys.exit(main())
