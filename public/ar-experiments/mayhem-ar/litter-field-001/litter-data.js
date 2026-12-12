// World units are metres. Rigid packaging has fixed dimensions, never random scale.
export const TYPES=Object.freeze({can:'Cans',bottle:'Glass bottles',wrapper:'Food wrappers',nappy:'Used nappies'});
export const CATALOG=Object.freeze({
 can:{width:.066,length:.066,height:.129,label:'375 mL can'},
 bottle:{width:.058,length:.058,height:.225,label:'330 mL long-neck glass'},
 wrapper:{width:.12,length:.18,height:.025,label:'Snack packet',approximate:true},
 bar:{width:.05,length:.14,height:.02,label:'Bar wrapper',approximate:true},
 nappy:{width:.18,length:.24,height:.065,label:'Loose used nappy',approximate:true},
 folded:{width:.12,length:.17,height:.085,label:'Folded used nappy',approximate:true}
});
export const boundedCount=n=>Math.max(1,Math.min(200,Math.round(Number(n)||40)));
export function random(seed){let x=seed>>>0;return()=>{x+=0x6D2B79F5;let t=x;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
export function makeItems(count,seed,type='mixed',spread=1){
 const keys=Object.keys(TYPES),items=[];spread=Math.max(.6,Math.min(3,Number(spread)||1));
 const rotation=random(seed)()*Math.PI*2;
 for(let i=0;i<boundedCount(count);i++){
  const key=(Math.imul(i+1,2654435761)^(seed>>>0))>>>0,rng=random(key),order=[...keys];
  const block=random((seed+Math.floor(i/4)*982451653)>>>0);
  for(let j=3;j>0;j--){const k=Math.floor(block()*(j+1));[order[j],order[k]]=[order[k],order[j]];}
  const category=TYPES[type]?type:order[i%4],variant=rng(),model=category==='wrapper'?(variant<.4?'bar':'wrapper'):category==='nappy'?(variant<.45?'folded':'nappy'):category;
  const angle=i*2.3999632297+rotation+(rng()-.5)*.38,radius=Math.sqrt(i)*.245*spread;
  items.push({index:i,key,category,model,variant,x:Math.cos(angle)*radius,z:Math.sin(angle)*radius,yaw:rng()*Math.PI*2,
   // Lay most bottles/cans down. Every object is grounded after its final pose.
   lying:(category==='can'||category==='bottle')&&rng()<.84,roll:(rng()-.5)*.3,wear:rng(),tint:Math.floor(rng()*3),dimensions:{...CATALOG[model]}});
 }
 return items;
}
