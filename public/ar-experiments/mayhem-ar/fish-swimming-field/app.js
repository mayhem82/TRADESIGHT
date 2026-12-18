import * as T from 'three';
import {FishField,loadFishTextures,groundTexture} from './fish.js?v=fish-15';
import {boundedCount,MIN_FIELD_SPREAD,MAX_FIELD_SPREAD} from './crowd.js?v=fish-15';
import {checkARSupport} from './preview-loading.js';
import {readSettings,writeSettings,heightAtSlider,sliderForHeight,MIN_SCHOOL_HEIGHT,MAX_SCHOOL_HEIGHT} from './settings.js?v=fish-15';
import {riverWaterLevels} from './river-water.js?v=fish-12';
import {wallShape} from './wall-math.js?v=fish-15';
import {ViewControls} from './view-controls.js?v=fish-3';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const $=id=>document.getElementById(id),prefs=readSettings();
const state={ready:false,supported:false,starting:false,session:null,reference:null,hitSource:null,candidate:null,placed:false,tracking:false,anchor:null,anchorPending:false,anchorBusy:false,epoch:0};
let renderer,scene,camera,fish,overlay,floor,reticle,cutoffGuide,viewControls,lastTime=null,lastCamera=null,lastView=null,lastProjection=null;
let amount=prefs.amount,fieldSeed=prefs.fieldSeed,spacing=prefs.spacing,previewZoom=1;

let species=prefs.species,heightSpread=prefs.heightSpread,shape=prefs.shape,riverWidth=prefs.riverWidth,riverLength=prefs.riverLength,turntableAngle=prefs.turntableAngle;
let creatureSize=prefs.creatureSize,roamSpeed=prefs.roamSpeed,playing=true,creatureTransparency=prefs.creatureTransparency,exposureEV=prefs.exposureEV,travelExponent=prefs.travelExponent,startHeight=prefs.startHeight;
let groundMethod=prefs.groundMethod,groundDistance=prefs.groundDistance,cutoffEnabled=prefs.cutoffEnabled,cutoffOffset=0,showCutoffGuide=false;
let showRuler=prefs.showRuler,showBoundary=prefs.showBoundary;
let wallRoot,wallDepth,wallGuide,wallBox,wallEdges,walls=[],nextWall=0,showWalls=true;
let underwater=prefs.underwater,waterlineOffset=prefs.waterlineOffset,swimDepth=prefs.swimDepth,showWaterlineGuide=false;
const underwaterActive=()=>shape==='river'&&underwater;
let position=new T.Vector3(),crowdOffset=new T.Vector3(),yaw=0,crowdYaw=0,stickTarget='crowd',swarmMode=false,stickMove=[0,0],stickTurn=[0,0],groupMoved=false;
let surfaceRay=null,surfaceTap=null,drag=null,previewYaw=.34,lastSyncKey='';
const cameraPoint=new T.Vector3(),fishFrustum=new T.Frustum(),fishView=new T.Matrix4(),fishProjection=new T.Matrix4(),fishClip=new T.Matrix4();
const pads=[],UP=new T.Vector3(0,1,0),cutoffPlane=new T.Plane(UP.clone(),0),waterPlane=new T.Plane(UP.clone().negate(),0),savedSize=new T.Vector2();
const note=text=>{if($('status').textContent!==text)$('status').textContent=text;};
const track=text=>{if($('tracking').textContent!==text)$('tracking').textContent=text;};
const factor=()=>2**travelExponent,pretty=v=>Number(v.toFixed(2))+'×';

function savePreferences(){
 const saved=writeSettings({version:1,species,heightSpread,shape,riverWidth,riverLength,turntableAngle,creatureSize,roamSpeed,amount,fieldSeed,spacing,creatureTransparency,exposureEV,travelExponent,startHeight,groundMethod,groundDistance,cutoffEnabled,showRuler,showBoundary,underwater,waterlineOffset,swimDepth});
 $('settings-status').textContent=saved?'Settings saved on this device. Choose a new ground spot each AR session.':'Settings apply now, but this browser could not save them.';
}
function canView(){return state.ready&&!state.starting&&(!state.session||(state.placed&&state.tracking&&overlay.visible));}
function driving(){return !state.session||swarmMode;}
function sync(){
 viewControls?.sync();const active=!!state.session,allowed=canView();
 document.documentElement.classList.toggle('tracking-lost',active&&!state.tracking);document.documentElement.classList.toggle('ar-placed',active&&state.placed);
 const key=[active,allowed,state.ready,state.supported,state.starting,state.placed,state.tracking,!!state.candidate,groundMethod,stickTarget,swarmMode,playing,$('panel').hidden,viewControls?.clean].join('|');
 if(key===lastSyncKey)return;lastSyncKey=key;
 $('start').disabled=!state.ready||!state.supported||active||state.starting;
 for(const id of ['play','restart'])$(id).disabled=!allowed;
 $('placement').hidden=!active;$('placed-controls').hidden=!active||!state.placed;
 $('toggle-panel').hidden=!active;$('exit').hidden=!active;$('aim').hidden=!active||state.placed;
 $('ground-method').value=groundMethod;$('ground-method').disabled=state.placed;
 $('ground-method').querySelector('[value=detected]').disabled=active&&!state.hitSource;
 $('ground-distance-wrap').hidden=groundMethod!=='manual';
 $('place').disabled=!state.tracking||(!state.placed&&!state.candidate);
 $('place').textContent=state.placed?'Choose ground spot again':groundMethod==='detected'?'Place field at ground marker':'Place field at centre of view';
 $('quick-place').hidden=!active||state.placed||!$('panel').hidden;$('quick-place').disabled=!state.tracking||!state.candidate;$('quick-place').textContent=$('place').textContent;
 const sticks=active&&state.placed&&state.tracking&&overlay.visible&&!viewControls?.clean;
 const previewDrive=!active&&state.ready&&!viewControls?.clean;
 $('joystick-controls').hidden=!sticks&&!previewDrive;
 $('swarm-mode').hidden=!sticks;
 $('swarm-mode').setAttribute('aria-pressed',String(swarmMode));
 $('swarm-mode').textContent=swarmMode?'Switch to alignment':'Switch to swarm';
 for(const pad of pads){
  const move=pad.element.id==='move-stick';
  pad.element.setAttribute('aria-disabled',String(move?(!sticks&&!previewDrive||driving()&&!playing):!sticks));
 }
 $('target-crowd').setAttribute('aria-pressed',String(stickTarget==='crowd'));$('target-all').setAttribute('aria-pressed',String(stickTarget==='all'));
 $('move-label').textContent=driving()?'Swim school':stickTarget==='crowd'?'Move crowd':'Move crowd + level';
 $('move-caption').textContent=driving()?'Hold to steer · release to free swim':'Nearer / farther';
 $('move-stick').setAttribute('aria-label',driving()?'Swim school joystick, or use arrow keys':'Move joystick: left, right, nearer, farther');
 if(fish){fish.ruler.visible=showRuler&&!viewControls?.clean;fish.showBoundary(showBoundary&&!viewControls?.clean);}
 if(wallRoot)for(const w of wallRoot.children)w.children[1].visible=showWalls&&!viewControls?.clean;
 if(fish)fish.guide.visible=!viewControls?.clean&&active&&state.tracking&&!state.placed&&!!state.candidate;
}
function appearanceUI(){
 $('creature-size').value=creatureSize*100;$('creature-size-value').textContent=Math.round(creatureSize*100)+'%';$('creature-height').textContent='Sizes vary by fish, roughly '+Math.round(18*creatureSize)+'–'+Math.round(55*creatureSize)+' cm long at this scale.';
 $('model-exposure').value=exposureEV;$('model-exposure-value').textContent=(exposureEV>0?'+':'')+exposureEV.toFixed(1)+' EV';
 $('creature-transparency').value=creatureTransparency;$('creature-transparency-value').textContent=Math.round(creatureTransparency)+'%';
 if(renderer)renderer.toneMappingExposure=.9*2**exposureEV;
 if(fish){fish.visual.scale.setScalar(1);fish.guide.scale.setScalar(1);fish.setOpacity(1-creatureTransparency/100);}
}
function movementUI(){const f=factor();$('travel-speed').value=travelExponent;$('travel-speed-value').textContent=pretty(f);$('travel-speed-metric').textContent=Number((.025*f).toPrecision(3))+' m/s';}
function heightUI(){$('school-height-spread').value=Math.round(heightSpread*100);$('school-height-spread-value').textContent=Math.round(heightSpread*100)+' cm';$('start-height').value=sliderForHeight(startHeight);$('start-height-metres').value=Number(startHeight.toFixed(3));const heightText=Math.abs(startHeight)<1?Number((startHeight*100).toFixed(1))+' cm':Number(startHeight.toFixed(2))+' m';$('start-height-value').textContent=heightText;$('start-height').setAttribute('aria-valuetext',heightText);applyCrowdAlignment();}
function distanceUI(){$('ground-distance').value=groundDistance*100;$('ground-distance-value').textContent=Math.round(groundDistance*100)+' cm';}
function turntableUI(){
 $('turntable-angle').value=turntableAngle;
 $('turntable-value').textContent=(turntableAngle>0?'+':'')+turntableAngle+'°';
 const radians=turntableAngle*Math.PI/180;fish?.setHeading(-radians);
 if(floor)floor.rotation.y=shape==='river'?-radians:0;
}
function setTurntableAngle(n){turntableAngle=clamp(Math.round(n),-180,180);turntableUI();}
function rulerUI(){$('show-ruler').checked=showRuler;$('show-boundary').checked=showBoundary;if(fish){fish.setRuler(showRuler);fish.setBoundary(showBoundary);}}
function applyCrowdAlignment(){if(fish){fish.root.position.copy(crowdOffset);fish.root.position.y+=startHeight;fish.root.rotation.y=crowdYaw;}}
function centreCrowd(){zeroSticks();crowdOffset.set(0,0,0);crowdYaw=0;applyCrowdAlignment();}
function waterUI(){
 const wet=underwaterActive(),cm=n=>Math.round(n*100)+' cm';
 $('underwater-enabled').checked=underwater;$('underwater-levels').hidden=!wet;
 $('waterline-offset').value=waterlineOffset;$('waterline-value').textContent=cm(waterlineOffset);
 $('swim-depth').value=swimDepth;$('swim-depth-value').textContent=cm(swimDepth);
 $('waterline-guide').checked=showWaterlineGuide;
 $('land-height-wrap').hidden=wet;$('liquid-cutoff').hidden=wet;
}
function applyCutoff(){
 if(!overlay)return;cutoffGuide.scale.setScalar(fish?fish.bounds.radius/.12:1);cutoffPlane.constant=-(overlay.position.y+cutoffOffset);cutoffGuide.position.y=cutoffOffset;const wet=underwaterActive();
 cutoffGuide.visible=!wet&&showCutoffGuide&&cutoffEnabled&&!viewControls?.clean;
 const levels=riverWaterLevels({anchorY:overlay.position.y,rootY:fish.root.position.y,offset:waterlineOffset,depth:swimDepth,schoolHeight:fish.bounds.height});
 waterPlane.constant=levels.surfaceY;
 fish.visual.position.y=wet?levels.visualY:0;
 fish.shadows.visible=!wet;
 if(wet){
  fish.riverBoundary.position.y=levels.guideY;
  fish.riverBoundary.visible=(showWaterlineGuide||showBoundary)&&!viewControls?.clean;
 }else{
  fish.riverBoundary.position.y=.003;
  fish.showBoundary(showBoundary&&!viewControls?.clean);
 }
}
function wallBand(){return {size:creatureSize,spread:heightSpread,visualY:fish.visual.position.y};}
const fields=[["width",0.1,100],["height",0.1,80],["thickness",0.08,40],["base",-30,60],["yaw",-180,180]];
const wallStatus=msg=>{$('wall-status').textContent=msg;};
function redrawWalls(){
 wallRoot.clear();
 for(const w of walls){
  const g=new T.Group();g.position.set(w.x,w.base+w.height/2,w.z);g.rotation.y=w.yaw;g.scale.set(w.width,w.height,w.thickness);
  const box=new T.Mesh(wallBox,wallDepth);box.renderOrder=-12;
  const edge=new T.LineSegments(wallEdges,wallGuide);edge.renderOrder=90;edge.visible=showWalls&&!viewControls?.clean;
  g.add(box,edge);wallRoot.add(g);
 }
}
function selectWall(id=$('wall-select').value){
 const el=$('wall-select');el.replaceChildren(...walls.map((w,i)=>new Option('Wall '+(i+1),String(w.id))));
 if(walls.some(w=>String(w.id)===String(id)))el.value=String(id);
 const w=walls.find(w=>String(w.id)===el.value);
 for(const action of ['apply','reaim','remove'])$('wall-'+action).disabled=!w;
 if(w)for(const [key] of fields)$('wall-'+key).value=Number((key==='yaw'?w[key]*180/Math.PI:w[key]).toFixed(2));
}
function commitWalls(list,id){
 if(!fish.sim.setObstacles(list.map(wallShape),wallBand())){wallStatus('Not enough space to move all fish clear. Try a thinner wall, a wider field or fewer fish.');return false;}
 walls=list;redrawWalls();selectWall(id);return true;
}
function refreshWalls(){
 if(walls.length&&!fish.sim.setObstacles(walls.map(wallShape),wallBand())){commitWalls([]);wallStatus('New field settings left no room to swim around the walls. The walls were cleared.');}
}
function aimWall(base){
 if(!state.session)return {x:0,z:0};
 if(!state.placed||!state.tracking){wallStatus('Place the field first and wait for tracking.');return null;}
 const ray=viewRay();if(!ray)return null;
 fish.layoutRoot.updateWorldMatrix(true,false);
 const p=fish.layoutRoot.worldToLocal(ray.origin.clone()),d=fish.layoutRoot.worldToLocal(ray.origin.clone().add(ray.direction)).sub(p),t=(base-p.y)/d.y;
 if(!Number.isFinite(t)||t<.2||t>120){wallStatus('Aim at the base of the obstacle. Adjust Base if needed.');return null;}
 return {x:p.x+d.x*t,z:p.z+d.z*t};
}
function editWall(action){
 const old=walls.find(w=>String(w.id)===$('wall-select').value);
 if(action==='remove'){if(old&&commitWalls(walls.filter(w=>w!==old)))wallStatus('Wall removed.');return;}
 if(action!=='add'&&!old)return;
 if(action==='add'&&walls.length>=8){wallStatus('Eight walls are already placed. Remove one first.');return;}
 const form={};for(const [key,lo,hi] of fields){const v=$('wall-'+key).valueAsNumber;if(!Number.isFinite(v)){wallStatus('Enter valid wall dimensions and angle.');return;}form[key]=clamp(v,lo,hi);}form.yaw*=Math.PI/180;
 const at=action==='apply'?old:aimWall(form.base);if(!at)return;
 const w={x:at.x,z:at.z,...form,id:action==='add'?++nextWall:old.id};
 if(commitWalls(action==='add'?[...walls,w]:walls.map(item=>item===old?w:item),w.id))wallStatus(!state.session?'Preview wall at field centre. In AR, aim at the obstacle.':'Wall placed. Hide guides to see the invisible occlusion effect.');
}
function cutoffUI(){
 $('cutoff-height').value=cutoffOffset*100;$('cutoff-height-value').textContent=Number((cutoffOffset*100).toFixed(1))+' cm';$('cutoff-enabled').checked=cutoffEnabled;$('cutoff-guide').checked=showCutoffGuide;
 waterUI();fish?.setClipping(underwaterActive()?[waterPlane]:cutoffEnabled?[cutoffPlane]:[]);applyCutoff();
}
function fieldUI(){
 $('fish-count').value=amount;$('fish-count-number').value=amount;$('fish-count-value').textContent=amount+' fish';
 const river=shape==='river';
 $('field-shape').value=shape;$('river-width-wrap').hidden=!river;$('river-width').value=riverWidth;$('river-width-value').textContent=riverWidth.toFixed(1)+' m';
 $('circle-spread-wrap').hidden=river;$('river-length').value=riverLength;$('river-length-value').textContent=riverLength.toFixed(0)+' m';
 if(fish){const s=fish.sim;$('field-span-value').textContent=river?(s.halfWidth*2).toFixed(1)+' m wide × '+(s.halfLength*2).toFixed(1)+' m long'+(s.halfWidth*2>riverWidth+.001||s.halfLength*2>riverLength+.001?' (adjusted to fit the school)':''):(s.radius*2).toFixed(1)+' m across';}
 $('spacing').value=spacing;$('spacing-value').textContent=pretty(spacing);
 for(const b of document.querySelectorAll('[data-spread]'))b.setAttribute('aria-pressed',String(Number(b.dataset.spread)===spacing));
 for(const b of document.querySelectorAll('[data-amount]'))b.setAttribute('aria-pressed',String(Number(b.dataset.amount)===amount));
}
function motionUI(){
 $('roam-speed').value=roamSpeed;$('roam-speed-value').textContent=pretty(roamSpeed);$('play').textContent=playing?'Pause swimming':'Resume swimming';$('motion-state').textContent=playing?'SWIMMING':'PAUSED';viewControls?.sync();
}
function togglePlay(){if(!canView())return;zeroSticks();playing=!playing;motionUI();sync();viewControls?.reveal();}
function restartRoaming(){if(!canView())return;zeroSticks();const {travelX,travelZ}=fish.sim;fish.restart();if(walls.length){fish.sim.travelX=travelX;fish.sim.travelZ=travelZ;refreshWalls();}playing=true;refreshFloor();motionUI();sync();}
function refreshFloor(){if(!floor||!fish)return;const s=fish.sim,river=s.shape==='river',r=fish.bounds.radius+.15,w=river?s.halfWidth*2+.16:r*2,l=river?s.halfLength*2+.16:r*2;floor.children[0].geometry.dispose();floor.children[0].geometry=river?new T.PlaneGeometry(w,l):new T.CircleGeometry(r,96);floor.children[1].geometry.dispose();floor.children[1].geometry=new T.RingGeometry(r,r+.005,96);floor.children[1].visible=!river;groundTexture().repeat.set(w,l);}
function configureField(){zeroSticks();buildCrowd();if(!state.session)previewZoom=amount===1?.48:1;fieldUI();sync();savePreferences();note(amount+' individual fish. The field leaves room for their full movement.');}
function buildCrowd(){
 if(fish&&fish.seed===fieldSeed&&fish.species===species&&fish.largeSchool===(amount>300))fish.configure({count:amount,size:creatureSize,spread:spacing,shape,riverWidth,riverLength});
 else{if(fish){overlay.remove(fish.root);fish.dispose();}fish=new FishField({count:amount,seed:fieldSeed,size:creatureSize,spread:spacing,species,heightSpread,shape,riverWidth,riverLength});overlay.add(fish.root);}
 fish.layoutRoot.add(wallRoot);applyCrowdAlignment();turntableUI();rulerUI();appearanceUI();fish.riverBoundary.material.color.setHex(underwaterActive()?0x72ddff:0xb8d995);cutoffUI();refreshWalls();refreshFloor();motionUI();lastSyncKey='';
}
function discardAnchor(){try{state.anchor?.delete();}catch{}state.anchor=null;state.anchorPending=false;}
function zeroSticks(){
 stickMove=[0,0];stickTurn=[0,0];fish?.sim.setSteering();
 for(const pad of pads){pad.pointer=null;pad.knob.style.transform='';pad.element.setAttribute('aria-valuetext','Centred');}
 if(groupMoved&&state.session&&state.placed){state.anchorPending=true;if(surfaceRay){const d=position.clone().sub(surfaceRay.origin);groundDistance=clamp(d.length(),.2,5);surfaceRay.direction.copy(d.normalize());distanceUI();savePreferences();}}
 groupMoved=false;
}
function beginStick(){if(stickTarget==='all'&&!groupMoved){position.copy(overlay.position);discardAnchor();state.epoch++;groupMoved=true;}sync();}
function moveWithSticks(dt){
 if(!state.session||!state.placed||!state.tracking||!lastCamera)return;
 const move=driving()?[0,0]:stickMove;
 if(!move.some(Boolean)&&!stickTurn.some(Boolean))return;
 const right=new T.Vector3(lastCamera[0],0,lastCamera[2]).normalize(),near=new T.Vector3(lastCamera[8],0,lastCamera[10]).normalize();if(near.lengthSq()<.001)near.set(0,0,1);
 const delta=right.multiplyScalar(move[0]).addScaledVector(near,move[1]).multiplyScalar(.025*dt*factor());delta.y=-stickTurn[1]*.025*dt*factor();
 if(stickTarget==='crowd'){delta.applyAxisAngle(UP,-yaw);crowdOffset.add(delta);crowdOffset.clampScalar(-2,2);crowdYaw-=stickTurn[0]*.45*dt;applyCrowdAlignment();}
 else{position.add(delta);yaw-=stickTurn[0]*.45*dt;overlay.position.copy(position);overlay.rotation.y=yaw;}
}
// Convert a screen-relative steering vector into the anchored field's X/Z.
function steerSwarm(){
 if(!fish)return;
 const [x,y]=stickMove;
 if(!playing||!driving()||state.session&&(!state.tracking||!state.placed||!lastCamera)){fish.sim.setSteering();return;}
 const right=state.session?new T.Vector3(lastCamera[0],0,lastCamera[2]):new T.Vector3(Math.cos(previewYaw),0,-Math.sin(previewYaw));
 if(right.lengthSq()<.0001&&state.session)right.set(lastCamera[10],0,-lastCamera[8]);
 if(right.lengthSq()<.0001)right.set(1,0,0);
 right.normalize();
 const near=new T.Vector3(-right.z,0,right.x);
 const heading=(state.session?overlay.rotation.y+crowdYaw:0)-turntableAngle*Math.PI/180;
 const direction=right.multiplyScalar(x).addScaledVector(near,y).applyAxisAngle(UP,-heading);
 fish.sim.setSteering(direction.x,direction.z);
}
function bindStick(id,assign){
 const isDrive=()=>id==='move'&&driving();
 const element=$(id+'-stick'),knob=$(id+'-knob'),pad={element,knob,pointer:null};pads.push(pad);
 const input=e=>{const b=element.getBoundingClientRect();let x=(e.clientX-b.x-b.width/2)/(b.width*.34),y=(e.clientY-b.y-b.height/2)/(b.height*.34),n=Math.max(1,Math.hypot(x,y));x/=n;y/=n;if(Math.hypot(x,y)<.12)x=y=0;assign([x,y]);knob.style.transform=`translate(${x*28}px,${y*28}px)`;element.setAttribute('aria-valuetext',`${Math.round(x*100)}, ${Math.round(y*100)}`);};
 element.onpointerdown=e=>{if(element.getAttribute('aria-disabled')==='true'||pad.pointer!==null)return;e.preventDefault();if(!isDrive())beginStick();pad.pointer=e.pointerId;element.setPointerCapture(e.pointerId);input(e);};
 element.onpointermove=e=>{if(e.pointerId===pad.pointer){e.preventDefault();input(e);}};
 for(const type of ['pointerup','pointercancel','lostpointercapture'])element.addEventListener(type,e=>{if(e.pointerId===pad.pointer){pad.pointer=null;assign([0,0]);knob.style.transform='';element.setAttribute('aria-valuetext','Centred');if(pads.every(p=>p.pointer===null))zeroSticks();}});
 element.onkeydown=e=>{if(element.getAttribute('aria-disabled')==='true'||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();if(!isDrive())beginStick();assign([e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0]);if(isDrive()){steerSwarm();fish.update(.08,roamSpeed,true);}else moveWithSticks(.08);zeroSticks();};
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
 commitWalls([]);wallStatus('Walls cleared. Add new walls after placing the field.');playing=false;motionUI();zeroSticks();discardAnchor();state.epoch++;state.candidate=null;state.placed=false;centreCrowd();surfaceRay=surfaceTap=null;reticle.visible=false;cutoffOffset=0;cutoffUI();overlay.visible=false;placementPrompt();sync();
}
function place(){
 if(state.placed){resetGround();return;}if(!state.candidate||!state.tracking)return;
 if(groundMethod==='manual'&&!surfaceRay)surfaceRay=viewRay();cutoffOffset=0;centreCrowd();position.fromArray(state.candidate);overlay.position.copy(position);overlay.visible=true;fish.root.visible=true;
 playing=true;motionUI();state.placed=true;state.anchorPending=true;state.candidate=null;reticle.visible=false;cutoffUI();note('Fish are swimming. Refine the field with the joysticks.');track('Field fixed to this ground spot.');sync();
}
function loseTracking(){playing=false;motionUI();zeroSticks();state.tracking=false;state.candidate=null;overlay.visible=false;reticle.visible=false;track('Tracking paused. Move slowly to recover.');note('Swimming paused. Check alignment when tracking returns, then Resume.');sync();}
function processXR(frame){
 if(frame.session!==state.session)return false;let pose;try{if(state.session.visibilityState==='visible')pose=frame.getViewerPose(state.reference);}catch{}
 if(!pose){loseTracking();lastTime=null;return false;}const returning=!state.tracking||(!overlay.visible&&state.placed);state.tracking=true;
 const m=pose.transform.matrix;lastCamera=Array.from(m);lastView=Array.from(pose.views[0]?.transform.matrix||m);lastProjection=pose.views[0]?.projectionMatrix?Array.from(pose.views[0].projectionMatrix):null;
 if(!state.placed){
  state.candidate=null;
  if(groundMethod==='manual'){const ray=viewRay();if(ray)state.candidate=rayPoint(ray).toArray();}
  else{try{for(const hit of frame.getHitTestResults(state.hitSource)){const h=hit.getPose(state.reference)?.transform.matrix;if(h&&h[5]>.7){state.candidate=[h[12],h[13],h[14]];break;}}}catch{}}
  reticle.visible=!!state.candidate;overlay.visible=!!state.candidate;if(state.candidate){reticle.position.fromArray(state.candidate);overlay.position.fromArray(state.candidate);}
 }else{
  overlay.visible=true;
  if(state.anchor){const a=frame.getPose(state.anchor.anchorSpace,state.reference);if(a)overlay.position.set(a.transform.matrix[12],a.transform.matrix[13],a.transform.matrix[14]);else{overlay.visible=false;playing=false;motionUI();track('Anchor tracking paused. Move slowly or choose the ground again.');}}
  else overlay.position.copy(position);
  if(returning&&overlay.visible)track('Tracking restored. Check the field, then Resume swimming.');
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
  commitWalls([]);wallStatus('Place the field, then aim at an obstacle to add a wall.');s.addEventListener('end',()=>finishAR(s),{once:true});s.addEventListener('visibilitychange',()=>{if(s.visibilityState!=='visible'){loseTracking();lastTime=null;}});
  renderer.getSize(savedSize);camera.position.set(0,0,0);camera.quaternion.identity();await renderer.xr.setSession(s);if(state.session!==s)return;
  state.reference=renderer.xr.getReferenceSpace();state.reference.addEventListener?.('reset',()=>{if(state.session===s)resetGround();});
  state.hitSource=null;try{const viewer=await s.requestReferenceSpace('viewer');state.hitSource=await s.requestHitTestSource({space:viewer});}catch{groundMethod='manual';}
  if(state.session!==s){state.hitSource?.cancel();return;}
  Object.assign(state,{placed:false,candidate:null,tracking:false});playing=false;motionUI();zeroSticks();centreCrowd();surfaceRay=surfaceTap=null;lastView=lastProjection=null;lastTime=null;cutoffOffset=0;cutoffUI();
  swarmMode=false;fish.restart();floor.visible=false;overlay.visible=false;scene.background=null;renderer.setClearColor(0,0);document.documentElement.classList.add('xr');$('panel').hidden=false;$('mode').textContent='LIVE GROUND AR';placementPrompt();
 }catch(e){if(s&&state.session===s)await s.end().catch(()=>{});note(e.name==='NotAllowedError'?'Camera / AR permission was not granted. You can retry Start AR.':'AR could not start ('+e.name+'). Use supported Android Chrome.');}
 finally{state.starting=false;sync();}
}
function finishAR(s){
 if(state.session!==s)return;zeroSticks();state.epoch++;try{state.hitSource?.cancel();}catch{}discardAnchor();
 Object.assign(state,{session:null,reference:null,hitSource:null,candidate:null,placed:false,tracking:false,anchorBusy:false});playing=true;fish.restart();motionUI();viewControls?.reset();centreCrowd();lastTime=null;reticle.visible=false;
 document.documentElement.classList.remove('xr');$('panel').hidden=false;$('mode').textContent='3D PREVIEW';floor.visible=true;overlay.visible=true;overlay.position.set(0,0,0);surfaceRay=surfaceTap=null;lastView=lastProjection=null;
 scene.background=new T.Color(0x132820);renderer.setClearColor(0x132820,1);camera.fov=39;camera.far=1000;queueMicrotask(resize);track('Drag to turn · + to zoom.');note('AR ended. Choose a new ground spot next time.');sync();
}
function resize(){if(!renderer||state.session)return;const r=$('viewport').getBoundingClientRect();renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();}
function render(time,frame){
 const dt=lastTime===null?0:Math.min(.06,(time-lastTime)/1000);lastTime=time;let advance=true;
 if(state.session)advance=frame?processXR(frame):false;
 else{
  const h=fish.bounds.height,r=fish.bounds.radius,target=underwaterActive()?waterlineOffset-swimDepth-h*.6:startHeight+h*.4;
  const halfFov=Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.min(1,camera.aspect)),sphere=Math.hypot(r,h*.75),fit=sphere/Math.sin(halfFov)*1.06*previewZoom,distance=fit*.88;
  const far=Math.max(1000,fit*1.5+r*2);if(camera.far!==far){camera.far=far;camera.updateProjectionMatrix();}
  const {travelX,travelZ}=fish.sim;
  camera.position.set(travelX+Math.sin(previewYaw)*distance,target+fit*.475,travelZ+Math.cos(previewYaw)*distance);camera.lookAt(travelX,target,travelZ);
  floor.position.set(travelX,underwaterActive()?target-h:0,travelZ);
  groundTexture().offset.set(travelX,-travelZ);
 }
 if(advance){moveWithSticks(dt);steerSwarm();}
 applyCutoff();
 if(walls.length){const q=fish.sim.obstacleBand; if(!q||q.visualY!==fish.visual.position.y||q.spread!==heightSpread||q.size!==creatureSize)refreshWalls();}
 let frustum=null;
 if(fish.largeSchool){
  if(state.session&&lastView&&lastProjection){
   // Widen the mobile camera volume slightly to keep peripheral/stereo fish.
   fishProjection.fromArray(lastProjection);fishProjection.elements[0]*=.86;fishProjection.elements[5]*=.86;
   frustum=fishFrustum.setFromProjectionMatrix(fishClip.multiplyMatrices(fishProjection,fishView.fromArray(lastView).invert()));
  }else if(!state.session){
   camera.updateMatrixWorld();frustum=fishFrustum.setFromProjectionMatrix(fishClip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
 }
 fish.update(advance&&!document.hidden?dt:0,roamSpeed,playing&&advance&&!document.hidden,frustum);applyCutoff();scene.updateMatrixWorld(true);renderer.render(scene,camera);
}
async function init(){
 renderer=new T.WebGLRenderer({alpha:true,antialias:true});renderer.setClearColor(0x132820,1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.9;renderer.localClippingEnabled=true;renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');$('viewport').append(renderer.domElement);
 scene=new T.Scene();scene.background=new T.Color(0x132820);camera=new T.PerspectiveCamera(39,1,.01,1000);
 scene.add(new T.HemisphereLight(0xe6efdd,0x47513b,1.9));const key=new T.DirectionalLight(0xfff3dd,2.6);key.position.set(-1.5,2.3,2);scene.add(key);const rim=new T.DirectionalLight(0xc3d5c0,1.4);rim.position.set(1,1,-1.5);scene.add(rim);
 floor=new T.Group();const disk=new T.Mesh(new T.CircleGeometry(.48,96),new T.MeshStandardMaterial({color:0x9caf83,roughness:1}));disk.rotation.x=-Math.PI/2;disk.position.y=-.002;floor.add(disk);const ring=new T.Mesh(new T.RingGeometry(.49,.491,96),new T.MeshBasicMaterial({color:0x6c835b,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=-.009;floor.add(ring);scene.add(floor);
 reticle=new T.Mesh(new T.RingGeometry(.04,.045,48),new T.MeshBasicMaterial({color:0xe1edb3,side:T.DoubleSide,depthTest:false}));reticle.rotation.x=-Math.PI/2;reticle.visible=false;reticle.renderOrder=100;scene.add(reticle);
 overlay=new T.Group();overlay.name='Swimming fish field';scene.add(overlay);
 wallRoot=new T.Group();wallBox=new T.BoxGeometry(1,1,1);wallEdges=new T.EdgesGeometry(wallBox);wallDepth=new T.MeshBasicMaterial({colorWrite:false,depthWrite:true,side:T.DoubleSide});wallGuide=new T.LineBasicMaterial({color:0xffc071,transparent:true,opacity:.85,depthWrite:false});
 cutoffGuide=new T.Mesh(new T.TorusGeometry(.12,.0007,4,72),new T.MeshBasicMaterial({color:0xe4c38d,transparent:true,opacity:.7,depthTest:false}));cutoffGuide.rotation.x=Math.PI/2;overlay.add(cutoffGuide);
 await loadFishTextures(renderer);floor.children[0].material.map=groundTexture();floor.children[0].material.needsUpdate=true;buildCrowd();
 const canvas=renderer.domElement;
 canvas.addEventListener('pointerdown',e=>{if(viewControls?.clean){viewControls.reveal();return;}if(state.session){if(!state.placed)surfaceTap={id:e.pointerId,x:e.clientX,y:e.clientY};return;}drag={id:e.pointerId,x:e.clientX};canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId&&!state.session){previewYaw-=(e.clientX-drag.x)*.008;drag.x=e.clientX;}});
 canvas.addEventListener('pointerup',e=>{if(surfaceTap?.id===e.pointerId&&Math.hypot(e.clientX-surfaceTap.x,e.clientY-surfaceTap.y)<12)tapGround(e);surfaceTap=null;});for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,()=>{drag=null;surfaceTap=null;});
 $('wall-guides').onchange=e=>{showWalls=e.target.checked;redrawWalls();};$('wall-select').onchange=()=>selectWall();for(const action of ['add','apply','reaim','remove'])$('wall-'+action).onclick=()=>editWall(action);selectWall();
 $('show-ruler').onchange=e=>{showRuler=e.target.checked;rulerUI();refreshFloor();};$('show-boundary').onchange=e=>{showBoundary=e.target.checked;rulerUI();};
 $('play').onclick=togglePlay;$('restart').onclick=restartRoaming;$('roam-speed').oninput=e=>{roamSpeed=Number(e.target.value);motionUI();savePreferences();};
 $('school-height-spread').oninput=e=>{heightSpread=Number(e.target.value)/100;fish.setHeightSpread(heightSpread);heightUI();savePreferences();};
 $('fish-species').value=species;$('fish-species').onchange=e=>{species=e.target.value;configureField();};
 $('creature-size').oninput=e=>{creatureSize=Number(e.target.value)/100;configureField();};
 fieldUI();
 for(const id of ['fish-count','fish-count-number'])$(id).onchange=e=>{amount=boundedCount(e.target.value);configureField();};
 $('fish-count').oninput=e=>{$('fish-count-value').textContent=boundedCount(e.target.value)+' fish';$('fish-count-number').value=boundedCount(e.target.value);};
 for(const b of document.querySelectorAll('[data-amount]'))b.onclick=()=>{amount=boundedCount(b.dataset.amount);configureField();};
 $('new-field').onclick=()=>{fieldSeed=crypto.getRandomValues(new Uint32Array(1))[0]||1;configureField();};
 $('turntable-angle').oninput=e=>setTurntableAngle(Number(e.target.value));$('turntable-angle').onchange=savePreferences;
 $('turntable-left').onclick=()=>{setTurntableAngle(turntableAngle-1);savePreferences();};$('turntable-right').onclick=()=>{setTurntableAngle(turntableAngle+1);savePreferences();};$('turntable-zero').onclick=()=>{setTurntableAngle(0);savePreferences();};
 $('field-shape').onchange=e=>{shape=e.target.value;configureField();};
 $('river-width').oninput=e=>$('river-width-value').textContent=Number(e.target.value).toFixed(1)+' m';$('river-width').onchange=e=>{riverWidth=Number(e.target.value);configureField();};
 $('river-length').oninput=e=>$('river-length-value').textContent=Number(e.target.value).toFixed(0)+' m';$('river-length').onchange=e=>{riverLength=Number(e.target.value);configureField();};
 const setSpread=n=>{spacing=clamp(Number(n),MIN_FIELD_SPREAD,MAX_FIELD_SPREAD);configureField();};
 $('spacing').oninput=e=>$('spacing-value').textContent=pretty(Number(e.target.value));$('spacing').onchange=e=>setSpread(e.target.value);
 for(const b of document.querySelectorAll('[data-spread]'))b.onclick=()=>setSpread(b.dataset.spread);
 for(const [id,factor]of [['preview-near',.8],['preview-far',1.25]])$(id).onclick=()=>{previewZoom=clamp(previewZoom*factor,.2,2.5);};$('preview-reset').onclick=()=>{previewZoom=1;previewYaw=.34;};
 canvas.addEventListener('wheel',e=>{if(state.session)return;e.preventDefault();previewZoom=clamp(previewZoom*Math.exp(e.deltaY*.001),.2,2.5);},{passive:false});
 $('underwater-enabled').onchange=e=>{underwater=e.target.checked;fish.riverBoundary.material.color.setHex(underwaterActive()?0x72ddff:0xb8d995);cutoffUI();};
 $('waterline-offset').oninput=e=>{waterlineOffset=Number(e.target.value);waterUI();applyCutoff();};
 $('swim-depth').oninput=e=>{swimDepth=Number(e.target.value);waterUI();applyCutoff();};
 $('waterline-guide').onchange=e=>{showWaterlineGuide=e.target.checked;applyCutoff();};
 $('waterline-reset').onclick=()=>{waterlineOffset=0;waterUI();applyCutoff();savePreferences();};
 const setSchoolHeight=n=>{if(!Number.isFinite(n))return;startHeight=clamp(n,MIN_SCHOOL_HEIGHT,MAX_SCHOOL_HEIGHT);zeroSticks();heightUI();sync();};
 $('start-height').oninput=e=>setSchoolHeight(heightAtSlider(Number(e.target.value)));
 $('start-height-metres').onchange=e=>{if(e.target.value===''){heightUI();return;}setSchoolHeight(e.target.valueAsNumber);savePreferences();};
 for(const b of document.querySelectorAll('[data-start-height]'))b.onclick=()=>{setSchoolHeight(Number(b.dataset.startHeight));savePreferences();};
 $('start').onclick=startAR;$('place').onclick=place;$('quick-place').onclick=place;$('exit').onclick=()=>state.session?.end();$('retable').onclick=resetGround;
 $('ground-method').onchange=e=>{groundMethod=e.target.value;surfaceRay=null;state.candidate=null;overlay.visible=false;placementPrompt();sync();};
 $('ground-distance').oninput=e=>{groundDistance=Number(e.target.value)/100;distanceUI();if(groundMethod==='manual'&&state.placed&&surfaceRay){zeroSticks();discardAnchor();state.epoch++;position.copy(rayPoint(surfaceRay));overlay.position.copy(position);sync();}};
 $('ground-distance').onchange=()=>{if(state.placed)state.anchorPending=true;};
 $('cutoff-height').oninput=e=>{cutoffOffset=Number(e.target.value)/100;cutoffUI();};$('cutoff-enabled').onchange=e=>{cutoffEnabled=e.target.checked;cutoffUI();};$('cutoff-guide').onchange=e=>{showCutoffGuide=e.target.checked;applyCutoff();};
 $('cutoff-at-base').onclick=()=>{scene.updateMatrixWorld(true);cutoffOffset=clamp(fish.root.getWorldPosition(new T.Vector3()).y-overlay.position.y,-3,4);cutoffEnabled=true;cutoffUI();savePreferences();};$('cutoff-reset').onclick=()=>{cutoffOffset=0;cutoffUI();};
 $('model-exposure').oninput=e=>{exposureEV=Number(e.target.value);appearanceUI();};$('exposure-reset').onclick=()=>{exposureEV=0;appearanceUI();savePreferences();};
 $('creature-transparency').oninput=e=>{creatureTransparency=Number(e.target.value);appearanceUI();};
 $('appearance-reset').onclick=()=>{zeroSticks();creatureSize=1;creatureTransparency=0;configureField();};
 $('travel-speed').oninput=e=>{travelExponent=Number(e.target.value);movementUI();savePreferences();};$('travel-normal').onclick=()=>{travelExponent=0;movementUI();savePreferences();};$('stop-motion').onclick=zeroSticks;
 for(const [id,axis]of [['quick-nearer',1],['quick-farther',-1]])$(id).onclick=()=>{if(!state.placed||!state.tracking)return;zeroSticks();beginStick();const was=swarmMode;swarmMode=false;stickMove=[0,axis];moveWithSticks(.2/factor());zeroSticks();swarmMode=was;sync();};
 $('swarm-mode').onclick=()=>{zeroSticks();swarmMode=!swarmMode;sync();note(swarmMode?'Hold Swim school to steer. Release to let them swim freely.':'Move crowd and Height / turn are for alignment.');};
 $('face-me').onclick=()=>{if(!state.placed||!lastCamera)return;zeroSticks();const angle=Math.atan2(lastCamera[12]-overlay.position.x,lastCamera[14]-overlay.position.z);if(stickTarget==='crowd'){crowdYaw=angle-yaw;applyCrowdAlignment();}else{yaw=angle;overlay.rotation.y=yaw;}};
 $('toggle-panel').onclick=()=>viewControls.showPanel($('panel').hidden);$('joystick-align').onclick=()=>{zeroSticks();viewControls.showPanel(false);};$('centre-crowd').onclick=centreCrowd;
 for(const target of ['crowd','all'])$('target-'+target).onclick=()=>{zeroSticks();stickTarget=target;sync();};bindStick('move',v=>stickMove=v);bindStick('turn',v=>stickTurn=v);
 viewControls=new ViewControls({isImmersive:()=>!!state.session,canView,isPlaying:()=>playing,onPlayback:togglePlay,onRestart:restartRoaming,onRun:()=>{playing=true;motionUI();sync();},target:()=>stickTarget,targetLabel:()=>stickTarget==='crowd'?'Crowd':'Crowd + level',onStop:zeroSticks,onToggleTarget:()=>{zeroSticks();stickTarget=stickTarget==='crowd'?'all':'crowd';sync();},onExitAR:()=>state.session?.end(),onNotice:note,onEnter:zeroSticks,onViewChange:()=>{lastSyncKey='';sync();applyCutoff();resize();}});
 for(const event of ['input','change'])$('panel').addEventListener(event,savePreferences);
 for(const link of document.querySelectorAll('#collection-nav a'))link.onclick=async e=>{e.preventDefault();zeroSticks();savePreferences();try{await state.session?.end();}catch{}location.href=link.href;};
 const observer=new ResizeObserver(()=>{const h=Math.max(...[...document.querySelectorAll('.stick-wrap,#move-speed-control')].map(e=>e.getBoundingClientRect().height));document.documentElement.style.setProperty('--bloom-motion-height',h+'px');});for(const e of document.querySelectorAll('.stick-wrap,#move-speed-control'))observer.observe(e);
 $('overlay').addEventListener('beforexrselect',e=>e.preventDefault());
 document.addEventListener('visibilitychange',()=>{if(document.hidden){zeroSticks();lastTime=null;sync();}});window.addEventListener('blur',zeroSticks);window.addEventListener('pagehide',()=>{zeroSticks();state.session?.end().catch(()=>{});});window.addEventListener('resize',resize);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();state.ready=false;state.session?.end();note('Graphics paused. Reload to restore the fish.');sync();});
 state.ready=true;heightUI();distanceUI();appearanceUI();movementUI();motionUI();$('support').textContent='Animated preview is running. Checking AR support…';
 track('Drag to turn · + to zoom.');note('Preview · '+amount+' fish swimming independently. Start AR to place the field.');sync();resize();renderer.setAnimationLoop(render);document.documentElement.dataset.previewReady='true';$('load-error').hidden=true;
 if(new URL(location.href).searchParams.has('test'))window.__FISH={state,renderer,scene,camera,get field(){return fish;},get overlay(){return overlay;},get config(){return{amount,fieldSeed,spacing,shape,riverWidth,creatureSize,roamSpeed};},get playing(){return playing;},configureField,get levels(){return{startHeight,cutoffOffset,cutoffEnabled,clipY:-cutoffPlane.constant,underwater:underwaterActive(),waterlineY:waterPlane.constant,waterlineOffset,swimDepth};},get ground(){return{method:groundMethod,distance:groundDistance};},get sticks(){return{move:[...stickMove],turn:[...stickTurn],target:stickTarget,offset:crowdOffset.toArray(),yaw:crowdYaw};},get view(){return{clean:viewControls.clean,revealed:viewControls.revealed};},processXR,place,resetGround,render,togglePlay,restartRoaming};
 state.supported=await checkARSupport(navigator.xr);$('support').textContent=state.supported?'AR ready · choose a ground spot.':'Animated preview is running. Live AR needs compatible Android Chrome.';sync();
}
init().catch(e=>{note('The interactive preview could not load. Retry to reload the 3D view.');window.fishPreviewFailure?.(e?.message||'The 3D renderer could not start.');console.error(e);});
