# ORBITAL batch

One kept formula over a whole ZIP of images. Your ZIP is never changed; you get a new ZIP back with the same files, the same names and the same folders. Anything that isn't a photo (SVG, text, CSV, a launcher banner) comes back byte for byte.

There are two ways to run it. Both use the same frozen engine, the same MATCHED fit and the same Text Guard as the app.

## In the app: BATCH tab

1. CHOOSE ZIP. Untick any image you want left alone.
2. Pick a kept formula, or IMPORT one.
3. TRANSFER: AS KEPT replays the formula exactly. MATCHED tunes it to each image so the look lands the same; it needs a look fingerprint (REPRODUCE the formula once on its original image, then KEEP).
4. TEXT GUARD: OFF, CRISP or ORIGINAL, same as the TEXT tab.
5. PROOF 6 finishes six images spread through the set. Original left, finished right.
6. APPROVE AND FINISH ALL. PAUSE stops after the current image; APPROVE again carries on without redoing finished images.
7. DOWNLOAD ZIP and RECEIPT.

Browser limits: PNG and JPEG only (WebP and everything else is preserved), 100 MB ZIP, 200 MB unpacked, 2,000 files, 16 MP per image. JPEG is saved at quality 95. Browsers apply EXIF rotation and drop photo metadata. Resume works while the page stays open.

## Command line

Needs Python 3 with Pillow, and Node.js. From the orbital folder:

```
python3 batch/batch.py INPUT.zip FORMULA.json OUTPUT.zip --proof
python3 batch/batch.py INPUT.zip FORMULA.json OUTPUT.zip
```

Options: `--mode matched`, `--guard crisp` or `--guard original`, `--exclude PATH` (repeatable), `--workers N` (default 4).

`--proof` finishes the same six images the app's PROOF 6 picks. Look at `OUTPUT.zip.jpg` (original left, finished right), then run again without `--proof`.

Adds over the browser: WebP, archives up to 2 GB, and resume across runs. Finished images are checkpointed in `OUTPUT.zip.cache`; run the same command again and only unfinished images are rendered. Delete the cache when you are done. Don't run two jobs into the same output at once.

Exit code 0 when every image finished, 1 if any failed (failed images are kept as originals and listed in the receipt), 2 if the formula can't be used.

## What you get

- `OUTPUT.zip`: every file, finished or untouched.
- `OUTPUT.zip.json`: the receipt. Engine, formula, mode, guard, and for each file: status, SHA-256 before and after, the exact recipe used and any text boxes found. Anyone with the same engine can replay any image from it.
- `OUTPUT.zip.jpg` (command line): contact sheet of the first six.

## Same answer everywhere

Formulas from engine v10 and older v9 formulas both replay exactly. A formula from a different engine is refused.

The command line reads images the way the browser does: EXIF rotation applied, colour profiles converted to sRGB, nothing hidden under fully transparent pixels. On plain sRGB images the app, the BATCH tab and the command line pick the same MATCHED recipe and the same text boxes; PNG output is pixel identical. Two known differences:

- JPEG: browser and Pillow decode and encode JPEG slightly differently, so finished JPEGs differ by about one level on average. Recipes still match.
- Images with a colour profile (Display P3 from phones, for example): browser and LittleCMS convert colour a hair apart. AS KEPT looks the same; MATCHED can land one step over. Each tool still gives the same answer every time.

## Trust

Use archives you trust. Both tools refuse absolute paths, `..` paths, duplicate names and encrypted entries, and check the size before unpacking.
