// One player, one original book, and no timing guesses. The visual turn
// completion, rather than its initiation, controls the next spoken spread.
export class ReadAlong {
 constructor({audio,getPage,turn,changed}){
  Object.assign(this,{audio,getPage,turn,changed});
  this.manifest=null;this.book=null;this.available=false;this.active=false;this.playing=false;this.pending=false;this.loaded=0;this.epoch=0;this.note='Preparing narration…';
  audio.addEventListener('ended',()=>this.ended());
  audio.addEventListener('error',()=>{if(this.active&&this.loaded===this.getPage())this.fail('Narration could not load. Tap Play to retry.');});
 }
 setManifest(m){this.manifest=m;this.match();}
 setBook(b){this.pause();this.clear();this.book=b;this.match();}
 match(){
  const pages=this.manifest?.pages,spreads=this.book?.spreads;
  this.available=Array.isArray(pages)&&pages.length===36&&Array.isArray(spreads)&&spreads.length===36&&pages.every((p,i)=>p.number===i+1&&p.number===spreads[i].number&&p.heading===spreads[i].heading&&p.text===spreads[i].text&&p.audio==='narration/page-'+String(i+1).padStart(2,'0')+'.mp3'&&Number.isFinite(p.duration)&&p.duration>0);
  this.note=this.available?'Narration ready. Tap Play to read along.':this.manifest&&this.book?'Narration unavailable for this book.':'Preparing narration…';
  this.emit();
 }
 emit(){this.changed(this);}
 clear(){this.epoch++;this.audio.pause();this.audio.removeAttribute('src');this.audio.load();this.loaded=0;this.playing=false;}
 pause(){this.active=false;this.pending=false;this.playing=false;this.epoch++;this.audio.pause();if(this.available)this.note='Narration paused.';this.emit();}
 fail(note){this.pause();this.note=note;this.emit();}
 toggle(){
  if(this.active){this.pause();return;}
  if(!this.available)return;
  const p=this.getPage();
  if(p===37){this.note='Return to a story page to play narration.';this.emit();return;}
  this.active=true;
  if(p===0){this.transition(1);return;}
  this.play(p);
 }
 async play(p){
  if(!this.active||!this.available||p<1||p>36||p!==this.getPage())return;
  const epoch=++this.epoch;
  this.pending=false;this.playing=false;this.note='Loading narration for page '+p+'…';this.emit();
  if(this.loaded!==p||this.audio.error){this.audio.src=new URL(this.manifest.pages[p-1].audio,document.baseURI).href;this.loaded=p;}
  else if(this.audio.ended)this.audio.currentTime=0;
  try{await this.audio.play();if(epoch!==this.epoch||!this.active||this.getPage()!==p)return;this.playing=true;this.note='Reading page '+p+' of 36.';this.emit();}
  catch(e){if(epoch===this.epoch&&this.active)this.fail('Narration could not start. Tap Play to retry.');}
 }
 transition(delta){
  if(!this.active)return;
  this.pending=true;this.playing=false;this.note='Turning page…';this.emit();
  this.turn(delta);
 }
 beforeTurn(){
  // Also used by manual swipe/buttons, so old audio never keeps playing
  // behind a new spread. Paused users stay paused.
  this.clear();
  if(this.active){this.pending=true;this.note='Turning page…';}
  else{this.pending=false;if(this.available)this.note='Narration paused.';}
  this.emit();
 }
 finishedTurn(){
  const p=this.getPage();
  this.pending=false;
  if(!this.active){this.emit();return;}
  if(p<1||p>36){this.active=false;this.note='Narration complete.';this.emit();return;}
  this.play(p);
 }
 ended(){
  // An ended event must refer to the currently visible, actually playing cue.
  if(!this.active||!this.playing||this.pending||this.loaded!==this.getPage()||!this.audio.ended)return;
  this.playing=false;
  if(this.getPage()===36){this.active=false;this.note='Narration complete.';this.emit();return;}
  this.transition(1);
 }
}
