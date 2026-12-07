from playwright.sync_api import sync_playwright
import json
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page();page.set_default_timeout(5000)
 try:
  page.goto('http://127.0.0.1:8765/index.html',timeout=5000); print('navigation',page.title());print('secure',page.evaluate('isSecureContext'))
 except Exception as e: print('BLOCKED',str(e))
 b.close()
