export class ViewControls{
 constructor(o){
  this.o=o;this.clean=false;this.revealed=false;this.ownsFullscreen=false;this.revision=0;this.timer=null;
  this.root=document.documentElement;this.overlay=document.getElementById('overlay');this.panel=document.getElementById('panel');const $=id=>document.getElementById(id);
  $('view-stop').onclick=()=>{o.onStop();this.reveal();};$('view-target').onclick=()=>o.onToggleTarget();
  $('view-fullscreen').onclick=()=>this.clean?this.hide():this.enter();$('view-menu').onclick=()=>this.showPanel(true);
  $('view-exit').onclick=()=>o.isImmersive()?o.onExitAR():this.showPanel(true);$('open-fullscreen').onclick=()=>this.enter();
  $('view-actions').addEventListener('pointerdown',()=>this.reveal());
  document.addEventListener('fullscreenchange',()=>{if(this.ownsFullscreen&&document.fullscreenElement!==this.overlay){this.ownsFullscreen=false;this.clean=false;this.panel.hidden=false;this.clearTimer();this.changed();}});
 }
 clearTimer(){clearTimeout(this.timer);this.timer=null;}
 changed(){this.sync();this.o.onViewChange();}
 sync(){
  const $=id=>document.getElementById(id),active=this.o.isImmersive(),ready=this.o.canView();
  this.root.classList.toggle('controls-hidden',this.panel.hidden);this.root.classList.toggle('clean-view',this.clean);this.root.classList.toggle('view-revealed',this.revealed);
  $('toggle-panel').textContent=this.panel.hidden?'Show controls':'Hide controls';$('toggle-panel').setAttribute('aria-expanded',String(!this.panel.hidden));
  $('view-actions').hidden=this.clean?!this.revealed:!active||!this.panel.hidden;
  for(const id of ['view-stop','view-target','view-fullscreen','open-fullscreen'])$(id).disabled=!ready;
  $('view-target').textContent=this.o.targetLabel();$('view-target').setAttribute('aria-label','Move '+this.o.targetLabel()+'; tap to switch');
  $('view-fullscreen').textContent=this.clean?'Hide buttons':'Full screen';$('view-exit').textContent=active?'Exit AR':'Exit view';
 }
 showPanel(visible){if(visible)this.leave();this.panel.hidden=!visible;this.o.onStop();this.changed();}
 async enter(){
  if(!this.o.canView())return false;const token=++this.revision;
  // The immersive session owns fullscreen. A second fullscreen root would end AR.
  if(!this.o.isImmersive()&&document.fullscreenElement!==this.overlay){try{await this.overlay.requestFullscreen({navigationUI:'hide'});if(token!==this.revision)return false;this.ownsFullscreen=true;}catch{this.o.onNotice('Fullscreen is unavailable here. Hide controls is still available in AR.');return false;}}
  if(token!==this.revision)return false;this.o.onEnter();this.clean=true;this.panel.hidden=true;this.revealed=true;this.changed();this.reveal();return true;
 }
 reveal(){if(!this.clean)return;this.revealed=true;this.clearTimer();this.changed();this.timer=setTimeout(()=>{if(this.clean)this.hide();},2800);}
 hide(){this.revealed=false;this.clearTimer();this.changed();}
 leave(){++this.revision;this.clean=false;this.revealed=false;this.clearTimer();if(this.ownsFullscreen){this.ownsFullscreen=false;if(document.fullscreenElement===this.overlay)document.exitFullscreen().catch(()=>{});}}
 reset(){this.leave();this.panel.hidden=false;this.changed();}
}
