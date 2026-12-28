import {wallShape,insideWall,hitWall} from './fish-field/wall-math.js';
const P={index:0,radius:0,factor:1};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const MAX_WALLS=16;
export function makeWall(a,b,{height=2.5,thickness=.2,gap=0,doorHeight=2.1,doorAt=.5}={}){
 if(!a?.every(Number.isFinite)||!b?.every(Number.isFinite)||a.length!==3||b.length!==3)throw Error('Select two valid floor points');
 const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz);
 if(length<.3||length>60)throw Error('Wall must be 0.3–60 m long');
 return {a:a.slice(),b:b.slice(),height:clamp(+height||2.5,.3,10),thickness:clamp(+thickness||.2,.08,2),gap:clamp(+gap||0,0,Math.max(0,length-.3)),doorHeight:clamp(+doorHeight||2.1,.3,10),doorAt:clamp(Number.isFinite(+doorAt)?+doorAt:.5,0,1)};
}
export function wallSegments(w){
 const dx=w.b[0]-w.a[0],dz=w.b[2]-w.a[2],length=Math.hypot(dx,dz),base=Math.min(w.a[1],w.b[1]),yaw=-Math.atan2(dz,dx),gap=w.gap,top=Math.min(w.doorHeight,w.height);
 const result=[];function piece(t0,t1,y,h){if(t1-t0<.04||h<.02)return;const t=(t0+t1)/(2*length);result.push(wallShape({x:w.a[0]+dx*t,z:w.a[2]+dz*t,width:t1-t0,thickness:w.thickness,yaw,base:y,height:h}))}
 if(gap>0){const centre=clamp((w.doorAt??.5)*length,gap/2+.15,length-gap/2-.15),l=centre-gap/2,r=centre+gap/2;piece(0,l,base,w.height);piece(r,length,base,w.height);piece(l,r,base+top,w.height-top)}else piece(0,length,base,w.height);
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
