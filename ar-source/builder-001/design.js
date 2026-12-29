// Pure geometry and cut list for the carport / shed builder. Metres throughout; no engineering is performed.
export const DEFAULTS={kind:'carport',length:6,width:6,height:2.4,roof:'skillion',pitch:5,sidePosts:3,endPosts:2,
 post:100,beam:150,spacing:1.5,sheet:762,stock:6,embed:0,slab:100,back:0,left:0,right:0,front:0,doorW:2.4,doorH:2.1};
export const PRESETS={carport:{...DEFAULTS},shed:{...DEFAULTS,kind:'shed',length:4,width:3,sidePosts:3,back:1,left:1,right:1,front:1,doorW:1.8}};
const LIMITS={length:[1,20],width:[1,12],height:[1.8,5],pitch:[0,35],sidePosts:[2,8],endPosts:[2,8],post:[65,200],beam:[75,300],
 spacing:[0.4,3],sheet:[400,1200],stock:[2,12],embed:[0,1500],slab:[0,200],back:[0,1],left:[0,1],right:[0,1],front:[0,1],doorW:[0,6],doorH:[1,4]};
export function clean(input){
 const d={...DEFAULTS,...input};d.kind=d.kind==='shed'?'shed':'carport';d.roof=d.roof==='gable'?'gable':'skillion';
 for(const [k,[lo,hi]] of Object.entries(LIMITS)){const v=Number(d[k]);d[k]=Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):DEFAULTS[k];}
 d.sidePosts=Math.round(d.sidePosts);d.endPosts=Math.round(d.endPosts);
 d.doorW=Math.min(d.doorW,d.width-0.2);d.doorH=Math.min(d.doorH,d.height);return d;
}
const even=(n,a,b)=>Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1));
// x: back (-) to front (+). z: left (-) to right (+). Height is the post height at the front eave.
export function design(input){
 const d=clean(input),L=d.length,W=d.width,P=d.post/1000,B=d.beam/1000,C=0.05,slope=Math.tan(d.pitch*Math.PI/180);
 const gable=d.roof==='gable',members=[],warnings=[];
 const eave=x=>gable?d.height:d.height-slope*(L/2-x);           // top of post
 if(!gable&&eave(-L/2)<1.5)warnings.push('The back of the roof is under 1.5 m. Raise the height or reduce the pitch.');
 const member=(group,name,size,from,to)=>members.push({group,name,size,from,to,cut:Math.hypot(to[0]-from[0],to[1]-from[1],to[2]-from[2])});
 const xs=even(d.sidePosts,-L/2+P/2,L/2-P/2),zs=even(d.endPosts,-W/2+P/2,W/2-P/2),posts=[];
 const addPost=(x,z)=>{if(!posts.some(p=>Math.abs(p[0]-x)<0.01&&Math.abs(p[1]-z)<0.01))posts.push([x,z]);};
 for(const z of [zs[0],zs[zs.length-1]])for(const x of xs)addPost(x,z);
 for(const x of [xs[0],xs[xs.length-1]])for(const z of zs)addPost(x,z);
 for(const [x,z] of posts)member('Posts','Post',`${d.post} x ${d.post}`,[x,-d.embed/1000,z],[x,eave(x),z]);
 const beamSize=`${d.beam} x ${C*1000}`,railSize=`100 x ${C*1000}`;
 // side beams sit on the posts, one piece between each pair
 for(const z of [zs[0],zs[zs.length-1]])for(let i=0;i<xs.length-1;i++){
  const a=i===0?-L/2:xs[i],b=i===xs.length-2?L/2:xs[i+1];
  member('Beams','Side beam',beamSize,[a,eave(a)+B/2,z],[b,eave(b)+B/2,z]);}
 const rise=gable?slope*W/2:0;let roofSheetLength,roofSheets,roofArea;
 const cover=d.sheet/1000;
 if(gable){
  const frames=Math.ceil(L/d.spacing-1e-9)+1,y=d.height+B;
  for(const x of even(frames,-L/2+C/2,L/2-C/2)){
   member('Rafters','Rafter',railSize,[x,y+0.05,-W/2],[x,y+rise+0.05,0]);member('Rafters','Rafter',railSize,[x,y+rise+0.05,0],[x,y+0.05,W/2]);}
  const run=W/2/Math.cos(d.pitch*Math.PI/180),rows=Math.ceil(run/0.9-1e-9)+1;
  for(const side of [-1,1])for(const z of even(rows,W/2,0.05))member('Purlins','Purlin',railSize,[-L/2,y+rise*(1-z/(W/2))+0.15,side*z],[L/2,y+rise*(1-z/(W/2))+0.15,side*z]);
  roofSheetLength=run;roofSheets=2*Math.ceil(L/cover-1e-9);roofArea=2*run*L;
 }else{
  const rows=Math.ceil(L/d.spacing-1e-9)+1;
  for(const x of even(rows,-L/2+C/2,L/2-C/2))member('Purlins','Purlin',railSize,[x,eave(x)+B+0.05,-W/2],[x,eave(x)+B+0.05,W/2]);
  roofSheetLength=L/Math.cos(d.pitch*Math.PI/180);roofSheets=Math.ceil(W/cover-1e-9);roofArea=roofSheetLength*W;
 }
 const walls=[],wallSheets=[];
 if(d.kind==='shed'){
  const specs=[['back',W,()=>eave(-L/2)],['front',W,()=>eave(L/2)],['left',L,eave],['right',L,eave]];
  for(const [side,len,h] of specs){
   if(!d[side])continue;const along=side==='left'||side==='right';
   const hA=along?eave(-L/2):h(),hB=along?eave(L/2):h(),door=side==='front'?d.doorW:0;
   walls.push({side,len,hA,hB,door,doorH:d.doorH});
   const peak=gable&&!along?rise:0;walls[walls.length-1].peak=peak;
   const height=Math.max(hA,hB)+B+peak,count=Math.ceil(len/cover-1e-9);
   wallSheets.push({side,count,length:height,note:[door?'trim for the door':'',peak?'cut top to the gable':hA!==hB?'cut top to the slope':''].filter(Boolean).join(', ')});
   for(const t of [0.15,0.6]){
    const at=(u)=>{const y=(hA+(hB-hA)*u)*t,off=-len/2+len*u;
     return along?[off,y,side==='left'?-W/2+P/2:W/2-P/2]:[side==='back'?-L/2+P/2:L/2-P/2,y,off];};
    if(door&&t*hA<d.doorH){const g=(1-door/len)/2;if(g>0.01){member('Wall rails','Wall rail',railSize,at(0),at(g));member('Wall rails','Wall rail',railSize,at(1-g),at(1));}}
    else member('Wall rails','Wall rail',railSize,at(0),at(1));
   }
  }
 }
 const minPitch=d.pitch<2?'below the 2 degree minimum of Lysaght Trimdek and the 5 degree minimum of Custom Orb':d.pitch<5?'below the 5 degree minimum of Lysaght Custom Orb (Trimdek allows 2 degrees)':'';
 if(minPitch)warnings.push(`Roof pitch is ${minPitch}. Check the sheet maker's figure.`);
 const clearSpan=gable?W:zs[zs.length-1]-zs[0];
 if(clearSpan>4||L/(d.sidePosts-1)>3.5)warnings.push('Long spans. Member sizes here are for drawing only; have spans, footings and bracing checked.');
 return {d,members,walls,wallSheets,roof:{gable,rise,sheets:roofSheets,sheetLength:roofSheetLength,area:roofArea,eave},posts,warnings,
  floorArea:L*W,slabVolume:L*W*d.slab/1000};
}
export function cutList(model){
 const rows=new Map();
 for(const m of model.members){const mm=Math.round(m.cut*1000),key=`${m.name}|${m.size}|${mm}`;
  const r=rows.get(key)||{item:m.name,size:m.size,length:mm,qty:0};r.qty++;rows.set(key,r);}
 const list=[...rows.values()];
 list.push({item:'Roof sheet',size:`${model.d.sheet} cover`,length:Math.round(model.roof.sheetLength*1000),qty:model.roof.sheets});
 for(const s of model.wallSheets)list.push({item:`Wall sheet, ${s.side}${s.note?' ('+s.note+')':''}`,size:`${model.d.sheet} cover`,length:Math.round(s.length*1000),qty:s.count});
 return list;
}
// Stock lengths per section size (first fit, longest first; 3 mm saw cut). Longer pieces are flagged as joins.
export function stockPlan(model){
 const stock=model.d.stock,bySize=new Map();
 for(const m of model.members){if(!bySize.has(m.size))bySize.set(m.size,[]);bySize.get(m.size).push(m.cut);}
 return [...bySize].map(([size,cuts])=>{const bins=[];let joins=0;
  for(let c of cuts.sort((a,b)=>b-a)){
   while(c>stock+1e-6){bins.push(0);c-=stock;joins++;}
   const i=bins.findIndex(free=>free>=c-1e-6);if(i>=0)bins[i]-=c+0.003;else bins.push(stock-c-0.003);}
  return {size,lengths:bins.length,joins,metres:cuts.length?model.members.filter(m=>m.size===size).reduce((s,m)=>s+m.cut,0):0};});
}

// Footprint drawn on the ground: two front corners, then any point along the back edge.
export function footprint(a,b,c){
 const ux=b.x-a.x,uz=b.z-a.z,width=Math.hypot(ux,uz);if(width<0.5)return null;
 let nx=-uz/width,nz=ux/width;const depth=(c.x-a.x)*nx+(c.z-a.z)*nz;if(Math.abs(depth)<0.5)return null;
 if(depth>0){nx=-nx;nz=-nz;} // n points from the back edge to the front edge
 return {width,length:Math.abs(depth),yaw:Math.atan2(-nz,nx),front:{x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2}};
}
// NSW exempt development figures: State Environmental Planning Policy (Exempt and Complying Development Codes) 2008,
// clause 2.18 (garden sheds) and clause 2.20 (carports), read 30 December 2026. Other conditions also apply.
export const NSW_SOURCE='https://legislation.nsw.gov.au/view/whole/html/inforce/current/epi-2008-0572';
export function roofTop(model){const {d,roof}=model;return (roof.gable?d.height+roof.rise:roof.eave(d.length/2))+d.beam/1000+0.11;}
export function nswCheck(model,site={}){
 const d=model.d,shed=d.kind==='shed',rural=site.zone==='rural',lot=Number(site.lot)||0,setback=site.setback===''||site.setback==null?null:Number(site.setback);
 const rows=[],add=(ok,text)=>rows.push({ok,text});
 const area=model.floorArea;
 const limit=shed?(rural?50:20):rural?(lot>300?50:lot?20:null):(lot>300?25:lot?20:null);
 if(limit==null)add(area<=20?true:area>(rural?50:25)?false:null,`Floor area ${area.toFixed(1)} m². Limit is 20 m² on lots of 300 m² or less, ${rural?50:25} m² on larger lots. Enter lot size.`);
 else add(area<=limit+1e-9,`Floor area ${area.toFixed(1)} m². Limit ${limit} m².`);
 const top=roofTop(model);
 add(top<=3+1e-9,`Top of roof about ${top.toFixed(2)} m. Limit 3 m above existing ground, so any pad or fill counts too.`);
 const need=rural?5:0.9;
 add(setback==null||Number.isNaN(setback)?null:setback>=need,`Nearest boundary: at least ${need} m${shed?'':', and the roof at least 0.5 m'}.`);
 if(!shed)add(site.behind==='yes'?true:site.behind==='no'?false:null,'At least 1 m behind the road frontage building line.');
 else if(!rural)add(site.behind==='yes'?true:site.behind==='no'?false:null,'Behind the road frontage building line.');
 const conditions=shed?['No more than 2 such structures per lot; not a shipping container; not habitable.',
   'At least 1 m from any registered easement; roof water disposed of without nuisance.',
   'Heritage conservation area: rear yard only. Residential zones: low-reflective, factory-coloured metal.',
   'Bush fire prone land and under 5 m from a dwelling: non-combustible.',
   'A garage for a car is not a garden shed; different rules apply.']
  :['One carport per lot with a dwelling.','Roof water into the existing stormwater system; no new driveway or gutter crossing without road authority consent.',
   'Fixing to a house fascia needs an engineer\'s specification; if attached to a single-storey house, no higher than its gutter.',
   'Heritage conservation area: rear yard only. Low-reflective, factory-coloured metal.','Bush fire prone land and under 5 m from a dwelling: non-combustible.'];
 const verdict=rows.some(r=>r.ok===false)?'Outside the exempt limits: expect to need a complying development certificate or a development application.'
  :rows.some(r=>r.ok===null)?'Not yet checked: fill in the site details.':'Within the limits checked here. The other conditions still apply.';
 return {rows,conditions,verdict,clause:shed?'2.18':'2.20'};
}
