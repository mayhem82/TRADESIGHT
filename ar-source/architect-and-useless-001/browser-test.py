from playwright.sync_api import sync_playwright
from pathlib import Path
import json,os
book=json.loads(Path('public/book.json').read_text())
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or p.chromium.executable_path,headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 c=b.new_context(viewport={'width':393,'height':873},device_scale_factor=1,is_mobile=True,has_touch=True,permissions=['camera'])
 page=c.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:8769/');page.wait_for_function("document.documentElement.dataset.ready==='true' && document.getElementById('notice').textContent.includes('Rule 20 partial')",timeout=30000)
 page.screenshot(path='cover-phone.png')
 assert page.locator('#spread').text_content()=='Front cover';assert page.locator('#previous').is_disabled()
 # All 36 SVGs decode, all 36 reader contents match the source byte-for-byte.
 decoded=page.evaluate('''async () => {const b=await (await fetch('./book.json')).json();return await Promise.all(b.spreads.map(async p=>{let i=new Image();i.src=p.image;await i.decode();return [p.number,i.naturalWidth,i.naturalHeight]}))}''')
 assert len(decoded)==36 and all(w==900 and h==1000 for _,w,h in decoded)
 page.locator('#next').click();page.wait_for_function("document.getElementById('spread').textContent==='Story page 1 / 36' && document.documentElement.dataset.pageTurning==='false'");assert page.locator('#spread').text_content()=='Story page 1 / 36';page.screenshot(path='spread-phone.png')
 page.locator('#next').click();page.wait_for_function("document.documentElement.dataset.pageTurning==='true'");page.wait_for_timeout(240);page.screenshot(path='page-turn-phone.png');page.wait_for_function("document.getElementById('spread').textContent==='Story page 2 / 36'")
 page.locator('#previous').click();page.wait_for_function("document.documentElement.dataset.pageTurning==='true'");page.wait_for_function("document.getElementById('spread').textContent==='Story page 1 / 36'")
 page.locator('#settings summary').click()
 for i in range(36):
  assert page.locator('#spread').text_content()==f'Story page {i+1} / 36'
  page.locator('#reader').click()
  assert page.locator('#read-content section').first.locator('h2').text_content()==book['spreads'][i]['heading']
  assert page.locator('#read-content section').first.locator('div').text_content()==book['spreads'][i]['text']
  assert page.locator('#read-content img').get_attribute('src')==book['spreads'][i]['image']
  page.locator('#close-reader').click()
  page.locator('#next').click()
  expected=f'Story page {i+2} / 36' if i<35 else 'Back cover'
  page.wait_for_function("(s)=>document.getElementById('spread').textContent===s && document.documentElement.dataset.pageTurning==='false'",arg=expected)
 assert page.locator('#spread').text_content()=='Back cover';assert page.locator('#next').is_disabled()
 page.locator('#settings summary').click()
 if page.locator('#ar').is_enabled():
  page.locator('#ar').click()
  page.wait_for_function("document.getElementById('message').textContent.includes('could not start')",timeout=15000)
  assert page.locator('#mode').text_content()=='Book preview'
 page.locator('#camera-mode').click();page.wait_for_function("document.getElementById('mode').textContent.includes('screen-relative')",timeout=15000);assert page.locator('#camera').evaluate('v=>!!v.srcObject && v.videoWidth>0')
 page.locator('#exit').click();assert page.locator('#mode').text_content()=='Book preview';assert page.locator('#camera').evaluate('v=>v.srcObject===null')
 assert not errors,errors
 print('All 36 authored text-and-picture spreads, exact reader text, illustration decoding, front/back, failed immersion recovery, and simulated camera launch/release passed.')
 b.close()
