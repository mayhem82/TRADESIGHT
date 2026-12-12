import * as T from 'three';
import {CannabisPlant,loadBotanicalTextures} from './specimen.js?v=field-1';
import {makeField,individualProgress,fieldBounds} from './field-data.js';
export {loadBotanicalTextures};
const matrix=new T.Matrix4(),combined=new T.Matrix4(),color=new T.Color(),cameraPoint=new T.Vector3();
const KINDS=[['leaflets','leafMaterial'],['petiole','stemMaterial'],['bracts','budMaterial'],['flowerDetails','flowerMaterial']];
function fieldMaterial(source,pigmented){
 const mat=source.clone();mat.onBeforeCompile=source.onBeforeCompile;mat.customProgramCacheKey=source.customProgramCacheKey;
 if(pigmented){const compile=mat.onBeforeCompile;mat.onBeforeCompile=shader=>{
  compile(shader);shader.vertexShader='attribute float fieldPigment; varying float vFieldPigment;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFieldPigment=fieldPigment;');
  shader.fragmentShader=shader.fragmentShader.replace('uniform float uPurple;','varying float vFieldPigment;').replace(/\buPurple\b/g,'vFieldPigment');
 };mat.customProgramCacheKey=()=>source.customProgramCacheKey()+'-field';}
 mat.userData.baseAlphaTest=mat.alphaTest;return mat;
}
export class LivingField{
 constructor(config){
  this.config={...config};this.individuals=makeField(config);this.bounds=fieldBounds(this.individuals);this.profile={height:this.bounds.height};
  this.root=new T.Group();this.root.name='Living field';this.visual=new T.Group();this.root.add(this.visual);
  this.guide=new T.Mesh(new T.RingGeometry(this.bounds.radius*.98,this.bounds.radius,96),new T.MeshBasicMaterial({color:0xc7df9c,side:T.DoubleSide,depthTest:false}));this.guide.rotation.x=-Math.PI/2;this.guide.visible=false;this.root.add(this.guide);
  this.records=this.individuals.map(individual=>({individual,proxy:new CannabisPlant(individual.id,individual,'far'),quality:'far',matrix:new T.Matrix4().makeRotationY(individual.yaw).setPosition(individual.x,0,individual.z),progress:0}));
  this.batches=[];this.clipping=[];this.opacity=1;this.leafMotion={enabled:true,strength:.65,speed:1};this.lastProgress=-1;this.lastTime=-Infinity;this.lastLOD=-Infinity;this.lodCamera=new T.Vector3(0,20,20);this.state={};this.buildBatches();this.update(0,0,true);
 }
 destroyBatches(){for(const b of this.batches){this.visual.remove(b.mesh);b.mesh.geometry.dispose();b.mesh.material.dispose();}this.batches=[];if(this.stems){this.visual.remove(this.stems);this.stems.geometry.dispose();this.stems.material.dispose();this.stems=null;}}
 buildBatches(){
  this.destroyBatches();
  for(const quality of ['far','near'])for(const [kind,materialName]of KINDS){
   const records=this.records.filter(r=>r.quality===quality),count=records.reduce((n,r)=>n+r.proxy[kind].count,0);if(!count)continue;
   const geometry=records[0].proxy[kind].geometry.clone(),pigment=new T.InstancedBufferAttribute(new Float32Array(count),1).setUsage(T.DynamicDrawUsage);geometry.setAttribute('fieldPigment',pigment);
   const mesh=new T.InstancedMesh(geometry,fieldMaterial(records[0].proxy[materialName],kind!=='petiole'),count);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;this.visual.add(mesh);this.batches.push({kind,mesh,pigment,records});
  }
  const vertices=this.records.reduce((n,r)=>n+r.proxy.stem.geometry.attributes.position.count,0),positions=new Float32Array(vertices*3),normals=new Float32Array(vertices*3),indices=[];
  let offset=0;for(const r of this.records){r.stemOffset=offset;const g=r.proxy.stem.geometry;for(const i of g.index.array)indices.push(i+offset);offset+=g.attributes.position.count;}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));geometry.setAttribute('normal',new T.BufferAttribute(normals,3).setUsage(T.DynamicDrawUsage));geometry.setIndex(indices);
  this.stems=new T.Mesh(geometry,new T.MeshStandardMaterial({color:0x647d43,roughness:.9}));this.stems.frustumCulled=false;this.visual.add(this.stems);this.setClipping(this.clipping);this.setOpacity(this.opacity);
 }
 setCamera(worldCamera,time=0){
  if(time-this.lastLOD<.75)return;this.lastLOD=time;this.visual.worldToLocal(cameraPoint.copy(worldCamera));this.lodCamera.copy(cameraPoint);
  const selected=new Set(this.records.map((r,i)=>({i,d:Math.hypot(r.individual.x-cameraPoint.x,r.individual.z-cameraPoint.z,cameraPoint.y-.5)})).filter(x=>x.d<3.2).sort((a,b)=>a.d-b.d).slice(0,4).map(x=>x.i));let changed=false;
  this.records.forEach((r,i)=>{const quality=selected.has(i)?'near':'far';if(r.quality===quality)return;r.proxy.dispose();r.proxy=new CannabisPlant(r.individual.id,r.individual,quality);r.proxy.setLeafMotion(this.leafMotion.enabled,this.leafMotion.strength,this.leafMotion.speed);r.quality=quality;changed=true;});
  if(changed){this.buildBatches();this.lastProgress=-1;}
 }
 update(progress,time=0,force=false){
  if(!force&&progress===this.lastProgress)return;
  if(!force&&time-this.lastTime<.05&&Math.abs(progress-this.lastProgress)<.025)return;
  this.lastTime=time;this.lastProgress=progress;const stats={count:this.records.length,sprouting:0,leaves:0,flowering:0,mature:0,notStarted:0,near:0,leafCycle:Math.sin(progress*Math.PI*8*this.leafMotion.speed-Math.PI/2)};
  const stemPositions=this.stems.geometry.attributes.position.array,stemNormals=this.stems.geometry.attributes.normal.array;
  for(const r of this.records){
   const p=r.individual;r.progress=individualProgress(p,progress);r.started=progress>=p.start;r.proxy.update(r.progress,progress);
   if(!r.started)stats.notStarted++;else if(r.progress>=.999)stats.mature++;else if(r.proxy.state.visibleClusters>0)stats.flowering++;else if(r.progress<.13)stats.sprouting++;else stats.leaves++;
   if(r.quality==='near')stats.near++;
   const g=r.proxy.stem.geometry,source=g.attributes.position.array,normals=g.attributes.normal.array,c=Math.cos(p.yaw),s=Math.sin(p.yaw);let target=r.stemOffset*3;
   for(let i=0;i<source.length;i+=3,target+=3){const x=r.started?source[i]:0,y=r.started?source[i+1]:0,z=r.started?source[i+2]:0;stemPositions[target]=x*c+z*s+p.x;stemPositions[target+1]=y;stemPositions[target+2]=-x*s+z*c+p.z;stemNormals[target]=normals[i]*c+normals[i+2]*s;stemNormals[target+1]=normals[i+1];stemNormals[target+2]=-normals[i]*s+normals[i+2]*c;}
  }
  for(const batch of this.batches){let index=0;for(const r of batch.records){
   const source=r.proxy[batch.kind],colors=source.instanceColor?.array,purple=r.proxy.state.purple*(batch.kind==='leaflets'?.56:1);
   for(let i=0;i<source.count;i++){
    source.getMatrixAt(i,matrix);if(!r.started)matrix.scale(new T.Vector3(0,0,0));combined.multiplyMatrices(r.matrix,matrix);batch.mesh.setMatrixAt(index,combined);batch.pigment.setX(index,purple);
    color.setRGB((colors?colors[i*3]:1)*r.individual.tint[0],(colors?colors[i*3+1]:1)*r.individual.tint[1],(colors?colors[i*3+2]:1)*r.individual.tint[2]);batch.mesh.setColorAt(index++,color);
   }
  }batch.mesh.instanceMatrix.needsUpdate=true;batch.mesh.instanceColor.needsUpdate=true;batch.pigment.needsUpdate=true;}
  this.stems.geometry.attributes.position.needsUpdate=true;this.stems.geometry.attributes.normal.needsUpdate=true;this.state=stats;
 }
 setLeafMotion(enabled,strength,speed){this.leafMotion={enabled,strength,speed};for(const r of this.records)r.proxy.setLeafMotion(enabled,strength,speed);this.lastProgress=-1;}
 setClipping(planes){this.clipping=planes;for(const mesh of [...this.batches.map(b=>b.mesh),this.stems].filter(Boolean)){mesh.material.clippingPlanes=planes;mesh.material.needsUpdate=true;}}
 setOpacity(opacity){this.opacity=opacity;for(const mesh of [...this.batches.map(b=>b.mesh),this.stems].filter(Boolean)){const m=mesh.material,transparent=opacity<1;if(m.transparent!==transparent){m.transparent=transparent;m.needsUpdate=true;}m.opacity=opacity;m.depthWrite=!transparent;if(m.userData.baseAlphaTest)m.alphaTest=m.userData.baseAlphaTest*opacity;}}
 dispose(){this.destroyBatches();for(const r of this.records)r.proxy.dispose();this.guide.geometry.dispose();this.guide.material.dispose();this.root.clear();}
}
