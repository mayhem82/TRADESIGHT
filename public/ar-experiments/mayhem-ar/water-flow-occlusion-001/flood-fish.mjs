import * as T from 'three';
import {FishCurrent} from './fish-current.mjs?v=current-2';
import {wallSegments,blocked,sweeps} from './flow-walls.mjs?v=room-capture-3';
import {wallShape} from './fish-field/wall-math.js';
import {FishField,loadFishTextures} from './fish-field/fish.js?v=flood-current-1';
export const MAX_FLOOD_FISH=100;
export function fishVolume(radius,waterHeight,free,wanted,waveClearance=0){
 // The ground point is a local zero, not a surveyed river bottom. At a bridge the
 // deck is not the bed. A shallow positive Anywhere scenario constrains the fish.
 const depth=free&&waterHeight>=0?Math.min(20,waterHeight):3.2;
 if(!Number.isFinite(waterHeight)||depth<.82+waveClearance||wanted<=0)return {count:0,depth:Math.max(0,depth),spread:1,heightSpread:0};
 const count=Math.min(MAX_FLOOD_FISH,Math.round(wanted),Math.max(1,Math.floor(Math.PI*(radius*.69)**2/0.78)));
 return {count,depth,spread:Math.max(.5,Math.min(20,radius*.68/(.45*Math.sqrt(count)))),heightSpread:Math.max(0,Math.min(19,depth-.78-waveClearance))};
}
export class FloodFish {
 constructor(renderer,parent,onStatus){
  this.renderer=renderer;this.parent=parent;this.onStatus=onStatus;this.field=null;this.ready=false;this.failed=false;this.params=null;this.key='';this.lastT=null;this.requested=24;this.current=new FishCurrent();
  this.promise=loadFishTextures(renderer).then(()=>{this.ready=true;this.onStatus('Original Golden perch and Australian bass models loaded.');if(this.params)this.configure(...this.params)}).catch(()=>{this.failed=true;this.onStatus('Fish textures unavailable. Water controls still work.')});
  // Actual world-space suspended sediment, not a screen-space stripe filter.
  const vertices=new Float32Array(180*3),colors=new Float32Array(180*3);this.siltSeeds=[];this.siltPositions=[];
  for(let i=0;i<180;i++){const rng=(k)=>((Math.imul(i+11,k)>>>0)%10007)/10007;this.siltSeeds.push([rng(153931),rng(578803),rng(883247)]);const c=.36+rng(18223)*.3;colors.set([c,c*.92,c*.70],i*3)}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage));geometry.setAttribute('color',new T.BufferAttribute(colors,3));this.silt=new T.Points(geometry,new T.PointsMaterial({size:.032,vertexColors:true,transparent:true,opacity:.28,depthWrite:false,sizeAttenuation:true}));this.silt.frustumCulled=false;this.silt.visible=false;parent.add(this.silt);
 }
 configure(radius,dy,free,count,waveClearance=0){
  this.params=[radius,dy,free,count,waveClearance];this.waveClearance=waveClearance;const v=fishVolume(radius,dy,free,count,waveClearance);this.volume=v;
  const key=[v.count,v.spread,v.heightSpread].join(':');if(this.ready&&v.count>0){
   if(!this.field){this.field=new FishField({count:v.count,seed:20261218,size:1,spread:v.spread,species:'mixed',heightSpread:v.heightSpread});this.field.heightSpread=v.heightSpread;this.field.updateBounds();this.field.shadows.visible=false;this.parent.add(this.field.root);this.current.reset(this.field.sim);this.key=key}
   else if(this.key!==key){this.field.heightSpread=v.heightSpread;this.field.configure({count:v.count,size:1,spread:v.spread,shape:'circle'});this.field.shadows.visible=false;this.current.reset(this.field.sim);this.key=key}
   // Keep the complete animated body envelope below the surface, never let a fin cross it.
   const fit=Math.min(1,(radius-.25)/Math.max(.25,this.field.sim.radius+.25));
   this.field.root.scale.setScalar(fit);this.field.root.position.y=-(this.field.bounds.height*fit+.12+waveClearance);
   this.field.root.visible=true;
  }else if(this.field)this.field.root.visible=false;
  this.actual=this.ready&&!this.failed&&v.count>0?v.count:0;this.visibleCount=this.actual?this.field.sim.agents.filter(a=>!a.floodHidden).length:0;
  this.silt.visible=Number.isFinite(dy)&&v.depth>.15;if(this.wallData)this.applyWalls(...this.wallData);
 }
 setFlowGrid(surface,deep){this.surfaceGrid=surface;this.deepGrid=deep;this.siltPositions=[];}
 applyWalls(walls,height){this.wallData=[walls,height];const wallGeometryKey=JSON.stringify(walls);if(wallGeometryKey!==this.wallGeometryKey){this.allWallSegments=walls.flatMap(wallSegments);this.wallGeometryKey=wallGeometryKey;}if(!this.field||!this.field.root.visible)return;const fit=this.field.root.scale.x||1,rootY=this.field.root.position.y;const key=JSON.stringify([walls,height,fit,rootY,this.field.sim.agents.length,this.field.heightSpread]);if(key===this.wallKey)return;this.wallKey=key;const local=walls.flatMap(wallSegments).map(w=>wallShape({...w,x:w.x/fit,z:w.z/fit,width:w.width/fit,thickness:w.thickness/fit,base:(w.base-height-rootY)/fit,height:w.height/fit}));const ok=this.field.sim.setObstacles(local,{visualY:0,size:1,spread:this.field.heightSpread});if(!ok){this.field.root.visible=false;this.actual=0;this.wallKey='';this.wallBlocked=true}else{this.field.update(0,1,false)}}
 update(t,flowClock,speed,direction,transparency,turbulence=0,waveTime=0,severity=0){
  const dt=this.lastT===null?0:Math.min(.06,Math.max(0,(t-this.lastT)/1000));this.lastT=t;
  if(this.field?.root.visible&&this.parent.visible){const fit=this.field.root.scale.x||1;this.current.update(this.field.sim,dt,{radius:this.params[0],fit,speed,direction,turbulence,severity,velocity:this.deepGrid?(x,z)=>this.deepGrid.velocity(x,z):null});this.field.update(0,1,false);this.visibleCount=this.field.sim.agents.filter(a=>!a.floodHidden).length;}
  if(!this.silt.visible||!this.params)return;
  const [radius]=this.params;const d=this.volume.depth,clearance=this.waveClearance||0,a=direction*Math.PI/180,c=Math.cos(a),s=Math.sin(a),positions=this.silt.geometry.getAttribute('position');
  for(let i=0;i<this.siltSeeds.length;i++){const [u,v,w]=this.siltSeeds[i],phase=u*6.283+v*9.3,swirl=Math.sin(waveTime*2.4+phase)*turbulence*.44,z=Math.max(-radius*.93,Math.min(radius*.93,(v*2-1)*radius*.88+swirl)),half=Math.sqrt(Math.max(0,radius*radius-z*z))*.95,len=2*half,local=((u*len+flowClock+Math.sin(waveTime*1.3+phase)*turbulence*.32)%len+len)%len-half,vertical=Math.max(0,Math.min(1,w+Math.cos(waveTime*2.2+phase)*turbulence*.11));const y=-clearance-.1-vertical*Math.max(0,d-clearance-.15);let sx=local*c-z*s,sz=local*s+z*c;if(this.surfaceGrid&&this.wallData){const grid=y<-.7?this.deepGrid:this.surfaceGrid,segments=(this.allWallSegments||[]).filter(a=>a.base<=this.wallData[1]+y&&a.base+a.height>=this.wallData[1]+y);let p=this.siltPositions[i];if(!p||blocked(segments,...p,.015)||Math.hypot(...p)>.97*radius)p=[sx,sz];if(blocked(segments,...p,.015)){for(let k=0;k<12;k++){const a=phase+k*1.7,rr=radius*.8;p=[Math.cos(a)*rr,Math.sin(a)*rr];if(!blocked(segments,...p,.015))break}}const q=grid.advance(...p,dt,speed);if(q&&!sweeps(segments,...p,q[0]-p[0],q[1]-p[1],.015)&&!blocked(segments,...q,.015))p=q;this.siltPositions[i]=p;[sx,sz]=p;if(blocked(segments,sx,sz,.015)){positions.setXYZ(i,0,-1000,0);continue}}positions.setXYZ(i,sx,y,sz)}
  positions.needsUpdate=true;this.silt.material.opacity=(1-transparency/100)*(.38+turbulence*.48);this.silt.material.size=.028+turbulence*.030;
 }
}
