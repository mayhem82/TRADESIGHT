"""Moves the two middle posts to the side middles and turns the roof framing to suit.
Corner posts, roof sheet, pad, gate and fence are unchanged. Run once on the original exports."""
import json,struct,pathlib
here=pathlib.Path(__file__).resolve().parents[2]/'public/ar-experiments/mayhem-ar/carport-001'
for name in ['carport-a.glb','carport-b.glb']:
    data=bytearray((here/name).read_bytes());n=struct.unpack('<I',data[12:16])[0];doc=json.loads(data[20:20+n]);base=20+n+8
    nodes={x.get('name'):x for x in doc['nodes']}
    assert 'CarportColumnHigh2' in nodes, name+' already changed'
    def accessor(node,kind):
        return doc['accessors'][doc['meshes'][node['mesh']]['primitives'][0]['attributes'][kind]]
    def offsets(a):
        v=doc['bufferViews'][a['bufferView']];s=v.get('byteStride',12);o=base+v.get('byteOffset',0)+a.get('byteOffset',0)
        return [o+k*s for k in range(a['count'])]
    def bounds(node):
        a=accessor(node,'POSITION');return a['min'][:],a['max'][:]
    def reshape(old,new,corner):
        node=nodes.pop(old);node['name']=new;nodes[new]=node;doc['meshes'][node['mesh']]['name']=new
        a=accessor(node,'POSITION');lo,hi=bounds(node);pts=[]
        for o in offsets(a):
            p=struct.unpack_from('<3f',data,o)
            q=corner(*[int(p[i]>(lo[i]+hi[i])/2) for i in range(3)],p)
            struct.pack_into('<3f',data,o,*q);pts.append(struct.unpack_from('<3f',data,o))
        a['min']=[min(p[i] for p in pts) for i in range(3)];a['max']=[max(p[i] for p in pts) for i in range(3)]
    back=bounds(nodes['CarportColumnHigh1']);lane=bounds(nodes['CarportColumnLane1'])
    roof=bounds(nodes['CarportRoof']);x0,x1=roof[0][0],roof[1][0]
    under=lambda x:2.668+0.05*(x-x0)/(x1-x0)
    bx=(back[0][0]+back[1][0])/2;lx=(lane[0][0]+lane[1][0])/2;mx=(bx+lx)/2
    zc=lambda node:(bounds(nodes[node])[0][2]+bounds(nodes[node])[1][2])/2
    sides={'North':(zc('CarportColumnHigh3'),zc('CarportColumnLane3')),'South':(zc('CarportColumnHigh1'),zc('CarportColumnLane1'))}
    base_y=(back[0][1]+lane[0][1])/2;top_y=(back[1][1]+lane[1][1])/2
    for old,side in [('CarportColumnHigh2','North'),('CarportColumnLane2','South')]:
        z=sum(sides[side])/2
        reshape(old,'CarportColumnSide'+side,lambda i,j,k,p:(mx+(0.05 if i else -0.05),top_y if j else base_y,z+(0.05 if k else -0.05)))
    # one beam along each side, following that side's three post tops
    bxa,bxb=back[0][0],lane[1][0]
    for old,side in [('CarportBeamHigh','North'),('CarportBeamLane','South')]:
        za,zb=sides[side]
        def corner(i,j,k,p,za=za,zb=zb):
            x=bxb if i else bxa;t=(x-bx)/(lx-bx)
            y=under(x) if j else back[1][1]+(lane[1][1]-back[1][1])*t
            return (x,y,za+(zb-za)*t+(0.075 if k else -0.075))
        reshape(old,'CarportBeam'+side,corner)
    # rafters now run side to side, spaced from back to lane
    for r in range(5):
        start=x0+r*(x1-x0-0.075)/4
        def corner(i,j,k,p,start=start):
            x=start+(0.075 if i else 0)
            return (x,under(x)-(0 if j else 0.1),6.0 if k else 0.0)
        reshape('CarportRafter%d'%(r+1),'CarportRafter%d'%(r+1),corner)
    text=json.dumps(doc,separators=(',',':')).encode();text+=b' '*(-len(text)%4)
    rest=bytes(data[20+n:]);out=b'glTF'+struct.pack('<II',2,12+8+len(text)+len(rest))+struct.pack('<I',len(text))+b'JSON'+text+rest
    (here/name).write_bytes(out);print(name,'updated, side post x',round(mx,3))
