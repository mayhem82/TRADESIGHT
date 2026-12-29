import * as T from 'three';
const NOISE=`
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float cloud(vec2 p,float t,float rough){float swirl=n(p*.7+vec2(t*.12,-t*.07));vec2 warped=p+rough*vec2(sin(swirl*6.28+t*.4),cos(swirl*5.7-t*.22));return n(warped*.8)*.55+n(warped*2.1+swirl)*.30+n(warped*4.7-t*.15)*.15;}
`;
export class MudLayer {
 constructor(scene,band,waterSurface,waterMaterial){
  this.colour=new T.Vector3(.44,.36,.24);this.amount={value:.28};
  // A separate world-anchored mud film copies the exact water wave displacement.
  // It is visible on either side of the surface and uses the same wall flow map.
  const u={...waterMaterial.uniforms,mud:{value:this.colour},mudAmount:this.amount,flowMap:waterMaterial.uniforms.flowMap??{value:null},flowMapActive:waterMaterial.uniforms.flowMapActive??{value:0}};
  this.surface=new T.Mesh(waterSurface.geometry,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,uniforms:u,vertexShader:waterMaterial.vertexShader,
 fragmentShader:`varying vec2 p;varying float waveHeight;uniform float time,waveTime,radius,roughness,mudAmount,flowMapActive;uniform vec2 direction;uniform vec3 mud;uniform sampler2D flowMap;
 ${NOISE}
 void main(){float r=length(p);if(r>1.)discard;vec2 d=direction;float mag=1.;if(flowMapActive>.5){vec4 f=texture2D(flowMap,vec2(p.x*.5+.5,.5-p.y*.5));if(f.b>.5)discard;vec2 v=vec2(f.r*6.-3.,3.-f.g*6.);if(length(v)>.025){mag=length(v);d=normalize(v);}}
 vec2 q=vec2(dot(p*radius,d)-time*mag,dot(p*radius,vec2(-d.y,d.x)));float c=cloud(q*vec2(.37,1.28),waveTime,roughness);float a=(.12+.84*smoothstep(.16,.88,c))*mudAmount*(1.-smoothstep(.87,1.,r));vec3 col=mix(mud*.62,mud*1.24,c);gl_FragColor=vec4(col,a);}`}));
  this.surface.rotation.copy(waterSurface.rotation);this.surface.position.y=-.035;this.surface.renderOrder=3;band.add(this.surface);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  this.uniforms={invProjection:{value:new T.Matrix4()},eyeMatrix:{value:new T.Matrix4()},centre:{value:new T.Vector3()},surfaceY:{value:0},bottomY:{value:-12},radius:{value:12},mud:{value:this.colour},mudAmount:this.amount,flow:{value:new T.Vector2(1,0)},clock:{value:0},waveTime:{value:0},roughness:{value:.75}};
  this.volume=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,toneMapped:false,uniforms:this.uniforms,vertexShader:`varying vec2 clip;void main(){clip=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`varying vec2 clip;uniform mat4 invProjection,eyeMatrix;uniform vec3 centre,mud;uniform vec2 flow;uniform float surfaceY,bottomY,radius,mudAmount,clock,waveTime,roughness;
 ${NOISE}
 // Intersect the viewing ray with the bounded water column from either side.
 bool waterInterval(vec3 eye,vec3 ray,out float enter,out float leave){
  vec2 d=eye.xz-centre.xz,v=ray.xz;
  float a=dot(v,v),b=dot(d,v),c=dot(d,d)-radius*radius;
  enter=0.;leave=650.;
  if(a>0.000001){float disc=b*b-a*c;if(disc<=0.)return false;
   float h=sqrt(disc);enter=max(enter,(-b-h)/a);leave=min(leave,(-b+h)/a);
  }else if(c>=0.)return false;
  if(abs(ray.y)>0.000001){float lo=(bottomY-eye.y)/ray.y,hi=(surfaceY-eye.y)/ray.y;
   enter=max(enter,min(lo,hi));leave=min(leave,max(lo,hi));
  }else if(eye.y<bottomY||eye.y>surfaceY)return false;
  return leave>enter;
 }
 void main(){
  vec4 q=invProjection*vec4(clip,1.,1.);
  vec3 ray=normalize(mat3(eyeMatrix)*normalize(q.xyz/q.w)),eye=eyeMatrix[3].xyz;
  float enter,leave;if(!waterInterval(eye,ray,enter,leave))discard;
  float path=leave-enter;
  // Integrate suspended sediment concentration along the ray; deeper samples are denser.
  // This layer is independent of the wave film and clear-water opacity.
  float optical=0.,shade=0.,sampleLen=path/5.;
  for(int i=0;i<5;i++){
   vec3 p=eye+ray*(enter+(float(i)+.5)*sampleLen);
   float dep=max(0.,surfaceY-p.y);
   float gradient=.18+.82*(1.-exp(-dep*.45));
   float edge=1.-smoothstep(.88,1.,length(p.xz-centre.xz)/radius);
   float floorFade=smoothstep(0.,.30,p.y-bottomY);
   vec2 v1=vec2(dot(p.xz,flow)-clock*.8,dot(p.xz,vec2(-flow.y,flow.x))+p.y*.82);
   float w=cloud(v1*vec2(.43,1.28),waveTime,roughness);
   float density=(.24+.16*roughness)*gradient*(.52+1.18*w)*edge*floorFade;
   float tau=density*sampleLen;optical+=tau;shade+=tau*(.85+.30*w-.32*gradient);
  }
  float opacity=1.-exp(-optical*mudAmount*1.9);
  vec3 colour=mud*(optical>0.0001?shade/optical:1.);
  gl_FragColor=vec4(colour,clamp(opacity,0.,.98));
 }`}));
  this.volume.frustumCulled=false;this.volume.renderOrder=10001;this.volume.visible=false;
  this.volume.onBeforeRender=(_r,_s,camera)=>{this.uniforms.invProjection.value.copy(camera.projectionMatrixInverse);this.uniforms.eyeMatrix.value.copy(camera.matrixWorld);};scene.add(this.volume);
 }
 sync(radius,transparency,colour){
  this.amount.value=1-transparency/100;const d=Number.parseInt(colour.slice(1),16);this.colour.set(((d>>16)&255)/255,((d>>8)&255)/255,(d&255)/255);
  this.surface.scale.set(radius,radius,1);this.surface.visible=this.amount.value>0;
 }
 update({active,centre,surfaceY,bottomY,radius,direction,clock,waveTime,turbulence}){
  this.volume.visible=!!active&&this.amount.value>0&&Number.isFinite(surfaceY)&&Number.isFinite(bottomY)&&surfaceY>bottomY;const u=this.uniforms;u.centre.value.copy(centre);u.surfaceY.value=surfaceY;u.bottomY.value=bottomY;u.radius.value=radius;const a=direction*Math.PI/180;u.flow.value.set(Math.cos(a),Math.sin(a));u.clock.value=clock;u.waveTime.value=waveTime;u.roughness.value=turbulence/100;
 }
}


