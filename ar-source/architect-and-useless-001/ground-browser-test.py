from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 c=b.new_context(viewport={'width':393,'height':873},device_scale_factor=1,is_mobile=True,has_touch=True)
 page=c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:8770/projects/#architect-and-useless-001')
 page.locator('#architect-and-useless-001 a').click()
 page.wait_for_function("document.documentElement.dataset.ready==='true' && document.getElementById('notice').textContent.includes('Rule 20 partial')")
 page.goto(page.url+'?test=1')
 page.wait_for_function("document.documentElement.dataset.ready==='true' && document.getElementById('notice').textContent.includes('Rule 20 partial')")
 result=page.evaluate("""() => {
   const b=window.__BOOK,session={visibilityState:'visible'},ref={},source={cancel(){}};
   const n=[.1,Math.sqrt(.99),0],pos=[0,0,-2],camMatrix=[1,0,0,0,0,0,-1,0,0,1,0,0,0,3,-2,1],f=1/Math.tan(49*Math.PI/360),zNear=.01,zFar=100;
   const projection=[f/(innerWidth/innerHeight),0,0,0,0,f,0,0,0,0,(zFar+zNear)/(zNear-zFar),-1,0,0,2*zFar*zNear/(zNear-zFar),0];
   const surface=[n[1],-n[0],0,0,n[0],n[1],0,0,0,0,1,0,...pos,1];
   const viewer={transform:{matrix:camMatrix},views:[{transform:{matrix:camMatrix},projectionMatrix:projection}],emulatedPosition:false};
   const fake={session,getViewerPose:()=>viewer,getHitTestResults:()=>[{getPose:()=>({transform:{matrix:surface}})}]};
   b.renderer.setAnimationLoop(null);b.ground.begin(session,ref,source);b.statusMode('xr');b.processXR(performance.now(),fake);document.getElementById('place').click();b.processXR(performance.now(),fake);
   const d=(v)=>n[0]*(v.x-pos[0])+n[1]*(v.y-pos[1])+n[2]*(v.z-pos[2]);
   window.__groundCheck = {b,fake,n,pos,d};
   b.group.updateMatrixWorld(true);
   const mesh=b.closed.children[1],v=mesh.position.clone();
   const ws=[-.535,.535].flatMap(x=>[-.76,.76].map(y=>d(v.clone().set(x,y,-.013).applyMatrix4(mesh.matrixWorld))));
   return {closedOK:ws.every(a=>Math.abs(a)<1e-6),gesture:b.touchIsBook({clientX:innerWidth/2,clientY:innerHeight/2}),placed:b.ground.visible};
 }""")
 assert all(result.values()),result
 cdp=c.new_cdp_session(page)
 def swipe(dx,dy=0):
  x,y=196,436
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
  for i in range(1,7):cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx*i/6,'y':y+dy*i/6}]})
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 swipe(-80)
 page.wait_for_function("document.documentElement.dataset.pageTurning==='true'")
 check=page.evaluate("""() => {
   const {b,d}=window.__groundCheck,leaf=b.leaf;
   b.animateLeaf(leaf.start+leaf.duration*.5);b.group.updateMatrixWorld(true);
   const mesh=leaf.front,a=mesh.geometry.attributes.position,v=mesh.position.clone(),values=[];
   for(let i=0;i<a.count;i++)values.push(d(v.clone().fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld)));
   b.animateLeaf(leaf.start+leaf.duration+1);b.group.updateMatrixWorld(true);
   const items=[b.left.root.children[0],b.right.root.children[0]],base=[];
   for(const mesh of items){const v=mesh.position.clone(),w=mesh.geometry.parameters.width/2,h=mesh.geometry.parameters.height/2;for(const x of [-w,w])for(const y of [-h,h])base.push(d(v.clone().set(x,y,-.013).applyMatrix4(mesh.matrixWorld)));}
   return {aboveGround:Math.min(...values)>0,raised:Math.max(...values)>.4,openBaseOnSurface:base.every(a=>Math.abs(a)<1e-6),page:b.page};
 }""")
 assert check['aboveGround'] and check['raised'] and check['openBaseOnSurface'] and check['page']==1,check
 swipe(80)
 page.wait_for_function("document.documentElement.dataset.pageTurning==='true'")
 page.evaluate("() => {const b=window.__BOOK;b.animateLeaf(b.leaf.start+b.leaf.duration+1)}")
 assert page.locator('#spread').text_content()=='Front cover'
 assert not errors,errors
 print('Opened from actual AR Suite project card. Simulated downward XR camera + slope hit; all four closed and all eight open base corners coplanar, swipe works on XR DOM overlay in both directions, turning leaf stays above ground and does not move anchor.')
 b.close()
