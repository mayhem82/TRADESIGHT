import * as T from 'three';
const vertex=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const fragment=`varying vec2 vUv;uniform float time;uniform vec3 colour;uniform float strength;void main(){vec2 p=vUv*2.-1.;float r=length(p);float a=atan(p.y,p.x);float flame=sin(a*13.+time*.6+sin(a*5.-time)*2.)*.035+sin(a*23.-time*.7)*.018;float disk=1.-smoothstep(.58+flame,.65+flame,r);float halo=exp(-r*3.3)*.42;float cracks=.55+.25*sin(a*14.+r*35.-time)+.15*sin(p.x*44.+sin(p.y*32.+time));vec3 c=colour*(.7+cracks*1.1)+vec3(.18,.012,0.)*halo;float alpha=(disk*.97+halo*(1.-disk))*strength*(1.-smoothstep(.89,1.,r));gl_FragColor=vec4(c,alpha);}`;
export class SolarDemon{
 constructor(texture,skinTexture){
  this.root=new T.Group();this.root.name='Sun-centred demon';this.motionTime=0;this.tentacles=[];
  this.sunMaterial=new T.ShaderMaterial({uniforms:{time:{value:0},colour:{value:new T.Color('#b91b14')},strength:{value:1}},vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,side:T.DoubleSide});
  this.sun=new T.Mesh(new T.PlaneGeometry(2,2),this.sunMaterial);this.sun.position.z=-.22;this.sun.renderOrder=0;this.root.add(this.sun);
  this.halo=new T.Mesh(new T.PlaneGeometry(2.8,2.8),this.sunMaterial);this.halo.position.z=-.3;this.halo.renderOrder=0;this.root.add(this.halo);
  const geometry=new T.PlaneGeometry(2,2,32,32),p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,.12*(1-Math.min(1,x*x+y*y)));}geometry.computeVertexNormals();
  this.faceMaterial=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,alphaTest:.025,side:T.DoubleSide});
  this.face=new T.Mesh(geometry,this.faceMaterial);this.face.renderOrder=3;this.face.position.y=.19;this.root.add(this.face);
  this.skin=new T.MeshStandardMaterial({color:0xe8d6cb,map:skinTexture,bumpMap:skinTexture,bumpScale:.0035,roughness:.64,metalness:.04,emissive:0xb42616,emissiveMap:skinTexture,emissiveIntensity:.42});
  for(let i=0;i<12;i++){
   const rings=54,sides=10,positions=new Float32Array((rings+1)*(sides+1)*3),uv=new Float32Array((rings+1)*(sides+1)*2),indices=[];
   for(let r=0;r<=rings;r++)for(let s=0;s<=sides;s++){const k=r*(sides+1)+s;uv[k*2]=s/sides;uv[k*2+1]=r/rings;if(r<rings&&s<sides){const a=k,b=k+1,c=k+sides+1;indices.push(a,b,c,b,c+1,c);}}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(indices);g.setAttribute('normal',new T.BufferAttribute(new Float32Array(positions.length),3));
   const m=new T.Mesh(g,this.skin);m.frustumCulled=false;this.root.add(m);this.tentacles.push({mesh:m,rings,sides,phase:i*2.399963,side:i%2?-1:1});
  }
  const light=new T.PointLight(0xff391e,12,12,1.5);light.position.set(-1,1.5,3);this.root.add(light);
  this.update(0,{reach:1,reveal:1,colour:'#b91b14',tint:1},.12);
 }
 centre(t,u,reach,out=new T.Vector3()){
  const {phase,side}=t,x0=side*(.26+(Math.sin(phase)*.5+.5)*.48),y0=-.45+Math.cos(phase)*.32;
  return out.set(x0+side*Math.sin(u*Math.PI)*(.65+Math.sin(phase)*.25)+Math.sin(u*8+this.motionTime*.7+phase)*u*.32,
   y0-u*reach*(1.6+(Math.cos(phase)*.5+.5)*1.5)+Math.sin(u*9+this.motionTime*.45+phase)*u*.23,
   -.16+Math.sin(u*7-this.motionTime*.55+phase)*u*.27+u*u*.4);
 }
 update(time,settings,sunRadius=.1){
  this.motionTime=time;const reveal=settings.reveal;this.faceMaterial.opacity=reveal;this.face.visible=reveal>.001;
  this.sunMaterial.uniforms.time.value=time;this.sunMaterial.uniforms.colour.value.set(settings.colour);this.sunMaterial.uniforms.strength.value=settings.tint;
  this.sun.scale.setScalar(Math.max(.025,sunRadius)*1.7);this.halo.scale.setScalar(.6+reveal*.23);
  const centre=new T.Vector3(),next=new T.Vector3(),tangent=new T.Vector3(),normal=new T.Vector3(),binormal=new T.Vector3();
  for(const t of this.tentacles){t.mesh.visible=reveal>.001;const a=t.mesh.geometry.attributes.position;
   for(let r=0;r<=t.rings;r++){
    const u=r/t.rings;this.centre(t,u,settings.reach,centre);this.centre(t,Math.min(1,u+.002),settings.reach,next);if(u===1){this.centre(t,u-.002,settings.reach,next);tangent.subVectors(centre,next).normalize();}else tangent.subVectors(next,centre).normalize();
    normal.crossVectors(tangent,new T.Vector3(0,0,1));if(normal.lengthSq()<.01)normal.set(1,0,0);normal.normalize();binormal.crossVectors(tangent,normal).normalize();
    const radius=(.076*(1-u)**1.25+.0025)*reveal*(1+.07*Math.sin(u*96+t.phase));
    for(let s=0;s<=t.sides;s++){const angle=s/t.sides*Math.PI*2,c=Math.cos(angle)*radius,si=Math.sin(angle)*radius,k=(r*(t.sides+1)+s)*3;a.array[k]=centre.x+normal.x*c+binormal.x*si;a.array[k+1]=centre.y+normal.y*c+binormal.y*si;a.array[k+2]=centre.z+normal.z*c+binormal.z*si;}
   }a.needsUpdate=true;t.mesh.geometry.computeVertexNormals();
  }
 }
}
