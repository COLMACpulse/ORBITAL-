# Tuner walk-through (v0.24). Usage: python3 test/tune.py /abs/index.html /abs/photo.jpg [/path/chrome]
import sys, json
from playwright.sync_api import sync_playwright
url = 'file://' + sys.argv[1]; photo = sys.argv[2]; chrome = sys.argv[3] if len(sys.argv) > 3 else None
H = "(()=>{const c=document.getElementById('hero'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let a=0,b=0;for(let i=0;i<d.length;i+=7){a=(a+d[i])%65521;b=(b+a)%65521}return b*65536+a})()"
def idle(pg): pg.wait_for_function("!busy", timeout=120000); pg.wait_for_timeout(200)
ok = True
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=chrome, args=['--no-sandbox']) if chrome else pw.chromium.launch()
    for vp, label in [({'width': 1440, 'height': 900}, 'desktop'), ({'width': 390, 'height': 844}, 'phone')]:
        ctx = b.new_context(viewport=vp, accept_downloads=True);ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>document.body.classList.add('allpanes'))"); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(url); pg.evaluate("localStorage.clear()"); pg.reload(); r = {'view': label + ' tune'}
        if label == 'phone' and pg.evaluate("document.querySelector('main').classList.contains('quick')"): pg.click('#gear'); pg.click('#quick'); pg.click('#drawerClose')
        pg.set_input_files('#file', photo); idle(pg); pg.click('#spin'); idle(pg)
        pg.locator('.card').nth(1).click(); pg.wait_for_timeout(1200)
        r['dials'] = pg.locator('.knob').count()
        r['dials_follow_finish'] = pg.evaluate("+document.getElementById('pressure').value===recipes[1].controls.pressure&&+document.getElementById('orbit').value===recipes[1].controls.orbit")
        seed0 = pg.evaluate("recipes[1].seed"); ops0 = pg.evaluate("JSON.stringify(recipes[1].ops)"); p0 = pg.evaluate("recipes[1].controls.pressure"); h0 = pg.evaluate(H)
        k = pg.locator('.knob[data-for=pressure]'); k.scroll_into_view_if_needed(); bb = k.bounding_box(); cx, cy = bb['x'] + bb['width']/2, bb['y'] + bb['height']/2
        pg.mouse.move(cx, cy); pg.mouse.down()
        for s in range(1, 9): pg.mouse.move(cx, cy - s * 8); pg.wait_for_timeout(120)
        pg.wait_for_timeout(600); h_live = pg.evaluate(H); r['live_while_held'] = h_live != h0 and pg.evaluate("!!tune")
        r['hint_live'] = pg.inner_text('#tuneHint').startswith('Tuning FINISH 02')
        pg.mouse.up(); idle(pg); pg.wait_for_timeout(1500)
        p1 = pg.evaluate("recipes[1].controls.pressure"); r['pressure'] = f'{p0} -> {p1}'
        r['committed'] = p1 > p0 and pg.evaluate("nodes[1].kind") == 'tune' and pg.locator('.card').nth(1).locator('.tuned').count() == 1
        r['same_seed_and_treatments'] = pg.evaluate("recipes[1].seed") == seed0 and pg.evaluate("JSON.stringify(recipes[1].ops)") == ops0
        r['lineage'] = pg.evaluate("trail.some(t=>t.type==='tune')")
        # keyboard on a dial
        o0 = pg.evaluate("recipes[1].controls.orbit"); pg.locator('.knob[data-for=orbit]').focus(); [pg.keyboard.press('ArrowUp') for _ in range(5)]; pg.wait_for_timeout(900); idle(pg)
        r['keyboard'] = pg.evaluate("recipes[1].controls.orbit") == min(100, o0 + 5)
        # wheel on a dial
        g0 = pg.evaluate("recipes[1].controls.grit"); pg.locator('.knob[data-for=gritR]').scroll_into_view_if_needed(); kb = pg.locator('.knob[data-for=gritR]').bounding_box(); pg.mouse.move(kb['x'] + 19, kb['y'] + 19); pg.mouse.wheel(0, 100); pg.wait_for_timeout(900); idle(pg)
        r['wheel'] = pg.evaluate("recipes[1].controls.grit") != g0
        # slider still tunes
        s0 = pg.evaluate("recipes[1].controls.passes")
        if pg.locator('#passesR').is_visible(): pg.locator('#passesR').focus(); pg.keyboard.press('ArrowRight' if s0 < 3 else 'ArrowLeft'); pg.wait_for_timeout(300)
        else: pg.locator('.knob[data-for=passesR]').focus(); pg.keyboard.press('ArrowUp' if s0 < 3 else 'ArrowDown'); pg.wait_for_timeout(900)
        idle(pg)
        r['slider_tunes'] = pg.evaluate("recipes[1].controls.passes") != s0
        # rpm does not touch the finish
        before = pg.evaluate("JSON.stringify(recipes[1])"); pg.locator('.knob[data-for=rpm]').focus(); pg.keyboard.press('ArrowUp'); pg.wait_for_timeout(700)
        r['rpm_spin_only'] = pg.evaluate("JSON.stringify(recipes[1])") == before
        # keep + reproduce the tuned finish
        pg.fill('#formulaName', 'tuned ' + label)
        with pg.expect_download() as d: pg.click('#keepMain')
        f = json.load(open(d.value.path())); r['keep_saves_tuned'] = f['recipe']['controls']['pressure'] == p1 and f['node']['kind'] == 'tune'
        pg.click('#gear'); pg.click('#vaultReplay'); idle(pg); pg.wait_for_timeout(800); r['reproduce_tuned'] = pg.inner_text('#status') == 'Preview reproduction: SHA-256 MATCH'
        r['no_overflow'] = not pg.evaluate("document.documentElement.scrollWidth>innerWidth"); r['errors'] = errs[:5]
        bad = [k for k, v in r.items() if v is False or (k == 'errors' and v)]; ok = ok and not bad; r['FAILED'] = bad; print(json.dumps(r)); ctx.close()
    b.close()
sys.exit(0 if ok else 1)
