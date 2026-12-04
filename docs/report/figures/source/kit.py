"""Petit kit SVG pour les figures du rapport (style aligné sur docs/architecture/svgkit.py).

Échelle : la largeur logique W ~ 1000 unités est imprimée sur 16 cm.
Une taille de police de 25 unités correspond alors à environ 11,3 pt.
"""
from html import escape

INK = "#13263c"
MUTED = "#34506d"
COL = {
    "web": "#1f56c9", "media": "#0b7a83", "data": "#146c43", "ops": "#a8470c",
    "admin": "#6d31a3", "push": "#a82f63", "grey": "#5b6b7d", "red": "#b42318",
}
FILL = {
    "web": "#eaf0fc", "media": "#e6f4f4", "data": "#e8f4ec", "ops": "#fdf0e6",
    "admin": "#f2ecfa", "push": "#fbeaf1", "grey": "#f1f4f8", "red": "#fdecea",
    "gcp": "#f6f3fd", "white": "#ffffff",
}
F = 25      # corps minimal
FT = 26     # titres de boîtes
WARN = []


def tw(s, size=F, bold=False):
    """Largeur estimée (Arial/Helvetica)."""
    w = 0.0
    for c in s:
        if c in "il.,:;'!|ı·()[]":
            w += 0.28
        elif c in "fjrt-/ ":
            w += 0.34
        elif c.isupper() or c in "mwMW%@":
            w += 0.72 if c in "mwMW%@" else 0.66
        elif c.isdigit():
            w += 0.56
        else:
            w += 0.54
    return w * size * (1.07 if bold else 1.0)


def wrap(s, size, maxw, bold=False):
    out, cur = [], ""
    for word in s.split(" "):
        cand = (cur + " " + word).strip()
        if tw(cand, size, bold) <= maxw or not cur:
            cur = cand
        else:
            out.append(cur)
            cur = word
    if cur:
        out.append(cur)
    for l in out:
        if tw(l, size, bold) > maxw + 1:
            WARN.append(f"mot trop long: {l!r} ({tw(l,size,bold):.0f}>{maxw})")
    return out


def T(x, y, s, size=F, bold=False, color=INK, anchor="start", italic=False):
    st = f'font-size:{size}px;fill:{color}'
    if bold:
        st += ";font-weight:700"
    if italic:
        st += ";font-style:italic"
    return f'<text x="{x:.1f}" y="{y:.1f}" style="{st}" text-anchor="{anchor}">{escape(s)}</text>'


def R(x, y, w, h, fill="#fff", stroke="#c3d0e0", sw=1.6, r=10, dash=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    return (f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{r}" '
            f'fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')


def box(x, y, w, h, title=None, lines=(), kind="web", fill=None, stroke=None, size=F, tsize=FT,
        center=False, pad=14, lh=None, dash=None, tcolor=None, sw=1.8, valign="top"):
    lh = lh or size * 1.22
    out = [R(x, y, w, h, fill or "#ffffff", stroke or COL[kind], sw, 10, dash)]
    rows = []
    if title:
        for l in wrap(title, tsize, w - 2 * pad, True):
            rows.append((l, tsize, True, tcolor or COL[kind]))
    for ln in lines:
        for l in wrap(ln, size, w - 2 * pad):
            rows.append((l, size, False, INK))
    total = sum((r[1] * 1.22) for r in rows)
    if total + pad * 1.2 > h + 1:
        WARN.append(f"débordement vertical: {title!r} {total + pad*1.2:.0f}>{h}")
    if valign == "middle":
        cy = y + (h - total) / 2 + rows[0][1] * 0.92 if rows else y
    else:
        cy = y + pad + (rows[0][1] * 0.92 if rows else 0)
    for i, (l, s, b, c) in enumerate(rows):
        if i:
            cy += s * 1.22 if not (rows[i - 1][2] and not b) else s * 1.32
        xx = x + w / 2 if center else x + pad
        out.append(T(xx, cy, l, s, b, c, "middle" if center else "start"))
    return "".join(out)


def markers():
    return "".join(
        f'<marker id="m-{k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5.5" markerHeight="5.5" '
        f'orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="{c}"/></marker>'
        for k, c in COL.items())


def A(d, kind="web", both=False, dashed=False, w=3, head=True):
    s = f' marker-start="url(#m-{kind})"' if both else ""
    e = f' marker-end="url(#m-{kind})"' if head else ""
    da = ' stroke-dasharray="9 6"' if dashed else ""
    return (f'<path d="{d}" fill="none" stroke="{COL[kind]}" stroke-width="{w}" '
            f'stroke-linecap="round" stroke-linejoin="round"{e}{s}{da}/>')


def tag(cx, cy, s, kind="web", size=F, bold=False, fill="#ffffff"):
    """Étiquette sur fond blanc, centrée en (cx, cy)."""
    w = tw(s, size, bold) + 18
    h = size * 1.45
    return (R(cx - w / 2, cy - h / 2, w, h, fill, COL[kind], 1.4, 7)
            + T(cx, cy + size * 0.36, s, size, bold, COL[kind], "middle"))


def chip(x, y, s, kind, size=F):
    w = tw(s, size, True) + 24
    h = size * 1.5
    return (R(x, y, w, h, COL[kind], COL[kind], 1, h / 2)
            + T(x + w / 2, y + h * 0.68, s, size, True, "#ffffff", "middle")), w


def svg(w, h, body, desc):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
            f'role="img"><title>{escape(desc)}</title><defs>{markers()}</defs>'
            f'<style>text{{font-family:Arial,Helvetica,"Liberation Sans",sans-serif;}}</style>'
            f'<rect x="0" y="0" width="{w}" height="{h}" fill="#ffffff"/>'
            + "".join(body) + "</svg>\n")
