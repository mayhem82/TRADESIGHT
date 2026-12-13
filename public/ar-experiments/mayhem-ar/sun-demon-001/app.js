import * as T from 'three';
import {SolarDemon} from './demon.js?v=sun-2';
import {CameraReader} from './camera-reader.js?v=sun-2';
import {SunMarker,clamp} from './marker.js?v=sun-2';
import {readSettings,saveSettings,DEFAULTS} from './settings.js?v=sun-2';
import {loadPreviewTexture,checkARSupport} from './preview-loading.js?v=sun-2';
const $=id=>document.getElementById(id),settings=readSettings(),marker=new SunMarker(),DISTANCE=100;
const state={ready:false,supported:false,starting:false,session:null,reference:null,tracking:false,selected:false,selecting:false,automatic:false,epoch:0};
let renderer,scene,camera,demon,reader=null,lastPose=null,lastImage=null,lastTime=null,lastRead=-Infinity,animation=0,playing=true,clean=false,revealed=false,ownsFullscreen=false,hideTimer=null;
const direction=new T.Vector3(),cameraPosition=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3(),back=new T.Vector3(),UP=new T.Vector3(0,1,0),nudge=new T.Vector2();
const matrix=new T.Matrix4(),inverse=new T.Matrix4(),basis=new T.Matrix4(),savedSize=new T.Vector2();
let markerRadius=.004,lastStatus='';
function note(text){$('status').textContent=text;}
function track(text){if(text!==lastStatus){$('tracking').textContent=text;lastStatus=text;}}
function sync(){
 const active=!!state.session,canSee=state.ready&&(!active||state.selected&&state.tracking);
 document.documentElement.classList.toggle('camera-live',active);document.documentElement.classList.toggle('clean',clean);document.documentElement.classList.toggle('awaiting-sun',active&&(!state.selected||!state.tracking));document.documentElement.classList.toggle('menu-hidden',$('panel').hidden);
 $('start').disabled=!state.ready||!state.supported||state.starting||active;$('menu-toggle').hidden=!active;$('exit').hidden=!active;
 $('select').hidden=!active;$('select').textContent=state.selecting?'Aim at sun · tap its centre':'Select the sun by tapping';$('aim').hidden=!active||state.selected&&!state.selecting;
 $('view-actions').hidden=clean?!revealed:!active||!$('panel').hidden;
 for(const id of ['play','fullscreen','play-quick','clean-quick'])$(id).disabled=!canSee;
 $('play').textContent=playing?'Pause animation':'Resume animation';$('play-quick').textContent=playing?'Pause':'Resume';$('exit-quick').textContent=active?'Exit AR':'Exit view';$('clean-quick').textContent=clean?'Hide buttons':'Full screen';
 $('menu-toggle').textContent=$('panel').hidden?'Controls':'Hide controls';$('menu-toggle').setAttribute('aria-expanded',String(!$('panel').hidden));
}
function settingsUI(){
 for(const id of ['size','reach','speed','colour','tint','reveal','threshold','fov','roll'])$(id).value=settings[id];
 for(const id of ['size','fov','roll'])$(id+'-value').textContent=settings[id]+'°';
 for(const id of ['reach','speed'])$(id+'-value').textContent=Number(settings[id].toFixed(2))+'×';
 for(const id of ['tint','reveal'])$(id+'-value').textContent=Math.round(settings[id]*100)+'%';
 $('threshold-value').textContent=settings.threshold;$('colour-value').textContent=({'#b91b14':'Crimson','#730610':'Deep red','#e23c18':'Red orange'})[settings.colour]||settings.colour;
 for(const b of document.querySelectorAll('[data-colour]'))b.setAttribute('aria-pressed',String(b.dataset.colour===settings.colour));
 if(!state.session){camera.fov=settings.fov;camera.updateProjectionMatrix();}
}
function resize(){if(!renderer||state.session)return;const b=$('stage').getBoundingClientRect();renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.setSize(Math.max(1,b.width),Math.max(1,b.height),false);camera.aspect=b.width/b.height;camera.updateProjectionMatrix();}
function rayAt(x,y){
 if(!lastPose)return null;matrix.fromArray(lastPose.matrix);inverse.fromArray(lastPose.projection).invert();return new T.Vector3(x*2-1,1-y*2,.5).applyMatrix4(inverse).normalize().transformDirection(matrix);
}
function predict(w,h){
 if(!state.selected||!lastPose)return null;matrix.fromArray(lastPose.matrix);inverse.copy(matrix).invert();const p=direction.clone().transformDirection(inverse).applyMatrix4(new T.Matrix4().fromArray(lastPose.projection));
 const ahead=direction.clone().transformDirection(inverse).z<0;
 return{x:(p.x*.5+.5)*w,y:(.5-p.y*.5)*h,inView:ahead&&Math.abs(p.x)<.98&&Math.abs(p.y)<.98};
}
function register(x,y,radiusFraction=markerRadius){
 const ray=rayAt(x,y);if(!ray)return false;
 direction.copy(ray);markerRadius=radiusFraction;state.selected=true;state.selecting=false;track('Sky anchored · look down along the tentacles.');note('The sun sets the sky direction. World tracking keeps the tentacles visible when the sun is off screen.');sync();return true;
}
function readMarker(image,time){
 lastImage=image;const prediction=predict(image.width,image.height);
 if(!state.selected){
  if(marker.select(image,{x:image.width*.5,y:image.height*.5},time,settings.threshold,Math.hypot(image.width,image.height)))register(marker.target.x/image.width,marker.target.y/image.height,marker.target.radius/image.height);
 }else if(prediction?.inView&&!state.selecting){
  const found=marker.target?marker.update(image,time,prediction,settings.threshold):null;
  if(found){const ray=rayAt(found.x/image.width,found.y/image.height);if(ray){direction.lerp(ray,.12).normalize();markerRadius=markerRadius*.92+found.radius/image.height*.08;}}
  else if(!marker.target&&marker.select(image,prediction,time,settings.threshold)){direction.lerp(rayAt(marker.target.x/image.width,marker.target.y/image.height),.12).normalize();}
 }
 // Visibility depends on world tracking and each mesh's frustum, never on the
 // sun being in the image. Off-screen marker observations do not clear direction.
}
function selectTap(e){
 if(clean){reveal();return;}if(!state.session||!state.tracking)return;if(state.selected&&!state.selecting)return;
 const b=renderer.domElement.getBoundingClientRect(),x=clamp((e.clientX-b.x)/b.width,0,1),y=clamp((e.clientY-b.y)/b.height,0,1);
 if(lastImage&&marker.select(lastImage,{x:x*lastImage.width,y:y*lastImage.height},performance.now(),settings.threshold)){register(marker.target.x/lastImage.width,marker.target.y/lastImage.height,marker.target.radius/lastImage.height);}
 else{marker.reset();register(x,y);note('Sun direction selected by tap. World tracking stays active when the head is off screen.');}
}
function applySky(){
 const scale=DISTANCE*Math.tan(settings.size*Math.PI/360),facing=direction.clone();
 if(nudge.lengthSq()&&lastPose){const camMatrix=new T.Matrix4().fromArray(lastPose.matrix),r=new T.Vector3().setFromMatrixColumn(camMatrix,0),u=new T.Vector3().setFromMatrixColumn(camMatrix,1);facing.addScaledVector(r,nudge.x).addScaledVector(u,-nudge.y).normalize();}
 demon.root.position.copy(cameraPosition).addScaledVector(facing,DISTANCE);demon.root.scale.setScalar(scale);
 back.copy(facing).negate();right.crossVectors(UP,back);if(right.lengthSq()<.001)right.set(1,0,0);right.normalize();up.crossVectors(back,right).normalize();basis.makeBasis(right,up,back);demon.root.quaternion.setFromRotationMatrix(basis);demon.root.rotateZ(settings.roll*Math.PI/180);
 // Convert the observed solar disc radius to the demon's local angular scale.
 let fov=settings.fov;if(lastPose)fov=2*Math.atan(1/lastPose.projection[5])*180/Math.PI;
 const solarRadius=2*DISTANCE*Math.tan(fov*Math.PI/360)*markerRadius/scale;
 demon.update(animation,settings,solarRadius);
}
function processXR(frame,time){
 if(frame.session!==state.session)return false;let pose;try{if(frame.session.visibilityState==='visible')pose=frame.getViewerPose(state.reference);}catch{}
 if(!pose){state.tracking=false;demon.root.visible=false;track('AR tracking paused · move slowly to recover.');sync();return false;}
 state.tracking=true;const view=pose.views[0];lastPose={matrix:Array.from(view.transform.matrix),projection:Array.from(view.projectionMatrix)};cameraPosition.set(pose.transform.matrix[12],pose.transform.matrix[13],pose.transform.matrix[14]);
 if(time-lastRead>120){lastRead=time;
  if(view.camera&&typeof XRWebGLBinding!=='undefined'){
   try{reader??=new CameraReader(renderer,state.session);const p=state.selected?predict(reader.w||view.camera.width,reader.h||view.camera.height):null;
    if(!state.selected||state.selecting||p?.inView){const image=reader.read(view.camera);if(image){state.automatic=true;readMarker(image,time);}}
   }catch{state.automatic=false;reader?.dispose();reader=null;note('Automatic image access is unavailable. Tap the sun once; sky tracking still keeps the tentacles in place.');}
  }
 }
 if(!state.selected)track(state.automatic?'Aim the centre at the sun, or tap the sun.':'Tap the sun to anchor the demon in the sky.');
 else track('Sky anchored · look down along the tentacles.');
 $('sensor-status').textContent=state.automatic?'Sun image alignment + native sky tracking. The sun may leave the screen.':'Native sky tracking. Tap the sun once to set its direction.';
 demon.root.visible=state.selected;sync();return true;
}
async function startAR(){
 if(state.starting||state.session||!state.ready)return;state.starting=true;const token=++state.epoch;sync();let s;
 try{
  s=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['local','dom-overlay'],optionalFeatures:['camera-access'],domOverlay:{root:$('app')}});
  if(token!==state.epoch){await s.end();return;}state.session=s;s.addEventListener('end',()=>finish(s),{once:true});s.addEventListener('visibilitychange',()=>{if(s.visibilityState!=='visible'){state.tracking=false;demon.root.visible=false;sync();}});
  renderer.getSize(savedSize);camera.position.set(0,0,0);camera.quaternion.identity();await renderer.xr.setSession(s);if(state.session!==s)return;state.reference=renderer.xr.getReferenceSpace();
  state.reference.addEventListener?.('reset',()=>{marker.reset();state.selected=false;state.selecting=true;direction.set(0,0,-1);note('The AR origin changed. Aim at or tap the sun to align again.');sync();});
  state.selected=false;state.selecting=false;state.tracking=false;state.automatic=false;marker.reset();nudge.set(0,0);lastPose=lastImage=null;lastRead=-Infinity;demon.root.visible=false;scene.background=null;renderer.setClearColor(0,0);$('panel').hidden=true;track('Aim at the sun; its direction anchors the demon.');note('World tracking keeps tentacles in the sky when you aim below the sun.');lastTime=null;
 }catch(e){if(s&&state.session===s)await s.end().catch(()=>{});note(e.name==='NotAllowedError'?'AR permission was not granted. Retry Start sun AR.':'AR could not start ('+e.name+'). Use compatible Android Chrome.');}
 finally{state.starting=false;sync();resize();}
}
function finish(s){
 if(state.session!==s)return;state.epoch++;reader?.dispose();reader=null;Object.assign(state,{session:null,reference:null,tracking:false,selected:false,selecting:false,automatic:false});marker.reset();lastPose=lastImage=null;lastTime=null;nudge.set(0,0);leaveClean();$('panel').hidden=false;camera.position.set(0,0,0);camera.quaternion.identity();camera.fov=settings.fov;demon.root.visible=true;renderer.setClearColor(0,0);note('AR ended. The next session will align to the real sun again.');track('Animated preview · sample sun.');sync();queueMicrotask(resize);
}
function render(time,frame){
 const dt=lastTime===null?0:clamp((time-lastTime)/1000,0,.06);lastTime=time;
 const valid=state.session?!!frame&&processXR(frame,time):true;
 if(playing&&valid&&!document.hidden)animation+=dt*settings.speed;
 if(!state.session){cameraPosition.set(0,0,0);direction.set(0,.25,-1).normalize();markerRadius=.013;}
 if(valid)applySky();renderer.render(scene,camera);
}
function reveal(){if(!clean)return;revealed=true;clearTimeout(hideTimer);sync();hideTimer=setTimeout(()=>{revealed=false;sync();},2800);}
function leaveClean(){clean=false;revealed=false;clearTimeout(hideTimer);if(ownsFullscreen){ownsFullscreen=false;if(document.fullscreenElement===$('app'))document.exitFullscreen().catch(()=>{});}}
async function enterClean(){
 if(!state.ready||state.session&&!state.selected)return;
 if(!state.session&&document.fullscreenElement!==$('app')){try{await $('app').requestFullscreen({navigationUI:'hide'});ownsFullscreen=true;}catch{note('Fullscreen is unavailable in this browser.');return;}}
 clean=true;$('panel').hidden=true;reveal();sync();resize();
}
function showMenu(){leaveClean();$('panel').hidden=false;sync();resize();}
function togglePlay(){playing=!playing;sync();reveal();}
function selectSun(){if(!state.session)return;state.selecting=true;$('panel').hidden=true;leaveClean();track('Tap the bright centre of the sun.');sync();}
async function init(){
 renderer=new T.WebGLRenderer({alpha:true,antialias:true});renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');$('render').append(renderer.domElement);
 scene=new T.Scene();scene.add(new T.HemisphereLight(0xffd5bb,0x33101e,2.2));const light=new T.DirectionalLight(0xff6b3e,4);light.position.set(-2,4,5);scene.add(light);camera=new T.PerspectiveCamera(settings.fov,1,.01,10000);
 const loader=new T.TextureLoader(),options={onRetry:()=>{track('Retrying preview materials…');note('A material download was interrupted. Retrying automatically.');}},[texture,skin]=await Promise.all([loadPreviewTexture(loader,new URL('./assets/solar-demon.png',import.meta.url).href,options),loadPreviewTexture(loader,new URL('./assets/tentacle-skin.png',import.meta.url).href,options)]);for(const t of [texture,skin]){t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());}skin.wrapS=skin.wrapT=T.RepeatWrapping;skin.repeat.set(2,7);demon=new SolarDemon(texture,skin);scene.add(demon.root);
 for(const id of ['size','reach','speed','colour','tint','reveal','threshold','fov','roll'])$(id).oninput=e=>{settings[id]=id==='colour'?e.target.value:Number(e.target.value);settingsUI();saveSettings(settings);};
 for(const b of document.querySelectorAll('[data-colour]'))b.onclick=()=>{settings.colour=b.dataset.colour;settingsUI();saveSettings(settings);};
 for(const b of document.querySelectorAll('[data-nudge]'))b.onclick=()=>{const [x,y]=b.dataset.nudge.split(',').map(Number);nudge.add(new T.Vector2(x,y).multiplyScalar(.002));nudge.clampScalar(-.1,.1);};$('centre').onclick=()=>nudge.set(0,0);
 $('start').onclick=startAR;$('exit').onclick=()=>state.session?.end();$('select').onclick=selectSun;$('select-quick').onclick=selectSun;$('play').onclick=$('play-quick').onclick=togglePlay;
 $('fullscreen').onclick=enterClean;$('clean-quick').onclick=()=>clean?(revealed=false,sync()):enterClean();$('menu-quick').onclick=showMenu;$('menu-toggle').onclick=()=>{if($('panel').hidden)showMenu();else{$('panel').hidden=true;sync();}};
 $('exit-quick').onclick=()=>state.session?state.session.end():showMenu();$('restart').onclick=()=>{animation=0;playing=true;sync();};$('reset').onclick=()=>{Object.assign(settings,DEFAULTS);nudge.set(0,0);settingsUI();saveSettings(settings);};
 renderer.domElement.addEventListener('pointerup',selectTap);$('app').addEventListener('beforexrselect',e=>e.preventDefault());document.addEventListener('fullscreenchange',()=>{if(ownsFullscreen&&document.fullscreenElement!==$('app')){ownsFullscreen=false;clean=false;$('panel').hidden=false;sync();resize();}});
 document.addEventListener('visibilitychange',()=>{lastTime=null;});window.addEventListener('resize',resize);window.addEventListener('pagehide',()=>{state.epoch++;state.session?.end().catch(()=>{});});
 for(const link of document.querySelectorAll('nav a'))link.onclick=async e=>{e.preventDefault();saveSettings(settings);try{await state.session?.end();}catch{}location.href=link.href;};
 renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();state.ready=false;renderer.setAnimationLoop(null);state.session?.end();window.sunPreviewFailure?.('The 3D renderer paused. You can watch the animated video preview or retry.');sync();});
 state.ready=true;settingsUI();sync();resize();track('Animated preview · sample sun.');note('Start AR to align to the real sun. The tentacles stay in the sky when you look below it.');$('support').textContent='Interactive preview is playing. Checking AR support…';renderer.setAnimationLoop(render);document.documentElement.dataset.previewReady='true';$('load-error').hidden=true;
 if(new URL(location.href).searchParams.has('test'))window.__SUN={state,settings,marker,renderer,scene,camera,demon,render,processXR,register,readMarker,get direction(){return direction.toArray();},get animation(){return animation;},get view(){return{clean,revealed};},get lastPose(){return lastPose;},predict};
 // Preview rendering must not wait on AR capability probing.
 state.supported=await checkARSupport(navigator.xr);$('support').textContent=state.supported?'AR ready · sun direction + world tracking.':'Interactive preview is playing. Live AR needs compatible Android Chrome with WebXR.';sync();
}
init().catch(e=>{const message=e?.message||'The 3D preview could not start.';note('Could not load the interactive preview: '+message);$('support').textContent='Watch the animated preview or retry the interactive preview.';window.sunPreviewFailure?.(message);console.error(e);});
