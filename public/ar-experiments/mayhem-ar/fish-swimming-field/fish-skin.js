import * as T from 'three';
export function fishBody(gold){
 // Longitudinal cross sections: tail wrist, flank, gill, then snout.
 const stations=gold?
 [[-.164,.006,.009,-.004],[-.146,.009,.014,-.004],[-.113,.010,.020,-.004],[-.087,.023,.037,-.001],[-.055,.038,.058,.001],[-.016,.049,.073,.004],[.028,.049,.074,.007],[.060,.043,.060,.003],[.088,.033,.046,-.005],[.108,.027,.033,-.012],[.130,.020,.019,-.017],[.151,.005,.008,-.024]]:
 [[-.164,.0045,.008,-.004],[-.146,.007,.013,-.004],[-.110,.008,.017,-.004],[-.080,.017,.030,0],[-.048,.031,.045,.002],[-.011,.042,.057,.005],[.032,.043,.061,.007],[.065,.038,.050,.004],[.092,.029,.038,0],[.114,.022,.027,-.007],[.134,.015,.016,-.012],[.151,.004,.006,-.017]];
 const positions=[],uv=[],ix=[],n=28,steps=3;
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
const skin={
 perch:{back:[49,55,32],flank:[160,136,64],belly:[217,178,71],fin:['#453728','#8a6b36','#66502c']},
 bass:{back:[36,45,38],flank:[111,123,98],belly:[198,205,186],fin:['#30372e','#656953','#4b4b39']}
};
const rng=seed=>()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
function canvas(w,h){const el=document.createElement('canvas');el.width=w;el.height=h;return el;}
function tex(el,renderer,color=true){const t=new T.CanvasTexture(el);if(color)t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;}
export function fishMaterials(renderer){
 const result={};
 for(const [species,cfg] of Object.entries(skin)){
  const color=canvas(512,256),c=color.getContext('2d'),height=canvas(512,256),h=height.getContext('2d'),p=c.createImageData(512,256),r=rng(species==='perch'?247:667);
  for(let y=0;y<256;y++)for(let x=0;x<512;x++){
   const angle=y/256*Math.PI*2,level=Math.cos(angle),a=level>0?cfg.back:cfg.belly,f=Math.abs(level)**(.83),small=(r()-.5)*9,mottle=(Math.sin(x*.055+Math.sin(angle*9)*2)*Math.sin(angle*13+x*.021))*6;
   const j=(y*512+x)*4;for(let i=0;i<3;i++)p.data[j+i]=cfg.flank[i]*(1-f)+a[i]*f+small+mottle;p.data[j+3]=255;
  }
  c.putImageData(p,0,0);h.fillStyle='#777';h.fillRect(0,0,512,256);
  for(let j=-2;j<38;j++)for(let i=-1;i<33;i++){
   const x=i*13+(j%2)*6.5,y=j*7+.8*(r()-.5),edge=.18+.17*r();
   if(x>403+18*Math.cos(y/256*Math.PI*4))continue;
   c.beginPath();c.moveTo(x+4,y-3.4);c.quadraticCurveTo(x-8,y,x+4,y+3.4);
   c.strokeStyle='rgba(19,23,16,'+edge+')';c.lineWidth=.85;c.stroke();
   c.beginPath();c.moveTo(x+5,y-3.1);c.quadraticCurveTo(x-5.5,y+.25,x+5,y+3.1);
   c.strokeStyle='rgba(249,232,172,'+(.055+r()*.18)+')';c.lineWidth=.85;c.stroke();
   h.beginPath();h.moveTo(x+4,y-3.6);h.quadraticCurveTo(x-8,y,x+4,y+3.6);h.strokeStyle='#474747';h.lineWidth=1.1;h.stroke();
  }
  for(const side of [1,-1]){
   const a=y=>side===1?y:256-y;
   const gill=(dx,width,col)=>{c.beginPath();c.moveTo(411+dx,a(33));c.bezierCurveTo(389+dx,a(51),379+dx,a(83),427+dx,a(107));c.lineWidth=width;c.strokeStyle=col;c.stroke();};
   gill(0,2.1,'rgba(30,28,21,.59)');gill(-2.5,1.5,'rgba(242,226,173,.42)');
   c.beginPath();c.moveTo(511,a(79));c.quadraticCurveTo(479,a(77),459,a(69));c.strokeStyle='rgba(25,24,19,.70)';c.lineWidth=2.6;c.stroke();
   c.beginPath();c.ellipse(493,a(56),3.3,1.8,0,0,Math.PI*2);c.fillStyle='rgba(27,27,19,.65)';c.fill();
   c.beginPath();c.moveTo(39,a(61));c.bezierCurveTo(151,a(59),248,a(52),400,a(58));c.strokeStyle='rgba(35,38,27,.30)';c.lineWidth=1.2;c.stroke();
  }
  const f=canvas(256,128),fc=f.getContext('2d'),bg=fc.createLinearGradient(0,0,256,0);
  bg.addColorStop(0,cfg.fin[0]);bg.addColorStop(.62,cfg.fin[1]);bg.addColorStop(1,cfg.fin[2]);fc.fillStyle=bg;fc.fillRect(0,0,256,128);
  for(let i=-8;i<=26;i++){
   const y=64+(i-9)*2.3;fc.beginPath();fc.moveTo(1,y);fc.quadraticCurveTo(145,y+(i-9)*1.4,256,64+(i-9)*7.1);
   fc.lineWidth=i%4===0?1.6:.85;fc.strokeStyle=i%3===0?'rgba(226,206,151,.30)':'rgba(20,20,15,.36)';fc.stroke();
  }
  result[species]={
   body:new T.MeshPhysicalMaterial({map:tex(color,renderer),bumpMap:tex(height,renderer,false),bumpScale:.00045,metalness:.05,roughness:.43,clearcoat:.38,clearcoatRoughness:.52}),
   fin:new T.MeshStandardMaterial({map:tex(f,renderer),roughness:.63,side:T.DoubleSide}),
   eye:new T.MeshStandardMaterial({color:species==='perch'?0xb99343:0x8a784b,roughness:.25}),
   pupil:new T.MeshPhysicalMaterial({color:0x080c0a,roughness:.14,clearcoat:.72})
  };
 }
 return result;
}
