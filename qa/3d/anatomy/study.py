"""Orthographic bone depth fields in cm. For mesh calibration, not medical data."""
from pathlib import Path
import numpy as np
from scipy.ndimage import maximum_filter
import struct
here=Path(__file__).resolve().parent
def load():
    src=here/'studio-skull.stl'
    with src.open('rb') as f:
        f.seek(80)
        count,=struct.unpack('<I',f.read(4))
    assert src.stat().st_size==count*50+84
    return np.memmap(src,dtype=[('normal','<f4',(3,)),('pts','<f4',(3,3)),('flag','u2')],mode='r',offset=84)
def work():
    v=load()['pts'][:,0]
    x=(v[:,0]-2.337316)*100
    h=(v[:,2]-.232342)*100
    z=(-v[:,1]-.04546)*100
    def projection(left,right,a,b,depth,rate=40):
        array=np.full((22*rate,(right-left)*rate),-100.,np.float32)
        i=np.rint((a-left)*rate).astype(int)
        j=np.rint(b*rate).astype(int)
        np.maximum.at(array,(j,i),depth)
        return maximum_filter(array,size=3)
    np.savez(here/'fields.npz',front=projection(-8,8,x,h,z),side=projection(-11,11,z,h,np.abs(x)),
       bottom=projection(-8,8,x,z+11,-h))
def plot():
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    d=np.load(here/'fields.npz')
    fig,axs=plt.subplots(1,3,figsize=(16,6.8),gridspec_kw={'width_ratios':[8,11,8]})
    for a,(k,r,lo,hi) in zip(axs,[('front',8,0,10),('side',11,0,7),('bottom',8,-12,0)]):
        m=d[k];h=-11 if k=='bottom' else 0
        a.imshow(m,origin='lower',extent=[-r,r,h,h+22],vmin=lo,vmax=hi,cmap='viridis')
        a.set_xticks(range(-r,r+1,2));a.set_yticks(range(h,h+23,1))
        a.grid(alpha=.25,lw=.7);a.set_title(k)
    fig.tight_layout()
    fig.savefig(here/'fields.png',dpi=87)
if __name__=='__main__':
    work()
    plot()
