import {insideWall} from './fish-field/wall-math.js?v=fish-15';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rand=a=>a.rng?.()??Math.random();
const headingDelta=(x,y)=>Math.atan2(Math.sin(x-y),Math.cos(x-y));
// Illustrative behaviour only: separate swimming thrust from water advection.
// A fish can face upstream and beat its tail while travelling backwards.
export class FishCurrent {
 constructor(){this.accumulator=0;this.time=0;this.swept=0;this.respawned=0;this.bursts=0;this.upstreamArrivals=0;this.downstreamArrivals=0;}
 reset(sim){if(!sim)return;this.accumulator=0;for(const a of sim.agents){a.flood=null;a.floodHidden=false;a.floodRoll=0;a.floodPitch=0;}}
 update(sim,dt,options){
  this.accumulator+=Math.min(.1,Math.max(0,dt));const step=1/30;while(this.accumulator>=step){this.step(sim,step,options);this.accumulator-=step;}
 }
 step(sim,dt,{radius,fit=1,speed=0,direction=0,turbulence=0,severity=0,velocity=null}){
  const angle=direction*Math.PI/180,fx=Math.cos(angle),fz=Math.sin(angle),all=sim.agents,previousRadius=sim.radius,limit=Math.max(.3,(radius-.22)/fit);sim.radius=limit;
  this.time+=dt;sim.time+=dt;
  // Keep collision avoidance and obstacle envelopes from the original Fish Field.
  for(const a of all){if(!a.flood)a.flood={state:'hold',timer:.3+rand(a)*2,stamina:.4+rand(a)*.6,wait:0,relativeX:0,relativeZ:0,drift:0};}
  const active=all.filter(a=>!a.floodHidden);sim.agents=active;sim.prepareGrid();
  const blocked=(a,x,z)=>sim.obstacles.some(w=>insideWall(w,a,x,z,sim.gap,sim.obstacleBand));
  for(const a of all){if(!a.floodHidden)continue;const q=a.flood;q.wait-=dt;if(q.wait>0)continue;
   let accepted=false;const upstream=rand(a)<(.55+.26*severity),entry=upstream?-1:1;
   for(let k=0;k<22;k++){const rr=limit-a.radius-.13,cross=(rand(a)*2-1)*rr*.8,up=entry*Math.sqrt(Math.max(0,rr*rr-cross*cross))*(.73+rand(a)*.24),x=up*fx-cross*fz,z=up*fz+cross*fx;
    if(Math.hypot(x,z)<rr&&!blocked(a,x,z)&&sim.clearAt(x,z,a.radius,a.index)){a.x=x;a.z=z;a.yaw=Math.atan2(-fx,-fz);a.vx=a.vz=0;q.relativeX=-fx*(upstream?.15:1.4+a.factor*.8)/fit;q.relativeZ=-fz*(upstream?.15:1.4+a.factor*.8)/fit;q.stamina=upstream?.08+rand(a)*.18:.68+rand(a)*.3;q.state=upstream?'drift':'burst';q.timer=upstream?.8+rand(a)*1.5:.6+rand(a)*.65;q.entrySide=upstream?'upstream':'downstream';if(upstream)this.upstreamArrivals++;else this.downstreamArrivals++;a.floodHidden=false;active.push(a);sim.indexAgent(a);this.respawned++;accepted=true;break;}}
   if(!accepted)q.wait=.45+rand(a);
  }
  const n=active.length,start=n?sim.steps++%n:0;
  for(let k=0;k<n;k++){
   const a=active[(start+k)%n],q=a.flood;
   const v=velocity?.(a.x*fit,a.z*fit,a)||[fx,fz],m=Math.hypot(v[0],v[1]),ux=m>.02?v[0]/m:fx,uz=m>.02?v[1]/m:fz;
   // In strong flood scenarios all fish are carried farther, but big fish can
   // generate greater thrust and sustain an upstream burst for longer.
   const depthBand=((a.index*7)%10+.4)/10;
   const current=speed*(.50+.75*severity)*(.74+.26*depthBand)*Math.min(2.5,m);
   const eddy=turbulence*speed*(.10+.12*severity)*Math.sin(this.time*(1.15+a.factor*.38)+a.phase*.13);
   const cx=(ux*current-uz*eddy)/fit,cz=(uz*current+ux*eddy)/fit;
   q.timer-=dt;
   const power=.60+.72*a.factor,hard=current>power*.9;
   if(q.timer<=0){
    const draw=rand(a);
    if(q.state==='burst'){q.state=q.stamina>.28&&draw>.4?'hold':'drift';q.timer=.55+rand(a)*1.6;}
    else if(q.state==='hold'){q.state=q.stamina>.25&&draw>(hard?.18:.42)?'burst':'drift';q.timer=q.state==='burst'?.30+a.factor*.35+rand(a)*.60:.50+rand(a)*1.9;if(q.state==='burst')this.bursts++;}
    else {q.state=q.stamina>.20?'burst':'hold';q.timer=q.state==='burst'?.35+a.factor*.38+rand(a)*.55:.4+rand(a)*.85;if(q.state==='burst')this.bursts++;}
   }
   const dart=q.state==='burst',tired=q.state==='drift';
   const effort=dart?1.22:tired?.20:Math.min(.90,.45+current*.15);
   q.stamina=clamp(q.stamina+dt*(dart?-.29/(.55+a.factor*.45):tired?.28:.09-current*.048),.05,1);
   const thrust=(dart?(1.55+1.24*a.factor)*(.64+.36*q.stamina):tired?.13+.14*a.factor:power*(.65+.35*q.stamina))/fit;
   // Deliberate lateral darts, not a straight line procession.
   let sx=-ux,sz=-uz;
   if(current<.12){sx=Math.sin(a.phase*.22+this.time*.34);sz=Math.cos(a.phase*.22+this.time*.34);}
   const wobble=Math.sin(this.time*(dart?3.4:1.2)+a.index*2.39)*(dart?.52:tired?.42:.21);
   let swimX=sx-uz*wobble,swimZ=sz+ux*wobble;
   if(tired&&current>power){swimX+=ux*.45;swimZ+=uz*.45;}
   for(const b of sim.nearby(a.x,a.z,a.x,a.z,a.radius+.24*sim.size*1.5+.35*sim.size)){if(a===b)continue;const x=a.x-b.x,z=a.z-b.z,d=Math.hypot(x,z),reach=a.radius+b.radius+.35*sim.size;if(d>0&&d<reach){const f=(1-d/reach)**2*1.4;swimX+=x/d*f;swimZ+=z/d*f;}}
   const norm=Math.hypot(swimX,swimZ)||1,swx=swimX/norm*thrust,swz=swimZ/norm*thrust,blend=Math.min(1,dt*(dart?10:4));
   q.relativeX+=(swx-q.relativeX)*blend;q.relativeZ+=(swz-q.relativeZ)*blend;
   const dx=(cx+q.relativeX)*dt,dz=(cz+q.relativeZ)*dt,oldX=a.x,oldZ=a.z;
   const next=sim.move(a,dx,dz);a.x=next.x;a.z=next.z;sim.indexAgent(a);
   a.vx=(a.x-oldX)/dt;a.vz=(a.z-oldZ)/dt;q.drift=(a.vx*ux+a.vz*uz)*fit;
   const yaw=Math.atan2(q.relativeX||swx,q.relativeZ||swz);a.yaw+=headingDelta(yaw,a.yaw)*Math.min(1,dt*(dart?9:4));
   a.stride=effort;a.phase+=dt*(3.4+effort*(dart?17:10));
   a.floodPitch=Math.sin(this.time*3+a.index)*turbulence*(tired?.15:.055);a.floodRoll=Math.sin(this.time*2.2+a.index*2.3)*turbulence*(tired?.26:.08);
   // Exit at the downstream edge instead of bouncing off an invisible circle.
   // Re-enter on either side after a random interval: upstream arrivals are already
   // drifting backwards; downstream arrivals are fighting their way upstream.
   const rr=limit-a.radius-.01;
   if(current>.25&&Math.hypot(oldX+dx,oldZ+dz)>rr&&Math.hypot(a.x,a.z)>=rr-.10&&((a.x*ux+a.z*uz)>0||q.drift>power*.25)){
    a.floodHidden=true;q.wait=.8+rand(a)*3.8;this.swept++;sim.cells.get(a.cell)?.delete(a);
   }
  }
  sim.cells=null;sim.agents=all;sim.radius=previousRadius;
 }
}
