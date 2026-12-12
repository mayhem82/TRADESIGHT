// Sample the read-only XR camera texture into a small owned buffer. Never attach
// or modify the browser-owned texture. Pixels are processed locally and discarded.
export class CameraReader{
 constructor(renderer,session){
  this.renderer=renderer;this.gl=renderer.getContext();const gl=this.gl;
  this.binding=new XRWebGLBinding(session,gl);
  const compile=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;};
  this.vs=compile(gl.VERTEX_SHADER,'#version 300 es\nout vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}');
  this.fs=compile(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;in vec2 uv;uniform sampler2D cameraImage;out vec4 colour;void main(){colour=texture(cameraImage,uv);}');
  this.program=gl.createProgram();gl.attachShader(this.program,this.vs);gl.attachShader(this.program,this.fs);gl.linkProgram(this.program);if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(this.program));
  this.uniform=gl.getUniformLocation(this.program,'cameraImage');this.vao=gl.createVertexArray();this.framebuffer=gl.createFramebuffer();this.texture=gl.createTexture();this.w=this.h=0;
 }
 read(camera){
  const gl=this.gl,renderer=this.renderer,target=renderer.getRenderTarget(),texture=this.binding.getCameraImage(camera);if(!texture)return null;
  const ratio=Math.min(1,384/Math.max(camera.width,camera.height)),w=Math.max(2,Math.round(camera.width*ratio)),h=Math.max(2,Math.round(camera.height*ratio));
  try{
   gl.bindVertexArray(this.vao);gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer);gl.activeTexture(gl.TEXTURE0);
   if(w!==this.w||h!==this.h){this.w=w;this.h=h;gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.texture,0);this.raw=new Uint8Array(w*h*4);this.pixels=new Uint8ClampedArray(w*h*4);}
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Camera analysis buffer unavailable');
   gl.useProgram(this.program);gl.uniform1i(this.uniform,0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.colorMask(true,true,true,true);gl.drawArrays(gl.TRIANGLES,0,3);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,this.raw);
   for(let y=0;y<h;y++)this.pixels.set(this.raw.subarray((h-y-1)*w*4,(h-y)*w*4),y*w*4);
   return{width:w,height:h,data:this.pixels};
  }finally{renderer.resetState();renderer.setRenderTarget(target);}
 }
 dispose(){const g=this.gl;g.deleteTexture(this.texture);g.deleteFramebuffer(this.framebuffer);g.deleteVertexArray(this.vao);g.deleteProgram(this.program);g.deleteShader(this.vs);g.deleteShader(this.fs);}
}
