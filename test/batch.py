# Browser BATCH walk-through and CLI parity (v0.26). Usage:
# python3 test/batch.py /abs/index.html FIXDIR [/path/chrome]
# FIXDIR from test/batchfix.py. Runs the CLI itself for the parity half.
import sys, json, io, zipfile, subprocess, pathlib, hashlib
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright
url = 'file://' + sys.argv[1]; F = pathlib.Path(sys.argv[2]); chrome = sys.argv[3] if len(sys.argv) > 3 else None
R = pathlib.Path(__file__).resolve().parent.parent; sha = lambda b: hashlib.sha256(b).hexdigest()
# CLI reference: MATCHED + CRISP
subprocess.run(['python3', str(R / 'batch/batch.py'), str(F / 'in.zip'), str(F / 'print.json'), str(F / 'cli.zip'), '--mode', 'matched', '--guard', 'crisp'], check=True, capture_output=True)
cli = {r['path']: r for r in json.load(open(F / 'cli.zip.json'))['files']}; cz = zipfile.ZipFile(F / 'cli.zip'); src = zipfile.ZipFile(F / 'in.zip')
img = lambda b: Image.open(io.BytesIO(b))
def idle(pg, t=180000): pg.wait_for_function("!busy", timeout=t); pg.wait_for_timeout(150)
ok = True
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--disable-dev-shm-usage']) if chrome else pw.chromium.launch()
    for vp, label in [({'width': 1440, 'height': 900}, 'desktop'), ({'width': 390, 'height': 844}, 'phone')]:
        ctx = b.new_context(viewport=vp, accept_downloads=True); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        pg.goto(url); pg.evaluate("localStorage.clear()"); pg.reload(); r = {'view': label + ' batch'}
        pg.click('.decktabs [data-tab="batch"]'); pg.wait_for_timeout(200)
        r['wired'] = pg.evaluate("ORBITAL_BATCH.missing.length===0"); r['pane_visible'] = pg.is_visible('#bsProof')
        r['no_sideways_scroll'] = pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        pg.set_input_files('#bsImport', str(F / 'alien.json')); pg.wait_for_timeout(300); r['alien_refused'] = 'different engine' in pg.inner_text('#bsStatus')
        pg.set_input_files('#bsImport', str(F / 'v10.json')); pg.wait_for_timeout(300); pg.set_input_files('#bsZip', str(F / 'in.zip')); pg.wait_for_timeout(800)
        r['inventory'] = pg.eval_on_selector_all('#bsInventory input', 'e=>e.length') == 14
        pg.select_option('#bsMode', 'matched'); pg.click('#bsProof'); idle(pg); r['matched_needs_print'] = 'fingerprint' in pg.inner_text('#bsStatus')
        pg.set_input_files('#bsImport', str(F / 'print.json')); pg.wait_for_timeout(300); pg.select_option('#bsMode', 'matched'); pg.select_option('#bsGuard', 'crisp')
        pg.click('#bsProof'); pg.wait_for_function("!document.getElementById('bsRun').disabled", timeout=300000)
        r['proof_tiles'] = pg.eval_on_selector_all('#bsTiles figure', 'e=>e.length') == 6
        # Pause mid-run, then carry on: finished images are reused, not redone.
        pg.click('#bsRun'); pg.wait_for_function("document.getElementById('bsProgress').value>=10", timeout=300000); pg.click('#bsPause')
        pg.wait_for_function("!busy && /Paused/.test(document.getElementById('bsStatus').textContent)", timeout=300000)
        before = pg.evaluate("ORBITAL_BATCH.stats.renders"); pg.click('#bsRun')
        pg.wait_for_function("!document.getElementById('bsExport').disabled", timeout=300000)
        st = pg.evaluate("ORBITAL_BATCH.stats"); r['resume_no_redo'] = st['renders'] == 13 and st['reused'] >= 7  # 13 unique images: proof ones, dup.jpg and pre-pause ones are reused
        r['renders'] = st['renders']; r['status'] = pg.inner_text('#bsStatus')
        with pg.expect_download() as d: pg.click('#bsExport')
        oz = zipfile.ZipFile(d.value.path())
        with pg.expect_download() as d: pg.click('#bsReceipt')
        rec = json.load(open(d.value.path())); rows = {x['path']: x for x in rec['files']}
        r['names_same'] = oz.namelist() == src.namelist() or sorted(oz.namelist()) == sorted(src.namelist())
        r['preserved_untouched'] = all(oz.read(n) == src.read(n) for n in ['README.txt', 'art/logo.svg', 'launcher/tv_banner.png'])
        r['receipt_hashes'] = all(sha(oz.read(p)) == x['output'] for p, x in rows.items() if not p.endswith('/'))
        r['all_processed'] = sum(x['status'] == 'processed' for x in rows.values()) == 14 and not any(x['status'] == 'failed' for x in rows.values())
        # Parity with the CLI. PNG decodes the same everywhere, so recipe, text boxes and pixels must match exactly.
        PNGS = ['art/opaque.png', 'art/sign.png', 'art/cutout.png']
        r['recipe_mismatch'] = [p for p in rows if rows[p]['status'] == 'processed' and rows[p]['recipe'] != cli[p]['recipe']]
        r['boxes_mismatch'] = [p for p in rows if rows[p]['status'] == 'processed' and rows[p]['boxes'] != cli[p]['boxes']]
        r['recipes_match'] = not [p for p in r['recipe_mismatch'] if p != 'art/opaque.png'];  # opaque.png is Display P3: Chrome and LittleCMS convert colour a hair apart, so MATCHED may land one step over
        r['boxes_match'] = not r['boxes_mismatch'] and len(rows['art/sign.png']['boxes']) >= 1
        pd = {p: ImageChops.difference(img(oz.read(p)).convert('RGB'), img(cz.read(p)).convert('RGB')) for p in ['art/sign.png', 'art/opaque.png']}
        r['png_pixels_identical'] = pd['art/sign.png'].getbbox() is None
        r['profiled_png_diff'] = round(max(ImageStat.Stat(pd['art/opaque.png']).mean), 2); r['profiled_png_close'] = r['profiled_png_diff'] < 6
        r['rotated_upright'] = img(oz.read('art/rotated.jpg')).size == img(cz.read('art/rotated.jpg')).size == tuple(reversed(img(src.read('art/rotated.jpg')).size))
        r['alpha_kept'] = img(oz.read('art/cutout.png')).getchannel('A').tobytes() == img(src.read('art/cutout.png')).convert('RGBA').getchannel('A').tobytes()
        # JPEG: decoders and encoders differ slightly between browser and Pillow, so close, not identical.
        diffs = [max(ImageStat.Stat(ImageChops.difference(img(oz.read(p)).convert('RGB'), img(cz.read(p)).convert('RGB'))).mean) for p in ['art/photo0.jpg', 'art/photo1.jpg', 'art/photo2.jpg', 'art/rotated.jpg']]
        r['jpeg_close'] = max(diffs) < 3; r['jpeg_mean_diff'] = [round(x, 2) for x in diffs]
        r['errors'] = errs
        bad = [k for k, v in r.items() if v is False or (k == 'errors' and v)]; ok = ok and not bad; r['FAILED'] = bad; print(json.dumps(r)); ctx.close()
    b.close()
print('ALL OK' if ok else 'FAILURES'); sys.exit(0 if ok else 1)
