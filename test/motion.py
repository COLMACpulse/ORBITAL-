# Motion Studio certification run (v0.26.1). Usage: python3 test/motion.py [WORKDIR]
# Builds its own clips with FFmpeg, runs tools/motion/studio.py, and checks every claim in docs/MOTION-STUDIO.md.
import sys, json, subprocess as sp, pathlib, hashlib, threading, time, shutil, importlib.util
R = pathlib.Path(__file__).resolve().parent.parent; T = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/motiontest'); shutil.rmtree(T, ignore_errors=True); T.mkdir(parents=True)
S = R / 'tools/motion/studio.py'; FORM = R / 'batch/example-formula.json'
spec = importlib.util.spec_from_file_location('studio', S); studio = importlib.util.module_from_spec(spec); spec.loader.exec_module(studio)
sha = lambda b: hashlib.sha256(b).hexdigest(); results = {}; ok = True
def check(name, cond, info=''):
    global ok; results[name] = bool(cond); ok = ok and bool(cond); print(('PASS ' if cond else 'FAIL ') + name + (' ' + str(info) if info else ''))
def ff(*a): sp.run(['ffmpeg', '-v', 'error', '-y', *a], check=True)
def studio_cli(*a): return sp.run([sys.executable, str(S), *map(str, a)], capture_output=True, text=True)
SRC = ['-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=2', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=2']
ff(*SRC, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-shortest', T / 'clip.mp4')
W, H, N = 640, 360, 60

# 1. Normal render: frames, size, rate, audio untouched, colour tagged, receipt complete.
r = studio_cli(T / 'clip.mp4', FORM, T / 'out.mp4', '--workers', '2'); check('render exit 0', r.returncode == 0, r.stderr[-300:])
rec = json.loads((T / 'out.receipt.json').read_text())
pr = json.loads(sp.check_output(['ffprobe', '-v', 'error', '-show_streams', '-of', 'json', str(T / 'out.mp4')]))['streams']; v = [s for s in pr if s['codec_type'] == 'video'][0]
check('frame count', int(v['nb_frames']) == N and rec['frames'] == N); check('size and rate', (v['width'], v['height'], v['avg_frame_rate']) == (W, H, '30/1'))
md5 = lambda p: sp.check_output(['ffmpeg', '-v', 'error', '-i', str(p), '-map', '0:a', '-c', 'copy', '-f', 'md5', '-'])
check('audio bit identical', md5(T / 'clip.mp4') == md5(T / 'out.mp4'))
check('colour tagged bt709', (v.get('color_space'), v.get('color_primaries'), v.get('color_transfer'), v.get('color_range')) == ('bt709', 'bt709', 'bt709', 'tv'))
check('receipt fields', all(k in rec for k in ('engine_frames_sha256', 'output_frames_sha256', 'ffmpeg', 'settle', 'output_sha256', 'formula')) and rec['settle'] == {'t1': 1.5, 't2': 4, 'kmin': 0.12})
check('receipt output hash', rec['output_sha256'] == sha((T / 'out.mp4').read_bytes()))

# 2. Independent replay: the proven render.cjs + settle.cjs give the same frames the receipt records.
ff('-i', T / 'clip.mp4', '-vf', 'scale=in_color_matrix=bt709:in_range=tv,format=rgb24', '-f', 'rawvideo', T / 'src.rgb')
sp.run(['node', str(R / 'tools/motion/render.cjs'), str(T / 'src.rgb'), str(T / 'fin.rgb'), str(W), str(H), str(N), str(FORM), '2'], check=True, capture_output=True)
sp.run(['node', str(R / 'tools/motion/settle.cjs'), str(T / 'src.rgb'), str(T / 'fin.rgb'), str(T / 'set.rgb'), str(W), str(H), str(N)], check=True, capture_output=True)
def rgba_hash(p):
    b = (T / p).read_bytes(); h = hashlib.sha256(); F = W * H * 3
    for i in range(N):
        fr = b[i * F:(i + 1) * F]; out = bytearray(W * H * 4); out[0::4] = fr[0::3]; out[1::4] = fr[1::3]; out[2::4] = fr[2::3]; out[3::4] = b'\xff' * (W * H); h.update(out)
    return h.hexdigest()
check('engine frames replay', rgba_hash('fin.rgb') == rec['engine_frames_sha256']); check('settled frames replay', rgba_hash('set.rgb') == rec['output_frames_sha256'])

# 3. Same answer with 1 or 2 cores, every time; raw differs from settled.
r1 = studio_cli(T / 'clip.mp4', FORM, T / 'w1.mp4', '--workers', '1'); r1j = json.loads((T / 'w1.receipt.json').read_text())
check('1 core = 2 cores', r1j['output_frames_sha256'] == rec['output_frames_sha256'] and r1j['output_sha256'] == rec['output_sha256'])
studio_cli(T / 'clip.mp4', FORM, T / 'raw.mp4', '--raw'); rj = json.loads((T / 'raw.receipt.json').read_text())
check('raw = engine frames, no settle', rj['output_frames_sha256'] == rec['engine_frames_sha256'] and rj['settle'] is None)

# 4. Preview is the middle frame, exactly as the engine renders it.
r = studio_cli(T / 'clip.mp4', FORM, T / 'prev.png', '--preview'); check('preview exit 0', r.returncode == 0, r.stderr[-200:])
ff('-i', T / 'clip.mp4', '-vf', 'select=eq(n\\,30),scale=in_color_matrix=bt709:in_range=tv,format=rgba', '-frames:v', '1', '-f', 'rawvideo', T / 'mid.rgba')
eng = sp.run(['node', str(R / 'tools/motion/stream.cjs'), str(W), str(H), str(FORM), '--raw', '--workers', '1'], input=(T / 'mid.rgba').read_bytes(), capture_output=True).stdout
png = sp.run(['ffmpeg', '-v', 'error', '-i', str(T / 'prev.png'), '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], capture_output=True).stdout
check('preview = engine middle frame', png == eng and len(png) == W * H * 4)

# 5. Untagged clips: HD read as BT.709, SD as BT.601 (what players assume).
ff('-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=24:duration=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', T / 'hd.mp4')
ff('-f', 'lavfi', '-i', 'testsrc2=size=640x480:rate=24:duration=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', T / 'sd.mp4')
check('untagged HD reads bt709', studio.check_video(T / 'hd.mp4')['matrix'] == 'bt709'); check('untagged SD reads bt601', studio.check_video(T / 'sd.mp4')['matrix'] == 'bt601')

# 6. Refusals: plain message, exit 2, nothing written.
ff('-display_rotation', '90', '-i', T / 'clip.mp4', '-c', 'copy', T / 'rot.mp4')
ff('-i', T / 'clip.mp4', '-vf', "setpts='if(lt(N,20),PTS,PTS+0.05/TB)'", '-fps_mode', 'vfr', '-an', T / 'vfr.mp4')
ff('-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc', '-color_primaries', 'bt2020', T / 'hdr.mp4')
ff('-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=1', '-vf', 'scale=641:360', '-c:v', 'libx264', '-pix_fmt', 'yuv444p', T / 'odd.mp4')
(T / 'notvideo.mp4').write_text('hello')
f = json.loads(FORM.read_text())
json.dump(dict(f, guard={'mode': 'crisp', 'boxes': []}), open(T / 'guard.json', 'w')); json.dump(dict(f, engine='0' * 64), open(T / 'alien.json', 'w'))
json.dump(dict(f, recipe=dict(f['recipe'], version=9)), open(T / 'v9.json', 'w')); (T / 'junk.json').write_text('{"name":1}')
for name, args, word in [('rotated', ('rot.mp4', FORM), 'sideways'), ('variable rate', ('vfr.mp4', FORM), 'Variable'), ('HDR', ('hdr.mp4', FORM), 'HDR'),
                         ('odd size', ('odd.mp4', FORM), 'even'), ('not a video', ('notvideo.mp4', FORM), 'video'), ('guarded formula', ('clip.mp4', T / 'guard.json'), 'Text Guard'),
                         ('other engine', ('clip.mp4', T / 'alien.json'), 'different engine'), ('v9 recipe', ('clip.mp4', T / 'v9.json'), 'v10'), ('not a formula', ('clip.mp4', T / 'junk.json'), 'not an ORBITAL'),
                         ('existing output', ('clip.mp4', FORM, 'out.mp4'), 'already exists'), ('wrong extension', ('clip.mp4', FORM, 'x.mov'), '.mp4')]:
    src, frm = args[0], args[1]; outp = T / (args[2] if len(args) > 2 else 'refused-%s.mp4' % name.replace(' ', '-'))
    r = studio_cli(T / src if isinstance(src, str) else src, frm, outp)
    check('refuses ' + name, r.returncode == 2 and word in r.stderr and 'Traceback' not in r.stderr and (outp.name == 'out.mp4' or not outp.exists()), r.stderr.strip()[-160:])

# 7. Cancel mid-render: nothing saved, no temp folder, no processes left.
ff('-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', T / 'long.mp4')
cancel = threading.Event(); err = {}; seen = []
def prog(m):
    seen.append(m)
    if m.startswith('6/'): cancel.set()
def go():
    try: studio.run(T / 'long.mp4', FORM, T / 'cancel.mp4', progress=prog, cancel=cancel)
    except Exception as e: err['e'] = e
th = threading.Thread(target=go); th.start(); th.join(120); time.sleep(1)
left = sp.run(['pgrep', '-f', 'stream.cjs'], capture_output=True).stdout.strip()
check('cancel stops and cleans up', isinstance(err.get('e'), studio.Cancelled) and not (T / 'cancel.mp4').exists() and not list(T.glob('.orbital-*')) and not left,
      type(err.get('e')).__name__)
check('time left shown', any('left.' in m for m in seen))
(T / 'results.json').write_text(json.dumps(results, indent=1))
print('ALL OK' if ok else 'FAILURES'); sys.exit(0 if ok else 1)
