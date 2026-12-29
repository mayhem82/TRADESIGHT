import fs from 'node:fs'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import * as logic from '../public/logic.mjs';
const source=fs.readFileSync(new URL('../public/app.mjs',import.meta.url),'utf8');
const snippet=source.slice(source.indexOf('const $='),source.indexOf('let xrSupported=false;'));
const elements=new Map(), buttons=['Current','Deck','Minor','Moderate','Major','Custom'].map(mode=>({dataset:{mode},classList:{toggle(){}},setAttribute(k,v){this[k]=String(v)}}));
function el(id){if(!elements.has(id))elements.set(id,{value:'',checked:false,querySelector:()=>({}),setAttribute(k,v){this[k]=String(v)},classList:{add(){},remove(){}}});return elements.get(id)}
let now=Date.now(), latest=0.65, obsTime=now-1000, feedCase='normal';
const clock=class extends Date{static now(){return now}};
const c=vm.createContext({...logic,Date:clock,document:{getElementById:el,querySelectorAll:()=>buttons},AbortController,setTimeout,clearTimeout,fetch:async()=>{if(feedCase==='unreachable')throw Error('offline');const row={station_id:'059122',height:latest,datetime:new Date(obsTime).toISOString(),source:'BOM official table',source_url:logic.bomTable('059122')};return {ok:true,json:async()=>({schema:'mayhem-public-gauge-feed-v1',rows:feedCase==='missing'?[]:feedCase==='conflict'?[row,{...row,height:latest+.1}]:[row],errors:feedCase==='source-error'?{'059122':'HTTP Error 504'}:feedCase==='collector-conflict'?{'059122':'Latest timestamp has differing values'}:{}})}},selectOfficialObservation:(rows,station)=>logic.selectOfficialObservation(rows,station,now),xrSupported:false,updateBands(){}});
vm.runInContext(snippet+'\nglobalThis.test={refreshGauge,setMode,refreshUI,getState:()=>({mode,level,observation,radius})};',c);
const t=c.test;
await t.refreshGauge(); assert.equal(t.getState().mode,'Current');assert.equal(t.getState().level,.65);
t.setMode('Deck');assert.equal(t.getState().level,2.8);latest=.81;await t.refreshGauge();
assert.equal(t.getState().mode,'Deck');assert.equal(t.getState().level,2.8);assert.equal(t.getState().observation.height,.81);assert.equal(buttons.find(x=>x.dataset.mode==='Deck')['aria-pressed'],'true');assert.match(el('current').textContent,/0\.81 m/);
t.setMode('Current');assert.equal(t.getState().level,.81);latest=.92;await t.refreshGauge();assert.equal(t.getState().level,.92);
now+=3601000;t.refreshUI();assert.equal(t.getState().mode,'No current');assert.equal(t.getState().level,null);assert.equal(buttons[0].disabled,true);
obsTime=now;latest=.93;await t.refreshGauge();assert.equal(t.getState().mode,'Current');assert.equal(t.getState().level,.93);
t.setMode('Major');latest=1.01;await t.refreshGauge();assert.equal(t.getState().mode,'Major');assert.equal(t.getState().level,13.5);
console.log('PASS: actual source refresh logic preserves Deck and Major, updates Current, expires stale Current and restores on fresh observation.');

now=Date.parse('2026-12-28T22:41:00Z');obsTime=Date.parse('2026-12-28T21:42:00Z');latest=.64;await t.refreshGauge();t.setMode('Current');assert.equal(t.getState().level,.64);assert.match(el('current').textContent,/0\.64 m/);
now=Date.parse('2026-12-28T22:43:00Z');t.refreshUI();assert.equal(t.getState().mode,'No current');assert.equal(buttons[0].disabled,true);assert.match(el('current').textContent,/over 60 minutes old/);assert.match(el('current').textContent,/0\.64 m/);assert.match(el('ar-current').textContent,/over 60 minutes old/);
obsTime=now;await t.refreshGauge();t.setMode('Deck');feedCase='conflict';await t.refreshGauge();assert.equal(t.getState().level,2.8);assert.equal(buttons[0].disabled,true);assert.match(el('current').textContent,/conflicting values/);
feedCase='collector-conflict';await t.refreshGauge();assert.match(el('current').textContent,/conflicting values/);assert.equal(buttons[0].disabled,true);
feedCase='source-error';await t.refreshGauge();assert.match(el('current').textContent,/Bureau station request failed/);
feedCase='missing';await t.refreshGauge();assert.match(el('current').textContent,/no observation for this station/);
feedCase='unreachable';await t.refreshGauge();assert.match(el('current').textContent,/could not be reached/);assert.equal(t.getState().level,2.8);
feedCase='normal';await t.refreshGauge();assert.equal(t.getState().mode,'Deck');assert.equal(buttons[0].disabled,false);assert.equal(el('station-source').href,logic.bomTable('059122'));
console.log('PASS: actual captured observation expiry, source errors, conflict, missing feed, offline, source link, AR message and manual-mode preservation.');


// Drive actual preview and overlay handlers; the selected height is retained.
el('radius').value='200';el('radius').oninput();assert.equal(t.getState().radius,200);assert.equal(el('ar-radius').value,'200');assert.equal(el('ar-radius-value').textContent,'200 m');assert.equal(t.getState().level,2.8);
el('ar-radius').value='75';el('ar-radius').oninput();assert.equal(t.getState().radius,75);assert.equal(el('radius').value,'75');assert.equal(el('radius-value').textContent,'75 m');assert.equal(t.getState().level,2.8);
el('ar-radius').value='250';el('ar-radius').oninput();assert.equal(t.getState().radius,200);
el('ar-radius').value='0';el('ar-radius').oninput();assert.equal(t.getState().radius,3);
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');assert.match(html,/id="radius"[^>]*max="200"/);assert.match(html,/id="ar-radius"[^>]*max="200"/);assert.ok(html.indexOf('id="ar-radius"')>html.indexOf('id="overlay"'));
assert.match(source,/PerspectiveCamera\(55,1,\.01,VIEW_DISTANCE\)/);assert.match(source,/VIEW_DISTANCE=650/);
console.log('PASS: preview and live AR area controls synchronize 3–200m, preserve selected level, and extend render distance.');
