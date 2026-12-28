import * as T from 'three';
import {blocked,sweeps} from './flow-walls.mjs?v=room-capture-3';
import {FlowVisual} from './flow-visual.mjs?v=room-capture-3';
import {FloorPlan} from './floor-plan.mjs?v=room-capture-3';
import {sceneToPlan,planToScene,cameraRay,floorIntersection,nearestAimWall,openingFromPoints,furnitureFootprint,furnitureContains} from './room-capture.mjs?v=room-capture-3';
import {MudLayer} from './mud-layer.mjs?v=mud-1';
import {UnderwaterVolume,FloodDebris} from './underwater.mjs?v=immersion-2';
import {FloodFish} from './flood-fish.mjs?v=room-capture-3';
import {GroundPlacement} from './ground-placement.mjs';
import {BASE,GAUGES,DECK_SOURCE,BOM_SOURCE,FEED,MAX_AGE,nativeIntent,selectOfficialObservation,checkedLevel,anchorFor,relativeHeight,makeRecord} from './logic.mjs';
const $=id=>document.getElementById(id);
let bridge='bellbrook',kind='deck',mode='No current',level=null,radius=12,observation=null,anchor=null,session=null,requestId=0,photoPending=false,records=[],activeRecord=null,activePhoto=null,recordDb=null,frameView=null;
let transparency=60,flowSpeed=2,flowDirection=0,turbulence=75,waveClock=0,showGrid=false,underwater=false,flowClock=0,lastWaterTime=null,fishCount=24,fishStatus="Loading your Fish Field models…",eyeDepth=0,debrisDensity=65,mudTransparency=72,mudColour="#71603d";
const fmt=v=>Number(v).toFixed(2),sign=v=>(v>=0?'+':'')+fmt(v),isAnywhere=()=>bridge==='anywhere',b=()=>GAUGES[bridge]||{name:'Anywhere · local ground',description:'Anywhere · local ground',station:null,deck:null,thresholds:{}};
$('deck-source').href=DECK_SOURCE;$('bom-source').href=BOM_SOURCE;$('native-test').href=nativeIntent();
function currentAvailable(){return !isAnywhere()&&observation&&observation.station===b().station&&Date.parse(observation.time)<=Date.now()&&Date.now()-Date.parse(observation.time)<=MAX_AGE}
function selectedAnchor(){return anchorFor(bridge,kind,{gauge:$('manual-level').value.trim()===''?NaN:Number($('manual-level').value),label:$('manual-name').value,source:$('manual-source').value})}
function chosenHeight(m){if(isAnywhere())return m==='Custom'?(level??1):null;if(m==='Current')return currentAvailable()?observation.height:null;if(m==='Deck')return b().deck;return b().thresholds[m]??(m==='Custom'?(level??b().deck):null)}
function setMode(m){const h=chosenHeight(m);if(h===null)return;mode=m;level=h;refreshUI()}
function setCustom(v){if(!checkedLevel(v)||(isAnywhere()&&(v< -10||v>20)))return;level=v;mode='Custom';refreshUI()}
function referenceChanged(){kind=$('anchor').value;$('manual').hidden=kind!=='post';$('confirm-reference').checked=false;anchor=selectedAnchor();refreshUI()}
function setBridge(v){++requestId;bridge=v;observation=null;kind=isAnywhere()?'ground':'deck';$('anchor').querySelector('option[value=ground]').hidden=!isAnywhere();$('anchor').querySelector('option[value=deck]').hidden=isAnywhere();$('anchor').querySelector('option[value=post]').hidden=isAnywhere();$('anchor').disabled=isAnywhere();$('anchor').value=kind;$('manual').hidden=true;$('confirm-reference').checked=false;anchor=selectedAnchor();mode=isAnywhere()?'Custom':'No current';level=isAnywhere()?1:null;$('refresh').disabled=false;refreshUI();if(!isAnywhere())refreshGauge()}
function refreshUI(){
 const d=b();const free=isAnywhere();const avail=currentAvailable();$('map-link').hidden=free;$('refresh').hidden=free;$('confirm-label').textContent=free?'I can place the reference on a safe, dry ground point.':'I can identify the exact selected reference from a safe, dry position.';$('height-label').textContent=free?'Height above/below placed ground':'Local gauge height';$('ar-height-label').textContent=free?'Height relative to ground':'Gauge height';$('level').min=free?-10:0;$('ar-slider').min=free?-10:0;
 if(mode==='Current'&&!avail){observation=null;mode='No current';level=null}
 $('place-title').textContent=d.description;$('bridge-info').textContent=free?'No gauge needed. Your chosen ground point is zero metres.':'Station '+d.station+' · Published deck reference '+fmt(d.deck)+' m (local gauge).';
 $('map-link').href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(d.name+', NSW');
 $('anchor-info').textContent=free?'Ground reference = 0 m. Positive heights are above ground; negative heights are below it.':anchor?anchor.label+' — '+fmt(anchor.gauge)+' m local gauge'+(anchor.verifiedReference?'':' (user-entered)'):'Enter the known local gauge reading and its source.';
 if(free)$('current').textContent='Anywhere: manually selected height, not an official flood reading.';else if(!avail&& !$('refresh').disabled)$('current').textContent='No verified fresh gauge report. Current band unavailable.';
 else if(avail)$('current').textContent='Latest official-table observation: '+fmt(observation.height)+' m at '+new Date(observation.time).toLocaleString('en-AU',{timeZone:'Australia/Sydney'})+' NSW. Up to 60 minutes old.';
 for(const btn of document.querySelectorAll('[data-mode]')){const m=btn.dataset.mode;btn.classList.toggle('selected',m===mode);btn.setAttribute('aria-pressed',m===mode);btn.hidden=free&&m!=='Custom';btn.disabled=chosenHeight(m)===null;btn.textContent=m==='Current'?'Current':m==='Deck'?'Deck '+fmt(d.deck):d.thresholds[m]!=null?m+' '+fmt(d.thresholds[m]):m;}
 $('gauge').textContent=level===null?'Unavailable':fmt(level)+' m';$('ar-gauge').textContent=$('gauge').textContent;if(level!==null){$('level').value=Math.max(free?-10:0,Math.min(20,level));$('ar-slider').value=$('level').value}
 $('radius-value').textContent=radius+' m';const dy=relativeHeight(level,anchor);$('relative').textContent=dy===null?'Choose a valid height and reference.':'Height relative to '+(free?'placed ground':'reference')+': '+sign(dy)+' m.';
 $('ar-bridge').textContent=d.name;$('ar-level').textContent=dy===null?'No current band':free?'Local ground scenario · '+sign(dy)+' m relative to ground':mode+' · '+fmt(level)+' m gauge · '+sign(dy)+' m relative to anchor';
 $('room-start').disabled=!xrSupported||!$('room-ready').checked; $('room-support').textContent=xrSupported?'Live camera AR available.':'Requires a phone with WebXR immersive AR and hit testing. No camera-only substitute.';
 $('ar').disabled=!xrSupported||!anchor||!$('confirm-reference').checked||dy===null;
 const preset=bridge==='bellbrook'&&kind==='deck'&&['Minor','Moderate','Major'].includes(mode);
 $('native-band').setAttribute('aria-disabled',String(!preset||!$('confirm-reference').checked));
 $('native-band').href=preset&&$('confirm-reference').checked?nativeIntent('bellbrook-'+mode.toLowerCase()+'.glb'):'#';
 if(!avail) $('current').classList.add('warn');else $('current').classList.remove('warn');
 updateBands();
}
async function refreshGauge(){
 if(isAnywhere())return;const token=++requestId,station=b().station;$('refresh').disabled=true;$('current').textContent='Checking for a fresh official-table report…';
 try{
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
  let payload;try{try{const r=await fetch(FEED+'?v='+Date.now(),{cache:'no-store',signal:controller.signal});if(!r.ok)throw Error('Feed unavailable');payload=await r.json();if(payload.schema!=='mayhem-public-gauge-feed-v1')throw Error('Invalid feed')}catch{const r=await fetch('./gauge-snapshot.json',{cache:'no-store'});if(!r.ok)throw Error('No snapshot');payload=await r.json()}}finally{clearTimeout(timeout)}
  const rows=payload?.schema==='mayhem-public-gauge-feed-v1'?payload.rows:null;
  if(token!==requestId)return;observation=selectOfficialObservation(rows,station);if(observation&&['Deck','No current','Current'].includes(mode)){mode='Current';level=observation.height}
 }catch{if(token===requestId)observation=null}
 finally{if(token===requestId){$('refresh').disabled=false;refreshUI()}}
}
$('bridge').onchange=()=>setBridge($('bridge').value);$('anchor').onchange=referenceChanged;for(const id of ['manual-name','manual-level','manual-source'])$(id).oninput=referenceChanged;$('confirm-reference').onchange=refreshUI;
for(const el of document.querySelectorAll('[data-mode]'))el.onclick=()=>setMode(el.dataset.mode);
$('level').oninput=()=>setCustom(Number($('level').value));$('ar-slider').oninput=()=>setCustom(Number($('ar-slider').value));$('radius').oninput=()=>{radius=Number($('radius').value);refreshUI()};$('refresh').onclick=refreshGauge;
let xrSupported=false;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.01,120),renderer=new T.WebGLRenderer({alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');$('view').append(renderer.domElement);scene.background=new T.Color(0x0a141c);
const root=new T.Group();scene.add(root);
const light=new T.HemisphereLight(0xffffff,0x323530,2);scene.add(light);
const origin=new T.Mesh(new T.CylinderGeometry(.13,.13,.035,24),new T.MeshBasicMaterial({color:0x9cf7c8}));root.add(origin);
const ring=new T.Mesh(new T.RingGeometry(.10,.16,48),new T.MeshBasicMaterial({color:0x77ffa9,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.visible=false;scene.add(ring);
const bandGroup=new T.Group();root.add(bandGroup);
const immersion=new UnderwaterVolume(scene),debris=new FloodDebris(bandGroup);
const waterMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:{value:0},alpha:{value:.4},direction:{value:new T.Vector2(1,0)},radius:{value:12},roughness:{value:.75},amplitude:{value:.4125},waveTime:{value:0},flowMap:{value:null},flowMapActive:{value:0}},
 vertexShader:`varying vec2 p;varying float waveHeight;uniform float time,amplitude,radius,waveTime;uniform vec2 direction;uniform sampler2D flowMap;uniform float flowMapActive;
 void main(){p=position.xy;vec2 local=p*radius;vec4 fld=texture2D(flowMap,vec2(p.x*.5+.5,.5-p.y*.5));vec2 vel=vec2(fld.r*6.-3.,3.-fld.g*6.);float mag=length(vel);vec2 heading=flowMapActive>.5&&mag>.025?normalize(vel):direction;vec2 flow=vec2(dot(local,heading),dot(local,vec2(-heading.y,heading.x)));float x=flow.x-time*(flowMapActive>.5?mag:1.),y=flow.y;float edge=1.-smoothstep(.88,1.,length(p));float w=.43*sin(x*1.6+y*.45+waveTime*1.4)+.26*sin(x*2.75-y*1.15-waveTime*2.3)+.19*sin(x*.95+y*1.4+waveTime*.83)+.12*sin(x*4.1+y*2.05-waveTime*3.6);waveHeight=w*edge;vec3 displaced=position;displaced.z+=amplitude*waveHeight;gl_Position=projectionMatrix*modelViewMatrix*vec4(displaced,1.0);}`,
 fragmentShader:`varying vec2 p;varying float waveHeight;uniform float time,alpha,radius,roughness,waveTime;uniform vec2 direction;uniform sampler2D flowMap;uniform float flowMapActive;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
 void main(){if(length(p)>1.)discard;vec4 mask=texture2D(flowMap,vec2(p.x*.5+.5,.5-p.y*.5));if(flowMapActive>.5&&mask.b>.5)discard;vec2 local=p*radius;vec4 fld=texture2D(flowMap,vec2(p.x*.5+.5,.5-p.y*.5));vec2 vel=vec2(fld.r*6.-3.,3.-fld.g*6.);float mag=length(vel);vec2 heading=flowMapActive>.5&&mag>.025?normalize(vel):direction;vec2 flow=vec2(dot(local,heading),dot(local,vec2(-heading.y,heading.x)));float x=flow.x-time*(flowMapActive>.5?mag:1.),y=flow.y;vec2 stretch=vec2(x*.48,y*2.3);float n=noise(stretch)+noise(stretch*2.07)*.45;float warp=noise(vec2(x*.8+waveTime*.25,y*1.8));float ripple=sin(x*4.5+y*.72+n*8.+warp*3.)*.5+.5;float current=noise(vec2(x*.7+n,y*3.4));float rawFoam=noise(vec2(x*1.65,y*5.1)+n*1.5+waveTime*.06);float crest=smoothstep(.0,.55,waveHeight);float foam=roughness*max(smoothstep(.58,.89,rawFoam)*smoothstep(.22,.76,ripple),crest*.38);float edge=1.-smoothstep(.87,1.,length(p));vec3 c=mix(vec3(.13,.24,.17),vec3(.56,.65,.42),ripple*.28+current*.52);c=mix(c,vec3(.91,.94,.84),foam*.59);gl_FragColor=vec4(c,alpha*edge*min(1.,.78+foam*.52));}`});
const fishField=new FloodFish(renderer,bandGroup,status=>{fishStatus=status;$('fish-status').textContent=status;$('ar-fish-status').textContent=status;if(fishField.params)syncWater()});
const flowVisual=new FlowVisual(root,waterMaterial,fishField);const floorPlan=new FloorPlan(()=>syncWater());
const waterSurface=new T.Mesh(new T.PlaneGeometry(2,2,128,128),waterMaterial);waterSurface.rotation.x=-Math.PI/2;waterSurface.renderOrder=2;bandGroup.add(waterSurface);
const mudLayer=new MudLayer(scene,bandGroup,waterSurface,waterMaterial);
function waveAmplitude(){const dy=relativeHeight(level,anchor);return Math.min(.55*turbulence/100,isAnywhere()&&dy!==null&&dy>=0?dy*.32:Infinity)}
function syncWater(){const radians=flowDirection*Math.PI/180;waterMaterial.uniforms.alpha.value=1-transparency/100;waterMaterial.uniforms.direction.value.set(Math.cos(radians),-Math.sin(radians));waterMaterial.uniforms.roughness.value=turbulence/100;waterMaterial.uniforms.amplitude.value=waveAmplitude();waterMaterial.uniforms.radius.value=radius;waterSurface.scale.set(radius,radius,1);mudLayer.sync(radius,mudTransparency,mudColour);for(const prefix of ['','ar-']){ $(prefix+'transparency').value=transparency;$(prefix+'transparency-value').textContent=transparency+'%';$(prefix+'flow-speed').value=flowSpeed;$(prefix+'speed-value').textContent=flowSpeed.toFixed(2)+' m/s';$(prefix+'flow-direction').value=flowDirection;$(prefix+'direction-value').textContent=flowDirection+'°';$(prefix+'show-grid').checked=showGrid;$(prefix+'turbulence').value=turbulence;$(prefix+'turbulence-value').textContent=turbulence+'%';$(prefix+'fish-count').value=fishCount;$(prefix+'fish-count-value').textContent=fishField.actual!=null&&fishField.actual!==fishCount?fishField.actual+' / '+fishCount:String(fishCount);}if(bandGeometry)bandGeometry.visible=showGrid;
 fishField.configure(radius,relativeHeight(level,anchor),isAnywhere(),fishCount,waveAmplitude());floorPlan.setRadius(radius);const waterY=relativeHeight(level,anchor);if(waterY!==null)flowVisual.rebuild(floorPlan.sceneWalls(),radius,waterY,flowDirection,floorPlan.guides||roomEditing,roomEditing);else flowVisual.streamRoot.visible=false;for(const prefix of ['','ar-'])$(prefix+'fish-count-value').textContent=fishCount===0?'Off':fishField.ready?(fishField.actual===fishCount?String(fishCount):fishField.actual+' / '+fishCount):String(fishCount);
 $('water-tint').style.opacity='0';for(const prefix of ['','ar-']){ $(prefix+'debris').value=debrisDensity;$(prefix+'debris-value').textContent=debrisDensity+'%';$(prefix+'mud-transparency').value=mudTransparency;$(prefix+'mud-transparency-value').textContent=mudTransparency+'%';$(prefix+'mud-colour').value=mudColour;}}
for(const prefix of ['','ar-']){$(prefix+'mud-transparency').oninput=()=>{mudTransparency=Number($(prefix+'mud-transparency').value);syncWater()};$(prefix+'mud-colour').oninput=()=>{mudColour=$(prefix+'mud-colour').value;syncWater()};$(prefix+'debris').oninput=()=>{debrisDensity=Number($(prefix+'debris').value);syncWater()}; $(prefix+'transparency').oninput=()=>{transparency=Number($(prefix+'transparency').value);syncWater()};$(prefix+'flow-speed').oninput=()=>{flowSpeed=Number($(prefix+'flow-speed').value);syncWater()};$(prefix+'flow-direction').oninput=()=>{flowDirection=Number($(prefix+'flow-direction').value);syncWater()};$(prefix+'show-grid').onchange=()=>{showGrid=$(prefix+'show-grid').checked;syncWater()};$(prefix+'fish-count').oninput=()=>{fishCount=Number($(prefix+'fish-count').value);syncWater()};$(prefix+'turbulence').oninput=()=>{turbulence=Number($(prefix+'turbulence').value);syncWater()};}
function updateWater(t,pose){if(lastWaterTime!==null){const delta=Math.min(.1,Math.max(0,(t-lastWaterTime)/1000));flowClock+=delta*flowSpeed;waveClock+=delta*(.35+turbulence/100*1.65)}lastWaterTime=t;waterMaterial.uniforms.time.value=flowClock;waterMaterial.uniforms.waveTime.value=waveClock;const p=pose?.transform?.matrix;const dy=relativeHeight(level,anchor);const visible=!!(!roomEditing&&session&&root.visible&&p&&dy!==null);const next=visible&&p[13]<root.position.y+dy&&Math.hypot(p[12]-root.position.x,p[14]-root.position.z)<=radius;eyeDepth=next?Math.max(0,root.position.y+dy-p[13]):0;underwater=next;immersion.update({active:underwater,centre:root.position,depth:eyeDepth,radius,transparency,turbulence,clock:flowClock,direction:flowDirection,speed:flowSpeed});mudLayer.update({submerged:underwater,centre:root.position,depth:eyeDepth,radius,direction:flowDirection,clock:flowClock,waveTime:waveClock,turbulence});if(root.visible&&bandGroup.visible){fishField.update(t,flowClock,flowSpeed,flowDirection,transparency,turbulence/100,waveClock,Math.max(0,Math.min(1,isAnywhere()?((dy??0)-1.25)/6.25:bridge==='bellbrook'?((level??0)-4.5)/9:((dy??0)+1)/7)));flowVisual.update(t,flowSpeed,transparency,turbulence/100,flowClock,waveClock,waveAmplitude())}
 const debrisDepth=isAnywhere()?Math.max(0,dy??0):Math.max(3.2,eyeDepth+1.5);const options={t,radius,depth:debrisDepth,clearance:waveAmplitude(),count:Math.round(debrisDensity*1.2),speed:flowSpeed,direction:flowDirection,turbulence,clock:flowClock,waveTime:waveClock,severity:Math.max(0,Math.min(1,isAnywhere()?((dy??0)-1.25)/6.25:bridge==='bellbrook'?((level??0)-4.5)/9:((dy??0)+1)/7))};if(flowVisual.grid&&fishField.allWallSegments){const parts=fishField.allWallSegments;const at=y=>parts.filter(w=>w.base<=dy+y+.23&&w.base+w.height>=dy+y-.23);options.valid=(x,z,y,pad)=>!blocked(at(y),x,z,pad);options.route=(x,z,y,dt,speed,pad)=>{const grid=y<-.7?flowVisual.deepGrid:flowVisual.grid;const walls=at(y);const q=grid.advance(x,z,dt,speed);if(q&&!blocked(walls,...q,pad)&&!sweeps(walls,x,z,q[0]-x,q[1]-z,pad))return q;return[x,z]};}options.surface=(x,z)=>{const angle=flowDirection*Math.PI/180;let hx=Math.cos(angle),hz=Math.sin(angle),mag=1;if(flowVisual.grid){const[u,v]=flowVisual.grid.velocity(x,z);mag=Math.hypot(u,v);if(mag>.025){hx=u/mag;hz=v/mag;}}const a=x*hx+z*hz-flowClock*mag,b=x*hz-z*hx,r=Math.hypot(x,z)/radius,e=Math.max(0,Math.min(1,(r-.88)/.12)),edge=1-e*e*(3-2*e);return waveAmplitude()*edge*(.43*Math.sin(a*1.6+b*.45+waveClock*1.4)+.26*Math.sin(a*2.75-b*1.15-waveClock*2.3)+.19*Math.sin(a*.95+b*1.4+waveClock*.83)+.12*Math.sin(a*4.1+b*2.05-waveClock*3.6));};if(root.visible&&bandGroup.visible){debris.update(options);fishField.silt.material.opacity*=debrisDensity/100*Math.max(0,Math.min(1,(options.severity-.07)*2));}}

let bandGeometry=null;
function bandColor(){return mode==='Minor'?0x65e59a:mode==='Moderate'?0xffce72:mode==='Major'?0xff776d:mode==='Current'?0x45cef7:mode==='Deck'?0xe4ecd1:0xc6aaff}
function bandSegments(rad){let pts=[];const step=rad>=18?3:rad>=8?2:1;for(let x=-rad;x<=rad;x+=step){let z=Math.sqrt(Math.max(0,rad*rad-x*x));pts.push([x,0,-z],[x,0,z],[ -z,0,x],[z,0,x]);}for(let i=0;i<96;i++){const t=i*Math.PI*2/96,u=(i+1)*Math.PI*2/96;pts.push([Math.cos(t)*rad,0,Math.sin(t)*rad],[Math.cos(u)*rad,0,Math.sin(u)*rad])}return pts}
function updateBands(){const dy=relativeHeight(level,anchor);bandGroup.visible=!roomEditing&&dy!==null;
 if(bandGeometry) {bandGeometry.geometry.dispose();bandGeometry.material.dispose();bandGroup.remove(bandGeometry);bandGeometry=null}
 if(dy===null){flowVisual.streamRoot.visible=false;fishField.configure(radius,dy,isAnywhere(),0);return}const geom=new T.BufferGeometry().setFromPoints(bandSegments(radius).map(p=>new T.Vector3(...p)));bandGeometry=new T.LineSegments(geom,new T.LineBasicMaterial({color:bandColor(),transparent:true,opacity:.77}));bandGroup.add(bandGeometry);bandGroup.position.y=dy;syncWater();
}
function previewPose(){camera.position.set(radius*.95,Math.max(6,radius*.88+Math.abs(relativeHeight(level,anchor)||0)*.35),radius*1.05);camera.lookAt(0,(relativeHeight(level,anchor)||0)*.45,0)}
function resize(){if(session)return;const w=$('view').clientWidth,h=$('view').clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();previewPose()}window.addEventListener('resize',resize);
const planner=new GroundPlacement();
let roomEditing=false,newRoomPending=false,roomMode='walls',roomPoints=[],roomHit=null,roomWall=-1,roomChainStart=null,roomChainCount=0,roomFurniture=null,roomFloorRelative=null,roomNotice='';
const roomMarkers=new T.Group();scene.add(roomMarkers);
const markGeometry=new T.SphereGeometry(.045,12,8),gold=new T.MeshBasicMaterial({color:0xffcf68,depthTest:false}),green=new T.MeshBasicMaterial({color:0x64ffa7,depthTest:false});
const marks=Array.from({length:4},(_,i)=>{const m=new T.Mesh(markGeometry,i===3?green:gold);m.renderOrder=20;roomMarkers.add(m);return m});
const tracePositions=new Float32Array(12),traceGeometry=new T.BufferGeometry();traceGeometry.setAttribute('position',new T.BufferAttribute(tracePositions,3).setUsage(T.DynamicDrawUsage));const trace=new T.Line(traceGeometry,new T.LineBasicMaterial({color:0xffcf68,depthTest:false}));trace.renderOrder=19;trace.frustumCulled=false;roomMarkers.add(trace);roomMarkers.visible=false;
const originArray=()=>root.position.toArray();
function clearRoomPoints(){roomPoints=[];roomHit=null;roomWall=-1;roomChainStart=null;roomChainCount=0;roomFurniture=null;roomNotice=''}
function roomModeSelect(m){clearRoomPoints();roomMode=m;$('room-height').value=m==='walls'?2.5:m==='door'?2.1:1;roomUI()}
function roomUI(){
 const w=floorPlan.walls.filter(w=>w.kind!=='furniture'),f=floorPlan.walls.length-w.length,op=w.flatMap(w=>w.openings||[]);
 $('room-count').textContent=w.length+' walls · '+op.filter(o=>o.type==='door').length+' doors · '+op.filter(o=>o.type==='window').length+' windows · '+f+' furniture';
 $('room-actions').hidden=!planner.placed||roomFloorRelative===null;
 for(const [id,m] of [['room-walls','walls'],['room-door','door'],['room-window','window'],['room-furniture','furniture']]){$(id).classList.toggle('selected',roomMode===m);$(id).disabled=m!=='walls'&&!w.length}
 const n=roomPoints.length,ground=!planner.placed||roomFloorRelative===null,top=roomMode==='furniture'&&n===3;
 const name=ground?'Place floor reference':roomMode==='walls'?(n?'Mark next corner':'Mark first corner'):roomMode==='door'?(n?'Mark second jamb':'Mark first jamb'):roomMode==='window'?(n?'Mark opposite upper corner':'Mark lower corner'):top?'Capture furniture top':'Mark footprint corner '+(n+1)+' / 3';
 const instruction=ground?'Aim at the actual floor and move the phone slowly until the green marker appears.':roomMode==='walls'?'Aim at each wall corner where it meets the floor.':roomMode==='door'?'Aim at the bases of both door jambs on the same captured wall.':roomMode==='window'?'Aim at one lower corner, then the diagonally opposite upper corner of the window.':top?'Aim at the real furniture top and capture its height.':'Aim at three consecutive floor-level corners of the furniture footprint.';
 $('room-step').textContent=roomNotice||(!planner.visible&&planner.placed?'Tracking lost — pause, then point at the mapped room.':instruction);
 $('room-capture').textContent=name;$('room-capture').disabled=!planner.placed?!planner.candidate:!roomHit||!planner.visible;
 $('room-height-wrap').hidden=roomMode==='window'||roomMode==='furniture';
 $('room-height-label').textContent=roomMode==='door'?'Door height (m)':roomMode==='furniture'?'Furniture height (m)':'Wall height (m)';
 $('room-use-height').hidden=true;$('room-use-height').disabled=!planner.visible;
 $('room-chain-actions').hidden=roomMode!=='walls';$('room-finish').disabled=!n;$('room-close').disabled=roomChainCount<2||!roomChainStart;
 $('room-show').disabled=!w.length||!planner.visible;
 $('room-help').textContent=ground?'Floor zero establishes the real room coordinates.':roomHit?'Green marker = capture ready.':(top?'Move slowly around the furniture and aim at its top until the green marker appears.':'Move slowly and aim at the requested feature; green marker must appear.');
}
function setRoomEditing(on){roomEditing=on;$('overlay').classList.toggle('room-edit',on);if(on)$('overlay').classList.remove('clean');$('room-toolbar').hidden=!on;roomMarkers.visible=false;clearRoomPoints();if(on){roomMode='walls';$('room-height').value=2.5}bandGroup.visible=!on&&relativeHeight(level,anchor)!==null;syncWater();if(on)roomUI()}
function scanRoom(frame,t,pose){
 roomHit=null;roomMarkers.visible=false;if(!roomEditing)return;
 if(!planner.placed||!planner.visible||!pose){roomUI();return}
 const ray=cameraRay(pose.transform.matrix),origin=originArray(),a=floorPlan.align;
 if(!ray){roomUI();return}
 const hits=[],topHits=[];try{for(const hit of frame.getHitTestResults(planner.source)){const m=hit.getPose(planner.reference)?.transform.matrix;if(m&&[m[12],m[13],m[14]].every(Number.isFinite)){if(m[5]>.7)hits.push([m[12],m[13],m[14]]);if(m[5]>.3)topHits.push([m[12],m[13],m[14]])}}}catch{}
 let p=null,index=-1;
 if(roomFloorRelative===null){if(hits.length)p=hits[0]}
 else if(roomMode==='door'||roomMode==='window'){
  const q=nearestAimWall(ray,floorPlan.walls,origin,a,roomWall);if(q&&(roomWall<0||q.index===roomWall)&&(roomMode!=='door'||Math.abs(q.q.y)<.3)){p=q.point;index=q.index}
 }else if(roomMode==='furniture'&&roomPoints.length===3){
  p=topHits.find(h=>{const z=sceneToPlan(h,origin,a);return furnitureContains(roomFurniture,z)&&z[1]-roomFurniture.a[1]>.1&&z[1]-roomFurniture.a[1]<=10})||null;
 }else{
  const y=origin[1]+roomFloorRelative;p=hits.find(h=>Math.abs(h[1]-y)<.10)||floorIntersection(ray,y);if(p)p=[p[0],y,p[2]];
 }
 if(p){roomHit={point:p,p:sceneToPlan(p,origin,a),index,time:t};}
 roomMarkers.visible=true;for(let i=0;i<3;i++){marks[i].visible=!!roomPoints[i];if(roomPoints[i])marks[i].position.set(...planToScene(roomPoints[i],origin,a))}
 marks[3].visible=!!roomHit;if(roomHit)marks[3].position.set(...roomHit.point);
 const pts=roomPoints.map(p=>new T.Vector3(...planToScene(p,origin,a)));if(roomHit)pts.push(new T.Vector3(...roomHit.point));for(let i=0;i<pts.length;i++)pts[i].toArray(tracePositions,i*3);traceGeometry.setDrawRange(0,pts.length);traceGeometry.attributes.position.needsUpdate=true;trace.visible=pts.length>1;
 roomUI();
}
function roomHeight(){const n=Number($('room-height').value);if(!Number.isFinite(n)||n<.1||n>10)throw Error('Enter a height from 0.1 to 10 metres.');return n}
function finishFurniture(h){if(!floorPlan.addFurniture(roomFurniture,h))throw Error('Furniture could not be added. Check dimensions and item limit.');clearRoomPoints();roomNotice='Furniture captured. Add another item or show flood.'}
function roomCapture(){
 try {
 if(!planner.placed){if(!planner.place(performance.now()))return;if(newRoomPending){floorPlan.resetRoom();newRoomPending=false}roomFloorRelative=isAnywhere()?0:null;roomNotice='';roomUI();return}
 if(!roomHit||performance.now()-roomHit.time>400||!planner.visible)throw Error('Aim again — a current tracked point is required.');
 const p=roomHit.p;
 if(roomFloorRelative===null){roomFloorRelative=p[1];roomNotice='Floor reference captured.'}
 else if(roomMode==='walls'){
  if(!roomPoints.length){roomPoints=[p];roomChainStart=p;roomNotice='First corner captured. Aim at next corner.'}
  else{if(!floorPlan.make(roomPoints[0],p,{height:roomHeight(),thickness:.18,gap:0,openings:[]}))throw Error('Wall could not be added. Mark a distinct corner.');roomPoints=[p];roomChainCount++;roomNotice='Wall captured. Mark next corner or finish the chain.'}
 }else if(roomMode==='door'||roomMode==='window'){
  if(!roomPoints.length){roomPoints=[p];roomWall=roomHit.index;roomNotice='First corner captured. Aim at the other corner on this wall.'}
  else{const opening=openingFromPoints(floorPlan.walls[roomWall],roomPoints[0],p,roomMode,roomMode==='door'?roomHeight():2.1);if(!floorPlan.addOpening(roomWall,opening))throw Error('Opening could not be added.');clearRoomPoints();roomNotice='Opening captured. Add another or choose furniture.'}
 }else if(roomMode==='furniture'){
  if(roomPoints.length<3){const next=[...roomPoints,p];if(next.length===3)roomFurniture=furnitureFootprint(...next);else if(next.length===2&&Math.hypot(next[1][0]-next[0][0],next[1][2]-next[0][2])<.15)throw Error('Choose a distinct footprint corner.');roomPoints=next;roomNotice=next.length===3?'Footprint captured. Aim at the furniture top and capture its height.':'Corner captured. Aim at next footprint corner.'}
  else finishFurniture(p[1]-roomFurniture.a[1]);
 }
 }catch(e){roomNotice=e.message}roomHit=null;roomUI();
}
$('room-capture').onclick=roomCapture;
for(const [id,m] of [['room-walls','walls'],['room-door','door'],['room-window','window'],['room-furniture','furniture']])$(id).onclick=()=>roomModeSelect(m);
$('room-use-height').onclick=()=>{try{finishFurniture(roomHeight())}catch(e){roomNotice=e.message}roomUI()};
$('room-finish').onclick=()=>{clearRoomPoints();roomNotice='Wall chain finished. Add openings or furniture.';roomUI()};
$('room-close').onclick=()=>{try{if(roomChainCount<2||!roomChainStart)return;if(Math.hypot(roomPoints[0][0]-roomChainStart[0],roomPoints[0][2]-roomChainStart[2])>.15&&!floorPlan.make(roomPoints[0],roomChainStart,{height:roomHeight(),thickness:.18,gap:0}))throw Error('Unable to close wall chain.');clearRoomPoints();roomNotice='Room perimeter closed.'}catch(e){roomNotice=e.message}roomUI()};
$('room-cancel').onclick=()=>{clearRoomPoints();roomNotice='Unfinished capture cancelled. Saved items retained.';roomUI()};
$('room-undo').onclick=()=>{if(roomPoints.length&&(roomMode!=='walls'||!roomChainCount)){roomPoints.pop();roomFurniture=null;if(!roomPoints.length)roomWall=-1;roomNotice='Last point removed.'}else{$('ar-plan-undo').click();clearRoomPoints();roomNotice='Last room edit undone.'}roomUI()};
$('room-show').onclick=()=>{if(roomPoints.length&&roomMode!=='walls'&&!confirm('Discard the unfinished capture?'))return;floorPlan.guides=false;floorPlan.notify();setRoomEditing(false)};
$('room-tools').onclick=$('ar-capture-wall').onclick=()=>{if(!planner.placed)return;setRoomEditing(true)};
$('ar-cancel-wall').onclick=()=>setRoomEditing(false);
$('room-exit').onclick=()=>session?.end();
$('overlay').addEventListener('beforexrselect',e=>{if(e.target.closest?.('.panel'))e.preventDefault()});
function endSession(){immersion.mesh.visible=false;mudLayer.volume.visible=false;setRoomEditing(false);newRoomPending=false;roomFloorRelative=null;underwater=false;syncWater();planner.end();session=null;frameView=null;photoPending=false;ring.visible=false;root.visible=true;root.position.set(0,0,0);root.rotation.y=0;scene.background=new T.Color(0x0a141c);$('overlay').classList.remove('live','clean');$('clean').textContent='Hide controls';resize();refreshUI();if(activeRecord)$('records').scrollIntoView({behavior:'smooth'})}
function renderFrame(t,frame){
 if(session&&frame){
  planner.update(frame,t);const c=planner.candidate;ring.visible=Boolean(c&&!planner.placed);if(c){ring.position.set(...c.point);ring.position.addScaledVector(new T.Vector3(...c.normal),.006);ring.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(...c.normal))}
  root.visible=planner.placed&&planner.visible;if(root.visible)root.position.set(...planner.position);
  $('place').disabled=!c||planner.placed;$('reticle').hidden=planner.placed;
  const ready=!roomEditing&&root.visible&&relativeHeight(level,anchor)!==null&&(mode!=='Current'||currentAvailable());
  $('save').disabled=!ready;
  let pose;try{pose=frame.getViewerPose(planner.reference)}catch{}frameView=pose?.views?.[0]||null;scanRoom(frame,t,pose);bandGroup.visible=!roomEditing&&relativeHeight(level,anchor)!==null;if(roomEditing)flowVisual.streamRoot.visible=false;updateWater(t,pose);
  $('photo').disabled=!ready||!frameView?.camera;
  $('ar-status').textContent=roomEditing?(planner.placed?(planner.visible?'Room capture · tracking active':'Room capture · tracking lost'):'Room capture · place floor reference'):planner.placed?(planner.visible?(underwater?'Underwater view · illustrative flow':'Reference placed · water height approximate'):'Tracking lost · band hidden'):(c?'Green ring on surface. Place only at the exact reference.':'Scan the actual reference surface.');
  if(mode==='Current'&&!currentAvailable()){mode='No current';level=null;refreshUI()}
  renderer.render(scene,camera);
  if(photoPending){photoPending=false;captureFrame(frameView,ready).catch(e=>{$('ar-status').textContent='Photo unavailable: capture a phone screenshot, then attach to record. '+e.message})}
 }else{updateWater(t,null);previewPose();renderer.render(scene,camera)}
}
renderer.setAnimationLoop(renderFrame);
if(navigator.xr)navigator.xr.isSessionSupported('immersive-ar').then(ok=>{xrSupported=ok;refreshUI()}).catch(()=>{});
async function startAR(room=false){if(!anchor||!$('confirm-reference').checked||!xrSupported)return;let s;
 try{s=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['local','hit-test','dom-overlay'],optionalFeatures:['anchors','camera-access'],domOverlay:{root:$('overlay')}});session=s;s.addEventListener('end',endSession,{once:true});root.visible=false;scene.background=null;renderer.setClearColor(0,0);camera.position.set(0,0,0);camera.quaternion.identity();$('overlay').classList.add('live');await renderer.xr.setSession(s);const ref=renderer.xr.getReferenceSpace();const viewer=await s.requestReferenceSpace('viewer');const source=await s.requestHitTestSource({space:viewer});if(session!==s){source.cancel();return}planner.selectSurface(kind==='post'?'wall':'ground');planner.begin(s,ref,source);roomFloorRelative=null;setRoomEditing(room);
 }catch(e){if(s)try{await s.end()}catch{}endSession();$('ar-info').textContent=$('room-support').textContent='Interactive AR could not start: '+e.message}
}
$('ar').onclick=()=>startAR(false);$('room-ready').onchange=refreshUI;$('room-start').onclick=()=>{if(!xrSupported||!$('room-ready').checked)return;if(floorPlan.walls.length&&!confirm('Start a new room capture? The current map will be replaced when you place the floor reference.'))return;newRoomPending=true;$('bridge').value='anywhere';setBridge('anywhere');$('confirm-reference').checked=true;refreshUI();startAR(true)};
$('place').onclick=()=>{if(planner.place(performance.now())&&isAnywhere())roomFloorRelative=0};$('reset').onclick=()=>{clearRoomPoints();roomFloorRelative=null;planner.clear();root.visible=false};$('exit').onclick=()=>session?.end();$('clean').onclick=()=>{const c=$('overlay').classList.toggle('clean');$('clean').textContent=c?'Show controls':'Hide controls'};
function buildRecord(photo='not captured'){if(!root.visible||!planner.placed||!planner.visible)throw Error('Place the reference and wait for tracking');return {...makeRecord({bridge,anchor,level,mode,observation,anchorPosition:planner.position.slice(),radius,photo}),floorPlan:{walls:floorPlan.walls,alignment:floorPlan.align,wallGuides:floorPlan.guides,flowMethod:'illustrative potential flow with collision-tested tracers; not a hydraulic model'},visualWater:{transparencyPercent:transparency,illustrativeFlowSpeedMetresPerSecond:flowSpeed,turbulencePercent:turbulence,illustrativeWaveAmplitudeMetres:waveAmplitude(),localDirectionDegrees:flowDirection,referenceGridVisible:showGrid,underwaterView:underwater,debrisDensityPercent:debrisDensity,mudTransparencyPercent:mudTransparency,mudColour,fishRequested:fishCount,fishRendered:fishField.visibleCount??fishField.actual??0,fishBehaviour:"illustrative current, burst, fatigue, downstream drift and bidirectional entry",fishSpecies:'Golden perch / Australian bass (illustrative)'}}}
function db(){if(recordDb)return recordDb;recordDb=new Promise((resolve,reject)=>{const r=indexedDB.open('mayhem-water-flow-occlusion-001',1);r.onupgradeneeded=()=>r.result.createObjectStore('records',{keyPath:'record.id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});return recordDb}
async function persist(record,image=null){const entry={record,image};try{const d=await db();await new Promise((resolve,reject)=>{let t=d.transaction('records','readwrite');t.objectStore('records').put(entry);t.oncomplete=resolve;t.onerror=()=>reject(t.error)})}catch{record.storage='Session only; local storage unavailable'}records=records.filter(r=>r.record.id!==record.id);records.unshift(entry);activeRecord=record;activePhoto=image;renderRecords()}
async function loadRecords(){try{let d=await db();records=await new Promise((resolve,reject)=>{const q=d.transaction('records').objectStore('records').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});records.sort((a,b)=>b.record.captureTime.localeCompare(a.record.captureTime));renderRecords()}catch{}}
let objectURL=null;
function renderRecords(){const list=$('record-list');list.replaceChildren();if(!records.length)list.textContent='No records yet.';for(const e of records){let button=document.createElement('button');button.type='button';button.style.margin='4px 0';button.style.width='100%';button.textContent=e.record.place+' · '+e.record.scenario+' '+fmt(e.record.selectedLocalHeightMetres??e.record.selectedGaugeHeightMetres)+' m · '+new Date(e.record.captureTime).toLocaleString('en-AU');button.onclick=()=>{activeRecord=e.record;activePhoto=e.image;renderRecords()};list.append(button)}$('record-actions').hidden=!activeRecord;if(objectURL)URL.revokeObjectURL(objectURL);objectURL=activePhoto?URL.createObjectURL(activePhoto):null;$('capture-preview').hidden=!activePhoto;if(objectURL)$('capture-preview').src=objectURL;
 $('download-photo').disabled=!activePhoto;$('share').disabled=!navigator.share;
}
$('save').onclick=()=>{try{const record=buildRecord();persist(record).then(()=>{$('ar-status').textContent='Record saved on device · attach screenshot after exiting if needed'})}catch(e){$('ar-status').textContent=e.message}};
$('photo').onclick=()=>{photoPending=true;$('ar-status').textContent='Capturing camera image…'};
function download(blob,name){let a=document.createElement('a');const u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}
function jsonBlob(){return new Blob([JSON.stringify(activeRecord,null,2)],{type:'application/json'})}
$('download-record').onclick=()=>{if(activeRecord)download(jsonBlob(),'water-flow-occlusion-'+activeRecord.id+'.json')};$('download-photo').onclick=()=>{if(activePhoto)download(activePhoto,'water-flow-occlusion-'+activeRecord.id+'.png')};
$('share').onclick=async()=>{if(!activeRecord)return;let files=[new File([jsonBlob()],'water-flow-occlusion-'+activeRecord.id+'.json',{type:'application/json'})];if(activePhoto)files.push(new File([activePhoto],'water-flow-occlusion-'+activeRecord.id+'.png',{type:'image/png'}));try{if(navigator.canShare?.({files}))await navigator.share({files,title:'MAYHEM flood-height record'});else{download(jsonBlob(),files[0].name);if(activePhoto)download(activePhoto,files[1].name)}}catch(e){if(e.name!=='AbortError')$('record-list').prepend(document.createTextNode('Sharing unavailable; download the record instead. '))}};
function labelCanvas(canvas,record){const ctx=canvas.getContext('2d'),src=document.createElement('canvas');src.width=canvas.width;src.height=canvas.height;src.getContext('2d').drawImage(canvas,0,0);const w=canvas.width,scale=Math.max(1,w/640),footer=Math.ceil(146*scale);canvas.height=src.height+footer;ctx.drawImage(src,0,0);ctx.fillStyle='#10242b';ctx.fillRect(0,src.height,w,footer);ctx.fillStyle='#fff';ctx.font='bold '+Math.floor(18*scale)+'px system-ui';ctx.fillText(record.place+' | '+record.scenario+' '+fmt(record.selectedLocalHeightMetres??record.selectedGaugeHeightMetres)+(record.station?' m gauge':' m relative to ground'),12*scale,src.height+28*scale,w-24*scale);ctx.font=Math.floor(14*scale)+'px system-ui';const lines=['Reference: '+record.anchor.label+' | '+fmt(record.anchor.referenceMetres??record.anchor.gauge)+' m','Offset '+sign(record.relativeHeightMetres)+' m | '+new Date(record.captureTime).toLocaleString('en-AU',{timeZone:'Australia/Sydney'}),'Approximate local plane; not surveyed flood extent.','Photo: '+record.photo];lines.forEach((l,i)=>ctx.fillText(l,12*scale,src.height+(53+24*i)*scale,w-24*scale))}
function png(canvas){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Image export failed')),'image/png'))}
$('attach-photo').onchange=async()=>{const f=$('attach-photo').files[0];if(!f||!activeRecord)return;try{const image=await createImageBitmap(f),c=document.createElement('canvas');c.width=image.width;c.height=image.height;c.getContext('2d').drawImage(image,0,0);image.close();const rec={...activeRecord,photo:'User-attached screenshot (not automatic AR capture)',photoAttachedAt:new Date().toISOString()};labelCanvas(c,rec);await persist(rec,await png(c))}catch(e){alert('Could not attach image: '+e.message)}$('attach-photo').value=''};
function cameraPixels(view){
 const gl=renderer.getContext(),binding=renderer.xr.getBinding?.()||new XRWebGLBinding(session,gl),tex=binding.getCameraImage(view.camera);if(!tex)throw Error('Camera access not granted');
 const w=view.camera.width,h=view.camera.height,old=gl.getParameter(gl.FRAMEBUFFER_BINDING),fb=gl.createFramebuffer(),dst=gl.createTexture(),program=gl.createProgram(),vao=gl.createVertexArray();
 const compile=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('Capture shader unsupported');return s};
 const vs=compile(gl.VERTEX_SHADER,'#version 300 es\nprecision highp float;out vec2 uv;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=p;gl_Position=vec4(p*2.-1.,0,1);}'),fs=compile(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;in vec2 uv;uniform sampler2D image;out vec4 col;void main(){col=texture(image,uv); }');
 try{gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Camera sampling unavailable');gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,dst);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,dst,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Camera framebuffer unavailable');gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.disable(gl.SCISSOR_TEST);gl.colorMask(true,true,true,true);gl.useProgram(program);gl.bindVertexArray(vao);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(gl.getUniformLocation(program,'image'),0);gl.drawArrays(gl.TRIANGLES,0,3);const pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);if(gl.getError()!==gl.NO_ERROR)throw Error('Camera image read failed');let lit=false;for(let i=0;i<pixels.length;i+=4*64)if(pixels[i]||pixels[i+1]||pixels[i+2]){lit=true;break}if(!lit)throw Error('Camera image was blank');const c=document.createElement('canvas');c.width=w;c.height=h;let ctx=c.getContext('2d'),img=ctx.createImageData(w,h);for(let y=0;y<h;y++)img.data.set(pixels.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4);ctx.putImageData(img,0,0);return c}
 finally{gl.bindVertexArray(null);gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,old);gl.deleteTexture(dst);gl.deleteFramebuffer(fb);gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);gl.deleteVertexArray(vao);renderer.resetState()}
}
async function captureFrame(view,ready){if(!ready||!view?.camera)throw Error('No tracked camera frame');const rec=buildRecord('WebXR camera image with projected reference grid (not full animated water or fish appearance)');const canvas=cameraPixels(view),ctx=canvas.getContext('2d'),proj=new T.Matrix4().fromArray(view.projectionMatrix),inv=new T.Matrix4().fromArray(view.transform.inverse.matrix),matrix=proj.multiply(inv);const d=rec.relativeHeightMetres,[x,y,z]=rec.anchor.positionInARLocalMetres;ctx.lineWidth=Math.max(1,canvas.width/800*2);ctx.strokeStyle='#'+bandColor().toString(16).padStart(6,'0');const pts=bandSegments(radius);
 function clip(v){return new T.Vector4(x+v[0],y+d,z+v[2],1).applyMatrix4(matrix)}
 for(let i=0;i<pts.length;i+=2){let a=clip(pts[i]),b=clip(pts[i+1]);if(a.w<=.02&&b.w<=.02)continue;if(a.w<=.02||b.w<=.02){if(a.w<=.02)a.lerp(b,(.02-a.w)/(b.w-a.w));else b.lerp(a,(.02-b.w)/(a.w-b.w))}ctx.beginPath();ctx.moveTo((a.x/a.w*.5+.5)*canvas.width,(.5-a.y/a.w*.5)*canvas.height);ctx.lineTo((b.x/b.w*.5+.5)*canvas.width,(.5-b.y/b.w*.5)*canvas.height);ctx.stroke()}
 labelCanvas(canvas,rec);await persist(rec,await png(canvas));$('ar-status').textContent='Photo and record saved on this device.'}
setBridge('anywhere');resize();refreshUI();syncWater();loadRecords();setInterval(()=>{if(observation&&!currentAvailable()){observation=null;refreshUI()}},10000);setInterval(()=>{if(!$('refresh').disabled)refreshGauge()},120000);
