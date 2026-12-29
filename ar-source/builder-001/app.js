import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {design,cutList,stockPlan,PRESETS,DEFAULTS,clean,footprint,nswCheck,NSW_SOURCE} from './design.js';
const $=id=>document.getElementById(id),KEYS=Object.keys(DEFAULTS),SIDES=['back','left','right','front'];
function fromUrl(){const q=new URLSearchParams(location.search),o={};for(const k of KEYS)if(q.has(k))o[k]=['kind','roof'].includes(k)?q.get(k):Number(q.get(k));return o;}
function stored(){try{return JSON.parse(localStorage.getItem('builder-001'))||{};}catch{return {};}}
let values=clean({...PRESETS.carport,...stored(),...fromUrl()}),model,doorOpen=false,roofOn=true;

const scene=new THREE.Scene(),root=new THREE.Group(),content=new THREE.Group();root.add(content);scene.add(root);
scene.add(new THREE.HemisphereLight(0xffffff,0x56604f,2.4));const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(6,10,8);scene.add(sun);
const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:0.75,side:THREE.DoubleSide,...extra});
const materials={Posts:mat(0x8b969b),Beams:mat(0x5f7078),Rafters:mat(0x66777f),Purlins:mat(0x7d8d95),'Wall rails':mat(0x7d8d95),roof:mat(0xa9c4cc),wall:mat(0x6f8a7a),door:mat(0x3f5c50),slab:mat(0xb9b9b2)};
function bar(from,to,w,h,material){const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),len=a.distanceTo(b),mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,len),material);
 mesh.position.copy(a).add(b).multiplyScalar(0.5);mesh.lookAt(b);return mesh;}
function quad(points,material){const g=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(...p)));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();return new THREE.Mesh(g,material);}
let roofGroup,door;
function build(){
 content.traverse(o=>o.geometry?.dispose());content.clear();model=design(values);const d=model.d,L=d.length,W=d.width,P=d.post/1000,B=d.beam/1000;
 for(const m of model.members){
  const post=m.group==='Posts',[w,h]=post?[P,P]:m.group==='Beams'?[0.05,B]:[0.05,0.1];
  content.add(bar(m.from,m.to,w,h,materials[m.group]));
 }
 if(d.slab){const s=new THREE.Mesh(new THREE.BoxGeometry(L,d.slab/1000,W),materials.slab);s.position.y=-d.slab/2000;content.add(s);}
 roofGroup=new THREE.Group();const x0=-L/2,x1=L/2,z=W/2;
 if(model.roof.gable){const y=d.height+B+0.21,r=y+model.roof.rise;
  roofGroup.add(quad([[x0,y,-z],[x1,y,-z],[x1,r,0],[x0,r,0]],materials.roof),quad([[x0,r,0],[x1,r,0],[x1,y,z],[x0,y,z]],materials.roof));
 }else{const y=x=>model.roof.eave(x)+B+0.11;roofGroup.add(quad([[x0,y(x0),-z],[x1,y(x1),-z],[x1,y(x1),z],[x0,y(x0),z]],materials.roof));}
 roofGroup.visible=roofOn;content.add(roofGroup);door=null;
 for(const w of model.walls){
  const along=w.side==='left'||w.side==='right',sign=w.side==='left'||w.side==='back'?-1:1;
  const at=(u,y)=>{const off=-w.len/2+w.len*u;return along?[off,y,sign*(W/2+0.02)]:[sign*(L/2+0.02),y,off];};
  const top=u=>w.hA+(w.hB-w.hA)*u+B,panel=(a,b,bottomY)=>content.add(quad([at(a,bottomY),at(b,bottomY),at(b,top(b)),at(a,top(a))],materials.wall));
  if(w.peak){const h=w.hA+B;content.add(quad([at(0,h),at(0.5,h+w.peak),at(0.5,h+w.peak),at(1,h)],materials.wall));}
  if(!w.door){panel(0,1,0);continue;}
  const g=(1-w.door/w.len)/2;if(g>0.001){panel(0,g,0);panel(1-g,1,0);}panel(g,1-g,w.doorH);
  door=new THREE.Mesh(new THREE.BoxGeometry(0.03,w.doorH,w.door),materials.door);door.position.set(L/2+0.07,w.doorH/2,0);door.userData.h=w.doorH;content.add(door);
 }
 pose();
 show();
}
// roller door: rolls up to the head of the opening
function pose(){if(!door)return;const h=door.userData.h,k=doorOpen?0.08:1;door.scale.y=k;door.position.y=h-h*k/2;}
const SITE=['zone','lot','setback','behind'];
let site={};try{site=JSON.parse(localStorage.getItem('builder-001-site'))||{};}catch{}
function rules(){const r=nswCheck(model,site);$('verdict').textContent=r.verdict;
 const list=(el,items)=>el.replaceChildren(...items.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));
 list($('checks'),r.rows.map(x=>(x.ok===true?'✓ ':x.ok===false?'✗ ':'? ')+x.text));list($('conditions'),r.conditions);
 $('source').href=NSW_SOURCE;$('clause').textContent=r.clause;}
for(const k of SITE){const el=$(k);if(site[k]!=null)el.value=site[k];el.addEventListener('change',()=>{site[k]=el.value;try{localStorage.setItem('builder-001-site',JSON.stringify(site));}catch{}rules();});}
function show(){
 rules();const d=model.d;
 $('summary').textContent=`${d.kind==='shed'?'Shed':'Carport'} ${d.length} x ${d.width} m · ${model.posts.length} posts · floor ${model.floorArea.toFixed(1)} m² · slab ${model.slabVolume.toFixed(2)} m³ · roof ${model.roof.area.toFixed(1)} m²`;
 $('warnings').replaceChildren(...model.warnings.map(t=>{const p=document.createElement('p');p.textContent=t;return p;}));
 const table=(el,head,rows)=>{el.replaceChildren();for(const [i,r] of [head,...rows].entries()){const tr=el.insertRow();for(const c of r){const td=document.createElement(i?'td':'th');td.textContent=c;tr.append(td);}}};
 table($('cuts'),['Item','Size mm','Length mm','Qty'],cutList(model).map(r=>[r.item,r.size,r.length,r.qty]));
 table($('stockTable'),['Size mm',`${d.stock} m lengths`,'Total m','Joins'],stockPlan(model).map(s=>[s.size,s.lengths,s.metres.toFixed(1),s.joins]));
 $('door').hidden=!door;
}
function sync(){
 for(const k of KEYS){const el=$(k);if(!el)continue;if(el.type==='checkbox')el.checked=!!values[k];else el.value=values[k];}
 $('walls').hidden=values.kind!=='shed';
}
function query(){return new URLSearchParams(Object.entries(values)).toString();}
function changed(){values=model.d;try{localStorage.setItem('builder-001',JSON.stringify(values));}catch{}history.replaceState(null,'','?'+query()+location.hash);}
for(const k of KEYS){const el=$(k);el?.addEventListener('change',()=>{
 const v=el.type==='checkbox'?(el.checked?1:0):el.tagName==='SELECT'&&['kind','roof'].includes(k)?el.value:el.value===''?values[k]:Number(el.value);
 values=k==='kind'?{...PRESETS[v]}:{...values,[k]:v};if(k==='roof')values.pitch=v==='gable'?15:5;
 build();changed();sync();fit();});}

const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;$('viewer').append(renderer.domElement);
const camera=new THREE.PerspectiveCamera(45,1,0.02,200),controls=new OrbitControls(camera,renderer.domElement);
function fit(){if(renderer.xr.isPresenting)return;const size=Math.hypot(values.length,values.width,values.height+1),k=Math.max(1,1/camera.aspect)*0.95;
 camera.position.set(size*0.9*k,size*0.6*k,size*0.9*k);controls.target.set(0,values.height/2,0);controls.update();}
function resize(){if(renderer.xr.isPresenting)return;const v=$('viewer');renderer.setSize(v.clientWidth,v.clientHeight);camera.aspect=v.clientWidth/v.clientHeight;camera.updateProjectionMatrix();}
addEventListener('resize',()=>{resize();fit();});

const roofToggle=()=>{roofOn=!roofOn;roofGroup.visible=roofOn;};
const doorToggle=()=>{doorOpen=!doorOpen;pose();};
$('roofToggle').onclick=roofToggle;$('door').onclick=doorToggle;
$('share').onclick=async()=>{const url=location.origin+location.pathname+'?'+query();try{if(navigator.share)await navigator.share({title:'Builder design',url});else{await navigator.clipboard.writeText(url);$('note').textContent='Link copied.';}}catch{}};
$('csv').onclick=()=>{const rows=[['Item','Size mm','Length mm','Qty'],...cutList(model).map(r=>[r.item,r.size,r.length,r.qty])];
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.map(r=>r.map(c=>'"'+c+'"').join(',')).join('\r\n')],{type:'text/csv'}));a.download='cut-list.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};

// AR: full size, placed on the ground by hit test, or two metres ahead when no surface is found.
let session=null,hits=null,placed=false,yaw=0;
const reticle=new THREE.Mesh(new THREE.RingGeometry(0.12,0.16,40).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x36eea2,side:THREE.DoubleSide}));reticle.matrixAutoUpdate=false;reticle.visible=false;scene.add(reticle);
const overlay=$('overlay'),hint=$('hint'),say=t=>{if(hint.textContent!==t)hint.textContent=t;};
// Drawing: two front corners, then one point on the back edge.
const marks=new THREE.Group();scene.add(marks);let corners=[],drawing=false;
function clearMarks(){marks.traverse(o=>o.geometry?.dispose());marks.clear();corners=[];}
function mode(draw){drawing=draw;placed=false;root.visible=false;clearMarks();$('place').textContent=draw?'Mark corner':'Place here';$('useSize').hidden=!draw;
 say(draw?'Tap the first front corner on the ground.':'Point at the ground, then tap the marker.');}
function mark(point){
 const dot=new THREE.Mesh(new THREE.SphereGeometry(0.06,16,12),reticle.material);dot.position.copy(point);marks.add(dot);
 if(corners.length)marks.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([corners[corners.length-1],point]),new THREE.LineBasicMaterial({color:0x36eea2})));
 corners.push(point);
 if(corners.length===1)return say('Now the second front corner.');
 if(corners.length===2){if(corners[0].distanceTo(corners[1])<0.5){clearMarks();return say('Too close. Start again with the first front corner.');}return say('Now tap a point on the back edge.');}
 const f=footprint(corners[0],corners[1],corners[2]);
 if(!f){marks.remove(marks.children[marks.children.length-1],marks.children[marks.children.length-2]);corners.pop();return say('Too close to the front. Tap further back.');}
 values={...values,width:Math.round(f.width*20)/20,length:Math.round(f.length*20)/20};build();changed();sync();
 root.position.set(f.front.x,f.front.y,f.front.z);yaw=f.yaw;root.rotation.y=yaw;content.position.x=-model.d.length/2;root.visible=true;placed=true;drawing=false;clearMarks();reticle.visible=false;
 $('arDoor').hidden=!door;$('useSize').hidden=true;$('place').textContent='Place here';
 say(`Built ${model.d.width} m wide x ${model.d.length} m long. Draw again, or Turn.`);
}
function place(){if(!session||!reticle.visible)return;if(placed)return;if(drawing)return mark(new THREE.Vector3().setFromMatrixPosition(reticle.matrix));root.position.setFromMatrixPosition(reticle.matrix);
 const eye=renderer.xr.getCamera().position;yaw=Math.atan2(-(eye.z-root.position.z),eye.x-root.position.x);root.rotation.y=yaw;
 // stand the front edge at the marker so the structure extends away from the viewer
 content.position.x=-values.length/2;root.visible=true;placed=true;reticle.visible=false;say('Placed at full size. Turn or Move to adjust.');}
const controller=renderer.xr.getController(0);controller.addEventListener('select',place);scene.add(controller);
overlay.addEventListener('beforexrselect',e=>{if(e.target.closest('button'))e.preventDefault();});
$('place').onclick=place;$('turn').onclick=()=>{yaw+=Math.PI/12;root.rotation.y=yaw;};$('move').onclick=()=>mode(false);$('draw').onclick=()=>mode(true);$('useSize').onclick=()=>mode(false);
$('arRoof').onclick=roofToggle;$('arDoor').onclick=doorToggle;$('exit').onclick=()=>session?.end();
function ended(){clearMarks();session=null;hits?.cancel();hits=null;placed=false;reticle.visible=false;root.visible=true;root.position.set(0,0,0);root.rotation.set(0,0,0);content.position.set(0,0,0);overlay.hidden=true;controls.enabled=true;resize();fit();}
$('ar').onclick=async()=>{
 try{
  session=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['hit-test'],optionalFeatures:['dom-overlay'],domOverlay:{root:overlay}});
  session.addEventListener('end',ended,{once:true});overlay.hidden=false;controls.enabled=false;mode(true);$('arDoor').hidden=!door;
  renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');await renderer.xr.setSession(session);
  hits=await session.requestHitTestSource({space:await session.requestReferenceSpace('viewer')});
 }catch(e){session?.end().catch(()=>{});$('note').textContent='AR did not start: '+(e.message||e);}
};
(async()=>{let ok=false;try{ok=!!(isSecureContext&&navigator.xr&&await navigator.xr.isSessionSupported('immersive-ar'));}catch{}
 $('ar').disabled=!ok;$('ar').textContent=ok?'Place in AR':'AR not available here';if(!ok)$('note').textContent='For AR, open this page in Chrome on an AR-capable Android phone.';})();
renderer.setAnimationLoop((t,frame)=>{
 if(frame&&session&&hits&&!placed){const found=frame.getHitTestResults(hits),pose=found[0]?.getPose(renderer.xr.getReferenceSpace());
  reticle.visible=!!pose&&pose.transform.matrix[5]>0.75;if(reticle.visible)reticle.matrix.fromArray(pose.transform.matrix);}
 renderer.render(scene,camera);
});
sync();build();resize();fit();
