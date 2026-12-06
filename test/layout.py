# Instrument deck layout (v0.25). Usage: python3 test/layout.py /abs/index.html /abs/photo.jpg [/path/chrome]
import sys, json
from playwright.sync_api import sync_playwright
url = 'file://' + sys.argv[1]; photo = sys.argv[2]; chrome = sys.argv[3] if len(sys.argv) > 3 else None
def idle(pg): pg.wait_for_function("!busy", timeout=120000); pg.wait_for_timeout(200)
R = "(s=>{const r=document.querySelector(s).getBoundingClientRect();return {t:Math.round(r.top),b:Math.round(r.bottom),l:Math.round(r.left),r:Math.round(r.right)}})"
ok = True
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=chrome, args=['--no-sandbox']) if chrome else pw.chromium.launch()
    for vp, label in [({'width': 1440, 'height': 900}, 'desktop'), ({'width': 390, 'height': 844}, 'phone'), ({'width': 375, 'height': 667}, 'small phone')]:
        ctx = b.new_context(viewport=vp, accept_downloads=True); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(url); pg.evaluate("localStorage.clear()"); pg.reload(); r = {'view': label}
        pg.set_input_files('#file', photo); idle(pg); pg.click('#spin'); idle(pg); pg.locator('.card').nth(1).click(); pg.wait_for_timeout(900)
        r['tune_tab_default'] = pg.evaluate("document.querySelector('.pane.on').dataset.pane") == 'tune'
        r['no_sideways_scroll'] = not pg.evaluate("document.documentElement.scrollWidth>innerWidth")
        if label == 'desktop':
            r['fits_one_screen'] = pg.evaluate("document.documentElement.scrollHeight<=innerHeight+2")
            st, dk = pg.evaluate(R + "('#stagewrap')"), pg.evaluate(R + "('#deck')"); r['deck_beside_image'] = dk['l'] > st['r']
            r['actions_visible'] = pg.evaluate(R + "('.actions')")['b'] <= vp['height']
        else:
            bar = pg.evaluate(R + "('.actions')")['t']; tp = pg.evaluate(R + "('.pane.on')")
            r['tune_fits_above_bar'] = tp['b'] <= bar + 2 if label == 'phone' else True
            pg.evaluate("scrollTo(0,document.documentElement.scrollHeight)"); pg.wait_for_timeout(300)
            hv = pg.evaluate(R + "('#hero')"); st0 = pg.evaluate(R + "('#stagewrap')")['t']; r['image_visible_when_scrolled'] = hv['t'] >= 0 and hv['b'] <= vp['height'] and (st0 == 0 or pg.evaluate('scrollY') < 70)
            k = pg.locator('.knob[data-for=pressure]'); bb = k.bounding_box(); cx, cy = bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2
            sb = pg.evaluate(R + "('#stagewrap')")['b']; r['dial_reachable_with_image_in_view'] = bb['y'] >= sb - 2 and bb['y'] + bb['height'] <= bar
            pg.mouse.move(cx, cy); pg.mouse.down(); [pg.mouse.move(cx, cy - s * 8) or pg.wait_for_timeout(100) for s in range(1, 6)]
            pg.wait_for_timeout(500); hv2 = pg.evaluate(R + "('#hero')"); r['image_visible_while_tuning'] = hv2['t'] >= 0 and hv2['b'] <= vp['height'] and pg.evaluate("!!tune")
            r['mode_reachable'] = pg.evaluate(R + "('#modeSeg')")['b'] <= bar and pg.evaluate(R + "('#modeSeg')")['t'] >= pg.evaluate(R + "('#stagewrap')")['b'] - 2
            pg.mouse.up(); pg.wait_for_function("!tune", timeout=20000); idle(pg); pg.evaluate("scrollTo(0,0)"); pg.wait_for_timeout(200)
        # tabs: click, arrow keys, remembered after reload
        for t in ['look', 'text', 'keep', 'tune']:
            pg.click(f'.decktabs button[data-tab={t}]'); pg.wait_for_timeout(120)
            if pg.evaluate("document.querySelector('.pane.on').dataset.pane") != t: r['tabs_click'] = False
        r.setdefault('tabs_click', True)
        pg.focus('.decktabs button[data-tab=tune]'); pg.keyboard.press('ArrowRight'); r['tabs_keys'] = pg.evaluate("document.querySelector('.pane.on').dataset.pane") == 'look'
        r['dirs_in_look'] = pg.locator('#dirs button').first.is_visible()
        # hold the image to compare
        hb = pg.locator('#hero').bounding_box(); hx, hy = hb['x'] + hb['width'] / 2, hb['y'] + hb['height'] / 2
        pg.mouse.move(hx, hy); pg.mouse.down(); pg.wait_for_timeout(450)
        r['hold_shows_original'] = pg.inner_text('#stageTitle') == 'ORIGINAL' and pg.evaluate("showing")
        pg.mouse.up(); pg.wait_for_timeout(200); r['release_returns'] = pg.inner_text('#stageTitle').startswith('FINISH') and not pg.evaluate("showing")
        # swipe to the next finish
        s0 = pg.evaluate("selected"); pg.mouse.move(hx + 60, hy); pg.mouse.down(); pg.mouse.move(hx - 10, hy, steps=4); pg.mouse.move(hx - 80, hy, steps=4); pg.mouse.up(); pg.wait_for_timeout(300)
        r['swipe_next'] = pg.evaluate("selected") == (s0 + 1) % 6
        pg.reload(); pg.wait_for_timeout(300); r['tab_remembered'] = pg.evaluate("document.querySelector('.pane.on').dataset.pane") == 'look'
        r['errors'] = errs[:5]; bad = [k for k, v in r.items() if v is False or (k == 'errors' and v)]; ok = ok and not bad; r['FAILED'] = bad; print(json.dumps(r)); ctx.close()
    b.close()
sys.exit(0 if ok else 1)
