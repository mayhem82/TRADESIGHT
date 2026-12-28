import {wallShape,insideWall,hitWall} from './fish-field/wall-math.js';
const P={index:0,radius:0,factor:1};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const MAX_WALLS=40;
export function makeWall(a,b,{height=2.5,thickness=.2,gap=0,doorHeight=2.1,doorAt=.5,openings=[],kind='wall'}={}){
 if(!a?.every(Number.isFinite)||!b?.every(Number.isFinite)||a.length!==3||b.length!==3)throw Error('Select two valid floor points');
 const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz),furniture=kind==='furniture';
 if(length<(furniture?.15:.30)||length>60)throw Error(furniture?'Furniture edge is too short':'Wall must be 0.3–60 m long');
 const h=clamp(+height||2.5,furniture?.10:.3,10),t=clamp(+thickness||.2,.08,furniture?15:2);
 const apertures=furniture?[]:Array.isArray(openings)?openings.slice(0,12).filter(o=>[o.start,o.end,o.sill,o.top].every(Number.isFinite)).map(o=>({type:o.type==='window'?'window':'door',start:clamp(o.start,0,length),end:clamp(o.end,0,length),sill:clamp(o.sill,0,h),top:clamp(o.top,0,h)})).filter(o=>o.end-o.start>=.04&&o.top-o.sill>=.04):[];
 return {a:a.slice(),b:b.slice(),kind:furniture?'furniture':'wall',height:h,thickness:t,gap:furniture?0:clamp(+gap||0,0,Math.max(0,length-.3)),doorHeight:clamp(+doorHeight||2.1,.3,10),doorAt:clamp(Number.isFinite(+doorAt)?+doorAt:.5,0,1),openings:apertures};
}
export function aperturesOf(w){
 const len=Math.hypot(w.b[0]-w.a[0],w.b[2]-w.a[2]);if(w.kind==='furniture')return [];const out=(w.openings||[]).map(o=>({...o}));
 if(w.gap>0){const centre=clamp((w.doorAt??.5)*len,w.gap/2+.15,len-w.gap/2-.15);out.push({type:'door',start:centre-w.gap/2,end:centre+w.gap/2,sill:0,top:Math.min(w.doorHeight,w.height)})}
 return out;
}
export function wallSegments(w){
 const dx=w.b[0]-w.a[0],dz=w.b[2]-w.a[2],length=Math.hypot(dx,dz),base=Math.min(w.a[1],w.b[1]),yaw=-Math.atan2(dz,dx),holes=aperturesOf(w),result=[];
 function piece(t0,t1,y,h){if(t1-t0<.002||h<.002)return;const t=(t0+t1)/(2*length);result.push(wallShape({x:w.a[0]+dx*t,z:w.a[2]+dz*t,width:t1-t0,thickness:w.thickness,yaw,base:base+y,height:h,kind:w.kind||'wall'}))}
 // Partition along vertical levels, merge adjacent solid runs. Multiple doors and windows
 // are subtracted from the same wall volume; furniture remains a filled footprint.
 const ys=[...new Set([0,w.height,...holes.flatMap(o=>[clamp(o.sill,0,w.height),clamp(o.top,0,w.height)])])].sort((a,b)=>a-b);
 for(let k=0;k<ys.length-1;k++){let y0=ys[k],y1=ys[k+1],mid=(y0+y1)/2;const cuts=holes.filter(o=>mid>o.sill&&mid<o.top).map(o=>[clamp(o.start,0,length),clamp(o.end,0,length)]).sort((a,b)=>a[0]-b[0]);let at=0;for(const [l,r] of cuts){if(l>at)piece(at,l,y0,y1-y0);at=Math.max(at,r)}if(at<length)piece(at,length,y0,y1-y0)}
 return result;
}
export function surfaceWalls(walls,y){return walls.flatMap(wallSegments).filter(w=>y>=w.base-.025&&y<=w.base+w.height+.025)}
export function blocked(walls,x,z,pad=0){return walls.some(w=>insideWall(w,P,x,z,pad,null))}
export function sweeps(walls,x,z,dx,dz,pad=.025){return walls.some(w=>hitWall(w,P,x,z,dx,dz,pad,null))}
export class FlowGrid{
 constructor(radius,direction,walls,height){
  this.radius=radius;this.direction=direction*Math.PI/180;this.dx=Math.cos(this.direction);this.dz=Math.sin(this.direction);this.walls=surfaceWalls(walls,height);
  const n=this.n=Math.min(129,Math.max(49,Math.ceil(radius*10)+1)),size=n*n,step=this.step=2*radius/(n-1);
  this.solid=new Uint8Array(size);this.phi=new Float32Array(size);this.vx=new Float32Array(size);this.vz=new Float32Array(size);this.bytes=new Uint8Array(size*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i,x=-radius+i*step,z=-radius+j*step;this.phi[k]=x*this.dx+z*this.dz;this.solid[k]=blocked(this.walls,x,z,step*.48)?1:0}
  // An illustrative potential-flow field. Prescribed direction at outer boundary;
  // solid neighbors have no normal flux. No hydraulic calibration or inundation prediction.
  if(this.walls.length)for(let pass=0;pass<220;pass++)for(let parity=0;parity<2;parity++)for(let j=1;j<n-1;j++)for(let i=1+((j+parity)&1);i<n-1;i+=2){const k=j*n+i;if(this.solid[k])continue;let sum=0,num=0;for(const q of [k-1,k+1,k-n,k+n])if(!this.solid[q]){sum+=this.phi[q];num++}if(num)this.phi[k]+=(sum/num-this.phi[k])*1.58}
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i;if(this.solid[k]){this.bytes.set([128,128,255,255],k*4);continue}let x=this.dx,z=this.dz;
   if(i>0&&i<n-1&&j>0&&j<n-1){const a=this.solid[k-1]?this.phi[k]:this.phi[k-1],b=this.solid[k+1]?this.phi[k]:this.phi[k+1],c=this.solid[k-n]?this.phi[k]:this.phi[k-n],d=this.solid[k+n]?this.phi[k]:this.phi[k+n];x=(b-a)/(2*step);z=(d-c)/(2*step)}
   const m=Math.max(1,Math.hypot(x,z)/3);x/=m;z/=m;this.vx[k]=x;this.vz[k]=z;this.bytes.set([Math.round((x/6+.5)*255),Math.round((z/6+.5)*255),0,255],k*4);
  }
 }
 velocity(x,z){const n=this.n,fx=clamp((x+this.radius)/this.step,0,n-1.00001),fz=clamp((z+this.radius)/this.step,0,n-1.00001),i=Math.floor(fx),j=Math.floor(fz),tx=fx-i,tz=fz-j;let vx=0,vz=0,w=0;for(const [k,t] of [[j*n+i,(1-tx)*(1-tz)],[j*n+i+1,tx*(1-tz)],[(j+1)*n+i,(1-tx)*tz],[(j+1)*n+i+1,tx*tz]])if(!this.solid[k]){vx+=this.vx[k]*t;vz+=this.vz[k]*t;w+=t;}return w?[vx/w,vz/w]:[0,0]}
 advance(x,z,dt,speed){if(blocked(this.walls,x,z,.01))return null;const [u,v]=this.velocity(x,z),dx=u*dt*speed,dz=v*dt*speed;
 // Exact swept rectangle test prevents particles jumping through thin walls.
 if(sweeps(this.walls,x,z,dx,dz,.025)){
  for(const [a,b] of [[dx,0],[0,dz]])if(!sweeps(this.walls,x,z,a,b,.025)&&!blocked(this.walls,x+a,z+b,.025))return[x+a,z+b];return[x,z];
 }
 if(blocked(this.walls,x+dx,z+dz,.025))return[x,z];return[x+dx,z+dz]
 }
}
