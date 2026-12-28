import * as T from 'three';
import {FlowGrid,wallSegments,surfaceWalls,blocked,sweeps} from './flow-walls.mjs?v=room-capture-3';
import {wallShape} from './fish-field/wall-math.js';
export class FlowVisual{
 constructor(root,waterMaterial,fish){
  this.root=root;this.water=waterMaterial;this.fish=fish;this.wallRoot=new T.Group();root.add(this.wallRoot);
  this.streamRoot=new T.Group();root.add(this.streamRoot);this.particles=[];this.key='';this.wallKey='';this.grid=null;this.guides=true;this.last=null;this.walls=[];
  this.linePosition=new Float32Array(360*6);this.lineGeometry=new T.BufferGeometry();this.lineGeometry.setAttribute('position',new T.BufferAttribute(this.linePosition,3).setUsage(T.DynamicDrawUsage));
  this.lines=new T.LineSegments(this.lineGeometry,new T.LineBasicMaterial({color:0xdbe9cc,transparent:true,opacity:.43,depthWrite:false}));this.lines.frustumCulled=false;this.lines.renderOrder=4;this.streamRoot.add(this.lines);
 }
 rebuild(walls,radius,height,direction,guides,captureOnly=false){
  this.walls=walls;const key=JSON.stringify([walls,radius,direction,surfaceWalls(walls,height),surfaceWalls(walls,height-1.3)]);this.height=height;this.radius=radius;this.guides=guides;
  const wallKey=JSON.stringify(walls);if(wallKey!==this.wallKey){while(this.wallRoot.children.length){const x=this.wallRoot.children[0];this.wallRoot.remove(x);x.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose()})}
    for(const w of walls.flatMap(wallSegments)){const g=new T.BoxGeometry(w.width,w.height,w.thickness);const depth=new T.Mesh(g,new T.MeshBasicMaterial({colorWrite:false,depthWrite:true}));depth.position.set(w.x,w.base+w.height/2,w.z);depth.rotation.y=w.yaw;depth.renderOrder=-20;this.wallRoot.add(depth);const guide=new T.LineSegments(new T.EdgesGeometry(g),new T.LineBasicMaterial({color:0xffcf68,transparent:true,opacity:.9,depthTest:false}));guide.position.copy(depth.position);guide.rotation.copy(depth.rotation);guide.userData.guide=true;guide.renderOrder=10;this.wallRoot.add(guide)}this.wallKey=wallKey}
  for(const c of this.wallRoot.children)if(c.userData.guide)c.visible=guides;
  if(captureOnly){this.streamRoot.visible=false;return;}
  if(key===this.key){this.fish?.applyWalls?.(walls,height);return}this.key=key;this.grid=new FlowGrid(radius,direction,walls,height);this.deepGrid=new FlowGrid(radius,direction,walls,height-1.3);this.fish?.setFlowGrid?.(this.grid,this.deepGrid);
  const texture=new T.DataTexture(this.grid.bytes,this.grid.n,this.grid.n,T.RGBAFormat);texture.needsUpdate=true;texture.magFilter=T.NearestFilter;texture.minFilter=T.NearestFilter;this.water.uniforms.flowMap.value?.dispose();this.water.uniforms.flowMap.value=texture;this.water.uniforms.flowMapActive.value=1;this.particles=Array.from({length:360},(_,i)=>this.spawn(i));
  this.fish?.applyWalls?.(walls,height);
 }
 spawn(i){const r=this.radius||12;for(let j=0;j<48;j++){const angle=Math.random()*Math.PI*2,d=Math.sqrt(Math.random())*r*.96,x=Math.cos(angle)*d,z=Math.sin(angle)*d;if(!blocked(this.grid.walls,x,z,.04))return{x,z,life:Math.random()*6}}return{x:0,z:0,life:0}}
 update(t,speed,transparency,turbulence,flowClock=0,waveClock=0,amplitude=0){
  if(!this.grid)return;const dt=this.last===null?0:Math.min(.04,Math.max(0,(t-this.last)/1000));this.last=t;
  const surface=(x,z)=>{const [u,v]=this.grid.velocity(x,z),m=Math.hypot(u,v),hx=m>.025?u/m:this.grid.dx,hz=m>.025?v/m:this.grid.dz,a=x*hx+z*hz-flowClock*m,b=x*hz-z*hx,r=Math.hypot(x,z)/this.radius,e=Math.max(0,Math.min(1,(r-.88)/.12)),edge=1-e*e*(3-2*e);return this.height+.035+amplitude*edge*(.43*Math.sin(a*1.6+b*.45+waveClock*1.4)+.26*Math.sin(a*2.75-b*1.15-waveClock*2.3)+.19*Math.sin(a*.95+b*1.4+waveClock*.83)+.12*Math.sin(a*4.1+b*2.05-waveClock*3.6))};
  this.streamRoot.visible=true;this.lines.material.opacity=(1-transparency/100)*(.45+.4*turbulence);let n=0;
  for(let i=0;i<this.particles.length;i++){let p=this.particles[i],q=this.grid.advance(p.x,p.z,dt,speed);p.life+=dt;if(!q||Math.hypot(...q)>this.radius*.96||p.life>12||!Number.isFinite(q[0]))p=this.particles[i]=this.spawn(i);else{p.x=q[0];p.z=q[1]}
    const [u,v]=this.grid.velocity(p.x,p.z),m=Math.hypot(u,v),l=(.18+turbulence*.38)*Math.min(1,m);let x=p.x,z=p.z,xx=x+(m?u/m*l:0),zz=z+(m?v/m*l:0);if(blocked(this.grid.walls,x,z,.04)||sweeps(this.grid.walls,x,z,xx-x,zz-z,.035)||Math.hypot(xx,zz)>this.radius){xx=x;zz=z}this.linePosition.set([x,surface(x,z),z,xx,surface(xx,zz),zz],n);n+=6}
  this.lineGeometry.getAttribute('position').needsUpdate=true;
 }
}
