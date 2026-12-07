"""ORBITAL Motion Studio: a kept formula on a video clip, exact engine, shimmer settled, audio untouched.

    python3 tools/motion/studio.py                       opens the window
    python3 tools/motion/studio.py IN.mp4 FORMULA.json OUT.mp4 [--raw] [--workers N]
    python3 tools/motion/studio.py IN.mp4 FORMULA.json PREVIEW.png --preview

Needs Python 3.9+, Node.js, FFmpeg and FFprobe 4.4+ on PATH. See docs/MOTION-STUDIO.md.
"""
import argparse, hashlib, json, pathlib, subprocess as sp, tempfile, os, fractions, sys, time, re, threading, platform

TOOL = 'orbital-motion-studio 0.26.1'
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
SETTLE = (1.5, 4, 0.12)          # proven on ClintTest: still-area shimmer about 4.9 -> 1.9 levels, no ghosts on zooms
MAX_PIXELS = 3840 * 2160
HDR = {'smpte2084', 'arib-std-b67'}


class Refused(Exception):
    """Footage or formula this release will not process. The message is for the user."""


class Cancelled(Exception):
    pass


def digest(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def tool_versions():
    """Check prerequisites up front, with a plain answer when something is missing."""
    if sys.version_info < (3, 9):
        raise Refused('Python 3.9 or newer is needed (this is %s).' % platform.python_version())
    out = {}
    for name in ('ffmpeg', 'ffprobe', 'node'):
        try:
            text = sp.run([name, '-version' if name != 'node' else '--version'], capture_output=True, text=True, check=True).stdout
        except (OSError, sp.CalledProcessError):
            raise Refused('%s was not found. Install it and make sure it is on PATH.' % name)
        out[name] = text.splitlines()[0].strip() if text else '?'
    m = re.search(r'version n?(\d+)\.(\d+)', out['ffmpeg'])
    major_minor = (int(m.group(1)), int(m.group(2))) if m else (99, 0)   # git builds have no number: assume new
    if major_minor < (4, 4):
        raise Refused('FFmpeg 4.4 or newer is needed (found %s).' % out['ffmpeg'])
    out['ffmpeg_new'] = major_minor >= (5, 1)
    return out


def engine_ids():
    return json.loads(sp.check_output(['node', '-p', "const e=require(process.argv[1]);JSON.stringify([e.ENGINE_ID,e.V9_ENGINE_ID])", str(ROOT / 'engine.cjs')]))


def probe(p):
    try:
        return json.loads(sp.check_output(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(p)], stderr=sp.PIPE))
    except sp.CalledProcessError:
        raise Refused('Could not read this file as video.')


def check_formula(path):
    try:
        f = json.loads(pathlib.Path(path).read_text())
    except (OSError, ValueError):
        raise Refused('Could not read the formula file.')
    if f.get('schema') != 'orbital-formula/2' or not isinstance(f.get('recipe'), dict):
        raise Refused('This is not an ORBITAL formula. Export one from KEEP in the app.')
    if f.get('engine') != engine_ids()[0] or f['recipe'].get('version') != 10:
        raise Refused('Motion takes formulas from this engine (recipe v10) only. Open it in the app, REPRODUCE, KEEP and export again.')
    if (f.get('guard') or {}).get('mode', 'off') != 'off':
        raise Refused('This formula has Text Guard on. Motion does not guard text yet; keep a copy with Text Guard OFF.')
    return f


def check_video(source):
    info = probe(source)
    vids = [s for s in info['streams'] if s['codec_type'] == 'video' and not (s.get('disposition') or {}).get('attached_pic')]
    if not vids:
        raise Refused('No video stream found.')
    v = vids[0]
    w, h = int(v['width']), int(v['height'])
    try:
        rate = fractions.Fraction(v.get('avg_frame_rate') or '0/1')
    except (ValueError, ZeroDivisionError):
        rate = fractions.Fraction(0)
    if w % 2 or h % 2:
        raise Refused('Width and height must be even numbers (this clip is %d x %d).' % (w, h))
    if w * h > MAX_PIXELS:
        raise Refused('Larger than 4K (this clip is %d x %d).' % (w, h))
    if not (0 < rate <= 120):
        raise Refused('Frame rate missing or above 120 fps.')
    if any(abs(float(sd.get('rotation', 0) or 0)) > 0 for sd in v.get('side_data_list', [])) or (v.get('tags') or {}).get('rotate', '0') not in ('0', ''):
        raise Refused('This clip is stored sideways with a rotation flag (common on phones). Re-export it upright first.')
    if v.get('color_transfer') in HDR:
        raise Refused('HDR video (HLG or PQ, common on iPhone) is not supported. Export or record in SDR.')
    stamps = json.loads(sp.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=best_effort_timestamp_time', '-of', 'json', str(source)]))['frames']
    ts = [float(x['best_effort_timestamp_time']) for x in stamps if x.get('best_effort_timestamp_time') not in (None, 'N/A')]
    n = len(ts)
    if not n:
        raise Refused('No frames could be read.')
    if any(abs(t - ts[0] - i / float(rate)) > 0.002 for i, t in enumerate(ts)):
        raise Refused('Variable frame rate (common on phones and screen recordings). Convert to a constant frame rate first.')
    if abs(ts[0]) > 0.002:
        raise Refused('Video does not start at zero. Re-export the clip.')
    audio = [s for s in info['streams'] if s['codec_type'] == 'audio']
    if any(abs(float(s.get('start_time', 0) or 0)) > 0.002 for s in audio):
        raise Refused('Audio does not start at zero. Re-export the clip.')
    # How to read colour. Tagged clips use their tag. Untagged: what players assume (HD and up BT.709, smaller BT.601).
    matrix = v.get('color_space') if v.get('color_space') in ('bt709', 'bt470bg', 'smpte170m') else ('bt709' if h >= 720 else 'bt601')
    matrix = {'bt470bg': 'bt601', 'smpte170m': 'bt601'}.get(matrix, matrix)
    rng = 'pc' if v.get('color_range') == 'pc' else 'tv'
    return dict(w=w, h=h, rate=rate, n=n, audio=audio, matrix=matrix, range=rng,
                primaries=v.get('color_primaries') if v.get('color_primaries') not in (None, 'unknown') else 'bt709',
                trc=v.get('color_transfer') if v.get('color_transfer') not in (None, 'unknown') else 'bt709')


def fmt_time(s):
    s = int(round(s))
    return '%d min %02d s' % (s // 60, s % 60) if s >= 60 else '%d s' % s


def run(source, formula, out, preview=False, raw=False, workers=None, progress=print, cancel=None):
    cancel = cancel or threading.Event()
    versions = tool_versions()
    source, formula, out = (pathlib.Path(x).resolve() for x in (source, formula, out))
    if out in (source, formula):
        raise Refused('Choose a new output file, not the input.')
    if out.exists():
        raise Refused('%s already exists. Choose a new name; nothing is overwritten.' % out.name)
    if not out.parent.is_dir():
        raise Refused('Output folder does not exist.')
    if out.suffix.lower() != ('.png' if preview else '.mp4'):
        raise Refused('Save the preview as .png.' if preview else 'Save the video as .mp4.')
    f = check_formula(formula)
    v = check_video(source)
    w, h, rate, n = v['w'], v['h'], v['rate'], v['n']
    nw = max(1, int(workers or os.cpu_count() or 1))
    mid = n // 2
    progress('%s: %d x %d, %d frames at %s fps (%s). %s, %d core%s.' % (
        source.name, w, h, n, rate, fmt_time(n / float(rate)), 'Preview of the middle frame' if preview else ('Raw, no settle' if raw else 'Settle on'), nw, '' if nw == 1 else 's'))
    with tempfile.TemporaryDirectory(dir=out.parent, prefix='.orbital-') as td:
        tmp = pathlib.Path(td) / ('preview.png' if preview else 'motion.mp4')
        log = pathlib.Path(td) / 'errors.log'
        procs = []
        try:
            with open(log, 'w+b') as err:
                fps_flag = ['-fps_mode', 'passthrough'] if versions['ffmpeg_new'] else ['-vsync', 'passthrough']
                vf = 'scale=in_color_matrix=%s:in_range=%s,format=rgba' % (v['matrix'], v['range'])
                if preview:
                    vf = 'select=eq(n\\,%d),' % mid + vf
                dec = sp.Popen(['ffmpeg', '-v', 'error', '-nostdin', '-noautorotate', '-i', str(source), '-map', '0:v:0'] + fps_flag +
                               ['-vf', vf] + (['-frames:v', '1'] if preview else []) + ['-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'],
                               stdout=sp.PIPE, stderr=err)
                procs.append(dec)
                ren = sp.Popen(['node', str(HERE / 'stream.cjs'), str(w), str(h), str(formula), '--workers', str(1 if preview else nw)] +
                               (['--raw'] if raw or preview else ['--settle', ','.join(map(str, SETTLE))]),
                               stdin=dec.stdout, stdout=sp.PIPE, stderr=sp.PIPE)
                procs.append(ren)
                dec.stdout.close()
                enc_cmd = ['ffmpeg', '-v', 'error', '-nostdin', '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', '%dx%d' % (w, h),
                           '-framerate', str(rate), '-i', 'pipe:0']
                if preview:
                    enc_cmd += ['-frames:v', '1']
                else:
                    enc_cmd += ['-i', str(source), '-map', '0:v:0', '-map', '1:a?', '-c:a', 'copy',
                                '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p',
                                '-colorspace', 'bt709', '-color_primaries', v['primaries'], '-color_trc', v['trc'], '-color_range', 'tv',
                                '-movflags', '+faststart']
                enc = sp.Popen(enc_cmd + [str(tmp)], stdin=ren.stdout, stderr=err)
                procs.append(enc)
                ren.stdout.close()
                count, hashes, t0, total = 0, None, time.time(), 1 if preview else n
                for line in ren.stderr:
                    if cancel.is_set():
                        raise Cancelled()
                    msg = line.decode(errors='replace').strip()
                    if msg.startswith('FRAME '):
                        count = int(msg.split()[1])
                        el = time.time() - t0
                        left = ' About %s left.' % fmt_time(el / count * (total - count)) if count >= 5 and count < total else ''
                        progress('%d/%d frames.%s' % (count, total, left))
                    elif msg.startswith('HASH '):
                        hashes = msg.split()[1:3]
                    elif msg:
                        progress(msg)
                codes = [p.wait() for p in reversed(procs)]
                if cancel.is_set():
                    raise Cancelled()
                if any(codes) or count != total or not hashes:
                    err.seek(0)
                    raise RuntimeError('Processing failed after %d of %d frames. %s' % (count, total, err.read().decode(errors='replace')[-600:]))
            if not preview:
                sp.run(['ffmpeg', '-v', 'error', '-nostdin', '-xerror', '-i', str(tmp), '-f', 'null', '-'], check=True, capture_output=True)
                q = probe(tmp)
                ov = next(s for s in q['streams'] if s['codec_type'] == 'video')
                if int(ov.get('nb_frames', -1)) != n or (int(ov['width']), int(ov['height'])) != (w, h) or fractions.Fraction(ov['avg_frame_rate']) != rate:
                    raise RuntimeError('Output check failed: frame count, size or rate changed.')
                if len([s for s in q['streams'] if s['codec_type'] == 'audio']) != len(v['audio']):
                    raise RuntimeError('Output check failed: audio track missing.')
            os.replace(tmp, out)
        finally:
            for p in procs:
                if p.poll() is None:
                    p.kill()
                    p.wait()
    took = time.time() - t0
    if not preview:
        receipt = {
            'tool': TOOL, 'source': source.name, 'source_sha256': digest(source), 'formula': f.get('name'), 'formula_sha256': digest(formula),
            'engine': f['engine'], 'mode': 'AS KEPT', 'frames': n, 'rate': str(rate), 'width': w, 'height': h,
            'settle': None if raw else dict(zip(('t1', 't2', 'kmin'), SETTLE)),
            'engine_frames_sha256': hashes[0], 'output_frames_sha256': hashes[1],
            'colour_in': '%s %s range' % (v['matrix'], v['range']), 'colour_out': 'bt709 matrix, %s primaries, %s transfer, tv range' % (v['primaries'], v['trc']),
            'video': 'H.264 CRF 17 yuv420p', 'audio': 'stream copy' if v['audio'] else 'none',
            'output_sha256': digest(out), 'ffmpeg': versions['ffmpeg'], 'node': versions['node'], 'seconds': round(took, 1),
            'replay_note': 'engine_frames_sha256 and output_frames_sha256 cover the decoded RGBA frames before encoding and repeat on any machine with the same FFmpeg decode. output_sha256 is the encoded file and can differ between FFmpeg builds.'}
        out.with_suffix('.receipt.json').write_text(json.dumps(receipt, indent=2))
    progress('Done in %s. Saved %s' % (fmt_time(took), out.name))
    return out


def gui():
    import tkinter as tk
    from tkinter import filedialog, ttk
    import queue
    BG, PANEL, INK, MUTE, ACC = '#16120e', '#211b15', '#f3ead9', '#a8998a', '#e0913f'
    root = tk.Tk()
    root.title('ORBITAL Motion Studio')
    root.geometry('760x620')
    root.configure(bg=BG)
    root.minsize(620, 520)
    q, vals, state = queue.Queue(), {}, {'approved': None, 'job': None, 'cancel': None}
    font, small, big = ('Helvetica', 11), ('Helvetica', 10), ('Helvetica', 13, 'bold')
    tk.Label(root, text='MOTION STUDIO', bg=BG, fg=INK, font=big).pack(anchor='w', padx=18, pady=(16, 2))
    tk.Label(root, text='A kept formula on a video clip. Same engine, shimmer settled, audio untouched.', bg=BG, fg=MUTE, font=small).pack(anchor='w', padx=18)
    for key, kinds in (('Video', [('Video', '*.mp4 *.mov *.m4v *.mkv *.webm'), ('All files', '*')]), ('Formula', [('ORBITAL formula', '*.json')])):
        row = tk.Frame(root, bg=BG)
        row.pack(fill='x', padx=18, pady=(12, 0))
        tk.Label(row, text=key.upper(), bg=BG, fg=MUTE, font=small, width=9, anchor='w').pack(side='left')
        var = tk.StringVar()
        vals[key] = var
        tk.Entry(row, textvariable=var, bg=PANEL, fg=INK, insertbackground=INK, relief='flat', font=font).pack(side='left', fill='x', expand=True, ipady=5)
        tk.Button(row, text='CHOOSE', command=lambda v=var, k=kinds: v.set(filedialog.askopenfilename(filetypes=k) or v.get()), font=small).pack(side='left', padx=(8, 0))
    raw = tk.BooleanVar(value=False)
    tk.Checkbutton(root, text='Raw (skip settle; still areas will shimmer)', variable=raw, bg=BG, fg=MUTE, selectcolor=PANEL, activebackground=BG, font=small).pack(anchor='w', padx=18, pady=(10, 0))
    status = tk.StringVar(value='Choose a video and an exported formula, then PREVIEW.')
    tk.Label(root, textvariable=status, bg=BG, fg=INK, font=font, wraplength=700, justify='left').pack(anchor='w', padx=18, pady=(12, 4))
    bar = ttk.Progressbar(root, mode='determinate', maximum=1)
    bar.pack(fill='x', padx=18)
    image = tk.Label(root, bg=BG)
    image.pack(pady=10, expand=True)
    btns = tk.Frame(root, bg=BG)
    btns.pack(pady=(0, 16))
    b_prev = tk.Button(btns, text='PREVIEW', font=font, width=12)
    b_run = tk.Button(btns, text='APPROVE AND RENDER', font=font, width=20, state='disabled')
    b_stop = tk.Button(btns, text='CANCEL', font=font, width=10, state='disabled')
    for b in (b_prev, b_run, b_stop):
        b.pack(side='left', padx=5)

    def key():
        return (vals['Video'].get(), vals['Formula'].get(), raw.get())

    def start(preview):
        if not preview and state['approved'] != key()[:2]:
            return
        out = filedialog.asksaveasfilename(defaultextension='.png' if preview else '.mp4', filetypes=[('PNG', '*.png')] if preview else [('MP4 video', '*.mp4')])
        if not out:
            return
        s, f, r = key()
        cancel = threading.Event()
        state['cancel'] = cancel
        b_prev.config(state='disabled'); b_run.config(state='disabled'); b_stop.config(state='normal'); bar.config(value=0)

        def work():
            try:
                q.put(('done', (run(s, f, out, preview, r, None, lambda m: q.put(('status', m)), cancel), preview, s, f)))
            except Cancelled:
                q.put(('error', 'Cancelled. Nothing was saved.'))
            except Refused as e:
                q.put(('error', str(e)))
            except Exception as e:
                q.put(('error', 'Something went wrong: %s' % e))
        state['job'] = threading.Thread(target=work, daemon=True)
        state['job'].start()

    def poll():
        while not q.empty():
            k, v = q.get()
            if k == 'status':
                status.set(v)
                m = re.match(r'(\d+)/(\d+) frames', v)
                if m:
                    bar.config(maximum=int(m.group(2)), value=int(m.group(1)))
                continue
            if k == 'done':
                p, preview, s, f = v
                state['approved'] = (s, f) if preview and (s, f) == key()[:2] else state['approved']
                if preview:
                    try:
                        im = tk.PhotoImage(file=str(p))
                        sc = max(1, -(-im.width() // 700), -(-im.height() // 300))
                        image.img = im.subsample(sc, sc)
                        image.config(image=image.img)
                        status.set('Middle frame shown. Happy with the look? APPROVE AND RENDER.')
                    except tk.TclError:
                        pass
            else:
                status.set(v)
            b_prev.config(state='normal'); b_stop.config(state='disabled')
            b_run.config(state='normal' if state['approved'] == key()[:2] else 'disabled')
        root.after(100, poll)

    def invalidate(*_):
        state['approved'] = None
        b_run.config(state='disabled')

    def close():
        if state['cancel']:
            state['cancel'].set()
        if state['job'] and state['job'].is_alive():
            state['job'].join(timeout=10)
        root.destroy()
    b_prev.config(command=lambda: start(True))
    b_run.config(command=lambda: start(False))
    b_stop.config(command=lambda: state['cancel'] and state['cancel'].set())
    for var in vals.values():
        var.trace_add('write', invalidate)
    root.protocol('WM_DELETE_WINDOW', close)
    root.after(100, poll)
    root.mainloop()


def main():
    p = argparse.ArgumentParser(description='ORBITAL Motion Studio: a kept formula on a video clip.')
    p.add_argument('source', nargs='?')
    p.add_argument('formula', nargs='?')
    p.add_argument('output', nargs='?')
    p.add_argument('--preview', action='store_true', help='save the middle frame as PNG')
    p.add_argument('--raw', action='store_true', help='skip settle (still areas will shimmer)')
    p.add_argument('--workers', type=int, help='CPU cores to use (default: all)')
    a = p.parse_args()
    if not a.source:
        return gui()
    if not (a.formula and a.output):
        p.error('give INPUT FORMULA OUTPUT, or nothing to open the window')
    try:
        run(a.source, a.formula, a.output, a.preview, a.raw, a.workers)
    except Refused as e:
        print('ORBITAL motion: ' + str(e), file=sys.stderr)
        sys.exit(2)
    except KeyboardInterrupt:
        print('ORBITAL motion: cancelled. Nothing was saved.', file=sys.stderr)
        sys.exit(130)
    except Exception as e:
        print('ORBITAL motion: failed. ' + str(e), file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
