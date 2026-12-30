#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools==4.69.1"]
# ///
"""Builds assets/fonts from the variable font Anek Latin (github.com/google/fonts, ofl/aneklatin).

Run: uv run scripts/fonts.py <AnekLatin.ttf>

"Kalimba Notes" is Anek Latin with one glyph per kalimba note. The text stays as it is in the
songs ("1°°", "5" + U+0323): the ccmp feature draws each as one digit with its dots stacked above
or below. ccmp and not liga, because letter spacing turns liga off.
"""
import sys
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

OUT = "assets/fonts"
STYLES = {400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold"}
LATIN = [*range(0x20, 0x7F), *range(0xA0, 0x180), *range(0x1E00, 0x1F00), *range(0x2010, 0x2028), 0x2030, 0x2039, 0x203A, 0x20B9, 0x2212]


def face(path, family, weight, unicodes, ascent, descent, **axes):
    font = instantiateVariableFont(TTFont(path), {"wght": weight, **axes})
    options = Options()
    options.layout_features = ["*"] if family != "Kalimba Notes" else []
    options.name_IDs = [0, 13, 14]
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=unicodes)
    subsetter.subset(font)
    style, ps = STYLES[weight], family.replace(" ", "")
    for id, text in {1: f"{family} {style}", 2: "Regular", 3: f"{ps}-{style}", 4: f"{family} {style}", 6: f"{ps}-{style}", 16: family, 17: style}.items():
        font["name"].setName(text, id, 3, 1, 0x409)
        font["name"].setName(text, id, 1, 0, 0)
    if family == "Kalimba Notes":
        # A smaller em draws everything 12% larger, so notes stand out from the lyrics.
        font["head"].unitsPerEm = round(font["head"].unitsPerEm / 1.12)
    em = font["head"].unitsPerEm
    # The same line box on iOS and Android.
    os2, hhea = font["OS/2"], font["hhea"]
    hhea.ascent = os2.sTypoAscender = os2.usWinAscent = round(ascent * em)
    os2.usWinDescent = round(descent * em)
    hhea.descent = os2.sTypoDescender = -os2.usWinDescent
    hhea.lineGap = os2.sTypoLineGap = 0
    os2.usWeightClass = weight
    os2.fsSelection = 0x40 | 0x80
    font["head"].macStyle = 0
    if "STAT" in font:
        del font["STAT"]
    return font


def add(font, name, draw, width):
    glyphs, pen = font["glyf"], TTGlyphPen(font.getGlyphSet())
    draw(pen)
    font.setGlyphOrder([*font.getGlyphOrder(), name])
    glyphs[name] = pen.glyph()
    glyphs[name].recalcBounds(glyphs)
    font["hmtx"][name] = (width, glyphs[name].xMin)


def add_accidentals(font, weight):
    """Anek Latin has no ♯ or ♭, and the phone's own are too big and sit too low."""
    glyphs, cmap = font["glyf"], font.getBestCmap()
    cap, side = glyphs[cmap[ord("H")]].yMax, round(0.05 * font["head"].unitsPerEm)
    stem = {400: 0.09, 500: 0.105, 600: 0.12, 700: 0.14}[weight]

    def pen_at(pen):
        pen = Cu2QuPen(pen, 1)
        at = lambda *points: [(round(side + x * cap), round(y * cap)) for x, y in points]

        def shape(*points):
            pen.moveTo(at(points[0])[0])
            for point in points[1:]:
                pen.lineTo(at(point)[0])
            pen.closePath()

        def curves(start, *parts):
            pen.moveTo(at(start)[0])
            for part in parts:
                pen.curveTo(*at(*part))
            pen.closePath()

        return shape, curves

    def sharp(pen):
        shape, _ = pen_at(pen)
        for x, low in ((0.15, -0.12), (0.51 - stem, -0.02)):
            shape((x, low), (x, low + 1.14), (x + stem, low + 1.14), (x + stem, low))
        for y in (0.24, 0.6):
            shape((0, y), (0, y + stem * 1.15), (0.66, y + 0.12 + stem * 1.15), (0.66, y + 0.12))

    def flat(pen):
        shape, curves = pen_at(pen)
        shape((0, 0), (0, 1.12), (stem, 1.12), (stem, 0))
        curves((0, 0.5), ((0.15, 0.68), (0.52, 0.68), (0.52, 0.43)), ((0.52, 0.22), (0.2, 0.1), (0, 0)))
        edge = 0.52 - stem
        curves((stem, 0.17), ((0.27, 0.24), (edge, 0.31), (edge, 0.42)), ((edge, 0.55), (0.2, 0.53), (stem, 0.44)))

    for char, name, draw, width in ((0x266F, "sharp", sharp, 0.66), (0x266D, "flat", flat, 0.52)):
        add(font, name, draw, round(width * cap) + 2 * side)
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap[char] = name


def add_notes(font, weight):
    em, glyphs, cmap = font["head"].unitsPerEm, font["glyf"], font.getBestCmap()
    u = lambda x: round(x * em)
    size = u(0.155 if weight >= 700 else 0.14)

    def dot(pen):
        r, k = size / 2, 0.5523 * size / 2
        pen = Cu2QuPen(pen, 1, reverse_direction=True)
        pen.moveTo((r, 0))
        pen.curveTo((r, k), (k, r), (0, r))
        pen.curveTo((-k, r), (-r, k), (-r, 0))
        pen.curveTo((-r, -k), (-k, -r), (0, -r))
        pen.curveTo((k, -r), (r, -k), (r, 0))
        pen.closePath()

    add(font, "notedot", dot, size)
    width, top = u(0.76), max(glyphs[cmap[ord(d)]].yMax for d in "1234567")
    gap = u(0.075)
    first, second = top + gap + size // 2, top + 2 * gap + size + size // 2 - u(0.02)
    rules = {3: [], 2: []}
    for char in "0123456789":
        name = cmap[ord(char)]
        glyph = glyphs[name]
        glyph.coordinates.translate(((width - glyph.xMin - glyph.xMax) // 2, 0))
        glyph.recalcBounds(glyphs)
        font["hmtx"][name] = (width, glyph.xMin)
        if char not in "1234567":
            continue
        for suffix, dots, marks in (
            ("high2", [first, second], ["degree", "degree"]),
            ("high", [first], ["degree"]),
            ("low", [-gap - size // 2], ["dotbelow"]),
        ):
            def draw(pen, dots=dots, name=name):
                pen.addComponent(name, (1, 0, 0, 1, 0, 0))
                for y in dots:
                    pen.addComponent("notedot", (1, 0, 0, 1, width // 2, y))

            add(font, f"{name}.{suffix}", draw, width)
            seq = [name, *[cmap[0xB0] if m == "degree" else cmap[0x323] for m in marks]]
            rules[len(seq)].append(f"sub {' '.join(seq)} by {name}.{suffix};")
    # Notes are read one by one, so spaces are wider than in running text.
    for space in (0x20, 0xA0):
        font["hmtx"][cmap[space]] = (u(0.42), 0)
    for tag in ("GSUB", "GPOS", "GDEF"):
        if tag in font:
            del font[tag]
    body = "\n".join([*rules[3], *rules[2]])
    addOpenTypeFeaturesFromString(font, f"languagesystem DFLT dflt; languagesystem latn dflt;\nfeature ccmp {{\n{body}\n}} ccmp;")


anek = sys.argv[1]
for weight, style in STYLES.items():
    text = face(anek, "Anek Latin", weight, LATIN, 0.95, 0.27, wdth=100)
    add_accidentals(text, weight)
    text.save(f"{OUT}/AnekLatin-{style}.ttf")
for weight in (500, 700):
    notes = face(anek, "Kalimba Notes", weight, [*range(0x20, 0x7F), 0xA0, 0xB0, 0xB7, 0xD7, 0x323, 0x2013, 0x2014, 0x2026], 1.18, 0.3, wdth=100)
    add_notes(notes, weight)
    add_accidentals(notes, weight)
    notes.save(f"{OUT}/KalimbaNotes-{STYLES[weight]}.ttf")
