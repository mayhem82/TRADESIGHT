from playwright.sync_api import sync_playwright
import os,time
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 c=b.new_context(viewport={'width':393,'height':873},device_scale_factor=1,is_mobile=True,has_touch=True,reduced_motion='reduce')
 page=c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:8770/projects/#architect-and-useless-001')
 page.locator('#architect-and-useless-001 a').click()
 page.goto(page.url+'?test=1')
 page.wait_for_function("document.documentElement.dataset.ready==='true' && document.getElementById('notice').textContent.includes('Rule 20 partial')")
 assert page.locator('#page-speed').input_value()=='2.4'
 cdp=c.new_cdp_session(page)
 def swipe(dx):
  x,y=page.evaluate("() => { const t=document.getElementById('mode').getBoundingClientRect().bottom,b=document.getElementById('controls').getBoundingClientRect().top;return [innerWidth/2,(t+b)/2] }")
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
  for i in range(1,6):cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+i*dx/5,'y':y}]})
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 swipe(-80)
 page.wait_for_function("document.documentElement.dataset.pageTurning==='true'")
 assert page.evaluate("window.__BOOK.leaf.duration")==2880
 page.wait_for_timeout(1000)
 assert page.locator('#spread').text_content()=='Front cover'
 assert page.locator('#next').is_disabled()
 page.wait_for_function("document.getElementById('spread').textContent==='Story page 1 / 36'")
 swipe(-80)
 page.wait_for_function("document.documentElement.dataset.pageTurning==='true'")
 assert page.evaluate("window.__BOOK.leaf.duration")==2400
 page.wait_for_timeout(1000)
 assert page.locator('#spread').text_content()=='Story page 1 / 36'
 page.wait_for_function("document.getElementById('spread').textContent==='Story page 2 / 36'")
 page.locator('#settings summary').click()
 page.locator('#page-speed').evaluate("(e)=>{e.value='4';e.dispatchEvent(new Event('input',{bubbles:true}))}")
 assert page.locator('#page-speed-val').text_content()=='4.0 s'
 page.locator('#settings summary').click()
 swipe(80)
 page.wait_for_function("document.documentElement.dataset.pageTurning==='true'")
 assert page.evaluate("window.__BOOK.leaf.duration")==4000
 page.wait_for_timeout(1600)
 assert page.locator('#spread').text_content()=='Story page 2 / 36'
 page.wait_for_function("document.getElementById('spread').textContent==='Story page 1 / 36'")
 assert not errors,errors
 print('Opened via Suite. Actual touch swipes: cover 2.88s, page 2.4s, selected 4s reverse; no 160ms reduced-motion override; repeat-turn controls disabled while turning.')
 b.close()
