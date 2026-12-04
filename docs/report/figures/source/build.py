#!/usr/bin/env python3
"""Convertit docs/report/rapport-final.md en .docx (python-docx + XML brut)."""
import json
import os
import posixpath
import re
import sys

from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor, Twips

REPO = "/Users/zayonx/Documents/Cours/DEVOPS/ChatISEN-rapport-final"
SRC = f"{REPO}/docs/report/rapport-final.md"
OUT = sys.argv[1] if len(sys.argv) > 1 else f"{REPO}/docs/report/rapport-final.docx"
UPDATE_FIELDS = (sys.argv[2] != "noupdate") if len(sys.argv) > 2 else True
PAGES_JSON = os.path.join(os.path.dirname(os.path.abspath(__file__)), "pages.json")
PAGES = json.load(open(PAGES_JSON)) if os.path.exists(PAGES_JSON) else {}

GH = "https://github.com/Zayonx-0/ChatISEN"
NAVY = "1F3864"
BLUE2 = "2F5496"
GREY = "404040"
TEXT_W = 9072  # dxa : A4 (11906) - 2 x 1417
FONT = "Calibri"
MONO = "Consolas"


# ----------------------------------------------------------------- XML utils
def E(tag, **attrs):
    e = OxmlElement(tag)
    for k, v in attrs.items():
        e.set(qn("w:" + k), str(v))
    return e


def set_rfonts(rpr, name):
    old = rpr.find(qn("w:rFonts"))
    if old is not None:
        rpr.remove(old)
    rf = E("w:rFonts", ascii=name, hAnsi=name, eastAsia=name, cs=name)
    rpr.insert(0, rf)


def style_rpr(style):
    return style.element.get_or_add_rPr()


def style_ppr(style):
    return style.element.get_or_add_pPr()


def shade(parent, fill):
    parent.append(E("w:shd", val="clear", color="auto", fill=fill))


# ------------------------------------------------------------------ links
def resolve_link(target):
    if re.match(r"https?://", target):
        return target
    if target.startswith("#"):
        return None
    path = posixpath.normpath(posixpath.join("docs/report", target))
    is_dir = target.endswith("/")
    kind = "tree" if is_dir else "blob"
    return f"{GH}/{kind}/main/{path}" + ("/" if is_dir and not path.endswith("/") else "")


# --------------------------------------------------------------- inline md
TOKEN = re.compile(
    r"(`[^`]+`)|(\*\*.+?\*\*)|(\*[^*\s][^*]*?\*)|(\[[^\]]+\]\([^)]+\))|(https?://[^\s)*]+)"
)
LINK = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")


def make_run(text, rstyle=None, bold=False, italic=False):
    r = E("w:r")
    rpr = E("w:rPr")
    if rstyle:
        rpr.append(E("w:rStyle", val=rstyle))
    if bold:
        rpr.append(E("w:b"))
    if italic:
        rpr.append(E("w:i"))
    if len(rpr):
        r.append(rpr)
    t = E("w:t")
    t.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
    t.text = text
    r.append(t)
    return r


def make_link(part, url, text, bold=False, italic=False):
    rid = part.relate_to(url, RT.HYPERLINK, is_external=True)
    h = E("w:hyperlink")
    h.set(qn("r:id"), rid)
    h.set(qn("w:history"), "1")
    h.append(make_run(text, "Hyperlink", bold, italic))
    return h


def emit_inline(par, text, bold=False, italic=False, table=False):
    p = par._p
    part = par.part
    pos = 0
    for m in TOKEN.finditer(text):
        if m.start() > pos:
            p.append(make_run(text[pos:m.start()], None, bold, italic))
        code, bld, ita, lnk, url = m.groups()
        if code:
            p.append(make_run(code[1:-1], "CodeInlineTable" if table else "CodeInline", bold, italic))
        elif bld:
            emit_inline(par, bld[2:-2], True, italic, table)
        elif ita:
            emit_inline(par, ita[1:-1], bold, True, table)
        elif lnk:
            lm = LINK.fullmatch(lnk)
            label, target = lm.group(1), lm.group(2)
            href = resolve_link(target)
            if href:
                p.append(make_link(part, href, label, bold, italic))
            else:
                p.append(make_run(label, None, bold, italic))
        elif url:
            stripped = url.rstrip(".,;:")
            p.append(make_link(part, stripped, stripped, bold, italic))
            if len(stripped) < len(url):
                p.append(make_run(url[len(stripped):], None, bold, italic))
        pos = m.end()
    if pos < len(text):
        p.append(make_run(text[pos:], None, bold, italic))


# ----------------------------------------------------------- markdown parse
ITEM = r"\[[^\]]+\](?:\([^)]*\))?"
SOURCES_RE = re.compile(rf"\s({ITEM}(?:\s·\s{ITEM})*)$")


def parse_md():
    lines = open(SRC, encoding="utf-8").read().split("\n")
    start = next(i for i, l in enumerate(lines) if l.startswith("## 0. "))
    blocks = []
    i = start
    while i < len(lines):
        l = lines[i]
        if not l.strip() or re.match(r"^\[E\d+\]: ", l):
            i += 1
            continue
        if l.startswith("## "):
            blocks.append(("h", 1, l[3:].strip()))
        elif l.startswith("### "):
            blocks.append(("h", 2, l[4:].strip()))
        elif l.startswith("#### "):
            blocks.append(("h", 3, l[5:].strip()))
        elif l.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                rows.append(lines[i])
                i += 1
            cells = []
            for r in rows:
                core = r.strip()[1:-1]
                parts = [c.strip() for c in re.split(r"(?<!\\)\|", core)]
                if all(re.fullmatch(r":?-{3,}:?", c) for c in parts):
                    continue
                cells.append([c.replace("\\|", "|") for c in parts])
            blocks.append(("t", cells))
            continue
        elif l.startswith("- "):
            items = []
            while i < len(lines) and lines[i].startswith("- "):
                items.append(lines[i][2:].strip())
                i += 1
            blocks.append(("ul", items))
            continue
        else:
            blocks.append(("p", l.strip()))
        i += 1
    return blocks


# ------------------------------------------------------------------ styles
def setup_styles(doc):
    st = doc.styles
    # docDefaults : langue et polices
    dd = st.element.find(qn("w:docDefaults"))
    rpr = dd.find(qn("w:rPrDefault")).find(qn("w:rPr"))
    set_rfonts(rpr, FONT)
    lang = rpr.find(qn("w:lang"))
    if lang is None:
        lang = E("w:lang")
        rpr.append(lang)
    lang.set(qn("w:val"), "fr-FR")
    lang.set(qn("w:eastAsia"), "fr-FR")
    lang.set(qn("w:bidi"), "ar-SA")

    def fmt(style, size=None, bold=None, color=None, italic=None, mono=False):
        f = style.font
        if size:
            f.size = Pt(size)
        if bold is not None:
            f.bold = bold
        if italic is not None:
            f.italic = italic
        if color:
            f.color.rgb = RGBColor.from_string(color)
        set_rfonts(style_rpr(style), MONO if mono else FONT)

    n = st["Normal"]
    fmt(n, 11)
    n.paragraph_format.line_spacing = 1.15
    n.paragraph_format.space_after = Pt(6)
    n.paragraph_format.space_before = Pt(0)
    n.paragraph_format.widow_control = True
    n.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT

    def heading(name, size, color, before, after, pagebreak=False, border=False):
        h = st[name]
        fmt(h, size, True, color, italic=False)
        pf = h.paragraph_format
        pf.space_before = Pt(before)
        pf.space_after = Pt(after)
        pf.keep_with_next = True
        pf.keep_together = True
        pf.line_spacing = 1.0
        pf.page_break_before = pagebreak
        pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
        if border:
            ppr = style_ppr(h)
            b = E("w:pBdr")
            b.append(E("w:bottom", val="single", sz=8, space=4, color=color))
            ppr.append(b)
        return h

    heading("Heading 1", 20, NAVY, 0, 14, pagebreak=True, border=True)
    heading("Heading 2", 14, BLUE2, 16, 6)
    heading("Heading 3", 12, NAVY, 12, 4)

    # Titre de page de garde
    t = st["Title"]
    fmt(t, 32, True, NAVY)
    t.paragraph_format.space_before = Pt(170)
    t.paragraph_format.space_after = Pt(12)
    t.paragraph_format.line_spacing = 1.0
    ppr = style_ppr(t)
    b = ppr.find(qn("w:pBdr"))
    if b is not None:
        ppr.remove(b)
    b = E("w:pBdr")
    b.append(E("w:bottom", val="single", sz=12, space=10, color=NAVY))
    ppr.append(b)
    sp = st["Subtitle"]
    fmt(sp, 16, False, BLUE2, italic=False)
    sp.paragraph_format.space_before = Pt(14)
    sp.paragraph_format.space_after = Pt(30)
    rp = style_rpr(sp)
    for tag in ("w:spacing",):
        x = rp.find(qn(tag))
        if x is not None:
            rp.remove(x)

    gi = st.add_style("Garde Info", WD_STYLE_TYPE.PARAGRAPH)
    gi.base_style = n
    fmt(gi, 12, False, GREY)
    gi.paragraph_format.space_after = Pt(8)

    # Hyperlien
    hl = st.add_style("Hyperlink", WD_STYLE_TYPE.CHARACTER)
    hl.font.color.rgb = RGBColor.from_string("1F5FA8")
    hl.font.underline = True

    # Code
    ci = st.add_style("CodeInline", WD_STYLE_TYPE.CHARACTER)
    fmt(ci, 10, mono=True)
    shade(style_rpr(ci), "EDEDED")
    cit = st.add_style("CodeInlineTable", WD_STYLE_TYPE.CHARACTER)
    fmt(cit, 9, mono=True)
    shade(style_rpr(cit), "EDEDED")
    cb = st.add_style("Code", WD_STYLE_TYPE.PARAGRAPH)
    cb.base_style = n
    fmt(cb, 9.5, mono=True)
    cb.paragraph_format.line_spacing = 1.0
    cb.paragraph_format.space_after = Pt(6)
    cb.paragraph_format.left_indent = Cm(0.4)
    shade(style_ppr(cb), "F2F2F2")

    # Sources
    so = st.add_style("Sources", WD_STYLE_TYPE.PARAGRAPH)
    so.base_style = n
    fmt(so, 9, False, GREY)
    so.paragraph_format.line_spacing = 1.1
    so.paragraph_format.space_before = Pt(0)
    so.paragraph_format.space_after = Pt(9)

    # Tableaux
    tt = st.add_style("Tableau Texte", WD_STYLE_TYPE.PARAGRAPH)
    tt.base_style = n
    fmt(tt, 9.5)
    tt.paragraph_format.line_spacing = 1.0
    tt.paragraph_format.space_before = Pt(2)
    tt.paragraph_format.space_after = Pt(2)
    th = st.add_style("Tableau Entete", WD_STYLE_TYPE.PARAGRAPH)
    th.base_style = tt
    fmt(th, 9.5, True, NAVY)
    th.paragraph_format.keep_with_next = True

    # Liste
    lb = st["List Bullet"]
    fmt(lb, 11)
    lb.paragraph_format.space_after = Pt(4)
    lb.paragraph_format.line_spacing = 1.15

    # Table des matières
    th2 = st["TOC Heading"]
    th2.base_style = n
    for tag in ("w:outlineLvl", "w:pBdr"):
        x = style_ppr(th2).find(qn(tag))
        if x is not None:
            style_ppr(th2).remove(x)
    fmt(th2, 20, True, NAVY)
    th2.paragraph_format.space_after = Pt(14)
    th2.paragraph_format.page_break_before = True
    th2.paragraph_format.keep_with_next = True
    b = E("w:pBdr")
    b.append(E("w:bottom", val="single", sz=8, space=4, color=NAVY))
    style_ppr(th2).append(b)
    for nm, sid, size, bold, left, before, after in (
        ("toc 1", "TOC1", 11, True, 0, 6, 2),
        ("toc 2", "TOC2", 10.5, False, 0.6, 0, 1),
    ):
        s = st.add_style(nm, WD_STYLE_TYPE.PARAGRAPH)
        s.element.set(qn("w:styleId"), sid)
        s.base_style = n
        fmt(s, size, bold)
        s.paragraph_format.left_indent = Cm(left)
        s.paragraph_format.space_before = Pt(before)
        s.paragraph_format.space_after = Pt(after)
        s.paragraph_format.line_spacing = 1.0
        tabs = E("w:tabs")
        tabs.append(E("w:tab", val="right", leader="dot", pos=TEXT_W))
        style_ppr(s).append(tabs)

    # Pied de page
    ft = st["Footer"]
    fmt(ft, 9, False, GREY)
    ppr = style_ppr(ft)
    old = ppr.find(qn("w:tabs"))
    if old is not None:
        ppr.remove(old)
    tabs = E("w:tabs")
    tabs.append(E("w:tab", val="right", pos=TEXT_W))
    ppr.append(tabs)
    ft.paragraph_format.space_after = Pt(0)
    ft.paragraph_format.line_spacing = 1.0
    b = E("w:pBdr")
    b.append(E("w:top", val="single", sz=4, space=6, color="BFBFBF"))
    ppr.append(b)


# ------------------------------------------------------------------ fields
def fld_runs(instr, cached):
    out = []
    r = E("w:r"); r.append(E("w:fldChar", fldCharType="begin")); out.append(r)
    r = E("w:r"); it = E("w:instrText"); it.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
    it.text = f" {instr} "; r.append(it); out.append(r)
    r = E("w:r"); r.append(E("w:fldChar", fldCharType="separate")); out.append(r)
    out.append(make_run(cached))
    r = E("w:r"); r.append(E("w:fldChar", fldCharType="end")); out.append(r)
    return out


def add_tab_run(p):
    r = E("w:r"); r.append(E("w:tab")); p.append(r)


# -------------------------------------------------------------- table build
COLS = {
    "Exigence|Réalisation": [21, 30, 49],
    "Exigence|Disposition": [17, 33, 50],
    "Temps": [11, 47, 42],
    "Date et terrain": [21, 31, 48],
    "Risque exercé": [21, 30, 49],
    "Livrable": [17, 31, 52],
    "Date UTC (2026)": [30, 70],
}


def col_widths(header):
    pct = None
    for k, v in COLS.items():
        if "|".join(header[:2]).startswith(k) or header[0] == k:
            pct = v
            break
    pct = pct or [100 // len(header)] * len(header)
    w = [round(TEXT_W * p / 100) for p in pct]
    w[-1] += TEXT_W - sum(w)
    return w


def add_table(doc, cells):
    ncols = len(cells[0])
    widths = col_widths(cells[0])
    tbl = doc.add_table(rows=len(cells), cols=ncols)
    t = tbl._tbl
    tblPr = t.tblPr
    for ch in list(tblPr):
        tblPr.remove(ch)
    tblPr.append(E("w:tblW", w=TEXT_W, type="dxa"))
    tblPr.append(E("w:jc", val="left"))
    borders = E("w:tblBorders")
    for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
        borders.append(E("w:" + side, val="single", sz=4, space=0, color="BFBFBF"))
    tblPr.append(borders)
    tblPr.append(E("w:tblLayout", type="fixed"))
    mar = E("w:tblCellMar")
    for side, v in (("top", 40), ("left", 100), ("bottom", 40), ("right", 100)):
        mar.append(E("w:" + side, w=v, type="dxa"))
    tblPr.append(mar)
    tblPr.append(E("w:tblLook", val="04A0", firstRow=1, lastRow=0, firstColumn=0,
                   lastColumn=0, noHBand=0, noVBand=1))
    grid = t.tblGrid
    for gc, w in zip(grid.findall(qn("w:gridCol")), widths):
        gc.set(qn("w:w"), str(w))
    for ri, row in enumerate(cells):
        tr = tbl.rows[ri]._tr
        trPr = tr.get_or_add_trPr()
        trPr.append(E("w:cantSplit"))
        if ri == 0:
            trPr.append(E("w:tblHeader"))
        for ci, txt in enumerate(row):
            cell = tbl.rows[ri].cells[ci]
            cell.width = Twips(widths[ci])
            tcPr = cell._tc.get_or_add_tcPr()
            if ri == 0:
                tcPr.append(E("w:shd", val="clear", color="auto", fill="D9E2F3"))
            par = cell.paragraphs[0]
            par.style = doc.styles["Tableau Entete" if ri == 0 else "Tableau Texte"]
            emit_inline(par, txt, table=True)
    return tbl



PPR_ORDER = ("pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers "
             "pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE "
             "autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents "
             "suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle "
             "rPr sectPr pPrChange").split()
RPR_ORDER = ("rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint "
             "noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u "
             "effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange").split()


def reorder(root):
    for tag, order in (("w:pPr", PPR_ORDER), ("w:rPr", RPR_ORDER)):
        for el in root.iter(qn(tag)):
            kids = list(el)
            key = lambda c: order.index(c.tag.split("}")[1]) if c.tag.split("}")[1] in order else 999
            srt = sorted(kids, key=key)
            if srt != kids:
                for c in kids:
                    el.remove(c)
                for c in srt:
                    el.append(c)

# -------------------------------------------------------------------- main
def main():
    blocks = parse_md()
    headings = [(b[1], b[2]) for b in blocks if b[0] == "h" and b[1] <= 2]
    bm_names = {h[1]: f"_Toc{100000 + i}" for i, h in enumerate(headings)}

    doc = Document()
    cp = doc.core_properties
    cp.author = "ChatISEN"
    cp.last_modified_by = "ChatISEN"
    cp.title = "ChatISEN — Rapport technique final"
    cp.subject = "Rapport technique final"
    cp.comments = ""
    cp.language = "fr-FR"
    setup_styles(doc)

    sec = doc.sections[0]
    sec.page_width = Twips(11906)
    sec.page_height = Twips(16838)
    sec.left_margin = sec.right_margin = sec.top_margin = sec.bottom_margin = Cm(2.5)
    sec.header_distance = Cm(1.25)
    sec.footer_distance = Cm(1.25)
    sec.different_first_page_header_footer = True

    # pied de page
    fp = sec.footer.paragraphs[0]
    fp.style = doc.styles["Footer"]
    fp._p.append(make_run("ChatISEN — Rapport technique final"))
    add_tab_run(fp._p)
    for r in fld_runs("PAGE", "1"):
        fp._p.append(r)

    body = doc.element.body
    # supprimer le paragraphe vide initial éventuel
    for p in list(doc.paragraphs):
        p._p.getparent().remove(p._p)

    # --- page de titre
    doc.add_paragraph("ChatISEN — Rapport technique final", style="Title")
    doc.add_paragraph("ISEN A5 · Projet DevOps 2026–2027", style="Subtitle")
    doc.add_paragraph("Responsable du sujet : Kevin Fedyna", style="Garde Info")
    doc.add_paragraph("État du service au 3 décembre 2026", style="Garde Info")
    p = doc.add_paragraph(style="Garde Info")
    emit_inline(p, "Les heures de livraison et d’essai sont exprimées en UTC.")
    p = doc.add_paragraph(style="Garde Info")
    emit_inline(p, "https://ia-pple.isen.fedyna.fr")

    # --- table des matières
    doc.add_paragraph("Table des matières", style="TOC Heading")
    first = True
    for lvl, text in headings:
        p = doc.add_paragraph(style="toc 1" if lvl == 1 else "toc 2")
        if first:
            r = E("w:r"); r.append(E("w:fldChar", fldCharType="begin")); p._p.append(r)
            r = E("w:r"); it = E("w:instrText")
            it.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
            it.text = ' TOC \\o "1-2" \\h \\z \\u '; r.append(it); p._p.append(r)
            r = E("w:r"); r.append(E("w:fldChar", fldCharType="separate")); p._p.append(r)
            first = False
        h = E("w:hyperlink", anchor=bm_names[text], history=1)
        h.append(make_run(text))
        r = E("w:r"); r.append(E("w:tab")); h.append(r)
        for r in fld_runs(f"PAGEREF {bm_names[text]} \\h", str(PAGES.get(bm_names[text], ""))):
            h.append(r)
        p._p.append(h)
    p = doc.add_paragraph()
    r = E("w:r"); r.append(E("w:fldChar", fldCharType="end")); p._p.append(r)

    # --- corps
    bm_id = 1
    after_table = False
    for b in blocks:
        kind = b[0]
        if kind == "h":
            lvl, text = b[1], b[2]
            par = doc.add_paragraph(style=f"Heading {lvl}")
            if lvl <= 2:
                par._p.append(E("w:bookmarkStart", id=bm_id, name=bm_names[text]))
            par._p.append(make_run(text))
            if lvl <= 2:
                par._p.append(E("w:bookmarkEnd", id=bm_id))
                bm_id += 1
            after_table = False
        elif kind == "p":
            text = b[1]
            m = SOURCES_RE.search(text)
            body_text, src = (text[:m.start()].rstrip(), m.group(1)) if m else (text, None)
            if body_text:
                par = doc.add_paragraph()
                emit_inline(par, body_text)
                if after_table:
                    par.paragraph_format.space_before = Pt(10)
                if src:
                    par.paragraph_format.keep_with_next = True
                    par.paragraph_format.space_after = Pt(3)
            if src:
                sp = doc.add_paragraph(style="Sources")
                emit_inline(sp, src)
            after_table = False
        elif kind == "ul":
            for it in b[1]:
                par = doc.add_paragraph(style="List Bullet")
                emit_inline(par, it)
            after_table = False
        elif kind == "t":
            add_table(doc, b[1])
            after_table = True

    # sectPr final reste dernier enfant du body : python-docx s'en charge

    # mise à jour des champs à l'ouverture
    if UPDATE_FIELDS:
        settings = doc.settings.element
        uf = E("w:updateFields", val="true")
        # ordre schéma : après w:zoom ... on l'insère avant w:defaultTabStop si présent
        later = {"hdrShapeDefaults", "footnotePr", "endnotePr", "compat", "docVars", "rsids",
                 "mathPr", "attachedSchema", "themeFontLang", "clrSchemeMapping",
                 "doNotIncludeSubdocsInStats", "decimalSymbol", "listSeparator", "shapeDefaults"}
        anchor = next((c for c in settings if c.tag.split("}")[1] in later), None)
        if anchor is not None:
            anchor.addprevious(uf)
        else:
            settings.append(uf)

    z = doc.settings.element.find(qn("w:zoom"))
    if z is not None and z.get(qn("w:percent")) is None:
        z.set(qn("w:percent"), "100")
    reorder(doc.styles.element)
    reorder(doc.element)
    reorder(sec.footer._element)
    doc.save(OUT)
    print("écrit", OUT)


if __name__ == "__main__":
    main()
