// Curved, inextensible sheet profile viewed from the spine.
// Each segment has the same length, so the paper bends rather than stretching.
export function leafProfile(progress,sign,width,segments=32,stiffness=1){
 const p=Math.max(0,Math.min(1,progress)),e=p*p*(3-2*p);
 const a=Math.PI*e,bend=Math.sin(Math.PI*e)*.58*stiffness;
 const step=width/segments,out=[[0,.078]];let x=0,z=.078;
 for(let i=0;i<segments;i++){
  const u=(i+.5)/segments,angle=Math.max(0,Math.min(Math.PI,a+bend*Math.sin(Math.PI*(u-.18))));
  x+=sign*step*Math.cos(angle);z+=step*Math.sin(angle);
  out.push([x,z]);
 }
 return out;
}

// Seconds set by the reader; cover has more inertia than an individual leaf.
export function pageTurnDuration(seconds=2.4,cover=false){
 const s=Number(seconds);return Math.round((Number.isFinite(s)?Math.max(1.5,Math.min(5,s)):2.4)*1000*(cover?1.2:1));
}
