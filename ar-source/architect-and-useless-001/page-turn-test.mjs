import assert from 'node:assert/strict';
import {leafProfile} from './public/page-turn.mjs';
for(const s of [1,-1]){
 const a=leafProfile(0,s,1.02),b=leafProfile(.5,s,1.02),c=leafProfile(1,s,1.02);
 assert(a.at(-1)[0]*s>.99);assert(c.at(-1)[0]*s<-.99);assert(b.at(-1)[1]>.7);
 for(const t of [0,.25,.5,.75,1]){const p=leafProfile(t,s,1.02);for(let i=1;i<p.length;i++)assert(Math.abs(Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1])-1.02/32)<1e-10);}
}
console.log('Forward/reverse sheet geometry, lifted spine and fixed edge length passed.');
