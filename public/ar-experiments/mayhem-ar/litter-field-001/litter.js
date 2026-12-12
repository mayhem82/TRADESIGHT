import * as T from 'three';
import {makeItems,random} from './litter-data.js';
let materials,grass,shadowMap;
export const groundTexture=()=>grass;
export async function loadLitterTextures(renderer){
 const loader=new T.TextureLoader(),[atlas,ground]=await Promise.all([loader.loadAsync(new URL('./assets/soiled-materials-v2.png',import.meta.url).href),loader.loadAsync(new URL('./assets/field-ground.png',import.meta.url).href)]);
 atlas.colorSpace=ground.colorSpace=T.SRGBColorSpace;atlas.anisotropy=ground.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 grass=ground;grass.wrapS=grass.wrapT=T.RepeatWrapping;
 const swatch=i=>{const t=atlas.clone();t.repeat.set(.248,.496);t.offset.set((i%4)/4+.001,i<4?.502:.002);t.needsUpdate=true;return t;};
 const standard=(i,o={})=>{const map=swatch(i);return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.00022,roughness:.75,...o});};
 materials={red:standard(0,{metalness:.55,roughness:.38}),blue:standard(1,{metalness:.5,roughness:.43}),foil:standard(2,{metalness:.68,roughness:.38,side:T.DoubleSide}),paper:standard(3,{side:T.DoubleSide}),liner:standard(4,{roughness:1,side:T.DoubleSide}),outer:standard(5,{roughness:.92,side:T.DoubleSide}),metal:standard(6,{metalness:.88,roughness:.32}),packet:standard(7,{metalness:.15,roughness:.53,side:T.DoubleSide}),dark:new T.MeshStandardMaterial({color:0x222724,roughness:.9}),cap:new T.MeshStandardMaterial({color:0x6d9bad,roughness:.65}),elastic:new T.MeshStandardMaterial({color:0xd3ceae,roughness:1}),ruler:new T.MeshBasicMaterial({color:0xf4d482})};
 for(const [i,color]of [0xd6e6df,0x438a46,0x98602b].entries())materials['glass'+i]=new T.MeshPhysicalMaterial({color,metalness:0,roughness:.13,transparent:true,opacity:[.14,.23,.27][i],depthWrite:false,side:T.FrontSide,clearcoat:1,clearcoatRoughness:.1});
 materials.solidWaste=new T.MeshPhysicalMaterial({color:0x835529,vertexColors:true,roughness:.78,clearcoat:.08,clearcoatRoughness:.7});
 // Alpha glass works over the camera feed: screen-space transmission alone cannot
 // refract an Android WebXR camera image, which is composited outside Three.js.
 const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,4,32,32,31);g.addColorStop(0,'rgba(0,0,0,.28)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);shadowMap=new T.CanvasTexture(c);
}
function mesh(group,geometry,material,x=0,y=0,z=0){const m=new T.Mesh(geometry,materials[material]);m.position.set(x,y,z);group.add(m);return m;}
function lathe(group,profile,mat,sides=28){return mesh(group,new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),sides),mat);}
function ring(group,r,tube,y,mat='metal'){const m=mesh(group,new T.TorusGeometry(r,tube,5,32),mat,0,y,0);m.rotation.x=Math.PI/2;return m;}
function can(item){
 const g=new T.Group(),rng=random(item.key),crushed=item.wear<.3;
 item.crushed=crushed;
 const body=lathe(g,[[.025,0],[.03,.004],[.033,.012],[.033,.11],[.03,.121],[.026,.126]],item.tint%2?'blue':'red');
 const p=body.geometry.attributes.position;
 for(let i=0;i<p.count;i++){const y=p.getY(i),a=Math.atan2(p.getZ(i),p.getX(i)),dent=Math.max(0,Math.sin(a*3.1+item.variant*8))*Math.sin(Math.PI*y/.129)**2*(crushed?.48:.11);p.setXYZ(i,p.getX(i)*(1-dent),y,p.getZ(i)*(1-dent));}
 body.geometry.computeVertexNormals();ring(g,.026,.0013,.1275);ring(g,.029,.001, .003);
 mesh(g,new T.CylinderGeometry(.0255,.0255,.001,28),'metal',0,.126,0);
 const opening=mesh(g,new T.CircleGeometry(.008,16),'dark',0,.127,.01);opening.rotation.x=-Math.PI/2;opening.scale.x=.65;
 const tab=mesh(g,new T.TorusGeometry(.005,.0015,4,12),'metal',0,.128,-.003);tab.rotation.x=Math.PI/2;tab.scale.z=1.5;
 mesh(g,new T.CylinderGeometry(.027,.024,.002,24),'metal',0,.002,0);
 if(crushed){g.traverse(m=>{if(!m.isMesh)return;const a=m.geometry.attributes.position;for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i);a.setXYZ(i,x+Math.sin(y*110+item.variant*6)*.004,y*.48,z+Math.cos(y*140)*.003);}m.position.y*=.48;m.geometry.computeVertexNormals();});}
 return g;
}
function bottle(item){
 const g=new T.Group(),mat='glass'+item.tint;
 // Continuous outer and inner mouth profile gives an open, thick glass lip.
 lathe(g,[[0,.002],[.023,.002],[.028,.006],[.029,.012],[.029,.137],[.027,.15],[.021,.167],[.013,.181],[.012,.211],[.0135,.214],[.0135,.222],[.0125,.225],[.0098,.225],[.0098,.213],[.0095,.184],[.019,.168],[.025,.148],[.026,.013],[.022,.007],[0,.007]],mat,32);
 ring(g,.012,.0015,.222,mat);ring(g,.027,.0015,.009,mat);
 const label=mesh(g,new T.CylinderGeometry(.0293,.0293,.067,32,1,true,0,Math.PI*1.72),'paper',0,.077,0);label.rotation.y=item.variant*5;
 if(item.wear>.67){const cap=mesh(g,new T.CylinderGeometry(.0138,.0138,.007,24),'cap',0,.221,0);for(let j=0;j<16;j++){const a=j/16*Math.PI*2;mesh(g,new T.BoxGeometry(.001,.005,.0013),'metal',Math.sin(a)*.0138,.221,Math.cos(a)*.0138);}}
 return g;
}
function sheet(width,length,rows,cols,fn){
 const positions=[],uv=[],indices=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){const u=i/cols,v=j/rows;positions.push(...fn(u,v));uv.push(u,v);if(i<cols&&j<rows){const a=j*(cols+1)+i,b=a+1,c=a+cols+1;indices.push(a,c,b,b,c,c+1);}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
}
function wrapper(item){
 const g=new T.Group(),{width:w,length:l,height:h}=item.dimensions,phase=item.variant*10;
 const deform=(u,v,under=0)=>{const x=(u-.5)*w,z=(v-.5)*l,edge=Math.abs(v-.5)*2;
  const y=.006+Math.sin(u*13+v*7+phase)*.0025+Math.abs(Math.sin(u*6+phase))*.004+(1-edge**4)*h*.38+Math.sin(v*13+phase)*h*.2;
  return[x*(1-.16*Math.sin(v*9+phase)),y+under,z];};
 mesh(g,sheet(w,l,18,12,(u,v)=>deform(u,v)),item.model==='bar'?'packet':'foil');
 mesh(g,sheet(w,l,10,8,(u,v)=>deform(u,v,-.002)),'metal');
 for(const end of [0,1]){
  const seam=sheet(w,.008,2,24,(u,v)=>{const p=deform(u,end);p[1]+=(u%(.1))*.02;p[2]+=(v-.5)*.006;return p;});mesh(g,seam,'metal');
 }
 return g;
}
function nappy(item){
 const g=new T.Group(),{width:w,length:l,height:h}=item.dimensions,folded=item.model==='folded',phase=item.variant*5;
 if(folded){
  const bundle=new T.SphereGeometry(1,24,18),p=bundle.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),crease=1+.045*Math.sin(z*28+phase)*Math.sin(x*14);p.setXYZ(i,x*w*.5*crease,(y*.5+.5)*h*.86,z*l*.5*crease);}bundle.computeVertexNormals();mesh(g,bundle,'outer');
  const flap=sheet(w,l,20,14,(u,v)=>{const x=(u-.5)*w*.89,z=(v-.5)*l*.83;return[x,h*(.78+.2*Math.sin(u*Math.PI)*Math.sin(v*Math.PI))+.002*Math.sin(v*38+phase),z];});mesh(g,flap,'liner');
  for(const z of [-l*.36,l*.36]){const belt=mesh(g,new T.BoxGeometry(w*.76,.0015,.017),'paper',0,h*.96,z);belt.rotation.z=.035;}
  for(const side of [-1,1]){const points=[];for(let j=0;j<=30;j++){const a=j/30*Math.PI;points.push(new T.Vector3(side*w*.39,Math.sin(a)*h*.41+h*.40,Math.cos(a)*l*.42));}mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(points),30,.0018,4,false),'elastic');}
  solidWaste(g,item,true);return g;
 }
 const cloth=(u,v,inner=false)=>{
  const hourglass=folded?.84+.16*Math.cos((v-.5)*Math.PI):.57+.43*Math.abs(v-.5)*2;
  const x=(u-.5)*w*hourglass*(inner?.72:1),z=(v-.5)*l*(inner?.91:1);
  const fold=folded?Math.sin(v*Math.PI)*h*.78:(Math.abs(v-.5)*2)**2*h*.68;
  const puff=Math.sin(u*Math.PI)*Math.sin(v*Math.PI)*h*.42;
  const crease=Math.sin(v*40+u*7+phase)*.0018+Math.cos(u*36-v*10)*.0012;
  return[x,.006+fold+puff+crease+(inner?.003:0),z];
 };
 mesh(g,sheet(w,l,28,18,(u,v)=>cloth(u,v)),'outer');
 mesh(g,sheet(w,l,24,16,(u,v)=>cloth(u,v,true)),'liner');
 // Gathered leg elastic follows the cloth edge rather than a flat rectangle.
 for(const side of [.07,.93]){
  const points=[];for(let j=0;j<=36;j++){const p=cloth(side,j/36);p[1]+=.003;points.push(new T.Vector3(...p));}
  mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(points),36,.0014,4,false),'elastic');
 }
 for(const side of [-1,1]){
  const tab=mesh(g,new T.BoxGeometry(.035,.0018,.025),'outer',side*w*.4,h*(folded?.2:.5),-l*.34);tab.rotation.y=side*.25;
  mesh(g,new T.BoxGeometry(.015,.002,.017),'paper',side*w*.46,h*(folded?.2:.5)+.001,-l*.34);
 }
 // A curled waist edge and layered underside give the discarded cloth volume.
 for(const end of [0,1]){
  const points=[];for(let i=0;i<=20;i++){const p=cloth(i/20,end);p[1]+=.002;points.push(new T.Vector3(...p));}
  mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(points),20,.002,4,false),'outer');
 }
 solidWaste(g,item,false);return g;
}
function solidWaste(group,item,folded){
 const rng=random(item.key+812),h=item.dimensions.height;
 // Solid contents have actual relief and volume, separately from the liquid stains.
 const points=[];for(let i=0;i<=7;i++){const t=i/7;points.push(new T.Vector3(Math.sin(t*5+item.variant*4)*.009,h*(folded?.84:.68)+Math.sin(t*Math.PI)*.004,(t-.5)*(folded?.065:.09)));}
 const geo=new T.TubeGeometry(new T.CatmullRomCurve3(points),28,folded?.011:.014,10,false),p=geo.attributes.position,n=geo.attributes.normal,colors=[];
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=Math.sin(z*330+x*270)*.0009+Math.sin(z*135)*.0014;p.setXYZ(i,x+n.getX(i)*k,y+n.getY(i)*k,z+n.getZ(i)*k);const shade=.68+rng()*.32;colors.push(shade,shade*.91,shade*.79);}
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();mesh(group,geo,'solidWaste');
 for(const [i,point]of [points[0],points.at(-1)].entries()){
  const cap=new T.SphereGeometry(folded?.011:.014,10,7),a=cap.attributes.position,cs=[];for(let j=0;j<a.count;j++){const shade=.72+rng()*.28;cs.push(shade,shade*.91,shade*.79);}cap.setAttribute('color',new T.Float32BufferAttribute(cs,3));const m=mesh(group,cap,'solidWaste',point.x,point.y,point.z);m.scale.set(1,.75,.8);
 }
 const lump=new T.SphereGeometry(.011,10,7),cs=[];for(let i=0;i<lump.attributes.position.count;i++){const shade=.7+rng()*.25;cs.push(shade,shade*.91,shade*.79);}lump.setAttribute('color',new T.Float32BufferAttribute(cs,3));const m=mesh(group,lump,'solidWaste',points[3].x+.014,h*(folded?.84:.68),.012);m.scale.set(.9,.75,1.25);
 item.hasSolidWaste=true;
}
function bakeParts(group){
 group.updateMatrixWorld(true);const parts=[];
 group.traverse(m=>{if(!m.isMesh)return;const geo=(m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone());geo.applyMatrix4(m.matrixWorld);parts.push({geometry:geo,material:m.material});m.geometry.dispose();});
 return parts;
}
function bounds(parts){const b=new T.Box3();for(const p of parts){p.geometry.computeBoundingBox();b.union(p.geometry.boundingBox);}return b;}
function normalizeEnvelope(parts,target){
 const b=bounds(parts),s=b.getSize(new T.Vector3()),matrix=new T.Matrix4().makeTranslation(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);
 const scale=new T.Matrix4().makeScale(target.width/s.x,target.height/s.y,target.length/s.z);matrix.premultiply(scale);for(const p of parts)p.geometry.applyMatrix4(matrix);
}
function merge(geometries){
 let count=0;for(const g of geometries)count+=g.attributes.position.count;const p=new Float32Array(count*3),n=new Float32Array(count*3),uv=new Float32Array(count*2),colors=new Float32Array(count*3).fill(1);let at=0;
 for(const g of geometries){const c=g.attributes.position.count;p.set(g.attributes.position.array,at*3);n.set(g.attributes.normal.array,at*3);if(g.attributes.uv)uv.set(g.attributes.uv.array,at*2);if(g.attributes.color)colors.set(g.attributes.color.array,at*3);at+=c;g.dispose();}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(n,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('color',new T.BufferAttribute(colors,3));g.computeBoundingSphere();return g;
}
export class LitterField{
 constructor({count,seed,type,spread}){
  this.root=new T.Group();this.visual=new T.Group();this.root.add(this.visual);this.visual.name='Fixed metre-scale litter';this.items=makeItems(count,seed,type,spread);this.batches=[];this.ownedMaterials=[];
  const batches=new Map(),fieldBox=new T.Box3(),shadows=[];
  for(const item of this.items){
   const g=({can,bottle,wrapper,nappy}[item.category])(item),parts=bakeParts(g),d={...item.dimensions};
   if(item.crushed)d.height*=.48;normalizeEnvelope(parts,d);item.modelSize=bounds(parts).getSize(new T.Vector3()).toArray();
   const rotation=new T.Matrix4().makeRotationFromEuler(new T.Euler(item.lying?Math.PI/2:0,item.yaw,item.lying?item.roll:0,'YXZ'));
   for(const part of parts)part.geometry.applyMatrix4(rotation);
   const b=bounds(parts),shift=new T.Matrix4().makeTranslation(item.x,-b.min.y,item.z);
   for(const part of parts){part.geometry.applyMatrix4(shift);if(!batches.has(part.material))batches.set(part.material,[]);batches.get(part.material).push(part.geometry);}
   const posed=bounds(parts);item.groundMin=posed.min.y;item.posedSize=posed.getSize(new T.Vector3()).toArray();fieldBox.union(posed);shadows.push(item);
  }
  for(const [source,geometries]of batches){const mat=source.clone();mat.userData.baseOpacity=mat.opacity;this.ownedMaterials.push(mat);const m=new T.Mesh(merge(geometries),mat);m.name='Litter material batch';m.renderOrder=mat.transparent?2:0;this.visual.add(m);this.batches.push(m);}
  const shadowMat=new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,opacity:.72});shadowMat.userData.baseOpacity=.72;this.ownedMaterials.push(shadowMat);
  const sm=new T.InstancedMesh(new T.PlaneGeometry(1,1),shadowMat,shadows.length),o=new T.Object3D();
  for(let i=0;i<shadows.length;i++){const it=shadows[i];o.position.set(it.x,.0003,it.z);o.rotation.set(-Math.PI/2,0,0);o.scale.set(Math.max(.075,it.posedSize[0]*1.25),Math.max(.075,it.posedSize[2]*1.25),1);o.updateMatrix();sm.setMatrixAt(i,o.matrix);}sm.instanceMatrix.needsUpdate=true;this.visual.add(sm);
  this.bounds={radius:Math.max(.55,...this.items.map(i=>Math.hypot(i.x,i.z)+Math.max(i.posedSize[0],i.posedSize[2])*.6)),height:Math.max(.15,fieldBox.max.y)};
  this.guide=new T.Mesh(new T.RingGeometry(.10,.105,40),new T.MeshBasicMaterial({color:0xf4d482,side:T.DoubleSide,depthTest:false}));this.guide.rotation.x=-Math.PI/2;this.guide.visible=false;this.root.add(this.guide);
  this.ruler=new T.Group();this.ruler.name='One metre ruler';this.ruler.userData.lengthMetres=1;this.ruler.position.set(-.5,.003,this.bounds.radius+.08);this.ruler.visible=false;this.root.add(this.ruler);
  const bar=mesh(this.ruler,new T.BoxGeometry(1,.003,.008),'ruler',.5,0,0);bar.name='Exactly 1 metre';
  for(let i=0;i<=10;i++)mesh(this.ruler,new T.BoxGeometry(.002,.003,i%5===0?.055:.025),'ruler',i/10,0,.012);
  const c=document.createElement('canvas');c.width=256;c.height=64;const ctx=c.getContext('2d');ctx.font='bold 26px system-ui';ctx.fillStyle='#f4d482';ctx.textAlign='center';ctx.fillText('1 m  ·  10 cm ticks',128,43);const text=new T.CanvasTexture(c),tm=new T.MeshBasicMaterial({map:text,transparent:true,depthWrite:false,side:T.DoubleSide});this.ownedMaterials.push(tm);
  const label=new T.Mesh(new T.PlaneGeometry(.40,.10),tm);label.rotation.x=-Math.PI/2;label.position.set(.5,.003,.085);this.ruler.add(label);this.rulerTexture=text;
 }
 setOpacity(opacity){for(const m of this.ownedMaterials){m.opacity=m.userData.baseOpacity!==undefined?m.userData.baseOpacity*opacity:opacity;m.transparent=m.userData.baseOpacity<1||opacity<1||!!m.alphaMap||!!m.map&&m===this.ownedMaterials.at(-1);m.depthWrite=!m.transparent;m.needsUpdate=true;}}
 setClipping(planes){for(const m of this.ownedMaterials){m.clippingPlanes=planes;m.needsUpdate=true;}}
 dispose(){this.root.traverse(m=>{if(m.isMesh)m.geometry.dispose();});for(const m of this.ownedMaterials)m.dispose();this.guide.material.dispose();this.rulerTexture.dispose();}
}
