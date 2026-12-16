import * as T from 'three';
import {Crowd,MAX_COUNT,profile,clamp} from './crowd.js?v=swarm-1';
import {loadPreviewTexture} from './preview-loading.js';
let materials,geometry,grass,shadowTexture;
export const groundTexture=()=>grass;
function earGeometry(sign){
 const points=[[0,-.012],[.022,-.025],[.041,-.010],[.055,-.018],[.067,.004],[.085,.047],[.023,.019]];
 const shape=new T.Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x*sign,y):shape.moveTo(x*sign,y));shape.closePath();
 const g=new T.ShapeGeometry(shape),p=g.attributes.position,uv=g.attributes.uv;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,.008*Math.sin(Math.abs(x)/.085*Math.PI));uv.setXY(i,Math.abs(x)/.085,(y+.025)/.072);}g.computeVertexNormals();return g;
}
function irisGeometry(){const g=new T.CircleGeometry(.0125,24),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,Math.sqrt(.018**2-p.getX(i)**2-p.getY(i)**2)+.0003);g.computeVertexNormals();return g;}
export async function loadGremlinTextures(renderer){
 const loader=new T.TextureLoader(),[atlas,floor]=await Promise.all([loadPreviewTexture(loader,new URL('./assets/creature-materials.png',import.meta.url).href),loadPreviewTexture(loader,new URL('./assets/field-ground.png',import.meta.url).href)]);
 for(const t of [atlas,floor]){t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());}grass=floor;grass.wrapS=grass.wrapT=T.RepeatWrapping;
 const patch=i=>{const t=atlas.clone();t.repeat.set(.496,.496);t.offset.set(i%2*.5+.002,i<2?.502:.002);t.needsUpdate=true;return t;},skin=patch(0),ear=patch(1),iris=patch(2),tooth=patch(3);
 materials={skin:new T.MeshStandardMaterial({map:skin,bumpMap:skin,bumpScale:.0012,roughness:.8,side:T.DoubleSide}),ear:new T.MeshStandardMaterial({map:ear,bumpMap:ear,bumpScale:.0003,roughness:.78,side:T.DoubleSide}),eye:new T.MeshPhysicalMaterial({color:0xa6a98b,roughness:.18,clearcoat:1}),iris:new T.MeshPhysicalMaterial({map:iris,roughness:.2,clearcoat:1,emissive:0x573116,emissiveMap:iris,emissiveIntensity:.24}),teeth:new T.MeshStandardMaterial({map:tooth,roughness:.58}),dark:new T.MeshStandardMaterial({color:0x151b12,roughness:.75}),mouth:new T.MeshStandardMaterial({color:0x1e0d0c,roughness:.7})};
 const head=new T.SphereGeometry(1,18,12),p=head.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);p.setXYZ(i,x*(1+.08*Math.cos(y*4)),y,z*(1-.12*Math.max(0,-y)));}head.computeVertexNormals();
 geometry={sphere:new T.SphereGeometry(1,10,7),head,earR:earGeometry(1),earL:earGeometry(-1),iris:irisGeometry(),brow:new T.TorusGeometry(1,.18,4,16,Math.PI),cone:new T.ConeGeometry(1,1,7),shadow:new T.PlaneGeometry(1,1)};
 for(const g of Object.values(geometry))g.computeBoundingBox();
 const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),gradient=ctx.createRadialGradient(32,32,4,32,32,31);gradient.addColorStop(0,'rgba(0,0,0,.4)');gradient.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);shadowTexture=new T.CanvasTexture(c);
}
const group=(parent,x=0,y=0,z=0)=>{const o=new T.Group();o.position.set(x,y,z);parent?.add(o);return o;};
export function createRig(p){
 const root=group(),parts=[],slots={};
 function part(parent,g,m,x,y,z,sx,sy,sz){const node=new T.Object3D();node.position.set(x,y,z);node.scale.set(sx,sy,sz);parent.add(node);const key=g+':'+m,slot=slots[key]||0;slots[key]=slot+1;parts.push({node,geometry:geometry[g],material:m,key,slot});return node;}
 const torso=group(root,0,.182,0);part(torso,'sphere','skin',0,.013,-.003,.043,.049,.035);part(torso,'sphere','skin',0,.048,-.008,.045,.057,.033);part(torso,'sphere','skin',0,.012,.028,.030,.040,.014);
 for(let i=0;i<4;i++){const s=part(torso,'cone','skin',0,.048-i*.018,-.039,.007,.020,.007);s.rotation.x=-Math.PI/2;}
 const head=group(torso,0,.105,.013);head.scale.set(p.headWidth,p.headHeight,1);part(head,'head','skin',0,0,0,.062,.053,.051);
 part(head,'sphere','mouth',0,-.026,.048,.037,.016,.023);
 const jaw=group(head,0,-.041,.044);part(jaw,'sphere','skin',0,0,0,.038,.012,.025);
 part(head,'sphere','skin',0,-.002,.060,.014,.013,.016);
 for(const side of [-1,1]){
  part(head,'sphere','dark',side*.007,-.005,.073,.004,.003,.002);
  part(head,'sphere','eye',side*.028,.014,.043,.018,.018,.018);
  part(head,'iris','iris',side*.028,.014,.043,1,1,1);
  const brow=part(head,'brow','skin',side*.028,.024,.060,.024,.014,.014);brow.rotation.z=-side*.15;
  const lid=part(head,'sphere','skin',side*.028,.028,.058,.021,.006,.009);
  const ear=group(head,side*.050,.014,-.003);ear.scale.set(p.earSpan,1,1);ear.rotation.y=side*.16;
  part(ear,side>0?'earR':'earL','skin',0,0,0,1,1,1);part(ear,side>0?'earR':'earL','ear',side*.010,0,.002,.76,.82,.93);
  const fang=part(head,'cone','teeth',side*.025,-.019,.068,.0035,.020,.0035);fang.rotation.z=Math.PI;
  const incisor=part(head,'cone','teeth',side*.010,-.019,.069,.0028,.011,.0028);incisor.rotation.z=Math.PI;
  part(jaw,'cone','teeth',side*.021,.007,.022,.003,.012,.003);part(jaw,'cone','teeth',side*.008,.008,.022,.0025,.009,.0025);
  if(!root.userData.eyes)root.userData.eyes=[];root.userData.eyes.push({lid,side});
  if(!root.userData.ears)root.userData.ears=[];root.userData.ears.push({node:ear,side});
 }
 const arms=[],legs=[];
 for(const side of [-1,1]){
  const shoulder=group(torso,side*.050,.048,.001);shoulder.rotation.z=side*.21;
  part(shoulder,'sphere','skin',0,-.030,0,.014,.039,.015);
  const elbow=group(shoulder,0,-.065,0);part(elbow,'sphere','skin',0,0,0,.013,.013,.013);part(elbow,'sphere','skin',0,-.030,0,.010,.037,.011);
  const hand=group(elbow,0,-.063,.002);part(hand,'sphere','skin',0,-.008,0,.016,.021,.010);
  for(let j=0;j<3;j++){const finger=part(hand,'sphere','skin',(j-1)*.010,-.028,.004,.004,.018,.004);finger.rotation.x=-.24;const claw=part(hand,'cone','dark',(j-1)*.010,-.046,.008,.003,.013,.003);claw.rotation.z=Math.PI;claw.rotation.x=-.4;}
  const thumb=part(hand,'sphere','skin',side*.019,-.015,.005,.005,.016,.005);thumb.rotation.z=side*.55;
  arms.push({shoulder,elbow,side});
  const hip=group(root,side*.030,.150,0),knee=group(hip,0,-.081,0),ankle=group(knee,0,-.079,0);
  part(hip,'sphere','skin',0,-.037,0,.019,.047,.021);part(knee,'sphere','skin',0,0,.001,.015,.015,.016);part(knee,'sphere','skin',0,-.035,0,.010,.044,.012);
  part(ankle,'sphere','skin',0,0,.012,.023,.012,.037);
  for(let j=0;j<3;j++){const toe=part(ankle,'sphere','skin',(j-1)*.014,-.002,.040,.007,.008,.017);const claw=part(ankle,'cone','dark',(j-1)*.014,-.001,.056,.004,.015,.004);claw.rotation.x=Math.PI/2;}
  legs.push({hip,knee,ankle,side});
 }
 return{root,parts,slots,torso,head,jaw,arms,legs,profile:p};
}
export function poseRig(rig,a,time,size){
 const p=rig.profile,run=Math.min(1,a.stride),phase=a.phase,bob=.006*Math.abs(Math.sin(phase))*run;
 rig.root.position.set(a.x,0,a.z);rig.root.rotation.y=a.yaw;rig.root.scale.setScalar(size*p.factor);
 rig.torso.position.y=.182+bob+Math.sin(time*2+p.phase)*.0015;rig.torso.rotation.x=.08+run*.10;rig.torso.rotation.z=Math.sin(phase)*.045*run;
 rig.head.rotation.y=Math.sin(time*.75+p.phase)*.13;rig.head.rotation.x=-.06-Math.abs(Math.sin(phase))*.04*run;rig.jaw.rotation.x=.03+Math.sin(time*3+p.phase)*.035+run*.035;
 for(const e of rig.root.userData.ears)e.node.rotation.z=e.side*(p.earTilt+Math.sin(phase+.5)*.10*run+Math.sin(time*1.4+p.phase)*.035);
 const blink=((time+p.phase)*.19)%1,closed=blink>.94?Math.sin((blink-.94)/.06*Math.PI):0;
 for(const e of rig.root.userData.eyes){e.lid.scale.y=.006+.012*closed;e.lid.position.y=.028-.011*closed;}
 for(const arm of rig.arms){arm.shoulder.rotation.x=Math.sin(phase+(arm.side>0?Math.PI:0))*.65*run-.22;arm.elbow.rotation.x=-.42-Math.max(0,Math.sin(phase+arm.side))*.23*run;}
 for(const leg of rig.legs){
  const ph=phase+(leg.side>0?Math.PI:0),lift=Math.max(0,Math.sin(ph))**1.5*.041*run,z=-Math.cos(ph)*.050*run,y=.012+lift,hipY=.150+bob;
  leg.hip.position.y=hipY;const down=hipY-y,d=Math.min(.1598,Math.hypot(down,z)),line=Math.atan2(z,down),first=line+Math.acos(clamp((.081**2+d*d-.079**2)/(2*.081*d),-1,1)),second=line-Math.acos(clamp((.079**2+d*d-.081**2)/(2*.079*d),-1,1));
  leg.hip.rotation.x=-first;leg.knee.rotation.x=first-second;leg.ankle.rotation.x=second;
 }
 rig.root.updateMatrixWorld(true);
}
export class GremlinField{
 constructor({count,seed,size=1,spread=1}){
  this.seed=seed;this.root=new T.Group();this.visual=new T.Group();this.root.add(this.visual);this.rigs=Array.from({length:MAX_COUNT},(_,i)=>createRig(profile(seed,i)));this.sim=new Crowd({count,seed,size,spread});this.batches=[];this.ownedMaterials=[];this.boundaryVisible=false;this.rulerVisible=false;
  for(const[key,per]of Object.entries(this.rigs[0].slots)){
   const reference=this.rigs[0].parts.find(p=>p.key===key),mat=materials[reference.material].clone();mat.userData.baseOpacity=mat.opacity;this.ownedMaterials.push(mat);const mesh=new T.InstancedMesh(reference.geometry,mat,MAX_COUNT*per);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.name=key;this.visual.add(mesh);const batch={key,per,mesh,kind:reference.material};this.batches.push(batch);
  }
  this.byKey=new Map(this.batches.map(b=>[b.key,b]));
  for(let i=0;i<MAX_COUNT;i++){const p=this.rigs[i].profile,tint=new T.Color().setHSL(.18+p.hue*.09,.26,.68);for(const part of this.rigs[i].parts){const b=this.byKey.get(part.key),colour=part.material==='skin'?tint:part.material==='ear'?new T.Color().setRGB(1,.85+p.hue*.12,.83):new T.Color(0xffffff);b.mesh.setColorAt(i*b.per+part.slot,colour);}}
  for(const b of this.batches)b.mesh.instanceColor.needsUpdate=true;
  const shadowMat=new T.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false,opacity:.6});shadowMat.userData.baseOpacity=.6;this.ownedMaterials.push(shadowMat);this.shadows=new T.InstancedMesh(geometry.shadow,shadowMat,MAX_COUNT);this.shadows.frustumCulled=false;this.visual.add(this.shadows);
  this.guide=new T.Mesh(new T.RingGeometry(.10,.105,40),new T.MeshBasicMaterial({color:0xcde9ad,side:T.DoubleSide,depthTest:false}));this.guide.rotation.x=-Math.PI/2;this.guide.visible=false;this.root.add(this.guide);
  this.boundary=new T.Mesh(new T.TorusGeometry(1,.002,4,96),new T.MeshBasicMaterial({color:0x93b778,transparent:true,opacity:.65}));this.boundary.rotation.x=Math.PI/2;this.boundary.visible=false;this.root.add(this.boundary);
  this.ruler=new T.Group();this.ruler.visible=false;this.ruler.userData.lengthMetres=1;this.root.add(this.ruler);const rulerMat=new T.MeshBasicMaterial({color:0xe4d398});for(let i=-1;i<=10;i++){const m=new T.Mesh(new T.BoxGeometry(i===-1?1:.002,.003,i===-1?.008:i%5===0?.05:.025),rulerMat);m.position.set(i===-1?.5:i/10,0,i===-1?0:.01);this.ruler.add(m);}
  this.shadowPose=new T.Object3D();this.configure({count,size,spread});
 }
 configure({count,size,spread}){this.sim.configure({count,size,spread});this.updateBounds();for(const b of this.batches)b.mesh.count=this.sim.agents.length*b.per;this.shadows.count=this.sim.agents.length;this.update(0,1,false);}
 updateBounds(){const base=this.sim.radius+.25*this.sim.size;this.bounds={radius:this.rulerVisible?Math.hypot(base+.10,.6):Math.max(.4,base),height:.43*this.sim.size*1.1};this.boundary.scale.setScalar(this.sim.radius);this.boundary.position.y=.002;this.ruler.position.set(-.5,.003,base+.05);}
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
   const a=this.sim.agents[i],rig=this.rigs[i];poseRig(rig,a,this.sim.time,this.sim.size);
   for(const part of rig.parts){const batch=this.byKey.get(part.key);batch.mesh.setMatrixAt(i*batch.per+part.slot,part.node.matrixWorld);}
   const o=this.shadowPose;o.position.set(a.x,.0007,a.z);o.rotation.set(-Math.PI/2,0,-a.yaw);o.scale.set(.20*this.sim.size*a.factor,.17*this.sim.size*a.factor,1);o.updateMatrix();this.shadows.setMatrixAt(i,o.matrix);
  }
  for(const b of this.batches)b.mesh.instanceMatrix.needsUpdate=true;this.shadows.instanceMatrix.needsUpdate=true;
 }
 setOpacity(opacity){for(const m of this.ownedMaterials){m.opacity=m.userData.baseOpacity*opacity;m.transparent=m.opacity<1;m.depthWrite=!m.transparent;m.needsUpdate=true;}}
 setClipping(planes){for(const m of this.ownedMaterials){m.clippingPlanes=planes;m.needsUpdate=true;}}
 dispose(){for(const b of this.batches)b.mesh.dispose();this.shadows.dispose();for(const m of this.ownedMaterials)m.dispose();for(const m of [this.guide,this.boundary,...this.ruler.children]){m.geometry.dispose();m.material.dispose();}}
}
