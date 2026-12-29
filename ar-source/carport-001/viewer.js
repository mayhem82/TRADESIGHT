import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {setupAR} from './ar.js';
import {addStructure,seeInside} from './structure.js';
let inside=false;
const mount=document.getElementById('viewer'),status=document.getElementById('load-status'),canvas=document.createElement('canvas');mount.append(canvas);
const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setClearColor(0xeef2ef,1);renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.02,100),controls=new OrbitControls(camera,canvas),machine=new THREE.Group(),contents=new THREE.Group();scene.add(machine);machine.add(contents);
scene.add(new THREE.HemisphereLight(0xffffff,0x657563,2.5));const light=new THREE.DirectionalLight(0xffffff,2.2);light.position.set(-6,12,9);scene.add(light);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(16,15),new THREE.MeshStandardMaterial({color:0xcbd5c0,side:THREE.DoubleSide}));floor.rotation.x=-Math.PI/2;floor.position.set(-4,-1.4,3.5);scene.add(floor);
const loader=new GLTFLoader(),models={},mixers={};let selected=new URLSearchParams(location.search).get('example')==='B'?'B':'A',ready=false,ar=null,running=false,gateTime=0,lastTime=0,roofVisible=true,contextVisible=true,retainingVisible=true;
canvas.style.touchAction='none';canvas.setAttribute('aria-label','Full-size carport AR model');
function draw(){renderer.render(scene,camera);}
function fit(dir=[1,.7,1.1]){if(!ready||ar?.isActive())return;const box=new THREE.Box3().setFromObject(contents),c=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),distance=Math.max(size.x,size.y,size.z)/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))*1.2/Math.min(1,camera.aspect);camera.up.set(0,1,0);if(dir[0]===0&&dir[1]===1&&dir[2]===0)camera.up.set(0,0,-1);camera.position.copy(c).add(new THREE.Vector3(...dir).normalize().multiplyScalar(distance));controls.target.copy(c);controls.update();draw();}
function resize(){if(ar?.isActive())return;renderer.setSize(mount.clientWidth,mount.clientHeight,false);camera.aspect=mount.clientWidth/mount.clientHeight;camera.updateProjectionMatrix();fit();}
new ResizeObserver(resize).observe(mount);window.addEventListener('resize',resize);controls.addEventListener('change',draw);
function setRunning(value){running=value;lastTime=0;const b=document.getElementById('cycle-gate');if(b)b.textContent=running?'Pause gate':'Cycle gate';const xrButton=document.getElementById('ar-pause');if(xrButton)xrButton.textContent=running?'Pause gate':'Cycle gate';}
function poseGate(time){gateTime=time;for(const code of ['A','B'])mixers[code]?.setTime(time);draw();}
function setGate(open){setRunning(false);poseGate(open?0:6);}
function visibility(){for(const model of Object.values(models))model.traverse(o=>{if(!o.isMesh)return;const n=o.name;o.visible=n==='CarportRoof'?roofVisible:n.startsWith('Timber')||n.startsWith('Gate')||n==='MeshGate'?contextVisible:n.includes('Fill')||n.startsWith('CarportRetaining')?retainingVisible:true;});draw();}
function structure(value){inside=value;for(const model of Object.values(models))seeInside(model,null,inside);seeInside(new THREE.Group(),floor,inside);if(inside){retainingVisible=true;visibility();}const b=document.getElementById('structure');if(b)b.textContent=inside?'Solid view':'Show structure';draw();}
function tapToInspect(){const ray=new THREE.Raycaster(),point=new THREE.Vector2();let down=null;
 canvas.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);
 canvas.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>8||ar?.isActive())return;const r=canvas.getBoundingClientRect();point.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(point,camera);
  const hits=ray.intersectObject(contents,true).filter(h=>h.object.visible);if(!hits.length)return;if(!inside){structure(true);status.textContent='Structure shown. Tap any part to name it.';return;}
  const hit=hits.find(h=>h.object.userData.label)||hits[0];status.textContent=hit.object.userData.label||hit.object.name.replace(/([a-z])([A-Z0-9])/g,'$1 $2');});
}
function select(code){if(!models[code])return;selected=code;contents.clear();contents.add(models[code]);visibility();mixers[code].setTime(gateTime);document.getElementById('option-label').textContent=code==='A'?'A - fence-side proposal':'B - 3 m inward alternative';
 for(const b of document.querySelectorAll('[data-example]'))b.setAttribute('aria-pressed',String(b.dataset.example===code));
 document.getElementById('setback').textContent=code==='A'?'0 m from assumed lane reference':'3 m inward from assumed lane reference';
 history.replaceState(null,'','?example='+code+location.hash);
if(!ar?.isActive())fit();draw();}
function button(label,fn,id){const b=document.createElement('button');b.textContent=label;if(id)b.id=id;b.onclick=fn;document.getElementById('controls').append(b);return b;}
button('Show structure',()=>structure(!inside),'structure');button('Open gate',()=>setGate(true));button('Close gate',()=>setGate(false));button('Cycle gate',()=>setRunning(!running),'cycle-gate');
button('Roof on/off',()=>{roofVisible=!roofVisible;visibility();});button('Gate & fence on/off',()=>{contextVisible=!contextVisible;visibility();});button('Retaining on/off',()=>{retainingVisible=!retainingVisible;visibility();});button('Isometric',()=>fit());button('Plan',()=>fit([0,1,0]));
for(const b of document.querySelectorAll('[data-example]'))b.onclick=()=>select(b.dataset.example);
Promise.all(['A','B'].map(async code=>{const asset=await loader.loadAsync('./carport-'+code.toLowerCase()+'.glb?v=2');models[code]=asset.scene;addStructure(THREE,asset.scene);mixers[code]=new THREE.AnimationMixer(asset.scene);mixers[code].clipAction(asset.animations[0]).play();mixers[code].setTime(0);})).then(()=>{
 ready=true;status.textContent='Ready. Place the marker on the lane-level corner reference.';select(selected);
 tapToInspect();
 ar=setupAR({THREE,renderer,scene,camera,controls,machine,contents,floor,setRunning,isRunning:()=>running});
 const overlay=document.querySelector('#ar-overlay > div:last-child');
 for(const [text,fn] of [['A · fence-side',()=>select('A')],['B · 3 m inward',()=>select('B')],['Structure',()=>structure(!inside)],['Roof',()=>{roofVisible=!roofVisible;visibility();}],['Open gate',()=>setGate(true)],['Close gate',()=>setGate(false)]]){const b=document.createElement('button');b.textContent=text;b.onclick=fn;overlay.append(b);}
 resize();
}).catch(e=>{status.textContent='Could not load the carport: '+e.message;});
renderer.setAnimationLoop((time,frame)=>{ar?.update(frame);if(running&&ready){const dt=lastTime?Math.min((time-lastTime)/1000,.1):0;lastTime=time;gateTime+=dt;for(const mixer of Object.values(mixers))mixer.setTime(gateTime);}draw();});
window.carportAR={select,setGate,getState:()=>({ready,example:selected,running,gateTime,roofVisible,contextVisible,retainingVisible,inside,footprintMetres:[6,6],lanePadEdgeMm:10,padFallMm:20,roofFallMm:50,anchorNativeMm:[17000,0,0],ar:ar?.getState(),gateNodes:models[selected]?['MeshGate','GateShadeCloth','GateRunningGear'].map(id=>({id,z:models[selected].getObjectByName(id)?.position.z})):[]})};
