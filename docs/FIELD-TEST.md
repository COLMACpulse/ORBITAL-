# ORBITAL field test (v0.27 RC3)

Four passes: your PC, your iPhone, Motion Studio on your computer, then other people. Write down what happens, not what you think should happen.

Record every check in `docs/field-results.csv` (device, browser, result PASS or FAIL, and evidence: a screenshot, file name or note). Do not call a build certified until every row says PASS or has a written reason.

Already covered by the automated suite on this build, so you can skip proving them by hand: the full browser walk-through on desktop and phone sizes (spin, keep, tune, layout, look match, live camera with a test feed, BATCH including pause and MATCHED with Text Guard, Motion Studio window). What only you can test: a real phone, a real camera, real clips, and moving a formula between devices.

## 0. PC browser (Chrome or Edge, then Safari or Firefox if you have them)

1. Load one of your own images. SPIN, pick, KEEP with a name. Do the PNG and the formula file download?
2. Settings, Import formula: load the file you just saved. KEEP tab: hover the formula's detail line. Write down the look ID (first 12 characters show).
3. REPRODUCE it on the same image. Same finish?
4. Live camera with your webcam: allow, run, shoot, stop. Does the camera light go off when you stop?
5. Live camera again, but click Block when the browser asks. Plain message, no freeze?
6. BATCH: a ZIP of 10 or more of your images, PROOF 6, APPROVE, PAUSE halfway, APPROVE again, DOWNLOAD ZIP and RECEIPT. Counts right? Untouched files still open?

## 1. iPhone

**Getting it open.** A single HTML file opened from the Files app usually will not run its code on iPhone. Put `index.html` at a web address and open that in Safari. Options:
- GitHub Pages. Needs a public repo, or a paid GitHub plan for a private one.
- A drag-and-drop static host. The address is unlisted, not secret.

Then tap Share, Add to Home Screen. Opening from the Home Screen icon makes Safari far less likely to clear your saved formulas.

**Checklist**
1. Settings (gear), CHECK THIS DEVICE. Write down both lines and the three codes.
   - Engine exact match: formulas reproduce here pixel for pixel.
   - Decoding differs: use TRANSFER for formulas made on desktop. Same look, the hash will not match.
2. Tap the FINISH panel. Import a photo from your library (HEIC is fine to try).
3. SPIN. Note the time shown in the status line.
4. Pick one, KEEP it with a name. Does the formula file download?
5. Import a big photo (the largest you have, 12 MP or more). SPIN and export a PNG. Crash, freeze or fine?
6. TRANSFER your kept formula onto a different photo. Six cards with match %?
7. Close Safari fully. Reopen from the Home Screen icon. Is your formula still in the Creative Signature panel?
8. Camera button: take a photo and SPIN it.
9. Export, then the share button: does the iPhone share sheet open?
10. Formula tile menu, Live camera. Note the fps in the top bar for FAST and SHARP. Does it feel live? FLIP to the front camera. Shoot: does the LIVE card match what you saw?
11. Live camera for a minute: does the phone get hot or the frame rate drop?
12. Pick a finish and turn the Pressure dial. Can you see the image the whole time? Hold the image: does the original show? Swipe it: does the next finish come up?
13. Do the five tabs (TUNE, LOOK, TEXT, KEEP, BATCH) make sense without explanation?
14. BATCH: zip 10 or more photos, PROOF 6, APPROVE AND FINISH ALL, DOWNLOAD ZIP. Does it finish? Does the ZIP open in Files?
15. Live camera: tap Don't Allow when asked. Plain message, no freeze? Allow next time, shoot, stop: does the green camera dot go away?
16. Signature, phone to PC: KEEP a formula on the phone, send the file to the PC (AirDrop, email, Files). Import it on the PC. Same look ID on both? REPRODUCE on the same image: same finish?
17. Signature, PC to phone: the same in reverse.

## 2. Other people (3 to 5)

Hand them the phone or laptop with an AI image loaded. Say only: "Try this." Do not explain. Watch.

| Question | Person 1 | 2 | 3 |
|---|---|---|---|
| Got to SPIN, pick, KEEP without help? How long? | | | |
| Used RESAND, or only SPIN? | | | |
| Locked a trait? | | | |
| Kept a formula and named it? | | | |
| Next day: came back and TRANSFERRED a look to a new image, unprompted? | | | |
| What did they say, in their words? | | | |

The last two rows matter most. Coming back to reuse a look is the "own the recipe" moment. If nobody does it, ORBITAL is a fun toy. If people do, it is a product.

## 3. Motion Studio (your computer, Windows or Mac)

Certification is passed when every box is ticked on a real machine. Use clips you would actually put on a site or in an app.

Before you start: Python 3.9 or newer, Node.js, FFmpeg 4.4 or newer. Windows: double-click tools/motion/MOTION_STUDIO_WINDOWS.bat. Mac: `python3 tools/motion/studio.py`.

| Check | Clip 1 | 2 | 3 |
|---|---|---|---|
| Window opens. Choose video and formula, PREVIEW shows the middle frame. | | | |
| APPROVE AND RENDER finishes. Time taken, clip length and size: | | | |
| The time-left estimate was roughly right (within a third)? | | | |
| Plays in QuickTime or the Windows player, and in Chrome. Colours match the original's colours? | | | |
| Sound plays and stays in sync to the end? | | | |
| Still areas (walls, sky, background) look calm, no crawling texture? | | | |
| Moving things: no ghost trails or smears behind them? | | | |
| CANCEL halfway: stops within a few seconds, nothing left behind in the folder? | | | |
| A phone clip (rotated, variable rate or HDR) is refused with a plain message, not a crash? | | | |
| The .receipt.json sits next to the video? | | | |

Pick clips that cover: one short loop (under 10 s), one 30 to 60 s clip, one 1080p. Optional: one 4K, to see the time.
