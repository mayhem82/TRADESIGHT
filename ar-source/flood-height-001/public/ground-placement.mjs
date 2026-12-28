// Only actual WebXR hit-test results on the selected surface may place the book.
// A captured local-space position is fixed until deliberate reposition/reset.
// Native XRAnchor updates supersede the fixed point when supported.
// Match the established Fish Field detection threshold; tilt the book to the actual surface.
export const GROUND_NORMAL_MIN=.7;
export const WALL_NORMAL_MAX=.3;
const accepts=(n,surface)=>n&&(surface==='wall'?Math.abs(n[1])<=WALL_NORMAL_MAX:n[1]>=GROUND_NORMAL_MIN);
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
export const HIT_FRESH_MS=400;
const xyz=m=>[m[12],m[13],m[14]];
const finite=p=>p?.length===3&&p.every(Number.isFinite);
const normalOf=m=>{const n=[m[4],m[5],m[6]],len=Math.hypot(...n);return finite(n)&&len>0?n.map(v=>v/len):null;};
const normalRotation=n=>{const [x,y,z]=n,w=1+y,len=Math.hypot(z,x,w);return {x:z/len,y:0,z:-x/len,w:w/len};};
export class GroundPlacement {
  constructor(){this.session=null;this.reference=null;this.source=null;this.epoch=0;this.surface='ground';this.clear();}
  begin(session,reference,source){this.end();this.session=session;this.reference=reference;this.source=source;}
  selectSurface(surface){if(!['ground','wall'].includes(surface)||this.surface===surface)return false;this.clear();this.surface=surface;return true;}
  clear(){this.epoch++;try{this.anchor?.delete();}catch{};this.anchor=null;this.pending=false;this.busy=false;this.placed=false;this.tracking=false;this.candidate=null;this.viewer=null;this.viewMatrix=null;this.projectionMatrix=null;this.position=null;this.normal=[0,1,0];this.facing=0;this.visible=false;this.status='searching';}
  end(){this.clear();try{this.source?.cancel();}catch{};this.session=null;this.reference=null;this.source=null;}
  lose(){this.tracking=false;this.candidate=null;this.viewer=null;this.viewMatrix=null;this.projectionMatrix=null;this.visible=false;this.status='tracking-lost';}
  place(now){
    if(this.placed||!this.tracking||!this.candidate||!this.viewer||now-this.candidate.time>HIT_FRESH_MS)return false;
    this.position=this.candidate.point.slice();this.normal=this.candidate.normal.slice();this.facing=this.surface==='wall'?0:Math.atan2(this.viewer[0]-this.position[0],this.viewer[2]-this.position[2]);this.candidate=null;
    this.placed=true;this.visible=true;this.pending=true;this.status='placed';return true;
  }
  update(frame,now){
    if(!this.session||!this.reference||frame?.session!==this.session)return false;
    let pose;try{if(this.session.visibilityState==='visible')pose=frame.getViewerPose(this.reference);}catch{}
    if(!pose||pose.emulatedPosition===true||!finite(xyz(pose.transform.matrix))){this.lose();return false;}
    this.tracking=true;this.viewer=xyz(pose.transform.matrix);const view=pose.views?.[0];this.viewMatrix=view?.transform?.matrix||pose.transform.matrix;this.projectionMatrix=view?.projectionMatrix||null;
    if(!this.placed){
      this.visible=false;let next=null;
      try{for(const hit of frame.getHitTestResults(this.source)){
        const m=hit.getPose(this.reference)?.transform.matrix,n=m&&normalOf(m);if(accepts(n,this.surface)&&finite(xyz(m))){const point=xyz(m),front=this.surface==='wall'&&dot(n,this.viewer.map((v,i)=>v-point[i]))<0?n.map(v=>-v):n;next={point,normal:front,time:now};break;}
      }}catch{}
      // Retain a real, recent hit briefly through transient dropped hit-test frames.
      // Never create a point from the viewer or permit stale placement.
      if(next)this.candidate=next;
      else if(!this.candidate||now-this.candidate.time>HIT_FRESH_MS)this.candidate=null;
      this.status=this.candidate?'ground-found':'searching';return true;
    }
    if(this.anchor){
      let a;try{a=frame.getPose(this.anchor.anchorSpace,this.reference);}catch{}
      const m=a?.transform?.matrix;
      if(!m||!finite(xyz(m))||a.emulatedPosition===true){this.visible=false;this.status='anchor-lost';return false;}
      let n=normalOf(m);if(!accepts(n,this.surface)){this.visible=false;this.status='anchor-lost';return false;}if(this.surface==='wall'&&dot(n,this.normal)<0)n=n.map(v=>-v);this.position=xyz(m);this.normal=n;this.status='anchored';
    }else this.status='placed';
    this.visible=true;
    if(this.pending&&!this.busy){this.pending=false;
      if(typeof frame.createAnchor==='function'&&typeof XRRigidTransform==='function'){
        this.busy=true;const token=this.epoch,s=this.session,[x,y,z]=this.position;
        let request;try{request=frame.createAnchor(new XRRigidTransform({x,y,z},normalRotation(this.normal)),this.reference);}catch{}
        Promise.resolve(request).then(a=>{
          if(!a)return;
          if(this.session===s&&this.epoch===token&&this.placed)this.anchor=a;else a.delete();
        }).catch(()=>{}).finally(()=>{if(this.session===s&&this.epoch===token)this.busy=false;});
      }
    }
    return true;
  }
}
