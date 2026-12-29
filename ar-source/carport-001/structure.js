// Buried structure for carport A and B: footing beams, core-filled block retaining wall,
// reinforcement, drainage and concreted posts. Sizes are provisional until an engineer designs them.
export function addStructure(THREE,model){
 const box=name=>new THREE.Box3().setFromObject(model.getObjectByName(name));
 const mat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.9});
 const M={footing:mat(0x8d9493),block:mat(0xb9a18a),steel:mat(0xb4532a),pipe:mat(0x2d6fb5),pier:mat(0x747d7c),post:mat(0xaeb9bd)};
 const fill=box('CarportPadFill'),x0=fill.min.x,x1=fill.max.x,base=fill.min.y,top=.01,T=.19;
 const laneBase=Math.min(box('CarportRetainingLaneNorth').min.y,box('CarportRetainingLaneSouth').min.y);
 const posts=[];model.traverse(o=>{if(o.isMesh&&o.name.startsWith('CarportColumn'))posts.push(new THREE.Box3().setFromObject(o));});
 const old=[];model.traverse(o=>{if(o.isMesh&&o.name.startsWith('CarportRetaining'))old.push(o);});for(const o of old)o.removeFromParent();
 function add(name,label,geometry,material,x,y,z){const m=new THREE.Mesh(geometry,material.clone());m.name=name;m.userData.label=label;m.position.set(x,y,z);model.add(m);return m;}
 const cube=(name,label,material,ax,bx,ay,by,az,bz)=>add(name,label,new THREE.BoxGeometry(bx-ax,by-ay,bz-az),material,(ax+bx)/2,(ay+by)/2,(az+bz)/2);
 // runs: along x or z, wall outer face flush with the pad edge
 const runs=[
  {axis:'x',from:x0,to:x1,at:T/2,base},
  {axis:'x',from:x0,to:x1,at:6-T/2,base},
  {axis:'z',from:T,to:6-T,at:x0+T/2,base},
  {axis:'z',from:T,to:6-T,at:x1-T/2,base:laneBase,gap:[T,2.76]},
 ];
 for(const r of runs){
  const span=(name,label,material,a,b,ay,by,half)=>r.axis==='x'?cube(name,label,material,a,b,ay,by,r.at-half,r.at+half):cube(name,label,material,r.at-half,r.at+half,ay,by,a,b);
  const a=r.axis==='z'?0:r.from,b=r.axis==='z'?6:r.to;
  span('CarportRetainingFooting','Concrete footing beam, 450 x 300, in ground',M.footing,a,b,r.base-.3,r.base,.225);
  for(const [dy,off] of [[-.23,-.14],[-.23,0],[-.23,.14]])span('CarportRetainingSteel','N12 footing bar',M.steel,a+.05,b-.05,r.base+dy-.006,r.base+dy+.006,.006).position[r.axis==='x'?'z':'x']+=off;
  const from=r.gap?r.gap[1]:r.from,courses=Math.max(1,Math.round((top-r.base)/.2)),h=(top-r.base)/courses;
  const pieces=r.gap?[[r.from-T,.14],[from,6]]:[[r.from,r.to]];
  for(const [s,e] of pieces){
   for(let c=0;c<courses;c++){let p=s;let len=c%2?.2:.4;while(p<e-.02){const q=Math.min(e,p+len);span('CarportRetainingBlock','200 series concrete block, core filled',M.block,p+.004,q-.004,r.base+c*h+.004,r.base+(c+1)*h-.004,T/2);p=q;len=.4;}}
   for(let p=s+.1;p<e;p+=.4)span('CarportRetainingSteel','N12 starter bar, 400 centres, footing to top course',M.steel,p-.006,p+.006,r.base-.23,top-.04,.006);
   span('CarportRetainingSteel','N12 bond beam bar, top course',M.steel,s+.03,e-.03,top-h/2-.006,top-h/2+.006,.006);
  }
 }
 // drainage behind the three tall walls
 for(const [ax,bx,az,bz] of [[x0+.3,x1-.3,.26,.34],[x0+.3,x1-.3,5.66,5.74],[x0+.26,x0+.34,.34,5.66]])cube('CarportRetainingDrain','90 mm drainage pipe behind wall, to stormwater',M.pipe,ax,bx,base+.02,base+.1,az,bz);
 // every post runs down into its own concrete pier inside the wall
 for(const p of posts){const x=(p.min.x+p.max.x)/2,z=(p.min.z+p.max.z)/2,deep=(x>x1-.5?laneBase:base)-.3;
  cube('CarportColumnStub','100 x 100 gal post, concreted in',M.post,p.min.x,p.max.x,deep+.1,p.min.y,p.min.z,p.max.z);
  add('CarportRetainingPier','Concrete post pier, 350 diameter',new THREE.CylinderGeometry(.175,.175,p.min.y-.12-deep,20),M.pier,x,(deep+p.min.y-.12)/2,z);
 }
}
// see-through pad, fill and ground so everything buried shows
export function seeInside(model,floor,on){
 const fade=(o,opacity)=>{if(!o.userData.own){o.material=o.material.clone();o.userData.own=true;}o.material.transparent=on;o.material.opacity=on?opacity:1;o.material.depthWrite=!on;o.material.needsUpdate=true;};
 model.traverse(o=>{if(!o.isMesh)return;const n=o.name;if(n.includes('Pad')||n.includes('Fill')||n==='CarportEntryApron')fade(o,.12);else if(n==='CarportRetainingBlock')fade(o,.45);else if(n==='CarportRetainingPier'||n==='CarportRetainingFooting')fade(o,.5);});
 if(floor)fade(floor,.15);
}
