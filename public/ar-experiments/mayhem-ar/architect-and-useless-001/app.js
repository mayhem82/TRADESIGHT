import * as T from 'three';
import {TITLE,SPREAD_COUNT,validateBook,spreadPages,boundedSpread,spreadLabel} from './book-data.mjs';
import {leafProfile,pageTurnDuration} from './page-turn.mjs';
import {GroundPlacement} from './ground-placement.mjs';
import {ReadAlong} from './narration.mjs';
const $=id=>document.getElementById(id), message=s=>$('message').textContent=s;
let book=null, page=0, drawToken=0, mode='preview', session=null, starting=false,cleanView=false,revealView=false,ownsFullscreen=false;
const ground=new GroundPlacement();
const viewport=$('viewport'),scene=new T.Scene(),camera=new T.PerspectiveCamera(49,1,.01,100), group=new T.Group(), visual=new T.Group();
let renderer;
try{renderer=new T.WebGLRenderer({alpha:true,antialias:true});}catch(e){message('Graphics could not start: '+e.message);throw e;}
renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');renderer.setPixelRatio(Math.min(devicePixelRatio,2.5));renderer.outputColorSpace=T.SRGBColorSpace;viewport.append(renderer.domElement);
scene.add(group);group.add(visual);scene.add(new T.HemisphereLight(0xfff4e0,0x594032,2.3));const light=new T.DirectionalLight(0xffead0,2.1);light.position.set(-3,6,4);scene.add(light);scene.background=new T.Color(0x241811);
const guide=new T.Mesh(new T.RingGeometry(.105,.15,48),new T.MeshBasicMaterial({color:0x93ff79,side:T.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false}));guide.rotation.x=-Math.PI/2;guide.visible=false;guide.renderOrder=100;guide.frustumCulled=false;scene.add(guide);
const width=()=>2.8*Number($('width').value)/100,side=()=>+$('side').value,yaw=()=>+$('yaw').value*Math.PI/180;
// Local book Z is thickness; rotate -90° around X so pages face the sky.
const groundBase=.100;
// Tilt about the near bottom cover edge, in book-local coordinates.
// The hinge remains on the detected plane, even on a slope.
const tilt=()=>Number($('tilt').value)*Math.PI/180;
function random(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}}
function canvas(w=1024,h=1360){let c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function skin(kind,seed=17){const c=canvas(),g=c.getContext('2d'),w=c.width,h=c.height,r=random(seed),leather=kind==='leather';const pixels=g.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,edge=Math.min(x,w-x,y,h-y)/65,n=(r()-.5)*16+Math.sin(x*.17+y*.075)*2.4+Math.sin(x*.013)*Math.cos(y*.015)*5,shade=Math.max(0,1-edge)*26;
const base=leather?[70,38,22]:[226,198,148];for(let j=0;j<3;j++)pixels.data[i+j]=base[j]+n-shade;pixels.data[i+3]=255;}g.putImageData(pixels,0,0);
for(let i=0;i<90;i++){const x=r()*w,y=r()*h,rad=15+r()*110,grad=g.createRadialGradient(x,y,0,x,y,rad);grad.addColorStop(0,leather?'rgba(16,5,1,.16)':'rgba(123,72,25,.10)');grad.addColorStop(1,'rgba(60,30,12,0)');g.fillStyle=grad;g.fillRect(x-rad,y-rad,rad*2,rad*2);}return c;}
function texture(c){const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;}
function flourish(g,w,h){g.strokeStyle='#d3ac59';g.lineWidth=3;g.strokeRect(45,45,w-90,h-90);g.strokeRect(58,58,w-116,h-116);for(const [x,y,sx,sy] of [[75,75,1,1],[w-75,75,-1,1],[75,h-75,1,-1],[w-75,h-75,-1,-1]]){g.save();g.translate(x,y);g.scale(sx,sy);g.beginPath();g.moveTo(0,150);g.bezierCurveTo(5,48,135,0,147,4);g.bezierCurveTo(81,20,25,72,50,92);g.bezierCurveTo(74,107,103,50,80,46);g.stroke();g.restore();}}
function cover(front){const c=skin('leather'),g=c.getContext('2d'),w=c.width,h=c.height;flourish(g,w,h);if(front){g.textAlign='center';g.fillStyle='#e9c976';g.shadowBlur=2;g.shadowColor='#231008';g.font='bold 74px Georgia';for(const [i,line] of ['The Book','of the Architect','and Useless'].entries())g.fillText(line,w/2,h*.40+i*100);}return c;}
const leather=texture(skin('leather')),paper=texture(skin('paper')),frontTex=texture(cover(true)),backTex=texture(cover(false));
function mat(map){return new T.MeshStandardMaterial({map,roughness:.93,metalness:0,side:T.DoubleSide});}
const leatherMat=mat(leather),paperMat=mat(paper),frontMat=mat(frontTex),backMat=mat(backTex);
function box(w,h,d,m,x,y,z){const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);visual.add(mesh);return mesh;}
let left,right,coverMesh,closed,spine,leaf=null,turning=false;
const pageW=1.02,pageH=1.45,hingeY=-(pageH+.07)/2;
const hingeLocal=new T.Vector3(0,hingeY,-groundBase),hingeGround=new T.Vector3(0,0,-hingeY),hingeOffset=new T.Vector3(),scaleOffset=new T.Vector3();
const bookScale=()=>width()/(pageW*2+.18);
const surfaceMatrix=new T.Matrix4(),surfaceRight=new T.Vector3(),surfaceDown=new T.Vector3(),surfaceUp=new T.Vector3();
function surfaceOrientation(normal,out){
 if(ground.surface!=='wall')return out.setFromUnitVectors(worldUp,normal);
 // Project world vertical onto the wall; book's local Y points outward,
 // local +Z is down, and the text remains upright on the wall.
 surfaceUp.copy(worldUp).addScaledVector(normal,-worldUp.dot(normal)).normalize();
 surfaceDown.copy(surfaceUp).negate();surfaceRight.crossVectors(normal,surfaceDown).normalize();
 return out.setFromRotationMatrix(surfaceMatrix.makeBasis(surfaceRight,normal,surfaceDown));
}
const moveOffset=new T.Vector3(),moveRight=new T.Vector3(),moveNear=new T.Vector3(),moveNormal=new T.Vector3(),moveQuat=new T.Quaternion(),worldUp=new T.Vector3(0,1,0);
let placedScale=bookScale(),placedFacing=0,heightOffset=0,adjustMode='height',adjustPointer=null,adjustAxis=0,lastMoveFrame=null,movePointer=null,stickX=0,stickZ=0;
const moveStick=$('move-stick'),moveKnob=$('move-knob'),adjustStick=$('adjust-stick'),adjustKnob=$('adjust-knob');
const movementEnabled=()=>mode==='xr'&&ground.placed&&ground.visible&&ground.tracking;
function stopAdjust(){adjustPointer=null;adjustAxis=0;adjustKnob.style.transform='';}
function syncAdjust(){const rotating=adjustMode==='rotation';$('adjust-label').textContent=rotating?'Rotation':'Height';$('adjust-value').textContent=rotating?Math.round(Number($('yaw').value))+'°':heightOffset.toFixed(2)+' m';$('adjust-mode').textContent=rotating?'Switch to height':'Switch to rotation';$('adjust-mode').setAttribute('aria-pressed',String(rotating));adjustStick.setAttribute('aria-label',rotating?'Rotation joystick: left or right':'Height joystick: up or down');}
function adjustAt(e){const r=adjustStick.getBoundingClientRect(),radius=r.width*.32,x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;adjustAxis=Math.max(-1,Math.min(1,(adjustMode==='height'?-y:x)/radius));adjustKnob.style.transform=adjustMode==='height'?'translateY('+(-adjustAxis*radius)+'px)':'translateX('+(adjustAxis*radius)+'px)';}
adjustStick.addEventListener('pointerdown',e=>{if(!movementEnabled()||adjustPointer!==null)return;e.preventDefault();adjustPointer=e.pointerId;try{adjustStick.setPointerCapture(e.pointerId);}catch{}adjustAt(e);});
adjustStick.addEventListener('pointermove',e=>{if(e.pointerId===adjustPointer){e.preventDefault();adjustAt(e);}});
for(const type of ['pointerup','pointercancel','lostpointercapture'])adjustStick.addEventListener(type,e=>{if(e.pointerId===adjustPointer)stopAdjust();});
adjustStick.addEventListener('keydown',e=>{if(!movementEnabled())return;const axes=adjustMode==='height'?{ArrowUp:1,ArrowDown:-1}:{ArrowLeft:-1,ArrowRight:1};if(axes[e.key]){e.preventDefault();adjustAxis=axes[e.key];}});
adjustStick.addEventListener('keyup',stopAdjust);adjustStick.addEventListener('blur',stopAdjust);window.addEventListener('blur',stopAdjust);
$('adjust-mode').onclick=()=>{stopAdjust();adjustMode=adjustMode==='height'?'rotation':'height';syncAdjust();};
function stopMove(){movePointer=null;stickX=stickZ=0;lastMoveFrame=null;moveKnob.style.transform='';}
function resetMove(){stopMove();moveOffset.set(0,0,0);syncMove();}
function syncMove(){ $('move-distance').textContent=moveOffset.length().toFixed(2)+' m from placement'; }
function stickAt(e){const r=moveStick.getBoundingClientRect(),radius=r.width*.32,x=e.clientX-r.left-r.width/2,z=e.clientY-r.top-r.height/2,len=Math.max(radius,Math.hypot(x,z));stickX=x/len;stickZ=z/len;moveKnob.style.transform='translate('+stickX*radius+'px,'+stickZ*radius+'px)';}
moveStick.addEventListener('pointerdown',e=>{if(!movementEnabled()||movePointer!==null)return;e.preventDefault();movePointer=e.pointerId;try{moveStick.setPointerCapture(e.pointerId);}catch{}stickAt(e);});
moveStick.addEventListener('pointermove',e=>{if(e.pointerId===movePointer){e.preventDefault();stickAt(e);}});
for(const type of ['pointerup','pointercancel','lostpointercapture'])moveStick.addEventListener(type,e=>{if(e.pointerId===movePointer)stopMove();});
moveStick.addEventListener('keydown',e=>{if(!movementEnabled())return;const axes={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(axes[e.key]){e.preventDefault();[stickX,stickZ]=axes[e.key];}});
moveStick.addEventListener('keyup',stopMove);moveStick.addEventListener('blur',stopMove);
window.addEventListener('blur',stopMove);
$('reset-move').onclick=resetMove;
function integrateMove(t){
 if(!movementEnabled()){stopMove();stopAdjust();return;}
 const dt=lastMoveFrame===null?0:Math.max(0,Math.min(.05,(t-lastMoveFrame)/1000));lastMoveFrame=t;
 if(adjustAxis){
  if(adjustMode==='height')heightOffset=Math.max(0,Math.min(50,heightOffset+adjustAxis*dt*1.2));
  else $('yaw').value=(((Number($('yaw').value)+adjustAxis*dt*60+180)%360+360)%360)-180;
  syncControls();
 }
 if(!stickX&&!stickZ)return;
 const speed=1.2,heading=ground.facing;surfaceOrientation(moveNormal.fromArray(ground.normal),moveQuat);
 moveRight.set(Math.cos(heading),0,-Math.sin(heading)).applyQuaternion(moveQuat);moveNear.set(Math.sin(heading),0,Math.cos(heading)).applyQuaternion(moveQuat);
 moveOffset.addScaledVector(moveRight,stickX*speed*dt).addScaledVector(moveNear,stickZ*speed*dt);syncMove();
}
function panel(sign){let root=new T.Group();const blk=new T.Mesh(new T.BoxGeometry(pageW+.055,pageH+.07,.026),leatherMat);blk.position.set(sign*(pageW/2+.012),0,-.087);root.add(blk);const block=new T.Mesh(new T.BoxGeometry(pageW,pageH,.16),paperMat);block.position.set(sign*pageW/2,0,-.006);root.add(block);const face=new T.Mesh(new T.PlaneGeometry(pageW,pageH),paperMat);face.position.set(sign*pageW/2,0,.075);root.add(face);visual.add(root);return {root,face};}
left=panel(-1);right=panel(1);spine=box(.085,pageH+.04,.20,leatherMat,0,0,0);
closed=new T.Group();visual.add(closed);const block=new T.Mesh(new T.BoxGeometry(pageW,pageH,.15),paperMat);closed.add(block);const bottom=new T.Mesh(new T.BoxGeometry(pageW+.05,pageH+.07,.026),leatherMat);bottom.position.z=-.087;closed.add(bottom);const slab=new T.Mesh(new T.BoxGeometry(pageW+.05,pageH+.07,.026),leatherMat);slab.position.z=.09;closed.add(slab);const plane=new T.Mesh(new T.PlaneGeometry(pageW+.05,pageH+.07),frontMat);plane.position.z=.105;closed.add(plane);coverMesh=plane;
function releasePageMaterial(face){if(face.material!==paperMat){face.material.map?.dispose();face.material.dispose();face.material=paperMat;}}
function wrap(g,txt,x,y,maxWidth,lineHeight,draw){let count=0;for(const p of txt.replace(/\r\n/g,'\n').split('\n')){const words=p.split(/\s+/);let line='';for(const word of words){const test=line?line+' '+word:word;if(g.measureText(test).width>maxWidth&&line){if(draw)g.fillText(line,x,y+count*lineHeight);count++;line=word;}else line=test;}if(draw)g.fillText(line,x,y+count*lineHeight);count++;}return count;}
function pageCanvas(p,n){const c=skin('paper',31+n),g=c.getContext('2d'),w=c.width,h=c.height;g.textAlign='center';g.font='25px Georgia';g.fillStyle='#5e4327';g.fillText(String(n),w/2,h-46);return {c,g,w,h};}
async function renderPage(p,n){const {c,g,w,h}=pageCanvas(p,n);g.fillStyle='#2b180c';g.textAlign='left';if(!p){g.font='42px Georgia';g.fillText('Original material pending',90,170);return c;}
 if(p.kind==='text'){let text=p.text.replace(/\*\*([^*]+)\*\*/g,'$1').replace(/\*([^*]+)\*/g,'$1');g.font='bold 50px Georgia';let heading=p.heading;let headCount=wrap(g,heading,75,92,w-150,58,true);let font=60;const maxW=w-150,top=125+headCount*58,bottom=h-100;const maxWord=text.split(/\s+/).reduce((d,v)=>v.length>d.length?v:d,'');for(;font>=13;font--){g.font=font+'px Georgia';if(g.measureText(maxWord).width<=maxW&&wrap(g,text,75,top,maxW,font*1.26,false)*font*1.26 <=bottom-top)break;}if(font<13){g.font='34px Georgia';g.fillText('Full original text in Read full spread',75,top);return c;}wrap(g,text,75,top,maxW,font*1.26,true);}
 else {try{const image=new Image();image.src=p.image;await image.decode();let k=Math.min((w-120)/image.naturalWidth,(h-150)/image.naturalHeight);g.drawImage(image,(w-image.naturalWidth*k)/2,(h-image.naturalHeight*k)/2,image.naturalWidth*k,image.naturalHeight*k);}catch{g.font='34px Georgia';g.fillText('Illustration could not load',75,120);}}return c;}
const isOpen=i=>i>0&&i<=SPREAD_COUNT;
const narration=new ReadAlong({audio:new Audio(),getPage:()=>page,turn:n=>turn(n),changed:syncNarration});
function syncNarration(r=narration){
 const label=r.active?(r.playing?'Pause narration':'Cancel narration'):'Play narration';
 for(const id of ['narration-toggle','clean-narration']){const b=$(id);b.textContent=label;b.disabled=!r.available||(!r.active&&(turning||page===SPREAD_COUNT+1))||(mode==='xr'&&!ground.placed);b.setAttribute('aria-pressed',String(r.active));}
 $('narration-status').textContent=r.note;
}
$('narration-toggle').onclick=$('clean-narration').onclick=()=>narration.toggle();
fetch('./narration/manifest.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Narration unavailable');return r.json();}).then(m=>narration.setManifest(m)).catch(()=>narration.fail('Narration unavailable. Reload to retry.'));
function updatePageButtons(){ $('previous').disabled=turning||!book||page===0;$('next').disabled=turning||!book||page===SPREAD_COUNT+1;$('import').disabled=turning;$('reader').disabled=turning;syncNarration(); }
function showPage(idx){const open=isOpen(idx);closed.visible=!open;left.root.visible=right.root.visible=spine.visible=open;coverMesh.material=idx===SPREAD_COUNT+1?backMat:frontMat;$('spread').textContent=spreadLabel(idx);updatePageButtons();}
async function getSpreadMaterials(idx){if(!isOpen(idx))return [];const items=spreadPages(book,idx),canvases=await Promise.all([renderPage(items[0],idx),renderPage(items[1],idx)]);return canvases.map(c=>new T.MeshBasicMaterial({map:texture(c),side:T.DoubleSide}));}
function freeMat(m){if(m&&m!==paperMat&&m!==frontMat&&m!==backMat){m.map?.dispose();m.dispose();}}
async function refresh(){const token=++drawToken,idx=page;showPage(idx);if(!isOpen(idx))return;
 const mats=await getSpreadMaterials(idx);if(token!==drawToken){mats.forEach(freeMat);return;}for(const [i,face] of [left.face,right.face].entries()){releasePageMaterial(face);face.material=mats[i];}
}
function leafGeometry(sign,back=false,height=pageH){const segments=32,g=new T.BufferGeometry(),uv=[],pos=new Float32Array((segments+1)*6),idx=[];for(let i=0;i<=segments;i++){const u=i/segments,frontU=sign>0?u:1-u;uv.push(back?1-frontU:frontU,0,back?1-frontU:frontU,1);if(i<segments){const a=i*2,b=a+2;if(sign>0)idx.push(a,b,a+1,b,b+1,a+1);else idx.push(a,a+1,b,b,a+1,b+1);}}g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);return g;}
function bendLeaf(l,p){const points=leafProfile(p,l.sign,l.width,32,l.cover?.38:1);for(const g of [l.front.geometry,l.back.geometry]){const a=g.attributes.position;for(let i=0;i<points.length;i++){const [x,z]=points[i];a.setXYZ(i*2,x,-l.height/2,z);a.setXYZ(i*2+1,x,l.height/2,z);}a.needsUpdate=true;g.computeBoundingSphere();}}
function finishTurn(){const l=leaf;if(!l)return;visual.remove(l.front,l.back);for(const m of [l.front,l.back]){m.geometry.dispose();m.material.dispose();}page=l.next;
 if(isOpen(page)){left.face.material=l.mats[0];right.face.material=l.mats[1];}else{left.face.material=right.face.material=paperMat;}
 l.old.forEach(freeMat);leaf=null;turning=false;document.documentElement.dataset.pageTurning='false';showPage(page);narration.finishedTurn();}
function animateLeaf(t){if(!leaf)return;let elapsed=(t-leaf.start)/leaf.duration;let p=Math.max(0,Math.min(1,elapsed));bendLeaf(leaf,p);if(p>=1)finishTurn();}
async function turn(n){if(turning||!book)return;const next=boundedSpread(page+n);if(next===page)return;narration.beforeTurn();turning=true;updatePageButtons();const token=++drawToken;let mats=[];
 try{mats=await getSpreadMaterials(next);if(token!==drawToken){mats.forEach(freeMat);turning=false;updatePageButtons();narration.fail('Page turn interrupted. Tap Play to retry.');return;}
 const old=[left.face.material,right.face.material],fromOpen=isOpen(page),toOpen=isOpen(next),sign=n>0?1:-1,frontMap=fromOpen?(sign>0?old[1].map:old[0].map):(page===0?frontTex:backTex),backMap=toOpen?(sign>0?mats[0].map:mats[1].map):(next===0?frontTex:backTex),cover=!fromOpen||!toOpen;
 // Under the turning sheet the incoming page is already visible. The outgoing
 // opposite page remains until the leaf crosses the spine.
 closed.visible=false;left.root.visible=right.root.visible=spine.visible=true;
 if(!fromOpen){left.face.material=right.face.material=paperMat;}
 if(toOpen){if(sign>0)right.face.material=mats[1];else left.face.material=mats[0];}
 else{if(sign>0)right.face.material=paperMat;else left.face.material=paperMat;}
 const height=cover?pageH+.035:pageH,width=cover?pageW+.027:pageW;
 const front=new T.Mesh(leafGeometry(sign,false,height),new T.MeshBasicMaterial({map:frontMap||paper,side:T.FrontSide}));
 const back=new T.Mesh(leafGeometry(sign,true,height),new T.MeshBasicMaterial({map:backMap||paper,side:T.BackSide}));
 front.frustumCulled=back.frustumCulled=false;front.renderOrder=back.renderOrder=3;
 leaf={front,back,old,mats,next,sign,height,width,cover,start:performance.now(),duration:pageTurnDuration($('page-speed').value,cover)};
 bendLeaf(leaf,0);visual.add(front,back);document.documentElement.dataset.pageTurning='true';
 }catch(e){mats.forEach(freeMat);turning=false;updatePageButtons();message('Page could not turn: '+e.message);narration.fail('Page could not turn. Tap Play to retry.');}}
$('previous').onclick=()=>turn(-1);$('next').onclick=()=>turn(1);
function renderReader(){const holder=$('read-content');holder.replaceChildren();if(page===0||page===SPREAD_COUNT+1){const h=document.createElement('h2');h.textContent=page===0?TITLE:'Back cover';holder.append(h);}else for(const p of spreadPages(book,page)){const pane=document.createElement('section');if(p.kind==='text'){const h=document.createElement('h2');h.textContent=p.heading;const t=document.createElement('div');t.textContent=p.text;pane.append(h,t);}else{const im=document.createElement('img');im.src=p.image;im.alt=p.alt||'Original page illustration';pane.append(im);}holder.append(pane);}if(!book&&page>0&&page<=SPREAD_COUNT)holder.textContent='Original content has not yet arrived.';$('reading').showModal();}
$('reader').onclick=renderReader;$('close-reader').onclick=()=>$('reading').close();
function updateBook(b){book=validateBook(b);narration.setBook(book);$('notice').textContent='36 original story pages · 36 pictures · 39-rule mapping (Rule 20 partial)';refresh().catch(e=>message(e.message));}
$('import').onchange=async e=>{try{updateBook(JSON.parse(await e.target.files[0].text()));message('Complete book loaded.');}catch(err){message('Book not changed. '+err.message);}};
fetch('./book.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(b=>{if(b)updateBook(b);}).catch(e=>message('Book source could not load: '+e.message));
function resize(){if(session)return;const w=viewport.clientWidth,h=viewport.clientHeight;renderer.setSize(Math.max(1,w),Math.max(1,h),false);camera.aspect=w/h;camera.updateProjectionMatrix();}
function statusMode(next){mode=next;$('full-screen').hidden=next==='xr'&&!ground.placed;$('full-screen').disabled=starting;$('mode').textContent=next==='xr'?(ground.surface==='wall'?'Live wall AR':'Live ground AR'):'Book preview · camera-free';$('surface-mode').hidden=next==='xr'&&ground.placed;$('surface-mode').disabled=starting;$('surface-mode').textContent=ground.surface==='wall'?'Placement: Wall':'Placement: Ground';$('surface-mode').setAttribute('aria-pressed',String(ground.surface==='wall'));$('ar').textContent=ground.surface==='wall'?'Start Wall AR':'Start Ground AR';$('exit').hidden=next==='preview';$('place').hidden=next!=='xr'||ground.placed;$('place').disabled=!ground.tracking||!ground.candidate;$('reposition').hidden=next!=='xr'||!ground.placed;$('ar').disabled=starting||next!=='preview'||!navigator.xr;$('ar').hidden=next==='xr';$('swipe-pad').hidden=next==='xr'&&!ground.visible&&!cleanView;$('side').disabled=next!=='xr'||!ground.placed;$('tilt-control').hidden=next!=='xr'||!ground.placed;$('tilt').disabled=next!=='xr'||!ground.placed;$('move-control').hidden=next!=='xr'||!ground.placed;moveStick.setAttribute('aria-disabled',String(!movementEnabled()));adjustStick.setAttribute('aria-disabled',String(!movementEnabled()));$('reset-move').disabled=$('adjust-mode').disabled=!movementEnabled();if(!movementEnabled()){stopMove();stopAdjust();}$('face').disabled=next!=='xr'||!ground.placed||!ground.tracking||ground.surface==='wall';document.documentElement.classList.toggle('xr',next==='xr');document.documentElement.classList.toggle('placing',next==='xr'&&!ground.placed);$('scan-aim').hidden=next!=='xr'||ground.placed||!!ground.candidate;syncNarration();}
const notices={searching:'Aim the crosshair at the ground and move slowly. The green circle appears when the phone detects a surface; then tap Place book.', 'ground-found':'Ground detected. Put the marker on the ground where you want the book, then tap Place book.',placed:'Book fixed to the selected ground position. Use Book tilt to raise it. Walk around it. Swipe across the book to turn pages.',anchored:'Book attached to the ground anchor. Use Book tilt to raise it. Walk around it. Swipe across the book to turn pages.','tracking-lost':'Tracking paused. Move slowly and keep the ground in view; the book stays hidden until tracking returns.','anchor-lost':'Ground anchor tracking paused. Move slowly to recover, or reposition the book.'};
let lastStatus='';
const wallNotices={searching:'Aim the crosshair at a wall and move slowly. The green circle appears on a detected vertical surface; tap Place book.', 'ground-found':'Wall detected. Aim at the chosen spot and tap Place book.',placed:'Book fixed to the wall. Swipe across the book to turn pages.',anchored:'Book attached to the wall anchor. Swipe across the book to turn pages.','tracking-lost':'Tracking paused. Keep the wall in view; the book stays hidden until tracking returns.','anchor-lost':'Wall anchor tracking paused. Move slowly to recover, or reposition the book.'};
function syncGround(){statusMode('xr');if(lastStatus!==ground.status){lastStatus=ground.status;const ns=ground.surface==='wall'?wallNotices:notices;message(ns[ground.status]||ns.searching);}}
function resetGround(){if(narration.active)narration.pause();ground.clear();resetMove();stopAdjust();heightOffset=0;adjustMode='height';$('yaw').value=0;$('side').value=0;$('tilt').value=0;syncControls();group.visible=false;guide.visible=false;syncGround();}
async function startAR(){
 if(starting||mode!=='preview')return;if(narration.active)narration.pause();starting=true;statusMode(mode);let s;
 try{
  if(!navigator.xr)throw Error('World tracking is not available in this browser.');
  s=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['local','dom-overlay','hit-test'],optionalFeatures:['anchors'],domOverlay:{root:$('overlay')}});
  session=s;group.visible=false;s.addEventListener('end',()=>finish(s),{once:true});s.addEventListener('visibilitychange',()=>{if(session===s&&s.visibilityState!=='visible'){ground.lose();group.visible=guide.visible=false;syncGround();}});
  scene.background=null;renderer.setClearColor(0,0);camera.position.set(0,0,0);camera.quaternion.identity();await renderer.xr.setSession(s);if(session!==s)return;
  const ref=renderer.xr.getReferenceSpace();if(!ref)throw Error('A stable local ground reference was unavailable.');
  const viewer=await s.requestReferenceSpace('viewer');const hitSource=await s.requestHitTestSource({space:viewer});if(session!==s){hitSource.cancel();return;}
  ground.begin(s,ref,hitSource);ref.addEventListener?.('reset',()=>{if(session===s)resetGround();});
  lastStatus='';resetMove();stopAdjust();heightOffset=0;adjustMode='height';$('yaw').value=0;$('side').value=0;$('tilt').value=0;syncControls();syncGround();
 }catch(e){if(s&&session===s)await s.end().catch(()=>{});message('Ground AR could not start: '+e.message+'. Use supported Android Chrome and Google Play Services for AR. The book preview remains available.');}
 finally{starting=false;statusMode(mode);}
}
$('ar').onclick=startAR;
$('surface-mode').onclick=()=>{if(starting||ground.placed)return;ground.selectSurface(ground.surface==='wall'?'ground':'wall');guide.visible=false;lastStatus='';if(mode==='xr')syncGround();else{statusMode('preview');message(ground.surface==='wall'?'Wall selected. Start Wall AR and aim at a vertical surface.':'Ground selected. Start Ground AR and aim at an upward-facing surface.');}};
function finish(s){if(session!==s)return;if(narration.active)narration.pause();setClean(false);ground.end();session=null;guide.visible=false;scene.background=new T.Color(0x241811);renderer.setClearColor(0x241811,1);group.visible=true;lastStatus='';statusMode('preview');queueMicrotask(resize);}
$('exit').onclick=()=>session?.end().catch(e=>message(e.message));
function syncClean(){document.documentElement.classList.toggle('clean-view',cleanView);$('clean-actions').hidden=!cleanView||!revealView;$('clean-exit').hidden=mode!=='xr';statusMode(mode);}
function setClean(value){cleanView=value;revealView=false;stopMove();stopAdjust();syncClean();if(!value&&ownsFullscreen){ownsFullscreen=false;if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});}if(!session)queueMicrotask(resize);}
$('full-screen').onclick=async()=>{if(mode==='xr'&&!ground.placed)return;setClean(true);if(mode==='preview'&&!document.fullscreenElement&&document.documentElement.requestFullscreen){try{await document.documentElement.requestFullscreen();ownsFullscreen=!!document.fullscreenElement;}catch{}}};
$('show-controls').onclick=()=>setClean(false);
$('clean-exit').onclick=()=>{setClean(false);session?.end().catch(e=>message(e.message));};
document.addEventListener('fullscreenchange',()=>{if(ownsFullscreen&&!document.fullscreenElement){ownsFullscreen=false;setClean(false);}else if(!session)resize();});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&cleanView)setClean(false);});
function placeBook(){if(!ground.place(performance.now())){message(ground.surface==='wall'?'No recent wall detection. Aim at a vertical surface and wait for the green circle.':'No recent ground detection. Aim down and wait for a ground marker.');return;}placedScale=bookScale();placedFacing=ground.facing;resetMove();stopAdjust();heightOffset=0;guide.visible=false;syncGround();}
$('place').onclick=placeBook;$('reposition').onclick=resetGround;
$('overlay').addEventListener('beforexrselect',e=>{if(e.target.closest('button,input,summary,dialog,a,#swipe-pad,#move-stick,#adjust-stick,#clean-actions'))e.preventDefault();});
$('face').onclick=()=>{if(ground.placed&&ground.tracking&&ground.viewer){const v=ground.viewer,p=ground.position;if(ground.surface!=='wall')ground.facing=Math.atan2(v[0]-p[0],v[2]-p[2]);}$('yaw').value=0;syncControls();};
// The DOM overlay receives touch events during WebXR, while the canvas does
// not. Start a swipe only when the pointer ray intersects the visible book.
const pad=$('swipe-pad'),raycaster=new T.Raycaster();let swipe=null,cleanTap=null;
function touchIsBook(e){
 if(!book||turning||!group.visible)return false;
 const r=pad.getBoundingClientRect();if(r.width<=0||r.height<=0)return false;
 const ndc=new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
 let ray;
 if(mode==='xr'){
  if(!ground.visible||!ground.viewMatrix||!ground.projectionMatrix)return false;
  const world=new T.Matrix4().fromArray(ground.viewMatrix),invProj=new T.Matrix4().fromArray(ground.projectionMatrix).invert();
  ray=new T.Ray(new T.Vector3().setFromMatrixPosition(world),new T.Vector3(ndc.x,ndc.y,.5).applyMatrix4(invProj).normalize().transformDirection(world));
 }else{camera.updateMatrixWorld(true);raycaster.setFromCamera(ndc,camera);ray=raycaster.ray.clone();}
 group.updateMatrixWorld(true);ray.applyMatrix4(visual.matrixWorld.clone().invert());
 const z=isOpen(page)?.075:.105;
 if(Math.abs(ray.direction.z)<.0001)return false;
 const t=(z-ray.origin.z)/ray.direction.z;if(t<0)return false;
 const point=ray.at(t,new T.Vector3()),halfWidth=(isOpen(page)?pageW+.06:(pageW+.05)/2)+.12;
 return Math.abs(point.x)<=halfWidth&&Math.abs(point.y)<=pageH/2+.12;
}
pad.addEventListener('pointerdown',e=>{
 if(cleanView&&e.isPrimary&&e.button===0){cleanTap={id:e.pointerId,x:e.clientX,y:e.clientY};try{pad.setPointerCapture(e.pointerId);}catch{}}
 if(swipe||!e.isPrimary||e.button!==0||!touchIsBook(e))return;
 swipe={id:e.pointerId,x:e.clientX,y:e.clientY};try{pad.setPointerCapture(e.pointerId);}catch{}e.preventDefault();
});
pad.addEventListener('pointerup',e=>{
 if(cleanTap?.id===e.pointerId){const t=cleanTap;cleanTap=null;if(cleanView&&Math.hypot(e.clientX-t.x,e.clientY-t.y)<12){revealView=!revealView;syncClean();}}
 if(!swipe||swipe.id!==e.pointerId)return;const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;swipe=null;
 if(Math.abs(dx)>=40&&Math.abs(dx)>Math.abs(dy)*1.25){e.preventDefault();turn(dx<0?1:-1);}
});
for(const type of ['pointercancel','lostpointercapture'])pad.addEventListener(type,()=>{swipe=null;cleanTap=null;});
function syncControls(){for(const id of ['side','yaw','tilt'])$(id+'-val').textContent=Number($(id).value).toFixed(id==='side'?2:0)+(id==='side'?' m':'°');$('width-val').textContent=$('width').value+'% · '+width().toFixed(2)+' m';$('page-speed-val').textContent=Number($('page-speed').value).toFixed(1)+' s';syncAdjust();}for(const id of ['width','side','yaw','tilt','page-speed'])$(id).oninput=syncControls;
function updateGroundVisual(){
 const scale=bookScale();
 group.visible=ground.visible&&ground.placed&&!!ground.position;guide.visible=!!ground.candidate&&!ground.placed&&ground.tracking;
 if(guide.visible){guide.position.fromArray(ground.candidate.point).addScaledVector(new T.Vector3(...ground.candidate.normal),.004);guide.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(...ground.candidate.normal));}
 if(group.visible){const up=new T.Vector3(0,1,0),normal=new T.Vector3(...ground.normal),groundTilt=surfaceOrientation(normal,new T.Quaternion()),heading=new T.Quaternion().setFromAxisAngle(up,ground.facing+yaw());group.quaternion.copy(groundTilt).multiply(heading);group.position.fromArray(ground.position);const lateral=new T.Vector3(Math.cos(placedFacing),0,-Math.sin(placedFacing)).applyQuaternion(groundTilt);group.position.addScaledVector(lateral,side()).addScaledVector(moveOffset,1).addScaledVector(normal,-moveOffset.dot(normal));
 // Preserve the original near-edge hinge in world space while scaling.
 // The tracked ground hit stays immutable; only the model's origin offsets.
 const baseHeading=new T.Quaternion().setFromAxisAngle(up,placedFacing);group.position.add(scaleOffset.copy(hingeGround).multiplyScalar(placedScale).applyQuaternion(baseHeading).applyQuaternion(groundTilt));group.position.sub(scaleOffset.copy(hingeGround).multiplyScalar(scale).applyQuaternion(group.quaternion));if(ground.surface==='wall')group.position.addScaledVector(surfaceUp,heightOffset);else group.position.y+=heightOffset;}
 group.scale.setScalar(scale);visual.rotation.set(-Math.PI/2+tilt(),0,0);visual.position.copy(hingeGround).sub(hingeOffset.copy(hingeLocal).applyQuaternion(visual.quaternion));
}
function processXR(t,xrFrame){if(!xrFrame){ground.lose();group.visible=guide.visible=false;syncGround();return;}ground.update(xrFrame,t);integrateMove(t);updateGroundVisual();syncGround();}
function frame(t,xrFrame){animateLeaf(t);if(mode==='xr'){processXR(t,xrFrame);}else if(session){group.visible=guide.visible=false;}
 else{const w=width(),tangent=Math.tan(camera.fov*Math.PI/360),viewH=viewport.clientHeight||1,top=cleanView?viewH*.04:$('mode').getBoundingClientRect().bottom+10,bottom=cleanView?viewH*.96:$('controls').getBoundingClientRect().top-8,room=Math.max(.16,(bottom-top)/viewH),closedPage=!leaf&&(page===0||page===SPREAD_COUNT+1),worldHeight=w*(pageH+.07)/(pageW*2+.18);
 const fit=Math.max(2.0,w*(closedPage?.56:1)/(2*tangent*Math.min(1,camera.aspect))*.98,worldHeight/(2*tangent*room)*1.06);
 const offset=(viewH/2-(top+bottom)/2)/viewH*2*fit*tangent;
 camera.position.set(0,0,fit);camera.lookAt(0,0,0);group.position.set(0,offset,0);group.rotation.set(0,yaw(),0);group.visible=true;group.scale.setScalar(width()/(pageW*2+.18));visual.rotation.set(0,0,0);visual.position.set(0,0,0);}
 renderer.render(scene,camera);}
// Test entrypoint uses the same placement controller and rendered transforms as
// real sessions; it does not make any claim of physical device verification.
if(new URL(location.href).searchParams.has('test'))window.__BOOK={ground,group,visual,guide,renderer,narration,processXR,updateGroundVisual,statusMode,touchIsBook,animateLeaf,get page(){return page;},get leaf(){return leaf;},get closed(){return closed;},get left(){return left;},get right(){return right;}};
window.addEventListener('resize',resize);window.addEventListener('pagehide',()=>{narration.pause();if(session)session.end().catch(()=>{});});resize();statusMode('preview');syncControls();refresh();renderer.setAnimationLoop(frame);document.documentElement.dataset.ready='true';message(navigator.xr?'Start Ground AR to place the book on a detected flat surface. The preview is camera-free.':'Ground AR is unavailable in this browser. The camera-free book preview is available.');
