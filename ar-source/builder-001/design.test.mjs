import test from 'node:test';import assert from 'node:assert';
import {design,cutList,stockPlan,PRESETS} from './design.js';
test('carport: corner posts and side middles only',()=>{
 const m=design(PRESETS.carport);assert.equal(m.posts.length,6);
 assert.equal(m.posts.filter(p=>Math.abs(p[0])<0.01).length,2);assert.equal(m.roof.sheets,8);
 assert.ok(Math.abs(m.roof.eave(3)-2.4)<1e-9&&m.roof.eave(-3)<2.4);
});
test('flat roof is flagged',()=>{assert.match(design({pitch:0.5}).warnings.join(),/below the 2 degree/);});
test('every member appears once in the cut list and stock covers it',()=>{
 for(const input of [PRESETS.carport,PRESETS.shed,{...PRESETS.shed,roof:'gable',pitch:15,length:9,endPosts:3}]){
  const m=design(input),list=cutList(m);
  assert.equal(list.filter(r=>!/sheet/.test(r.item)).reduce((s,r)=>s+r.qty,0),m.members.length);
  for(const s of stockPlan(m))assert.ok(s.lengths*m.d.stock>=s.metres-1e-6);
  for(const x of m.members)assert.ok(Number.isFinite(x.cut)&&x.cut>0);
 }
});
test('bad input falls back safely',()=>{const m=design({length:'abc',width:999,sidePosts:0});assert.equal(m.d.length,6);assert.equal(m.d.width,12);assert.equal(m.d.sidePosts,2);});

import {nswCheck,footprint} from './design.js';
test('NSW exempt limits',()=>{
 const big=design(PRESETS.carport);
 assert.match(nswCheck(big,{zone:'other',lot:800,setback:2,behind:'yes'}).verdict,/Outside/);
 assert.match(nswCheck(big,{zone:'rural',lot:800,setback:6,behind:'yes'}).verdict,/Within/);
 assert.match(nswCheck(design(PRESETS.shed),{zone:'other',setback:1,behind:'yes'}).verdict,/Within/);
 assert.match(nswCheck(big,{zone:'rural'}).verdict,/Not yet/);
});
test('footprint from three ground points',()=>{
 const f=footprint({x:-3,y:0,z:0},{x:3,y:0,z:0},{x:1,y:0,z:-5});
 assert.equal(f.width,6);assert.equal(f.length,5);
 // local +x (front) must point from the back edge toward the front edge (+z here)
 assert.ok(Math.abs(Math.cos(f.yaw))<1e-9&&Math.abs(-Math.sin(f.yaw)-1)<1e-9);
 assert.equal(footprint({x:0,y:0,z:0},{x:0.1,y:0,z:0},{x:0,y:0,z:2}),null);
});
