import * as T from 'three';
import {LitterField,loadLitterTextures,groundTexture} from './litter.js?v=litter-1';
import {boundedCount,TYPES} from './litter-data.js';
import {readSettings,writeSettings} from './settings.js?v=litter-1';
import {ViewControls} from './view-controls.js?v=litter-1';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const $=id=>document.getElementById(id),prefs=readSettings();
const state={ready:false,supported:false,starting:false,session:null,reference:null,hitSource:null,candidate:null,placed:false,tracking:false,anchor:null,anchorPending:false,anchorBusy:false,epoch:0};
let renderer,scene,camera,plant,overlay,floor,reticle,cutoffGuide,viewControls,lastTime=null,lastCamera=null,lastView=null,lastProjection=null;
let amount=prefs.amount,fieldSeed=prefs.fieldSeed,spacing=prefs.spacing,previewZoom=1;

let litterType=prefs.litterType,plantTransparency=prefs.plantTransparency,exposureEV=prefs.exposureEV,travelExponent=prefs.travelExponent,startHeight=prefs.startHeight;
let groundMethod=prefs.groundMethod,groundDistance=prefs.groundDistance,cutoffEnabled=prefs.cutoffEnabled,cutoffOffset=0,showCutoffGuide=false;
let showRuler=prefs.showRuler;
let position=new T.Vector3(),plantOffset=new T.Vector3(),yaw=0,plantYaw=0,stickTarget='flower',stickMove=[0,0],stickTurn=[0,0],groupMoved=false;
let surfaceRay=null,surfaceTap=null,drag=null,previewYaw=.34,lastSyncKey='';
const cameraPoint=new T.Vector3();
const pads=[],UP=new T.Vector3(0,1,0),cutoffPlane=new T.Plane(UP.clone(),0),savedSize=new T.Vector2();
const note=text=>{if($('status').textContent!==text)$('status').textContent=text;};
const track=text=>{if($('tracking').textContent!==text)$('tracking').textContent=text;};
const factor=()=>2**travelExponent,pretty=v=>Number(v.toFixed(2))+'×';

function savePreferences(){
 const saved=writeSettings({version:1,litterType,amount,fieldSeed,spacing,plantTransparency,exposureEV,travelExponent,startHeight,groundMethod,groundDistance,cutoffEnabled,showRuler});
 $('settings-status').textContent=saved?'Settings saved on this device. Choose a new ground spot each AR session.':'Settings apply now, but this browser could not save them.';
}
function canView(){return state.ready&&!state.starting&&(!state.session||(state.placed&&state.tracking&&overlay.visible));}
function sync(){
 viewControls?.sync();const active=!!state.session,allowed=canView();
 document.documentElement.classList.toggle('tracking-lost',active&&!state.tracking);document.documentElement.classList.toggle('ar-placed',active&&state.placed);
 const key=[active,allowed,state.ready,state.supported,state.starting,state.placed,state.tracking,!!state.candidate,groundMethod,stickTarget,$('panel').hidden,viewControls?.clean].join('|');
 if(key===lastSyncKey)return;lastSyncKey=key;
 $('start').disabled=!state.ready||!state.supported||active||state.starting;
 $('litter-type').disabled=!state.ready||state.starting;
 $('placement').hidden=!active;$('placed-controls').hidden=!active||!state.placed;
 $('toggle-panel').hidden=!active;$('exit').hidden=!active;$('aim').hidden=!active||state.placed;
 $('ground-method').value=groundMethod;$('ground-method').disabled=state.placed;
 $('ground-method').querySelector('[value=detected]').disabled=active&&!state.hitSource;
 $('ground-distance-wrap').hidden=groundMethod!=='manual';
 $('place').disabled=!state.tracking||(!state.placed&&!state.candidate);
 $('place').textContent=state.placed?'Choose ground spot again':groundMethod==='detected'?'Place field at ground marker':'Place field at centre of view';
 $('quick-place').hidden=!active||state.placed||!$('panel').hidden;$('quick-place').disabled=!state.tracking||!state.candidate;$('quick-place').textContent=$('place').textContent;
 const sticks=active&&state.placed&&state.tracking&&!viewControls?.clean;$('joystick-controls').hidden=!sticks;
 for(const pad of pads)pad.element.setAttribute('aria-disabled',String(!sticks));
 $('target-flower').setAttribute('aria-pressed',String(stickTarget==='flower'));$('target-all').setAttribute('aria-pressed',String(stickTarget==='all'));
 $('move-label').textContent=stickTarget==='flower'?'Move litter':'Move litter + level';
 if(plant)plant.guide.visible=!viewControls?.clean&&active&&state.tracking&&!state.placed&&!!state.candidate;
}
function appearanceUI(){
 $('model-exposure').value=exposureEV;$('model-exposure-value').textContent=(exposureEV>0?'+':'')+exposureEV.toFixed(1)+' EV';
 $('plant-transparency').value=plantTransparency;$('plant-transparency-value').textContent=Math.round(plantTransparency)+'%';
 if(renderer)renderer.toneMappingExposure=.9*2**exposureEV;
 if(plant){plant.visual.scale.setScalar(1);plant.guide.scale.setScalar(1);plant.setOpacity(1-plantTransparency/100);}
}
function movementUI(){const f=factor();$('travel-speed').value=travelExponent;$('travel-speed-value').textContent=pretty(f);$('travel-speed-metric').textContent=Number((.025*f).toPrecision(3))+' m/s';}
function heightUI(){$('start-height').value=startHeight*100;$('start-height-value').textContent=Number((startHeight*100).toFixed(1))+' cm';applyPlantAlignment();}
function distanceUI(){$('ground-distance').value=groundDistance*100;$('ground-distance-value').textContent=Math.round(groundDistance*100)+' cm';}
function rulerUI(){$('show-ruler').checked=showRuler;if(plant)plant.ruler.visible=showRuler;}
function applyPlantAlignment(){if(plant){plant.root.position.copy(plantOffset);plant.root.position.y+=startHeight;plant.root.rotation.y=plantYaw;}}
function centrePlant(){zeroSticks();plantOffset.set(0,0,0);plantYaw=0;applyPlantAlignment();}
function applyCutoff(){
 if(!overlay)return;cutoffGuide.scale.setScalar(plant?plant.bounds.radius/.12:1);cutoffPlane.constant=-(overlay.position.y+cutoffOffset);cutoffGuide.position.y=cutoffOffset;cutoffGuide.visible=showCutoffGuide&&cutoffEnabled&&!viewControls?.clean;
}
function cutoffUI(){
 $('cutoff-height').value=cutoffOffset*100;$('cutoff-height-value').textContent=Number((cutoffOffset*100).toFixed(1))+' cm';$('cutoff-enabled').checked=cutoffEnabled;$('cutoff-guide').checked=showCutoffGuide;
 plant?.setClipping(cutoffEnabled?[cutoffPlane]:[]);applyCutoff();
}
function fieldUI(){
 $('plant-count').value=amount;$('plant-count-number').value=amount;$('plant-count-value').textContent=amount+' pieces';
 $('spacing').value=spacing;$('spacing-value').textContent=Number(spacing.toFixed(2))+'×';
 for(const b of document.querySelectorAll('[data-amount]'))b.setAttribute('aria-pressed',String(Number(b.dataset.amount)===amount));
}
function configureField(){zeroSticks();buildPlant();fieldUI();sync();savePreferences();note(amount+' pieces at 1:1 size. Ground placement is preserved.');}
function buildPlant(){
 if(plant){overlay.remove(plant.root);plant.dispose();}
 plant=new LitterField({count:amount,seed:fieldSeed,type:litterType,spread:spacing});overlay.add(plant.root);applyPlantAlignment();rulerUI();appearanceUI();cutoffUI();
 if(floor){const r=plant.bounds.radius+.25;floor.children[0].geometry.dispose();floor.children[0].geometry=new T.CircleGeometry(r,96);floor.children[1].geometry.dispose();floor.children[1].geometry=new T.RingGeometry(r,r+.005,96);groundTexture().repeat.set(r*2,r*2);}
 lastSyncKey='';
}
function chooseType(value){
 if(value!=='mixed'&&!TYPES[value])return;litterType=value;buildPlant();
 $('litter-type').value=value;sync();savePreferences();note('Litter selection updated at real-world size.');
}
function discardAnchor(){try{state.anchor?.delete();}catch{}state.anchor=null;state.anchorPending=false;}
function zeroSticks(){
 stickMove=[0,0];stickTurn=[0,0];
 for(const pad of pads){pad.pointer=null;pad.knob.style.transform='';pad.element.setAttribute('aria-valuetext','Centred');}
 if(groupMoved&&state.session&&state.placed){state.anchorPending=true;if(surfaceRay){const d=position.clone().sub(surfaceRay.origin);groundDistance=clamp(d.length(),.2,5);surfaceRay.direction.copy(d.normalize());distanceUI();savePreferences();}}
 groupMoved=false;
}
function beginStick(){if(stickTarget==='all'&&!groupMoved){position.copy(overlay.position);discardAnchor();state.epoch++;groupMoved=true;}sync();}
function moveWithSticks(dt){
 if(!state.session||!state.placed||!state.tracking||!lastCamera)return;
 if(!stickMove.some(Boolean)&&!stickTurn.some(Boolean))return;
 const right=new T.Vector3(lastCamera[0],0,lastCamera[2]).normalize(),near=new T.Vector3(lastCamera[8],0,lastCamera[10]).normalize();if(near.lengthSq()<.001)near.set(0,0,1);
 const delta=right.multiplyScalar(stickMove[0]).addScaledVector(near,stickMove[1]).multiplyScalar(.025*dt*factor());delta.y=-stickTurn[1]*.025*dt*factor();
 if(stickTarget==='flower'){delta.applyAxisAngle(UP,-yaw);plantOffset.add(delta);plantOffset.clampScalar(-2,2);plantYaw-=stickTurn[0]*.45*dt;applyPlantAlignment();}
 else{position.add(delta);yaw-=stickTurn[0]*.45*dt;overlay.position.copy(position);overlay.rotation.y=yaw;}
}
function bindStick(id,assign){
 const element=$(id+'-stick'),knob=$(id+'-knob'),pad={element,knob,pointer:null};pads.push(pad);
 const input=e=>{const b=element.getBoundingClientRect();let x=(e.clientX-b.x-b.width/2)/(b.width*.34),y=(e.clientY-b.y-b.height/2)/(b.height*.34),n=Math.max(1,Math.hypot(x,y));x/=n;y/=n;if(Math.hypot(x,y)<.12)x=y=0;assign([x,y]);knob.style.transform=`translate(${x*28}px,${y*28}px)`;element.setAttribute('aria-valuetext',`${Math.round(x*100)}, ${Math.round(y*100)}`);};
 element.onpointerdown=e=>{if(element.getAttribute('aria-disabled')==='true'||pad.pointer!==null)return;e.preventDefault();beginStick();pad.pointer=e.pointerId;element.setPointerCapture(e.pointerId);input(e);};
 element.onpointermove=e=>{if(e.pointerId===pad.pointer){e.preventDefault();input(e);}};
 for(const type of ['pointerup','pointercancel','lostpointercapture'])element.addEventListener(type,e=>{if(e.pointerId===pad.pointer){pad.pointer=null;assign([0,0]);knob.style.transform='';element.setAttribute('aria-valuetext','Centred');if(pads.every(p=>p.pointer===null))zeroSticks();}});
 element.onkeydown=e=>{if(element.getAttribute('aria-disabled')==='true'||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();beginStick();assign([e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0]);moveWithSticks(.08);zeroSticks();};
}
function viewRay(x=0,y=0){
 if(!lastView||!lastProjection)return null;const world=new T.Matrix4().fromArray(lastView),inverse=new T.Matrix4().fromArray(lastProjection).invert();
 return{origin:new T.Vector3().setFromMatrixPosition(world),direction:new T.Vector3(x,y,.5).applyMatrix4(inverse).normalize().transformDirection(world)};
}
const rayPoint=ray=>ray.origin.clone().addScaledVector(ray.direction,groundDistance);
function tapGround(e){
 if(!state.session||state.placed||!state.tracking)return;if(groundMethod==='detected'){place();return;}
 const r=renderer.domElement.getBoundingClientRect(),ray=viewRay((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);if(!ray)return;surfaceRay=ray;state.candidate=rayPoint(ray).toArray();place();
}
function placementPrompt(){
 const manual=groundMethod==='manual';$('ground-hint').textContent=manual?'Set the distance, aim or tap the ground spot, then refine with the joysticks.':'Move slowly and aim at the ground. Use Manual point if no marker appears.';
 track(manual?'Manual ground placement · aim or tap the ground spot.':'Aim at the ground and move slowly to find a surface.');note(manual?'Set the distance, then tap the ground or Place at centre of view.':'Aim the marker at the ground, then tap Place at ground marker.');
}
function resetGround(){
 zeroSticks();discardAnchor();state.epoch++;state.candidate=null;state.placed=false;centrePlant();surfaceRay=surfaceTap=null;reticle.visible=false;cutoffOffset=0;cutoffUI();overlay.visible=false;placementPrompt();sync();
}
function place(){
 if(state.placed){resetGround();return;}if(!state.candidate||!state.tracking)return;
 if(groundMethod==='manual'&&!surfaceRay)surfaceRay=viewRay();cutoffOffset=0;centrePlant();position.fromArray(state.candidate);overlay.position.copy(position);overlay.visible=true;plant.root.visible=true;
 state.placed=true;state.anchorPending=true;state.candidate=null;reticle.visible=false;cutoffUI();note('Litter placed at 1:1 size. Refine with the joysticks.');track('Litter fixed at this ground spot.');sync();
}
function loseTracking(){zeroSticks();state.tracking=false;state.candidate=null;overlay.visible=false;reticle.visible=false;track('Tracking paused. Move slowly to recover.');note('Check alignment when tracking returns.');sync();}
function processXR(frame){
 if(frame.session!==state.session)return false;let pose;try{if(state.session.visibilityState==='visible')pose=frame.getViewerPose(state.reference);}catch{}
 if(!pose){loseTracking();lastTime=null;return false;}const returning=!state.tracking;state.tracking=true;
 const m=pose.transform.matrix;lastCamera=Array.from(m);lastView=Array.from(pose.views[0]?.transform.matrix||m);lastProjection=pose.views[0]?.projectionMatrix?Array.from(pose.views[0].projectionMatrix):null;
 if(!state.placed){
  state.candidate=null;
  if(groundMethod==='manual'){const ray=viewRay();if(ray)state.candidate=rayPoint(ray).toArray();}
  else{try{for(const hit of frame.getHitTestResults(state.hitSource)){const h=hit.getPose(state.reference)?.transform.matrix;if(h&&h[5]>.7){state.candidate=[h[12],h[13],h[14]];break;}}}catch{}}
  reticle.visible=!!state.candidate;overlay.visible=!!state.candidate;if(state.candidate){reticle.position.fromArray(state.candidate);overlay.position.fromArray(state.candidate);}
 }else{
  overlay.visible=true;
  if(state.anchor){const a=frame.getPose(state.anchor.anchorSpace,state.reference);if(a)overlay.position.set(a.transform.matrix[12],a.transform.matrix[13],a.transform.matrix[14]);else{overlay.visible=false;track('Anchor tracking paused. Move slowly or choose the ground again.');}}
  else overlay.position.copy(position);
  if(returning)track('Tracking restored. Check litter alignment.');
 }
 if(state.anchorPending&&!state.anchorBusy&&typeof frame.createAnchor==='function'){
  state.anchorPending=false;state.anchorBusy=true;const token=state.epoch,s=state.session;
  frame.createAnchor(new XRRigidTransform({x:position.x,y:position.y,z:position.z}),state.reference).then(a=>{if(state.session===s&&token===state.epoch&&state.placed)state.anchor=a;else a.delete();}).catch(()=>{if(state.session===s)note('Placed with world tracking. Choose the ground again if it drifts.');}).finally(()=>{if(state.session===s)state.anchorBusy=false;});
 }
 sync();return overlay.visible||!state.placed;
}
async function startAR(){
 if(state.starting||state.session||!state.ready)return;state.starting=true;sync();let s;const token=++state.epoch;
 try{
  s=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['local','dom-overlay'],optionalFeatures:['anchors','hit-test'],domOverlay:{root:$('overlay')}});
  if(token!==state.epoch){await s.end();return;}state.session=s;
  s.addEventListener('end',()=>finishAR(s),{once:true});s.addEventListener('visibilitychange',()=>{if(s.visibilityState!=='visible'){loseTracking();lastTime=null;}});
  renderer.getSize(savedSize);camera.position.set(0,0,0);camera.quaternion.identity();await renderer.xr.setSession(s);if(state.session!==s)return;
  state.reference=renderer.xr.getReferenceSpace();state.reference.addEventListener?.('reset',()=>{if(state.session===s)resetGround();});
  state.hitSource=null;try{const viewer=await s.requestReferenceSpace('viewer');state.hitSource=await s.requestHitTestSource({space:viewer});}catch{groundMethod='manual';}
  if(state.session!==s){state.hitSource?.cancel();return;}
  Object.assign(state,{placed:false,candidate:null,tracking:false});zeroSticks();centrePlant();surfaceRay=surfaceTap=null;lastView=lastProjection=null;lastTime=null;cutoffOffset=0;cutoffUI();
  floor.visible=false;overlay.visible=false;scene.background=null;renderer.setClearColor(0,0);document.documentElement.classList.add('xr');$('panel').hidden=false;$('mode').textContent='LIVE GROUND AR';placementPrompt();
 }catch(e){if(s&&state.session===s)await s.end().catch(()=>{});note(e.name==='NotAllowedError'?'Camera / AR permission was not granted. You can retry Start AR.':'AR could not start ('+e.name+'). Use supported Android Chrome.');}
 finally{state.starting=false;sync();}
}
function finishAR(s){
 if(state.session!==s)return;zeroSticks();state.epoch++;try{state.hitSource?.cancel();}catch{}discardAnchor();
 Object.assign(state,{session:null,reference:null,hitSource:null,candidate:null,placed:false,tracking:false,anchorBusy:false});viewControls?.reset();centrePlant();lastTime=null;reticle.visible=false;
 document.documentElement.classList.remove('xr');$('panel').hidden=false;$('mode').textContent='3D PREVIEW';floor.visible=true;overlay.visible=true;overlay.position.set(0,0,0);surfaceRay=surfaceTap=null;lastView=lastProjection=null;
 scene.background=new T.Color(0x132820);renderer.setClearColor(0x132820,1);camera.fov=39;queueMicrotask(resize);track('Drag to turn · + to zoom.');note('AR ended. Choose a new ground spot next time.');sync();
}
function resize(){if(!renderer||state.session)return;const r=$('viewport').getBoundingClientRect();renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();}
function render(time,frame){
 const dt=lastTime===null?0:Math.min(.06,(time-lastTime)/1000);lastTime=time;let advance=true;
 if(state.session)advance=frame?processXR(frame):false;
 else{
  const h=plant.bounds.height,r=plant.bounds.radius,target=startHeight+h*.4;
  const halfFov=Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.min(1,camera.aspect)),sphere=Math.hypot(r,h*.75),fit=sphere/Math.sin(halfFov)*1.06*previewZoom,distance=fit*.88;
  camera.position.set(Math.sin(previewYaw)*distance,target+fit*.475,Math.cos(previewYaw)*distance);camera.lookAt(0,target,0);
 }
 if(advance)moveWithSticks(dt);scene.updateMatrixWorld(true);applyCutoff();renderer.render(scene,camera);
}
async function init(){
 renderer=new T.WebGLRenderer({alpha:true,antialias:true});renderer.setClearColor(0x132820,1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.9;renderer.localClippingEnabled=true;renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');$('viewport').append(renderer.domElement);
 scene=new T.Scene();scene.background=new T.Color(0x132820);camera=new T.PerspectiveCamera(39,1,.01,1000);
 scene.add(new T.HemisphereLight(0xe6efdd,0x47513b,1.9));const key=new T.DirectionalLight(0xfff3dd,2.6);key.position.set(-1.5,2.3,2);scene.add(key);const rim=new T.DirectionalLight(0xc3d5c0,1.4);rim.position.set(1,1,-1.5);scene.add(rim);
 floor=new T.Group();const disk=new T.Mesh(new T.CircleGeometry(.48,96),new T.MeshStandardMaterial({color:0x9caf83,roughness:1}));disk.rotation.x=-Math.PI/2;disk.position.y=-.002;floor.add(disk);const ring=new T.Mesh(new T.RingGeometry(.49,.491,96),new T.MeshBasicMaterial({color:0x6c835b,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=-.009;floor.add(ring);scene.add(floor);
 reticle=new T.Mesh(new T.RingGeometry(.04,.045,48),new T.MeshBasicMaterial({color:0xe1edb3,side:T.DoubleSide,depthTest:false}));reticle.rotation.x=-Math.PI/2;reticle.visible=false;reticle.renderOrder=100;scene.add(reticle);
 overlay=new T.Group();overlay.name='Litter at real-world scale';scene.add(overlay);
 cutoffGuide=new T.Mesh(new T.TorusGeometry(.12,.0007,4,72),new T.MeshBasicMaterial({color:0xe4c38d,transparent:true,opacity:.7,depthTest:false}));cutoffGuide.rotation.x=Math.PI/2;overlay.add(cutoffGuide);
 await loadLitterTextures(renderer);floor.children[0].material.map=groundTexture();floor.children[0].material.needsUpdate=true;buildPlant();
 const canvas=renderer.domElement;
 canvas.addEventListener('pointerdown',e=>{if(viewControls?.clean){viewControls.reveal();return;}if(state.session){if(!state.placed)surfaceTap={id:e.pointerId,x:e.clientX,y:e.clientY};return;}drag={id:e.pointerId,x:e.clientX};canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId&&!state.session){previewYaw-=(e.clientX-drag.x)*.008;drag.x=e.clientX;}});
 canvas.addEventListener('pointerup',e=>{if(surfaceTap?.id===e.pointerId&&Math.hypot(e.clientX-surfaceTap.x,e.clientY-surfaceTap.y)<12)tapGround(e);surfaceTap=null;});for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,()=>{drag=null;surfaceTap=null;});
 $('litter-type').value=litterType;$('litter-type').onchange=e=>chooseType(e.target.value);$('show-ruler').onchange=e=>{showRuler=e.target.checked;rulerUI();};
 fieldUI();
 for(const id of ['plant-count','plant-count-number'])$(id).onchange=e=>{amount=boundedCount(e.target.value);configureField();};
 $('plant-count').oninput=e=>{$('plant-count-value').textContent=boundedCount(e.target.value)+' pieces';$('plant-count-number').value=boundedCount(e.target.value);};
 for(const b of document.querySelectorAll('[data-amount]'))b.onclick=()=>{amount=boundedCount(b.dataset.amount);configureField();};
 $('new-field').onclick=()=>{fieldSeed=crypto.getRandomValues(new Uint32Array(1))[0]||1;configureField();};
 $('spacing').oninput=e=>$('spacing-value').textContent=e.target.value+'×';$('spacing').onchange=e=>{spacing=Number(e.target.value);configureField();};
 for(const [id,factor]of [['preview-near',.8],['preview-far',1.25]])$(id).onclick=()=>{previewZoom=clamp(previewZoom*factor,.2,2.5);};$('preview-reset').onclick=()=>{previewZoom=1;previewYaw=.34;};
 canvas.addEventListener('wheel',e=>{if(state.session)return;e.preventDefault();previewZoom=clamp(previewZoom*Math.exp(e.deltaY*.001),.2,2.5);},{passive:false});
 $('start-height').oninput=e=>{startHeight=Number(e.target.value)/100;zeroSticks();heightUI();sync();};
 $('start').onclick=startAR;$('place').onclick=place;$('quick-place').onclick=place;$('exit').onclick=()=>state.session?.end();$('retable').onclick=resetGround;
 $('ground-method').onchange=e=>{groundMethod=e.target.value;surfaceRay=null;state.candidate=null;overlay.visible=false;placementPrompt();sync();};
 $('ground-distance').oninput=e=>{groundDistance=Number(e.target.value)/100;distanceUI();if(groundMethod==='manual'&&state.placed&&surfaceRay){zeroSticks();discardAnchor();state.epoch++;position.copy(rayPoint(surfaceRay));overlay.position.copy(position);sync();}};
 $('ground-distance').onchange=()=>{if(state.placed)state.anchorPending=true;};
 $('cutoff-height').oninput=e=>{cutoffOffset=Number(e.target.value)/100;cutoffUI();};$('cutoff-enabled').onchange=e=>{cutoffEnabled=e.target.checked;cutoffUI();};$('cutoff-guide').onchange=e=>{showCutoffGuide=e.target.checked;applyCutoff();};
 $('cutoff-at-base').onclick=()=>{scene.updateMatrixWorld(true);cutoffOffset=clamp(plant.root.getWorldPosition(new T.Vector3()).y-overlay.position.y,-1,1);cutoffEnabled=true;cutoffUI();savePreferences();};$('cutoff-reset').onclick=()=>{cutoffOffset=0;cutoffUI();};
 $('model-exposure').oninput=e=>{exposureEV=Number(e.target.value);appearanceUI();};$('exposure-reset').onclick=()=>{exposureEV=0;appearanceUI();savePreferences();};
 $('plant-transparency').oninput=e=>{plantTransparency=Number(e.target.value);appearanceUI();};
 $('appearance-reset').onclick=()=>{zeroSticks();plantTransparency=0;appearanceUI();savePreferences();};
 $('travel-speed').oninput=e=>{travelExponent=Number(e.target.value);movementUI();savePreferences();};$('travel-normal').onclick=()=>{travelExponent=0;movementUI();savePreferences();};$('stop-motion').onclick=zeroSticks;
 for(const [id,axis]of [['quick-nearer',1],['quick-farther',-1]])$(id).onclick=()=>{if(!state.placed||!state.tracking)return;zeroSticks();beginStick();stickMove=[0,axis];moveWithSticks(.2/factor());zeroSticks();};
 $('face-me').onclick=()=>{if(!state.placed||!lastCamera)return;zeroSticks();const angle=Math.atan2(lastCamera[12]-overlay.position.x,lastCamera[14]-overlay.position.z);if(stickTarget==='flower'){plantYaw=angle-yaw;applyPlantAlignment();}else{yaw=angle;overlay.rotation.y=yaw;}};
 $('toggle-panel').onclick=()=>viewControls.showPanel($('panel').hidden);$('joystick-align').onclick=()=>{zeroSticks();viewControls.showPanel(false);};$('centre-flower').onclick=centrePlant;
 for(const target of ['flower','all'])$('target-'+target).onclick=()=>{zeroSticks();stickTarget=target;sync();};bindStick('move',v=>stickMove=v);bindStick('turn',v=>stickTurn=v);
 viewControls=new ViewControls({isImmersive:()=>!!state.session,canView,target:()=>stickTarget,targetLabel:()=>stickTarget==='flower'?'Litter':'Litter + level',onStop:zeroSticks,onToggleTarget:()=>{zeroSticks();stickTarget=stickTarget==='flower'?'all':'flower';sync();},onExitAR:()=>state.session?.end(),onNotice:note,onEnter:zeroSticks,onViewChange:()=>{lastSyncKey='';sync();applyCutoff();resize();}});
 for(const event of ['input','change'])$('panel').addEventListener(event,savePreferences);
 for(const link of document.querySelectorAll('#collection-nav a'))link.onclick=async e=>{e.preventDefault();zeroSticks();savePreferences();try{await state.session?.end();}catch{}location.href=link.href;};
 const observer=new ResizeObserver(()=>{const h=Math.max(...[...document.querySelectorAll('.stick-wrap,#move-speed-control')].map(e=>e.getBoundingClientRect().height));document.documentElement.style.setProperty('--bloom-motion-height',h+'px');});for(const e of document.querySelectorAll('.stick-wrap,#move-speed-control'))observer.observe(e);
 $('overlay').addEventListener('beforexrselect',e=>e.preventDefault());
 document.addEventListener('visibilitychange',()=>{if(document.hidden){zeroSticks();lastTime=null;sync();}});window.addEventListener('blur',zeroSticks);window.addEventListener('pagehide',()=>{zeroSticks();state.session?.end().catch(()=>{});});window.addEventListener('resize',resize);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();state.ready=false;state.session?.end();note('Graphics paused. Reload to restore the litter.');sync();});
 try{state.supported=!!navigator.xr&&await navigator.xr.isSessionSupported('immersive-ar');}catch{}
 state.ready=true;heightUI();distanceUI();appearanceUI();movementUI();$('support').textContent=state.supported?'AR ready · choose a ground spot.':'Preview works here. Live AR needs a compatible phone with WebXR, such as supported Android Chrome.';
 track('Drag to turn · + to zoom.');note('Preview · '+amount+' pieces at 1:1 size. Start AR to place on real ground.');sync();resize();renderer.setAnimationLoop(render);
 if(new URL(location.href).searchParams.has('test'))window.__LITTER={state,renderer,scene,camera,get plant(){return plant;},get overlay(){return overlay;},get litterType(){return litterType;},get fieldConfig(){return{amount,fieldSeed,spacing};},configureField,get levels(){return{startHeight,cutoffOffset,cutoffEnabled,clipY:-cutoffPlane.constant};},get ground(){return{method:groundMethod,distance:groundDistance};},get sticks(){return{move:[...stickMove],turn:[...stickTurn],target:stickTarget,offset:plantOffset.toArray(),yaw:plantYaw};},get view(){return{clean:viewControls.clean,revealed:viewControls.revealed};},processXR,place,resetGround,chooseType,render};
}
init().catch(e=>{note('Could not load Litter Field: '+e.message);$('support').textContent='Reload to try again.';console.error(e);});
