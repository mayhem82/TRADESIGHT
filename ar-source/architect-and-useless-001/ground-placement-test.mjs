import assert from 'node:assert/strict';
import {GroundPlacement} from './public/ground-placement.mjs';
import {leafProfile} from './public/page-turn.mjs';
const matrix=(x=0,y=0,z=0,normal=1)=>{const tilt=Math.sqrt(Math.max(0,1-normal*normal));return [normal,-tilt,0,0,tilt,normal,0,0,0,0,1,0,x,y,z,1];};
const pose=(m,emulatedPosition=false)=>({transform:{matrix:m},emulatedPosition});
const g=new GroundPlacement(),s={visibilityState:'visible'},ref={},source={cancelled:false,cancel(){this.cancelled=true;}};
g.begin(s,ref,source);
let viewer=pose(matrix(0,1.5,0)),hits=[],anchorPose=null,resolveAnchor,deleted=0;
const frame={session:s,getViewerPose:()=>viewer,getHitTestResults:()=>hits.map(m=>({getPose:()=>pose(m)})),getPose:()=>anchorPose};
g.update(frame,0);assert.equal(g.candidate,null);assert.equal(g.place(0),false);
hits=[matrix(1,2,3,0),matrix(4,0,-2,.55)];g.update(frame,5);assert.equal(g.candidate,null);
hits=[matrix(1,2,3,0),matrix(4,0,-2,.8)];g.update(frame,10);assert.deepEqual(g.candidate.point,[4,0,-2]);assert(Math.abs(g.candidate.normal[1]-.8)<1e-8);
hits=[];g.update(frame,100);assert.deepEqual(g.candidate.point,[4,0,-2]);g.update(frame,411);assert.equal(g.candidate,null);assert(!g.place(411));
hits=[matrix(4,0,-2,.99)];g.update(frame,420);assert(g.place(425));const yaw=g.facing;
viewer=pose(matrix(-3,1.6,5));hits=[matrix(100,9,100)];g.update(frame,410);assert.deepEqual(g.position,[4,0,-2]);assert.equal(g.facing,yaw);assert(g.visible);
viewer=pose(matrix(10,1.6,5),true);g.update(frame,420);assert(!g.visible);assert(g.placed);assert.equal(g.candidate,null);
viewer=pose(matrix(11,1.6,5));g.update(frame,430);assert(g.visible);assert.deepEqual(g.position,[4,0,-2]);
s.visibilityState='visible-blurred';g.update(frame,440);assert(!g.visible);s.visibilityState='visible';
g.clear();assert(!g.placed);assert(!g.visible);hits=[matrix(3,0,-3)];g.update(frame,450);assert(g.place(450));
globalThis.XRRigidTransform=class{constructor(position){this.position=position;}};
frame.createAnchor=(transform,reference)=>{assert.deepEqual(transform.position,{x:3,y:0,z:-3});assert.equal(reference,ref);return new Promise(resolve=>resolveAnchor=resolve);};
g.update(frame,460);resolveAnchor({anchorSpace:{},delete(){deleted++;}});await Promise.resolve();await Promise.resolve();
assert(g.anchor);anchorPose=pose(matrix(3.03,.02,-3.01));g.update(frame,470);assert.deepEqual(g.position,[3.03,.02,-3.01]);assert.equal(g.status,'anchored');
anchorPose=null;g.update(frame,480);assert(!g.visible);assert.equal(g.status,'anchor-lost');
anchorPose=pose(matrix(3.03,.02,-3.01));g.update(frame,490);assert(g.visible);
g.clear();assert.equal(deleted,1);g.update(frame,500);assert(g.place(500));g.update(frame,510);g.clear();resolveAnchor({anchorSpace:{},delete(){deleted++;}});await Promise.resolve();await Promise.resolve();assert.equal(deleted,2);assert.equal(g.anchor,null);assert(!g.placed);
g.end();assert(source.cancelled);assert.equal(g.session,null);
// Every turning segment stays on or above the flat paper surface.
for(const sign of [-1,1])for(const stiffness of [.38,1])for(let i=0;i<=100;i++){
 const profile=leafProfile(i/100,sign,1.02,32,stiffness);
 assert(profile.every(p=>p[1]>=.078-1e-10));
}
console.log('Ground-only hits, immutable manual point under viewer motion, native anchor update/loss, tracking pause/recovery, stale anchor deletion, reference reset and above-ground turns passed.');
