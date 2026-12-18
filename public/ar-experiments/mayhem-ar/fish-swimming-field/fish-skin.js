import * as T from 'three';
export function fishBody(gold,{segments=28,steps=3}={}){
 // Longitudinal cross sections: tail wrist, flank, gill, then snout.
 const stations=gold?
 [[-.164,.006,.009,-.004],[-.146,.009,.014,-.004],[-.113,.010,.020,-.004],[-.087,.023,.037,-.001],[-.055,.038,.058,.001],[-.016,.049,.073,.004],[.028,.049,.074,.007],[.060,.043,.060,.003],[.088,.033,.046,-.005],[.108,.027,.033,-.012],[.130,.020,.019,-.017],[.151,.005,.008,-.024]]:
 [[-.164,.0045,.008,-.004],[-.146,.007,.013,-.004],[-.110,.008,.017,-.004],[-.080,.017,.030,0],[-.048,.031,.045,.002],[-.011,.042,.057,.005],[.032,.043,.061,.007],[.065,.038,.050,.004],[.092,.029,.038,0],[.114,.022,.027,-.007],[.134,.015,.016,-.012],[.151,.004,.006,-.017]];
 const positions=[],uv=[],ix=[],n=segments;
 const interp=(a,b,t)=>a+(b-a)*t;
 for(let k=0;k<=(stations.length-1)*steps;k++){
  const j=Math.min(stations.length-2,Math.floor(k/steps)),t=k/steps-j,p=stations[j].map((v,i)=>interp(v,stations[j+1][i],t));
  for(let a=0;a<=n;a++){const u=a/n,q=u*2*Math.PI;positions.push(Math.sin(q)*p[1],p[3]+Math.cos(q)*p[2],p[0]);uv.push(Math.max(0,(p[0]-(gold?-.113:-.110))/(.151-(gold?-.113:-.110))),1-u);}
  if(k)for(let a=0;a<n;a++){const i=(k-1)*(n+1)+a;ix.push(i,i+n+1,i+1,i+1,i+n+1,i+n+2);}
 }
 // Cap both open ends; the tail root remains inside the closed wrist.
 const last=(stations.length-1)*steps*(n+1);
 const ca=positions.length/3;positions.push(0,stations[0][3],stations[0][0]);uv.push(0,.5);
 const cb=positions.length/3;positions.push(0,stations.at(-1)[3],stations.at(-1)[0]);uv.push(1,.5);
 for(let i=0;i<n;i++)ix.push(ca,i,i+1,cb,last+i+1,last+i);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
 const no=g.getAttribute('normal');for(let i=0;i<=last;i+=n+1){const a=i,b=i+n;const v=new T.Vector3(no.getX(a)+no.getX(b),no.getY(a)+no.getY(b),no.getZ(a)+no.getZ(b)).normalize();no.setXYZ(a,v.x,v.y,v.z);no.setXYZ(b,v.x,v.y,v.z);}
 return g;
}
export const bendOffset=(z,bend)=>bend*Math.max(0,(-.04-z)/.124)**2;
export const bendSlope=(z,bend)=>-2*bend*Math.max(0,(-.04-z)/.124)/.124;
export function attachSwimShader(material){
 material.onBeforeCompile=shader=>{
  const uniformCode='attribute float swimBend;\nfloat fishFlex(float z){return max(0.0,(-0.04-z)/0.124);}';
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+uniformCode)
   .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal.z += objectNormal.x * 2.0 * swimBend * fishFlex(position.z) / 0.124;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nfloat flex = fishFlex(position.z); transformed.x += swimBend * flex * flex;');
 };
 material.customProgramCacheKey=()=> 'fish-continuous-tail-flex-1';
}
const assets={
 perch:{slug:'golden-perch',eye:0xb99343},
 bass:{slug:'australian-bass',eye:0x8a784b},
};
export async function fishMaterials(renderer,loader=new T.TextureLoader()){
 const aniso=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 const load=async(slug,role,color)=>{
  const t=await loader.loadAsync(new URL(`./fish-textures/${slug}-${role}.webp`,import.meta.url).href);
  if(color)t.colorSpace=T.SRGBColorSpace;
  t.anisotropy=aniso;return t;
 };
 const entries=await Promise.all(Object.entries(assets).map(async ([species,a])=>{
  const [skin,bump,fin]=await Promise.all([load(a.slug,'skin',true),load(a.slug,'relief',false),load(a.slug,'fin',true)]);
  return [species,{
   body:new T.MeshPhysicalMaterial({map:skin,bumpMap:bump,bumpScale:.00027,metalness:.02,roughness:.55,clearcoat:.25,clearcoatRoughness:.50}),
   fin:new T.MeshStandardMaterial({map:fin,roughness:.67,side:T.DoubleSide}),
   eye:new T.MeshStandardMaterial({color:a.eye,roughness:.25}),
   pupil:new T.MeshPhysicalMaterial({color:0x080c0a,roughness:.14,clearcoat:.72})
  }];
 }));
 return Object.fromEntries(entries);
}
