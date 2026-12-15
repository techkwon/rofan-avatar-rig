"""A compact study copy, separate lower dental arch and mandible from calvarium."""
import numpy as np
from study import here,load
def reduce():
    source=load()
    parts=np.fromfile(here/'parts.bin',dtype='<u4')
    label=np.loadtxt(here/'parts.csv',delimiter=',',skiprows=1)
    assert len(parts)==len(source) and len(label)==30
    jaw=label[label[:,4]<3.2,0]
    # 1 cm = 1000 integer units. Store the mean point in each cluster instead
    # of snapping the surface to a lattice. Never merge separate bones or teeth.
    models=[]
    start=0
    for i in label[:,0]:
        pts=source['pts'][parts==i].reshape(-1,3)
        x=(pts[:,0]-2.337316)*100
        y=(pts[:,2]-.232342)*100
        z=(-pts[:,1]-.04546)*100
        step=.131 if i==label[0,0] else (.094 if i==label[1,0] else .065)
        grid=np.rint((x+10)/step).astype(np.int32)*2**20+np.rint(y/step).astype(np.int32)*1024+np.rint((z+11)/step).astype(np.int32)
        cells,idx,cnt=np.unique(grid,return_inverse=True,return_counts=True)
        idx=idx.ravel()
        centers=np.stack([np.bincount(idx,weights=v)/cnt for v in (x,y,z)],axis=1)
        faces=idx.reshape(-1,3)
        keep=np.all(faces!=np.roll(faces,1,axis=1),axis=1)
        tris=faces[keep]
        a,b,c=centers[tris].transpose(1,0,2)
        n=np.cross(b-a,c-a)
        keep=np.linalg.norm(n,axis=1)>1e-5
        tris=tris[keep]
        moving=i in jaw
        models.append((moving,centers,tris))
    models.sort(key=lambda p:p[0])
    pos=[];faces=[];split=None
    for moving,p,tri in models:
        if moving and split is None:split=start
        pos.append(p);faces.append(tri+start);start+=len(p)
    pos=np.vstack(pos);faces=np.vstack(faces)
    with (here/'study.bin').open('wb') as f:
        np.array([len(pos),len(faces),split],'<u4').tofile(f)
        np.rint(pos*1000).astype('<i2').tofile(f)
        faces.astype('<u4').tofile(f)
    print('vertices',len(pos),'faces',len(faces),'lower jaw starts at',split)
def read():
    with (here/'study.bin').open('rb') as f:
        v,n,split=np.fromfile(f,dtype='<u4',count=3)
        points=np.fromfile(f,dtype='<i2',count=int(v)*3).reshape(-1,3)/1000.
        faces=np.fromfile(f,dtype='<u4',count=int(n)*3).reshape(-1,3)
    return points,faces,split
if __name__=='__main__':
    reduce()
