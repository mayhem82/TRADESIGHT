(()=>{'use strict';
const $=id=>document.getElementById(id), ui=$('pairStatus'), input=$('pairInput'), output=$('pairOutput');
let pc=null,channel=null,role='',pairId='',stream=null,job=0,busy=false,parts=null,received=0,ready=false,serial=Promise.resolve();
const tell=s=>ui.textContent=s, cap=s=>$('captureStatus').textContent=s;
const publish=(type,detail)=>window.dispatchEvent(new CustomEvent('hybrid:'+type,{detail}));
const send=o=>{if(channel?.readyState!=='open')throw new Error('Phones are not linked');channel.send(JSON.stringify(o));};
const encode=o=>btoa(unescape(encodeURIComponent(JSON.stringify(o))));
const decode=s=>JSON.parse(decodeURIComponent(escape(atob(s))));
function parse(s){let raw=s.trim();if(raw.includes('#'))raw=raw.split('#').at(-1);if(raw.startsWith('hybrid='))raw=raw.slice(7);if(!raw||raw.length>30000)throw Error('Invalid pairing link');const o=decode(raw);if(o.v!==1||!['offer','answer'].includes(o.type)||typeof o.sdp!=='string'||typeof o.id!=='string'||!/^[-a-zA-Z0-9]+$/.test(o.id))throw Error('Invalid pairing link');return o;}
function link(desc){return location.href.split('#')[0]+'#hybrid='+encode({v:1,id:pairId,type:desc.type,sdp:desc.sdp});}
function disconnect(){resetShort();job++;busy=false;ready=false;stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;channel?.close();pc?.close();channel=null;pc=null;parts=null;role='';pairId='';output.value='';input.value='';$('source').hidden=true;$('viewer').hidden=true;$('pairControls').hidden=false;publish('disconnect');tell('Not linked');}
function setRole(r){role=r;$('source').hidden=r!=='capture';$('viewer').hidden=r!=='viewer';}
function attach(dc){channel=dc;dc.onopen=()=>{tell('Connected directly · '+(role==='viewer'?'AR viewer':'capture phone'));$('pairControls').hidden=true;publish('connected',role);};dc.onclose=()=>{if(channel!==dc)return;tell('Connection closed. Start a new pairing.');cap('Disconnected');$('pairControls').hidden=false;job++;busy=false;ready=false;stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;publish('disconnect');};dc.onerror=()=>tell('Connection error. Try the same Wi-Fi or hotspot.');dc.onmessage=e=>{if(typeof e.data!=='string'||e.data.length>15000)return;let o;try{o=JSON.parse(e.data)}catch{return;}if(role==='capture'){
 if(o.k==='record'&&ready&&!busy)record(Number(o.seconds),false);if(o.k==='live'&&ready&&!busy)record(20,true);if(o.k==='stop')stop();if(o.k==='clear')stop();return;
 }if(role!=='viewer')return;
 if(o.k==='ready'){publish('ready');return;}if(o.k==='status'){publish('status',String(o.text).slice(0,200));return;}if(o.k==='start'){parts=null;serial=serial.then(()=>{received=0;publish('start',{live:!!o.live});});return;}
 if(o.k==='begin'&&Number.isInteger(o.n)&&o.n>=1&&o.n<=16&&['base','slice'].includes(o.kind)){parts={kind:o.kind,n:o.n,chunks:[]};return;}
 if(o.k==='chunk'&&parts&&typeof o.data==='string'&&o.data.length<=12000){parts.chunks.push(o.data);if(parts.chunks.length===parts.n){const f=parts;parts=null;const data=f.chunks.join('');if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data)||data.length>192000)return;serial=serial.then(async()=>{const blob=await (await fetch(data)).blob();const bitmap=await createImageBitmap(blob);if(bitmap.width>640||bitmap.height>640){bitmap.close();return;}if(f.kind==='slice')received++;publish('image',{kind:f.kind,bitmap,count:received});}).catch(()=>publish('status','A frame could not be decoded.'));}return;}
 if(o.k==='done')serial.then(()=>publish('done',received));};}
function fresh(){const p=pc=new RTCPeerConnection({iceServers:[]});p.onconnectionstatechange=()=>{if(pc!==p)return;if(p.connectionState==='failed'){tell('No direct route. Use the same Wi-Fi or phone hotspot, then re-pair.');$('pairControls').hidden=false;}else if(p.connectionState==='disconnected')tell('Connection interrupted; waiting for the peer.');};p.ondatachannel=e=>{if(pc===p)attach(e.channel);};return p;}
function waitICE(p){return new Promise((resolve,reject)=>{if(p.iceGatheringState==='complete')return resolve();const done=()=>{if(p.iceGatheringState==='complete'){clearTimeout(timer);p.removeEventListener('icegatheringstatechange',done);resolve();}};const timer=setTimeout(()=>{p.removeEventListener('icegatheringstatechange',done);reject(Error('Local pairing did not gather a route. Try the same Wi-Fi or hotspot.'));},15000);p.addEventListener('icegatheringstatechange',done);});}
async function offer(){disconnect();setRole('viewer');pairId=crypto.randomUUID();tell('Creating invitation…');const p=fresh();attach(p.createDataChannel('hybrid-smear',{ordered:true}));await p.setLocalDescription(await p.createOffer());await waitICE(p);output.value=link(p.localDescription);tell('Share the invitation with the capture phone. Keep this page open. Paste its response here.');}
async function answer(o){disconnect();setRole('capture');pairId=o.id;tell('Preparing response…');const p=fresh();await p.setRemoteDescription({type:'offer',sdp:o.sdp});await p.setLocalDescription(await p.createAnswer());await waitICE(p);output.value=link(p.localDescription);tell('Share this response back to the viewer phone. Keep this page open.');}
async function apply(){const o=parse(input.value);if(o.type==='offer')await answer(o);else {if(role!=='viewer'||!pc||pairId!==o.id)throw Error('Paste the response into the original viewer page without reloading it.');await pc.setRemoteDescription({type:'answer',sdp:o.sdp});tell('Connecting…');}}

// Short codes use PeerServer only for signaling. No STUN/TURN or media relay.
const codeAlphabet='ACDEFGHJKMNPQRTUVWXY34679';
const cleanCode=s=>String(s).toUpperCase().replace(/[\s-]/g,'');
function generateCode(){let out='';const n=codeAlphabet.length,limit=256-256%n;while(out.length<10){const x=crypto.getRandomValues(new Uint8Array(1))[0];if(x<limit)out+=codeAlphabet[x%n];}return /[A-Z]/.test(out)&&/[0-9]/.test(out)?out:generateCode();}
const validCode=c=>c.length===10&&[...c].every(x=>codeAlphabet.includes(x));
async function digest(s){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');}
let shortPeer=null,shortPending=null,shortExpiry=null,shortEpoch=0;
function resetShort(){shortEpoch++;clearTimeout(shortExpiry);shortExpiry=null;const b=shortPeer;shortPeer=null;shortPending=null;b?.destroy();if($('shortCodeBox'))$('shortCodeBox').hidden=true;if($('shortCode'))$('shortCode').textContent='';if($('shortCodeInput'))$('shortCodeInput').value='';}
function shortError(message,epoch){if(epoch!==shortEpoch)return;resetShort();tell(message);$('pairControls').hidden=false;}
function broker(id){if(typeof window.Peer!=='function')throw Error('Code pairing unavailable; try offline link pairing.');return new window.Peer(id,{host:'0.peerjs.com',port:443,secure:true,path:'/',config:{iceServers:[],sdpSemantics:'unified-plan'},debug:0});}
function proveConnection(conn,code,self,epoch){
 if(shortPending||epoch!==shortEpoch){conn.close();return;}
 shortPending=conn;let verified=false,opened=false,proofSent=false,proofValid=false,ad=null;
 const other=self==='viewer'?'capture':'viewer';
 const timer=setTimeout(()=>fail('Code pairing timed out. Keep both phones on the same network.'),20000);
 function fail(message){clearTimeout(timer);if(epoch!==shortEpoch)return;shortPending=null;conn.close();if(self==='capture'){shortError(message,epoch);}else if(shortPeer){tell(message+' Waiting for the correct capture phone.');}}
 function openedProof(){if(!opened||!proofSent||!proofValid||verified||epoch!==shortEpoch)return;verified=true;clearTimeout(timer);clearTimeout(shortExpiry);shortExpiry=null;
   ad={get readyState(){return conn.open?'open':'closed';},get bufferedAmount(){return (conn.dataChannel?.bufferedAmount||0)+((conn.bufferSize||0)*12000);},send:s=>conn.send(s),close:()=>conn.close()};
   attach(ad);ad.onopen();shortPeer?.disconnect();
 }
 conn.on('open',async()=>{opened=true;try{const proof=await digest('hybrid-smear-v11-proof:'+self+':'+code);if(epoch!==shortEpoch||!conn.open)return;conn.send(JSON.stringify({k:'code-proof',proof}));proofSent=true;openedProof();}catch(e){fail('Could not verify code.');}});
 conn.on('data',async data=>{if(epoch!==shortEpoch)return;if(verified){ad?.onmessage({data});return;}try{if(typeof data!=='string'||data.length>256)throw Error();const m=JSON.parse(data);const expected=await digest('hybrid-smear-v11-proof:'+other+':'+code);if(m.k!=='code-proof'||m.proof!==expected)throw Error();proofValid=true;openedProof();}catch{fail('Incorrect or unexpected pairing request.');}});
 conn.on('close',()=>{clearTimeout(timer);if(epoch!==shortEpoch)return;if(verified){ad?.onclose();shortPending=null;}else if(shortPending===conn){shortPending=null;if(self==='capture')shortError('Code connection closed. Try again.',epoch);else tell('Waiting for capture phone.');}});
 conn.on('error',()=>{if(verified){ad?.onerror();}else fail('Could not connect directly. Check the code and Wi-Fi.');});
}
async function makeCode(){
 disconnect();setRole('viewer');const epoch=shortEpoch,code=generateCode(),id='hybrid-v11-'+(await digest('hybrid-smear-v11-id:'+code)).slice(0,40);
 if(epoch!==shortEpoch)return;tell('Creating short code…');let b;
 try{b=shortPeer=broker(id);}catch(e){shortError(e.message,epoch);return;}
 shortExpiry=setTimeout(()=>shortError('Code expired. Create a new viewer code.',epoch),300000);
 b.on('open',()=>{if(epoch!==shortEpoch)return;$('shortCodeBox').hidden=false;$('shortCode').textContent=code.slice(0,5)+'-'+code.slice(5);tell('Enter this code on the capture phone. Waiting for connection…');});
 b.on('connection',conn=>{if(epoch!==shortEpoch||conn.label!=='hybrid-smear-v11'){conn.close();return;}proveConnection(conn,code,'viewer',epoch);});
 b.on('error',e=>{if(epoch!==shortEpoch)return;if(channel?.readyState==='open')return;shortError(e.type==='unavailable-id'?'Code already in use. Create a new code.':'Code service unavailable. Try again or use offline links.',epoch);});
}
async function joinCode(){
 const code=cleanCode($('shortCodeInput').value);if(!validCode(code))throw Error('Enter the ten-character viewer code. Spaces and hyphens are optional.');
 disconnect();setRole('capture');const epoch=shortEpoch,id='hybrid-v11-'+(await digest('hybrid-smear-v11-id:'+code)).slice(0,40);if(epoch!==shortEpoch)return;tell('Joining viewer code…');
 let b;try{b=shortPeer=broker(undefined);}catch(e){shortError(e.message,epoch);return;}
 shortExpiry=setTimeout(()=>shortError('Could not find the viewer. Check the code and internet connection.',epoch),30000);
 b.on('open',()=>{if(epoch!==shortEpoch)return;const conn=b.connect(id,{label:'hybrid-smear-v11',serialization:'raw',reliable:true});proveConnection(conn,code,'capture',epoch);});
 b.on('error',e=>{if(epoch!==shortEpoch||channel?.readyState==='open')return;shortError(e.type==='peer-unavailable'?'Viewer code not found. Check the code and keep the viewer open.':'Code service unavailable. Try again or use offline links.',epoch);});
}
function action(fn){return async()=>{try{await fn()}catch(e){tell(e.message||String(e));}};}
$('makeCode').onclick=action(makeCode);$('joinCode').onclick=action(joinCode);$('copyCode').onclick=action(async()=>{await navigator.clipboard.writeText($('shortCode').textContent);tell('Code copied. Enter it on the capture phone.');});$('shortCodeInput').oninput=e=>{e.target.value=e.target.value.toUpperCase();};$('makeOffer').onclick=action(offer);$('applyLink').onclick=action(apply);$('disconnect').onclick=disconnect;$('copyLink').onclick=action(async()=>{if(!output.value)throw Error('Create a link first');await navigator.clipboard.writeText(output.value);tell('Copied. Paste it on the other phone.');});$('shareLink').onclick=action(async()=>{if(!output.value)throw Error('Create a link first');if(navigator.share)await navigator.share({text:output.value});else{await navigator.clipboard.writeText(output.value);tell('Copied. Paste it on the other phone.');}});
async function enableCamera(){if(channel?.readyState!=='open')throw Error('Pair both phones first');if(busy)throw Error('Stop recording before switching cameras');stream?.getTracks().forEach(t=>t.stop());stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:$('captureFacing').value},width:{ideal:640},height:{ideal:480}}});const v=$('video');v.srcObject=stream;await v.play();ready=true;cap('Ready. Keep the phone still; the viewer can now start a capture.');send({k:'ready'});}
$('enableCamera').onclick=async()=>{try{await enableCamera()}catch(e){ready=false;cap(e.message);}};
async function record(seconds,live){if(!ready||busy||channel?.readyState!=='open')return;seconds=[4,10,20].includes(seconds)?seconds:4;const id=++job;busy=true;let sent=0;const v=$('video'),c=document.createElement('canvas'),ctx=c.getContext('2d',{alpha:false});const scale=Math.min(1,360/Math.max(v.videoWidth,v.videoHeight));c.width=Math.max(1,Math.round(v.videoWidth*scale));c.height=Math.max(1,Math.round(v.videoHeight*scale));const sleep=ms=>new Promise(r=>setTimeout(r,ms));const active=()=>job===id&&channel?.readyState==='open';const message=text=>{cap(text);send({k:'status',text});};
 async function frame(kind){if(!active())return false;if(channel.bufferedAmount>250000){if(live)return false;while(active()&&channel.bufferedAmount>250000)await sleep(40);if(!active())return false;}ctx.drawImage(v,0,0,c.width,c.height);let data=c.toDataURL('image/jpeg',.72);if(data.length>180000)data=c.toDataURL('image/jpeg',.45);if(data.length>180000)throw Error('Camera frame too large');const chunks=data.match(/.{1,12000}/g);send({k:'begin',kind,n:chunks.length});for(const data of chunks)send({k:'chunk',data});return true;}
 try{send({k:'start',live});for(let i=3;i>0;i--){if(!active())return;message('Keep out of view · '+i);await sleep(1000);}if(!active())return;await frame('base');message('Move now');const interval=live?150:seconds*1000/40;const begin=performance.now();while(active()&&(live||sent<40)){if(await frame('slice')){sent++;cap((live?'Live trail':'Recording')+' · '+sent+' frames sent');}await sleep(live?interval:Math.max(10,begin+sent*interval-performance.now()));}if(active()){send({k:'done'});cap('Capture sent · '+sent+' frames');}}catch(e){cap('Capture stopped: '+e.message);if(active())send({k:'status',text:'Capture stopped: '+e.message});}finally{if(job===id)busy=false;}}
function stop(){if(busy){job++;busy=false;if(channel?.readyState==='open')send({k:'done'});cap('Stopped');}}
$('localRecord').onclick=()=>record(+$('captureLength').value,false);$('localLive').onclick=()=>record(20,true);$('localStop').onclick=stop;
window.hybridPeer={send,get role(){return role;},get connected(){return channel?.readyState==='open';},disconnect};window.addEventListener('pagehide',()=>{job++;stream?.getTracks().forEach(t=>t.stop());pc?.close();resetShort();});
if(location.hash.startsWith('#hybrid=')){try{const o=parse(location.href);if(o.type==='offer'){$('offlinePair').open=true;input.value=location.href;tell('Invitation received. Tap Accept invitation to link.');$('applyLink').textContent='Accept invitation';}else{$('offlinePair').open=true;input.value=location.href;tell('Return to the original viewer tab and paste this response without reloading.');}history.replaceState(null,'',location.pathname+location.search);}catch(e){tell(e.message);}}
})();
