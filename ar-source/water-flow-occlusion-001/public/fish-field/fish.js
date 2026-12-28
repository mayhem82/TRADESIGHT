import * as T from 'three';
import {Crowd,MAX_COUNT,profile,clamp,MAX_FISH_SCALE} from './crowd.js?v=fish-15';
import {fishBody,fishMaterials,attachSwimShader,bendOffset,bendSlope} from './fish-skin.js?v=fish-13';
let materials,geometry,grass,shadowTexture;
export const groundTexture=()=>grass;
const group=(parent,x=0,y=0,z=0)=>{const o=new T.Group();o.position.set(x,y,z);parent?.add(o);return o;};
function fin(points){const s=new T.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();const g=new T.ShapeGeometry(s),uv=g.getAttribute('uv');g.computeBoundingBox();const b=g.boundingBox;for(let i=0;i<uv.count;i++)uv.setXY(i,(uv.getX(i)-b.min.x)/(b.max.x-b.min.x),(uv.getY(i)-b.min.y)/(b.max.y-b.min.y));return g;}
export async function loadFishTextures(renderer,photoLoader){
 const floor=document.createElement('canvas');floor.width=floor.height=256;const c=floor.getContext('2d');
 c.fillStyle='#526c61';c.fillRect(0,0,256,256);
 for(let i=0;i<4100;i++){const x=((i*853)%65521)%256,y=((i*1999)%32749)%256;c.fillStyle=i%3?'#83917a40':'#263f3845';c.fillRect(x,y,1+i%3,1+i%2);}
 grass=new T.CanvasTexture(floor);grass.colorSpace=T.SRGBColorSpace;grass.wrapS=grass.wrapT=T.RepeatWrapping;grass.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 const shadow=document.createElement('canvas');shadow.width=shadow.height=64;const sx=shadow.getContext('2d'),grad=sx.createRadialGradient(32,32,3,32,32,31);grad.addColorStop(0,'rgba(0,0,0,.32)');grad.addColorStop(1,'rgba(0,0,0,0)');sx.fillStyle=grad;sx.fillRect(0,0,64,64);shadowTexture=new T.CanvasTexture(shadow);
 materials=await fishMaterials(renderer,photoLoader);
 geometry={perchBody:fishBody(true),bassBody:fishBody(false),sphere:new T.SphereGeometry(1,16,10),bassTail:fin([[0,.012],[.030,.025],[.066,.059],[.061,.028],[.041,0],[.061,-.030],[.066,-.057],[.028,-.023],[0,-.012]]).rotateY(Math.PI/2),perchTail:fin([[0,.013],[.024,.028],[.050,.046],[.064,.043],[.068,.026],[.068,-.027],[.064,-.043],[.051,-.046],[.024,-.027],[0,-.013]]).rotateY(Math.PI/2),spines:fin([[0,0],[.014,.049],[.022,.041],[.031,.063],[.039,.048],[.049,.064],[.057,.044],[.068,.054],[.075,.036],[.088,.042],[.101,0]]).rotateY(Math.PI/2),dorsal:fin([[0,0],[.021,.063],[.053,.054],[.092,0]]).rotateY(Math.PI/2),pectoral:fin([[0,0],[.025,-.025],[.058,-.065],[.057,-.015]]).rotateX(Math.PI/2),shadow:new T.PlaneGeometry(1,1)};
 geometry.largePerchBody=fishBody(true,{segments:14,steps:1});geometry.largeBassBody=fishBody(false,{segments:14,steps:1});geometry.largeEye=new T.SphereGeometry(1,8,6);
 geometry.anal=geometry.dorsal.clone().rotateZ(Math.PI);geometry.pectoralLeft=geometry.pectoral.clone().rotateZ(Math.PI);
}
export const schoolSpecies=(mode,index)=>mode==='mixed'?(index%2?'bass':'perch'):mode;
export function createRig(p,species='perch'){
 const gold=species==='perch';
 const root=group(),parts=[],slots={},body=group(root),tail=group(body,0,-.004,-.151),rear=group(body,0,gold?.042:.033,-.053),anal=group(body,0,gold?-.028:-.022,-.083);
 function part(parent,g,m,x,y,z,sx=1,sy=1,sz=1){const node=new T.Object3D();node.position.set(x,y,z);node.scale.set(sx,sy,sz);parent.add(node);const key=g+':'+m,slot=slots[key]||0;slots[key]=slot+1;parts.push({node,geometry:geometry[g],material:m,key,slot});return node;}
 part(body,gold?'perchBody':'bassBody','body',0,0,0);
 if(gold)part(tail,'perchTail','fin',0,0,.006,1,.97,.92);
 else part(tail,'bassTail','fin',0,0,.006,1,.93,.94);
 part(body,'spines','fin',0,gold?.063:.049,.055,1,gold?.76:.92,gold?.9:.96);
 part(rear,'dorsal','fin',0,0,0,1,gold?.57:.56,gold?.68:.62);
 part(anal,'anal','fin',0,0,0,1,.37,.48);
 const fins=[];
 for(const side of [-1,1]){
  part(body,'sphere','eye',side*(gold?.029:.026),gold?.005:.012,.103,.0065,.008,.009);
  part(body,'sphere','pupil',side*(gold?.0335:.031),gold?.005:.012,.105,.004,.0058,.0054);
  const hinge=group(body,side*.032,-.018,.040);part(hinge,side<0?'pectoralLeft':'pectoral','fin',0,0,0,.82,1,1);fins.push({hinge,side});
 }
 return{root,body,tail,rear,anal,bend:0,fins,parts,slots,profile:p,species,lastYaw:null,lastTime:null,bank:0};
}
export function poseRig(rig,a,time,size,heightSpread=0){
 const p=rig.profile,activity=Math.min(1,a.stride),phase=a.phase+time*(rig.species==='bass'?2.1:1.7);
 const dt=rig.lastTime===null?0:time-rig.lastTime;
 if(dt>0){const turn=Math.atan2(Math.sin(a.yaw-rig.lastYaw),Math.cos(a.yaw-rig.lastYaw));rig.bank+=(Math.max(-.23,Math.min(.23,-turn/Math.max(dt,.01)*.042))-rig.bank)*Math.min(1,dt*10);}
 if(dt<0)rig.bank=0;
 rig.lastTime=time;rig.lastYaw=a.yaw;
 const band=(((a.index*7)%10)+p.hue*.68)/10;
 const wave=.46*time+p.phase;
 const level=.08+band*.83+Math.sin(wave)*.075;
 rig.root.position.set(a.x,(.13+.08*p.factor)*size+(.033*Math.sin(time*1.32+p.phase)+.016*Math.sin(time*.71+p.phase*1.9))*size+heightSpread*level,a.z);
 rig.root.rotation.set(0,a.yaw,0);rig.root.scale.setScalar(size*p.factor);
 rig.body.rotation.z=rig.bank+Math.sin(phase)*(.025+.06*activity)+(a.floodRoll||0);rig.body.rotation.x=-.095*Math.cos(time*1.32+p.phase)-Math.min(.18,heightSpread*.10)*Math.cos(wave)+(a.floodPitch||0);
 rig.bend=Math.sin(phase-.65)*(.018+.036*activity);
 for(const hinge of [rig.tail,rig.rear,rig.anal]){
  const z=hinge.position.z;hinge.position.x=bendOffset(z,rig.bend);hinge.rotation.y=Math.atan(bendSlope(z,rig.bend));
 }
 rig.tail.rotation.y+=Math.sin(phase-1.35)*(.07+.13*activity);
 for(const {hinge,side} of rig.fins){hinge.rotation.y=side*(.36+.25*Math.cos(phase+side*.3));hinge.rotation.z=side*(.22+.24*Math.sin(phase*.8+side));}
 rig.root.updateMatrixWorld(true);
}
export class FishField{
 constructor({count,seed,size=1,spread=1,species='mixed',heightSpread=.9,shape='circle',riverWidth=3,riverLength=20}){
  this.seed=seed;this.species=species;this.heightSpread=clamp(heightSpread,0,2.5);this.root=new T.Group();this.layoutRoot=new T.Group();this.root.add(this.layoutRoot);this.visual=new T.Group();this.layoutRoot.add(this.visual);this.largeSchool=count>300;this.capacity=this.largeSchool?MAX_COUNT:300;this.rigs=Array.from({length:this.capacity},(_,i)=>createRig(profile(seed,i),schoolSpecies(species,i)));this.sim=new Crowd({count,seed,size,spread,shape,riverWidth,riverLength});this.batches=[];this.ownedMaterials=[];this.boundaryVisible=false;this.rulerVisible=false;
  this.byKey=new Map();
  const counts={perch:0,bass:0};
  for(const rig of this.rigs)rig.instanceIndex=counts[rig.species]++;
  for(const species of Object.keys(counts)){
   if(!counts[species])continue;
   const rig=this.rigs.find(r=>r.species===species);
   for(const [key,per] of Object.entries(rig.slots)){
    const part=rig.parts.find(p=>p.key===key),mat=materials[species][part.material].clone();mat.userData.baseOpacity=mat.opacity;this.ownedMaterials.push(mat);
    const isBody=part.material==='body';
    const base=this.largeSchool?(isBody?(species==='perch'?geometry.largePerchBody:geometry.largeBassBody):part.key.startsWith('sphere:')?geometry.largeEye:part.geometry):part.geometry;
    const geo=isBody?base.clone():base;
    const bend=isBody?new T.InstancedBufferAttribute(new Float32Array(counts[species]*per),1).setUsage(T.DynamicDrawUsage):null;
    if(bend){geo.setAttribute('swimBend',bend);attachSwimShader(mat);}
    const mesh=new T.InstancedMesh(geo,mat,counts[species]*per);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.name=species+':'+key;this.visual.add(mesh);
    const batch={key,per,mesh,species,bend};this.batches.push(batch);this.byKey.set(mesh.name,batch);
   }
  }
  for(const rig of this.rigs){const value=.84+rig.profile.hue*.16,tint=new T.Color(value,value,value);for(const part of rig.parts){const b=this.byKey.get(rig.species+':'+part.key);b.mesh.setColorAt(rig.instanceIndex*b.per+part.slot,tint);}}
  for(const b of this.batches)b.mesh.instanceColor.needsUpdate=true;
  const shadowMat=new T.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false,opacity:.6});shadowMat.userData.baseOpacity=.6;this.ownedMaterials.push(shadowMat);this.shadows=new T.InstancedMesh(geometry.shadow,shadowMat,this.capacity);this.shadows.frustumCulled=false;this.visual.add(this.shadows);
  this.guide=new T.Mesh(new T.RingGeometry(.10,.105,40),new T.MeshBasicMaterial({color:0xcde9ad,side:T.DoubleSide,depthTest:false}));this.guide.rotation.x=-Math.PI/2;this.guide.visible=false;this.root.add(this.guide);
  this.boundary=new T.Mesh(new T.TorusGeometry(1,.002,4,96),new T.MeshBasicMaterial({color:0x93b778,transparent:true,opacity:.65}));this.boundary.rotation.x=Math.PI/2;this.boundary.visible=false;this.layoutRoot.add(this.boundary);
  this.riverBoundary=new T.LineLoop(new T.BufferGeometry().setFromPoints([new T.Vector3(-1,0,-1),new T.Vector3(1,0,-1),new T.Vector3(1,0,1),new T.Vector3(-1,0,1)]),new T.LineBasicMaterial({color:0xb8d995,transparent:true,opacity:.9}));this.riverBoundary.visible=false;this.layoutRoot.add(this.riverBoundary);
  this.ruler=new T.Group();this.ruler.visible=false;this.ruler.userData.lengthMetres=1;this.layoutRoot.add(this.ruler);const rulerMat=new T.MeshBasicMaterial({color:0xe4d398});for(let i=-1;i<=10;i++){const m=new T.Mesh(new T.BoxGeometry(i===-1?1:.002,.003,i===-1?.008:i%5===0?.05:.025),rulerMat);m.position.set(i===-1?.5:i/10,0,i===-1?0:.01);this.ruler.add(m);}
  this.shadowPose=new T.Object3D();this.renderSphere=new T.Sphere();this.renderColour=new T.Color();this.configure({count,size,spread,shape,riverWidth,riverLength});
 }
 configure({count,size,spread,shape,riverWidth,riverLength}){this.sim.configure({count,size,spread,shape,riverWidth,riverLength});this.updateBounds();this.showBoundary(this.boundaryVisible);const counts={perch:0,bass:0};for(let i=0;i<this.sim.agents.length;i++)counts[this.rigs[i].species]++;for(const b of this.batches)b.mesh.count=counts[b.species]*b.per;this.shadows.count=this.sim.agents.length;this.update(0,1,false);}
 updateBounds(){const base=this.sim.radius+.25*this.sim.size;this.bounds={radius:this.rulerVisible?Math.hypot(base+.10,.6):Math.max(.4,base),height:.43*this.sim.size*MAX_FISH_SCALE+this.heightSpread};this.boundary.scale.setScalar(this.sim.radius);this.boundary.position.y=.002;this.riverBoundary.scale.set(this.sim.halfWidth??1,1,this.sim.halfLength??1);this.ruler.position.set(-.5,.003,base+.05);}
 setHeightSpread(value){this.heightSpread=clamp(value,0,2.5);this.updateBounds();this.update(0,1,false);}
 setRuler(visible){this.rulerVisible=visible;this.ruler.visible=visible;this.updateBounds();}
 setBoundary(visible){this.boundaryVisible=visible;this.showBoundary(visible);}
 setHeading(radians){this.layoutRoot.rotation.y=radians;}
 showBoundary(visible){const river=this.sim.shape==='river';this.boundary.visible=visible&&!river;this.riverBoundary.visible=visible&&river;}
 restart(){this.sim.time=0;this.sim.resetPositions();this.updateBounds();this.update(0,1,false);}
 update(dt,speed,playing=true,frustum=null){
  if(playing)this.sim.update(dt,speed);
  const {travelX,travelZ}=this.sim;
  this.layoutRoot.position.set(travelX,0,travelZ);
  this.riverBoundary.position.y=.003;
  this.ruler.position.x=-.5;this.ruler.position.z=this.sim.shape==='river'?Math.min(1,this.sim.halfLength):this.sim.radius+.25*this.sim.size+.05;

  if(frustum)this.visual.updateWorldMatrix(true,false);
  const visible={perch:0,bass:0};
  let shadowIndex=0;
  for(let i=0;i<this.sim.agents.length;i++){
   const a=this.sim.agents[i],rig=this.rigs[i];if(a.floodHidden)continue;
   if(frustum){const sphere=this.renderSphere;sphere.center.set(a.x,.25*this.sim.size+this.heightSpread/2,a.z).applyMatrix4(this.visual.matrixWorld);sphere.radius=.65*this.sim.size+this.heightSpread/2;if(!frustum.intersectsSphere(sphere))continue;}
   poseRig(rig,a,this.sim.time,this.sim.size,this.heightSpread);
   const slot=visible[rig.species]++,value=.84+rig.profile.hue*.16;
   for(const part of rig.parts){const batch=this.byKey.get(rig.species+':'+part.key);const index=slot*batch.per+part.slot;batch.mesh.setMatrixAt(index,part.node.matrixWorld);batch.bend?.setX(index,rig.bend);if(this.largeSchool)batch.mesh.setColorAt(index,this.renderColour.setRGB(value,value,value));}
   if(this.shadows.visible){const o=this.shadowPose;o.position.set(a.x,.0007,a.z);o.rotation.set(-Math.PI/2,0,-a.yaw);o.scale.set(.14*this.sim.size*a.factor,.37*this.sim.size*a.factor,1);o.updateMatrix();this.shadows.setMatrixAt(shadowIndex++,o.matrix);}
  }
  for(const b of this.batches){b.mesh.count=visible[b.species]*b.per;b.mesh.instanceMatrix.needsUpdate=true;if(b.bend)b.bend.needsUpdate=true;if(this.largeSchool)b.mesh.instanceColor.needsUpdate=true;}this.shadows.count=shadowIndex;this.shadows.instanceMatrix.needsUpdate=true;
 }
 setOpacity(opacity){for(const m of this.ownedMaterials){m.opacity=m.userData.baseOpacity*opacity;m.transparent=m.opacity<1;m.depthWrite=!m.transparent;m.needsUpdate=true;}}
 setClipping(planes){for(const m of this.ownedMaterials){m.clippingPlanes=planes;m.needsUpdate=true;}}
 dispose(){for(const b of this.batches){b.mesh.dispose();if(b.bend)b.mesh.geometry.dispose();}this.shadows.dispose();for(const m of this.ownedMaterials)m.dispose();for(const m of [this.guide,this.boundary,this.riverBoundary,...this.ruler.children]){m.geometry.dispose();m.material.dispose();}}
}
