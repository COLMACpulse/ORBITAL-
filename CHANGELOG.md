# Changelog

v0.27 RC3 (one rulebook, look ID, field candidate)
+ Founder's Signature Authority v0.1 merged onto the v0.26.1 line. src/signature.js is the one rulebook for formulas: the app, the BATCH tab, the batch command line, its renderer, Motion Studio and its frame pipe all accept or refuse with it, in the same plain sentence.
+ Two IDs per formula. Look ID (engine + recipe) follows the look through renames, history and fingerprints. Record ID (the whole file) is the founder's v0.1 ID, unchanged (bmacBLUEbuzz a694efd1...). KEEP tab shows the look ID; batch and motion receipts carry both.
+ tools/signature.cjs checks any formula and prints both IDs. Folded into engine.cjs instead of a second 34 KB engine copy.
+ The app's own copy of the formula rules is gone; it uses the rulebook.
+ One seal: SHA256SUMS covers 18 files and passes. The founder's second seal file is not carried over.
+ One field checklist: docs/FIELD-TEST.md now covers PC browser, iPhone, Motion Studio and other people, with the founder's camera denial and signature transfer checks. docs/field-results.csv is the record sheet, 30 rows, all PENDING.
+ Founder's RC1 and RC2 reports kept in the boneyard. Their 251 automated checks all still pass here, plus the browser suite his machine could not run.
+ Engine untouched. No new features.

CREW ERRORS ON RECORD
- Founder's three builds were made on the pre-v0.26 code. I had shipped v0.26 and v0.26.1 without making sure his next round started from them; two lines of code ran in parallel for three builds. From here: one repo zip is the base for any outside work.
- My first boneyard copy step collided on a file name and half ran. Caught on listing, redone.

v0.26.1 (Motion Studio hardened)
+ Motion Studio folded in from the founder's v0.1: window and command line, exact AS KEPT, refuses what it can't do safely. Rules kept: recipe v10 only, no Text Guard, no MATCHED.
+ Settle on by default (1.5 / 4 / 0.12), RAW checkbox and --raw to skip. ClintTest still-area shimmer 4.9 to 1.9 levels.
+ All CPU cores, memory still flat. ClintTest full clip: 183 s on one core before, 103 s with settle on two now. Time left shown while rendering.
+ Output colour written as BT.709 and tagged, so 1080p and up plays with the right colours. Untagged input read the way players read it.
+ Refuses HDR (iPhone HLG) and says why. Every refusal is one plain sentence and exit code 2, no traceback.
+ Preview is the middle frame, not the first (often black).
+ Receipt: frame hashes before encoding (engine and settled), settle setting, colour in and out, FFmpeg and Node versions. Same hashes with 1 or 2 cores, and replayable with the older render and settle tools.
+ CANCEL button. Cancel or close mid-render stops everything, leaves no file, no temp folder, no processes.
+ Works on Python 3.9 and up (founder's build needed 3.11), FFmpeg 4.4 and up (founder's build needed 5.1).
+ Windows launcher moved to tools/motion/, docs to docs/MOTION-STUDIO.md, certification checklist in docs/FIELD-TEST.md section 3.
+ test/motion.py (28 checks, builds its own clips) and test/motion_gui.py (drives the real window).

CREW ERRORS ON RECORD
- My v0.23 motion renderer (tools/motion/render.cjs) reused one pixel buffer for every frame. The engine caches its material field per buffer, so each worker kept its first frame's field: some frames were off by up to 41 levels in places. Overall shimmer numbers held (4.86 vs 4.87), but those renders were not the exact engine on every frame. Fixed; render.cjs now matches the new pipe byte for byte. The app and batch were never affected (fresh buffer every call). Earlier motion outputs made with run.sh should be re-rendered before anyone relies on them.
- First motion test fixture for "odd size" came out even (the test pattern rounded it), so the refusal went untested on the first pass. Caught by the test failing, fixture fixed.
- First window test hung on a bad close call in the test itself, not the app.

v0.26 (batch)
+ BATCH tab: one kept formula over a whole ZIP, in the browser. Proof six, approve, finish all, pause and carry on, download the ZIP and a receipt. Your ZIP is never changed. Built from the founder's Batch Studio v0.1 to v0.3.
+ Command line batch (batch/batch.py) for WebP, big archives and resume across runs. Checkpoints, parallel workers, receipt, contact sheet.
+ One MATCHED method everywhere: the app, the BATCH tab and the command line all fit on the same pure JS proxy (matchProxy, 256 px), so one image gets one recipe on every device. In the app, MATCHED now fits from the full source instead of a canvas resize of the preview.
+ Text Guard in the command line now detects at 1024 like the app. Before, it looked at full resolution and could find different boxes.
+ Command line reads images like the browser: EXIF rotation applied, colour profiles converted to sRGB, hidden pixels under full transparency cleared. Plain sRGB PNGs now come out pixel identical in both tools.
+ Command line accepts v9 formulas, refuses formulas from another engine with a plain message, refuses MATCHED without a fingerprint before starting, refuses encrypted entries, and both tools pick the same six proof images.
+ Receipts from both tools record the exact recipe and text boxes per image.
+ BATCH tab styled like the rest of the deck, with icons. It refreshes the formula list when opened and says so plainly if a later build breaks a piece it depends on.
+ Finished images are held as Blobs and go straight into the output ZIP, one copy instead of two.
+ JSZip 3.10.1 bundled offline (MIT, docs/JSZIP-LICENSE.md). index.html grows from 165 KB to about 279 KB.
+ Engine untouched. ENGINE_ID unchanged.

CREW ERRORS ON RECORD
- Founder's v0.3 browser batch was never run in a browser. My review flagged it; the new browser test found three real differences between it and the command line (colour profiles, EXIF rotation, transparent pixels), all fixed or documented.
- My first pause test passed nothing: the proof had already finished every unique image, so the run completed before PAUSE was pressed. Fixture grown so pause lands mid-run.
- Ran one browser test against a stale build after editing the batch code. Rebuilt; build now runs before every test pass.

KNOWN
- Images with a colour profile: Chrome and LittleCMS convert colour within one level on about 5% of pixels, which can move a MATCHED fit one step. Documented in batch/README.md.
- The Tapboard run on the founder's Batch Studio v0.2 was an experiment, not final art.

v0.25 (instrument deck)
+ New layout built around the image. Desktop: image, finish strip and a control deck side by side, everything on one 1440 x 900 screen with no scrolling. Phone: image, strip, the full Tune deck and the bottom bar fit on one screen (390 x 844); on a small phone (375 x 667) the image shrinks to fit.
+ Control deck with four tabs, remembered between visits: TUNE (dials, Mode, Protect), LOOK (six directions, trait locks), TEXT (text guard), KEEP (name, KEEP, formula library).
+ The image stays in view while you turn a dial. On phone it is pinned at the top and sized from the screen height.
+ Pressure is the master dial (biggest). On phone the dials sit in one row with values; sliders show on desktop.
+ Hold the image to see the original. Swipe it left or right to move between finishes.
+ Phone: compare and export become icon buttons; the status line sits just above the bottom bar; the footer note moved to Settings, About.
+ The left rail and right signature column are gone; their contents live in the deck.
+ Engine untouched. All IDs kept, so formulas, tuning, live camera and every test flow work as before.

CREW ERRORS ON RECORD
- First phone build overflowed sideways: the six-card strip forced the pinned block wider than the screen. Caught by the overflow check, fixed by letting the strip scroll inside its row.
- On a small phone the deck slid under the pinned image when scrolled. My first layout check compared the dials against the image instead of the whole pinned block and passed it. Caught in a screenshot; the check and the sizing were both fixed.
- Status line and footer added page below the deck, which pushed the deck under the image on scroll. Moved on phone.

v0.24.1 (dials in ONE TOUCH)
+ ONE TOUCH keeps the dials: five in one row (Pressure, Grit, Orbit, Passes, RPM) with names and values, Protect underneath. Sliders stay hidden. Live tuning works the same.
+ Founder request: dials always visible, including the phone default.

v0.24 (tuner)
+ Every control now has a dial next to its slider. Press, hold and drag up or down to tune (Shift for fine steps). Mouse wheel and arrow keys work too.
+ Dials and sliders tune the SELECTED finish, live: the big image re-renders as you turn. Let go and the tuned version replaces that finish with a TUNED badge. Same seed, same treatments; only Pressure, Grit, Orbit, Passes, Protect and Mode move. Nothing random.
+ Selecting a finish sets the dials to that finish's values, so you start from what you see.
+ Tuned finishes are recorded in lineage. KEEP saves the tuned version; REPRODUCE matches it exactly.
+ RPM only shapes the next SPIN (how many treatments), so it is labelled NEXT SPIN and never changes the current finish.
+ Desktop controls now one per row in tuning order (Pressure, Grit, Orbit, Passes, Protect, RPM): sliders went from about 30 px to 280 px wide.
+ Phone: anything scrolled into view now stays clear of the bottom bar.
+ Founder request: "yes it's random, but the tuning shouldn't be."

CREW ERRORS ON RECORD
- First drag speed moved Pressure 35 points in 64 px. Too touchy for tuning; slowed to a full range in 240 px.
- On phone, scrolling a dial into view parked it under the fixed bottom bar. Caught by the tuner test, fixed with scroll padding.

v0.23.1 (icon pass)
+ Settings rebuilt as rows: icon, name, and a one-line example of what each option does (Take photo, Try demo, Import/Save recipe, Search quality, Export size, One touch, Reproduce, Transfer, Import formula, Export lineage, Check this device).
+ Icons on SHOW ORIGINAL, FINISH / PNG, the text guard buttons (Find text, Edit boxes, Clear, Apply) and every formula tile menu item.
+ Phone: direction buttons and the bottom bar (Import, Spin, Resand, Keep) now show their icons instead of hiding them.
+ Fixed: on phone the current-direction dot covered the label.
+ Founder request: a lot was hiding in Settings with no hint of what it did.

v0.23 (live camera)
+ Formula tile menu, Live camera: full-screen live view with the kept formula running on every frame the device can keep up with. Same engine, preview size.
+ FAST (320 px) and SHARP (480 px) preview. FLIP between rear and front camera (front is mirrored on screen only). Esc closes. Space or Enter shoots.
+ Shutter grabs the full camera frame and renders it exactly with the formula. Lands as a LIVE card: KEEP or export as usual. Logged in lineage.
+ Live view settles still areas so the finish does not crawl (same idea as the motion tools).
+ Built-in tab icon (no favicon request when hosted).
+ Measured with Chrome's fake camera playing ClintTest on a 2-core box: FAST 15 to 25 fps, SHARP 10 to 13 fps. Capture is the exact recipe.
+ Needs a secure address on phones (https). Engine untouched.

CREW ERRORS ON RECORD
- First build placed the live overlay inside the settings drawer, whose transform trapped it off-screen. Frames rendered, nobody could see them. Caught by the test's first screenshot.
- The LIVE tag reused the stage tag style and covered the formula name. Caught in screenshots.

motion tools (experimental, no app UI)
+ tools/motion/run.sh: kept formula onto a video clip with the unchanged engine, settle still-area shimmer, keep audio. Reproduces byte for byte.
+ Founder's motion proof v0.1 worked (ClintTest, bmacBLUEbuzz). Follow-up found a fine shimmer in still areas: the finish changed about 5 levels per frame where the source changed about 1.
+ Cause: Directional oil (colour bands 22 levels wide, strokes steered by local gradients) amplifies the source's own codec noise. No whole-frame coupling (patch test).
+ Fix, outside the engine: where the source is frozen, blend the finish gently across frames; anything moving takes the new frame. Motion judged on the source only.
+ Result on the encoded clip: still-area change 4.5 to 3.0 per frame, slow areas 7.2 to 6.7, moving unchanged, no ghosting on zoomed frames, file 16 percent smaller.

CREW ERRORS ON RECORD
- First try steadied the source instead of the output. Cut source noise in half and the shimmer by only 6 percent. Wrong layer.
- First settle setting (2.5 / 9) scored a 63 percent shimmer cut by the numbers and left visible ghosts on the slowly moving head. Caught by zooming frames, not by the metric. Shipped the tighter setting (1.5 / 4): smaller cut, no ghosts.
- First encode used -shortest and dropped 4 frames. Caught by frame count.

v0.22.2 (cross-engine proof + device check)
+ Ran the frozen engine in all three browser JavaScript engines on identical pixels: V8 (Chrome, Edge), JavaScriptCore (Safari and every iPhone browser), SpiderMonkey (Firefox). 160 renders (40 recipes x 4 images), text guard, text detection, look fingerprint and adaptive fit: byte-identical in all three.
+ Settings, CHECK THIS DEVICE: renders 12 fixed recipes on a built-in pattern and decodes a built-in JPEG and PNG, compares to desktop Chrome. Tells you in plain words whether formulas reproduce exactly on this device and whether REPRODUCE or TRANSFER is the right move for formulas made elsewhere. About 2 s.
+ test/engines.sh runs the same check in node, jsc and js115.
+ docs/FIELD-TEST.md: iPhone checklist and the stranger test.
+ Engine untouched.

Not yet proven: the same math on an iPhone's ARM chip, and Apple's JPEG decoder versus Chrome's. CHECK THIS DEVICE answers both on the phone itself.

v0.22.1 (one-click import)
+ Click the SOURCE panel to import an image, or drop an image file on it. Keyboard: Tab to it, press Enter.
+ Phone: tap the empty FINISH panel to import.
+ Once an image is loaded, clicking SOURCE loads a different one; the FINISH panel goes back to normal.
+ Founder request: no more scrolling down to IMPORT.

v0.22 (look match)
+ KEEP records the look's fingerprint: for each source brightness band, what brightness and colour come out, how much source colour is kept, how much texture is added.
+ TRANSFER now fills six cards: AS KEPT (exact replay), MATCHED (strength steered toward the fingerprint), SOFTER, SOFT, BOLD, BOLDER. Each shows its match % to the kept look. You pick.
+ MATCHED only moves overall pressure and each treatment's strength. It is a plain recipe: keep it, reproduce it, transfer it.
+ Old formulas: transfer works as before with five cards. REPRODUCE on the original image adds the fingerprint once, then MATCHED appears.
+ Fixed: portrait images overflowed their thumbnail cards.
+ Engine untouched (engine ID unchanged). Recipes and SHA-256 reproduction unaffected.

Measured on bmacBLUEbuzz across 16 images (fingerprint taken on one, transfer to the other 15):
- From the mower photo: as kept 77 average, matched 86. Worst case 53 to 68.
- From the pirate and the cowboy poster: gains of 4 to 5 points. In 5 of 45 cases MATCHED scored slightly below AS KEPT at full size.
- Same look across images scores median 83; different looks median 50. Useful as a meter, not proof.
- By eye, MATCHED often looks lighter than AS KEPT on colourful images. Which one reads as the look is the user's call, which is why both are offered.

CREW ERRORS ON RECORD
- First fingerprint measured per-image change and scored the same look at 36 out of 100 across images. Second measured brightness-to-colour mapping and still counted a source's leftover colour as a different grade (41). Third split kept colour from added grade (69). Caught by testing the metric before building on it.
- Card labels went through three broken layouts (wrapping, truncating, stretching) before the real cause was found: absolutely positioned children of a grid card stretch by default.

v0.21.1 (headline detection)
+ Text guard now finds headline-size type. Caught on the test set: COWBOY NERD, LABOURER, MERCY IRON, 15 MINUTES AT 50. All small labels found before are still found.
+ Fewer false boxes on drawings and photos (line drawing, mural, cowboy body gone).
+ Still missed: curved, brush, gradient and outlined display lettering (ICE CREAM, DEATH METAL DISCO, GOLDENARK, WHOOSH). Use EDIT BOXES.
+ Engine untouched. Detection only; recipes and formulas unaffected.

CREW ERRORS ON RECORD
- v0.21 measured letter shape by edge outline with a fixed fill cutoff, which rejected every letter over about 50 px. Shipped with the claim that it catches clean text; true only for caption-size text. Found when Brendan ran his own images.
- First fix let big drawn shapes through as text (cowboy body, truck window, mower). Second fix tightened height matching and lost MERCY IRON and WIND-UP. Third pass added baseline and letter-gap regularity, checked on all 16 images before shipping.

v0.21 (text guard)
+ TEXT GUARD: leave lettering alone while the image gets the finish. OFF (default, same as v0.20), CRISP (text keeps its source sharpness and takes the finish colour grade), ORIGINAL (text areas keep their source pixels).
+ Turning the guard on looks for text automatically. FIND TEXT reruns it. EDIT BOXES lets you draw, move, resize and delete boxes on the image. APPLY re-renders the six finishes.
+ Kept formulas store the guard. REPRODUCE restores it. TRANSFER finds text on the new image.
+ Engine untouched (engine ID unchanged). The guard runs after the engine, so recipes and their SHA-256 are unaffected.
+ Fixed: portrait images were cropped at the bottom of the desktop stage.
+ Fixed: EDIT BOXES on phone scrolls the image into view.

What text detection does and does not do: it finds clean printed text (titles, labels, captions). It misses stylized, curved or tiny lettering, and can flag fine repeating texture. That is what the editable boxes are for.

CREW ERRORS ON RECORD
- First detector (smearing) boxed half of every busy photo. Second pass missed small text. A flat-background check killed recall and was pulled. The shipped detector chains letter-sized shapes and needs several of them in a line.
- First CRISP blend added source detail on top of the finish and turned a red label cyan. Replaced with finish colour plus source brightness detail.
- Putting TEXT GUARD inside the mode column squeezed the sliders to almost nothing on desktop. Caught in screenshots, moved to its own row.
- The desktop stage had cropped portrait images since v0.20. Not caught then because every test image was landscape. Caught by the v0.21 smoke test on a portrait poster.
- With guard on, the first build also guarded the gate's test renders, which cost about 4 s per SPIN for nothing. Removed; guard SPIN now about 5 s.

v0.20 (studio layout)
+ New layout matching the studio mockup: wordmark and tagline header, left rail (Spin, Resand, Keep, Signature), source and finish side by side with arrows, six-thumbnail strip, sliders and mode segments, four-button action bar, Creative Signature panel with tile menus, settings drawer.
+ Direction lock: tap one of the six directions; SPIN and RESAND stay in it until untapped. Persists between visits.
+ ONE TOUCH on phone hides sliders but keeps the mode buttons.
+ Engine untouched (engine ID unchanged from v0.19). v9 and v10 formulas reproduce exactly.

CREW ERRORS ON RECORD
- First phone build overflowed sideways (grid column min width) and put the footer at the top. Caught in screenshots before shipping.
- ONE TOUCH initially hid the mode buttons on phone. Caught by the smoke test.

v0.19 (phase 2)
+ Recipe v10: speckle caps (44 .13, 35 .15, 40 .18, 47 .18, 37 .25, 30 .70, 33 .45, 32 .50), analog-weighted treatment pick, no forced media pick, media ceiling 0.6, strength boost 1.6 / 2.0.
+ Gate: speckle limit (.35 / .8 / 1.6) and contrast floor (.80 / .65 / .50) per mode; up to two extra candidate rounds per slot.
+ v9 formulas accepted under the v0.18 engine ID; v9 path unchanged and proven.
+ Cards show speckle and contrast kept.

CREW ERRORS ON RECORD
- First boost patch read the controls before they were defined. It only broke v10 (v9 short-circuited), so the v9 identity test passed while v10 crashed. Caught by the simulation, fixed before any render was shown.
- First proof pass exposed a fog failure (washed-out Warmth and Atmosphere) that my metrics did not catch. Added the contrast floor after seeing it, not before.

v0.18
+ Recipe v9, explicit direction gene, single kernel, worker fix (about 12x), phone bar, stage locks, new storage key, boneyard.
