from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 c=b.new_context(viewport={'width':393,'height':873},device_scale_factor=1,is_mobile=True,has_touch=True)
 page=c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:8770/projects/#architect-and-useless-001');page.locator('#architect-and-useless-001 a').click();page.goto(page.url+'?test=1')
 page.wait_for_function("document.documentElement.dataset.ready==='true' && document.getElementById('notice').textContent.includes('Rule 20 partial')")
 assert page.locator('#width').is_visible() and not page.locator('#settings').get_attribute('open')
 assert page.locator('#width').input_value()=='100';assert page.locator('#width-val').text_content()=='100% · 2.80 m'
 # Real touch slider operation in preview.
 bb=page.locator('#width').bounding_box();cdp=c.new_cdp_session(page)
 x=bb['x']+bb['width']*.62;y=bb['y']+bb['height']/2
 cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]});cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 assert int(page.locator('#width').input_value())!=100
 page.wait_for_timeout(100)
 result=page.evaluate("""() => {
 const b=window.__BOOK,session={visibilityState:'visible'},ref={},source={cancel(){}},n=[.1,Math.sqrt(.99),0],pos=[0,0,-2];
 const viewer={transform:{matrix:[1,0,0,0,0,0,-1,0,0,1,0,0,0,3,-2,1]},emulatedPosition:false};
 const surface=[n[1],-n[0],0,0,n[0],n[1],0,0,0,0,1,0,...pos,1];
 const fake={session,getViewerPose:()=>viewer,getHitTestResults:()=>[{getPose:()=>({transform:{matrix:surface}})}]};
 b.renderer.setAnimationLoop(null);b.ground.begin(session,ref,source);b.statusMode('xr');b.processXR(performance.now(),fake);document.getElementById('place').click();b.processXR(performance.now(),fake);
 const width=document.getElementById('width'),d=v=>n[0]*(v.x-pos[0])+n[1]*(v.y-pos[1])+n[2]*(v.z-pos[2]),origin=b.group.position.toArray(),scale=[];
 for(const pct of [10,37,100,243,500]){
  width.value=pct;width.dispatchEvent(new Event('input',{bubbles:true}));b.processXR(performance.now(),fake);b.group.updateMatrixWorld(true);
  const mesh=b.closed.children[1],v=mesh.position.clone(),contacts=[-.535,.535].flatMap(x=>[-.76,.76].map(y=>d(v.clone().set(x,y,-.013).applyMatrix4(mesh.matrixWorld))));
  scale.push({pct,scale:b.group.scale.x,anchorFixed:origin.every((x,i)=>Math.abs(x-b.group.position.toArray()[i])<1e-8),baseOnSurface:contacts.every(x=>Math.abs(x)<1e-6),shown:document.getElementById('width-val').textContent});
 }
 return scale;
 }""")
 assert all(x['anchorFixed'] and x['baseOnSurface'] for x in result), result
 assert all(abs(x['scale']/result[2]['scale']-x['pct']/100)<1e-6 for x in result),result
 assert result[0]['shown']=='10% · 0.28 m' and result[-1]['shown']=='500% · 14.00 m',result
 assert not errors,errors
 print('Suite route, visible mobile touch slider, five distinct in-between scales, fixed ground anchor and base contact all passed.')
 b.close()
