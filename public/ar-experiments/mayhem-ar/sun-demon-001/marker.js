// Tracks a user-selected bright disc. It does not identify the sun astronomically.
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function coverCrop(sw,sh,dw,dh){const scale=Math.max(dw/sw,dh/sh),w=dw/scale,h=dh/scale;return{x:(sw-w)/2,y:(sh-h)/2,width:w,height:h};}
export function findDisc(image,predicted,{threshold=220,radius=50,referenceRadius=0,selecting=false}={}){
 const {width:w,height:h,data}=image,cx=predicted.x,cy=predicted.y;
 if(cx<0||cy<0||cx>=w||cy>=h)return null;
 const x0=Math.max(0,Math.floor(cx-radius)),x1=Math.min(w-1,Math.ceil(cx+radius)),y0=Math.max(0,Math.floor(cy-radius)),y1=Math.min(h-1,Math.ceil(cy+radius));
 const luma=new Float32Array(w*h);let peak=0,total=0,n=0;
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const k=y*w+x,i=k*4,v=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];luma[k]=v;peak=Math.max(peak,v);total+=v;n++;}
 const mean=total/Math.max(1,n);if(peak<threshold||peak-mean<14)return null;
 const limit=Math.max(threshold,peak-28),seen=new Uint8Array(w*h),queue=new Int32Array((x1-x0+1)*(y1-y0+1));let best=null;
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const start=y*w+x;if(seen[start]||luma[start]<limit)continue;let head=0,tail=1;queue[0]=start;seen[start]=1;let area=0,sx=0,sy=0,weight=0,minX=x,maxX=x,minY=y,maxY=y,edge=false;
  while(head<tail){const k=queue[head++],px=k%w,py=Math.floor(k/w),q=luma[k]-limit+1;area++;sx+=px*q;sy+=py*q;weight+=q;minX=Math.min(minX,px);maxX=Math.max(maxX,px);minY=Math.min(minY,py);maxY=Math.max(maxY,py);if(px===x0||px===x1||py===y0||py===y1)edge=true;
   for(const [nx,ny]of [[px-1,py],[px+1,py],[px,py-1],[px,py+1]])if(nx>=x0&&nx<=x1&&ny>=y0&&ny<=y1){const j=ny*w+nx;if(!seen[j]&&luma[j]>=limit){seen[j]=1;queue[tail++]=j;}}
  }
  const bw=maxX-minX+1,bh=maxY-minY+1,aspect=bw/bh,r=Math.sqrt(area/Math.PI),mx=sx/weight,my=sy/weight,d=Math.hypot(mx-cx,my-cy),fill=area/(bw*bh);
  if(area<3||edge||aspect<.38||aspect>2.65||fill<.4||area>n*.3||d>radius*.85)continue;
  if(!selecting&&referenceRadius&&(r<referenceRadius*.28||r>referenceRadius*3.5))continue;
  const score=(1-d/radius)*2+fill-Math.abs(Math.log(aspect))*.4-(referenceRadius?Math.abs(Math.log(r/referenceRadius))*.25:0);
  if(!best||score>best.score)best={x:mx,y:my,radius:r,area,brightness:peak,contrast:peak-mean,score,confidence:clamp(fill*(1-d/radius),0,1)};
 }
 return best;
}
export class SunMarker{
 constructor(){this.target=null;this.lastSeen=0;this.visible=false;this.velocity={x:0,y:0};}
 select(image,point,now,threshold=220,searchRadius=null){const found=findDisc(image,point,{threshold,radius:searchRadius||Math.min(image.width,image.height)*.22,selecting:true});if(!found)return false;this.target=found;this.lastSeen=now;this.visible=true;this.velocity={x:0,y:0};return true;}
 update(image,now,prediction=null,threshold=220){
  if(!this.target)return null;const dt=clamp((now-this.lastSeen)/1000,.01,.12),p=prediction||{x:this.target.x+this.velocity.x*dt,y:this.target.y+this.velocity.y*dt};
  if(p.x<0||p.y<0||p.x>=image.width||p.y>=image.height){this.visible=false;return null;}
  const r=Math.max(18,Math.min(Math.min(image.width,image.height)*.24,this.target.radius*7+12));
  const found=findDisc(image,p,{threshold,radius:r,referenceRadius:this.target.radius});
  if(found){const old=this.target;this.velocity={x:clamp((found.x-old.x)/dt,-300,300)*.35+this.velocity.x*.65,y:clamp((found.y-old.y)/dt,-300,300)*.35+this.velocity.y*.65};this.target={...found,radius:old.radius*.8+found.radius*.2};this.lastSeen=now;this.visible=true;}
  else if(now-this.lastSeen>300)this.visible=false;
  return found?this.target:null;
 }
 reset(){this.target=null;this.visible=false;this.lastSeen=0;this.velocity={x:0,y:0};}
}
