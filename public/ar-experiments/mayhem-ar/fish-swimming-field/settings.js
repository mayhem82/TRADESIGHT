export const SETTINGS_KEY='mayhem-fish-swimming-field-settings-v1';
export const DEFAULTS=Object.freeze({version:1,species:'mixed',heightSpread:.9,shape:'circle',riverWidth:3,riverLength:20,turntableAngle:0,amount:10,fieldSeed:20261216,spacing:1,creatureSize:1,roamSpeed:1,creatureTransparency:0,exposureEV:0,travelExponent:1,startHeight:0,groundMethod:'detected',groundDistance:1.5,cutoffEnabled:false,showRuler:false,showBoundary:false,underwater:false,waterlineOffset:0,swimDepth:.3});
import {MIN_FIELD_SPREAD,MAX_FIELD_SPREAD,MAX_COUNT} from './crowd.js?v=fish-15';
export const MIN_SCHOOL_HEIGHT=-.5,MAX_SCHOOL_HEIGHT=50;
export function heightAtSlider(n){
 const p=Math.max(0,Math.min(1000,n));
 return p<=500?-.5+p*.01:4.5+(p-500)*.091;
}
export function sliderForHeight(n){
 return Math.round(Math.max(0,Math.min(1000,n<=4.5?(n+.5)*100:500+(n-4.5)/.091)));
}
const limits={heightSpread:[0,2.5],riverWidth:[.5,80],riverLength:[1,400],turntableAngle:[-180,180],amount:[1,MAX_COUNT],fieldSeed:[1,4294967295],spacing:[MIN_FIELD_SPREAD,MAX_FIELD_SPREAD],creatureSize:[.1,5],roamSpeed:[.25,4],creatureTransparency:[0,100],exposureEV:[-2,3],travelExponent:[-3,5],startHeight:[MIN_SCHOOL_HEIGHT,MAX_SCHOOL_HEIGHT],groundDistance:[.2,5],waterlineOffset:[-10,5],swimDepth:[0,8]};
export function sanitizeSettings(value){const result={...DEFAULTS};if(!value||typeof value!=='object'||value.version!==1)return result;for(const[key,[min,max]]of Object.entries(limits)){const n=value[key];if(typeof n==='number'&&Number.isFinite(n))result[key]=Math.min(max,Math.max(min,n));}if(['circle','river'].includes(value.shape))result.shape=value.shape;if(['mixed','perch','bass'].includes(value.species))result.species=value.species;if(['detected','manual'].includes(value.groundMethod))result.groundMethod=value.groundMethod;for(const k of ['cutoffEnabled','showRuler','showBoundary','underwater'])if(typeof value[k]==='boolean')result[k]=value[k];result.amount=Math.round(result.amount);result.fieldSeed=Math.round(result.fieldSeed);return result;}
export function readSettings(){try{return sanitizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY)||'null'));}catch{return{...DEFAULTS};}}
export function writeSettings(value){try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(sanitizeSettings(value)));return true;}catch{return false;}}
