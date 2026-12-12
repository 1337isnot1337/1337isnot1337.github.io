"""Rebuild the desk and article subsets from the original self-hosted fonts."""

from pathlib import Path
from string import ascii_letters, digits

from fontTools import subset
from fontTools.ttLib import TTFont


FONTS = Path(__file__).resolve().parents[1] / "site/assets/fonts"
# Match the ranges in shelf.css. Keep punctuation with its neighbours for kerning.
COMMON = set(map(ord, ascii_letters + digits + "\r #&'()+,-./:;=?[]\u00a0©°±·×áéóö÷ü–—’…"))
NAMES = set(map(ord, "ňőź"))


def build(name, part, codepoints, *, extended=False):
    options = subset.Options()
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    # Keep the source glyph bounds, including DM Sans's semicolon bearing.
    source = FONTS / (name + ("-ext.woff2" if extended else ".woff2"))
    with TTFont(source, recalcBBoxes=False, recalcTimestamp=False) as font:
        selection = subset.Subsetter(options=options)
        selection.populate(unicodes=codepoints)
        selection.subset(font)
        path = FONTS / f"{name}-{part}.woff2"
        font.save(path)
    with TTFont(path) as result:
        assert set(result.getBestCmap()) == codepoints, path


if __name__ == "__main__":
    for name in ("bricolage", "body"):
        with TTFont(FONTS / f"{name}.woff2") as source:
            characters = set(source.getBestCmap())
        build(name, "common", characters & COMMON)
        build(name, "extra", characters - COMMON)
        build(name, "names", NAMES, extended=True)

    # Keep reference letters for cap height, x-height and ascenders so the
    # browser rasterizes the title just as it does with the full font.
    build("bricolage", "title", set(map(ord, "Cinna DavisHxh")))
