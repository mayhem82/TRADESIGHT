(function(){
 var error=document.getElementById('load-error'),detail=document.getElementById('load-error-detail');
 window.gremlinPreviewFailure=function(message){detail.textContent=message||'The interactive preview could not start. The animated video preview is available.';error.hidden=false;};
 document.getElementById('retry-preview').onclick=function(){location.reload();};
 window.addEventListener('error',function(event){if(event.target&&event.target.tagName==='SCRIPT'||event.error)window.gremlinPreviewFailure('The interactive preview could not load. Watch the animated video preview or retry.');},true);
 window.addEventListener('unhandledrejection',function(){window.gremlinPreviewFailure('The interactive preview stopped. Watch the animated video preview or retry.');});
 setTimeout(function(){if(document.documentElement.dataset.previewReady!=='true')window.gremlinPreviewFailure('The interactive preview is taking longer to load. You can watch the animated video preview now.');},20000);
})();
