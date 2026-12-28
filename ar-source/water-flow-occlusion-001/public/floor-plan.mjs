import {makeWall,MAX_WALLS,wallSegments,aperturesOf} from './flow-walls.mjs?v=room-capture-3';
const NS='http://www.w3.org/2000/svg',clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),el=(id)=>document.getElementById(id);
const point=(p,rot,dx,dz)=>{const a=rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return[p[0]*c-p[2]*s+dx,p[1],p[0]*s+p[2]*c+dz]};
export function transformWalls(walls,alignment){return walls.map(w=>({...w,a:point(w.a,alignment.rotation,alignment.x,alignment.z),b:point(w.b,alignment.rotation,alignment.x,alignment.z)}))}
export class FloorPlan{
 constructor(onChange){this.onChange=onChange;this.walls=[];this.history=[];this.first=null;this.selected=-1;this.mode='draw';this.radius=12;this.guides=true;this.align={rotation:0,x:0,z:0};this.svg=el('floor-plan');this.restore();this.init();this.render()}
 restore(){try{const d=JSON.parse(localStorage.getItem('mayhem-water-occlusion-plan-v1')||'null');if(d){this.walls=d.walls.slice(0,MAX_WALLS).map(w=>makeWall(w.a,w.b,w));this.align={rotation:clamp(+d.align.rotation||0,0,360),x:clamp(+d.align.x||0,-20,20),z:clamp(+d.align.z||0,-20,20)};this.guides=d.guides!==false}}catch{}}
 save(){try{localStorage.setItem('mayhem-water-occlusion-plan-v1',JSON.stringify({walls:this.walls,align:this.align,guides:this.guides}))}catch{}}
 notify(){this.save();this.render();this.onChange()}
 snapshot(){this.history.push(JSON.stringify({walls:this.walls,align:this.align}));if(this.history.length>40)this.history.shift()}
 make(a,b,settings){if(this.walls.length>=MAX_WALLS){this.status('Room item limit reached (40).');return false}try{const w=makeWall(a,b,settings);this.snapshot();this.walls.push(w);this.selected=this.walls.length-1;this.select(this.selected);this.notify();return true}catch(e){this.status(e.message);return false}}
 addOpening(index,opening){let w=this.walls[index];if(!w||w.kind==='furniture'){this.status('Aim at a captured wall.');return false}if((w.openings||[]).length>=12){this.status('Opening limit reached for this wall.');return false}try{this.snapshot();this.walls[index]=makeWall(w.a,w.b,{...w,openings:[...(w.openings||[]),opening]});this.selected=index;this.select(index);this.notify();return true}catch(e){this.status(e.message);return false}}
 addFurniture(f,height){return this.make(f.a,f.b,{...f,height,kind:'furniture',gap:0,openings:[]})}
 resetRoom(){this.snapshot();this.walls=[];this.align={rotation:0,x:0,z:0};this.selected=-1;this.first=null;this.guides=true;this.notify()}
 settings(prefix=''){return{height:Number(el(prefix+'wall-height').value),thickness:Number(el(prefix+'wall-thickness').value),gap:Number(el(prefix+'door-width').value),doorHeight:Number(el(prefix+'door-height').value),doorAt:Number(el(prefix+'door-position').value)/100}}
 select(index){this.selected=index;if(index>=0){const w=this.walls[index];for(const pre of ['','ar-']){el(pre+'wall-height').value=w.height;el(pre+'wall-thickness').value=w.thickness;el(pre+'door-width').value=w.gap;el(pre+'door-height').value=w.doorHeight;el(pre+'door-position').value=Math.round(w.doorAt*100);el(pre+'wall-thickness').max=w.kind==='furniture'?15:2}}this.render()}
 status(msg){el('plan-status').textContent=msg;el('ar-plan-status').textContent=msg}
 setRadius(r){if(this.manualZoom||r===this.radius)return;this.radius=r;this.render()}
 init(){
  el('plan-zoom').oninput=()=>{this.manualZoom=true;this.radius=Number(el('plan-zoom').value);this.render()};el('plan-draw').onclick=()=>{this.mode='draw';this.first=null;this.status('Tap the start, then each corner.');this.render()};
  el('plan-select').onclick=()=>{this.mode='select';this.first=null;this.status('Tap a wall to select and edit it.');this.render()};
  el('plan-finish').onclick=()=>{this.first=null;this.mode='select';this.status('Wall chain complete.');this.render()};
  el('plan-example').onclick=()=>{this.snapshot();this.walls=[makeWall([-3,0,-2],[3,0,-2],{gap:1,doorAt:.5}),makeWall([3,0,-2],[3,0,3],{}),makeWall([-3,0,-2],[-3,0,3],{})];this.first=null;this.selected=-1;this.notify();this.status('Illustrative three-wall layout with doorway. Align before using in AR.')};
  for(const pre of ['','ar-']){
   el(pre+'plan-undo').onclick=()=>{if(!this.history.length)return;const d=JSON.parse(this.history.pop());this.walls=d.walls;this.align=d.align;this.selected=-1;this.first=null;this.notify()};
   el(pre+'plan-remove').onclick=()=>{if(this.selected<0)return;this.snapshot();this.walls.splice(this.selected,1);this.selected=-1;this.first=null;this.notify()};
   el(pre+'plan-clear').onclick=()=>{if(!this.walls.length)return;this.snapshot();this.walls=[];this.selected=-1;this.first=null;this.notify()};
   el(pre+'plan-apply').onclick=()=>{if(this.selected<0){this.status('Select a wall first, or draw a new one.');return}const w=this.walls[this.selected];this.snapshot();this.walls[this.selected]=makeWall(w.a,w.b,{...w,...this.settings(pre),thickness:w.kind==='furniture'?Number(el(pre+'wall-thickness').value):this.settings(pre).thickness});this.notify()};
   el(pre+'plan-wall').onchange=()=>this.select(Number(el(pre+'plan-wall').value));
   el(pre+'plan-guides').onchange=()=>{this.guides=el(pre+'plan-guides').checked;this.notify()};
   for(const a of ['rotation','x','z'])el(pre+'align-'+a).oninput=()=>{this.align[a]=Number(el(pre+'align-'+a).value);this.notify()};
  }
  this.svg.addEventListener('pointerup',e=>{const bounds=this.svg.getBoundingClientRect(),r=this.radius,x=Math.round(((e.clientX-bounds.left)/bounds.width*2*r-r)*4)/4,z=Math.round(((e.clientY-bounds.top)/bounds.height*2*r-r)*4)/4,p=[x,0,z];
   if(this.mode==='select'){let best=-1,dist=Infinity;this.walls.forEach((w,i)=>{const dx=w.b[0]-w.a[0],dz=w.b[2]-w.a[2],t=clamp(((x-w.a[0])*dx+(z-w.a[2])*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(x-w.a[0]-t*dx,z-w.a[2]-t*dz);if(d<dist){dist=d;best=i}});this.select(dist<Math.max(.35,r/15)?best:-1);return}
   if(!this.first){this.first=p;this.status('Now tap next corner.');this.render();return}const a=this.first;if(this.make(a,p,this.settings())){this.first=p;this.status('Tap another corner or Finish chain.');this.render()}
  })
 }
 sceneWalls(){return transformWalls(this.walls,this.align)}
 render(){const r=this.radius;el('plan-zoom').value=r;el('plan-zoom-value').textContent=r+' m';this.svg.setAttribute('viewBox',[-r,-r,2*r,2*r].join(' '));this.svg.replaceChildren();
  const make=(tag,attrs)=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);this.svg.append(n);return n};
  const step=r<=8?1:r<=20?2:5;
  for(let x=-Math.floor(r/step)*step;x<=r;x+=step){make('line',{x1:x,y1:-r,x2:x,y2:r,stroke:'#41656c','stroke-width':.022*r/12});make('line',{x1:-r,y1:x,x2:r,y2:x,stroke:'#41656c','stroke-width':.022*r/12})}
  make('circle',{cx:0,cy:0,r:r*.98,fill:'none',stroke:'#72a0a6','stroke-width':.05});make('circle',{cx:0,cy:0,r:.12,fill:'#baf4d5'});
  this.walls.forEach((w,i)=>{const col=i===this.selected?'#ffcf68':'#d9eee6',segments=wallSegments(w).filter(s=>s.base<=Math.min(w.a[1],w.b[1])+.03);
   for(const s of segments){const dx=Math.cos(s.yaw)*s.width/2,dz=-Math.sin(s.yaw)*s.width/2;make('line',{x1:s.x-dx,y1:s.z-dz,x2:s.x+dx,y2:s.z+dz,stroke:col,'stroke-width':Math.max(.13,w.thickness),'stroke-linecap':'square'})}
   for(const o of aperturesOf(w)){const len=Math.hypot(w.b[0]-w.a[0],w.b[2]-w.a[2]),dx=w.b[0]-w.a[0],dz=w.b[2]-w.a[2];make('line',{x1:w.a[0]+dx*o.start/len,y1:w.a[2]+dz*o.start/len,x2:w.a[0]+dx*o.end/len,y2:w.a[2]+dz*o.end/len,stroke:o.type==='window'?'#c5a9ff':'#70e9ff','stroke-width':.09,'stroke-dasharray':'.16 .12'})}
   const txt=make('text',{x:(w.a[0]+w.b[0])/2,y:(w.a[2]+w.b[2])/2-.14,fill:'#fff','font-size':Math.max(.36,r*.067),'text-anchor':'middle'});txt.textContent=(w.kind==='furniture'?'Furniture ':'Wall ')+(i+1)+': '+Math.hypot(w.b[0]-w.a[0],w.b[2]-w.a[2]).toFixed(2)+'m';});
  if(this.first)make('circle',{cx:this.first[0],cy:this.first[2],r:.15,fill:'#ffcf68'});
  el('plan-draw').classList.toggle('selected',this.mode==='draw');el('plan-select').classList.toggle('selected',this.mode==='select');
  for(const pre of ['','ar-']){const select=el(pre+'plan-wall');select.replaceChildren(new Option('No wall selected','-1'));this.walls.forEach((w,i)=>select.add(new Option((w.kind==='furniture'?'Furniture ':'Wall ')+(i+1)+(aperturesOf(w).length?' · '+aperturesOf(w).length+' openings':''),String(i))));select.value=String(this.selected);el(pre+'plan-guides').checked=this.guides;for(const a of ['rotation','x','z']){el(pre+'align-'+a).value=this.align[a];el(pre+'align-'+a+'-value').textContent=this.align[a]+(a==='rotation'?'°':' m')}el(pre+'plan-count').textContent=this.walls.filter(w=>w.kind!=='furniture').length+' walls · '+this.walls.filter(w=>w.kind==='furniture').length+' furniture';}
 }
}
