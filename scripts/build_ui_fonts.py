"""Rebuild the desk and article subsets from the original self-hosted fonts."""

from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont


FONTS = Path(__file__).resolve().parents[1] / "site/assets/fonts"
# Keep Latin-1 characters used in the pages and research titles with ASCII.
# All other Latin-1 letters and symbols have their own range in shelf.css.
EXTRA = set(range(0xA1, 0x100)) - set(map(ord, "©°±·×áéóö÷ü"))


def build(name, part, codepoints):
    options = subset.Options()
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    # Keep the source glyph bounds, including DM Sans's semicolon bearing.
    with TTFont(FONTS / f"{name}.woff2", recalcBBoxes=False, recalcTimestamp=False) as font:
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
        build(name, "common", characters - EXTRA)
        build(name, "extra", characters & EXTRA)

    # Keep reference letters for cap height, x-height and ascenders so the
    # browser rasterizes the title just as it does with the full font.
    build("bricolage", "title", set(map(ord, "Cinna DavisHxh")))
