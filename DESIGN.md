---
name: Cinna Davis · Project shelf
description: A personal opening, six illustrated prints on a wooden ledge, and a 3D writing desk whose objects open experiments and paper readers.
colors:
  ink: "#422c41"
  muted: "#665364"
  berry: "#7d3251"
  paper: "#fffbf6"
  hair: "#bdabba"
  wall: "#eee4eb"
  note: "#f4e7d4"
typography:
  headline:
    fontFamily: "Bricolage Grotesque, sans-serif"
    fontSize: "clamp(32px, 3.3vw, 49px)"
    fontWeight: 660
    lineHeight: 1.06
    letterSpacing: "-0.02em"
  section:
    fontFamily: "Bricolage Grotesque, sans-serif"
    fontSize: "clamp(24px, 2.25vw, 34px)"
    fontWeight: 650
    lineHeight: 1.1
  body:
    fontFamily: "DM Sans, Arial, sans-serif"
    fontSize: "16px"
    lineHeight: 1.5
  caption:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "11px"
    lineHeight: 1.5
rounded:
  pill: "24px"
  dialog: "6px"
components:
  project-action:
    backgroundColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "10px 19px"
  project-index:
    rounded: "{rounded.pill}"
    padding: "8px 15px"
  detail-panel:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.dialog}"
---

# Cinna Davis · Project shelf

## Overview

Visitors arrive at Cinna’s writing desk and can pick up its contents. The notebook opens About me. The menu in the upper left leads to Boring mode, where each of six illustrated prints opens an experiment and project notes. The oscilloscope opens the workbench, the folder opens the catalogue and the letters open Cinna’s social profiles. Books on the hutch link to proofs and research notes. The cassette can be turned in the hand before reading its liner notes.

The name and menu icon share one button. The menu pairs object drawings with the labels from the desk. The yellow slip above Epoch opens [Notes](https://itsdavis.com/#journal). Each entry links to the work it describes. Keep the drawing and question on the slip in sync with the first entry.

## Colors

Plum ink carries text and primary controls on warm ivory paper. Berry marks the inline research link. Muted plum and fine mauve rules separate captions from their surroundings. Each project has its own paper stock, from the flyover’s pale yellow to the schedule map’s mint. These tints follow the project into its detail view through the reused illustration.

## Typography

Bricolage Grotesque sets headings, print titles and main actions. Its optical-size axis already draws the letters closer as they grow, so headings take only a slight negative tracking, in three steps set in `site/shelf.css`: `--track-display` for the largest lines, `--track-headline` for headings and `--track-title` for small titles. Tighter values make neighbouring letters touch. DM Sans sets prose and navigation. Its 100–1000 variable weights provide real semibold and bold rather than synthesized strokes; Latin-extended subsets for both body and headline type keep names such as Erdős in the correct face. IBM Plex Mono labels each print’s subject and displays the outputs of the mathematical and computing examples. The three WOFF2 families and their SIL Open Font Licenses live in `site/assets/fonts/`.

## Layout

Text shares a centered measure of 90% up to 1120px. The shelf extends beyond that column to show the adjacent prints. Coverflow centers the active print above the ledge, with its action immediately below. At 680px and below, print width follows the viewport and the project reader fills the screen. At 380px and below, the text measure expands to 92%.

## Elevation & Depth

A faint woven check sits behind the prints. The perspective, narrow paper edges and two soft shadows make their order legible. The wooden ledge uses layered CSS gradients. The desk uses perspective, cast shadows and material roughness to show depth. Paper readers overlay the furniture with layered edges. A slight tilt lifts the postcard from its background. Introductory prose and footer links rest directly on the page.

## Shapes

Each print has a small folded corner clipped into the paper. Hover deepens its shadow. On a mouse, the shelf glides toward an off-center print and slows as it reaches the middle. The main action and project index have pill outlines, and the two shelf arrows have round outlines. Actions that lead somewhere or put something back are pills, including a reader’s project-site link. Controls that operate an experiment keep small corner radii. Controls gain a three-pixel violet focus ring with a three-pixel offset. The project dialog and its demonstration controls have small corner radii.

## Components

- **Shelf.** The self-hosted Swiper 14.4.0 bundle adapts the Coverflow demonstration. Drag, swipe, arrows and keyboard navigation move between prints. Reduced-motion preferences set the transition duration to zero. The project index is an illustrated contents sheet: a miniature print, its title, and a short description of what visitors can try. The artwork and descriptions remain available without JavaScript. The MIT license ships with the vendor files. [Swiper Coverflow demo](https://swiperjs.com/demos#effect-coverflow)
- **Project artwork.** The six generated illustrations in `site/assets/prints/` serve as print covers and dialog artwork. In a reader the print fills the visible height of the sheet beside the notes, cropped around its subject (the plane, the two rabbit cards, the cat at the abacus, the tram), and holds still while the text scrolls. The standalone Projects page crops each card the same way. Captions are selectable HTML. The social preview, `site/assets/project-shelf.jpg`, shows the composed shelf.
- **Project files.** A painted card box sits above the searchable catalogue. Category tabs, a paged stack of cards and links to the work let readers move from a broad subject to a specific contribution.
- **Experiments.** Each project hash opens its corresponding detail panel. Visitors can scrub the flyover spectrogram, deal the repeating War game from Solved conjectures, factor an integer, train a branch-table counter, encode a Hack instruction, open the schedule tool, or move a rook. Reader arrows turn between prints. Without the modal enhancement, the project links lead to inline articles.
- **War trace.** Three hand-size traces are computed from the actual 90-turn deal. A keyboard-accessible scrubber inspects the full card order at each turn. Solid, dashed and dotted lines distinguish players without relying on color. The caption distinguishes matching hand sizes from a complete repeated state.
- **Binary register.** An optional worksheet inside the CPU encoder lays out all sixteen bits, marks the fixed instruction bit, and highlights the address’s ones. Its place-value sum is computed from the same bits as the instruction output.
- **Recording.** The DOPPLERGEIST panel pairs the spectrogram with its native audio player and a moving cursor. Both assets derive from Praveen Pathak’s credited flyover recording. [Dataset](https://doi.org/10.5281/zenodo.23424278) · [License](https://creativecommons.org/licenses/by/4.0/) · [Audio and figure notes](https://itsdavis.com/DOPPLERGEIST/site-media/livermore-r04-source.txt)
- **Letters.** The desk menu includes links to all three profiles. On the shelf, which is a page, they close the page beside a byline, and the mode switch sits in the header and scrolls away with it. Neither floats over the prints. The Letters room lists their addresses in text, beside its heading on a wide sheet. The two-sided illustrated postcard lives inside the desk drawer. Dragging the card turns it in three dimensions. The address uses the browser, operating system and local clock. Picking it up makes one in-memory lookup to ipapi.is for the approximate network city, region, country, operator and autonomous system number. If the service is blocked or rate-limited, the browser’s time zone supplies the address. The reverse lists up to five stops from this tab. The latest stop with artwork supplies the stamp. Saving the card exports its front and back together in a 1200 × 1600 PNG.

## Do's and Don'ts

- Keep the experiment action specific to the selected print.
- Give every print a text title and a direct link.
- Keep project thumbnails and their corresponding dialog illustrations consistent.

## The writing desk

The scene at `#studio` uses self-hosted Three.js r180. `site/desk-model.js` builds the desk and hutch from geometry, with separate moving parts for the drawer, notebook cover and file flap. Brass fittings, woven bookcloth and a glass oscilloscope screen reflect the room’s lighting differently. The desktop, trim and floor use `site/assets/furniture/grain.webp`, a scanned wood-grain texture derived from Poly Haven’s CC0 Wood Table 001. The varnish uses the corresponding displacement and roughness scans. The blotter uses a scan of pebbled leather. Glazed ceramic and brass reflect a reduced HDR panorama of an artist’s workshop. [Leather](https://polyhaven.com/a/brown_leather) · [Workshop lighting](https://polyhaven.com/a/artist_workshop) · [Source asset](https://polyhaven.com/a/wood_table_001) · [License](https://polyhaven.com/license)

Sage plaster, continuous baseboards and a plaster ceiling with an opal fixture tie the study together. The door opens onto a short hall that turns out of view. In the reading corner, the upholstered chair, side table and brass floor lamp sit on a woven rug. The low wall cabinets carry the shelf props at their original heights. The reading lamp follows the nighttime lighting until its pull chain is used. The book on the side table opens to a page of moon notes. The furniture geometry and rug patterns are generated in `site/room-furnishings.js`.

The patterned rug also holds an ottoman and a low table with a chess position and a pencilled rook sketch. Selecting the board opens Conway’s 99-graph. A runner leads from the doorway between the seating area and the bookcase under the map. The bookcase’s file tray pulls out, the rubber plant rustles when touched, and the robotics cart holds a working toolbox and a rover that runs a short bench test. The larger pieces sit outside the camera’s walking arc.

The desk fills the first viewport. The mouse gently shifts the viewpoint, and a horizontal drag orbits within a limited arc. Reduced motion disables tracking. The desktop header only appears on the project shelf. Tall screens have a narrower hutch and a different arrangement of the same objects. A ray selects the visible surface under the pencil nib. Keyboard targets follow the props around the desk. While the room loads, a thin progress rule sits under Cinna’s name. The menu is available during loading. When the first frame is drawn the page stays in front of it and fades. If WebGL fails, the illustrated shelf opens at the same address. The desk links and keepsakes move into “What’s on the desk?” below the prints. Retry 3D desk reloads the original address. Visitors saving data can choose Explore in 3D on the title page. A sheet opened from its own address lies on the bare, varnished desktop until it is put back, and starts at the top of the page with the menu in view. Without JavaScript the title page heads the document and its list links to the sections below. Software rendering uses simpler materials and a compositor preview while dragging. A prefiltered copy of the workshop panorama provides reflections on accelerated devices. The menu contains the sound and performance switches. Each displays its current state. The scratch paper has no button of its own and opens from the sheet on the drawing mat.

The desk opens in two parts. `site/desk-stage.js` creates the renderer and the room’s lights as soon as Three.js arrives. It hands the graphics driver the shader programs of the opening view, listed in `site/desk-surfaces.js`, while the furniture is still being built, and the first frame waits for them without holding up the page. Painted, textured and worktop surfaces share a few programs through neutral texels and per-vertex finishes, which keeps that list short. Between gestures the resting desk prepares what the opening view left out: the far walls, and the lighting used for an object in the hand. Each wall’s prints are drawn only while one of them is in view. The props on the three walls behind the opening view are built in short slices after the first frame, and the full-size wood and poster textures replace their smaller copies once the desk is at rest. The nine-second sun drift waits until that preparation has finished. In normal mode the resting desk is drawn with antialiasing at the screen’s own resolution, softened by the pixel grid, which is drawn into the picture where the canvas has the screen’s own pixels and laid over it as an SVG filter where it does not; only sustained camera travel on a slow device draws fewer pixels, into a corner of the same canvas, because resizing the canvas stalls a frame. Pointer movement, hover lifts and idle events are always drawn at full resolution.

The blotter leads with DOPPLERGEIST. A coral-and-ivory single-engine model sits on a brass stand. Its wings, fuselage and labeled base open the project reader. Above it, Solved Conjectures faces out in oxblood cloth, followed by the smaller green Research Notes volume. The oscilloscope sits to one side. The REEFSCAPE frame and Epoch club booklet share the outer shelf. Project files, the notebook, mail and cassette occupy the edges of the work surface. The same four primary destinations come first in the desk’s keyboard order and graphics fallback.

All six shelf covers are pinned to the corkboard as separate two-sided prints. The wide hutch holds a single row, and the narrow hutch holds two rows of three. Dragging or using the arrow keys turns the paper in perspective. The REEFSCAPE photograph (DSC09480.png in the 2024–25 team photo collection) has three February build photos on the back. The flyover print carries the waveform of the Livermore recording, and the graph print has the required seven triangles around one vertex. The plant, both pencils, the cup and the cassette lift into a full-screen inspection view. Their actual model can be rotated with a pointer, touch or the arrow keys. Both pencils and the cup lead to the same sheet of scratch paper as the blotter. The lamp switches on a warm light. The postcard can only be taken from the open drawer.

The desk takes no input while someone reads an experiment, the catalogue, a notebook leaf or Letters, but in normal mode it stays alive behind the sheet: a moving drawer finishes its travel, the flyover marker crosses the desk while the recording plays, and the clocks keep time. Performance mode and software rendering freeze the picture behind a sheet. Clicking the exposed desktop or choosing Put it back returns focus to the originating object. A tap beside a held model puts it back, while dragging turns it in the hand. Reduced motion applies cover and drawer positions immediately and skips the motion of paper.

## Open workbench

Inside the workshop, paper tabs select an asymmetric working spread with the artifact, its labels and Cinna’s explanation. Sound uses the real credited spectrogram; cards use the same actual 23-card deal as the full experiment; bits encode a real 15-bit Hack address under a fixed instruction bit. Four choices preserve their local experiment state. On narrow screens the spread stacks and the register forms two eight-bit rows with 40px-tall switches. Without JavaScript all four sheets remain readable, with controls hidden and links to the full project notes. The audio file is still fetched only when opened or played.

`welcome.css` owns the opening and narrow-screen navigation; `workbench.css` and `workbench.js` own the spread. The visual addition intentionally exposes existing work rather than introducing new performance claims or unverified research results.

## Personal notebook

The book opens to one illustrated leaf at a time. Bookmarks and previous/next links turn between robotics, particle physics, teaching and off-the-clock interests. The 2025 REEFSCAPE photograph, particle tracks, terminal and cassette identify their respective leaves. The robotics leaf covers Cinna’s programming lead role on Team 2022. The physics leaf gives the title, authors and date of the public IMSAloquium abstract. The abstract is not presented as a downloadable paper, and no research plot is invented. The teaching leaf covers the Linux workshops and computing classes. The cassette leaf links to ALIEN STAGE and the Avatar series. Keep the story and its primary source together when adapting a leaf for a phone.

The physics entry links to the [IMSAloquium abstract](https://digitalcommons.imsa.edu/sir_presentations/2026/session2/5/).

## In-place sound

The sound spread plays its recording in place. Its initial Play button assigns the MP3 URL only after activation, then gives way to accessible native audio controls. A cursor follows the actual playback time across the spectrogram. Network failure exposes a retry; leaving the sound sheet or opening a project reader pauses inline sound, including history navigation. The two players pause each other rather than mixing. The recording credit and CC BY 4.0 link remain alongside the artifact.

## A mathematical example on the desk

The fourth workbench sheet makes one Haralambis example tangible: choose residues in a seven-position pattern while avoiding differences 2, 5 and 9. Three full repeats show what the controls mean. Validation uses the infinite periodic set, including cross-boundary pairs, not only the displayed points. The fraction describes all integers in that periodic set. A dashed outline and explicit numerical explanation identify a forbidden pair without relying on color. The default 0, 1, 4 pattern attains density 3/7; the expandable seven-block cycle argument explains this example's upper bound without presenting the toy as a proof of the general theorem. The Lean source is pinned to the reviewed catalogue source, and the written argument links into that same dated catalogue. Exhaustive tests compare all 128 patterns against an independent integer-line check. No research repository is changed.

## Shelf to desk

The shelf's central try-action opens the corresponding sound, War, or address-bit spread. Its wording matches the actual destination; the CPU action does not promise the branch-prediction experiment when it opens address bits. The chosen heading receives focus, reduced-motion preference is respected, and no sound starts during navigation. Print, index and project-note links retain their original readers and shareable hashes. A small matching print beside each spread's project-note link makes the connection visible without adding a new section. Without the workbench enhancement the central link retains its original reader destination. Modified clicks preserve normal link behavior.

## Research reading pages

The research catalogue keeps its Newsreader proof text, native MathML and Geist interface. A website-owned reader stylesheet brings its paper, ink and links into the same warm palette as the homepage. Desktop proofs have a quiet inset margin; mobile result-navigation links wrap horizontally instead of consuming three rows. Verification-status colors and the dated snapshot notice remain distinct and prominent. No proof text, claim, author, scope or source link is rewritten by this skin. The reading skin adds a hashed stylesheet after the source styles and preloads the two regular fonts. The fonts retain every character and optical size. The CSS uses weights of 400 and above. The release records the stylesheet in website provenance and checks all pages with the catalogue’s own validator. Tests compare the entire HTML body before and after styling and reject unknown shells rather than publishing partial output. Paragraph and list containers allow oversized equations to scroll horizontally rather than pushing the whole page beyond the viewport. MathML dimensions, display rules and font size remain unchanged; full expressions remain reachable.

## Mobile experiment-first reading

Every desk sheet has one consistent DOM order: project heading, real artifact and controls, then explanation and sources. Narrow screens follow that order directly, bringing the experiment into the first view instead of putting 640–790px of introduction ahead of it. The desktop grid keeps the heading and explanation on the left and artifact on the right. No visual-only `order` swaps, duplicate descriptions or collapsed caveats are used. Keyboard focus from a shelf action reaches the chosen heading, then the experiment's first control. Tests check that the copy states what Lean verifies, identifies worked examples and keeps the graph existence question open. They also check artifact placement at narrow widths.

## Specific research depth

The factoring reader states the actual smallest-prime-factor time bound in native MathML and identifies input length in bits. It distinguishes the asymptotic result from measured speed and from the separate trial-division toy. The theorem link is pinned to the public repository revision that states this endpoint. DOPPLERGEIST's explanation now names its recording-time prerequisite rather than suggesting arbitrary audio alone is sufficient for historical matching. The robotics notebook pairs the team’s 2025 REEFSCAPE photograph with a separate link to the official 2026 season page.

Sources: [factoring endpoint](https://github.com/1337isnot1337/integer-factoring/blob/44b2624874b99164269ddd155ac591d0ec83645a/README.md#main-theorem-logarithmic-saving-exponent-12), [recording-time requirements](https://github.com/1337isnot1337/DOPPLERGEIST/blob/250df50211ff78a868e94234aed3a671a6bfa2ca/README.md#can-i-geolocate-an-mp3-recording), [official Titan Robotics current-season page](https://titanrobotics2022.com/robot/current-season/).

## From sound to candidate positions

A native disclosure in the sound spread opens the actual historical Livermore automatic-search figure across the whole paper width. It is labeled **Historical run · inconclusive** before opening. The explanation distinguishes an incomplete trajectory search from an accepted localization, fit scores from probabilities, and an inferred reference from surveyed truth. The figure is unchanged, including its complete legend and USGS / USDA NAIP credit; a full-size link makes the wide scientific labels available on small screens. Images live in an inert template until the disclosure opens, so the closed panel adds no image requests and opening it never starts sound. Without JavaScript, the native disclosure still exposes all explanations, credits and a direct full-size image link. A failed image request leaves those links usable.

The two copied WebP assets match the pinned source bytes in `docs/site-media/` at DOPPLERGEIST revision `250df50211ff78a868e94234aed3a671a6bfa2ca`. Full image SHA256: `55e32aa187947e9c34af84444c2d7979d87480784f2275fee17be0060ea30d28`; 960px image SHA256: `02194fef7cda0f1bfe39ba483f8b498bc69fb9a945845fdcc0152b703a19dd8b`. Figure copyright 2026 Cinna Davis, PolyForm Noncommercial 1.0.0; imagery USGS / USDA NAIP; underlying recording Praveen Pathak, CC BY 4.0. The composite is not relabeled CC BY. See the pinned [historical run documentation](https://github.com/1337isnot1337/DOPPLERGEIST/blob/250df50211ff78a868e94234aed3a671a6bfa2ca/docs/LIVERMORE_DEMO.md#all-aircraft-archive-mp3-ranking) and [license](https://github.com/1337isnot1337/DOPPLERGEIST/blob/250df50211ff78a868e94234aed3a671a6bfa2ca/LICENSE). The 187 unsupported evaluations are track evaluations, not 187 aircraft. The existing geographically and temporally constrained historical demonstration is not presented as arbitrary-audio geolocation or as an independent accuracy measurement.

## A recorded processor recovery

The CPU reader replaces its duplicated address-bit exercise (still available on the desk) with five actual fetch/execute snapshots from the public processor testbench. It shows the loop's last subtraction, an incorrect taken-branch prediction, the discarded wrong-path instruction and the inserted pipeline bubble. The two lanes, register value and explicit state labels change only when the visitor steps; no autonomous animation or fictional timing is used. The initial no-JavaScript snapshot remains intelligible. One atomic live summary announces each step, and the controls have native disabled boundaries.

The trace is from pinned revision `063f0c4a24cefde327ffba93678ff5586608791d`, sampled at stable falling edges. The selected 20–210 ns CSV prefix was independently reproduced with Icarus and Verilator; the interface uses 170–210 ns. The exact monitor, harness, CSV and reproduction instructions are shipped under `assets/cpu-trace/`. Source RTL was not modified. The 200 ns inserted NOP is explicitly labeled a bubble, not execution of program address 0. Simulation timestamps are not presented as measured hardware performance. The standalone two-bit predictor above remains a component explanation, not a claim that its toy state drives the recorded trace.

## The firmware deadlock case note

The existing HP firmware entry is surfaced among the first six catalogue projects. A native disclosure opens a visual explanation of the two-worker circular wait and the actual call-order change in the two event handlers. The open entry uses the catalogue's full width rather than squeezing the diagram into half a column. It remains a compact link when closed, works without JavaScript and is searchable as a deadlock case.

The note preserves the distinction between an experimental local Linux override and a BIOS flash. It states that serialization is retained, unsupported layouts are refused, byte round-tripping and complete-disassembly checks are required, and the public builder's exact output and long-term prevention remain unverified on hardware. The related host-specific boot is not passed off as validation of the public builder. No machine firmware, private kernel project material, install command or performance result is embedded. Source: [pinned public README](https://github.com/1337isnot1337/hp-acpi-lock-order-fix/blob/0b3ce30fb568bc28e9dd84e7994e32bb977e8b25/README.md).

## Shareable desk experiments

Each of the four existing experiments has a stable native anchor: `#desk-sound`, `#desk-war`, `#desk-bits` and `#desk-numbers`. The links select the right sheet on a direct load or reload; normal back/forward navigation restores the selected sheet, including returning from its project reader. Tab changes and shelf handoffs update the address without creating duplicate entries for repeated selections. The original reader hashes and legacy `#desk` destination remain intact. The link identifies the experiment, not a serialized copy of a visitor's custom inputs. Static IDs and ordinary permalink anchors also work when JavaScript is unavailable. Navigation never starts sound.

## Rook board and graph

The Conway reader now gives two views of the same nine selectable positions. Graph view draws all eighteen rook-move edges, with the six skip-middle connections curved so they never pass through an unrelated vertex. Board view retains the original row/column explanation. The same native buttons, selected positions, pair presets and live shared-neighbor caption serve both views; the decorative SVG is hidden from assistive technology. Incident edges follow the current selection. The explicit nine-vertex/four-neighbor qualification remains, and this is not presented as a 99-vertex solution. Tests independently verify every degree and all pairwise shared-neighbor counts, preserve selection across view changes, check rendered edge/node clearance at mobile widths, and retain the original board if the graph script fails.

The processor trace's static fallback is now actually visible without JavaScript and when the main enhancement fails. The inherited rule hiding every CPU toy is narrowed to the interactive predictor. Browser tests assert visibility of the recorded trace, not merely that its controls are hidden.

## A schedule transformation, not a campus route

The Schedule map reader shows the existing public sample before sending a visitor to the tool: two synthetic S1 class rows become a five-letter-day room list. Only the period/day/room fields and periods 2–3 are shown, with the omitted free periods stated explicitly. The example is labeled as synthetic, not Cinna's personal schedule; no student data was accessed. Its five day rows are checked against the actual shipped WebAssembly parser in the unit suite, and the sample input is checked against the tool's existing `?example=1` fixture. The preview is plain semantic HTML, so it remains readable without JavaScript and adds no network request. The native link still opens the complete, editable example in the local-processing schedule tool.

## Evidence can change while a plan is being written

A native disclosure in the existing IncidentMesh catalogue entry contrasts two recorded action checks using the same plan and eventual evidence. One lane advances from revision 1 to 3 while planning and rejects the stale proposal; the other remains at revision 1 until the check and allows only the bounded proposal fixture. The fresh revision-3 replan still fails the conflicting-evidence check. This is a deterministic replay of frozen historical model hypotheses, not a live incident or a performance comparison; no production changes or rollback are claimed.

The data comes from `incidentmesh` at `7bb27809e5a5278963a7186ebe3604246cbfbc9f`, `docs/evidence/stale-plan-ablation.json` and its readable Markdown companion. The exact public JSON is retained under `tests/fixtures/incidentmesh/` with SHA-256 and source/receipt identities. Tests compare the visible revision numbers and action names to those bytes. The note uses the catalogue's full width only when opened, stacks its two lanes on mobile, and works without JavaScript. No runtime replay, external model call, or new data collection is performed.

## How paper and the room move

A quick horizontal drag lets the room coast and settle, and pressing it again stops it. A slow drag stops where it is let go. Edge steering and the wheel ease in and out, and the camera arrives without a last jump: it only snaps when less than half a pixel is left. Escape, Home or two quick taps on bare room turn it back to the desk. Coasting belongs to normal mode on a graphics device; performance mode, software rendering and reduced motion stop with the finger. An object in the hand turns on in the same way. The desk behind it softens as it lifts and shows through again as it is put back. Springs are timed by the clock, so a 144 Hz screen plays them at the same speed as a 60 Hz one.

Sheets, readers, photographs and cards rise from the object that was picked up and go back down toward it. Closing one is immediate for the address, focus and the desk behind it: only its picture lingers, for less than a fifth of a second, and it takes no input. Next and previous arrive from the side they are on, for notebook pages, rooms, experiments and projects. Notebook tabs stay where they are while they are in view. On a touch screen a sideways swipe turns a project page or a notebook page, except on something that takes a drag or scrolls sideways itself. Reduced motion skips all of this.

The left and right arrow keys turn a project page or a notebook page, and so does a sideways swipe on a touch screen. On a phone, pulling the reader's top bar down puts it back while the page is at its top. A page that has been zoomed keeps its own panning, and a drag after a long press selects words.

A finger that has started such a drag, on the paper, the room or an experiment, is claimed by the page with a cancelled `touchmove`. `touch-action` alone leaves Chromium running a hidden fling that swallows the next tap for up to a second. Small links and buttons take taps over a wider area than they show.

A visitor who comes straight to a sheet, such as `#about`, will probably put it back. Once the page is quiet the desk's code is fetched behind the sheet, about 260 KB, if a trial context shows graphics hardware and the connection is not saving data. On a simulated slow 4G link the desk then appears in 2.6 seconds instead of 3.7.

Resting the pointer on a link to another short page fetches it early. The result collection waits for a click because of its size.

## Phone reading sheets

At 680px and below, project readers use the full width with a tappable strip of the desk above the page. Sixteen-pixel side gutters give the diagrams and recordings more room; the sticky toolbar keeps 44px navigation controls reachable and accounts for safe-area insets. Desktop retains the illustrated split-pane print. Native dialog semantics, history, focus return, and the separate print layout are unchanged.

## War: a repeated state, not just repeated counts

The existing hand inspector pairs each starting rank with the rank now in that position. Pairs wrap together on phones, preserving the comparison without a sideways table. A dashed border identifies differing positions, with the same distinction in text and accessible names. Inspect turn 6 shows equal hand sizes but different queues; turn 90 restores all 23 ranks in order. Both controls use the existing game computation, and the original live report remains the only announcement region. This illustrates the exact published deal, not a claim about all War games.

## Impeccable polish: a clearer path through the work

The sound sheet has one recording-notes entry in its project header; the location-search disclosure is its next action, with the existing example page and pinned historical source kept inside. The bio no longer repeats the same DOPPLERGEIST/proof description already given in the workbench. Both engineering note rows span the catalogue when either opens, avoiding a blank half-row without changing DOM or keyboard order; the compact two-column index returns when both close. This refines the existing visual world rather than adding sections or changing factual claims.

Each portfolio reader links directly to its live project page below the title, with a secondary GitHub source link. On phones the sticky reader toolbar holds the live-site action. The schedule map opens the runnable tool.

The citation note that the release adds to each page is one quiet line until it is opened. It lines up with the page’s text column. On the shelf it sits above the closing byline, and under the desk it is a single centred line clear of the corner controls. The generated project pages close with the same footer as the written ones.

## Charm is not an optimisation target

Between 25 and 29 November 2026 a run of performance work made the desk quicker by taking things away from every visitor: hover responses starved by a restarting timer, pointer parallax flattened to a CSS pan, antialiasing off, blocky frames whenever the pointer moved, a hundred room props cut to forty-nine, half the books gone, simpler spheres, bevels and leaves, smaller textures, and a desk that froze behind an open sheet. On 8 December all of it was put back, and the rule was written down.

Normal mode, on a hardware GPU with performance mode off, never loses a detail to make the desk faster. A saving that costs something a visitor can see or do belongs to performance mode and software rendering only. The preferred saving is to do the same work later: after the first frame, between gestures, or when the object comes into view. A change to the desk is compared with pictures of commit `d8d7ce6`, the last one before that run, and hover is tested with a pointer that keeps moving a pixel or two, because a motionless test pointer hid the broken hover for two weeks.

New small details live in their own modules, listed in `site/desk-charms.js`. They load after the first frame, never load in performance mode or software rendering, come and go with a rebuild, and a detail that throws is dropped without disturbing the desk. A resting desk still draws no frames.

## The small hours

The details below were added on 8 December 2026. None has a label, hint or instruction; each is found by looking, touching or typing.

### On the blotter and the hutch

A plum cassette labeled "off the clock" with a gold star sticker and two geared reels sits on the front-left of the green blotter and leads to the off-the-clock notebook leaf. Hovering tilts it forward and turns its reels; dragging upward stands it on end, where swinging the lit desk lamp left illuminates "S T A G E   B" along its top edge and casts warm amber and rose spotlight pools onto the hutch backing. Lifting it into the hand reveals Side B on the reverse and lets visitors wind the reels directly, with Enter/Shift+Enter, or with a pencil borrowed from the cup—spilling a loop of brown magnetic tape if rewound past three turns and adding a handwritten Side B liner note to the notebook leaf.

The folder’s brass binder clip pinches against spring tension on hover and snaps back with a small rebound while keeping the cover flat, and lifting the manila cover fans the four loose sheets inside with top-to-bottom lag. On the stack of letters, an intact wax seal holds the top envelope back for a beat while the triangular flap pulls taut beneath the rim; once cracked, the loosened flap opens wider on hover and slides the calling card out in invitation. Brushing the notebook’s satin ribbon sweeps its tail sideways from the page edge without hoisting the board, while hovering the cloth cover lifts it with weight as the ribbon drapes behind with slack.

The two hexagonal pencils sit flat on the leather blotter at rest, rise and cant slightly under the pointer, and settle with a small wooden roll and facet rock when put back down; dragging or arrow-flicking them adds shaft-to-shaft collisions, a stitched blotter-edge bump, and a soft rebound off the notebook spine. Beside the lamp, the stoneware cup lifts and tilts under hover while its four coloured pencils sway and settle against the glazed rim at length-dependent tempos, with a touch more elbow room when one pencil has been borrowed. Reduced motion and software rendering keep both hover lifts without sway or rolling, and performance mode skips them altogether.

Resting the pointer or keyboard focus on the oscilloscope wakes the green phosphor trace with a brief trigger hunt, fading persistence trails and a warm bloom before sharpening into a bright inner core that runs continuously for as long as the instrument is held, returning to rest once the pointer or focus moves away. Hovering the tuner, gain or timebase knobs clicks that knurled dial into a clockwise detent, while hovering the red probe boot or coiled lead lifts its brass tip and flexes the cord across the blotter. A touch press gives a brief phosphor flash and part yield, reduced motion holds the steady bright trace without travel, and performance mode skips these reactions entirely.

Hovering the potted cutting turns its terracotta pot as before while its curved leaves and central sprout trail behind on damped springs and settle once the pot stops; brushing across individual blades bends each touched leaf away, ripples its stem neighbours, and quivers the dewdrop on the nibbled leaf. Brushing either ivy vine hanging from the top of the hutch swings its frond from the wooden lip like a slow pendulum without changing the cursor or interrupting a drag. Focusing the cutting from the keyboard sends a brief breeze across the front leaves, and touch gives the foliage a light tremor before opening inspection; reduced motion keeps the pot's turn and a quiet static leaf tilt with still vines, while performance mode and software rendering skip the brush springs and hide the hutch ivy with the shelf gardens.

A small ring-bound flip calendar stands on the bare wood to the right of the blotter, in front of the pencil cup and lamp base (tucked onto the rear worktop behind the blotter on narrow screens), drawn to a canvas texture in the site's own typography for the visitor's local date. Ordinary days carry only the weekday, month and numeral, while dates tied to the study's projects, mathematics and spaceflight add a pencilled margin note, and Friday the thirteenth sits slightly askew with its number double-circled. Hovering eases the front corner off the stack, and tapping or pressing Enter flicks today's leaf over the brass rings to reveal tomorrow before settling back to rest; performance mode and software rendering leave it off the desk.

Three playing cards from the repeating War deal lean at the lower-right corner of Solved Conjectures, showing 15, 10 and 4; tapping or dragging deals through the ninety-turn cycle, marking equal hand sizes at turn six before squaring back to the opening order. Beside the loose-change tray on the blotter, seven equal brass coins rest in a tight six-around-one packing; nudging one pushes its neighbors aside before the ring settles back into six unit triangles around the center. Both arrive after the opening frame and stay tucked away in performance mode.

A smooth basalt rattleback with a skewed brass alignment line rests quietly on the front-left margin of the leather blotter, ahead of the project folder and clear of the cassette. Flicking it counter-clockwise sends it gliding smoothly to rest, while flicking it clockwise excites a pitching rock that stalls the spin and reverses it into counter-clockwise rotation; tapping it rocks the stone lengthwise into a gentle turn. It arrives after the first frame through `site/desk-charms.js`, reuses the desk’s existing solid finish and contact-shadow materials, and is omitted in performance mode and software rendering; reduced motion turns it flat in place without spinning.

A small beveled glass track slide rests on the green leather blotter beside Cinna’s notebook, with a sandblasted frosted end marked only `H±±`, `SEARCH` and `IMSA–CMS`, the public page’s own words. By daylight it reads as dark crown glass with faint etched hairlines; switching on the desk lamp and angling the shade across the blotter illuminates curved particle tracks radiating from a vertex inside the cover slip. Tilting the glass under a pointer, drag or tap tips one edge cleanly off the blotter and slides a specular glint along the curves before the plate settles back flat. Performance mode and software rendering omit the slide.

The Starship stack at the back-right edge of the desk carries a vented ten-strut hot-staging ring, six Raptor bells beneath its skirt, hinged aero flaps and canting Super Heavy grid fins. Picking it up and tapping the ship or ring—or pressing Enter—lights the vented ring amber-gold, lifts the upper stage on a clean methalox plume, cants the booster’s grid fins, folds all four flaps leeward into belly-flop posture and settles the stack back to rest. Dragging the upper stage scrubs through the separation band by hand, while reduced motion toggles directly between the stacked pose and a quiet separated belly-flop.

The six corkboard prints hang from their single brass pushpins with real paper weight. Brushing past a print sets it swaying a few degrees around its tack before cork friction brings it to rest, carrying a print by its pin lets the sheet trail behind and swing back when released, and shutting the drawer firmly sends a brief, slightly staggered shiver across the row. Returning a picked-up print sets it settling onto its pin, and once or twice during a quiet visit one untouched print creeps under gravity and settles a couple of degrees askew until straightened. Performance mode, software rendering and reduced motion keep the prints still at their resting angles.

Inside the desk drawer, a smaller plum-and-pearl glass marble now shares the wooden corner corral with the teal-and-gold one, separated from the night-mail postcard by a thin divider rail; opening or slamming the drawer, or tapping and flicking either marble directly, sends the pair clacking off each other and the wood with unequal-mass bounces while their swirls turn cleanly as they roll to rest. On the blotter, once the scratch paper has been folded into a dart, a flick lifts and launches it on a short aerodynamic glide across the desk—dipping into airspeed, flaring briefly, and skidding flat onto open blotter or bare oak clear of every surrounding prop so it can be picked up and thrown again.

A folded paper shim tucked under the front-left desk leg carries `2 + 2 ≈ 5` on its upper fold and a load-bearing warning underneath. Pulling it out—either from the inspection view or by dragging it onto the rug—lets the desk settle slightly onto the bare foot with a damped lurch, rolling both pencils against the notebook, sending the drawer’s marbles to the low side of their corral, ticking the plane’s propeller, and nodding the lamp shade before resting crooked at zero frames per second. Sliding the paper back under the leg levels the desk again, while reduced motion, software rendering, and performance mode snap straight between the two resting states.

Wait quietly beneath the lit enamel lamp and a sculpted noctuid moth spirals in through the warm air, settles on the flared green rim, takes a small step along the lip, and folds its patterned forewings into a resting triangle. It arrives sooner in the warm months, shifts toward a faint dusty-violet sheen when the drawer's red switch turns the room's posters frivolous, and now and then lifts its wings to bare the paler hindwings beneath. A brisk pointer sweep or camera turn startles it onto the shadowed hutch shelf edge, while reduced motion leaves it still on its perch and performance mode omits it.

While the desk has focus, it quietly answers seven typed words and numbers from Cinna’s work and room without leaving any hint on screen. `1337` brings its factorization up on the oscilloscope phosphor, `2022` flickers the task lamp in the team’s digits, `607` slides an off-catalogue card out of the project folder, `99` sets Conway’s pinned print swinging on its tack, `nocturnal` brings the moth to the lamp, `alnst` opens the drawer for the wall switch, and `doppler` ticks the airplane’s propeller over. Each gesture returns to rest on its own, skips continuous motion when reduced motion is preferred, and stays absent in performance mode and software rendering.

The DOPPLERGEIST model sits on a sprung brass ball joint, not a rigid post. Flicking its propeller, or pressing `P` while the plane has keyboard focus, dips the opposite wing in counter-torque and rocks the airframe as the blades coast down. A lifted or turned airframe drops back onto the post with a short bounce. The hover spin, the lift, the drag and the flight marker are as they were.

The clothbound companion volumes beside *Solved conjectures* and *Research notes* rest on their own bottom edges. Hovering a featured volume loosens `War` a few degrees; pulling the volume out lets the row slump in a damped domino, with the three War cards lying flat on the oak, and every book stands up again when the volume returns. Tapping or dragging a companion book sends a short ripple down the shelf.

Now and then during a still spell, a bead of water gathers at the lowest leaf tip of the left hutch ivy, stretches under its own weight, lets the frond spring up as it breaks free, and lands on the desktop in a brief ring. The circular postmark beside the `Letters` stamp carries the visitor's local month and day, with no place name, and the drawer postcard adds the date and the desk calendar's almanac note, or a full moon.

With the desk lamp left burning, its brass shade collar ticks once about half a minute after warm-up, and at long intervals a brief voltage sag dims and reddens the tungsten lamps for under a second before they steady.

### The window and the room

Looking up through the rear window now shows the visitor’s local sky rather than a fixed afternoon backdrop. Sky colour, solar altitude and the sun patch across the blotter follow the local clock, while at night the valley shifts into moonlit indigo with a seasonal constellation and the moon in its actual synodic phase and hour position, computed locally with no network requests or background timers. The room itself keeps its daylight lighting until the desk lamp is switched on, and toggling the lamp during the day still turns the window to tonight’s sky.

During the northern-winter months of December through February, feathered frost gathers in the corners of the rear windowpanes and the conifers outside carry snow on their upper boughs. Dragging or brushing across the frosted glass wipes clear streaks that hold for a moment before crystallizing back in, and raising the lower sash clears the panes as it opens. Outside winter, and in performance mode or software rendering, the module is never fetched and the window stays clear; reduced motion keeps the frost and snow still and clears the panes without travel when the sash opens.

On clear nights when the visitor looks up at the window, a single steady point of sunlit spacecraft occasionally crosses the upper starfield along an inclined arc, slipping behind the center mullion before cooling slightly and fading out mid-pane as it enters Earth’s shadow. During real daylight with the desk lamp off, a passing cumulus cloud now and then softens and cools the window’s sun patch across the blotter and hutch for a dozen seconds before warming back over the slow daylight drift. Both events arrive lazily after the opening frame, run at most once every few minutes without overlapping or playing behind open sheets, and stay absent in performance mode, software rendering and reduced motion.

A small faceted glass prism hangs on a fine thread from a brass hook in the upper window pane, out of frame until the view tilts upward. During daylight hours, with the drapes open and the desk lamp off, it throws a narrow, soft-edged sliver of dispersed light across the blotter from violet on the window side to red toward the front, drifting across the desk with the real solar hour. Brushing, tapping, or dragging the prism—or sliding the window sash—sets it turning and swinging on its thread so the sliver sweeps across the surface and settles back to rest. Performance mode and software rendering omit the prism and its caustic altogether.

The light switch beside the study door controls the ceiling’s opal fixture, the four crown coves and the room’s overhead fill, snapping its rocker and dimming the room softly without disturbing daylight through the window or the desk lamp’s own night switch. Turning the overheads off after lighting the desk lamp leaves only the lamps, the oscilloscope phosphor and the night sky bright. Flicking the switch three times in quick succession shifts the four ceiling coves from their pastel washes to pale gold, cyan, jade and warm ember until a second triple-flick returns them. Reduced motion, performance mode and software rendering snap the switch and lighting in a single frame.

On the low table in the reading corner, the maple rook on `d1` slides once by itself down the open d-file to `d7` with a small felt-bottomed stop, and much later returns, only while the table is in view. Tapping the rook moves it between the two squares without disturbing the board’s link to Conway’s 99-graph. Beside the board, the pencilled notepad carries the `(99, 14, 1, 2)` parameters and `≤ 120` 3 × 3 grid bound, mirrors whichever square or pair was last chosen in the Conway reader, and cycles through single-rook, adjacent and nonadjacent pairs when tapped. Both details stay out of performance mode and software rendering.

On the middle hutch shelf, the tiny clay cat acknowledges a lingering pointer or keyboard focus with one slow outward tail-flick before ignoring further passes for a while. Orbiting out into the study wakes the larger fixtures in kind: the robotics cart’s rover blinks its amber diode and gives its four wheels a brief servo ready-check, the reading lamp’s brass pull-chain swings like a pendulum without lighting the shade, the tall rubber plant rustles softly, and the closed toolbox, side-table book and bookcase archive tray crack slightly open. Reduced motion keeps only quiet resting cues, and performance mode leaves them still.

Sliding the window sash up lets a breath of valley air cross the study in order of distance: it bellies the drapes and turns the hanging prism, lifts the hutch ivy, ripples one by one across the six pinned prints, curls the free corner of the scratch sheet, and lifts the desk calendar's top leaf before everything settles. With the sash shut the room stays still, and in winter the air arrives less often and leaves the frost alone.

Every few quiet minutes an unseen light aircraft passes above the study without crossing the window. For about nine seconds the oscilloscope catches it, sweeping a bright tone down the straight-pass Doppler curve, and the model airplane's propeller turns a few degrees on its pin near closest approach; hovering or tuning the instrument takes the screen back at once. With desk sound on, a faint, room-muffled engine drone slides down the same curve and opens slightly when the sash is raised. Three brisk flicks of the model's propeller call a pass in at once.

On the robotics cart, the bench rover wears blue woven bumpers lettered `2022`, clear of its four wheels. At 20:22 local time, if the cart is in view, it runs one quiet pit check by itself: each wheel module in turn, the status light through amber, blue and green, then rest. Its bench test on a click or hover is unchanged.

Both shelf clocks, the slate-blue calibration clock on the science wall and the walnut hall clock by the door, carry a small brass chime dome and a striker hammer. When a clock is in view as the local hour turns, one timer set for the next hour wakes it to tap the dome once for each hour, with a faint shiver in the hands; it rings only when desk sound is on. Picking up a clock and tapping its dial strikes the current hour in hand, and a second tap stops it.

On the science wall, lingering near the instruments occasionally catches a stray cosmic-ray muon: the analog meter's needle snaps across its dial and decays back to zero, and the chip carrier's three green diodes blink a quick coincidence cascade before going dark.

The breeze, the flyover, the pit check, the hour strike, the dewdrop, the muon and the mains dip are idle events. Each starts only while its objects are in view and someone is looking at a resting desk, draws nothing between events, and is left out in performance mode, software rendering and reduced motion.

### Sound

The sound setting in the desk menu persists across visits. Before the switch is ever touched it shows off: desk foley stays silent and unrequested while held shelf instruments keep their existing lazy sound when played. Switching sound on loads a Web Audio module with no audio files and routes both held instruments and physical desk foley (lamp toggle, drawer slide and mahogany close, rolling marble, hexagonal pencils, poster switch, and model plane propeller and airframe) through one soft-limited bus that ducks whenever a flyover recording plays; switching it off afterwards silences everything, instruments included, and remembers that mute. Reduced motion and performance mode replace continuous sweeps with a single quiet end-state knock or flick.

### The pages around the desk

Switching the desk lamp on carries the study’s night sky into the browser tab: the cat on the favicon shifts to moonlit indigo with a warm lamp glow beside its ears and stars overhead, skipped in performance mode and software rendering. Leaving the tab while the lamp is still lit changes the hidden title to a quiet reminder and restores the original title on return. View Source opens with a brief specimen colophon, and the console prints a three-line plain-text note pointing to the drawer’s `deskMoths()` game. Highlighting text inside a project reader or notebook leaf uses a wash tinted to that sheet’s paper stock, while code, equations and bit readouts highlight in blueprint slate.

Printing the home page while the desk is at rest replaces the canvas and menu with a single-page archival inventory sheet. It opens with the title page set flush left over a numbered two-column index of the desk's objects and their addresses, followed by the six pinned prints from the corkboard and a short session block recording the lamp, wall posters, paperclipped prints and postcard stops at the moment of printing. If the visitor has drawn or stamped on the blotter, their sketch is copied into a ruled margin box beside the session notes, and the sheet clears itself again once printing finishes. Open rooms, project readers, research slips and the flat shelf keep their own print layouts untouched.

On the project shelf in Boring mode, each cover carries its `01/06`–`06/06` edition mark, softens its folded top-right corner under a pointer or keyboard focus, and turns over its real reverse-side slip when that corner is tapped or `R` is pressed, while paperclipped prints carry a mono `clipped` mark in List view. Below the legal policy on `/privacy/`, a local paper receipt lists every browser storage key the site actually writes—alongside cookies and the opt-in postcard lookup—and lets visitors sweep those notes in one click without touching anything else.

The page for a missing address names the path that was asked for and, when it resembles a project, a page or a desk object, offers the closest one. The crumbs in its drawer go missing one visit at a time. Nothing is requested or stored to do this.
