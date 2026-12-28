import * as T from 'three';
// Camera-composited light scattering. Does not require camera pixels or camera access.
// The shader estimates the distance to the water surface or the finite field edge.
// Applied inside the XR render pass, so the camera feed AND virtual objects are veiled.
export class UnderwaterVolume {
 constructor(scene){
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  this.uniforms={invProjection:{value:new T.Matrix4()},eyeMatrix:{value:new T.Matrix4()},centre:{value:new T.Vector3()},depth:{value:0},radius:{value:12},clarity:{value:.4},roughness:{value:.75},clock:{value:0},flow:{value:new T.Vector2(1,0)},speed:{value:2}};
  const material=new T.ShaderMaterial({uniforms:this.uniforms,transparent:true,depthWrite:false,depthTest:false,toneMapped:false,
   vertexShader:`varying vec2 clip;void main(){clip=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`varying vec2 clip;uniform mat4 invProjection,eyeMatrix;uniform vec3 centre;uniform float depth,radius,clarity,roughness,clock,speed;uniform vec2 flow;
   float hash(vec2 x){return fract(sin(dot(x,vec2(127.1,311.7)))*43758.5453);}
   float n(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
   void main(){
    vec4 q=invProjection*vec4(clip,1.,1.);
    vec3 ray=normalize(mat3(eyeMatrix)*normalize(q.xyz/q.w));
    vec3 eye=eyeMatrix[3].xyz;
    vec2 d=eye.xz-centre.xz, v=ray.xz;
    float a=max(dot(v,v),.0001),b=dot(d,v),c=dot(d,d)-radius*radius;
    float edge=max(0.,(-b+sqrt(max(0.,b*b-a*c)))/a);
    float top=ray.y>.015?depth/ray.y:70.;
    float path=clamp(min(edge,top),0.,35.);
    float onset=smoothstep(0.,.18,depth);
    vec3 p=eye+ray*min(path*.43,5.);
    vec2 streak=vec2(dot(p.xz,flow)-clock*.76,dot(p.xz,vec2(-flow.y,flow.x))+p.y*.78);
    float swirl=n(streak*vec2(.42,1.3)+vec2(0.,sin(clock*.34)*.45*roughness));
    float clouds=n(streak*vec2(.61,2.6)+swirl*.7)*.64+n(streak*vec2(1.6,4.1)-clock*.31)*.36;
    float density=(.12+.095*roughness)*(0.73+clouds*.58);
    float absorption=(1.-exp(-path*density))*(1.-clarity)*onset;
    float dim=exp(-depth*.09);
    vec3 silt=mix(vec3(.13,.20,.12),vec3(.39,.39,.23),dim*.58+clouds*.35);
    float upper=smoothstep(.05,.94,ray.y)*dim;
    silt=mix(silt,vec3(.47,.57,.40),upper*.44);
    // A few moving soft glints in suspended silt, not a fixed screen stripe.
    float glint=pow(max(0.,sin(streak.x*4.2+sin(streak.y*3.+swirl*6.)*1.4)),5.)*n(streak*4.)*roughness;
    silt+=vec3(.075,.085,.048)*glint;
    gl_FragColor=vec4(silt,clamp(absorption,0.,.94));
   }`});
  this.mesh=new T.Mesh(geometry,material);this.mesh.frustumCulled=false;this.mesh.renderOrder=10000;this.mesh.visible=false;
  this.mesh.onBeforeRender=(_r,_s,camera)=>{this.uniforms.invProjection.value.copy(camera.projectionMatrixInverse);this.uniforms.eyeMatrix.value.copy(camera.matrixWorld);};
  scene.add(this.mesh);
 }
 update({active,centre,depth,radius,transparency,turbulence,clock,direction,speed}){
  this.mesh.visible=!!active&&depth>0&&transparency<100;
  const u=this.uniforms;u.centre.value.copy(centre);u.depth.value=depth;u.radius.value=radius;u.clarity.value=transparency/100;u.roughness.value=turbulence/100;u.clock.value=clock;u.speed.value=speed;
  const a=direction*Math.PI/180;u.flow.value.set(Math.cos(a),Math.sin(a));
 }
}
// Separate 3D suspended debris, tumbling in the current independently of the surface.
// The optional routing callback uses the floor plan's actual wall geometry.
function twigGeometry(large=false){
 const g=new T.BufferGeometry(),vs=[],cs=[],ix=[];
 const limb=(a,b,ra,rb)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),axis=B.clone().sub(A).normalize(),u=new T.Vector3(1,0,0);if(Math.abs(axis.dot(u))>.95)u.set(0,0,1);u.cross(axis).normalize();const v=axis.clone().cross(u),start=vs.length/3;
  for(let j=0;j<2;j++)for(let k=0;k<7;k++){const t=k*Math.PI*2/7,r=(j?rb:ra)*(1+.16*Math.sin(k*3.7));const pt=(j?B:A).clone().addScaledVector(u,Math.cos(t)*r).addScaledVector(v,Math.sin(t)*r);vs.push(...pt);const shade=.55+.30*((k*3)%7)/7;cs.push(shade,shade*.79,shade*.58);}
  for(let k=0;k<7;k++){const n=(k+1)%7;ix.push(start+k,start+n,start+k+7,start+n,start+n+7,start+k+7);}
 };
 limb([0,-.50,0],[.025,.02,.015],.045,.03);limb([.025,.02,.015],[-.035,.46,.02],.03,.009);limb([.015,-.07,.012],[.27,.17,-.035],.027,.005);limb([.005,-.23,.005],[-.17,-.03,.09],.018,.004);
 if(large){
  // Uprooted trunk: root ball with radial roots and irregular broken branching crown.
  for(let k=0;k<7;k++){const a=k*2.39996,r=.15+.09*Math.sin(k*3.2)**2;
   const mid=[Math.cos(a)*r,-.51+Math.sin(k*1.8)*.035,Math.sin(a)*r],tip=[mid[0]*1.6,-.62+Math.cos(k)*.06,mid[2]*1.6];limb([0,-.45,0],mid,.038,.017);limb(mid,tip,.017,.005);}
  for(let k=0;k<10;k++){const y=-.06+k*.047,a=k*2.39996,r=.09+.16*(1-k/13);
   const mid=[Math.cos(a)*r,y+.10,Math.sin(a)*r],tip=[mid[0]*1.48,y+.19,mid[2]*1.45];limb([.02,y,.02],mid,.022*(1-k/16),.010);limb(mid,tip,.010,.0025);limb(mid,[mid[0]*.85+Math.cos(a+.9)*.10,y+.22,mid[2]*.8+Math.sin(a+.9)*.10],.009,.002);}
 }
 g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.setAttribute('color',new T.Float32BufferAttribute(cs,3));g.setIndex(ix);g.computeVertexNormals();return g;
}
function leafGeometry(){
 const g=new T.BufferGeometry(),p=[],c=[],ix=[];
 for(let j=0;j<=6;j++){const t=j/6,w=Math.pow(Math.sin(Math.PI*t),.85);for(const side of [-1,0,1]){p.push(side*w,.18*(1-Math.abs(side))*w,(t-.5)*2);const sh=.67-.18*Math.abs(side)+.10*Math.sin(j*3.1);c.push(sh,sh*.86,sh*.48);}}
 for(let j=0;j<6;j++)for(let k=0;k<2;k++){const a=j*3+k;ix.push(a,a+1,a+3,a+1,a+4,a+3);}
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ix);g.computeVertexNormals();return g;
}
export class FloodDebris {
 constructor(parent,random=Math.random){
  this.parent=parent;this.random=random;this.last=null;this.elapsed=0;this.next=0;this.items=[];this.obj=new T.Object3D();this.bag=[];this.band=-1;
  const bark={color:0xc8a67d,vertexColors:true,roughness:1,side:T.DoubleSide};
  this.sticks=new T.InstancedMesh(twigGeometry(),new T.MeshStandardMaterial(bark),24);
  this.trees=new T.InstancedMesh(twigGeometry(true),new T.MeshStandardMaterial({...bark,color:0x9d875e}),12);
  this.logs=new T.InstancedMesh(new T.CylinderGeometry(.050,.075,1,9),new T.MeshStandardMaterial({color:0x65513a,roughness:1}),12);
  this.leaves=new T.InstancedMesh(leafGeometry(),new T.MeshStandardMaterial({color:0xbeb16c,vertexColors:true,roughness:.95,side:T.DoubleSide}),24);
  for(const m of [this.sticks,this.leaves,this.logs,this.trees]){m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false;m.count=0;parent.add(m);}
 }
 typeFor(band){
  // Shuffled bag: varied, intermittent arrivals. At the highest band every type
  // occurs within a cycle, but neither a fixed sequence nor fixed time interval.
  if(this.band!==band||!this.bag.length){this.band=band;this.bag=band===1?['leaf','stick','leaf']:band===2?['leaf','stick','branch','stick']:band===3?['leaf','stick','branch','log','branch']:['leaf','stick','branch','log','tree'];for(let i=this.bag.length-1;i>0;i--){let j=Math.floor(this.random()*(i+1));[this.bag[i],this.bag[j]]=[this.bag[j],this.bag[i]]}}
  return this.bag.pop();
 }
 update({t,radius,depth,clearance,count,speed,direction,turbulence,clock,waveTime,surface,route,valid,severity=0}){
  const dt=this.last===null?0:Math.min(.08,Math.max(0,(t-this.last)/1000));this.last=t;this.elapsed+=dt;
  const r=this.random,band=severity<.07?0:severity<.26?1:severity<.48?2:severity<.75?3:4;
  const meshes=[this.sticks,this.leaves,this.logs,this.trees];for(const m of meshes)m.count=0;
  if(depth<=clearance+.24||count===0||band===0||!Number.isFinite(depth)){this.items=[];this.next=0;this.bag=[];this.band=-1;return;}
  const radians=direction*Math.PI/180,dx=Math.cos(radians),dz=Math.sin(radians),amp=turbulence/100,amount=count/120,maxActive=Math.max(1,Math.ceil((2+band*2)*amount)),rate=(.055+.045*band)*amount;
  const minBand={leaf:1,stick:1,branch:2,log:3,tree:4};
  this.items=this.items.filter(p=>minBand[p.type]<=band&&p.radius===radius);
  if(this.next===0)this.next=this.elapsed+.4+r()*2.8;
  if(this.elapsed>=this.next){
   // Randomly separated arrivals, often a long gap; density adjusts likelihood.
   this.next=this.elapsed+1.5+(-Math.log(Math.max(.005,1-r()))/Math.max(.025,rate));
   if(this.items.length<maxActive){
    const type=this.typeFor(band),size=type==='tree'?Math.min(radius*.46,4.4+r()*4.4):type==='log'?Math.min(radius*.36,1.7+r()*2.1):type==='branch'?1.05+r()*1.25:type==='stick'?.25+r()*.48:.12+r()*.16;
    const pad=type==='leaf'?.14:Math.max(.12,size*.70),cross=(r()*2-1)*Math.max(0,(radius-pad)*.75),up=-Math.sqrt(Math.max(0,(radius*.89-pad)**2-cross*cross))*(.66+.33*r());
    const x=dx*up-dz*cross,z=dz*up+dx*cross,floating=type==='tree'||type==='log'||r()<.62,yf=.1+r()*.8,phase=r()*6.283;
    const y=floating?(surface?.(x,z)??0)+.018:-clearance-.16-yf*Math.max(0,depth-clearance-.32);
    if(!valid||valid(x,z,y,pad))this.items.push({x,z,type,size,pad,floating,yf,phase,age:0,life:8+radius*2/Math.max(.6,speed)+r()*9,radius});
   }
  }
  const retained=[];
  for(const p of this.items){
   p.age+=dt;const phase=p.phase+this.elapsed*(.7+amp*1.3),cross=Math.sin(phase)*amp*.5,vertical=Math.cos(phase)*amp*.10;
   let y=p.floating?(surface?.(p.x,p.z)??0)+.018:Math.min(-clearance-.12,Math.max(-depth+.12,-clearance-.16-p.yf*Math.max(0,depth-clearance-.32)+vertical));
   const stepX=(dx*speed-dz*cross)*dt,stepZ=(dz*speed+dx*cross)*dt;
   const q=route?route(p.x,p.z,y,dt,speed,p.pad):[p.x+stepX,p.z+stepZ];
   if(!q||Math.hypot(...q)>radius-p.pad||p.age>p.life)continue;
   if(p.floating)y=(surface?.(...q)??0)+.018;
   if(valid&&!valid(...q,y,p.pad)){retained.push(p);continue;}
   [p.x,p.z]=q;retained.push(p);
   const o=this.obj;o.position.set(p.x,y,p.z);
   const floatTilt=amp*.18*Math.sin(waveTime+p.phase);
   o.rotation.set(p.floating?Math.PI/2+floatTilt:phase*.31+amp*Math.sin(phase*1.6),radians+p.phase+Math.sin(phase*.6)*amp*.4,p.floating?amp*.17*Math.cos(waveTime+p.phase):phase*.57);
   let mesh=this.sticks;
   if(p.type==='tree'){mesh=this.trees;o.scale.setScalar(p.size);}
   else if(p.type==='log'){mesh=this.logs;o.scale.setScalar(p.size);o.scale.x*=.85;o.scale.z*=.85;}
   else if(p.type==='leaf'){mesh=this.leaves;if(p.floating)o.rotation.set(floatTilt,radians+p.phase,amp*.18*Math.cos(waveTime+p.phase));o.scale.set(p.size*.52,.015,p.size*.75);}
   else{o.scale.setScalar(p.size);}
   o.updateMatrix();mesh.setMatrixAt(mesh.count++,o.matrix);
  }
  this.items=retained;for(const m of meshes)m.instanceMatrix.needsUpdate=true;
 }
}
