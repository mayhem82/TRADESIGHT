import * as T from 'three';
import {Crowd,MAX_COUNT,profile,clamp} from './crowd.js?v=fish-1';
let materials,geometry,grass,shadowTexture;
export const groundTexture=()=>grass;
const group=(parent,x=0,y=0,z=0)=>{const o=new T.Group();o.position.set(x,y,z);parent?.add(o);return o;};
function fin(points){const s=new T.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return new T.ShapeGeometry(s);}
export async function loadFishTextures(renderer){
 const floor=document.createElement('canvas');floor.width=floor.height=256;const c=floor.getContext('2d');
 c.fillStyle='#526c61';c.fillRect(0,0,256,256);
 for(let i=0;i<4100;i++){const x=((i*853)%65521)%256,y=((i*1999)%32749)%256;c.fillStyle=i%3?'#83917a40':'#263f3845';c.fillRect(x,y,1+i%3,1+i%2);}
 grass=new T.CanvasTexture(floor);grass.colorSpace=T.SRGBColorSpace;grass.wrapS=grass.wrapT=T.RepeatWrapping;grass.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 const shadow=document.createElement('canvas');shadow.width=shadow.height=64;const sx=shadow.getContext('2d'),grad=sx.createRadialGradient(32,32,3,32,32,31);grad.addColorStop(0,'rgba(0,0,0,.32)');grad.addColorStop(1,'rgba(0,0,0,0)');sx.fillStyle=grad;sx.fillRect(0,0,64,64);shadowTexture=new T.CanvasTexture(shadow);
 materials={body:new T.MeshPhysicalMaterial({color:0xffffff,metalness:.25,roughness:.32,clearcoat:.56}),belly:new T.MeshStandardMaterial({color:0xffffff,roughness:.58}),stripe:new T.MeshStandardMaterial({color:0x3f6665,roughness:.64}),fin:new T.MeshStandardMaterial({color:0xffffff,roughness:.56,side:T.DoubleSide}),eye:new T.MeshStandardMaterial({color:0xf8d599,roughness:.35}),pupil:new T.MeshStandardMaterial({color:0x11191b,roughness:.26})};
 geometry={sphere:new T.SphereGeometry(1,16,10),bassTail:fin([[0,.012],[.030,.025],[.066,.059],[.061,.028],[.041,0],[.061,-.030],[.066,-.057],[.028,-.023],[0,-.012]]).rotateY(Math.PI/2),perchTail:fin([[0,.013],[.024,.028],[.050,.046],[.064,.043],[.068,.026],[.068,-.027],[.064,-.043],[.051,-.046],[.024,-.027],[0,-.013]]).rotateY(Math.PI/2),spines:fin([[0,0],[.014,.049],[.022,.041],[.031,.063],[.039,.048],[.049,.064],[.057,.044],[.068,.054],[.075,.036],[.088,.042],[.101,0]]).rotateY(Math.PI/2),dorsal:fin([[0,0],[.021,.063],[.053,.054],[.092,0]]).rotateY(Math.PI/2),pectoral:fin([[0,0],[.025,-.025],[.058,-.065],[.057,-.015]]).rotateX(Math.PI/2),shadow:new T.PlaneGeometry(1,1)};
}
export const schoolSpecies=(mode,index)=>mode==='mixed'?(index%2?'bass':'perch'):mode;
export function createRig(p,species='perch'){
 const gold=species==='perch';
 const root=group(),parts=[],slots={},body=group(root),mid=group(body,0,0,-.075),tail=group(mid,0,0,-.060);
 function part(parent,g,m,x,y,z,sx=1,sy=1,sz=1){const node=new T.Object3D();node.position.set(x,y,z);node.scale.set(sx,sy,sz);parent.add(node);const key=g+':'+m,slot=slots[key]||0;slots[key]=slot+1;parts.push({node,geometry:geometry[g],material:m,key,slot});return node;}
 part(body,'sphere','body',0,gold?.006:0,gold?-.005:.012,gold?.051:.043,gold?.077:.063,gold?.122:.124);
 part(body,'sphere','belly',0,gold?-.034:-.029,.023,gold?.042:.034,gold?.045:.037,.101);
 part(body,'sphere','body',0,gold?-.022:-.013,.113,gold?.034:.029,.024,.038);
 part(mid,'sphere','body',0,0,-.024,.023,.031,.057);
 part(tail,'bassTail','fin',0,0,-.013,gold?0:1,gold?0:.93,gold?0:.94);
 part(tail,'perchTail','fin',0,0,-.013,gold?1:0,gold?.97:0,gold?.92:0);
 part(body,'spines','fin',0,gold?.063:.049,.055,1,gold?.76:.92,gold?.9:.96);
 part(body,'dorsal','fin',0,gold?.054:.043,gold?-.028:-.053,1,gold?.57:.56,gold?.68:.62);
 part(mid,'dorsal','fin',0,-.025,-.003,1,-.44,.49);
 const fins=[];
 for(const side of [-1,1]){
  part(body,'sphere','eye',side*(gold?.038:.036),gold?.010:.019,.087,.008,.009,.009);
  part(body,'sphere','pupil',side*(gold?.043:.041),gold?.010:.019,.089,.006,.006,.005);
  const g=part(body,'sphere','stripe',side*(gold?.045:.039),-.002,.046,.004,gold?.033:.029,.006);g.rotation.x=-.37;
  const hinge=group(body,side*.038,-.023,.034);part(hinge,'pectoral','fin',0,0,0,side*.82,1,-1);fins.push({hinge,side});
 }
 return{root,body,mid,tail,fins,parts,slots,profile:p,species,lastYaw:null,lastTime:null,bank:0};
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
 rig.root.position.set(a.x,.21*size+(.033*Math.sin(time*1.32+p.phase)+.016*Math.sin(time*.71+p.phase*1.9))*size+heightSpread*level,a.z);
 rig.root.rotation.set(0,a.yaw,0);rig.root.scale.setScalar(size*p.factor);
 rig.body.rotation.z=rig.bank+Math.sin(phase)*(.025+.06*activity);rig.body.rotation.x=-.095*Math.cos(time*1.32+p.phase)-Math.min(.18,heightSpread*.10)*Math.cos(wave);
 rig.mid.rotation.y=Math.sin(phase-.5)*(.10+.21*activity);rig.tail.rotation.y=Math.sin(phase-1.25)*(.17+.35*activity);
 for(const {hinge,side} of rig.fins){hinge.rotation.y=side*(.36+.25*Math.cos(phase+side*.3));hinge.rotation.z=side*(.22+.24*Math.sin(phase*.8+side));}
 rig.root.updateMatrixWorld(true);
}
export class FishField{
 constructor({count,seed,size=1,spread=1,species='mixed',heightSpread=.9}){
  this.seed=seed;this.species=species;this.heightSpread=clamp(heightSpread,0,2.5);this.root=new T.Group();this.visual=new T.Group();this.root.add(this.visual);this.rigs=Array.from({length:MAX_COUNT},(_,i)=>createRig(profile(seed,i),schoolSpecies(species,i)));this.sim=new Crowd({count,seed,size,spread});this.batches=[];this.ownedMaterials=[];this.boundaryVisible=false;this.rulerVisible=false;
  for(const[key,per]of Object.entries(this.rigs[0].slots)){
   const reference=this.rigs[0].parts.find(p=>p.key===key),mat=materials[reference.material].clone();mat.userData.baseOpacity=mat.opacity;this.ownedMaterials.push(mat);const mesh=new T.InstancedMesh(reference.geometry,mat,MAX_COUNT*per);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.name=key;this.visual.add(mesh);const batch={key,per,mesh,kind:reference.material};this.batches.push(batch);
  }
  this.byKey=new Map(this.batches.map(b=>[b.key,b]));
  for(let i=0;i<MAX_COUNT;i++){const p=this.rigs[i].profile,gold=this.rigs[i].species==='perch',tint=new T.Color().setHSL(gold?.095+p.hue*.029:.195+p.hue*.045,gold?.52:.24,gold?.45+p.hue*.10:.32+p.hue*.09),finTint=new T.Color(gold?0x88552f:0x414a35),bellyTint=new T.Color(gold?0xe9c15d:0xd4ddd2);for(const part of this.rigs[i].parts){const b=this.byKey.get(part.key),colour=part.material==='body'?tint:part.material==='fin'?finTint:part.material==='belly'?bellyTint:new T.Color(0xffffff);b.mesh.setColorAt(i*b.per+part.slot,colour);}}
  for(const b of this.batches)b.mesh.instanceColor.needsUpdate=true;
  const shadowMat=new T.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false,opacity:.6});shadowMat.userData.baseOpacity=.6;this.ownedMaterials.push(shadowMat);this.shadows=new T.InstancedMesh(geometry.shadow,shadowMat,MAX_COUNT);this.shadows.frustumCulled=false;this.visual.add(this.shadows);
  this.guide=new T.Mesh(new T.RingGeometry(.10,.105,40),new T.MeshBasicMaterial({color:0xcde9ad,side:T.DoubleSide,depthTest:false}));this.guide.rotation.x=-Math.PI/2;this.guide.visible=false;this.root.add(this.guide);
  this.boundary=new T.Mesh(new T.TorusGeometry(1,.002,4,96),new T.MeshBasicMaterial({color:0x93b778,transparent:true,opacity:.65}));this.boundary.rotation.x=Math.PI/2;this.boundary.visible=false;this.root.add(this.boundary);
  this.ruler=new T.Group();this.ruler.visible=false;this.ruler.userData.lengthMetres=1;this.root.add(this.ruler);const rulerMat=new T.MeshBasicMaterial({color:0xe4d398});for(let i=-1;i<=10;i++){const m=new T.Mesh(new T.BoxGeometry(i===-1?1:.002,.003,i===-1?.008:i%5===0?.05:.025),rulerMat);m.position.set(i===-1?.5:i/10,0,i===-1?0:.01);this.ruler.add(m);}
  this.shadowPose=new T.Object3D();this.configure({count,size,spread});
 }
 configure({count,size,spread}){this.sim.configure({count,size,spread});this.updateBounds();for(const b of this.batches)b.mesh.count=this.sim.agents.length*b.per;this.shadows.count=this.sim.agents.length;this.update(0,1,false);}
 updateBounds(){const base=this.sim.radius+.25*this.sim.size;this.bounds={radius:this.rulerVisible?Math.hypot(base+.10,.6):Math.max(.4,base),height:.43*this.sim.size*1.1+this.heightSpread};this.boundary.scale.setScalar(this.sim.radius);this.boundary.position.y=.002;this.ruler.position.set(-.5,.003,base+.05);}
 setHeightSpread(value){this.heightSpread=clamp(value,0,2.5);this.updateBounds();this.update(0,1,false);}
 setRuler(visible){this.rulerVisible=visible;this.ruler.visible=visible;this.updateBounds();}
 setBoundary(visible){this.boundaryVisible=visible;this.boundary.visible=visible;}
 restart(){this.sim.time=0;this.sim.resetPositions();this.updateBounds();this.update(0,1,false);}
 update(dt,speed,playing=true){
  if(playing)this.sim.update(dt,speed);
  const {travelX,travelZ}=this.sim;
  this.visual.position.set(travelX,0,travelZ);
  this.boundary.position.x=travelX;this.boundary.position.z=travelZ;
  this.ruler.position.x=travelX-.5;this.ruler.position.z=travelZ+this.sim.radius+.25*this.sim.size+.05;
  for(let i=0;i<this.sim.agents.length;i++){
   const a=this.sim.agents[i],rig=this.rigs[i];poseRig(rig,a,this.sim.time,this.sim.size,this.heightSpread);
   for(const part of rig.parts){const batch=this.byKey.get(part.key);batch.mesh.setMatrixAt(i*batch.per+part.slot,part.node.matrixWorld);}
   const o=this.shadowPose;o.position.set(a.x,.0007,a.z);o.rotation.set(-Math.PI/2,0,-a.yaw);o.scale.set(.14*this.sim.size*a.factor,.42*this.sim.size*a.factor,1);o.updateMatrix();this.shadows.setMatrixAt(i,o.matrix);
  }
  for(const b of this.batches)b.mesh.instanceMatrix.needsUpdate=true;this.shadows.instanceMatrix.needsUpdate=true;
 }
 setOpacity(opacity){for(const m of this.ownedMaterials){m.opacity=m.userData.baseOpacity*opacity;m.transparent=m.opacity<1;m.depthWrite=!m.transparent;m.needsUpdate=true;}}
 setClipping(planes){for(const m of this.ownedMaterials){m.clippingPlanes=planes;m.needsUpdate=true;}}
 dispose(){for(const b of this.batches)b.mesh.dispose();this.shadows.dispose();for(const m of this.ownedMaterials)m.dispose();for(const m of [this.guide,this.boundary,...this.ruler.children]){m.geometry.dispose();m.material.dispose();}}
}
