from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 c=b.new_context(viewport={'width':393,'height':873},device_scale_factor=1,is_mobile=True,has_touch=True)
 page=c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:8770/projects/#architect-and-useless-001');page.locator('#architect-and-useless-001 a').click();page.goto(page.url+'?test=1')
 page.wait_for_function("document.documentElement.dataset.ready==='true' && document.getElementById('notice').textContent.includes('Rule 20 partial')")
 result=page.evaluate("""() => {
 const b=window.__BOOK,session={visibilityState:'visible'},ref={},source={cancel(){}},now=performance.now(),matrix=(x,y,z,n=1)=>{const t=Math.sqrt(1-n*n);return [n,-t,0,0,t,n,0,0,0,0,1,0,x,y,z,1]};
 let view={transform:{matrix:matrix(0,1.5,0)},emulatedPosition:false},hits=[];
 const f={session,getViewerPose:()=>view,getHitTestResults:()=>hits.map(m=>({getPose:()=>({transform:{matrix:m}})}))};
 b.renderer.setAnimationLoop(null);b.ground.begin(session,ref,source);b.statusMode('xr');b.processXR(now,f);
 const showing=e=>!e.hidden&&getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().height>0;
 const viewportLive=showing(document.getElementById('viewport')),scan=showing(document.getElementById('scan-aim')),notFake=!b.guide.visible&&document.getElementById('place').disabled;
 hits=[matrix(0,1,-2,0)];b.processXR(now+10,f);const wallIgnored=!b.guide.visible;
 hits=[matrix(0,0,-2,.82)];b.processXR(now+20,f);const hitVisible=b.guide.visible&&!document.getElementById('place').disabled&&!showing(document.getElementById('scan-aim')),actualHit=b.ground.candidate.point[2]===-2;
 const materialOK=b.guide.material.color.getHex()===0x93ff79&&b.guide.renderOrder===100&&!b.guide.material.depthWrite;
 hits=[];b.processXR(now+120,f);const dropout=b.guide.visible;b.processXR(now+421,f);const expired=!b.guide.visible&&document.getElementById('place').disabled;
 hits=[matrix(0,0,-2,.82)];b.processXR(performance.now(),f);document.getElementById('place').click();b.processXR(performance.now(),f);
 const placed=b.ground.placed&&b.group.visible&&!b.guide.visible&&showing(document.querySelector('.book-size-control'))&&!document.getElementById('width').disabled;
 document.getElementById('reposition').click();const reset=!b.ground.placed&&showing(document.getElementById('scan-aim'))&&!b.guide.visible;
 b.processXR(performance.now(),f);view={...view,emulatedPosition:true};b.processXR(performance.now(),f);const lost=!b.guide.visible&&document.getElementById('place').disabled;
 return {viewportLive,scan,notFake,wallIgnored,hitVisible,actualHit,materialOK,dropout,expired,placed,reset,lost};
 }""")
 assert all(result.values()),result;assert not errors,errors
 print('Actual Suite route; XR viewport visible, separate scanning aim, wall rejected, genuine sloped hit shows bright placement circle, short dropouts retained, stale hit refused, controls restored after placing, reposition and tracking loss tested.')
 b.close()
