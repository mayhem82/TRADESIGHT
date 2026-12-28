import fs from 'node:fs'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import * as logic from '../public/logic.mjs';
const source=fs.readFileSync(new URL('../public/app.mjs',import.meta.url),'utf8');
const snippet=source.slice(source.indexOf('const $='),source.indexOf('let xrSupported=false;'));
const elements=new Map(), buttons=['Current','Deck','Minor','Moderate','Major','Custom'].map(mode=>({dataset:{mode},classList:{toggle(){}},setAttribute(k,v){this[k]=String(v)}}));
function el(id){if(!elements.has(id))elements.set(id,{value:'',checked:false,querySelector:()=>({}),setAttribute(k,v){this[k]=String(v)},classList:{add(){},remove(){}}});return elements.get(id)}
let now=Date.now(), latest=0.65, obsTime=now-1000;
const clock=class extends Date{static now(){return now}};
const c=vm.createContext({...logic,Date:clock,document:{getElementById:el,querySelectorAll:()=>buttons},AbortController,setTimeout,clearTimeout,fetch:async()=>({ok:true,json:async()=>({schema:'mayhem-public-gauge-feed-v1',rows:[{station_id:'059122',height:latest,datetime:new Date(obsTime).toISOString(),source:'BOM official table',source_url:logic.bomTable('059122')}]})}),selectOfficialObservation:(rows,station)=>logic.selectOfficialObservation(rows,station,now),xrSupported:false,updateBands(){}});
vm.runInContext(snippet+'\nglobalThis.test={refreshGauge,setMode,refreshUI,getState:()=>({mode,level,observation})};',c);
const t=c.test;
await t.refreshGauge(); assert.equal(t.getState().mode,'Current');assert.equal(t.getState().level,.65);
t.setMode('Deck');assert.equal(t.getState().level,2.8);latest=.81;await t.refreshGauge();
assert.equal(t.getState().mode,'Deck');assert.equal(t.getState().level,2.8);assert.equal(t.getState().observation.height,.81);assert.equal(buttons.find(x=>x.dataset.mode==='Deck')['aria-pressed'],'true');assert.match(el('current').textContent,/0\.81 m/);
t.setMode('Current');assert.equal(t.getState().level,.81);latest=.92;await t.refreshGauge();assert.equal(t.getState().level,.92);
now+=3601000;t.refreshUI();assert.equal(t.getState().mode,'No current');assert.equal(t.getState().level,null);assert.equal(buttons[0].disabled,true);
obsTime=now;latest=.93;await t.refreshGauge();assert.equal(t.getState().mode,'Current');assert.equal(t.getState().level,.93);
t.setMode('Major');latest=1.01;await t.refreshGauge();assert.equal(t.getState().mode,'Major');assert.equal(t.getState().level,13.5);
console.log('PASS: actual source refresh logic preserves Deck and Major, updates Current, expires stale Current and restores on fresh observation.');
