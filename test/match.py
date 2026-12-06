# Look match walk-through (v0.22). Usage:
# python3 test/match.py /abs/index.html /abs/photo.jpg /abs/other.jpg [/path/chrome] [/abs/old-formula.json]
import sys, json, time
from playwright.sync_api import sync_playwright
url = 'file://' + sys.argv[1]; photo, other = sys.argv[2], sys.argv[3]
chrome = sys.argv[4] if len(sys.argv) > 4 else None; oldf = sys.argv[5] if len(sys.argv) > 5 else None
def idle(pg, t=120000): pg.wait_for_function("!busy", timeout=t); pg.wait_for_timeout(150)
ok = True
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--disable-dev-shm-usage']) if chrome else pw.chromium.launch()
    for vp, label in [({'width': 1440, 'height': 900}, 'desktop'), ({'width': 390, 'height': 844}, 'phone')]:
        ctx = b.new_context(viewport=vp, accept_downloads=True);ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>document.body.classList.add('allpanes'))"); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        pg.goto(url); pg.evaluate("localStorage.clear()"); pg.reload(); r = {'view': label + ' match'}
        pg.set_input_files('#file', photo); idle(pg); pg.click('#spin'); idle(pg); pg.locator('.card').nth(1).click(); pg.wait_for_timeout(300)
        pg.fill('#formulaName', 'match ' + label)
        with pg.expect_download(timeout=30000) as d: pg.click('#keepMain')
        f = json.load(open(d.value.path())); r['keep_has_print'] = isinstance(f.get('print'), dict) and len(f['print'].get('bins', [])) == 8
        r['self_score'] = pg.evaluate("(async()=>printScore(library[0].print,await printOf(library[0].recipe)))()")
        # transfer to another image
        pg.set_input_files('#file', other); idle(pg); t = time.time()
        pg.locator('.signatureTile .dots').first.click(); pg.locator('.menu button', has_text='Transfer').click()
        pg.wait_for_function("!busy && document.querySelectorAll('.card canvas').length===6", timeout=120000); r['transfer_s'] = round(time.time() - t, 1)
        tags = pg.eval_on_selector_all('.card', 'e=>e.map(c=>c.querySelector("h3").textContent+" "+(c.querySelector(".pct")?.textContent||""))'); r['tags'] = tags
        r['six_choices'] = len(tags) == 6 and tags[0].startswith('AS KEPT') and tags[1].startswith('MATCHED') and all('%' in t for t in tags) and tags[2].startswith('SOFTER')
        r['note'] = pg.inner_text('#status')[:90]; r['lineage_match'] = pg.evaluate("trail.some(t=>t.type==='match')")
        pg.locator('.card').nth(1).click(); pg.wait_for_timeout(300); r['matched_selectable'] = pg.evaluate("selected") == 1
        # old formula without a print: transfers with a note, no MATCHED card
        if oldf:
            pg.set_input_files('#vaultFile', oldf); pg.wait_for_timeout(600)
            n = pg.evaluate("library.length"); r['old_imported'] = n == 2
            pg.locator('.signatureTile').nth(1).locator('.dots').click(); pg.locator('.menu button', has_text='Transfer').click()
            pg.wait_for_function("!busy && document.querySelectorAll('.card canvas').length===5", timeout=120000)
            tags = pg.eval_on_selector_all('.card h3', 'e=>e.map(x=>x.textContent)')
            r['old_five_choices'] = tags[0] == 'AS KEPT' and not any(t.startswith('MATCHED') for t in tags)
            r['old_note'] = 'REPRODUCE' in pg.inner_text('#status')
        r['no_overflow'] = not pg.evaluate("document.documentElement.scrollWidth>innerWidth"); r['errors'] = errs[:5]
        bad = [k for k, v in r.items() if v is False or (k == 'errors' and v)]; ok = ok and not bad; r['FAILED'] = bad; print(json.dumps(r)); ctx.close()
    b.close()
sys.exit(0 if ok else 1)
