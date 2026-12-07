# ORBITAL Motion Studio

A kept formula on a video clip. The unchanged engine renders every frame, settle calms shimmer in still areas, and the sound is copied untouched. Runs on your computer, offline.

Built from the founder's Motion Studio v0.1 (exact AS KEPT, refuse what it can't do safely), hardened in v0.26.1.

## Needs

Python 3.9 or newer (with tkinter for the window), Node.js, FFmpeg and FFprobe 4.4 or newer, all on PATH. Nothing else, no network.

## Run it

Window: `python3 tools/motion/studio.py` (Windows: double-click `tools/motion/MOTION_STUDIO_WINDOWS.bat`).

1. Choose a video and a formula you exported from KEEP.
2. PREVIEW saves the middle frame as a PNG and shows it.
3. Happy? APPROVE AND RENDER, choose a new .mp4 name.
4. CANCEL stops at any time; nothing is saved.

Command line:

```
python3 tools/motion/studio.py IN.mp4 FORMULA.json PREVIEW.png --preview
python3 tools/motion/studio.py IN.mp4 FORMULA.json OUT.mp4
```

Options: `--raw` skips settle, `--workers N` sets the CPU cores (default: all). Exit codes: 0 done, 1 failed, 2 refused (with the reason), 130 cancelled.

## What it does

- AS KEPT: the formula exactly, on every frame. No MATCHED, no Text Guard.
- Settle on by default (1.5 / 4 / 0.12). On the ClintTest clip still-area shimmer drops from about 4.9 to 1.9 levels per frame; moving areas are untouched. `--raw` gives the pure engine frames.
- All CPU cores. Frames stream through, so memory stays flat however long the clip. Time left is shown after the first few frames.
- Colour: reads the clip's own colour tag (untagged HD as BT.709, smaller as BT.601, which is what players assume). Writes BT.709 and tags the file, so players show the right colours.
- Output: H.264 CRF 17, yuv420p, fast start for the web. Audio stream copied bit for bit.
- Never overwrites. Renders into a hidden temp folder next to the output and moves the file in only after it checks frame count, size, rate and audio.

## Refuses, with a plain message

Rotated phone clips, variable frame rate, HDR (HLG or PQ), odd width or height, above 4K, above 120 fps, clips or audio that don't start at zero, formulas with Text Guard on, formulas from another engine or older than recipe v10, existing output files.

Most phone footage hits one of these. Re-export it upright, constant frame rate, SDR (any editor or HandBrake does this), then run it.

## Receipt

Next to every video: `OUT.receipt.json`. It records source, formula, engine, settle setting, colour in and out, FFmpeg and Node versions, and two frame hashes:

- `engine_frames_sha256`: every frame straight from the engine.
- `output_frames_sha256`: every frame after settle, before encoding.

Those two repeat exactly on any machine with the same FFmpeg decode, with any number of cores. `output_sha256` is the encoded file and can differ between FFmpeg builds.

## Speed

About 0.3 s per 910 x 512 frame per core, so an 11 s clip takes about 1 min 40 s on 2 cores. Time grows with pixels: 1080p is about 4.5 times slower per frame, 4K about 18 times. A 1 minute 1080p clip on an 8 core machine: roughly 6 minutes. Settle runs on one core at about 0.04 s per 910 x 512 frame, so past about 8 cores it sets the pace.

## Tests

`python3 test/motion.py` builds its own clips and checks every claim above (28 checks). `xvfb-run python3 test/motion_gui.py CLIP FORMULA OUTDIR` drives the real window.

## Not certified yet

Real footage beyond ClintTest, long clips, 4K, Windows and Mac machines, the window on a real desktop. See docs/FIELD-TEST.md, section 3.
