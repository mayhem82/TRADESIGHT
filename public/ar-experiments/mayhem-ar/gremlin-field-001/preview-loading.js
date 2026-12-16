export async function loadPreviewTexture(loader,url,{attempts=3,timeout=12000,onRetry=()=>{}}={}){
 const name=new URL(url,location.href).pathname.split('/').pop();let failure;
 for(let attempt=0;attempt<attempts;attempt++){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);let objectURL;
  try{
   const response=await fetch(url,{signal:controller.signal,cache:attempt?'reload':'default'});
   if(!response.ok)throw new Error('HTTP '+response.status);
   const blob=await response.blob();objectURL=URL.createObjectURL(blob);const texture=await loader.loadAsync(objectURL);
   if(controller.signal.aborted){texture.dispose();throw new Error('Download timed out');}return texture;
  }catch(e){failure=new Error(name+': '+(e.name==='AbortError'?'download timed out':e.message||'image could not be decoded'));
   if(attempt+1<attempts){onRetry(name,attempt+2);await new Promise(r=>setTimeout(r,300*(attempt+1)));}
  }finally{clearTimeout(timer);if(objectURL)URL.revokeObjectURL(objectURL);}
 }
 throw failure;
}
export async function checkARSupport(xr,timeout=2500){
 if(!xr?.isSessionSupported)return false;let timer;
 try{return !!await Promise.race([xr.isSessionSupported('immersive-ar'),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),timeout);})]);}
 catch{return false;}finally{clearTimeout(timer);}
}
