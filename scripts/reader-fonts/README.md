# Catalogue reader fonts

[Newsreader](https://github.com/productiontype/Newsreader) is by the Newsreader Project Authors. [Geist](https://github.com/vercel/geist-font) is by the Geist Project Authors. The SIL Open Font License for each family accompanies these files.

The reader uses the [catalogue’s Latin fonts at revision 080f6db](https://github.com/1337isnot1337/solved-conjectures/tree/080f6dbb8651f7b48dcdc600b2a7ac0d657a94d5/site/assets/fonts). These copies omit weights below 400. They retain all characters, Newsreader’s full optical size range and the weights used for headings, body text, and controls. Mathematical symbols in MathML use the browser’s math font.

To rebuild, place the three original WOFF2 files in a temporary directory and run the following commands there with FontTools 4.68.0 and Brotli 1.2.1. Keep the two original license files with the output.

```sh
fonttools varLib.instancer newsreader-latin.woff2 wght=400:800 --no-recalc-timestamp -o newsreader.woff2
fonttools varLib.instancer newsreader-italic-latin.woff2 wght=400:800 --no-recalc-timestamp -o newsreader-italic.woff2
fonttools varLib.instancer geist-latin.woff2 wght=400:900 --no-recalc-timestamp -o geist.woff2
```

## Common characters

The catalogue preloads smaller copies of the two regular faces. Proofs that use italics also request the smaller italic face. These files cover the characters used across the catalogue, including names and mathematical punctuation. The full faces remain available for other characters.

Run the following in the same directory, then copy all six WOFF2 files here.

```sh
characters="§¬¯±²³·¹½ÀÁÓÖ×Üàáãäåèéêëíïñóôö÷øùúüýąĆćČčĐĒěğıľŁłńňőřŚśşŠšŢťźŻżžșḠệ⅔←↑→↓↔↪∂∆∏∑−√∞∫≈≠≤≥"
for face in newsreader newsreader-italic geist; do
  fonttools subset "$face.woff2" --unicodes=0-7F,A0,2010-2085,2215 --text="$characters" \
    --layout-features='*' --name-IDs='*' --no-recalc-bounds --no-recalc-timestamp \
    --flavor=woff2 --output-file="$face-common.woff2"
done
```

If the common set changes, update the three full faces’ `unicode-range` declarations in [the reader stylesheet](../../site/research-reader.css). Their shared range is the union of the original fonts’ code points minus the common set.
