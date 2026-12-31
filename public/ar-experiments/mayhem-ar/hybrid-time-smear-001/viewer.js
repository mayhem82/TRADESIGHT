
(()=>{
const $=id=>document.getElementById(id),start=$('start'),status=$('status'),overlay=$('overlay'),hint=$('hint');

const SHAPES=['away','sideways','rising','ring','spiral','wave','zigzag','expanding spiral','fan'],COLOURS=['time','natural','rainbow','ghost'],SPACES=[['tight',.018],['medium',.035],['wide',.07]],LENGTHS=[4,10,20],PLAYS=['off','grow','flipbook','strobe','slice scan'];
let shape=0,colour=0,spacing=1,length=0,play=0,live=false;
const COUNT=40,NEAR=.45,WIDTH=360,LEVELS=[['low',.3],['medium',.18],['high',.1]];
let gl,session,space,copy,show,ribbonProgram,ribbonBuffer,quad,slices=[],background=null,backgroundPixels=null,state='idle',whole=false,level=1;
let hitSource=null,hitPoint=null,anchor=null,lastView=null,remoteBase=null,remoteFrames=[],dirty=true,peerReady=false,peerLive=false,receiveCount=0;
const preview=$('receivedPreview');const gpu=new Map();let gpuBase=null;const uploadCanvas=document.createElement('canvas'),uploadCtx=uploadCanvas.getContext('2d');
let linked=false,lastFrame=0,previewCount=0,arSupported=false,remoteCamera=false;
const linkStatus=s=>{$('viewerLink').textContent=s;$('arLink').textContent=s;};
function buttons(){const ok=linked&&peerReady&&lastFrame>0&&Date.now()-lastFrame<6000;start.disabled=!arSupported||!ok;for(const id of ['testRecord','testLive','record','live'])$(id).disabled=!ok;for(const id of ['testStop','stopRemote'])$(id).disabled=!linked;}
function clearPreview(){lastFrame=0;previewCount=0;preview.hidden=true;$('arPreview').hidden=true;$('previewPlaceholder').hidden=false;buttons();}
function showPreview(bitmap){lastFrame=Date.now();previewCount++;for(const c of [preview,$('arPreview')]){c.width=bitmap.width;c.height=bitmap.height;c.getContext('2d').drawImage(bitmap,0,0);c.hidden=false;}$('previewPlaceholder').hidden=true;linkStatus('CONNECTED · CAMERA RECEIVING · '+previewCount+' frames');buttons();}
setInterval(()=>{if(linked&&remoteCamera&&lastFrame&&Date.now()-lastFrame>=6000){peerReady=false;linkStatus('CONNECTED · NO NEW CAMERA FRAMES');buttons();}else if(linked&&remoteCamera&&!lastFrame)linkStatus('CONNECTED · WAITING FOR FIRST CAMERA FRAME');},1000);
const remoteStatus=t=>{$('receiveStatus').textContent=t;say(t);};
function dropFrames(){remoteBase?.close();remoteBase=null;remoteFrames.forEach(x=>x.bitmap.close());remoteFrames=[];receiveCount=0;dirty=true;}
function resetTextures(){if(!gl)return;for(const f of gpu.values())gl.deleteTexture(f.texture);gpu.clear();slices=[];if(background)gl.deleteTexture(background);background=null;backgroundPixels=null;gpuBase=null;}
function texture(image){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);uploadCanvas.width=image.width;uploadCanvas.height=image.height;uploadCtx.drawImage(image,0,0);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,uploadCanvas);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);return t;}
function pixels(image){const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0);return x.getImageData(0,0,c.width,c.height).data;}
function center(image,base){if(!base||base.length!==image.width*image.height*4)return null;const a=pixels(image),w=image.width,h=image.height;let x=0,y=0,n=0;for(let i=0;i<h;i+=3)for(let j=0;j<w;j+=3){let k=(i*w+j)*4;if(Math.hypot(a[k]-base[k],a[k+1]-base[k+1],a[k+2]-base[k+2])>LEVELS[level][1]*255){x+=j;y+=i;n++;}}return n>8?[2*x/n/w-1,1-2*y/n/h]:null;}
function updateTextures(){if(!dirty||!anchor)return;dirty=false;if(!remoteBase){resetTextures();return;}gl.activeTexture(gl.TEXTURE0);if(gpuBase!==remoteBase){resetTextures();background=texture(remoteBase);backgroundPixels=pixels(remoteBase);gpuBase=remoteBase;}const keep=new Set(remoteFrames.map(f=>f.bitmap));for(const [b,f] of gpu){if(!keep.has(b)){gl.deleteTexture(f.texture);gpu.delete(b);}}slices=remoteFrames.map(f=>{const b=f.bitmap;let g=gpu.get(b);if(!g){g={texture:texture(b),center:center(b,backgroundPixels),lens:[1.4,1.4*b.width/b.height,0,0]};gpu.set(b,g);}return{...g,pose:anchorMatrix(),pinned:f.pinned};});}
function anchorMatrix(){const m=new Float32Array(anchor.matrix);m[13]+=Number($('heightRange').value)/100;return m;}
function placeAt(point,view){const q=view.transform.matrix;let zx=q[8],zz=q[10],l=Math.hypot(zx,zz);if(l<.001){zx=0;zz=1;l=1;}zx/=l;zz/=l;const m=new Float32Array([zz,0,-zx,0,0,1,0,0,zx,0,zz,0,point.x+zx*NEAR,point.y,point.z+zz*NEAR,1]);anchor={matrix:m};dirty=true;remoteStatus('Trail placed. Walk around it, or use Record / Live trail.');}
function trigger(k,seconds=LENGTHS[length]){try{if(k!=='stop'&&(!peerReady||Date.now()-lastFrame>=6000))throw Error('Waiting for live camera frames from the capture phone.');window.hybridPeer.send({k,seconds});}catch(e){remoteStatus(e.message);}}
window.addEventListener('hybrid:connected',e=>{if(e.detail==='viewer'){linked=true;remoteCamera=false;peerReady=false;clearPreview();linkStatus('CONNECTED · camera off');remoteStatus('Paired. Enable camera on the capture phone.');}});
window.addEventListener('hybrid:ready',()=>{remoteCamera=true;peerReady=false;clearPreview();linkStatus('CONNECTED · WAITING FOR FIRST CAMERA FRAME');remoteStatus('Camera enabled. Waiting for its first image.');});
window.addEventListener('hybrid:camera-off',()=>{remoteCamera=false;peerReady=false;peerLive=false;clearPreview();linkStatus('CONNECTED · camera off');remoteStatus('Capture phone camera stopped.');});
window.addEventListener('hybrid:disconnect',()=>{linked=false;remoteCamera=false;peerReady=false;peerLive=false;clearPreview();linkStatus('DISCONNECTED');remoteStatus('Peer disconnected. Received trail remains until cleared.');});
window.addEventListener('hybrid:start',e=>{dropFrames();state='recording';peerLive=e.detail.live;$('live').textContent=peerLive?'Stop live':'Live trail';$('testLive').textContent=peerLive?'Stop live':'Live trail';remoteStatus('Preparing remote capture…');});
window.addEventListener('hybrid:status',e=>remoteStatus(e.detail));
window.addEventListener('hybrid:image',e=>{const {kind,bitmap,count}=e.detail;remoteCamera=true;peerReady=true;showPreview(bitmap);if(kind==='preview'){bitmap.close();return;}if(kind==='base'){remoteBase?.close();remoteBase=bitmap;}else{if(!remoteBase){bitmap.close();remoteStatus('Missing background frame. Start a new recording.');return;}remoteFrames.push({bitmap});if(remoteFrames.length>COUNT){let i=remoteFrames.findIndex(x=>!x.pinned);if(i>=0)remoteFrames.splice(i,1)[0].bitmap.close();}receiveCount=count;remoteStatus((peerLive?'Live trail':'Receiving')+' · '+count+' recorded frames');}dirty=true;});
window.addEventListener('hybrid:done',e=>{state='done';peerLive=false;$('live').textContent='Live trail';$('testLive').textContent='Live trail';remoteStatus('Capture complete · '+e.detail+' frames.');});

const VERT_COPY=`#version 300 es
in vec2 p;out vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0,1);}`;
const FRAG_COPY=`#version 300 es
precision mediump float;uniform sampler2D tex;in vec2 uv;out vec4 c;void main(){c=vec4(texture(tex,uv).rgb,1);}`;
const VERT=`#version 300 es
in vec2 p;uniform mat4 proj,view,pose;uniform vec4 lens;uniform mat4 shift;uniform float dist,scale;uniform bool warp;uniform mediump float clock;out vec2 uv;
void main(){uv=p*.5+.5;vec2 pt=p*scale;if(warp)pt.x+=sin(p.y*7.0+clock)*0.12;vec3 q=vec3(dist*(pt.x+lens.z)/lens.x,dist*(pt.y+lens.w)/lens.y,-dist);gl_Position=proj*view*pose*shift*vec4(q,1);}`;
const FRAG=`#version 300 es
precision mediump float;uniform sampler2D tex,back;uniform float cut,age,opacity,intensity,clock,scanHead;uniform bool whole,fade,pulse,shimmer,mirror,split,kaleidoscope,scan;uniform int look,effect;in vec2 uv;out vec4 c;
void main(){
 if(scan && abs(uv.x-scanHead)>.045)discard;
 vec2 q=uv;if(kaleidoscope){vec2 v=q-.5;float a=atan(v.y,v.x);float sector=1.04719755;a=abs(mod(a+sector*.5,sector)-sector*.5);q=.5+length(v)*vec2(cos(a),sin(a));}if(mirror)q.x=abs(q.x-.5)*2.;if(effect==5){float n=mix(180.,18.,intensity);q=floor(q*n)/n;}
 vec3 a=texture(tex,q).rgb;if(split){float offset=.018*intensity;a.r=texture(tex,q+vec2(offset,0.)).r;a.b=texture(tex,q-vec2(offset,0.)).b;}float delta=distance(a,texture(back,q).rgb);
 if(!whole&&delta<cut){
  if(effect!=3)discard;
  vec2 px=(2.+intensity*10.)/vec2(textureSize(tex,0));
  float halo=0.;
  for(int j=-1;j<=1;j++){for(int i=-1;i<=1;i++){
   if(i==0&&j==0)continue;vec2 at=clamp(q+vec2(float(i),float(j))*px,vec2(0.),vec2(1.));
   float d=distance(texture(tex,at).rgb,texture(back,at).rgb);
   halo=max(halo,step(cut,d)/(1.+length(vec2(float(i),float(j)))));
  }}
  if(halo<.01)discard;c=vec4(.05,.9,1.,halo*intensity*opacity*.55);return;
 }
 vec3 tint=mix(vec3(.3,.8,1.),vec3(1.,.45,.3),age);
 vec3 k=look==0?mix(a,tint,.35):look==1?a:look==2?mix(a,.5+.5*cos(6.283*(age+vec3(0.,.33,.67))),.65):mix(vec3(.75,.95,1.),a,.15);
 if(effect==1)k=vec3(.03);
 if(effect==4){float l=dot(a,vec3(.299,.587,.114));k=clamp(vec3(1.5*l,1.5-abs(l-.5)*3.,1.5*(1.-l)),0.,1.);}
 if(effect==2||effect==3||effect==6){vec2 px=1./vec2(textureSize(tex,0));float e=length(a-texture(tex,q+vec2(px.x*2.,0.)).rgb)+length(a-texture(tex,q+vec2(0.,px.y*2.)).rgb);if(e<.08)discard;k=effect==2?vec3(1.):effect==3?vec3(.1,1.,.9)*min(1.,e*4.):vec3(.4,.7,1.)*(.65+.35*sin(clock*12.+q.y*80.));}
 if(shimmer)k*=.7+.3*cos(clock*2.+age*9.+vec3(0.,2.,4.));if(pulse)k*=.65+.35*sin(clock*3.);
 float alpha=opacity*(whole?.1:1.)*(fade?mix(.08,1.,age):1.);c=vec4(k,alpha);
}`;
const VERT_RIBBON=`#version 300 es
in vec3 p;uniform mat4 proj,view;void main(){gl_Position=proj*view*vec4(p,1.);}`;
const FRAG_RIBBON=`#version 300 es
precision mediump float;out vec4 c;void main(){c=vec4(.1,.9,1.,.6);}`;
function program(v,f){const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(h));gl.attachShader(p,h);}
 gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
 const u={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name;u[n]=gl.getUniformLocation(p,n);}return{p,u};}
function setup(){if(gl)return;gl=$('xrCanvas').getContext('webgl2',{xrCompatible:true,alpha:true});copy=program(VERT_COPY,FRAG_COPY);show=program(VERT,FRAG);ribbonProgram=program(VERT_RIBBON,FRAG_RIBBON);ribbonBuffer=gl.createBuffer();
 quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);}
function clear(){dropFrames();resetTextures();state='idle';}
const say=t=>{if(hint.textContent!==t)hint.textContent=t;};
// where slice i sits, relative to the phone position it was taken from
function place(i){
 const step=Number($('spacingRange').value)/1000,name=SHAPES[shape],m=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);let dist=.8;
 if(name==='away')dist=NEAR+i*step;
 else if(name==='sideways')m[12]=(i-(slices.length-1)/2)*step*2;
 else if(name==='rising')m[13]=i*step*1.3;
 else if(name==='wave'){m[12]=i*step*.65;m[13]=Math.sin(i*.35)*step*6;}
 else if(name==='zigzag'){m[12]=i*step*.65;m[13]=((i%12)/6-1)*step*5;}
 else if(name==='expanding spiral'){const a=i*.32,r=i*step*.45;m[12]=Math.cos(a)*r;m[13]=Math.sin(a)*r;}
 else if(name==='fan'){const a=(i-(slices.length-1)/2)*.045,c=Math.cos(a),n=Math.sin(a);m[0]=c;m[1]=n;m[4]=-n;m[5]=c;}
 else{const around=name==='ring',a=i*(around?2*Math.PI/COUNT:step*5),c=Math.cos(a),n=Math.sin(a),pivot=around?0:-dist;
  if(around)dist=NEAR+step*10;
  m[0]=c;m[2]=-n;m[8]=n;m[10]=c;m[12]=-n*pivot;m[14]=pivot-c*pivot;if(!around)m[13]=i*step*.4;}
 return{m,dist};
}
function pointWorld(s,at){
 const c=s.center,l=s.lens,d=at.dist,m=at.m,p=s.pose;
 let x=d*(c[0]+l[2])/l[0],y=d*(c[1]+l[3])/l[1],z=-d;
 let ax=m[0]*x+m[4]*y+m[8]*z+m[12],ay=m[1]*x+m[5]*y+m[9]*z+m[13],az=m[2]*x+m[6]*y+m[10]*z+m[14];
 return [p[0]*ax+p[4]*ay+p[8]*az+p[12],p[1]*ax+p[5]*ay+p[9]*az+p[13],p[2]*ax+p[6]*ay+p[10]*az+p[14]];
}
function drawRibbon(view){
 if(!$('ribbon').checked)return;const vertices=[],w=Number($('ribbonWidth').value)/1000;
 slices.forEach((s,i)=>{if(!s.center)return;const at=place($('reverseSpace').checked?slices.length-1-i:i),p=pointWorld(s,at);vertices.push(p[0]-w,p[1],p[2],p[0]+w,p[1],p[2]);});
 if(vertices.length<12)return;
 gl.useProgram(ribbonProgram.p);gl.uniformMatrix4fv(ribbonProgram.u.proj,false,view.projectionMatrix);gl.uniformMatrix4fv(ribbonProgram.u.view,false,view.transform.inverse.matrix);
 gl.bindBuffer(gl.ARRAY_BUFFER,ribbonBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,vertices.length/3);
}
function draw(time,frame){
 session.requestAnimationFrame(draw);const pose=frame.getViewerPose(space);if(!pose){if(state==='waiting'||state==='recording')say('Waiting for AR tracking. Move the phone slowly, then hold still.');return;}
 gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 const view=pose.views[0];lastView=view;hitPoint=null;if(hitSource){const hit=frame.getHitTestResults(hitSource)[0];if(hit){const p=hit.getPose(space);if(p)hitPoint=p.transform.position;}}$('placementAim').hidden=!!anchor||!hitPoint;
 updateTextures();gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);const layer=session.renderState.baseLayer;gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 if(!anchor||!slices.length)return;
 const v=layer.getViewport(view);gl.viewport(v.x,v.y,v.width,v.height);gl.useProgram(show.p);
 gl.uniformMatrix4fv(show.u.proj,false,view.projectionMatrix);gl.uniformMatrix4fv(show.u.view,false,view.transform.inverse.matrix);
 gl.uniform1i(show.u.tex,0);gl.uniform1i(show.u.back,1);gl.uniform1i(show.u.whole,whole);gl.uniform1f(show.u.cut,LEVELS[level][1]);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,background);gl.activeTexture(gl.TEXTURE0);
 gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 gl.uniform1i(show.u.scan,play===4);gl.uniform1f(show.u.scanHead,(time/4000*(+$('speedRange').value/100))%1);gl.uniform1i(show.u.look,colour);gl.uniform1i(show.u.effect,+$('effect').value);gl.uniform1f(show.u.intensity,+$('intensity').value/100);gl.uniform1f(show.u.opacity,+$('opacityRange').value/100);gl.uniform1f(show.u.scale,+$('sizeRange').value/100);gl.uniform1f(show.u.clock,time/1000);
 for(const key of ['fade','pulse','shimmer','mirror','warp','split','kaleidoscope'])gl.uniform1i(show.u[key],$(key).checked);
 let head=Math.floor(time/120*(+$('speedRange').value/100))%slices.length;if($('reverse').checked)head=slices.length-1-head;
 slices.forEach((s,i)=>{if(i<slices.length-Number($('trailRange').value))return;if(play===1&&i>head)return;if(play===2&&i!==head)return;if(play===3&&i%4!==head%4)return;const at=place($('reverseSpace').checked?slices.length-1-i:i);gl.uniformMatrix4fv(show.u.shift,false,at.m);gl.bindTexture(gl.TEXTURE_2D,s.texture);gl.uniformMatrix4fv(show.u.pose,false,s.pose);gl.uniform4fv(show.u.lens,s.lens);gl.uniform1f(show.u.dist,at.dist);gl.uniform1f(show.u.age,i/(COUNT-1));gl.drawArrays(gl.TRIANGLE_STRIP,0,4);if($('burst').checked){for(const dx of [-.3,.3]){const echo=new Float32Array(at.m);echo[12]+=dx*(1+Number($('intensity').value)/100);gl.uniformMatrix4fv(show.u.shift,false,echo);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);}}});
 drawRibbon(view);
}
start.onclick=async()=>{try{session=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['hit-test','dom-overlay'],domOverlay:{root:overlay},optionalFeatures:['local-floor']});session.addEventListener('end',()=>{resetTextures();hitSource?.cancel();hitSource=null;hitPoint=null;anchor=null;dirty=true;overlay.style.display='none';});overlay.style.display='flex';setup();await gl.makeXRCompatible();session.updateRenderState({baseLayer:new XRWebGLLayer(session,gl)});space=await session.requestReferenceSpace('local');const vs=await session.requestReferenceSpace('viewer');hitSource=await session.requestHitTestSource({space:vs});remoteStatus('Aim at the ground until the circle appears, then tap Place trail.');session.requestAnimationFrame(draw);}catch(e){status.textContent='AR did not start: '+e.message;session?.end().catch(()=>{});}};
overlay.addEventListener('beforexrselect',e=>e.preventDefault());$('placeTrail').onclick=()=>{if(!hitPoint||!lastView){anchor=null;remoteStatus('Move the camera slowly until a surface is detected.');return;}placeAt(hitPoint,lastView);};$('heightRange').oninput=()=>{$('heightLabel').textContent=(+$('heightRange').value/100).toFixed(2)+' m';dirty=true;};$('record').onclick=()=>trigger('record');$('stopRemote').onclick=() => trigger('stop');$('testRecord').onclick=()=>trigger('record',+$('previewLength').value);$('testLive').onclick=()=>trigger(peerLive?'stop':'live');$('testStop').onclick=()=>trigger('stop');
const label=(id,text)=>{const el=$(id);if(el.tagName==='SELECT'){const val=text.split(': ').pop().toLowerCase();const index=Array.from(el.options).findIndex(o=>o.textContent.toLowerCase()===val||o.textContent.toLowerCase().startsWith(val+' '));if(index>=0)el.selectedIndex=index;}else el.textContent=text;};
$('closeSettings').onclick=()=>$('options').click();
$('options').onclick=()=>{const open=$('bar').classList.toggle('open');$('settings').classList.toggle('open',open);label('options',open?'Hide options':'Options');};
$('shape').onchange=e=>{shape=+e.target.value;};
$('colour').onchange=e=>{colour=+e.target.value;};
$('space-btn').onchange=e=>{spacing=+e.target.value;$('spacingRange').value=SPACES[spacing][1]*1000;};
$('length').onchange=e=>{length=+e.target.value;};
$('play').onchange=e=>{play=+e.target.value;};
$('live').onclick=()=>trigger(peerLive?'stop':'live');
$('mode').onchange=e=>{whole=+e.target.value===1;};
$('sense').onchange=e=>{level=+e.target.value;resetTextures();dirty=true;};
$('freeze').onclick=()=>{if(!remoteFrames.length)return;if(remoteFrames.filter(x=>x.pinned).length>=10)return;remoteFrames[remoteFrames.length-1].pinned=true;remoteStatus('Moment frozen in trail.');};$('clear').onclick=()=>{try{window.hybridPeer.send({k:'clear'});}catch{}clear();remoteStatus('Cleared. Tap Record.');};
$('presetGhost').onclick=()=>{colour=3;$('effect').value=0;$('fade').checked=true;$('opacityRange').value=45;label('colour','Colour: ghost');};
$('presetNeon').onclick=()=>{colour=2;$('effect').value=3;$('fade').checked=true;label('colour','Colour: rainbow');};
$('presetTunnel').onclick=()=>{shape=4;colour=2;$('effect').value=0;$('warp').checked=true;label('shape','Shape: spiral');label('colour','Colour: rainbow');};
$('exit').onclick=()=>session?.end();
(async()=>{let ok=false;try{ok=await navigator.xr.isSessionSupported('immersive-ar');}catch{}
 arSupported=ok;buttons();start.textContent=ok?'Start in AR':'AR not available in this browser';if(ok)status.textContent='Start AR becomes available when the first remote camera image arrives.';else status.textContent='Open this page in Chrome on your phone.';})();
window.hybridSmear={get state(){return state;},get received(){return receiveCount;},get slices(){return remoteFrames.length;},get placed(){return !!anchor;}};
})();
