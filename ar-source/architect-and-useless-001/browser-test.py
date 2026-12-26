from playwright.sync_api import sync_playwright
from pathlib import Path
import json,os
book=json.loads(Path('public/book.json').read_text())
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 c=b.new_context(viewport={'width':393,'height':873},device_scale_factor=1,is_mobile=True,has_touch=True,permissions=['camera'])
 page=c.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script("""(() => {const original=CanvasRenderingContext2D.prototype.fillText,records=[],seen=new WeakMap();window.__printed=records;CanvasRenderingContext2D.prototype.fillText=function(t,x,y,...rest){let a=seen.get(this.canvas);if(!a){a=[];seen.set(this.canvas,a);records.push(a)}a.push(String(t));return original.call(this,t,x,y,...rest)}})();""")
 page.goto('http://127.0.0.1:8769/?test=1');page.wait_for_function("document.documentElement.dataset.ready==='true' && document.getElementById('notice').textContent.includes('Rule 20 partial')",timeout=30000)
 page.screenshot(path='cover-phone.png')
 assert page.locator('#spread').text_content()=='Front cover';assert page.locator('#previous').is_disabled()
 # All 36 illustrations decode, all 36 reader contents match the source byte-for-byte.
 decoded=page.evaluate('''async () => {const b=await (await fetch('./book.json')).json();return await Promise.all(b.spreads.map(async p=>{let i=new Image();i.src=p.image;await i.decode();return [p.number,i.naturalWidth,i.naturalHeight]}))}''')
 assert len(decoded)==36 and all(w==508 and h==764 for _,w,h in decoded)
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
 import re
 rows=page.evaluate('window.__printed')
 norm=lambda t: ' '.join(t.split())
 actual={norm(' '.join(row[1:])) for row in rows}
 for sp in book['spreads']:
  expected=norm(sp['heading']+' '+re.sub(r'\*\*([^*]+)\*\*|\*([^*]+)\*',lambda m:m.group(1) or m.group(2),sp['text']))
  assert expected in actual, f"Unprinted story page {sp['number']}"
 assert not any('Full original text in Read full spread' in row for row in rows)
 print('All 36 full written pages painted on 3D page textures, no text fallback.')

 page.locator('#settings summary').click()
 if page.locator('#ar').is_enabled():
  page.locator('#ar').click()
  page.wait_for_function("document.getElementById('message').textContent.includes('could not start')",timeout=15000)
  assert page.locator('#mode').text_content()=='Book preview · camera-free'
 # Verify the camera-free fallback cannot be mistaken for an AR session.
 assert page.locator('#mode').text_content()=='Book preview · camera-free'
 assert page.locator('#camera-mode').count()==0
 # Use a physical touch gesture via the mobile Chromium input protocol, not a click.
 cdp=c.new_cdp_session(page)
 def swipe(x,y,dx,dy=0):
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
  for i in range(1,6):
   cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+i*dx/5,'y':y+i*dy/5}]})
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 coords=page.evaluate("""() => { const t=document.getElementById('mode').getBoundingClientRect().bottom,b=document.getElementById('controls').getBoundingClientRect().top;return [innerWidth/2,(t+b)/2] }""")
 swipe(*coords,90)
 page.wait_for_function("document.getElementById('spread').textContent==='Story page 36 / 36'")
 swipe(*coords,-90)
 page.wait_for_function("document.getElementById('spread').textContent==='Back cover'")
 swipe(*coords,0,120)
 page.wait_for_timeout(300)
 assert page.locator('#spread').text_content()=='Back cover'
 # Exercise the real page app's grounding integration with simulated WebXR frames.
 result=page.evaluate("""() => {
   const b=window.__BOOK,session={visibilityState:'visible'},ref={},source={cancel(){}},time=performance.now();
   const matrix=(x,y,z,n=1)=>[1,0,0,0,0,n,0,0,0,0,1,0,x,y,z,1];
   let camera=matrix(0,1.5,0),hits=[matrix(1,1,-2,0)],emulated=false;
   const fake={session,getViewerPose:()=>({transform:{matrix:camera},emulatedPosition:emulated}),getHitTestResults:()=>hits.map(matrix=>({getPose:()=>({transform:{matrix}})}))};
   b.renderer.setAnimationLoop(null);b.ground.begin(session,ref,source);b.statusMode('xr');b.processXR(time,fake);
   const wallIgnored=document.getElementById('place').disabled&&!b.guide.visible;
   hits=[matrix(0,0,-2)];b.processXR(performance.now(),fake);document.getElementById('place').click();b.processXR(performance.now(),fake);
   b.group.updateMatrixWorld(true);
   const baseline=b.group.matrixWorld.elements.slice(),up=b.visual.matrixWorld.elements[9]>0;
   const p=b.closed.children[1];p.updateMatrixWorld(true);const v=p.position.clone().set(0,0,-.013).applyMatrix4(p.matrixWorld);
   camera=matrix(8,2.4,9);hits=[matrix(10,3,10)];b.processXR(performance.now(),fake);b.group.updateMatrixWorld(true);
   const fixed=baseline.every((v,i)=>Math.abs(v-b.group.matrixWorld.elements[i])<1e-7);
   emulated=true;b.processXR(performance.now(),fake);const hidden=!b.group.visible&&b.ground.placed;
   emulated=false;b.processXR(performance.now(),fake);const recovered=b.group.visible;
   document.getElementById('reposition').click();const reset=!b.ground.placed&&!b.group.visible;
   return {wallIgnored,up,bottomY:v.y,fixed,hidden,recovered,reset};
 }""")
 assert result['wallIgnored'] and result['up'] and abs(result['bottomY'])<1e-7 and result['fixed'] and result['hidden'] and result['recovered'] and result['reset'], result
 print('Mobile touch forward/reverse, vertical swipe ignored; simulated WebXR ground filtering, flat cover bottom contact, stable camera-independent transform, tracking loss/recovery, and reposition passed.')
 assert not errors,errors
 print('All 36 authored text-and-picture spreads, exact reader text, illustration decoding, front/back, and failed immersion recovery passed.')
 b.close()
