(()=>{'use strict';
const $=id=>document.getElementById(id), ui=$('pairStatus'), input=$('pairInput'), output=$('pairOutput');
let pc=null,channel=null,role='',pairId='',stream=null,job=0,busy=false,parts=null,received=0,ready=false,serial=Promise.resolve();
const tell=s=>ui.textContent=s, cap=s=>$('captureStatus').textContent=s;
let previewTimer=null,lastAck=0,previewSeq=0,ackCount=0,cameraEpoch=0;
const captureLink=s=>$('captureLink').textContent=s;
function stopPreview(){clearTimeout(previewTimer);previewTimer=null;lastAck=0;ackCount=0;}
function captureButtons(on){$('enableCamera').disabled=!on;$('cameraOff').disabled=!on;}
const publish=(type,detail)=>window.dispatchEvent(new CustomEvent('hybrid:'+type,{detail}));
const send=o=>{if(channel?.readyState!=='open')throw new Error('Phones are not linked');channel.send(JSON.stringify(o));};
const encode=o=>btoa(unescape(encodeURIComponent(JSON.stringify(o))));
const decode=s=>JSON.parse(decodeURIComponent(escape(atob(s))));
function parse(s){let raw=s.trim();if(raw.includes('#'))raw=raw.split('#').at(-1);if(raw.startsWith('hybrid='))raw=raw.slice(7);if(!raw||raw.length>30000)throw Error('Invalid pairing link');const o=decode(raw);if(o.v!==1||!['offer','answer'].includes(o.type)||typeof o.sdp!=='string'||typeof o.id!=='string'||!/^[-a-zA-Z0-9]+$/.test(o.id))throw Error('Invalid pairing link');return o;}
function link(desc){return location.href.split('#')[0]+'#hybrid='+encode({v:1,id:pairId,type:desc.type,sdp:desc.sdp});}
function disconnect(){cameraEpoch++;stopPreview();captureButtons(false);resetShort();job++;busy=false;ready=false;stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;channel?.close();pc?.close();channel=null;pc=null;parts=null;role='';pairId='';output.value='';input.value='';$('source').hidden=true;$('viewer').hidden=true;$('pairControls').hidden=false;publish('disconnect');tell('Not linked');}
function setRole(r){role=r;captureButtons(false);if(r==='capture')captureLink('NOT CONNECTED · waiting for viewer');$('source').hidden=r!=='capture';$('viewer').hidden=r!=='viewer';}
function attach(dc){channel=dc;dc.onopen=()=>{tell('Connected directly · '+(role==='viewer'?'AR viewer':'capture phone'));$('pairControls').hidden=true;if(role==='capture'){captureButtons(true);captureLink('CONNECTED · camera off');}publish('connected',role);};dc.onclose=()=>{if(channel!==dc)return;tell('Connection closed. Start a new pairing.');cap('Disconnected');resetShort();cameraEpoch++;stopPreview();captureButtons(false);captureLink('DISCONNECTED');$('pairControls').hidden=false;job++;busy=false;ready=false;stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;publish('disconnect');};dc.onerror=()=>tell('Connection error. Try the same Wi-Fi or hotspot.');dc.onmessage=e=>{if(typeof e.data!=='string'||e.data.length>15000)return;let o;try{o=JSON.parse(e.data)}catch{return;}if(role==='capture'){
 if(o.k==='ack'&&ready){lastAck=Date.now();ackCount++;captureLink('CONNECTED · viewer received '+ackCount+' frames');return;}if(o.k==='record'&&ready&&!busy)record(Number(o.seconds),false);if(o.k==='live'&&ready&&!busy)record(20,true);if(o.k==='stop')stop();if(o.k==='clear')stop();return;
 }if(role!=='viewer')return;
 if(o.k==='ready'){serial=serial.then(()=>{if(channel===dc&&dc.readyState==='open')publish('ready');});return;}if(o.k==='camera-off'){serial=serial.then(()=>{if(channel===dc&&dc.readyState==='open')publish('camera-off');});return;}if(o.k==='status'){publish('status',String(o.text).slice(0,200));return;}if(o.k==='start'){parts=null;serial=serial.then(()=>{if(channel!==dc||dc.readyState!=='open')return;received=0;publish('start',{live:!!o.live});});return;}
 if(o.k==='begin'&&Number.isInteger(o.n)&&o.n>=1&&o.n<=16&&['base','slice','preview'].includes(o.kind)){parts={kind:o.kind,n:o.n,chunks:[]};return;}
 if(o.k==='chunk'&&parts&&typeof o.data==='string'&&o.data.length<=12000){parts.chunks.push(o.data);if(parts.chunks.length===parts.n){const f=parts;parts=null;const data=f.chunks.join('');if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data)||data.length>192000)return;serial=serial.then(async()=>{const blob=await (await fetch(data)).blob();const bitmap=await createImageBitmap(blob);if(channel!==dc||dc.readyState!=='open'||bitmap.width>640||bitmap.height>640){bitmap.close();return;}if(f.kind==='slice')received++;publish('image',{kind:f.kind,bitmap,count:received});if(channel===dc&&dc.readyState==='open')send({k:'ack'});}).catch(()=>publish('status','A frame could not be decoded.'));}return;}
 if(o.k==='done')serial.then(()=>{if(channel===dc&&dc.readyState==='open')publish('done',received);});};}
function fresh(){const p=pc=new RTCPeerConnection({iceServers:[]});p.onconnectionstatechange=()=>{if(pc!==p)return;if(p.connectionState==='failed'){tell('No direct route. Use the same Wi-Fi or phone hotspot, then re-pair.');$('pairControls').hidden=false;}else if(p.connectionState==='disconnected')tell('Connection interrupted; waiting for the peer.');};p.ondatachannel=e=>{if(pc===p)attach(e.channel);};return p;}
function waitICE(p){return new Promise((resolve,reject)=>{if(p.iceGatheringState==='complete')return resolve();const done=()=>{if(p.iceGatheringState==='complete'){clearTimeout(timer);p.removeEventListener('icegatheringstatechange',done);resolve();}};const timer=setTimeout(()=>{p.removeEventListener('icegatheringstatechange',done);reject(Error('Local pairing did not gather a route. Try the same Wi-Fi or hotspot.'));},15000);p.addEventListener('icegatheringstatechange',done);});}
async function offer(){disconnect();setRole('viewer');pairId=crypto.randomUUID();tell('Creating invitation…');const p=fresh();attach(p.createDataChannel('hybrid-smear',{ordered:true}));await p.setLocalDescription(await p.createOffer());await waitICE(p);output.value=link(p.localDescription);tell('Share the invitation with the capture phone. Keep this page open. Paste its response here.');}
async function answer(o){disconnect();setRole('capture');pairId=o.id;tell('Preparing response…');const p=fresh();await p.setRemoteDescription({type:'offer',sdp:o.sdp});await p.setLocalDescription(await p.createAnswer());await waitICE(p);output.value=link(p.localDescription);tell('Share this response back to the viewer phone. Keep this page open.');}
async function apply(){const o=parse(input.value);if(o.type==='offer')await answer(o);else {if(role!=='viewer'||!pc||pairId!==o.id)throw Error('Paste the response into the original viewer page without reloading it.');await pc.setRemoteDescription({type:'answer',sdp:o.sdp});tell('Connecting…');}}

// Same native WebRTC + MQTT-over-WebSocket signaling pattern as the
// Architect's working Colour Vision and Bellbrook Darts camera apps.
// Signaling only: no camera frames, no TURN and no media relay.
const BROKERS=['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://test.mosquitto.org:8081/mqtt'];
const DIRECT_ICE={iceServers:[{urls:'stun:stun.l.google.com:19302'}],iceTransportPolicy:'all'};
const codeAlphabet='ACDEFGHJKMNPQRTUVWXY34679';
const cleanCode=s=>String(s).toUpperCase().replace(/[\s-]/g,'');
function generateCode(){let out='';const n=codeAlphabet.length,limit=256-256%n;while(out.length<6){const x=crypto.getRandomValues(new Uint8Array(1))[0];if(x<limit)out+=codeAlphabet[x%n];}return /[A-Z]/.test(out)&&/[0-9]/.test(out)?out:generateCode();}
const validCode=c=>c.length===6&&[...c].every(x=>codeAlphabet.includes(x));
const utf8=s=>new TextEncoder().encode(s);
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const un64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
async function digest(s){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',utf8(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');}
let shortEpoch=0,shortSession=null;
const diag=s=>$('pairDiagnostic').textContent=s;
function pairStage(s){tell(s);if(role==='capture')captureLink(s);if(role==='viewer')$('viewerLink').textContent=s;}
function pairingButtons(disabled){$('makeCode').disabled=disabled;$('joinCode').disabled=disabled;}
function current(s){return shortSession===s&&shortEpoch===s.epoch;}
function closeSignals(s){if(!s)return;clearTimeout(s.expiry);clearTimeout(s.serviceTimer);clearInterval(s.heartbeat);s.clients.forEach(c=>{try{c.end(true)}catch{}});s.clients=[];s.subscribed.clear();}
function resetShort(){const old=shortSession;shortEpoch++;shortSession=null;closeSignals(old);pairingButtons(false);diag('');if($('shortCodeBox'))$('shortCodeBox').hidden=true;if($('shortCode'))$('shortCode').textContent='';if($('shortCodeInput'))$('shortCodeInput').value='';}
function shortError(s,message){if(!current(s)||s.verified)return;const detail=s.diagnostic||'';const priorRole=role;resetShort();const old=pc;pc=null;old?.close();captureButtons(false);publish('disconnect');role=priorRole;pairStage(message);diag(detail);$('pairControls').hidden=false;}
function reportRoute(s,rtc){if(!rtc?.getStats)return;rtc.getStats().then(stats=>{if(!current(s)||channel?.readyState!=='open')return;let pair;for(const x of stats.values()){if(x.type==='transport'&&x.selectedCandidatePairId)pair=stats.get(x.selectedCandidatePairId);if(!pair&&x.type==='candidate-pair'&&x.nominated&&x.state==='succeeded')pair=x;}if(pair){const l=stats.get(pair.localCandidateId),r=stats.get(pair.remoteCandidateId);if(l?.candidateType==='relay'||r?.candidateType==='relay'){disconnect();tell('Connection refused: indirect relay detected.');return;}diag('Verified direct route · '+(l?.candidateType||'unknown')+' / '+(r?.candidateType||'unknown')+' · no media relay');}else diag('Encrypted direct data channel · no relay configured');}).catch(()=>{});}
async function publishSignal(s,fields){if(!current(s)||s.verified)return;try{const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},s.key,utf8(JSON.stringify({v:1,from:s.deviceId,ts:Date.now(),...fields})));if(!current(s)||s.verified)return;const payload=JSON.stringify({v:1,iv:b64(iv),data:b64(data)});for(const c of s.subscribed){if(c.connected)c.publish(s.topic,payload,{qos:1,retain:false});}}catch(e){if(current(s))diag('Signaling message could not be sent.');}}
async function readSignal(s,raw){if(!current(s)||s.verified||raw.length>100000)return;let m;try{const env=JSON.parse(raw);if(env.v!==1||typeof env.iv!=='string'||typeof env.data!=='string')return;const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(env.iv)},s.key,un64(env.data));m=JSON.parse(new TextDecoder().decode(clear));}catch{return;}if(!current(s)||s.verified||m.v!==1||typeof m.from!=='string'||m.from===s.deviceId||!Number.isFinite(m.ts)||Math.abs(Date.now()-m.ts)>180000||m.to&&m.to!==s.deviceId)return;
 if(s.role==='viewer'&&m.type==='capture-here'){
   if(s.remote&&s.remote!==m.from)return;
   if(!s.remote){s.remote=m.from;pairStage('Capture phone found · preparing direct route…');prepareOffer(s);return;}
   if(s.offer&&!s.answerReceived)publishSignal(s,{type:'offer',to:s.remote,sdp:s.offer});return;
 }
 if(s.role==='capture'&&m.type==='offer'&&m.to===s.deviceId){
   if(s.remote&&s.remote!==m.from)return;
   if(typeof m.sdp!=='string'||m.sdp.length>30000)return;
   if(s.remote){if(s.answer)publishSignal(s,{type:'answer',to:s.remote,sdp:s.answer});return;}
   s.remote=m.from;pairStage('Viewer found · preparing direct route…');prepareAnswer(s,m.sdp);return;
 }
 if(s.role==='viewer'&&m.type==='answer'&&m.to===s.deviceId&&m.from===s.remote&&!s.answerReceived&&typeof m.sdp==='string'&&m.sdp.length<=30000){
   s.answerReceived=true;pairStage('Both phones found · establishing direct link…');
   try{await pc.setRemoteDescription({type:'answer',sdp:m.sdp});}catch(e){shortError(s,'Could not accept viewer response: '+e.message);}return;
 }
}
function announce(s){if(!current(s)||s.verified)return;if(s.role==='capture'){publishSignal(s,{type:'capture-here'});if(s.answer&&s.remote)publishSignal(s,{type:'answer',to:s.remote,sdp:s.answer});}else if(s.offer&&s.remote&&!s.answerReceived)publishSignal(s,{type:'offer',to:s.remote,sdp:s.offer});}
function beginSignaling(s){
 if(!window.mqtt?.connect){shortError(s,'Pairing library unavailable. Reload both phones.');return;}
 let active=false;
 for(const url of BROKERS){
  try{const c=window.mqtt.connect(url,{connectTimeout:9000,reconnectPeriod:3000,clean:true});s.clients.push(c);
   c.on('connect',()=>{if(!current(s)||s.verified)return;c.subscribe(s.topic,{qos:1},err=>{if(err||!current(s)||s.verified)return;s.subscribed.add(c);if(!active){active=true;clearTimeout(s.serviceTimer);if(s.role==='viewer'){$('shortCodeBox').hidden=false;$('shortCode').textContent=s.code;pairStage('Code active · enter '+s.code+' on the capture phone.');}else pairStage('Connected to code service · looking for viewer '+s.code+'…');s.heartbeat=setInterval(()=>announce(s),2000);}diag('Code services available: '+s.subscribed.size+' of '+BROKERS.length);announce(s);});});
   c.on('message',(topic,data)=>{if(topic===s.topic)readSignal(s,data.toString());});
   c.on('close',()=>s.subscribed.delete(c));
   c.on('error',()=>{});
  }catch{}
 }
 s.serviceTimer=setTimeout(()=>{if(!active)shortError(s,'Could not reach the code service. Check internet access.');},13000);
}
function gather(rtc){if(rtc.iceGatheringState==='complete')return Promise.resolve();return new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);rtc.removeEventListener('icegatheringstatechange',check);resolve();};const check=()=>{if(rtc.iceGatheringState==='complete')finish();};const timer=setTimeout(finish,6500);rtc.addEventListener('icegatheringstatechange',check);});}
function shortRtc(s){
 const rtc=pc=new RTCPeerConnection(DIRECT_ICE),types={host:0,srflx:0,prflx:0,relay:0};
 const update=()=>{if(!current(s)||s.verified)return;s.diagnostic='Network: '+(rtc.iceConnectionState||'new')+' · local '+types.host+', internet-discovered '+types.srflx;diag(s.diagnostic);if(rtc.remoteDescription)pairStage('Both phones found · direct connection '+(rtc.iceConnectionState||'starting')+'…');};
 rtc.addEventListener?.('icecandidate',ev=>{const type=ev.candidate?.type||ev.candidate?.candidate?.match(/ typ (\w+)/)?.[1];if(type in types)types[type]++;update();});
 for(const event of ['icegatheringstatechange','iceconnectionstatechange','connectionstatechange'])rtc.addEventListener?.(event,update);
 rtc.addEventListener?.('connectionstatechange',()=>{if(!current(s))return;if(rtc.connectionState==='failed'){if(s.verified){channel?.close();tell('Direct connection lost. Start a new pairing.');}else shortError(s,'Both phones found, but no direct network route.');}});
 return rtc;
}
async function prepareOffer(s){try{const rtc=shortRtc(s);authenticate(s,rtc.createDataChannel('hybrid-smear',{ordered:true}),rtc);await rtc.setLocalDescription(await rtc.createOffer());await gather(rtc);if(!current(s)||s.verified)return;s.offer=rtc.localDescription.sdp;publishSignal(s,{type:'offer',to:s.remote,sdp:s.offer});pairStage('Capture phone found · sending direct invitation…');}catch(e){shortError(s,'Direct invitation failed: '+e.message);}}
async function prepareAnswer(s,offer){try{const rtc=shortRtc(s);rtc.ondatachannel=e=>{if(current(s))authenticate(s,e.channel,rtc);};await rtc.setRemoteDescription({type:'offer',sdp:offer});await rtc.setLocalDescription(await rtc.createAnswer());await gather(rtc);if(!current(s)||s.verified)return;s.answer=rtc.localDescription.sdp;publishSignal(s,{type:'answer',to:s.remote,sdp:s.answer});pairStage('Viewer found · sending direct response…');}catch(e){shortError(s,'Direct response failed: '+e.message);}}
function authenticate(s,dc,rtc){
 let opened=false,proofSent=false,proofValid=false;
 const other=s.role==='viewer'?'capture':'viewer';
 const proof=(r,from,to)=>digest('hybrid-mqtt-v15-proof:'+r+':'+from+':'+to+':'+s.code);
 const complete=()=>{if(!opened||!proofSent||!proofValid||s.verified||!current(s))return;s.verified=true;attach(dc);dc.onopen();reportRoute(s,rtc);closeSignals(s);};
 async function open(){if(opened||!current(s)||s.verified)return;opened=true;pairStage('Direct route open · confirming both phones…');try{const value=await proof(s.role,s.deviceId,s.remote);if(!current(s)||dc.readyState!=='open')return;dc.send(JSON.stringify({k:'code-proof',proof:value}));proofSent=true;complete();}catch{shortError(s,'Pairing verification failed.');}}
 dc.onopen=open;dc.onmessage=async e=>{if(!current(s)||s.verified)return;try{if(typeof e.data!=='string'||e.data.length>256)throw Error();const m=JSON.parse(e.data);if(m.k!=='code-proof'||m.proof!==await proof(other,s.remote,s.deviceId))throw Error();proofValid=true;complete();}catch{shortError(s,'Incorrect pairing confirmation.');}};
 dc.onclose=()=>shortError(s,'Direct link closed before confirmation. Create a fresh code.');dc.onerror=()=>shortError(s,'Direct connection failed. Create a fresh code.');if(dc.readyState==='open')open();
}
async function startShort(r,code){
 disconnect();setRole(r);pairingButtons(true);pairStage(r==='viewer'?'Preparing viewer code…':'Joining viewer code '+code+'…');
 const s={epoch:shortEpoch,role:r,code,deviceId:crypto.randomUUID(),clients:[],subscribed:new Set(),remote:null,verified:false,diagnostic:''};shortSession=s;
 try{s.topic='mayhem-hybrid-v15/'+(await digest('hybrid-mqtt-v15-topic:'+code)).slice(0,40)+'/signal';s.key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',utf8('hybrid-mqtt-v15-key:'+code)),'AES-GCM',false,['encrypt','decrypt']);if(!current(s))return;
 s.expiry=setTimeout(()=>shortError(s,s.remote?'Both phones found, but direct pairing timed out.':'No other phone found. Create a new code and join again.'),r==='viewer'?120000:65000);beginSignaling(s);}catch(e){shortError(s,'Could not prepare code pairing: '+e.message);}
}
const makeCode=()=>startShort('viewer',generateCode());
async function joinCode(){const code=cleanCode($('shortCodeInput').value);if(!validCode(code))throw Error('Enter the six-character viewer code. Spaces and hyphens are optional.');await startShort('capture',code);}
function action(fn){return async()=>{try{await fn()}catch(e){tell(e.message||String(e));}};}
$('makeCode').onclick=action(makeCode);$('joinCode').onclick=action(joinCode);$('copyCode').onclick=action(async()=>{await navigator.clipboard.writeText($('shortCode').textContent);tell('Code copied. Enter it on the capture phone.');});$('shortCodeInput').oninput=e=>{e.target.value=e.target.value.toUpperCase();};$('makeOffer').onclick=action(offer);$('applyLink').onclick=action(apply);$('disconnect').onclick=disconnect;$('copyLink').onclick=action(async()=>{if(!output.value)throw Error('Create a link first');await navigator.clipboard.writeText(output.value);tell('Copied. Paste it on the other phone.');});$('shareLink').onclick=action(async()=>{if(!output.value)throw Error('Create a link first');if(navigator.share)await navigator.share({text:output.value});else{await navigator.clipboard.writeText(output.value);tell('Copied. Paste it on the other phone.');}});
function sendFrame(v,c,ctx,kind){if(!v.videoWidth||!v.videoHeight)return false;const scale=Math.min(1,360/Math.max(v.videoWidth,v.videoHeight));const w=Math.max(1,Math.round(v.videoWidth*scale)),h=Math.max(1,Math.round(v.videoHeight*scale));if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;ctx.drawImage(v,0,0,c.width,c.height);let data=c.toDataURL('image/jpeg',.72);if(data.length>180000)data=c.toDataURL('image/jpeg',.45);if(!data.startsWith('data:image/jpeg;base64,')||data.length>180000)throw Error('Camera frame unavailable or too large');const chunks=data.match(/.{1,12000}/g);send({k:'begin',kind,n:chunks.length});for(const data of chunks)send({k:'chunk',data});return true;}
function startPreview(){stopPreview();const c=document.createElement('canvas'),ctx=c.getContext('2d',{alpha:false}),v=$('video');const tick=()=>{if(!ready||channel?.readyState!=='open')return;try{if(!busy&&channel.bufferedAmount<100000&&sendFrame(v,c,ctx,'preview'))previewSeq++;if(!lastAck||Date.now()-lastAck>5000)captureLink('CONNECTED · waiting for viewer frame confirmation');}catch(e){captureLink('CONNECTED · camera preview error: '+e.message);}previewTimer=setTimeout(tick,500);};tick();}
function cameraOff(){cameraEpoch++;job++;busy=false;ready=false;stopPreview();stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;cap('Camera off');captureLink(channel?.readyState==='open'?'CONNECTED · camera off':'NOT CONNECTED');if(channel?.readyState==='open')send({k:'camera-off'});}
async function enableCamera(){if(channel?.readyState!=='open')throw Error('Pair both phones first');if(busy)throw Error('Stop recording before switching cameras');cameraOff();const epoch=cameraEpoch;const acquired=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:$('captureFacing').value},width:{ideal:640},height:{ideal:480}}});if(epoch!==cameraEpoch||channel?.readyState!=='open'){acquired.getTracks().forEach(t=>t.stop());return;}stream=acquired;const v=$('video');v.srcObject=stream;await v.play();if(epoch!==cameraEpoch||channel?.readyState!=='open')return;ready=true;cap('Camera enabled. The viewing phone controls recording.');captureLink('CONNECTED · waiting for first frame confirmation');send({k:'ready'});startPreview();}
$('enableCamera').onclick=async()=>{try{$('enableCamera').disabled=true;await enableCamera()}catch(e){cameraOff();cap('Camera could not start: '+e.message);}finally{$('enableCamera').disabled=channel?.readyState!=='open';}};$('cameraOff').onclick=cameraOff;
async function record(seconds,live){if(!ready||busy||channel?.readyState!=='open')return;seconds=[4,10,20].includes(seconds)?seconds:4;const id=++job;busy=true;let sent=0;const v=$('video'),c=document.createElement('canvas'),ctx=c.getContext('2d',{alpha:false});const scale=Math.min(1,360/Math.max(v.videoWidth,v.videoHeight));c.width=Math.max(1,Math.round(v.videoWidth*scale));c.height=Math.max(1,Math.round(v.videoHeight*scale));const sleep=ms=>new Promise(r=>setTimeout(r,ms));const active=()=>job===id&&channel?.readyState==='open';const message=text=>{cap(text);send({k:'status',text});};
 async function frame(kind){if(!active())return false;if(channel.bufferedAmount>250000){if(live&&kind==='slice')return false;const waitStart=performance.now();while(active()&&channel.bufferedAmount>250000){if(performance.now()-waitStart>10000)throw Error('Direct link is too slow to send a frame');await sleep(40);}if(!active())return false;}return sendFrame(v,c,ctx,kind);}
 try{send({k:'start',live});for(let i=3;i>0;i--){if(!active())return;message('Keep out of view · '+i);await sleep(1000);}if(!active())return;if(!await frame('base'))throw Error('No background frame received from the camera');message('Move now');const interval=live?150:seconds*1000/40;const begin=performance.now();while(active()&&(live||sent<40)){if(await frame('slice')){sent++;cap((live?'Live trail':'Recording')+' · '+sent+' frames sent');}await sleep(live?interval:Math.max(10,begin+sent*interval-performance.now()));}if(active()){send({k:'done'});cap('Capture sent · '+sent+' frames');}}catch(e){cap('Capture stopped: '+e.message);if(active())send({k:'status',text:'Capture stopped: '+e.message});}finally{if(job===id)busy=false;}}
function stop(){if(busy){job++;busy=false;if(channel?.readyState==='open')send({k:'done'});cap('Stopped');}}
captureButtons(false);
window.hybridPeer={send,get role(){return role;},get connected(){return channel?.readyState==='open';},disconnect};window.addEventListener('pagehide',()=>{stopPreview();job++;stream?.getTracks().forEach(t=>t.stop());pc?.close();resetShort();});
if(location.hash.startsWith('#hybrid=')){try{const o=parse(location.href);if(o.type==='offer'){$('offlinePair').open=true;input.value=location.href;tell('Invitation received. Tap Accept invitation to link.');$('applyLink').textContent='Accept invitation';}else{$('offlinePair').open=true;input.value=location.href;tell('Return to the original viewer tab and paste this response without reloading.');}history.replaceState(null,'',location.pathname+location.search);}catch(e){tell(e.message);}}
})();
