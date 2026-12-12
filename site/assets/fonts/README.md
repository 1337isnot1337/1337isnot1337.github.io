# Self-hosted fonts

Each family has its SIL Open Font License beside the font files.

DM Sans 4.004 uses its real 100–1000 weight axis. The two unmodified WOFF2 subsets came from the official Google Fonts stylesheet; Latin Extended supplies characters such as ő rather than falling back to another family.

- [Latin WOFF2](https://fonts.gstatic.com/s/dmsans/v17/rP2Yp2ywxg089UriI5-g4vlH9VoD8Cmcqbu0-K4.woff2) → `body.woff2`
- [Latin Extended WOFF2](https://fonts.gstatic.com/s/dmsans/v17/rP2Yp2ywxg089UriI5-g4vlH9VoD8Cmcqbu6-K6h9Q.woff2) → `body-ext.woff2`
- [Upstream license](https://github.com/google/fonts/blob/main/ofl/dmsans/OFL.txt)

The stylesheet declares each subset’s supported Unicode range. Font requests stay on this site; visitors do not contact Google Fonts.

Bricolage Grotesque 1.001 uses its default 100% width on the site. The matching [Latin Extended WOFF2](https://fonts.gstatic.com/s/bricolagegrotesque/v9/3y9K6as8bTXq_nANBjzKo3IeZx8z6up5BeSl9D4dj_x9PpZBMlGGInHEVA.woff2) supplies extended letters in headings at weights 200–800 and optical sizes 12–96. Its [upstream license](https://github.com/google/fonts/blob/main/ofl/bricolagegrotesque/OFL.txt) matches the bundled license.

The Bricolage extended subset has fixed 100% width, matching the current design. If condensed headings are introduced later, use an extended subset with the matching width axis too. FontTools also fixes the Latin subset at this width while retaining its weight and optical size axes.

## Smaller initial downloads

The [font builder](../../../scripts/build_ui_fonts.py) splits the original Bricolage and DM Sans Latin files into `-common` and `-extra` files. The ranges in the stylesheet let the browser fetch the second file only when the text needs it. Together they cover every character in the original files and keep the variable axes. IBM Plex Mono and the Latin Extended files stay intact.

The desk preloads a small Bricolage subset for “Cinna Davis”. If the title changes, update its letters in the builder. Keep the reference letters H, x and h so the browser uses the same font metrics at small sizes.

Run `python3 scripts/build_ui_fonts.py` from the repository root to regenerate the five files. The checked-in copies were built with FontTools 4.68.0 and Brotli 1.2.1. Publishing uses these copies directly.
