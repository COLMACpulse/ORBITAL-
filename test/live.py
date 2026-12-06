# Live camera walk-through with Chrome's fake camera. Serve the repo on localhost first (python3 -m http.server).
# Usage: python3 test/live.py http://127.0.0.1:PORT/index.html /abs/photo.jpg /abs/clip.mjpeg [/path/chrome]
import sys,json,time
from playwright.sync_api import sync_playwright
P=sys.argv[2]
args=['--no-sandbox','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+sys.argv[3]]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=sys.argv[4] if len(sys.argv)>4 else None,args=args)
    for vp,name in [({'width':1440,'height':900},'desktop'),({'width':390,'height':844},'phone')]:
        ctx=b.new_context(viewport=vp,accept_downloads=True,permissions=['camera']);ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>document.body.classList.add('allpanes'))");pg=ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:errs.append('console:'+m.text) if m.type=='error' else None)
        pg.goto(sys.argv[1]);pg.evaluate("localStorage.clear()");pg.reload();r={'view':name}
        pg.set_input_files('#file',P);pg.wait_for_function("!busy",timeout=60000);pg.click('#spin');pg.wait_for_function("!busy",timeout=60000);pg.fill('#formulaName','liveTest')
        with pg.expect_download():pg.click('#keepMain')
        pg.locator('.signatureTile .dots').first.click();r['menu_has_live']=pg.locator('.menu button',has_text='Live camera').count()==1;pg.locator('.menu button',has_text='Live camera').click()
        pg.wait_for_function("live.shown>3",timeout=30000);pg.wait_for_timeout(3000);r['fps_fast']=pg.inner_text('#liveFps')
        r['painted']=pg.evaluate("(()=>{const c=document.getElementById('liveView'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0;for(let i=0;i<d.length;i+=40)s+=d[i];return s>1000})()")
        r['overlay_full']=pg.evaluate("(()=>{const r=document.getElementById('live').getBoundingClientRect();return r.width===innerWidth&&r.height===innerHeight})()")
        pg.screenshot(path=f'/home/claude/mv/live-{name}.png')
        pg.click('#liveSize');pg.wait_for_timeout(3000);r['fps_sharp']=pg.inner_text('#liveFps');pg.click('#liveSize')
        pg.click('#liveFlip');pg.wait_for_function("live.stream&&live.facing==='user'",timeout=10000);pg.wait_for_timeout(1500);r['flip_mirror']=pg.evaluate("document.getElementById('liveView').classList.contains('mirror')");r['still_running_after_flip']=pg.evaluate("live.shown")>0
        pg.click('#liveShutter');pg.wait_for_function("!busy&&document.querySelectorAll('.card canvas').length===1",timeout=60000)
        r['closed']=pg.evaluate("document.getElementById('live').hidden&&!live.stream");r['card']=pg.inner_text('.card h3');r['source']=pg.evaluate("source.width+'x'+source.height")
        r['exact_recipe']=pg.evaluate("JSON.stringify(canon(recipes[0]))===JSON.stringify(canon(library[0].recipe))");r['status']=pg.inner_text('#status')[:80]
        r['lineage']=pg.evaluate("trail.some(t=>t.type==='live-capture')")
        # escape closes
        pg.locator('.signatureTile .dots').first.click();pg.locator('.menu button',has_text='Live camera').click();pg.wait_for_function("live.shown>0",timeout=30000);pg.keyboard.press('Escape');pg.wait_for_timeout(300);r['escape_closes']=pg.evaluate("document.getElementById('live').hidden")
        r['errors']=errs[:5];bad=[k for k,v in r.items() if v is False or (k=='errors' and v)];r['FAILED']=bad;print(json.dumps(r));ctx.close()
    b.close()
