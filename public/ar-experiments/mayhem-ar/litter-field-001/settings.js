export const SETTINGS_KEY='mayhem-litter-field-settings-v1';
export const DEFAULTS=Object.freeze({version:1,litterType:'mixed',amount:40,fieldSeed:20261214,spacing:1,plantTransparency:0,exposureEV:0,travelExponent:1,startHeight:0,groundMethod:'detected',groundDistance:1.5,cutoffEnabled:false,showRuler:false});
const limits={amount:[1,200],fieldSeed:[1,4294967295],spacing:[.6,3],plantTransparency:[0,100],exposureEV:[-2,3],travelExponent:[-3,5],startHeight:[-.5,1],groundDistance:[.2,5]};
export function sanitizeSettings(value){
 const result={...DEFAULTS};if(!value||typeof value!=='object'||value.version!==1)return result;
 for(const[key,[min,max]]of Object.entries(limits)){const n=value[key];if(typeof n==='number'&&Number.isFinite(n))result[key]=Math.min(max,Math.max(min,n));}
 if(['mixed','can','bottle','wrapper','nappy'].includes(value.litterType))result.litterType=value.litterType;
 if(['detected','manual'].includes(value.groundMethod))result.groundMethod=value.groundMethod;
 for(const k of ['cutoffEnabled','showRuler'])if(typeof value[k]==='boolean')result[k]=value[k];
 result.amount=Math.round(result.amount);result.fieldSeed=Math.round(result.fieldSeed);return result;
}
export function readSettings(){try{return sanitizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY)||'null'));}catch{return{...DEFAULTS};}}
export function writeSettings(value){try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(sanitizeSettings(value)));return true;}catch{return false;}}
