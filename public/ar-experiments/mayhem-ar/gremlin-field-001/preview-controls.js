(function(){
 var video=document.getElementById('animated-preview'),play=document.getElementById('preview-play'),status=document.getElementById('preview-status');
 document.getElementById('preview-actions').hidden=false;
 function sync(){play.textContent=video.paused?'Play preview':'Pause preview';}
 play.onclick=function(){if(video.paused)video.play().catch(function(){status.textContent='Use the video’s Play control, or open the video directly below.';});else video.pause();};
 video.addEventListener('playing',function(){sync();status.textContent='Animated preview playing. Use the interactive scene for amount, size, movement and AR controls.';});video.addEventListener('pause',function(){sync();status.textContent='Preview paused. Press Play preview to resume.';});
 video.addEventListener('loadeddata',function(){sync();if(video.paused)status.textContent='Preview ready. Press Play preview.';});
 video.addEventListener('error',function(){status.textContent='The video download was interrupted. Reload this page or open the video directly below.';});
 document.getElementById('preview-speed').onchange=function(e){video.playbackRate=Number(e.target.value);};
 document.getElementById('preview-fullscreen').onclick=function(){try{var request=video.requestFullscreen?video.requestFullscreen():video.webkitEnterFullscreen?video.webkitEnterFullscreen():null;if(request&&request.catch)request.catch(function(){status.textContent='Use the video’s full-screen control.';});}catch(e){status.textContent='Use the video’s full-screen control.';}};sync();document.documentElement.dataset.videoControls='ready';
})();
