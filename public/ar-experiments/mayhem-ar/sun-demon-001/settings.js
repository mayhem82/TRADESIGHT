export const KEY='mayhem-sun-demon-settings-v1';
export const DEFAULTS={version:1,size:17,reach:1.3,speed:1,colour:'#b91b14',tint:1,reveal:1,threshold:220,fov:60,roll:0};
const limits={size:[4,40],reach:[.2,2],speed:[.1,3],tint:[0,1],reveal:[0,1],threshold:[160,250],fov:[40,90],roll:[-90,90]};
export function sanitize(value){const s={...DEFAULTS};if(!value||value.version!==1)return s;for(const[k,[a,b]]of Object.entries(limits))if(typeof value[k]==='number'&&Number.isFinite(value[k]))s[k]=Math.min(b,Math.max(a,value[k]));if(/^#[\da-f]{6}$/i.test(value.colour))s.colour=value.colour;return s;}
export function readSettings(){try{return sanitize(JSON.parse(localStorage.getItem(KEY)));}catch{return{...DEFAULTS};}}
export function saveSettings(s){try{localStorage.setItem(KEY,JSON.stringify(sanitize(s)));return true;}catch{return false;}}
