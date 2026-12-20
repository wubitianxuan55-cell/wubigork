# -*- coding: ascii -*-
"""Subset the two OFL reading fonts for the HarmonyOS shell.

Keeps every GB2312 code point (6763 hanzi + symbol rows) plus the punctuation,
Latin and symbol blocks a Chinese book page needs, renames the family (OFL:
modified builds must not carry a reserved name) and writes WOFF2.
Run with:  python -I subset_fonts.py <src.ttf|otf> <out.woff2> <Family Name> <PSName>
"""
import sys
from fontTools import subset


def gb2312_chars():
    chars = set()
    for a in list(range(0xA1, 0xAA)) + list(range(0xB0, 0xF8)):
        for b in range(0xA1, 0xFF):
            try:
                chars.add(bytes([a, b]).decode('gb2312'))
            except UnicodeDecodeError:
                pass
    return chars


def extra_chars():
    cps = set()
    for a, b in ((0x20, 0x7E), (0xA0, 0xFF), (0x2000, 0x206F), (0x3000, 0x303F),
                 (0xFF00, 0xFFEF), (0x2190, 0x21FF), (0x2460, 0x24FF),
                 (0x25A0, 0x25FF), (0x2600, 0x26FF)):
        cps.update(range(a, b + 1))
    cps.update((0x2103, 0x2105, 0x2109, 0x2116, 0x2122, 0xFE10, 0xFE11, 0xFE12,
                0xFE45, 0xFE46))
    return {chr(c) for c in cps}


def main():
    src, out, family, psname = sys.argv[1:5]
    opts = subset.Options()
    # locl matters: the CJK fonts ship Japanese default glyph forms and switch to
    # the Simplified-Chinese forms through locl for zh
    opts.layout_features = ['kern', 'liga', 'clig', 'calt', 'locl', 'mark', 'mkmk',
                            'rlig', 'vert', 'vrt2', 'fwid', 'hwid', 'pwid', 'palt', 'halt']
    opts.name_IDs = ['*']
    opts.name_legacy = True
    opts.name_languages = ['*']
    opts.notdef_outline = True
    opts.recommended_glyphs = True
    opts.hinting = False
    font = subset.load_font(src, opts)
    wanted = gb2312_chars() | extra_chars()
    unicodes = {ord(c) for c in wanted}
    ss = subset.Subsetter(options=opts)
    ss.populate(unicodes=unicodes)
    ss.subset(font)
    glyph_count = font['maxp'].numGlyphs
    for rec in font['name'].names:
        if rec.nameID in (1, 4, 16):
            rec.string = family
        elif rec.nameID == 6:
            rec.string = psname
        elif rec.nameID in (2, 17):
            rec.string = 'Regular'
    font.flavor = 'woff2'
    font.save(out)
    cmap = font.getBestCmap()
    covered = sum(1 for c in gb2312_chars() if ord(c) in cmap)
    print('out=%s glyphs=%d gb2312_covered=%d' % (out, glyph_count, covered))


if __name__ == '__main__':
    main()
