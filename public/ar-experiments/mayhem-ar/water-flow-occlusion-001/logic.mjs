export const BASE='https://mayhem82.github.io/TRADESIGHT/ar-experiments/mayhem-ar/water-flow-occlusion-001/';
export const DECK_SOURCE='https://disasterreliefaus.org/wp-content/uploads/2024/03/FINAL_Macleay-Kempsey-Catchment-Resilience-Project-1.pdf#page=66';
export const BOM_SOURCE='https://www.bom.gov.au/sites/default/files/2025-12/service-level-specification-flood-forecasting-warning-services-nsw-act-v3.16.pdf';
export const GAUGES={
 bellbrook:{name:'Bellbrook Bridge',station:'059122',deck:2.8,thresholds:{Minor:6.5,Moderate:10.5,Major:13.5},description:'Toose Road · Bellbrook',coords:[-30.8197029,152.5056833]},
 toorooka:{name:'Toorooka Bridge',station:'559038',deck:3.5,thresholds:{},description:'Macleay River · Toorooka'},
 sherwood:{name:'Sherwood Bridge',station:'559067',deck:3,thresholds:{},description:'Macleay River · Sherwood'}
};
export const FEED='https://raw.githubusercontent.com/mayhem82/TRADESIGHT/flood-height-gauge-feed/gauge-feed.json';
export const bomTable=station=>'https://www.bom.gov.au/fwo/IDN60232/IDN60232.'+station+'.tbl.shtml';
export const MAX_AGE=60*60*1000;
export function nativeIntent(model='marker.glb',base=BASE){
 const u=new URL(base);if(u.protocol!=='https:'||!/^[-\w]+\.glb$/.test(model))throw Error('Invalid AR model');
 const p=new URLSearchParams({file:new URL(model,u).href,mode:'ar_only',resizable:'false',title:model==='marker.glb'?'MAYHEM dry-ground 1 m test marker':'MAYHEM illustrative flood-height scenario'});
 return 'intent://arvr.google.com/scene-viewer/1.0?'+p.toString()+'#Intent;scheme=https;package=com.google.ar.core;action=android.intent.action.VIEW;S.browser_fallback_url='+encodeURIComponent(new URL('native-unavailable.html',u).href)+';end;';
}
export function selectOfficialObservation(rows,station,now=Date.now()){
 if(!Array.isArray(rows))return null;
 const valid=rows.filter(r=>r?.station_id===station&&r.source==='BOM official table'&&r.source_url===bomTable(station)&&typeof r.datetime==='string'&&/([+-]\d\d:\d\d|Z)$/.test(r.datetime)&&typeof r.height==='number'&&Number.isFinite(r.height)&&r.height>=-10&&r.height<=50&&Number.isFinite(Date.parse(r.datetime))&&Date.parse(r.datetime)<=now&&now-Date.parse(r.datetime)<=MAX_AGE).sort((a,b)=>Date.parse(b.datetime)-Date.parse(a.datetime));
 // Conflicting same-time published values are not silently resolved.
 if(!valid.length||valid.some(r=>Date.parse(r.datetime)===Date.parse(valid[0].datetime)&&r.height!==valid[0].height))return null;
 return {station, height:valid[0].height, time:valid[0].datetime,source:valid[0].source_url,issued:valid[0].issued,origin:'BOM official table',raw_sha256:valid[0].raw_sha256};
}
export function checkedLevel(v){return typeof v==='number'&&Number.isFinite(v)&&v>=-10&&v<=50}
export function anchorFor(bridge,kind,manual){if(bridge==='anywhere')return kind==='ground'?{kind:'ground',label:'Manually placed local ground reference',gauge:null,referenceMetres:0,source:'User-selected ground point',verifiedReference:false}:null;const b=GAUGES[bridge];if(!b)return null;
 if(kind==='deck')return {kind:'deck',label:'Published hydrograph bridge-deck reference',gauge:b.deck,source:DECK_SOURCE,verifiedReference:true};
 if(kind==='post'&&checkedLevel(manual?.gauge)&&manual?.label?.trim()&&manual?.source?.trim())return {kind:'post',label:manual.label.trim(),gauge:manual.gauge,source:manual.source.trim(),verifiedReference:false};
 return null}
export function relativeHeight(level,anchor){if(!checkedLevel(level)||!anchor)return null;if(anchor.kind==='ground')return level>=-10&&level<=20?level:null;if(!checkedLevel(anchor.gauge))return null;return level-anchor.gauge}
export function makeRecord({bridge,anchor,level,mode,observation,anchorPosition,radius,photo='not captured',now=new Date().toISOString()}){
 const b=GAUGES[bridge],free=bridge==='anywhere';if((!b&&!free)||relativeHeight(level,anchor)===null||!Array.isArray(anchorPosition)||anchorPosition.length!==3||!anchorPosition.every(Number.isFinite))throw Error('Place a valid anchor first');
 if(free){if(anchor.kind!=='ground'||mode!=='Custom')throw Error('Anywhere requires a manual ground-relative scenario');return {schema:'MAYHEM-flood-height-record-1',id:crypto.randomUUID(),captureTime:now,place:'Anywhere · local ground',station:null,gaugeDatum:null,scenario:'Custom',selectedGaugeHeightMetres:null,deckGaugeReferenceMetres:null,selectedLocalHeightMetres:level,relativeHeightMetres:level,anchor:{...anchor,positionInARLocalMetres:anchorPosition,physicalPlacement:'user aligned; survey accuracy not established'},displayRadiusMetres:radius,observation:null,photo,limitations:'Illustrative local ground-relative height only. Not a gauge reading, surveyed elevation, mapped inundation or flood prediction. Not crossing advice.'}}
 if(anchor.kind==='ground')throw Error('Local ground reference cannot be used with a gauge');
 if(mode==='Current'&&(!observation||observation.station!==b.station||observation.height!==level||Date.parse(now)-Date.parse(observation.time)>MAX_AGE||Date.parse(observation.time)>Date.parse(now)))throw Error('No fresh current report');
 return {schema:'MAYHEM-flood-height-record-1',id:crypto.randomUUID(),captureTime:now,place:b.name,station:b.station,gaugeDatum:'local gauge datum, not AHD',scenario:mode,selectedGaugeHeightMetres:level,deckGaugeReferenceMetres:b.deck,relativeHeightMetres:relativeHeight(level,anchor),anchor:{...anchor,positionInARLocalMetres:anchorPosition,physicalPlacement:'user aligned; survey accuracy not established'},displayRadiusMetres:radius,observation:mode==='Current'?observation:null,photo,limitations:'Local horizontal reference plane, not mapped inundation or surveyed flood prediction. Terrain occlusion and AHD tie unverified. Not crossing advice.'}
}
