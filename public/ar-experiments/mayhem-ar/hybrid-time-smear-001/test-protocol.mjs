import assert from 'node:assert/strict';import {webcrypto} from 'node:crypto';import {EventEmitter} from 'node:events';import fs from 'node:fs';import vm from 'node:vm';
const code=fs.readFileSync(new URL('./peer.js',import.meta.url),'utf8');let registry=new Map(),num=0;
function ctx(short=false){const elements=new Map(),events=[];const doc={getElementById(id){if(!elements.has(id))elements.set(id,{value:'',textContent:'',hidden:false,videoWidth:640,videoHeight:480,play:async()=>{}});return elements.get(id)},createElement(){return {getContext:()=>({drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,YWJj'}}};
class DC{constructor(){this.readyState='connecting';this.bufferedAmount=0;}send(data){assert.equal(this.readyState,'open');this.other.onmessage({data});}close(){this.readyState='closed'}}
class PC{constructor(c){assert.deepEqual(c.iceServers.length,0);this.iceGatheringState='complete';}createDataChannel(){this.a=new DC();return this.a;}async createOffer(){this.id=String(++num);registry.set(this.id,this);return {type:'offer',sdp:this.id}}async setLocalDescription(d){this.localDescription=d;}async createAnswer(){return {type:'answer',sdp:this.id}}async setRemoteDescription(d){if(d.type==='offer'){this.id=d.sdp;this.a=new DC();this.ondatachannel({channel:this.a});registry.get(d.sdp).other=this;}else{let o=this.other;assert(o);this.a.other=o.a;o.a.other=this.a;this.a.readyState='open';o.a.readyState='open';this.a.onopen();o.a.onopen()}}close(){}}
let event={window:null,document:doc,RTCPeerConnection:PC,Peer:FakePeer,TextEncoder,crypto:short?webcrypto:{randomUUID:()=> 'pair-'+num},location:{href:'https://example.test/index.html',hash:''},history:{replaceState(){}},navigator:{mediaDevices:{getUserMedia:async o=>{assert.equal(o.audio,false);return {getTracks:()=>[{stop(){}}]}}}},btoa,atob,encodeURIComponent,decodeURIComponent,escape,unescape,setTimeout:(f,ms)=>setTimeout(f,ms>=15000?15000:ms===500?500:Math.min(ms,1)),clearTimeout,performance,fetch,createImageBitmap:async()=>({width:360,height:270,close(){}}),CustomEvent:class{constructor(type,opt){this.type=type;this.detail=opt.detail;}},dispatchEvent:e=>events.push(e),addEventListener(){}};event.window=event;vm.createContext(event);vm.runInContext(code,event);return {event,doc,events,get:id=>doc.getElementById(id)};}

let peers=new Map(),pcount=0;
class FakeConn extends EventEmitter{
 constructor(){super();this.open=false;this.dataChannel={bufferedAmount:0};this.bufferSize=0;this.label='hybrid-smear-v14';}
 send(s){assert(this.open);setTimeout(()=>this.other.open&&this.other.emit('data',s),0)}
 close(){if(!this.open)return;this.open=false;this.emit('close');if(this.other?.open){this.other.open=false;this.other.emit('close');}}
}
class FakePeer extends EventEmitter{
 constructor(id,opts){super();assert.equal(opts.config.iceServers.length,1);assert(opts.config.iceServers[0].urls.every(url=>url.startsWith('stun:')));this.id=id||'random-'+ ++pcount;this.connections=[];peers.set(this.id,this);setTimeout(()=>this.emit('open',this.id),0);}
 connect(id,o){const remote=peers.get(id);const a=new FakeConn(),b=new FakeConn();a.other=b;b.other=a;a.label=b.label=o.label;assert.equal(o.serialization,'raw');assert(o.reliable);this.connections.push(a);
 if(!remote){setTimeout(()=>this.emit('error',{type:'peer-unavailable'}),0);return a;}remote.connections.push(b);setTimeout(()=>{remote.emit('connection',b);a.open=b.open=true;a.emit('open');b.emit('open');},0);return a;}
 disconnect(){peers.delete(this.id);}
 destroy(){this.disconnect();this.connections.forEach(c=>c.close());}
}

const v=ctx(),c=ctx();await v.get('makeOffer').onclick();assert(v.get('pairOutput').value.includes('#hybrid='));c.get('pairInput').value=v.get('pairOutput').value;await c.get('applyLink').onclick();v.get('pairInput').value=c.get('pairOutput').value;await v.get('applyLink').onclick();assert(v.event.hybridPeer.connected&&c.event.hybridPeer.connected);await c.get('enableCamera').onclick();for(let i=0;i<100&&!v.events.some(e=>e.type==='hybrid:ready');i++)await new Promise(r=>setTimeout(r,2));assert(v.events.some(e=>e.type==='hybrid:ready'));for(let i=0;i<100&&!v.events.some(e=>e.type==='hybrid:image'&&e.detail.kind==='preview');i++)await new Promise(r=>setTimeout(r,2));assert(v.events.some(e=>e.type==='hybrid:image'&&e.detail.kind==='preview'));assert(c.get('captureLink').textContent.includes('viewer received'));v.event.hybridPeer.send({k:'record',seconds:4});for(let i=0;i<1000&&!v.events.some(e=>e.type==='hybrid:done');i++)await new Promise(r=>setTimeout(r,2));assert.equal(v.events.filter(e=>e.type==='hybrid:image'&&e.detail.kind==='slice').length,40);assert.equal(v.events.filter(e=>e.type==='hybrid:image'&&e.detail.kind==='base').length,1);assert.equal(v.events.find(e=>e.type==='hybrid:done').detail,40);v.event.hybridPeer.send({k:'live'});await new Promise(r=>setTimeout(r,25));v.event.hybridPeer.send({k:'stop'});await new Promise(r=>setTimeout(r,10));assert.equal(v.events.filter(e=>e.type==='hybrid:done').length,2);c.event.hybridPeer.disconnect();v.event.hybridPeer.disconnect();console.log('Mock protocol: pairing, explicit capture permission, background + 40 ordered frames, live/stop passed. Real ICE and AR not tested.');

const viewer=ctx(true),capture=ctx(true),wait=async(fn)=>{for(let i=0;i<500&&!fn();i++)await new Promise(r=>setTimeout(r,2));assert(fn());};
await viewer.get('makeCode').onclick();
await wait(()=>viewer.get('shortCode').textContent.length===6);
const room=viewer.get('shortCode').textContent;assert(/^[ACDEFGHJKMNPQRTUVWXY34679]{6}$/.test(room));assert(/[0-9]/.test(room)&&/[A-Z]/.test(room));
capture.get('shortCodeInput').value=room.toLowerCase().slice(0,3)+' '+room.toLowerCase().slice(3);
await capture.get('joinCode').onclick();
await wait(()=>viewer.event.hybridPeer.connected&&capture.event.hybridPeer.connected);
assert.equal(viewer.event.hybridPeer.role,'viewer');assert.equal(capture.event.hybridPeer.role,'capture');
assert.equal(peers.size,0,'signaling sessions closed after handshakes');
await capture.get('enableCamera').onclick();
await wait(()=>viewer.events.some(e=>e.type==='hybrid:ready'));await wait(()=>viewer.events.some(e=>e.type==='hybrid:image'&&e.detail.kind==='preview'));await wait(()=>capture.get('captureLink').textContent.includes('viewer received'));assert.equal(viewer.events.filter(e=>e.type==='hybrid:image'&&e.detail.kind==='slice').length,0);
viewer.event.hybridPeer.send({k:'record',seconds:4});await wait(()=>viewer.events.some(e=>e.type==='hybrid:done'));
assert.equal(viewer.events.filter(e=>e.type==='hybrid:image'&&e.detail.kind==='slice').length,40);
capture.get('cameraOff').onclick();await wait(()=>viewer.events.some(e=>e.type==='hybrid:camera-off'));capture.event.hybridPeer.disconnect();
assert(!viewer.event.hybridPeer.connected&&!capture.event.hybridPeer.connected);
console.log('Short code mock: readable format, lower-case/space acceptance, direct-only transport, proof handshake, broker release, 40 frames, disconnect passed.');

const missing=ctx(true);missing.get('shortCodeInput').value='A3C4D6';await missing.get('joinCode').onclick();await wait(()=>missing.get('pairStatus').textContent.includes('Viewer code not found'));assert(!missing.event.hybridPeer.connected);assert(!missing.get('joinCode').disabled);assert(missing.get('enableCamera').disabled);missing.event.hybridPeer.disconnect();console.log('Unreachable viewer: explicit error, retry enabled, camera still disabled.');
