import assert from 'node:assert/strict';
import {Crowd} from '../../public/ar-experiments/mayhem-ar/gremlin-field-001/crowd.js';
const c=new Crowd({count:100,seed:73});
const frames=(steps,cb=()=>{})=>{for(let i=0;i<steps;i++){c.update(1/60);if(i%7===0)assert.ok(c.clearance()>=c.gap-1e-6,'no body overlaps');cb(i);}};
const world=a=>[a.x+c.travelX,a.z+c.travelZ];
frames(40);assert.equal(c.travelX,0);
c.setSteering(1,0);frames(30);
const positions=c.agents.map(world);let measured=0;
frames(100,i=>{
 if(i!==55)return;
 c.agents.forEach((a,j)=>{const [x,z]=world(a);assert.ok(x>positions[j][0],'each gremlin advances with full-stick direction');if(Math.abs(z-positions[j][1])>.08)measured++;});
});
assert.ok(measured>=20,'many individual routes weave sideways');
assert.ok(c.agents.some(a=>a.stride>.6),'running animation follows real movement');
c.setSteering(0,-1);const originalZ=c.travelZ;frames(100);
assert.ok(c.travelZ<originalZ-.75,'turn sends the swarm in the new direction');
c.setSteering();frames(120);const [x,z]=[c.travelX,c.travelZ],roaming=c.agents.map(world);
frames(100);assert.ok(Math.hypot(c.travelX-x,c.travelZ-z)<.0001,'release stops directed travel');
assert.ok(c.agents.some((a,j)=>Math.hypot(world(a)[0]-roaming[j][0],world(a)[1]-roaming[j][1])>.15),'release preserves independent roaming');
c.resetPositions();assert.equal(c.travelX,0);assert.equal(c.travelZ,0);
for(const count of [1,10,30,100]){
 c.configure({count,size:1.4,spread:1.2});c.setSteering(-1,1);assert.ok(Math.hypot(c.steerX,c.steerZ)<=1.00000001);frames(40);
}
console.log('Passed: diagonal input, full-swarm direction, varied tracks, turn, release, reset and body clearance.');
