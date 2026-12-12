import {CULTIVARS} from './cultivars.js';
import {clamp} from './growth.js';
export const VARIETIES=Object.keys(CULTIVARS);
export const MIN_PLANTS=1,MAX_PLANTS=100;
export const boundedCount=n=>Math.round(clamp(Number.isFinite(Number(n))?Number(n):25,MIN_PLANTS,MAX_PLANTS));
export function randomGenerator(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^(a>>>15),1|a);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296;};}
export function makeIndividual(seed,index,variety='mixed',spacing=.8){
 const key=(Math.imul((seed>>>0)^0x9e3779b9,index+1)+Math.imul(index,0x85ebca6b))>>>0,r=randomGenerator(key);
 const id=VARIETIES.includes(variety)?variety:VARIETIES[(index+(seed>>>0)%3)%3],base=CULTIVARS[id];
 // Index occupies a distinct substep, so even a single-variety field never
 // repeats its height factor. All other traits use this individual's PRNG.
 const heightFactor=.78+Math.floor(r()*3000)/10000+index/1000000,widthFactor=.76+r()*.48;
 const profile={...base,height:base.height*heightFactor,width:base.width*widthFactor,leafLength:base.leafLength*(.82+r()*.36),leafWidth:base.leafWidth*(.84+r()*.32),colaLength:base.colaLength*(.82+r()*.36),flowerStart:clamp(base.flowerStart+(r()-.5)*.055,.25,.55),branches:[]};
 const remap=new Map([[0,0]]);
 base.branches.forEach((b,i)=>{
  if(!remap.has(b.parent)||(i>5&&r()<.16))return;
  const attach=clamp(b.attach+(r()-.5)*.045,.08,.83),birth=clamp(b.birth+(r()-.5)*.03,0,.65);
  const next={...b,parent:remap.get(b.parent),attach,end:clamp(b.end+(r()-.5)*.05,attach+.08,.98),reach:b.reach*(.82+r()*.36),angle:b.angle+(r()-.5)*.5,birth,finish:clamp(b.finish+(r()-.5)*.055,birth+.10,.85)};
  remap.set(i+1,profile.branches.length+1);profile.branches.push(next);
 });
 const start=index===0?0:Math.floor(r()*.11*10000)/10000+index/1000000,duration=.55+Math.floor(r()*(.94-start-.55)*10000)/10000+index/1000000,ease=.86+r()*.30;
 const angle=index*2.3999632297,rad=spacing*Math.sqrt(index/Math.PI),jitter=index===0?0:spacing*.035;
 const x=Math.cos(angle)*rad+(r()-.5)*jitter,z=Math.sin(angle)*rad+(r()-.5)*jitter;
 const yaw=r()*Math.PI*2,leanX=(r()-.5)*.075,leanZ=(r()-.5)*.075,phase=(r()-.5)*.15,tint=[.91+r()*.14,.94+r()*.10,.88+r()*.18];
 const noise=n=>randomGenerator((key+Math.imul(n+1,0x45d9f3b))>>>0)();
 return{index,key,id,profile,heightFactor,start,duration,ease,x,z,yaw,leanX,leanZ,phase,tint,noise};
}
export function makeField({seed=20261213,count=25,variety='mixed',spacing=.8}={}){return Array.from({length:boundedCount(count)},(_,i)=>makeIndividual(seed,i,variety,spacing));}
export function individualProgress(individual,progress){const t=clamp((clamp(progress)-individual.start)/individual.duration);return clamp(Math.pow(t+.035*Math.sin(t*Math.PI*2),individual.ease));}
export function fieldBounds(individuals){let radius=.65,height=.5;for(const p of individuals){radius=Math.max(radius,Math.hypot(p.x,p.z)+p.profile.width*.6+p.profile.leafLength);height=Math.max(height,p.profile.height);}return{radius,height};}
