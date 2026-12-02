"""Build public/fonts/RadioDot.woff2: the LCD's dot-matrix lettering (the station key, the docked LCD, the
player's marquee, STORY's years, the 404). Its glyphs are the LED wall's 5x7 font, read from
src/scripts/ledfont.ts, so the radio and the wall spell alike. Ahmed chose it over the DSEG14 segments on
2026-12-02: those drew T, Y, N, R, K, V and B as broken letters.

Cells behave as the segment fonts' do: every glyph is one 816-unit cell (1000 units to the em, the dots in a
680 x 1000 box in its middle), "~" lights every dot (the ghost cell under a lit one), "!" is a blank cell,
" " a narrow space, "." a point between two cells (no width of its own) and ":" a narrow colon. Lowercase
draws as capitals.

Run from the repository root after changing the glyphs in ledfont.ts:
    python -m pip install fonttools brotli
    python tools/make-radiodot.py
"""
import re
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'src/scripts/ledfont.ts'
OUT = ROOT / 'public/fonts/RadioDot.woff2'

UPM = 1000
CELL = 816  # advance of one cell
PX = 136  # dot pitch across: 5 columns, 680 units
PY = UPM / 7  # dot pitch down: 7 rows
DW, DH = 108, 116  # one dot
X0 = (CELL - 5 * PX) / 2


def dot(col, row):
    x = X0 + col * PX + (PX - DW) / 2
    y = UPM - (row + 1) * PY + (PY - DH) / 2
    return [(x, y), (x + DW, y), (x + DW, y + DH), (x, y + DH)]


def rect(x, y, w, h):
    return [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]


def matrix(rows):
    return [dot(c, r) for r in range(7) for c in range(5) if rows[r] & (16 >> c)]


def glyphs_from_ledfont():
    src = SOURCE.read_text(encoding='utf-8')
    start = src.index('const GLYPHS')
    body = src[start:src.index('};', start)]
    pairs = re.findall(r"(?:'([^']+)'|\"([^\"]+)\"|([A-Z0-9])):\s*'([0-9a-v]{7})'", body)
    return {q1 or q2 or bare: [int(c, 32) for c in code] for q1, q2, bare, code in pairs}


def build():
    shapes = {}  # char -> (advance, polygons)
    for ch, rows in glyphs_from_ledfont().items():
        # The wall's "!" and "." are its own; here they are the blank cell and the point between cells.
        if ch.isalnum() or ch in "-+/'&?,()":
            shapes[ch] = (CELL, matrix(rows))
    shapes['~'] = (CELL, matrix([31] * 7))
    shapes['!'] = (CELL, [])
    shapes[' '] = (200, [])
    shapes['.'] = (0, [rect(-54, 12, 108, 116)])
    shapes[':'] = (200, [rect(46, 270, 108, 116), rect(46, 556, 108, 116)])

    order = ['.notdef'] + ['u%04X' % ord(ch) for ch in shapes]
    cmap = {}
    for ch in shapes:
        cmap[ord(ch)] = 'u%04X' % ord(ch)
        if ch.isalpha():
            cmap[ord(ch.lower())] = 'u%04X' % ord(ch)
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    glyf = {'.notdef': TTGlyphPen(None).glyph()}
    metrics = {'.notdef': (CELL, 0)}
    for ch, (advance, polys) in shapes.items():
        pen = TTGlyphPen(None)
        for poly in polys:
            # TrueType outer contours run clockwise (y up): the rectangles above run anticlockwise.
            pts = list(reversed(poly))
            pen.moveTo((round(pts[0][0]), round(pts[0][1])))
            for x, y in pts[1:]:
                pen.lineTo((round(x), round(y)))
            pen.closePath()
        name = 'u%04X' % ord(ch)
        glyf[name] = pen.glyph()
        metrics[name] = (advance, round(min((x for p in polys for x, _ in p), default=0)))
    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=UPM, descent=0)
    fb.setupNameTable({'familyName': 'RadioDot', 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=UPM, sTypoDescender=0, sTypoLineGap=0, usWinAscent=UPM, usWinDescent=0)
    fb.setupPost()
    fb.font.flavor = 'woff2'
    fb.save(str(OUT))
    print(f'{OUT.relative_to(ROOT)}: {len(shapes)} glyphs, {OUT.stat().st_size} bytes')


if __name__ == '__main__':
    build()
