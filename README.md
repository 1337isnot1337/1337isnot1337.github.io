# Cinna Davis’s desk

[Visit the desk](https://itsdavis.com/) · [Browse the project shelf](https://itsdavis.com/boring/)

<details>
<summary>Citation and sources</summary>

OpenAI Codex helped me build and test the desk. If you use the site code, please credit OpenAI Codex and Cinna Davis. I’m 1337isnot1337 on [GitHub](https://github.com/1337isnot1337) and [X](https://x.com/1337isnot1337). If you use my work, please cite [https://itsdavis.com/](https://itsdavis.com/) and the page or repo you used. For a proof or experiment, please link to the original and credit the authors listed there.

[CITATION.cff](CITATION.cff) · [Project sources](https://itsdavis.com/projects/)

</details>

The homepage, interactive project examples, and self-hosted assets are in `site/`. To preview them locally, run:

```sh
npm run build:boring
python3 -m http.server --directory site
```

Pushing to `main` publishes that directory through GitHub Actions.

The same workflow first tries to build the [searchable conjecture catalogue](https://itsdavis.com/solved-conjectures/) from the current `main` branch of [solved-conjectures](https://github.com/1337isnot1337/solved-conjectures). Its generator, design, search, and page checks live in that repository. The build writes `site/solved-conjectures/` before uploading the complete website; generated pages are not copied into this repository. The workflow requests a refresh every 15 minutes. You can also run **Publish project shelf** manually in Actions. The catalogue records its source commit and checks local links, page metadata, and sitemap coverage before publication.

The catalogue lists every result in HTML. The website build removes the hidden full text only when it matches the checked search index entry for entry. Subject and Lean filters work immediately. Ordinary searches download a compact word index that preserves partial matches. Quoted searches load the original text to preserve word order. If the word list is unavailable, the search uses the full index. If that fails, the page reports that it is searching the listings and retries on the next query. The original script and JSON remain available.

The website-owned `scripts/build_catalogue.py` adapter accepts explicit plain-text Lean status markers as well as the upstream Markdown format. Qualified declarations use an exact reviewed allowlist, not inferred verification. The source's mathematical scope, independent status-report comparison, and page checks remain unchanged. Unknown declarations stop publication; do not remove qualifications or change the research source to make a website build pass. Run `PYTHONDONTWRITEBYTECODE=1 python3 tests/catalogue_compat_test.py /path/to/solved-conjectures` to check this boundary.

If current catalogue validation fails, `scripts/release_catalogue.py` rebuilds and checks the exact reviewed revision in `scripts/catalogue_snapshot.json`. It stages the two attempts separately and publishes no files from a failed attempt. A snapshot has a visible source date and previous-validation link on every page, dated search/social metadata, SHA-pinned source links, and `catalogue-provenance.json` recording attempted and rendered revisions. Before uploading any build, the workflow reads the live manifest and checks Git ancestry. Publication stops if validation fails for the selected build, the live revision cannot be verified, or deploying it would roll back the published research. This lets independent website fixes deploy without interpreting new research claims or presenting an older catalogue as current. Update the reviewed snapshot only after a successful current-source build; keep its validation run and dates together.

An independent systemd user timer checks the public homepage’s source link, manifest, and provenance against both repositories’ main branches every 15 minutes. After 15 minutes of observed lag without progress, it requests a refresh if no publication is active. It retries at most hourly. After an hour without verified progress or availability it opens one tracking issue, then closes it when the live checks agree. The monitor uses the host’s existing GitHub CLI login with workflow-dispatch and issue permissions. To install or update it on a persistent host:

```sh
install -Dm755 scripts/catalogue_watchdog.py ~/.local/libexec/catalogue_watchdog.py
install -d ~/.config/systemd/user
install -m644 ops/catalogue-watchdog.service ops/catalogue-watchdog.timer ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now catalogue-watchdog.timer
systemctl --user start catalogue-watchdog.service
```

The root `robots.txt` points to a sitemap index covering the project shelf, schedule tool, and research catalogue. Keep those files at the domain root, not inside the catalogue's subdirectory.

The existing Rust/Yew schedule tool is available at `/imsa-map/`. After generating a room list, the browser’s Print command produces a compact five-day sheet without the pasted source or form controls. Its original source is in `src/` and its browser bundle is in `site/imsa-map/`. To rebuild it, install the `wasm32-unknown-unknown` Rust target and wasm-bindgen CLI 0.2.93, then run:

```sh
cargo build --locked --release --target wasm32-unknown-unknown
wasm-bindgen --target web --no-typescript --out-name schedule --out-dir site/imsa-map target/wasm32-unknown-unknown/release/imsa-map.wasm
llvm-objcopy --remove-section=name site/imsa-map/schedule_bg.wasm
sha256sum site/imsa-map/schedule_bg.wasm
```

The LLVM step drops the compiler's debug names while retaining the program and producer metadata. Use the first 12 characters of the new SHA-256 digest in both binary URLs on the schedule page.

The shelf adapts the [Swiper Coverflow demo](https://github.com/nolimits4web/swiper/blob/master/demos/240-effect-coverflow.html). The editable site includes Vladimir Kharlampidi’s full Swiper 14.4.0 bundle and its MIT license. The Pages build serves a smaller bundle of the same release with Coverflow, free mode, mouse wheel support, and accessibility. The room’s album art, posters and photographs have their own [source credits](site/assets/furniture/room-sources.md). Catalogue entries link to public repositories, research records, or specific contributions. The War demonstration uses the starting queues and descending collection rule from the [three-player War proof](https://github.com/1337isnot1337/solved-conjectures/blob/main/results/spivey-multiplayer-war/PROOF.md). The demos and links behind them describe the actual projects. The flyover and spectrogram are from the [DOPPLERGEIST Livermore example](https://itsdavis.com/DOPPLERGEIST/). The recording is by Praveen Pathak ([dataset](https://doi.org/10.5281/zenodo.23424278), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Font licenses are in `site/assets/fonts/`.

The six print illustrations, the robotics notebook photo and the postcard have responsive WebP copies. Run `node scripts/build_print_sizes.cjs` with libvips 8.18.7 to regenerate them from the full-size originals. The postcard export uses the originals at every screen size. The site ships the checked-in files, so publishing needs no image tools.

## Checks

Run `npm ci && npm test` (Node 24 or newer) for homepage and schedule regression checks.
They check local assets and anchors, search recovery, the complete War cycle,
branch-predictor saturation and reset, factoring, instruction encoding, rook
neighbors, and the actual schedule WebAssembly bundle. They also check that the module list in `site/studio.js`, which starts the 3D desk’s
downloads together once WebGL is available, matches the desk’s import graph. When a desk
module changes, update its `?v=` in that list and in every import. The publishing workflow
runs these checks before deployment. Rust parser tests run with `cargo test`. After rebuilding the WebAssembly bundle, update the loader’s `?v=` to the first 12 characters of its SHA-256 digest; the test suite checks this so returning visitors receive the new parser.

Browser QA should also cover the looping shelf, keyboard navigation, the reader's
Back/Forward and Escape behavior, audio seeking, mobile widths, and reduced motion.
DOM tests do not replace visual or browser-history checks.

For the browser suite, run `npx playwright install chromium` once, then
`npm run test:browser`. It uses a temporary local server and captures the shelf,
reader, missing-page recovery, and schedule at desktop, mobile, and narrow-mobile
widths. It also checks touch swiping on the shelf and in a project page with normal motion, increased text spacing, reading with JavaScript disabled, and working experiments when the carousel library is unavailable. If the main enhancement script cannot download, the page explains the fallback, hides inactive controls, and retains native project reading, images, and audio. The unopened flyover must not request its spectrogram or audio; opening it supplies the media URLs. Native no-script image and audio elements keep the recording usable without JavaScript. CI keeps those screenshots in the `browser-checks` artifact for seven days. A pull request runs every check without publishing.

CI draws with a software renderer, which gets the desk’s simpler materials, so the suite masks the renderer’s name once to run the full ones. That pass fails if the opening view needs a shader program that `site/desk-surfaces.js` does not compile ahead of the furniture, or if that list holds one the view does not use. Add or remove an entry there when a new kind of surface appears in the opening view.

For additional engine coverage, install `npx playwright install webkit firefox`, then run `BROWSER=webkit npm run test:browser` or `BROWSER=firefox npm run test:browser`. This repeats the layout, playback, navigation, schedule, and fallback checks. Real touch-drag injection and PDF export remain Chromium-only checks; this is not a substitute for testing on a physical iPhone.
