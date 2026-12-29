"""Headless GLES test of actual MudLayer volume shader. Requires EGL/GLES Mesa."""
import ctypes as C, os, re
from pathlib import Path
os.environ.setdefault("EGL_PLATFORM","surfaceless")
E=C.CDLL("libEGL.so.1"); G=C.CDLL("libGLESv2.so.2")
I=C.c_int; U=C.c_uint; P=C.c_void_p; F=C.c_float
def bind(lib,name,ret,args):
    f=getattr(lib,name);f.restype=ret;f.argtypes=args;return f
def egl(name,ret,*args):return bind(E,name,ret,args)
def gl(name,ret,*args):return bind(G,name,ret,args)
d=egl('eglGetDisplay',P,P)(None)
major=I();minor=I()
assert egl('eglInitialize',U,P,C.POINTER(I),C.POINTER(I))(d,C.byref(major),C.byref(minor))
assert egl('eglBindAPI',U,U)(0x30A0)
cfg=P();n=I()
attrib=(I*13)(0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3033,1,0x3040,4,0x3038)
assert egl('eglChooseConfig',U,P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I))(d,attrib,C.byref(cfg),1,C.byref(n)) and n.value
surface=egl('eglCreatePbufferSurface',P,P,P,C.POINTER(I))(d,cfg,(I*5)(0x3057,1,0x3056,1,0x3038))
ctx=egl('eglCreateContext',P,P,P,P,C.POINTER(I))(d,cfg,None,(I*3)(0x3098,2,0x3038))
assert egl('eglMakeCurrent',U,P,P,P,P)(d,surface,surface,ctx)
s=(Path(__file__).parent/'../public/mud-layer.mjs').read_text()
noise=re.search(r'const NOISE=`(.*?)`;',s,re.S).group(1)
shader=s.split('this.volume=new T.Mesh',1)[1]
frag=re.search(r'fragmentShader:`(.*?)`',shader,re.S).group(1).replace('${NOISE}',noise)
vertex=re.search(r'vertexShader:`(.*?)`',shader,re.S).group(1)
def compile_shader(kind,source):
    sh=gl('glCreateShader',U,U)(kind)
    data=C.c_char_p(source.encode())
    gl('glShaderSource',None,U,I,C.POINTER(C.c_char_p),P)(sh,1,C.byref(data),None)
    gl('glCompileShader',None,U)(sh)
    ok=I();gl('glGetShaderiv',None,U,U,C.POINTER(I))(sh,0x8B81,C.byref(ok))
    if not ok.value:
        log=C.create_string_buffer(4096);gl('glGetShaderInfoLog',None,U,I,P,P)(sh,4096,None,log)
        raise AssertionError(log.value.decode())
    return sh
v=compile_shader(0x8B31,'attribute vec3 position;\n'+vertex)
f=compile_shader(0x8B30,'precision highp float;\n'+frag)
prog=gl('glCreateProgram',U)()
for sh in [v,f]:gl('glAttachShader',None,U,U)(prog,sh)
gl('glLinkProgram',None,U)(prog)
ok=I();gl('glGetProgramiv',None,U,U,C.POINTER(I))(prog,0x8B82,C.byref(ok));assert ok.value
gl('glUseProgram',None,U)(prog)
def location(name):return gl('glGetUniformLocation',I,U,C.c_char_p)(prog,name.encode())
def u1(name,value):gl('glUniform1f',None,I,F)(location(name),value)
def u2(name,a,b):gl('glUniform2f',None,I,F,F)(location(name),a,b)
def u3(name,a,b,c):gl('glUniform3f',None,I,F,F,F)(location(name),a,b,c)
def mat(name,values):gl('glUniformMatrix4fv',None,I,I,U,C.POINTER(F))(location(name),1,0,(F*16)(*values))
gl('glViewport',None,I,I,I,I)(0,0,1,1)
a=gl('glGetAttribLocation',I,U,C.c_char_p)(prog,b'position')
verts=(F*9)(-1,-1,0,3,-1,0,-1,3,0)
gl('glEnableVertexAttribArray',None,U)(a)
gl('glVertexAttribPointer',None,U,I,U,U,I,P)(a,3,0x1406,0,0,C.cast(verts,P))
mat('invProjection',[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1])
u3('centre',0,0,0);u3('mud',.44,.36,.24);u2('flow',1,0)
u1('surfaceY',5);u1('bottomY',0);u1('radius',12);u1('roughness',.75);u1('clock',0);u1('waveTime',0)
def pixel(eye,ray,amount=.28):
    # Only camera forward column is relevant at the centre pixel.
    mat('eyeMatrix',[1,0,0,0,0,1,0,0,*ray,0,*eye,1])
    u1('mudAmount',amount)
    gl('glClearColor',None,F,F,F,F)(0,0,0,0);gl('glClear',None,U)(0x4000)
    gl('glDrawArrays',None,U,I,I)(4,0,3)
    b=(C.c_ubyte*4)();gl('glReadPixels',None,I,I,I,I,U,U,P)(0,0,1,1,0x1908,0x1401,b)
    return list(b)
above=pixel((0,8,0),(0,-1,0))
away=pixel((0,8,0),(0,1,0))
shallow=pixel((0,4.8,0),(0,0,1))
deep=pixel((0,1,0),(0,0,1))
below_up=pixel((0,1,0),(0,1,0))
near_surface_up=pixel((0,4.8,0),(0,1,0))
outside_miss=pixel((20,3,0),(1,0,0))
outside_in=pixel((20,3,0),(-1,0,0))
off=pixel((0,1,0),(0,0,1),0)
for name in ['above','away','shallow','deep','below_up','near_surface_up','outside_miss','outside_in','off']:
    print(name,globals()[name])
assert above[3]>20 and away[3]==0 and deep[3]>shallow[3]+20
assert below_up[3]>near_surface_up[3]+10 and outside_miss[3]==0 and outside_in[3]>20 and off[3]==0
print('PASS: actual GPU shader compiles, mud increases with depth/path, works above/below and outside, and disables independently.')


u1('radius',200)
# Enter the field after >120m travel. The former cutoff incorrectly discarded this ray.
far_entry=pixel((380,3,0),(-1,0,0))
print('200m field, far entry',far_entry)
assert far_entry[3]>100
print('PASS: depth-gradient volume remains visible across extended field.')
