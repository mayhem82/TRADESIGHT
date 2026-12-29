// Lists every model from the TRADESIGHT Model Library in the AR Suite, so new library entries appear here too.
(()=>{
 const grid=document.querySelector('.grid');if(!grid)return;
 const catalogue=new URL('../../../model-library.json',document.currentScript.src);
 function card(id,name,text,url,label){
  const a=document.createElement('article');a.className='card';a.id='library-'+id;
  const h=document.createElement('h2');h.textContent=name;const p=document.createElement('p');p.textContent=text;
  const l=document.createElement('a');l.href=url;l.textContent=label;a.append(h,p,l);grid.append(a);
 }
 card('depth-test','Depth Perception Test','Measure real-world AR depth values with no virtual model. Needs device depth support.',new URL('physical-occlusion-experiment.html',catalogue).href,'Open Depth Test');
 fetch(catalogue,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json();})
  .then(d=>{for(const m of d.models)card(m.id,m.name,m.description,new URL(m.viewer,catalogue).href,'Open '+m.name);})
  .catch(()=>card('library','Model Library','The model list could not be loaded here.',new URL('model-library.html',catalogue).href,'Open Model Library'));
})();
