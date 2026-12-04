#!/usr/bin/env python3
"""Convertit docs/report/rapport-final.md (version illustrée) en .docx.

Réutilise les styles et tableaux de build.py ; ajoute encadrés « À retenir »,
figures avec légende numérotée (champ SEQ) et texte alternatif, références [Exx]
et une section paysage pour l'annexe D.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build as B  # noqa: E402
from build import E, emit_inline, make_run, fld_runs, add_tab_run  # noqa: E402
from docx import Document  # noqa: E402
from docx.enum.section import WD_ORIENT, WD_SECTION  # noqa: E402
from docx.enum.style import WD_STYLE_TYPE  # noqa: E402
from docx.enum.text import WD_ALIGN_PARAGRAPH  # noqa: E402
from docx.oxml.ns import qn  # noqa: E402
from docx.shared import Cm, Emu, Pt, RGBColor, Twips  # noqa: E402
import struct  # noqa: E402

REPO = B.REPO
SRC = f"{REPO}/docs/report/rapport-final.md"
OUT = sys.argv[1] if len(sys.argv) > 1 else f"{REPO}/docs/report/rapport-final.docx"
REPORT_DIR = f"{REPO}/docs/report"
JOURNAL = f"{B.GH}/blob/main/docs/report/journal-des-preuves.md"

B.COLS.clear()
B.COLS.update({
    "Brique|Rôle": [30, 70], "Résultat clé|Valeur observée": [45, 55],
    "Environnement|Usage": [32, 43, 25], "Exigence|Réalisation": [21, 33, 46],
    "Contrainte|Disposition": [18, 37, 45], "Question|Retenu": [14, 26, 30, 30],
    "Composant|Implantation": [20, 35, 45], "Module|Responsabilité": [25, 75],
    "|Appel à deux": [18, 41, 41], "Fonction|Fonctionnement": [16, 56, 28],
    "Étape|Garde-fou": [20, 80], "Menace|Contrôle": [35, 65], "Essai|Résultat": [40, 48, 12],
    "Date et terrain|Situation": [21, 33, 46], "Mesure du 27/11|Valeur": [32, 33, 35],
    "Protocole prévu|Contenu": [30, 70], "Niveau|Outil": [22, 40, 38], "Élément|Choix": [25, 75],
    "Constat|Ce qui s’est passé": [22, 40, 38], "Temps|Ce qu’on montre": [11, 50, 39],
    "N°|Travail": [7, 55, 38],
    "Poste|Détail": [24, 46, 15, 15], "Scénario|€ par mois": [20, 11, 12, 12, 45],
    "Scénario|Infrastructure": [34, 22, 22, 22], "Tâche|h par mois": [75, 25],
    "Taux horaire complet|0 €": [36, 16, 16, 16, 16], "Levier|Économie (€ par mois)": [34, 18, 48],
    "Ajout|€ par mois": [70, 30], "Livrable|Fichiers": [16, 66, 18], "Date UTC (2026)|Entrées": [28, 72],
})


def col_widths(header):
    key = "|".join(header[:2])
    pct = B.COLS.get(key)
    if pct is None:
        print("largeurs par défaut pour", key)
        pct = [100 // len(header)] * len(header)
    w = [round(B.TEXT_W * p / 100) for p in pct]
    w[-1] += B.TEXT_W - sum(w)
    return w


B.col_widths = col_widths

# ------------------------------------------------- inline : références [Exx]
REFS = {}
TOKEN = re.compile(
    r"(`[^`]+`)|(\*\*.+?\*\*)|(\*[^*\s][^*]*?\*)|(\[[^\]]+\]\([^)]+\))|(\[E\d+\](?!\())|(https?://[^\s)*]+)")


def emit(par, text, bold=False, italic=False, table=False):
    p = par._p
    pos = 0
    for m in TOKEN.finditer(text):
        if m.start() > pos:
            p.append(make_run(text[pos:m.start()], None, bold, italic))
        code, bld, ita, lnk, ref, url = m.groups()
        if code:
            p.append(make_run(code[1:-1], "CodeInlineTable" if table else "CodeInline", bold, italic))
        elif bld:
            emit(par, bld[2:-2], True, italic, table)
        elif ita:
            emit(par, ita[1:-1], bold, True, table)
        elif lnk:
            lm = B.LINK.fullmatch(lnk)
            href = B.resolve_link(lm.group(2))
            if href:
                p.append(B.make_link(par.part, href, lm.group(1), bold, italic))
            else:
                p.append(make_run(lm.group(1), None, bold, italic))
        elif ref:
            ident = ref[1:-1]
            anchor = REFS[ident].split("#", 1)[1]
            p.append(B.make_link(par.part, f"{JOURNAL}#{anchor}", ident, bold, italic))
        elif url:
            stripped = url.rstrip(".,;:")
            p.append(B.make_link(par.part, stripped, stripped, bold, italic))
            if len(stripped) < len(url):
                p.append(make_run(url[len(stripped):], None, bold, italic))
        pos = m.end()
    if pos < len(text):
        p.append(make_run(text[pos:], None, bold, italic))


B.emit_inline = emit  # utilisé par add_table

IMG = re.compile(r"^!\[([^\]]*)\]\(([^)]+)\)$")
CAP = re.compile(r"^\*Figure (\d+) — (.+)\*$")


def parse_md():
    lines = open(SRC, encoding="utf-8").read().split("\n")
    for l in lines:
        m = re.match(r"^\[(E\d+)\]: (.+)$", l)
        if m:
            REFS[m.group(1)] = m.group(2)
    start = next(i for i, l in enumerate(lines) if l.startswith("## 0. "))
    blocks, i = [], start
    while i < len(lines):
        l = lines[i]
        if not l.strip() or re.match(r"^\[E\d+\]: ", l):
            i += 1
            continue
        if l.startswith("## "):
            blocks.append(("h", 1, l[3:].strip()))
        elif l.startswith("### "):
            blocks.append(("h", 2, l[4:].strip()))
        elif l.startswith("> "):
            items, title = [], None
            while i < len(lines) and lines[i].startswith(">"):
                t = lines[i][1:].strip()
                if t.startswith("- "):
                    items.append(t[2:])
                elif t:
                    title = t.strip("*")
                i += 1
            blocks.append(("box", title, items))
            continue
        elif IMG.match(l):
            m = IMG.match(l)
            cap = None
            j = i + 1
            while j < len(lines) and not lines[j].strip():
                j += 1
            if j < len(lines) and CAP.match(lines[j]):
                cap = CAP.match(lines[j]).groups()
                i = j
            blocks.append(("img", m.group(1), m.group(2), cap))
        elif l.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                rows.append(lines[i])
                i += 1
            cells = []
            for r in rows:
                parts = [c.strip() for c in re.split(r"(?<!\\)\|", r.strip()[1:-1])]
                if all(re.fullmatch(r":?-{3,}:?", c) for c in parts):
                    continue
                cells.append(parts)
            blocks.append(("t", cells))
            continue
        elif l.startswith("- "):
            items = []
            while i < len(lines) and lines[i].startswith("- "):
                items.append(lines[i][2:].strip())
                i += 1
            blocks.append(("ul", items))
            continue
        elif re.match(r"^\d+\. ", l):
            items = []
            while i < len(lines) and re.match(r"^\d+\. ", lines[i]):
                items.append(lines[i].strip())
                i += 1
            blocks.append(("ol", items))
            continue
        else:
            blocks.append(("p", l.strip()))
        i += 1
    return blocks


def extra_styles(doc):
    st = doc.styles
    cap = st["Caption"]
    cap.font.size = Pt(9.5)
    cap.font.bold = False
    cap.font.italic = True
    cap.font.color.rgb = RGBColor.from_string(B.GREY)
    B.set_rfonts(B.style_rpr(cap), B.FONT)
    cap.paragraph_format.space_before = Pt(4)
    cap.paragraph_format.space_after = Pt(12)
    cap.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fig = st.add_style("Figure", WD_STYLE_TYPE.PARAGRAPH)
    fig.base_style = st["Normal"]
    fig.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fig.paragraph_format.keep_with_next = True
    fig.paragraph_format.space_before = Pt(6)
    fig.paragraph_format.space_after = Pt(0)
    fig.paragraph_format.line_spacing = 1.0
    ar = st.add_style("A retenir titre", WD_STYLE_TYPE.PARAGRAPH)
    ar.base_style = st["Normal"]
    ar.font.bold = True
    ar.font.size = Pt(10.5)
    ar.font.color.rgb = RGBColor.from_string(B.NAVY)
    ar.paragraph_format.space_before = Pt(2)
    ar.paragraph_format.space_after = Pt(3)
    ar.paragraph_format.keep_with_next = True
    ab = st.add_style("A retenir puce", WD_STYLE_TYPE.PARAGRAPH)
    ab.base_style = st["List Bullet"]
    ab.font.size = Pt(10.5)
    ab.paragraph_format.space_after = Pt(2)
    ab.paragraph_format.line_spacing = 1.1
    ab.paragraph_format.keep_with_next = True
    ol = st.add_style("Etape", WD_STYLE_TYPE.PARAGRAPH)
    ol.base_style = st["Normal"]
    ol.paragraph_format.left_indent = Cm(0.9)
    ol.paragraph_format.first_line_indent = Cm(-0.6)
    ol.paragraph_format.space_after = Pt(4)


def add_box(doc, title, items):
    tbl = doc.add_table(rows=1, cols=1)
    t = tbl._tbl
    tblPr = t.tblPr
    for ch in list(tblPr):
        tblPr.remove(ch)
    tblPr.append(E("w:tblW", w=B.TEXT_W, type="dxa"))
    borders = E("w:tblBorders")
    for side in ("top", "left", "bottom", "right"):
        if side == "left":
            borders.append(E("w:left", val="single", sz=24, space=0, color=B.NAVY))
        else:
            borders.append(E("w:" + side, val="single", sz=4, space=0, color="B4C6E7"))
    tblPr.append(borders)
    tblPr.append(E("w:tblLayout", type="fixed"))
    mar = E("w:tblCellMar")
    for side, v in (("top", 60), ("left", 160), ("bottom", 60), ("right", 140)):
        mar.append(E("w:" + side, w=v, type="dxa"))
    tblPr.append(mar)
    tblPr.append(E("w:tblLook", val="0000", firstRow=0, lastRow=0, firstColumn=0, lastColumn=0,
                   noHBand=1, noVBand=1))
    t.tblGrid.findall(qn("w:gridCol"))[0].set(qn("w:w"), str(B.TEXT_W))
    tr = tbl.rows[0]._tr
    tr.get_or_add_trPr().append(E("w:cantSplit"))
    cell = tbl.rows[0].cells[0]
    cell.width = Twips(B.TEXT_W)
    cell._tc.get_or_add_tcPr().append(E("w:shd", val="clear", color="auto", fill="EEF3FA"))
    p = cell.paragraphs[0]
    p.style = doc.styles["A retenir titre"]
    p._p.append(make_run(title or "À retenir"))
    for k, it in enumerate(items):
        q = cell.add_paragraph(style="A retenir puce")
        if k == len(items) - 1:
            q.paragraph_format.keep_with_next = False
        emit(q, it)
    sp = doc.add_paragraph()
    sp.paragraph_format.space_after = Pt(2)
    sp.paragraph_format.line_spacing = 0.8


def add_figure(doc, alt, src, cap, max_w_cm, max_h_cm):
    path = os.path.normpath(os.path.join(REPORT_DIR, src))
    with open(path, "rb") as fh:
        w, h = struct.unpack(">II", fh.read(24)[16:24])
    wc = max_w_cm
    hc = wc * h / w
    if hc > max_h_cm:
        hc = max_h_cm
        wc = hc * w / h
    par = doc.add_paragraph(style="Figure")
    run = par.add_run()
    run.add_picture(path, width=Cm(wc))
    inline = run._r.find(".//" + qn("wp:inline"))
    dp = inline.find(qn("wp:docPr"))
    dp.set("descr", alt)
    dp.set("title", re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", cap[1]) if cap else alt)
    if cap:
        cp = doc.add_paragraph(style="Caption")
        cp._p.append(make_run("Figure "))
        for r in fld_runs("SEQ Figure \\* ARABIC", cap[0]):
            cp._p.append(r)
        cp._p.append(make_run(" — "))
        emit(cp, cap[1])
    return wc, hc


def main():
    blocks = parse_md()
    headings = [(b[1], b[2]) for b in blocks if b[0] == "h" and b[1] <= 2]
    bm = {h[1]: f"_Toc{100000 + i}" for i, h in enumerate(headings)}

    doc = Document()
    cp = doc.core_properties
    cp.author = cp.last_modified_by = "ChatISEN"
    cp.title = "ChatISEN — Rapport technique final"
    cp.subject = "Rapport technique final"
    cp.language = "fr-FR"
    B.setup_styles(doc)
    extra_styles(doc)

    sec = doc.sections[0]
    sec.page_width, sec.page_height = Twips(11906), Twips(16838)
    sec.left_margin = sec.right_margin = sec.top_margin = sec.bottom_margin = Cm(2.5)
    sec.header_distance = sec.footer_distance = Cm(1.25)
    sec.different_first_page_header_footer = True
    fp = sec.footer.paragraphs[0]
    fp.style = doc.styles["Footer"]
    fp._p.append(make_run("ChatISEN — Rapport technique final"))
    add_tab_run(fp._p)
    for r in fld_runs("PAGE", "1"):
        fp._p.append(r)
    for p in list(doc.paragraphs):
        p._p.getparent().remove(p._p)

    doc.add_paragraph("ChatISEN — Rapport technique final", style="Title")
    doc.add_paragraph("ISEN A5 · Projet DevOps 2026–2027", style="Subtitle")
    doc.add_paragraph("Responsable du sujet : Kevin Fedyna", style="Garde Info")
    doc.add_paragraph("État du service au 3 décembre 2026", style="Garde Info")
    doc.add_paragraph("Heures de livraison et d’essai exprimées en UTC.", style="Garde Info")
    p = doc.add_paragraph(style="Garde Info")
    emit(p, "https://ia-pple.isen.fedyna.fr")

    doc.add_paragraph("Table des matières", style="TOC Heading")
    first = True
    for lvl, text in headings:
        p = doc.add_paragraph(style="toc 1" if lvl == 1 else "toc 2")
        if first:
            for el in (("begin",), ("instr",), ("separate",)):
                r = E("w:r")
                if el[0] == "instr":
                    it = E("w:instrText")
                    it.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
                    it.text = ' TOC \\o "1-2" \\h \\z \\u '
                    r.append(it)
                else:
                    r.append(E("w:fldChar", fldCharType=el[0]))
                p._p.append(r)
            first = False
        h = E("w:hyperlink", anchor=bm[text], history=1)
        h.append(make_run(text))
        r = E("w:r"); r.append(E("w:tab")); h.append(r)
        for r in fld_runs(f"PAGEREF {bm[text]} \\h", ""):
            h.append(r)
        p._p.append(h)
    p = doc.add_paragraph()
    r = E("w:r"); r.append(E("w:fldChar", fldCharType="end")); p._p.append(r)

    bm_id = 1
    landscape = False
    stats = {"img": 0, "tbl": 0, "box": 0, "h": 0}
    for b in blocks:
        kind = b[0]
        if kind == "h":
            lvl, text = b[1], b[2]
            if text.startswith("Annexe D"):
                ns = doc.add_section(WD_SECTION.NEW_PAGE)
                ns.orientation = WD_ORIENT.LANDSCAPE
                ns.page_width, ns.page_height = Twips(16838), Twips(11906)
                ns.left_margin = ns.right_margin = ns.top_margin = ns.bottom_margin = Cm(2.5)
                landscape = True
            par = doc.add_paragraph(style=f"Heading {lvl}")
            if landscape and lvl == 1:
                par.paragraph_format.page_break_before = False
            par._p.append(E("w:bookmarkStart", id=bm_id, name=bm[text]))
            par._p.append(make_run(text))
            par._p.append(E("w:bookmarkEnd", id=bm_id))
            bm_id += 1
            stats["h"] += 1
        elif kind == "box":
            add_box(doc, b[1], b[2])
            stats["box"] += 1
        elif kind == "img":
            if landscape:
                add_figure(doc, b[1], b[2], b[3], 24.7, 13.6)
            else:
                add_figure(doc, b[1], b[2], b[3], 16.0, 20.5)
            stats["img"] += 1
        elif kind == "p":
            text = b[1]
            if re.match(r"^(Sources|Preuves) :", text):
                par = doc.add_paragraph(style="Sources")
            else:
                par = doc.add_paragraph()
            emit(par, text)
        elif kind == "ul":
            for it in b[1]:
                emit(doc.add_paragraph(style="List Bullet"), it)
        elif kind == "ol":
            for it in b[1]:
                par = doc.add_paragraph(style="Etape")
                num, rest = it.split(" ", 1)
                par._p.append(make_run(num))
                add_tab_run(par._p)
                emit(par, rest)
        elif kind == "t":
            B.add_table(doc, b[1])
            stats["tbl"] += 1
            sp = doc.add_paragraph()
            sp.paragraph_format.space_after = Pt(0)
            sp.paragraph_format.line_spacing = 0.7

    settings = doc.settings.element
    uf = E("w:updateFields", val="true")
    later = {"hdrShapeDefaults", "footnotePr", "endnotePr", "compat", "docVars", "rsids", "mathPr",
             "attachedSchema", "themeFontLang", "clrSchemeMapping", "doNotIncludeSubdocsInStats",
             "decimalSymbol", "listSeparator", "shapeDefaults"}
    anchor = next((c for c in settings if c.tag.split("}")[1] in later), None)
    (anchor.addprevious(uf) if anchor is not None else settings.append(uf))
    z = settings.find(qn("w:zoom"))
    if z is not None and z.get(qn("w:percent")) is None:
        z.set(qn("w:percent"), "100")
    B.reorder(doc.styles.element)
    B.reorder(doc.element)
    B.reorder(sec.footer._element)
    doc.save(OUT)
    print("écrit", OUT, stats)


if __name__ == "__main__":
    main()
