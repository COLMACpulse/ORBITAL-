# Motion Studio window walk-through. Usage: xvfb-run python3 test/motion_gui.py CLIP.mp4 FORMULA.json OUTDIR
# Drives the real window: preview, approve and render, then cancel a second render, then close.
import sys, pathlib, importlib.util, tkinter as tk, tkinter.filedialog as fd, json
R = pathlib.Path(__file__).resolve().parent.parent; clip, form, outd = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3])
spec = importlib.util.spec_from_file_location('studio', R / 'tools/motion/studio.py'); st = importlib.util.module_from_spec(spec); spec.loader.exec_module(st)
saves = iter([outd / 'gui-prev.png', outd / 'gui.mp4', outd / 'gui-cancel.mp4']); fd.asksaveasfilename = lambda **k: str(next(saves)); res = {}
def walk(w):
    yield w
    for c in w.winfo_children(): yield from walk(c)
def find(root, cls, text=None): return [w for w in walk(root) if w.winfo_class() == cls and (text is None or w.cget('text') == text)]
real = tk.Tk.mainloop
def script(root):
    entries = find(root, 'Entry'); entries[0].insert(0, clip); entries[1].insert(0, form)
    b = {t: find(root, 'Button', t)[0] for t in ('PREVIEW', 'APPROVE AND RENDER', 'CANCEL')}; lab = [w for w in find(root, 'Label') if len(str(w.cget('textvariable')))]
    status = lambda: ' '.join(w.cget('text') for w in find(root, 'Label'))
    steps = []
    def wait(cond, then, t=0):
        if cond(): return then()
        if t > 1200: res['timeout'] = status(); return root.destroy()
        root.after(100, lambda: wait(cond, then, t + 1))
    def s1(): res['render_disabled_before_preview'] = str(b['APPROVE AND RENDER'].cget('state')) == 'disabled'; b['PREVIEW'].invoke(); wait(lambda: (outd / 'gui-prev.png').exists() and str(b['PREVIEW'].cget('state')) == 'normal', s2)
    def s2(): res['preview_saved'] = True; res['render_enabled_after_preview'] = str(b['APPROVE AND RENDER'].cget('state')) == 'normal'; b['APPROVE AND RENDER'].invoke(); wait(lambda: (outd / 'gui.mp4').exists() and str(b['PREVIEW'].cget('state')) == 'normal', s3)
    def s3(): res['render_saved'] = (outd / 'gui.receipt.json').exists(); res['done_status'] = 'Done' in status(); b['APPROVE AND RENDER'].invoke(); wait(lambda: '3/' in status(), s4)
    def s4(): b['CANCEL'].invoke(); wait(lambda: 'Cancelled' in status(), s5)
    def s5(): res['cancel_clean'] = not (outd / 'gui-cancel.mp4').exists() and not list(outd.glob('.orbital-*')); entries[0].insert('end', 'x'); root.update(); res['edit_locks_render'] = str(b['APPROVE AND RENDER'].cget('state')) == 'disabled'; res['closed_by_window_button'] = True; root.tk.call(root.protocol('WM_DELETE_WINDOW'))
    root.after(300, s1); root.after(400000, lambda: (res.setdefault('watchdog', 'fired'), root.destroy()))
def mainloop(self, n=0): script(self); real(self, n)
tk.Tk.mainloop = mainloop
st.gui(); print(json.dumps(res)); ok = all(v is True for k, v in res.items()) and len(res) >= 7; print('ALL OK' if ok else 'FAILURES'); sys.exit(0 if ok else 1)
