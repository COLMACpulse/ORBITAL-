# Complete Instrument Certification — RC1
Release candidate, not complete certification. Original application and kernel unchanged.

Executed: integrity manifest (5/5); mathematical equivalence 180/180; v9 and v10 replay 20/20 each; guard 9/9; look match 10/10; signature 12/12. Batch CLI proof on original TAPBOARD archive and motion CLI regression on previously processed nine-frame test clip succeeded. See logs and receipts. The motion input is not the original ClintTest; this is a pipeline regression, not a new artistic validation. Browser HTML parsed via set_content without page errors; actual file navigation was blocked by administrator. No browser workflow or physical camera/device certification is claimed.

Field checklist (PC first, then iPhone):
1. STILL: load original image, spin, select, keep, export PNG and formula; reimport formula and reproduce preview; verify displayed hash match.
2. CAMERA: grant camera permission, start live preview, apply signature, capture, stop camera; verify camera indicator clears. Test permission denial.
3. BATCH: load TAPBOARD archive, import formula, proof, approve, pause, resume, export ZIP and receipt. Verify counts, paths, untouched hashes and dimensions. Repeat with fingerprint-bearing MATCHED formula and guard enabled.
4. MOTION: launch Windows batch file with Python, Node and FFmpeg installed; choose original ClintTest and v10 formula; preview, approve, export; check playback, audio, frame count and receipt. Test unsupported VFR rejection.
5. SIGNATURE: export on phone, import on PC; compare identity and reproduce same reference preview. Repeat reverse direction.
6. Record device, browser, result, error and evidence. Do not deploy until required tests pass.

Outstanding: full browser collection, physical camera, cross-device transfer, original artwork reproduction, full original video regression, forced interruption, MATCHED and guard batch field tests. No new features or engine changes.
