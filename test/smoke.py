# Headless smoke test for ORBITAL v0.20. Needs Playwright + Chrome or Chromium.
# Usage: python3 test/smoke.py /abs/path/index.html /abs/path/photo.jpg [/path/to/chrome] [/abs/path/text-image.jpg]
import sys,time,json
from playwright.sync_api import sync_playwright
url='file://'+sys.argv[1];photo=sys.argv[2];chrome=sys.argv[3] if len(sys.argv)>3 else '/usr/bin/google-chrome'
def idle(pg,t=180000):pg.wait_for_timeout(150);pg.wait_for_function("!document.getElementById('spin').disabled",timeout=t)
def hit(pg,sel):return pg.evaluate("""s=>{const e=document.querySelector(s);if(!e||e.offsetParent===null&&getComputedStyle(e).position!=='fixed')return false;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return t===e||e.contains(t)}""",sel)
ok=True
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=chrome,args=['--no-sandbox','--disable-dev-shm-usage'])
    for vp,label in [({'width':1440,'height':900},'desktop'),({'width':390,'height':844},'phone')]:
        ctx=b.new_context(viewport=vp,accept_downloads=True);ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>document.body.classList.add('allpanes'))");pg=ctx.new_page();errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:errs.append('console:'+m.text) if m.type=='error' else None);pg.on('dialog',lambda d:d.accept('renamed'))
        pg.goto(url);pg.set_input_files('#file',photo);idle(pg);r={'view':label}
        # controls
        pg.locator('#modeSeg button[data-m=chaos]').click();r['mode_seg']=pg.eval_on_selector('#mode','e=>e.value')=='chaos';pg.locator('#modeSeg button[data-m=express]').click() if label=='desktop' else pg.evaluate("setMode('express')")
        pg.evaluate("e=>{const s=document.getElementById('gritR');s.value='3';s.dispatchEvent(new Event('input'))}",None);r['grit_slider']=pg.eval_on_selector('#grit','e=>e.value')=='320'
        t=time.time();pg.click('#spin');pg.wait_for_selector('.card canvas',timeout=60000);r['first_card_s']=round(time.time()-t,1);idle(pg);r['spin_s']=round(time.time()-t,1)
        r['dirs_unlocked']=pg.evaluate("recipes.map(x=>x.direction)")==[0,1,2,3,4,5]
        # direction lock: Warmth
        pg.locator('#dirs button').nth(2).click();r['lock_pressed']=pg.locator('#dirs button').nth(2).get_attribute('aria-pressed')=='true'
        pg.click('#spin');idle(pg);r['spin_locked_all_warmth']=pg.evaluate("recipes.every(x=>x.direction===2)")
        pg.locator('.card').nth(1).click();pg.locator('#traits label input').first.check();locked=pg.evaluate("JSON.stringify(recipes[selected].ops.find(o=>o.lock))")
        pg.click('#resand');idle(pg);r['resand_locked_all_warmth']=pg.evaluate("recipes.every(x=>x.direction===2)");r['trait_lock_kept']=pg.evaluate("l=>recipes.every(x=>x.ops.some(o=>JSON.stringify(o)===l))",locked)
        pg.reload();pg.wait_for_timeout(500);r['lock_survives_reload']=pg.locator('#dirs button').nth(2).get_attribute('aria-pressed')=='true'
        pg.set_input_files('#file',photo);idle(pg);pg.locator('#dirs button').nth(2).click();pg.click('#spin');idle(pg);r['unlock_back_to_six']=pg.evaluate("recipes.map(x=>x.direction)")==[0,1,2,3,4,5]
        # arrows
        pg.locator('.card').nth(0).click();pg.click('#nextFin');r['arrow_next']=pg.evaluate("selected")==1;pg.click('#prevFin');pg.click('#prevFin');r['arrow_wrap']=pg.evaluate("selected")==5
        # visible tap targets
        for s in ['#spin','#resand','#keepMain','#export','#uploadButton']:r['tap_'+s[1:]]=hit(pg,s)
        # export
        pg.evaluate("document.getElementById('exportSize').value='2048'")
        with pg.expect_download(timeout=120000):pg.click('#export')
        r['export']=pg.inner_text('#status').startswith('PNG ready')
        # keep + tile menu
        pg.fill('#formulaName','smoke '+label)
        with pg.expect_download(timeout=30000):pg.click('#keepMain')
        r['tile']=pg.locator('.signatureTile').count()==1;r['name_cleared']=pg.input_value('#formulaName')==''
        pg.locator('.signatureTile .dots').first.click();r['menu_items']=pg.locator('.menu button').count();pg.locator('.menu button',has_text='Rename').click();r['renamed']=pg.evaluate("library[0].name")=='renamed'
        pg.locator('.signatureTile .dots').first.click();pg.locator('.menu button',has_text='Transfer').click();idle(pg);r['transfer_from_menu']=pg.locator('.card canvas').count()==1
        # drawer reproduce
        pg.click('#gear');r['drawer_open']=pg.evaluate("document.getElementById('drawer').classList.contains('open')")
        pg.click('#vaultReplay');idle(pg);pg.wait_for_timeout(800);r['reproduce']=pg.inner_text('#status')=='Preview reproduction: SHA-256 MATCH'
        r['no_overflow']=not pg.evaluate("document.documentElement.scrollWidth>innerWidth")
        r['errors']=errs[:5]
        bad=[k for k,v in r.items() if v is False or (k=='errors' and v)]
        ok=ok and not bad;r['FAILED']=bad;print(json.dumps(r));ctx.close()
    b.close()
if len(sys.argv)<=4: sys.exit(0 if ok else 1)

# ---------- v0.21 text guard ----------
if len(sys.argv)>4:
    textimg=sys.argv[4];gok=True
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=chrome,args=['--no-sandbox','--disable-dev-shm-usage'])
        for vp,label in [({'width':1440,'height':900},'desktop'),({'width':390,'height':844},'phone')]:
            ctx=b.new_context(viewport=vp,accept_downloads=True);ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>document.body.classList.add('allpanes'))");pg=ctx.new_page();errs=[]
            pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:errs.append('console:'+m.text) if m.type=='error' else None)
            pg.goto(url);pg.evaluate("localStorage.clear()");pg.reload();pg.set_input_files('#file',textimg);idle(pg);r={'view':label+' guard'}
            r['guard_seg_tappable']=hit(pg,'#guardSeg button[data-g=crisp]')
            pg.locator('#guardSeg button[data-g=crisp]').click();pg.wait_for_function("guard.boxes.length>0",timeout=20000);r['boxes_found']=pg.evaluate("guard.boxes.length")
            t=time.time();pg.click('#spin');idle(pg);r['spin_s']=round(time.time()-t,1);r['batch_guard']=pg.evaluate("batchGuard&&batchGuard.mode")=='crisp'
            pg.locator('.card').nth(0).click();pg.click('#editBoxes');pg.wait_for_timeout(300);r['overlay_visible']=pg.evaluate("!document.getElementById('boxLayer').hidden")
            n0=pg.evaluate("guard.boxes.length");L=pg.locator('#boxLayer').bounding_box()
            r['hero_fits_view']=pg.evaluate("(()=>{const h=document.getElementById('hero').getBoundingClientRect(),v=document.getElementById('hero').parentElement.getBoundingClientRect();return h.bottom<=v.bottom+1&&h.right<=v.right+1})()")
            gx,gy=pg.evaluate("(()=>{for(let gy=.04;gy<.9;gy+=.03)for(let gx=.02;gx<.7;gx+=.03){if(!guard.boxes.some(b=>gx>=b[0]-.03&&gx<=b[0]+b[2]+.28&&gy>=b[1]-.05&&gy<=b[1]+b[3]+.03))return [gx,gy]}return [.02,.02]})()")
            pg.mouse.move(L['x']+L['width']*gx,L['y']+L['height']*gy);pg.mouse.down();pg.mouse.move(L['x']+L['width']*(gx+.22),L['y']+L['height']*(gy+.03),steps=5);pg.mouse.up()
            r['drew_box']=pg.evaluate("guard.boxes.length")==n0+1
            pg.locator('#boxLayer .gb .x').last.click();r['deleted_box']=pg.evaluate("guard.boxes.length")==n0
            pg.click('#applyGuard');idle(pg);r['applied']=pg.inner_text('#status').startswith('Text guard applied')
            pg.click('#editBoxes');pg.fill('#formulaName','guard '+label)
            with pg.expect_download(timeout=30000) as d:pg.click('#keepMain')
            f=json.load(open(d.value.path()));r['formula_has_guard']=f.get('guard',{}).get('mode')=='crisp' and len(f['guard']['boxes'])==n0
            pg.locator('#guardSeg button[data-g=off]').click();pg.reload();pg.wait_for_timeout(400);pg.set_input_files('#file',textimg);idle(pg)
            pg.click('#gear');pg.click('#vaultReplay');idle(pg);pg.wait_for_timeout(800);r['reproduce_with_guard']=pg.inner_text('#status')=='Preview reproduction: SHA-256 MATCH';r['guard_restored']=pg.evaluate("guard.mode")=='crisp'
            r['controls_not_squeezed']=pg.evaluate("(e=>!e.offsetParent||e.getBoundingClientRect().width>=200)(document.querySelector('#pressure'))")
            r['no_overflow']=not pg.evaluate("document.documentElement.scrollWidth>innerWidth");r['errors']=errs[:5]
            bad=[k for k,v in r.items() if v is False or (k=='errors' and v)];gok=gok and not bad;r['FAILED']=bad;print(json.dumps(r));ctx.close()
        b.close()
    sys.exit(0 if (ok and gok) else 1)
