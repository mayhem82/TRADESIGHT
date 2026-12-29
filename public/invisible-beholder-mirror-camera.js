(()=>{
const el=id=>document.getElementById(id),status=t=>{el('status').textContent=t;};
let stream=null,peer=null,call=null,cameras=[],index=0,wake=null;
el('code').value=location.hash.slice(1).toUpperCase();
async function open(deviceId){
 const video={width:{ideal:1280},height:{ideal:720},...(deviceId?{deviceId:{exact:deviceId}}:{facingMode:{ideal:'environment'}})};
 const next=await navigator.mediaDevices.getUserMedia({video,audio:false});
 const track=next.getVideoTracks()[0],zoom=track.getCapabilities?.().zoom;
 if(zoom)await track.applyConstraints({advanced:[{zoom:zoom.min}]}).catch(()=>{});
 return next;
}
function use(next){
 const old=stream;stream=next;el('preview').srcObject=next;
 const sender=call?.peerConnection?.getSenders().find(s=>s.track?.kind==='video');sender?.replaceTrack(next.getVideoTracks()[0]);
 old?.getTracks().forEach(t=>t.stop());
}
async function keepAwake(){try{wake=await navigator.wakeLock?.request('screen');}catch{}}
document.addEventListener('visibilitychange',()=>{if(stream&&document.visibilityState==='visible')keepAwake();});
function stop(message){call?.close();peer?.destroy();stream?.getTracks().forEach(t=>t.stop());stream=peer=call=null;el('preview').srcObject=null;wake?.release().catch(()=>{});el('start').disabled=false;el('lens').disabled=el('stop').disabled=true;status(message);}
el('stop').onclick=()=>stop('Stopped.');
el('start').onclick=async()=>{
 const code=el('code').value.trim().toUpperCase();if(code.length!==8){status('Enter the 8 character code.');return;}
 if(!window.Peer){status('Linking library did not load. Reload the page.');return;}
 el('start').disabled=true;status('Opening camera…');
 try{use(await open());}catch(e){stop('Camera failed: '+e.message);return;}
 cameras=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
 index=Math.max(0,cameras.findIndex(d=>d.deviceId===stream.getVideoTracks()[0].getSettings().deviceId));
 el('lens').disabled=cameras.length<2;el('stop').disabled=false;keepAwake();status('Connecting…');
 peer=new Peer();
 peer.on('open',()=>{call=peer.call('beholder-'+code,stream);
  call.peerConnection.addEventListener('connectionstatechange',()=>{const s=call?.peerConnection.connectionState;if(s==='connected')status('Live. Sending to the viewing phone.');else if(s==='failed')status('Connection failed. Put both phones on the same Wi-Fi and try again.');else if(s==='disconnected')status('Connection lost.');});});
 peer.on('error',e=>stop(e.type==='peer-unavailable'?'Code not found. Check the viewing phone.':'Link error: '+e.type));
};
el('lens').onclick=async()=>{el('lens').disabled=true;index=(index+1)%cameras.length;
 try{stream.getTracks().forEach(t=>t.stop());use(await open(cameras[index].deviceId));status('Lens '+(index+1)+' of '+cameras.length+(cameras[index].label?': '+cameras[index].label:''));}catch(e){status('That lens did not open: '+e.message);}
 el('lens').disabled=false;};
})();