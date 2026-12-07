# ORBITAL

**Discover the unexpected. Keep the formula. Develop your signature.**

Have an AI image? Make it look less AI. Make it yours. Replicate the process.

![ORBITAL desktop](docs/screenshot-desktop.png)

ORBITAL is a finish breeder for AI-generated images. Load an image, SPIN six finishes, pick the one you like, lock the traits worth keeping and RESAND to breed the next six. When a look is right, KEEP it as a named recipe and put it on any other image later. Same recipe, same source, same pixels, every time.

It changes the look of an image. It does not hide that an image was made with AI.

Single offline HTML file. No install, no network, nothing leaves the device.

## Status

Private. v0.27 RC3: shared formula rulebook with look ID, Motion Studio hardened, batch (BATCH tab and command line), instrument deck layout, tuner dials, live camera, look match on transfer, text guard, studio layout, v0.19 engine. Not field tested on a real phone yet. Artistic certification is open.

## Run it

- Double-click `index.html`, or
- Serve the repo with GitHub Pages (root, `index.html`).

## How it works

1. **SPIN** renders six finishes, one per direction: Pigment, Silver, Warmth, Atmosphere, Engraving, Matte.
   **Direction lock:** tap a direction in the left rail and SPIN and RESAND stay in it until you tap it again. The lock is remembered between visits.
2. A **gate** checks each candidate for visible change, clipping, edge damage, speckle and lost contrast. Failing slots draw new candidates.
3. **Select** a finish. Its direction and treatments show under the image with lock toggles.
4. **RESAND** breeds six children from it: two in the same direction, four in neighbouring ones. Locked treatments always carry over.
5. **KEEP** saves the full recipe (seed, direction, controls, ordered treatments, coefficients, phases, seeds, locks) with a thumbnail and lineage.
6. **REPRODUCE** re-renders a kept recipe on the same source and checks the preview SHA-256. **TRANSFER** puts it on a different image. Both are in each tile's menu and in Settings.

7. **TEXT GUARD** keeps lettering readable. CRISP keeps the text sharp and lets it take the finish colour; ORIGINAL keeps the source pixels. Text is found automatically; EDIT BOXES fixes what it misses. The guard is saved with the formula.

![Text guard](docs/screenshot-guard-desktop.png)

8. **LOOK MATCH.** KEEP records what the look does (its fingerprint). TRANSFER offers AS KEPT, MATCHED and four strength steps, each with a match %. MATCHED is steered toward the fingerprint by adjusting strength only.

![Look match](docs/screenshot-match-desktop.png)

11. **THE DECK.** Controls live in four tabs beside (desktop) or below (phone) the image: TUNE, LOOK, TEXT, KEEP. Hold the image to see the original; swipe it to change finish.
10. **TUNE.** Select a finish, then press, hold and drag a dial. The finish changes live; let go to keep the tuned version. Same seed and treatments.
9. **LIVE CAMERA.** From a formula's tile menu. Live view runs the formula at preview size; the shutter renders the full frame exactly. Needs https on phones.

Recipes are deterministic: `finished = engine(source, recipe)`. The text guard is applied after the engine and never changes the recipe.

## Repo layout

```
index.html            built app (deploy this)
engine.cjs            built kernel for Node tests
src/kernel.js         pixel engine (48 treatments, 6 directions, recipe v9 + v10)
src/guard.js          text guard: detection and compositing
src/print.js          look fingerprint, match score, adaptive transfer fit
src/signature.js      shared formula rulebook, look ID and record ID (docs/SIGNATURE.md)
src/app.js            interface, worker pool, gate, library, lineage
src/head.html         markup and styles
src/batch-ui.js       BATCH tab
src/zip.min.js        JSZip 3.10.1 (MIT), bundled for offline ZIP in and out
batch/                command line batch: batch.py, render.cjs, example formula, README
tools/build.py        rebuilds index.html and engine.cjs from src/
tools/signature.cjs   check a formula and print its IDs
tools/motion/         Motion Studio (studio.py window and command line, stream.cjs frame pipe), older render/settle/run.sh
test/equivalence.cjs  v8 vs v9 pixel identity, v9 and v10 replay, zero pressure
test/guard.cjs        text guard on synthetic images
test/print.cjs        fingerprint and fit on synthetic images
test/signature.cjs    rulebook and IDs across app, batch and motion
test/match.py         transfer with look match in the browser
test/live.py          live camera with a fake camera feed
test/tune.py          tuner dials and live tuning
test/layout.py        deck layout: fits the screen, tabs, hold and swipe
test/smoke.py         headless browser walk-through (Playwright + Chrome)
test/batchfix.py      builds batch test fixtures (ZIP and formulas)
test/batch.py         BATCH tab walk-through and parity with the command line
test/motion.py        Motion Studio certification run (builds its own clips)
test/motion_gui.py    drives the Motion Studio window under a virtual display
boneyard/             unchanged v0.17 to v0.21.1 and v0.25 builds, v8 kernel, founder's Batch Studio v0.1 to v0.3, Motion Studio v0.1, Signature Authority v0.1 and RC1/RC2 reports
docs/proof/           v0.18 vs v0.19 proof sheets on ten test images
docs/screenshot-*.png desktop and phone screenshots
CHANGELOG.md          versions and crew errors on record
```

## Build and test

```
python3 tools/build.py
node test/equivalence.cjs
node test/guard.cjs
node test/print.cjs
node test/signature.cjs
sh test/engines.sh
python3 test/smoke.py /abs/path/index.html /abs/path/photo.jpg [chrome] [/abs/path/text-image.jpg]
python3 test/batchfix.py /tmp/bt photo1.jpg photo2.jpg photo3.jpg
python3 test/batch.py /abs/path/index.html /tmp/bt [chrome]
python3 test/motion.py
```

Edit `src/`, never `index.html` directly. The build embeds the kernel twice (main thread and worker) from one source and stamps the engine ID (SHA-256 of `src/kernel.js`).

## Recipe versions

| Version | Status | Notes |
|---|---|---|
| v10 | current | Speckle treatments capped, analog weighting, contrast floor |
| v9 | supported | v0.18 recipes. Pixel-identical to v8 math. Reproduces exactly. |
| v1 to v8 | boneyard | Open in `boneyard/orbital-v0.17.html` |

## Batch

One kept formula over a whole ZIP. In the app: the BATCH tab. For WebP, big archives or resume across runs: `python3 batch/batch.py INPUT.zip FORMULA.json OUTPUT.zip --proof`. Both give a receipt with the exact recipe per image. See `batch/README.md`.

## Motion Studio

A kept formula on a video clip, on your computer: `python3 tools/motion/studio.py` opens the window (Windows: `tools/motion/MOTION_STUDIO_WINDOWS.bat`). Exact engine on every frame, shimmer settled, audio copied untouched, receipt with frame hashes. Refuses rotated, variable rate and HDR phone clips with a plain message. See `docs/MOTION-STUDIO.md`. The older `tools/motion/run.sh` still works.

## Formula IDs

Every formula has a look ID (engine + recipe: the look, survives renaming) and a record ID (the whole file). One rulebook in `src/signature.js` decides what every instrument accepts. See `docs/SIGNATURE.md`.

## Field test

`docs/FIELD-TEST.md` is the checklist; record results in `docs/field-results.csv`.

## Cross-engine

The engine produces byte-identical output in V8, JavaScriptCore and SpiderMonkey (`sh test/engines.sh`). On any device, Settings, CHECK THIS DEVICE confirms it in about 2 seconds.

## Not verified

Text detection on stylized lettering. Real iPhone Safari, physical camera, HEIC, native share sheet, memory at 24 MP on a phone.

## Copyright

Copyright Range Art and Design LLC. All rights reserved. Private repository.
