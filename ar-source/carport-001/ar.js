// Ground-tracked, metre-scale WebXR placement. Native Scene Viewer is a second route.
export function setupAR({THREE,renderer,scene,camera,controls,machine,contents,floor,setRunning,isRunning}){
 const panel=document.createElement('section');panel.id='ar-panel';panel.className='note';
 panel.innerHTML='<h2 style="margin:0 0 8px">Carport in your yard</h2><p>Full size: 6 x 6 m. Place the marker on the laneway surface beside the top corner timber post, then align the gate opening. Both options use this same reference.</p><div class="downloads"><button id="ar-start" disabled>Checking AR…</button></div><p id="ar-status" role="status">Checking this browser.</p><small>Use Chrome on an AR-supported Android phone. Ground tracking needs a clear, textured surface. Placement is a visual guide, not a survey.</small>';
 document.getElementById('viewer').before(panel);
 const button=panel.querySelector('#ar-start'),status=panel.querySelector('#ar-status');
 const overlay=document.createElement('div');overlay.id='ar-overlay';overlay.hidden=true;
 overlay.style.cssText='position:fixed;inset:0;z-index:9999;pointer-events:none;display:none;flex-direction:column;justify-content:space-between;padding:16px;color:white;font:16px Arial';
 overlay.innerHTML='<div style="background:#19332bd9;border-radius:10px;padding:12px;pointer-events:auto"><b>Carport · 6 x 6 m</b><p id="ar-hint" style="margin:6px 0">Move the phone slowly to find the ground.</p></div><div style="display:flex;gap:8px;flex-wrap:wrap;pointer-events:auto"><button id="ar-place">Place here</button><button id="ar-turn">Turn 15°</button><button id="ar-move">Move again</button><button id="ar-pause">Pause gate</button><button id="ar-exit">Exit AR</button></div>';
 document.body.append(overlay);const hint=overlay.querySelector('#ar-hint');
 overlay.addEventListener('beforexrselect',e=>{if(e.target.closest('button,a'))e.preventDefault();});
 let active=false,supported=false,placed=false,session=null,hitSource=null,hitReady=false,yaw=0,error='';
 const reticle=new THREE.Mesh(new THREE.RingGeometry(.12,.16,48).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x36eea2,side:THREE.DoubleSide}));reticle.matrixAutoUpdate=false;reticle.visible=false;scene.add(reticle);
 const controller=renderer.xr.getController(0);scene.add(controller);
 function message(text){if(hint.textContent!==text)hint.textContent=text;}
 function restore(){
  active=false;placed=false;hitReady=false;hitSource?.cancel();hitSource=null;session=null;reticle.visible=false;
  machine.visible=true;machine.scale.setScalar(1);machine.position.set(0,0,0);machine.rotation.set(0,0,0);contents.position.set(0,0,0);floor.visible=true;controls.enabled=true;
  camera.near=.02;camera.far=100;camera.updateProjectionMatrix();renderer.setClearColor(0xeef2ef,1);overlay.hidden=true;overlay.style.display='none';setTimeout(()=>window.dispatchEvent(new Event('resize')),0);button.disabled=!supported;button.textContent='Place in AR';
 }
 function place(){if(!active||!reticle.visible)return;machine.position.setFromMatrixPosition(reticle.matrix);machine.rotation.y=yaw;machine.visible=true;placed=true;reticle.visible=false;message('Placed at full size. Walk around it; use Turn or Move again.');}
 controller.addEventListener('select',place);overlay.querySelector('#ar-place').onclick=place;
 overlay.querySelector('#ar-turn').onclick=()=>{yaw+=Math.PI/12;machine.rotation.y=yaw;};
 overlay.querySelector('#ar-move').onclick=()=>{placed=false;message('Find a new ground position, then tap the marker.');};
 overlay.querySelector('#ar-pause').onclick=e=>{setRunning(!isRunning());e.target.textContent=isRunning()?'Pause gate':'Cycle gate';};
 overlay.querySelector('#ar-exit').onclick=()=>session?.end();
 async function enter(){
  if(window.top!==window){window.top.location.href=location.href.split('#')[0]+'#ar';return;}
  if(!supported){status.textContent='This browser cannot start tracked AR. Open this link in Chrome on your AR-supported Android phone.';return;}
  error='';button.disabled=true;
  try{
   session=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['hit-test'],optionalFeatures:['dom-overlay'],domOverlay:{root:overlay}});
   session.addEventListener('end',restore,{once:true});active=true;placed=false;yaw=0;overlay.hidden=false;overlay.style.display='flex';floor.visible=false;controls.enabled=false;
   contents.position.set(0,0,0);machine.scale.setScalar(1);machine.position.set(0,0,0);machine.rotation.set(0,0,0);machine.visible=false;camera.near=.01;camera.far=50;camera.updateProjectionMatrix();renderer.setClearColor(0,0);
   renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');await renderer.xr.setSession(session);
   const space=await session.requestReferenceSpace('viewer');hitSource=await session.requestHitTestSource({space});hitReady=true;setRunning(true);overlay.querySelector('#ar-pause').textContent='Pause gate';message('Move the phone slowly over the ground. Tap the green marker to place.');
  }catch(e){error=e.message||String(e);if(session)await session.end().catch(()=>{});else restore();status.textContent='AR did not start: '+error+'';}
 }
 button.onclick=enter;
 async function check(){
  try{supported=!!(window.isSecureContext&&navigator.xr&&await navigator.xr.isSessionSupported('immersive-ar'));}catch{supported=false;}
  if(window.top!==window){button.disabled=false;button.textContent='Open AR full screen';status.textContent='AR opens in a full-screen browser page.';}
  else{button.disabled=!supported;button.textContent=supported?'Place in AR':'Browser AR unavailable';status.textContent=supported?'Ready. Camera permission is requested when you tap Place in AR.':'Open in Chrome on an AR-supported Android phone.';}
  if(location.hash==='#ar')panel.scrollIntoView({block:'start'});
 }
 check();
 return {enter,isActive:()=>active,update(frame){
  if(!active||!frame||!hitReady||placed)return;const hits=frame.getHitTestResults(hitSource);reticle.visible=false;
  if(hits.length){const pose=hits[0].getPose(renderer.xr.getReferenceSpace());if(pose&&pose.transform.matrix[5]>.75){reticle.matrix.fromArray(pose.transform.matrix);reticle.visible=true;message('Tap the green marker or Place here. The full-size gate will cycle.');}}
  if(!reticle.visible)message('Move slowly to find a flat patch of ground.');
 },getState:()=>({supported,active,placed,hitReady,error,scale:machine.scale.x,unitsWhenActive:'metres',fullSize:true})};
}
