import {insideWall,hitWall} from './wall-math.js?v=fish-15';
export const MIN_FISH_SCALE=.50, MAX_FISH_SCALE=1.50;
export function fishScale(seed,index){
 const block=(Math.imul(seed>>>0,2654435761)^Math.imul(Math.floor(index/10)+1,2246822519))>>>0;
 const bucket=(index*7+block%10)%10;
 const smallMix=((Math.imul(index+3,1597334677)^(seed>>>0))>>>0)%1000/1000;
 return MIN_FISH_SCALE+(bucket+.1+smallMix*.8)/10*(MAX_FISH_SCALE-MIN_FISH_SCALE);
}
export const MAX_COUNT=1000;
export const MIN_FIELD_SPREAD=.5, MAX_FIELD_SPREAD=20;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const boundedCount=v=>clamp(Math.round(Number(v)||10),1,MAX_COUNT);
export function random(seed){let x=seed>>>0;return()=>{x+=0x6D2B79F5;let t=x;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
export function profile(seed,index){
 const key=(Math.imul(index+1,2654435761)^(seed>>>0))>>>0,r=random(key);
 return{key,index,factor:(r(),fishScale(seed,index)),headWidth:.94+r()*.13,headHeight:.95+r()*.12,earSpan:.9+r()*.19,earTilt:(r()-.5)*.24,hue:r(),phase:r()*Math.PI*2,pace:.29+r()*.21};
}
function hexPoints(){const p=[{x:0,z:0}];for(let ring=1;ring<36;ring++){const rows=[];for(let q=-ring;q<=ring;q++)for(let r=-ring;r<=ring;r++)if(Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))===ring)rows.push({x:q+r*.5,z:r*Math.sqrt(3)/2});rows.sort((a,b)=>Math.atan2(a.z,a.x)-Math.atan2(b.z,b.x));p.push(...rows);}return p;}
const HEX=hexPoints();
export class Crowd{
 constructor({count=10,seed=20261216,size=1,spread=1,shape='circle',riverWidth=3,riverLength=20}={}){this.seed=seed;this.size=size;this.spread=0;this.agents=[];this.time=0;this.steps=0;this.accumulator=0;this.radius=0;this.travelX=0;this.travelZ=0;this.driveX=0;this.driveZ=0;this.obstacles=[];this.obstacleBand=null;this.setSteering(0,0);this.configure({count,size,spread,shape,riverWidth,riverLength});}
 get gap(){return .025*this.size;}
 clearAt(x,z,radius,ignore=-1){for(const a of this.nearby(x,z,x,z,radius+.24*this.size*MAX_FISH_SCALE+this.gap+.001*this.size)){if(a.index===ignore)continue;const d=radius+a.radius+this.gap+.001*this.size;if((x-a.x)**2+(z-a.z)**2<d*d)return false;}return true;}
 positionFor(a,spread=this.spread){
  const angle=random(this.seed)()*Math.PI*2,c=Math.cos(angle),s=Math.sin(angle),pitch=.60*this.size*spread;
  for(const p of HEX){const x=(p.x*c-p.z*s)*pitch,z=(p.x*s+p.z*c)*pitch;if(this.clearAt(x,z,a.radius)){a.x=x;a.z=z;return;}}
  // The outer fallback is beyond every existing footprint, so spawning never stacks.
  let radius=Math.max(1,...this.agents.map(b=>Math.hypot(b.x,b.z)+b.radius))+a.radius+this.gap+.02*this.size;
  a.x=Math.cos(angle+a.index)*radius;a.z=Math.sin(angle+a.index)*radius;
 }
 configure({count=this.agents.length||10,size=this.size,spread=this.spread,shape=this.shape,riverWidth=this.riverWidth,riverLength=this.riverLength}){
  count=boundedCount(count);size=clamp(size,.1,5);spread=clamp(spread,MIN_FIELD_SPREAD,MAX_FIELD_SPREAD);shape=shape==='river'?'river':'circle';riverWidth=clamp(riverWidth,.5,80);riverLength=clamp(riverLength,1,400);const ratio=size/this.size,relayout=spread!==this.spread||count!==this.agents.length||shape!==this.shape||shape==='river'&&(riverWidth!==this.riverWidth||riverLength!==this.riverLength||ratio!==1);
  if(ratio!==1){for(const a of this.agents){a.x*=ratio;a.z*=ratio;a.tx*=ratio;a.tz*=ratio;a.radius*=ratio;a.vx*=ratio;a.vz*=ratio;}this.radius*=ratio;}
  this.size=size;this.spread=spread;this.shape=shape;this.riverWidth=riverWidth;this.riverLength=riverLength;
  this.agents.length=Math.min(count,this.agents.length);
  while(this.agents.length<count){const p=profile(this.seed,this.agents.length),rng=random(p.key+119),a={...p,rng,radius:.24*size*p.factor,x:0,z:0,vx:0,vz:0,yaw:rng()*Math.PI*2,phase:p.phase,stride:0,timer:0,tx:0,tz:0};this.agents.push(a);}
  this.radius=Math.max(this.radius,.45*Math.sqrt(count)*size*spread,...this.agents.map(a=>Math.hypot(a.x,a.z)+a.radius+.08*size));
  if(relayout){const {travelX,travelZ}=this;this.resetPositions();this.travelX=travelX;this.travelZ=travelZ;}else for(const a of this.agents)if(!a.timer)this.target(a);
 }
 setSteering(x=0,z=0){const n=Math.max(1,Math.hypot(x,z));this.steerX=x/n;this.steerZ=z/n;}
 resetPositions(){this.travelX=this.travelZ=this.driveX=this.driveZ=0;this.setSteering();if(this.shape==='river'){this.layoutRiver();return;}const agents=this.agents;this.agents=[];this.prepareGrid();const expansion=1+(this.spread-MIN_FIELD_SPREAD)*.8;this.radius=.45*Math.sqrt(agents.length)*this.size*this.spread;for(const a of agents){a.rng=random(a.key+119);a.yaw=a.rng()*Math.PI*2;a.phase=profile(this.seed,a.index).phase;a.stride=0;this.positionFor(a,MIN_FIELD_SPREAD);a.vx=a.vz=0;a.timer=0;this.agents.push(a);this.indexAgent(a);}this.cells=null;for(const a of this.agents){a.x*=expansion;a.z*=expansion;this.radius=Math.max(this.radius,Math.hypot(a.x,a.z)+a.radius+.08*this.size);}for(const a of this.agents)this.target(a);this.accumulator=0;}
 layoutRiver(){
  const size=this.size,n=this.agents.length,edge=(.24*MAX_FISH_SCALE+.04)*size,pitch=.77*size;
  const width=Math.max(this.riverWidth,2*edge+.04*size);
  const cols=Math.min(n,Math.max(1,Math.floor((width-2*edge)/pitch+1e-9)+1)),rows=Math.ceil(n/cols);
  const length=Math.max(this.riverLength,(rows-1)*pitch+2*edge+.04*size);
  this.halfWidth=width/2;this.halfLength=length/2;this.radius=Math.hypot(this.halfWidth,this.halfLength);this.accumulator=0;
  const dz=rows>1?(length-2*edge)/(rows-1):0;
  for(const a of this.agents){
   const row=Math.floor(a.index/cols),col=a.index%cols,inRow=Math.min(cols,n-row*cols);
   const dx=inRow>1?(width-2*edge)/(inRow-1):0;
   a.x=(col-(inRow-1)/2)*dx;a.z=(row-(rows-1)/2)*dz;
   a.rng=random(a.key+119);a.yaw=a.rng()*Math.PI*2;a.phase=profile(this.seed,a.index).phase;a.stride=0;a.vx=a.vz=0;
   this.target(a);
  }
 }
 target(a){
  if(this.shape==='river'){
   const edge=a.radius+.04*this.size;
   a.tx=(a.rng()*2-1)*(this.halfWidth-edge);a.tz=(a.rng()*2-1)*(this.halfLength-edge);
   a.timer=.8+a.rng()*2.8;return;
  }
  const angle=a.rng()*Math.PI*2,r=Math.sqrt(a.rng())*Math.max(0,this.radius-a.radius-.08*this.size);a.tx=Math.cos(angle)*r;a.tz=Math.sin(angle)*r;a.timer=.8+a.rng()*2.8;}
 // A local grid gives the same collision checks without scanning the whole school.
 prepareGrid(){this.cellSize=this.size;this.cells=new Map();for(const a of this.agents)this.indexAgent(a);}
 indexAgent(a){const x=Math.floor(a.x/this.cellSize),z=Math.floor(a.z/this.cellSize),k=x+':'+z;if(a.cell===k&&this.cells.get(k)?.has(a))return;this.cells.get(a.cell)?.delete(a);if(!this.cells.has(k))this.cells.set(k,new Set());this.cells.get(k).add(a);a.cell=k;}
 *nearby(x0,z0,x1,z1,pad){
  if(!this.cells){yield* this.agents;return;}
  const s=this.cellSize;
  for(let x=Math.floor((x0-pad)/s);x<=Math.floor((x1+pad)/s);x++)
   for(let z=Math.floor((z0-pad)/s);z<=Math.floor((z1+pad)/s);z++){
    const cell=this.cells.get(x+':'+z);if(cell)yield* cell;
   }
 }
 setObstacles(walls,band){
  const positions=this.agents.map(a=>[a.x,a.z]),old=this.obstacles,oldBand=this.obstacleBand;
  this.obstacles=walls;this.obstacleBand=band;for(const a of this.agents)a.detour=null;
  if(!walls.length){this.cells=null;return true;}
  this.prepareGrid();
  const blocked=(a,x,z)=>walls.some(w=>insideWall(w,a,x,z,this.gap,band));
  for(const a of this.agents){
   if(!blocked(a,a.x,a.z))continue;
   let next=null;
   for(let i=1;i<=32&&!next;i++)for(let j=0;j<24;j++){
    const theta=(j+i*.618)*Math.PI/12,step=i*Math.max(.14*this.size,.04);
    const [x,z]=this.project(a,a.x+step*Math.cos(theta),a.z+step*Math.sin(theta));
    if(!blocked(a,x,z)&&this.clearAt(x,z,a.radius,a.index)){next=[x,z];break;}
   }
   if(!next){
    this.agents.forEach((b,i)=>{[b.x,b.z]=positions[i];});this.obstacles=old;this.obstacleBand=oldBand;this.cells=null;return false;
   }
   [a.x,a.z]=next;this.indexAgent(a);
  }
  this.cells=null;return true;
 }
 sweep(a,x,z,dx,dz){
  let t=1,hit=null;const A=dx*dx+dz*dz;if(A<1e-18)return{x,z,hit:null};
  for(const b of this.nearby(Math.min(x,x+dx),Math.min(z,z+dz),Math.max(x,x+dx),Math.max(z,z+dz),a.radius+.24*this.size*MAX_FISH_SCALE+this.gap)){if(b===a)continue;const px=x-b.x,pz=z-b.z,R=a.radius+b.radius+this.gap,B=px*dx+pz*dz,C=px*px+pz*pz-R*R;
   if(B>=0)continue;const disc=B*B-A*C;if(disc<0)continue;const entry=(-B-Math.sqrt(disc))/A;
   if(entry>=-1e-8&&entry<t){t=Math.max(0,entry);hit=b;}
  }
  let wall=null;
  for(const w of this.obstacles){const q=hitWall(w,a,x,z,dx,dz,this.gap,this.obstacleBand);if(q&&q.t<t){t=q.t;wall=q;hit=null;}}
  const safe=Math.max(0,t-((hit||wall)?.00002:0));return{x:x+dx*safe,z:z+dz*safe,hit,wall};
 }
 project(a,x,z){
  const edge=a.radius+.001*this.size;
  if(this.shape==='river')return [clamp(x,edge-this.halfWidth,this.halfWidth-edge),clamp(z,edge-this.halfLength,this.halfLength-edge)];
  const limit=this.radius-edge,d=Math.hypot(x,z);return d>limit?[x*limit/d,z*limit/d]:[x,z];
 }
 move(a,dx,dz){
  let [ex,ez]=this.project(a,a.x+dx,a.z+dz);dx=ex-a.x;dz=ez-a.z;
  const first=this.sweep(a,a.x,a.z,dx,dz);if(!first.hit&&!first.wall)return first;
  const nx=first.wall?.nx??(first.x-first.hit.x),nz=first.wall?.nz??(first.z-first.hit.z),n=Math.hypot(nx,nz)||1,ux=nx/n,uz=nz/n;
  let sx=ex-first.x,sz=ez-first.z,dot=sx*ux+sz*uz;if(dot<0){sx-=ux*dot;sz-=uz*dot;}
  if(first.wall&&!a.detour){
   const q=first.wall,margin=.12*this.size,n=q.normalHalf+margin,t=q.tangentHalf+margin,cx=q.wall.x+q.tx*t,cz=q.wall.z+q.tz*t;
   a.detour={points:[this.project(a,cx+q.nx*n,cz+q.nz*n),this.project(a,cx-q.nx*n,cz-q.nz*n)],stage:0,expires:this.time+Math.min(240,Math.max(8,(t+n)*10/this.size))};
  }
  if(first.wall&&Math.hypot(sx,sz)<Math.hypot(dx,dz)*.45){const d=Math.hypot(dx,dz)*.7;sx=first.wall.tx*d;sz=first.wall.tz*d;}
  [ex,ez]=this.project(a,first.x+sx,first.z+sz);
  return this.sweep(a,first.x,first.z,ex-first.x,ez-first.z);
 }
 step(dt,speed){
  const fixed=this.shape==='river'||this.obstacles.length>0,steerEase=Math.min(1,dt*6),maxDrive=fixed?0:.68*this.size*speed;
  this.driveX+=(this.steerX*maxDrive-this.driveX)*steerEase;
  this.driveZ+=(this.steerZ*maxDrive-this.driveZ)*steerEase;
  const travelX=fixed?0:this.driveX*dt,travelZ=fixed?0:this.driveZ*dt;
  this.travelX+=travelX;this.travelZ+=travelZ;
  this.prepareGrid();const n=this.agents.length;this.time+=dt*speed;const start=this.steps++%n;
  for(let k=0;k<n;k++){
   const a=this.agents[(start+k)%n];a.timer-=dt*speed;if(a.timer<=0||Math.hypot(a.tx-a.x,a.tz-a.z)<.10*this.size)this.target(a);
   if(a.detour){
    const q=a.detour,p=q.points[q.stage];
    if(this.time>q.expires)a.detour=null;
    else if(Math.hypot(p[0]-a.x,p[1]-a.z)<.055*this.size&&++q.stage===q.points.length)a.detour=null;
   }
   const waypoint=a.detour?.points[a.detour.stage];
   let dx=(waypoint?.[0]??a.tx)-a.x,dz=(waypoint?.[1]??a.tz)-a.z,d=Math.hypot(dx,dz)||1;dx/=d;dz/=d;
   if(fixed&&!waypoint){dx+=this.steerX*1.4;dz+=this.steerZ*1.4;}
   for(const b of this.nearby(a.x,a.z,a.x,a.z,a.radius+.24*this.size*MAX_FISH_SCALE+.35*this.size)){if(a===b)continue;const x=a.x-b.x,z=a.z-b.z,length=Math.hypot(x,z),reach=a.radius+b.radius+.35*this.size;if(length>0&&length<reach){const f=(1-length/reach)**2*2;dx+=x/length*f;dz+=z/length*f;}}
   d=Math.hypot(dx,dz)||1;const pace=a.pace*this.size*speed,blend=Math.min(1,dt*7);a.vx+=(dx/d*pace-a.vx)*blend;a.vz+=(dz/d*pace-a.vz)*blend;
   const oldX=a.x,oldZ=a.z,p=this.move(a,a.vx*dt,a.vz*dt);a.x=p.x;a.z=p.z;this.indexAgent(a);
   const dxRun=a.x-oldX+travelX,dzRun=a.z-oldZ+travelZ,moved=Math.hypot(dxRun,dzRun);a.stride=Math.min(1.35,moved/Math.max(1e-9,pace*dt));a.phase+=moved/(.20*this.size*a.factor)*Math.PI*2;
   if(moved>.00002*this.size){const yaw=Math.atan2(dxRun,dzRun),delta=Math.atan2(Math.sin(yaw-a.yaw),Math.cos(yaw-a.yaw));a.yaw+=delta*Math.min(1,dt*14);}
   if(Math.hypot(a.x-oldX,a.z-oldZ)<.12*pace*dt&&speed>0){a.timer=Math.min(a.timer,.25);a.vx*=.5;a.vz*=.5;}
  }
  this.cells=null;
 }
 update(dt,speed=1){this.accumulator+=Math.min(.1,Math.max(0,dt));const step=this.agents.length>300?1/30:1/60;while(this.accumulator>=step){this.step(step,speed);this.accumulator-=step;}}
 clearance(){let min=Infinity;for(let i=0;i<this.agents.length;i++)for(let j=0;j<i;j++){const a=this.agents[i],b=this.agents[j];min=Math.min(min,Math.hypot(a.x-b.x,a.z-b.z)-a.radius-b.radius);}return min;}
}
