// Local X/Z oriented rectangles with a conservative fish-radius buffer.
export function wallShape(w){
 return {...w,c:Math.cos(w.yaw),s:Math.sin(w.yaw),hx:w.width/2,hz:w.thickness/2};
}
function active(w,a,band){
 if(!band)return true;
 const size=band.size,layer=(((a.index*7)%10)+a.hue*.68)/10;
 const centre=band.visualY+(.13+.08*a.factor)*size+band.spread*(.08+layer*.83);
 const margin=(.065+.16*a.factor)*size+.075*band.spread;
 return centre+margin>w.base&&centre-margin<w.base+w.height;
}
export function insideWall(w,a,x,z,gap,band){
 if(!active(w,a,band))return false;
 const dx=x-w.x,dz=z-w.z,r=a.radius+gap;
 return Math.abs(w.c*dx-w.s*dz)<w.hx+r&&Math.abs(w.s*dx+w.c*dz)<w.hz+r;
}
export function hitWall(w,a,x,z,dx,dz,gap,band){
 if(!active(w,a,band))return null;
 const px=x-w.x,pz=z-w.z,r=a.radius+gap;
 const p=[w.c*px-w.s*pz,w.s*px+w.c*pz],d=[w.c*dx-w.s*dz,w.s*dx+w.c*dz],h=[w.hx+r,w.hz+r];
 let enter=0,leave=1,axis=-1,sign=0;
 for(let i=0;i<2;i++){
  if(Math.abs(d[i])<1e-12){if(Math.abs(p[i])>=h[i])return null;continue;}
  const q1=(-h[i]-p[i])/d[i],q2=(h[i]-p[i])/d[i],near=Math.min(q1,q2),far=Math.max(q1,q2);
  if(near>=enter-1e-10){enter=Math.max(enter,near);axis=i;sign=d[i]>0?-1:1;}
  leave=Math.min(leave,far);if(leave<enter)return null;
 }
 if(axis<0||leave<=1e-10||enter>1)return null;
 const nx=axis===0?w.c*sign:w.s*sign,nz=axis===0?-w.s*sign:w.c*sign;
 // Choose the nearer end of the wall if a fish approaches square-on.
 const side=p[1-axis]+enter*d[1-axis],tangent=(side>1e-7?1:side<-1e-7?-1:a.index%2?1:-1);
 return {t:enter,nx,nz,wall:w,normalHalf:h[axis],tangentHalf:h[1-axis],tx:(axis===0?w.s:w.c)*tangent,tz:(axis===0?w.c:-w.s)*tangent};
}
