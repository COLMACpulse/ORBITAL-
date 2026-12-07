# MOTION STUDIO v0.1 — local review build
Original Batch Studio v0.3 and kernel retained unchanged. This is a separate local instrument, not a browser integration. Requires Python 3.9+ with tkinter (GUI), Node.js, FFmpeg and FFprobe on PATH. Python 3.11+ recommended (file_digest).

Extract ZIP, open terminal in orbital, run `python tools/motion/studio.py` (Windows: `py tools/motion/studio.py`). Choose video and exported formula JSON; generate first-frame PNG preview, then approve and choose a new MP4 output. CLI: `python tools/motion/studio.py input.mp4 batch/example-formula.json output.mp4`. Add `--preview` and use a PNG output for preview. No network required after prerequisites installed.

AS KEPT exact v10 only. No temporal smoothing, MATCHED, Text Guard, pause/resume or browser video processing. Constant frame timing, even dimensions up to 4K, zero start timestamps, no rotation metadata; audio must be MP4-compatible for stream copy. H.264 CRF17 output is lossy. Input never overwritten. Streaming frame pipeline avoids holding all decoded frames in RAM; timestamp inventory scales with frame count. GUI not field tested. No long-duration or 4K certification.

Tests: original equivalence 180/180, v9/v10 replay 20/20 each; 9-frame excerpt of ClintTest processed with audio, decoded output validated, frame count/rate/dimensions verified, compressed audio stream hash equal; first-frame preview generated. Browser Batch Studio certification attempted but file navigation blocked by administrator. No claim of browser certification. Full original motion proof remains separate.
