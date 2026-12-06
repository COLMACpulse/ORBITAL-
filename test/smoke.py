# Headless smoke test. Needs Playwright + Chrome. Usage: python3 test/smoke.py /abs/path/index.html /abs/path/photo.jpg
# Set executable_path below to your Chrome or Chromium.
import sys,time,json
from playwright.sync_api import sync_playwright
url='file://'+sys.argv[1];photo=sys.argv[2]
def wait_idle(pg,t=180000):pg.wait_for_timeout(150);pg.wait_for_function("!document.getElementById('spin').disabled",timeout=t)
def hit(pg,sel):return pg.evaluate("""s=>{const e=document.querySelector(s);e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return t===e||e.contains(t)}""",sel)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-dev-shm-usage'])
    for vp,label in [({'width':1280,'height':900},'desktop'),({'width':390,'height':844},'phone')]:
        for src in ['demo','photo']:
            ctx=b.new_context(viewport=vp,accept_downloads=True);pg=ctx.new_page();errs=[]
            pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:errs.append('console:'+m.text) if m.type=='error' else None)
            pg.on('dialog',lambda d:d.accept('renamed'))
            pg.goto(url)
            if src=='demo':pg.click('#demo')
            else:pg.set_input_files('#file',photo);wait_idle(pg)
            r={'view':label,'src':src,'quality':pg.eval_on_selector('#quality','e=>e.value')}
            t=time.time();pg.click('#spin');pg.wait_for_selector('.card canvas',timeout=60000);r['first_card_s']=round(time.time()-t,1)
            wait_idle(pg);r['spin_s']=round(time.time()-t,1);r['cards']=pg.locator('.card canvas').count()
            r['dirs']=pg.evaluate("recipes.map(x=>x.direction)");r['status']=pg.inner_text('#status')
            # lock first trait on stage of card 3
            pg.locator('.card').nth(2).click();pg.wait_for_timeout(300)
            r['traits_visible']=pg.locator('#traits label').count()>0 and hit(pg,'#traits label')
            pg.locator('#traits label input').first.check()
            locked=pg.evaluate("JSON.stringify(recipes[selected].ops.find(o=>o.lock))")
            pdir=pg.evaluate("recipes[selected].direction")
            t=time.time();pg.click('#resand');wait_idle(pg);r['resand_s']=round(time.time()-t,1)
            r['resand_dirs']=pg.evaluate("recipes.map(x=>x.direction)");r['parent_dir']=pdir
            r['lock_kept_all']=pg.evaluate("l=>recipes.every(x=>x.ops.some(o=>JSON.stringify(o)===l))",locked)
            for s in ['#spin','#resand','#export','#signatureKeep','#vaultReplay']:r['tap_'+s[1:]]=hit(pg,s)
            pg.evaluate("document.getElementById('exportSize').value='2048'")
            t=time.time()
            with pg.expect_download(timeout=120000) as d: pg.click('#export')
            r['export_s']=round(time.time()-t,1);r['export_status']=pg.inner_text('#status')
            pg.fill('#formulaName','smoke '+label)
            with pg.expect_download(timeout=30000) as d: pg.click('#signatureKeep')
            f=json.load(open(d.value.path()));r['keep_kb']=round(len(json.dumps(f))/1024,1);r['tiles']=pg.locator('.signatureTile').count()
            pg.click('#vaultReplay');wait_idle(pg);pg.wait_for_timeout(800);r['reproduce']=pg.inner_text('#status')
            pg.click('#signatureRename');pg.wait_for_timeout(300);r['renamed']=pg.evaluate("library[0].name")
            # reload: library persists
            pg.reload();pg.wait_for_timeout(600);r['tiles_after_reload']=pg.locator('.signatureTile').count()
            r['errors']=errs[:5];print(json.dumps(r));ctx.close()
    b.close()
