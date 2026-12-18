(function(){
 var error=document.getElementById('load-error'),detail=document.getElementById('load-error-detail');
 window.fishPreviewFailure=function(message){detail.textContent=message||'The interactive preview could not start.';error.hidden=false;};
 document.getElementById('retry-preview').onclick=function(){location.reload();};
 window.addEventListener('error',function(event){if(event.target&&event.target.tagName==='SCRIPT'||event.error)window.fishPreviewFailure('The interactive preview could not load. Please retry.');},true);
 window.addEventListener('unhandledrejection',function(){window.fishPreviewFailure('The interactive preview stopped. Please retry.');});
 setTimeout(function(){if(document.documentElement.dataset.previewReady!=='true')window.fishPreviewFailure('The interactive preview is taking longer to load. Please retry if it does not start.');},20000);
})();
