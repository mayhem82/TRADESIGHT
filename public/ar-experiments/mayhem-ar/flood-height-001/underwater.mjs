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
 constructor(parent){
  this.parent=parent;this.last=null;this.items=[];this.obj=new T.Object3D();
  this.sticks=new T.InstancedMesh(twigGeometry(),new T.MeshStandardMaterial({color:0xc8a67d,vertexColors:true,roughness:1,side:T.DoubleSide}),60);
  this.trees=new T.InstancedMesh(twigGeometry(true),new T.MeshStandardMaterial({color:0x9d875e,vertexColors:true,roughness:1,side:T.DoubleSide}),12);
  this.leaves=new T.InstancedMesh(leafGeometry(),new T.MeshStandardMaterial({color:0xbeb16c,vertexColors:true,roughness:.95,side:T.DoubleSide}),60);
  for(const m of [this.sticks,this.leaves,this.trees]){m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false;m.count=0;parent.add(m);}
  for(let i=0;i<120;i++){const a=(i*2.3999632297)%6.283;this.items.push({u:Math.sqrt(((i*47+19)%121)/121)*.92,x:Math.cos(a),z:Math.sin(a),f:((i*53+7)%127)/127,phase:i*1.78,type:i%2});}
 }
 update({t,radius,depth,clearance,count,speed,direction,turbulence,clock,waveTime,surface,route,valid,severity=0}){
  const dt=this.last===null?0:Math.min(.07,Math.max(0,(t-this.last)/1000));this.last=t;
  this.sticks.count=this.leaves.count=this.trees.count=0;if(depth<=clearance+.24||count===0||!Number.isFinite(depth))return;
  const radians=direction*Math.PI/180,dx=Math.cos(radians),dz=Math.sin(radians),amp=turbulence/100;let ns=0,nl=0,nt=0;const treeTarget=Math.min(12,Math.round(Math.max(0,severity-.30)*Math.min(120,count)/6));
  for(let i=0;i<Math.min(120,count);i++){
   const p=this.items[i],y=-clearance-.16-p.f*Math.max(0,depth-clearance-.32),phase=clock*.9+p.phase;
   const cross=Math.sin(phase)*amp*.65,vertical=Math.cos(phase)*amp*.10;
   const tree=i%2===0&&i<treeTarget*2;const floating=tree||i%3===0;const treeScale=Math.min(radius*.45,2.0+severity*5.8+p.f*1.1);const pad=tree?treeScale*.7:.26;let yy=floating?0:Math.min(-clearance-.12,Math.max(-depth+.12,y+vertical));
   if(p.radius!==radius||!Number.isFinite(p.px)){p.radius=radius;p.px=p.x*p.u*radius;p.pz=p.z*p.u*radius;}
   const stepX=(dx*speed-dz*cross)*dt,stepZ=(dz*speed+dx*cross)*dt;
   if(floating&&surface)yy=surface(p.px,p.pz)+.018;let q=route?route(p.px,p.pz,yy,dt,speed,pad):[p.px+stepX,p.pz+stepZ];
   if(!q||Math.hypot(...q)>radius*.96-(tree?pad:0)){const a=p.phase+clock*.23;const rr=Math.max(0,radius*.87-(tree?pad:0));q=[Math.cos(a)*rr,Math.sin(a)*rr];}
   [p.px,p.pz]=q;
   if(floating&&surface)yy=surface(...q)+.018;
   if(valid&&!valid(...q,yy,pad))continue;
   const o=this.obj;o.position.set(p.px,yy,p.pz);o.rotation.set(floating?Math.PI/2+amp*.18*Math.sin(waveTime+p.phase):phase*.31+amp*Math.sin(phase*1.6),radians+phase*.24,floating?amp*.17*Math.cos(waveTime+p.phase):phase*.57);
   if(tree){o.scale.setScalar(treeScale);o.rotation.set(Math.PI/2+amp*.10*Math.sin(waveTime+p.phase),radians+phase*.10,amp*.12*Math.cos(waveTime+p.phase));o.updateMatrix();this.trees.setMatrixAt(nt++,o.matrix);}
   else if(p.type===0){o.scale.setScalar(.65+.6*p.f);o.scale.y*=.38+.43*p.f+1.3*severity;o.updateMatrix();this.sticks.setMatrixAt(ns++,o.matrix);}
   else{if(floating){o.rotation.x=amp*.2*Math.sin(waveTime+p.phase);o.rotation.z=amp*.2*Math.cos(waveTime+p.phase);}o.scale.set(.065+.06*p.f,.011,.12+.08*p.f);o.updateMatrix();this.leaves.setMatrixAt(nl++,o.matrix);}
  }
  this.sticks.count=ns;this.leaves.count=nl;this.trees.count=nt;this.trees.instanceMatrix.needsUpdate=true;this.sticks.instanceMatrix.needsUpdate=this.leaves.instanceMatrix.needsUpdate=true;
 }
}
